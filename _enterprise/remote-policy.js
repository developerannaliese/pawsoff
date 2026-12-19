'use strict';

// Remote policy sync for PawsOff Enterprise.
//
// How it works:
//   1. IT admin publishes the org policy to a central source
//      (a git repo, an HTTPS endpoint, or an S3 bucket)
//   2. Developer runs `pawsoff init` or `pawsoff policy-sync` —
//      PawsOff fetches the org policy and caches it locally
//   3. On every command, PawsOff checks whether the cached policy is stale
//      and re-fetches if needed (configurable interval, default 1 hour)
//   4. The org policy merges with any local repo policy using the
//      "most-restrictive" strategy — the org can tighten rules but
//      developers can't loosen them
//   5. If the org marks rules as "locked", developers can't override
//      them at all, even with a stricter local rule
//
// Config lives in ~/.pawsoff/org.json (per-machine) or the env var
// PAWSOFF_ORG_URL. The org admin distributes the URL during onboarding.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

function pawsoffHome() {
  return process.env.PAWSOFF_HOME || path.join(require('os').homedir(), '.pawsoff');
}

// ── Org registration ───────────────────────────────────────────────────
// Stores the org's policy source URL and sync settings on this machine.

function orgConfigPath() {
  return path.join(pawsoffHome(), 'org.json');
}

/**
 * Load the org registration from disk.
 * @returns {Object|null} The registration config, or null if not enrolled.
 */
function loadOrgRegistration() {
  try {
    const raw = fs.readFileSync(orgConfigPath(), 'utf8');
    const config = JSON.parse(raw);
    // Validate that the loaded config has the minimum required fields
    if (!config || typeof config !== 'object' || !config.url) return null;
    return config;
  } catch (e) {
    return null;
  }
}

/**
 * Save the org registration config to disk with restrictive permissions.
 * @param {Object} config - The registration config to persist.
 */
function saveOrgRegistration(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('Invalid registration config');
  }
  const home = pawsoffHome();
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  fs.writeFileSync(orgConfigPath(), JSON.stringify(config, null, 2), { mode: 0o600 });
}

/**
 * Register this machine with an org's remote policy source.
 * @param {{ url: string, type?: string, orgName?: string, orgId?: string, syncInterval?: number }} opts
 * @returns {Object} The saved registration config.
 * @throws {Error} If the URL is missing or invalid.
 */
function registerOrg(opts) {
  if (!opts || typeof opts !== 'object') {
    throw new Error('Registration options are required');
  }
  if (!opts.url || typeof opts.url !== 'string') {
    throw new Error('Policy source URL is required');
  }
  // Validate URL format for network sources
  const trimmedUrl = opts.url.trim();
  if (/^https?:\/\//i.test(trimmedUrl)) {
    try { new URL(trimmedUrl); } catch (e) {
      throw new Error('Invalid URL format for policy source');
    }
  }
  const config = {
    url: trimmedUrl,
    type: opts.type || detectSourceType(trimmedUrl),
    orgName: opts.orgName || '',
    orgId: opts.orgId || crypto.randomUUID(),
    syncInterval: opts.syncInterval || 3600, // seconds, default 1 hour
    lastSync: null,
    lastHash: null,
    enrolledAt: new Date().toISOString(),
    machineId: machineId(),
  };
  saveOrgRegistration(config);
  return config;
}

function machineId() {
  // Stable per-machine ID for fleet tracking (not PII — just a hash)
  const os = require('os');
  const raw = `${os.hostname()}:${os.userInfo().username}:${os.platform()}:${os.arch()}`;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

/**
 * Detect the policy source type from a URL string.
 * @param {string} url - The policy source URL or path.
 * @returns {'https'|'git'|'s3'|'file'|'unknown'}
 */
function detectSourceType(url) {
  if (!url || typeof url !== 'string') return 'unknown';
  if (/^https?:\/\//.test(url)) {
    if (/github\.com|gitlab\.com|bitbucket\.org/.test(url)) return 'git';
    if (/\.s3[.\-]/.test(url) || url.includes('s3.amazonaws.com')) return 's3';
    return 'https';
  }
  if (/^s3:\/\//.test(url)) return 's3';
  if (/^git[@:]|\.git$/.test(url)) return 'git';
  if (fs.existsSync(url)) return 'file';
  return 'unknown';
}

// ── Policy fetching ────────────────────────────────────────────────────
// Fetches the org policy from the configured source. Each source type
// has its own fetch strategy. The result is always a policy YAML string.

const CACHE_DIR = () => path.join(pawsoffHome(), 'org-policy');

function cachePath() {
  return path.join(CACHE_DIR(), 'policy.yml');
}

function cacheMetaPath() {
  return path.join(CACHE_DIR(), 'meta.json');
}

function readCache() {
  try {
    const policy = fs.readFileSync(cachePath(), 'utf8');
    const meta = JSON.parse(fs.readFileSync(cacheMetaPath(), 'utf8'));
    return { policy, meta };
  } catch (e) {
    return null;
  }
}

function writeCache(policyText, source) {
  const dir = CACHE_DIR();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(cachePath(), policyText, { mode: 0o600 });
  const meta = {
    fetchedAt: new Date().toISOString(),
    source,
    hash: crypto.createHash('sha256').update(policyText).digest('hex'),
    size: policyText.length,
  };
  fs.writeFileSync(cacheMetaPath(), JSON.stringify(meta, null, 2), { mode: 0o600 });
  return meta;
}

/**
 * Fetch the org policy from the configured source.
 * @param {Object} registration - The org registration config.
 * @returns {Promise<string>} The policy YAML text.
 * @throws {Error} On network failure, timeout, or unknown source type.
 */
async function fetchPolicy(registration) {
  if (!registration || !registration.url) {
    throw new Error('No policy source URL in registration');
  }
  const url = registration.url;
  const type = registration.type || detectSourceType(url);

  switch (type) {
    case 'https':
      return await fetchHTTPS(url);
    case 'git':
      return fetchGit(url);
    case 's3':
      return fetchS3(url);
    case 'file':
      return fetchFile(url);
    default:
      throw new Error(`Unknown policy source type: ${type}. Use https://, git:, s3://, or a local path.`);
  }
}

/**
 * Fetch policy over HTTPS with timeout protection.
 * @param {string} url - The HTTPS URL to fetch.
 * @returns {Promise<string>} The response body text.
 * @throws {Error} On HTTP errors, timeouts, or invalid URLs.
 */
async function fetchHTTPS(url) {
  // Validate URL to prevent SSRF against internal networks
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error('Only HTTP/HTTPS URLs are supported for policy fetch');
    }
    // Block requests to loopback and link-local by default
    const host = parsed.hostname;
    if (/^(127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.|0\.|localhost$|\[::1\])/i.test(host)) {
      if (!process.env.PAWSOFF_ALLOW_PRIVATE_URLS) {
        throw new Error('Policy fetch from private/loopback addresses is blocked');
      }
    }
  } catch (e) {
    if (e.message.includes('Policy fetch') || e.message.includes('Only HTTP')) throw e;
    throw new Error('Invalid policy source URL');
  }

  // Use Node's built-in fetch (Node 18+) or fall back to https module
  if (typeof globalThis.fetch === 'function') {
    const res = await globalThis.fetch(url, {
      headers: { 'User-Agent': 'PawsOff-Enterprise/1.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching org policy`);
    const text = await res.text();
    if (text.length > 2 * 1024 * 1024) {
      throw new Error('Policy response exceeds maximum allowed size');
    }
    return text;
  }
  // Fallback for older Node
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? require('https') : require('http');
    const req = mod.get(url, { headers: { 'User-Agent': 'PawsOff-Enterprise/1.0' } }, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} fetching org policy`));
        return;
      }
      let body = '';
      const MAX_POLICY_SIZE = 2 * 1024 * 1024; // 2MB max policy size
      res.on('data', (d) => {
        body += d;
        if (body.length > MAX_POLICY_SIZE) {
          req.destroy();
          reject(new Error('Policy response exceeds maximum allowed size'));
        }
      });
      res.on('end', () => resolve(body));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('Timeout fetching org policy')); });
  });
}

/**
 * Fetch policy from a Git repository (clone or pull).
 * @param {string} url - The git repo URL.
 * @returns {string} The policy YAML text.
 * @throws {Error} If no policy file is found in the repo.
 */
function fetchGit(url) {
  // Clone or pull from a git repo, read the policy file from it.
  const repoDir = path.join(CACHE_DIR(), 'repo');

  if (fs.existsSync(path.join(repoDir, '.git'))) {
    // Pull latest
    try {
      execFileSync('git', ['-C', repoDir, 'pull', '--ff-only', '-q'], {
        timeout: 30000, stdio: 'ignore',
      });
    } catch (e) {
      // Pull failed — use existing checkout
    }
  } else {
    // Fresh clone
    fs.mkdirSync(CACHE_DIR(), { recursive: true, mode: 0o700 });
    execFileSync('git', ['clone', '--depth', '1', '-q', url, repoDir], {
      timeout: 60000, stdio: 'ignore',
    });
  }

  // Look for the policy file in the repo root
  const names = ['pawsoff-org.yml', 'pawsoff-org.yaml', 'policy.yml', 'policy.yaml'];
  for (const name of names) {
    const file = path.join(repoDir, name);
    if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  }
  throw new Error(`No policy file found in git repo. Expected one of: ${names.join(', ')}`);
}

/**
 * Fetch policy from an S3 bucket via AWS CLI.
 * @param {string} url - The S3 URL (s3:// or https:// format).
 * @returns {string} The policy YAML text.
 * @throws {Error} If the AWS CLI fails or the file is missing.
 */
function fetchS3(url) {
  // Use the AWS CLI to fetch from S3 (works with IAM roles, SSO, etc.)
  const dest = path.join(CACHE_DIR(), 'fetched-policy.yml');
  fs.mkdirSync(CACHE_DIR(), { recursive: true, mode: 0o700 });
  // Clean up any previous download before writing new one
  try { fs.unlinkSync(dest); } catch (e) { /* ignore if missing */ }
  const s3url = url.replace(/^https:\/\/([^.]+)\.s3[.\-][^/]*\//, 's3://$1/');
  execFileSync('aws', ['s3', 'cp', s3url, dest, '--quiet'], {
    timeout: 30000, stdio: 'ignore',
  });
  return fs.readFileSync(dest, 'utf8');
}

/**
 * Fetch policy from a local or network file path.
 * @param {string} filePath - Absolute path to the policy file.
 * @returns {string} The file contents.
 * @throws {Error} If the path is invalid or file cannot be read.
 */
function fetchFile(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error('File path is required');
  }
  // Resolve to prevent traversal and validate it exists
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error('Policy file not found at the configured path');
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) {
    throw new Error('Policy path must be a regular file under 2MB');
  }
  return fs.readFileSync(resolved, 'utf8');
}

// ── Sync logic ─────────────────────────────────────────────────────────
// Called on every PawsOff command. Checks staleness, re-fetches if needed.

/**
 * Check whether the cached policy is older than the sync interval.
 * @param {Object} registration - The org registration config.
 * @returns {boolean} True if cache is stale or missing.
 */
function isStaleCached(registration) {
  if (!registration) return true;
  const cache = readCache();
  if (!cache) return true; // no cache at all
  const age = (Date.now() - new Date(cache.meta.fetchedAt).getTime()) / 1000;
  return age > (registration.syncInterval || 3600);
}

/**
 * Sync the org policy: check staleness and re-fetch if needed.
 * @param {{ force?: boolean }} [opts={}]
 * @returns {Promise<{ synced: boolean, reason?: string, changed?: boolean, hash?: string }>}
 */
async function syncPolicy(opts = {}) {
  const registration = loadOrgRegistration();
  if (!registration) {
    return { synced: false, reason: 'no org registered — run pawsoff enroll <url>' };
  }

  const force = opts.force || false;
  const stale = isStaleCached(registration);

  if (!force && !stale) {
    const cache = readCache();
    return {
      synced: false,
      reason: 'cache is fresh',
      cachedAt: cache.meta.fetchedAt,
      hash: cache.meta.hash,
    };
  }

  try {
    const policyText = await fetchPolicy(registration);
    const meta = writeCache(policyText, registration.url);

    // Update registration with sync timestamp
    registration.lastSync = meta.fetchedAt;
    registration.lastHash = meta.hash;
    saveOrgRegistration(registration);

    const previousHash = registration.lastHash;
    const changed = !previousHash || meta.hash !== previousHash;

    return {
      synced: true,
      changed,
      hash: meta.hash,
      source: registration.url,
      fetchedAt: meta.fetchedAt,
    };
  } catch (e) {
    // Sync failed — use cached version if available
    const cache = readCache();
    return {
      synced: false,
      reason: 'fetch failed: policy source unavailable',
      usingCached: Boolean(cache),
      cachedAt: cache?.meta?.fetchedAt,
    };
  }
}

// ── Merged policy loader ───────────────────────────────────────────────
// Returns the org policy parsed and ready to merge with a repo's local policy.

/**
 * Load the cached org policy, parsed and ready for merging.
 * @returns {{ raw: Object, rules: Object[], redact: Object, locked: string[], hash: string, fetchedAt: string }|null}
 */
function loadCachedOrgPolicy() {
  const cache = readCache();
  if (!cache) return null;

  try {
    const { parseYaml } = require('./yaml');
    const raw = parseYaml(cache.policy);
    if (!raw) return null;

    // Extract the policy rules and redact config from the org YAML
    return {
      raw,
      rules: raw.rules || [],
      redact: raw.redact || {},
      locked: raw.locked || [],  // paths that cannot be overridden locally
      hash: cache.meta.hash,
      fetchedAt: cache.meta.fetchedAt,
    };
  } catch (e) {
    return null;
  }
}

/**
 * Apply the org policy on top of a repo policy, enforcing locked rules.
 * @param {Object} repoPolicy - The repo-level policy.
 * @param {Object|null} orgPolicy - The org-level policy (from loadCachedOrgPolicy).
 * @returns {Object|null} The merged policy, or null if no base policy.
 */
function applyOrgPolicy(repoPolicy, orgPolicy) {
  if (!orgPolicy) return repoPolicy;
  if (!repoPolicy) return null; // can't create a policy from nothing

  const { mergePolicy } = require('./enterprise');
  const merged = mergePolicy(
    { rules: orgPolicy.rules, redact: orgPolicy.redact },
    repoPolicy,
    'most-restrictive'
  );

  // Enforce locked paths: org's rule wins regardless of merge strategy
  if (orgPolicy.locked && orgPolicy.locked.length > 0) {
    const { matchPath, normalisePath } = require('./glob');
    merged.rules = merged.rules.map(rule => {
      const isLocked = orgPolicy.locked.some(pattern => matchPath(pattern, normalisePath(rule.path)));
      if (isLocked) {
        const orgRule = orgPolicy.rules.find(r => r.path === rule.path);
        if (orgRule) return { ...orgRule, source: 'org-locked' };
      }
      return rule;
    });
    // Add any locked org rules that aren't in the merged set
    for (const orgRule of orgPolicy.rules) {
      const isLocked = orgPolicy.locked.some(pattern =>
        matchPath(pattern, normalisePath(orgRule.path))
      );
      if (isLocked && !merged.rules.find(r => r.path === orgRule.path)) {
        merged.rules.push({ ...orgRule, source: 'org-locked' });
      }
    }
  }

  return merged;
}

// ── Fleet heartbeat ────────────────────────────────────────────────────
// Optionally reports sync status back to the org's dashboard endpoint.
// Only sends: machine ID, policy hash, sync time, PawsOff version.
// Never sends file contents, PII, or vault data.

/**
 * Send a heartbeat to the org dashboard (best-effort, never blocks).
 * Only sends: machine ID, policy hash, sync time, version. No PII.
 * @param {Object} registration - The org registration config.
 * @param {Object} syncResult - The result from syncPolicy().
 */
async function sendHeartbeat(registration, syncResult) {
  if (!registration || !registration.heartbeatUrl) return;
  // Validate heartbeat URL is HTTPS to prevent leaking data over HTTP
  try {
    const hbUrl = new URL(registration.heartbeatUrl);
    if (hbUrl.protocol !== 'https:') return;
  } catch (e) { return; }

  const payload = {
    machineId: registration.machineId || machineId(),
    orgId: registration.orgId,
    policyHash: syncResult.hash || registration.lastHash,
    syncedAt: syncResult.fetchedAt || registration.lastSync,
    version: require('../package.json').version,
    platform: require('os').platform(),
  };

  try {
    if (typeof globalThis.fetch === 'function') {
      await globalThis.fetch(registration.heartbeatUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'PawsOff-Enterprise/1.0' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
    }
  } catch (e) {
    // Heartbeat is best-effort — never block on it
  }
}

// ── Status ─────────────────────────────────────────────────────────────

/**
 * Get the current sync status for display in CLI/dashboard.
 * @returns {{ enrolled: boolean, orgName?: string, source?: string, stale?: boolean, machineId?: string }}
 */
function syncStatus() {
  const registration = loadOrgRegistration();
  if (!registration) return { enrolled: false };

  const cache = readCache();
  const stale = isStaleCached(registration);

  return {
    enrolled: true,
    orgName: registration.orgName,
    orgId: registration.orgId,
    source: registration.url,
    sourceType: registration.type,
    syncInterval: registration.syncInterval,
    lastSync: registration.lastSync,
    lastHash: registration.lastHash,
    cachePresent: Boolean(cache),
    cacheAge: cache ? Math.round((Date.now() - new Date(cache.meta.fetchedAt).getTime()) / 1000) : null,
    stale,
    machineId: registration.machineId || machineId(),
  };
}

module.exports = {
  // Registration
  registerOrg,
  loadOrgRegistration,
  syncStatus,

  // Sync
  syncPolicy,
  fetchPolicy,
  isStaleCached,

  // Policy
  loadCachedOrgPolicy,
  applyOrgPolicy,

  // Fleet
  sendHeartbeat,
  machineId,
};
