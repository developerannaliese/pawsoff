'use strict';

// Data classification engine for PawsOff Enterprise.
//
// Assigns sensitivity levels to files and content based on:
//   1. Path-based rules (file location implies classification)
//   2. Content-based analysis (what PII is found inside)
//   3. Metadata signals (file names, headers, comments)
//   4. Manual overrides (explicit classification markers)
//
// Levels: PUBLIC < INTERNAL < CONFIDENTIAL < RESTRICTED
// Higher levels inherit all protections from lower ones.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const LEVELS = ['public', 'internal', 'confidential', 'restricted'];
const LEVEL_RANK = { public: 0, internal: 1, confidential: 2, restricted: 3 };

// What each classification level means for AI tool access.
const LEVEL_POLICY = {
  public: {
    ai_read: 'allow',
    ai_edit: 'allow',
    redact: false,
    description: 'Non-sensitive data safe for AI tools to access freely',
  },
  internal: {
    ai_read: 'allow',
    ai_edit: 'warn',
    redact: true,
    description: 'Internal data — AI tools may read (redacted) and edit with logging',
  },
  confidential: {
    ai_read: 'redact',
    ai_edit: 'review',
    reviewers: 1,
    redact: true,
    description: 'Confidential data — AI tools see redacted content, edits need human review',
  },
  restricted: {
    ai_read: 'block',
    ai_edit: 'block',
    redact: true,
    description: 'Restricted data — AI tools cannot access this data at all',
  },
};

// ── Path-based classification rules ────────────────────────────────────
// Default rules that classify files by their path. Orgs can override these.

const DEFAULT_PATH_RULES = [
  // Restricted: secrets, credentials, keys
  { pattern: '**/.env*', level: 'restricted', reason: 'Environment files contain secrets' },
  { pattern: '**/secrets/**', level: 'restricted', reason: 'Secrets directory' },
  { pattern: '**/*.pem', level: 'restricted', reason: 'Private key file' },
  { pattern: '**/*.key', level: 'restricted', reason: 'Key file' },
  { pattern: '**/credentials*', level: 'restricted', reason: 'Credentials file' },
  { pattern: '**/*password*', level: 'restricted', reason: 'Password file' },

  // Confidential: personal data, HR, financial
  { pattern: '**/patient*/**', level: 'restricted', reason: 'Patient/medical data' },
  { pattern: '**/medical*/**', level: 'restricted', reason: 'Medical records' },
  { pattern: '**/customer-data/**', level: 'confidential', reason: 'Customer PII' },
  { pattern: '**/hr/**', level: 'confidential', reason: 'HR data contains employee PII' },
  { pattern: '**/payroll/**', level: 'confidential', reason: 'Payroll data is confidential' },
  { pattern: '**/salary*', level: 'confidential', reason: 'Salary information' },
  { pattern: '**/contracts/**', level: 'confidential', reason: 'Contract data' },
  { pattern: '**/legal/**', level: 'confidential', reason: 'Legal documents' },
  { pattern: '**/kyc/**', level: 'restricted', reason: 'KYC identity data' },
  { pattern: '**/compliance/**', level: 'confidential', reason: 'Compliance data' },

  // Internal: code, configs, internal docs
  { pattern: '**/internal/**', level: 'internal', reason: 'Internal documents' },
  { pattern: '**/.github/**', level: 'internal', reason: 'CI/CD configuration' },
  { pattern: '**/infra/**', level: 'internal', reason: 'Infrastructure config' },
  { pattern: '**/migrations/**', level: 'internal', reason: 'Database migrations' },

  // Public: docs, READMEs, open-source
  { pattern: '**/README*', level: 'public', reason: 'Public documentation' },
  { pattern: '**/docs/**', level: 'public', reason: 'Public documentation' },
  { pattern: '**/LICENSE*', level: 'public', reason: 'License file' },
  { pattern: '**/CONTRIBUTING*', level: 'public', reason: 'Contribution guide' },
];

// ── Content-based classification signals ───────────────────────────────
// Patterns in file content that indicate classification level.

const CONTENT_SIGNALS = {
  restricted: [
    /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----/,
    /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
    /\bsk[_-](?:live|test)_[A-Za-z0-9]{16,}\b/,
    /\btop\s+secret\b/i,
    /\bclassified\b/i,
    /\bsecurity\s+clearance\b/i,
  ],
  confidential: [
    /\b(?:patient|medical\s+record|diagnosis|prescription)\b/i,
    /\b(?:salary|compensation|base\s+pay|bonus\s+structure)\b/i,
    /\b(?:social\s+security|ssn|tax\s+file\s+number|tfn)\b/i,
    /\b(?:credit\s+card|card\s+number|cvv|expir(?:y|ation))\b/i,
    /\b(?:settlement|damages|without\s+prejudice)\b/i,
    /\b(?:performance\s+review|disciplinary|termination)\b/i,
    /\b(?:acquisition|merger|due\s+diligence|valuation)\b/i,
    /\bprivileged\s+and\s+confidential\b/i,
    /\bhipaa\b/i,
    /\bferpa\b/i,
  ],
  internal: [
    /\binternal\s+use\s+only\b/i,
    /\bdo\s+not\s+distribute\b/i,
    /\bdraft\b/i,
    /\bproprietary\b/i,
    /\btrade\s+secret\b/i,
    /\bnon-?disclosure\b/i,
    /\bembargo(?:ed)?\b/i,
  ],
};

// ── Content analysis with PII density scoring ──────────────────────────
// The more PII types found, the higher the classification.

const PII_WEIGHTS = {
  secret: 10,    // API keys, private keys → restricted
  card: 8,       // Credit cards → confidential+
  medicare: 8,   // Medicare numbers → confidential+
  tfn: 8,        // Tax file numbers → confidential+
  abn: 3,        // Business numbers → internal
  bank: 7,       // Bank details → confidential
  email: 2,      // Emails → internal
  phone: 2,      // Phone numbers → internal
  address: 4,    // Physical addresses → confidential
  dob: 5,        // Dates of birth → confidential
  name: 1,       // Names alone → low signal
};

const DENSITY_THRESHOLDS = {
  restricted: 20,    // High-density PII or secrets
  confidential: 8,   // Multiple PII types
  internal: 3,       // Some PII present
};

/**
 * Classify text content by analysing signals and PII density.
 * @param {string} text - The file content to analyse.
 * @param {Object[]} [piiFindings] - Array of PII finding objects from redaction engine.
 * @returns {{ level: string, reason: string, score?: number, signal?: string }}
 */
function classifyByContent(text, piiFindings) {
  if (!text || typeof text !== 'string') return { level: 'public', reason: 'no content provided', score: 0 };
  // Check for explicit content signals first
  for (const signal of CONTENT_SIGNALS.restricted) {
    if (signal.test(text)) return { level: 'restricted', reason: 'restricted content signal detected', signal: signal.source };
  }
  for (const signal of CONTENT_SIGNALS.confidential) {
    if (signal.test(text)) return { level: 'confidential', reason: 'confidential content signal detected', signal: signal.source };
  }
  for (const signal of CONTENT_SIGNALS.internal) {
    if (signal.test(text)) return { level: 'internal', reason: 'internal content signal detected', signal: signal.source };
  }

  // Score based on PII density
  if (piiFindings && piiFindings.length > 0) {
    let score = 0;
    const typeCounts = {};
    for (const f of piiFindings) {
      const type = f.type || 'unknown';
      typeCounts[type] = (typeCounts[type] || 0) + 1;
      score += PII_WEIGHTS[type] || 1;
    }

    // More distinct PII types = higher classification
    const distinctTypes = Object.keys(typeCounts).length;
    score += distinctTypes * 2;

    if (score >= DENSITY_THRESHOLDS.restricted) {
      return { level: 'restricted', reason: `high PII density (score ${score}, ${piiFindings.length} findings)`, score };
    }
    if (score >= DENSITY_THRESHOLDS.confidential) {
      return { level: 'confidential', reason: `moderate PII density (score ${score}, ${piiFindings.length} findings)`, score };
    }
    if (score >= DENSITY_THRESHOLDS.internal) {
      return { level: 'internal', reason: `some PII present (score ${score}, ${piiFindings.length} findings)`, score };
    }
  }

  return { level: 'public', reason: 'no sensitive content detected', score: 0 };
}

// ── Path-based classification ──────────────────────────────────────────

/**
 * Classify a file by its path using pattern rules.
 * @param {string} filePath - Relative or absolute file path.
 * @param {Object[]} [customRules] - Additional path classification rules.
 * @returns {{ level: string, reason: string, pattern?: string }}
 */
function classifyByPath(filePath, customRules) {
  if (!filePath || typeof filePath !== 'string') return { level: 'public', reason: 'no path provided' };
  const { matchPath, normalisePath } = require('./glob');
  const rel = normalisePath(filePath);
  const rules = [...(customRules || []), ...DEFAULT_PATH_RULES];

  let best = null;
  for (const rule of rules) {
    if (matchPath(rule.pattern, rel)) {
      if (!best || LEVEL_RANK[rule.level] > LEVEL_RANK[best.level]) {
        best = { level: rule.level, reason: rule.reason, pattern: rule.pattern };
      }
    }
  }

  return best || { level: 'public', reason: 'no path rule matched' };
}

// ── Unified classification ─────────────────────────────────────────────
// Combines path-based and content-based classification. The higher
// (more restrictive) level wins.

/**
 * Classify a file combining path-based, content-based, and manual signals.
 * The most restrictive level wins.
 * @param {string} filePath - File path (relative or absolute).
 * @param {string} [text] - File content for content-based analysis.
 * @param {Object[]} [piiFindings] - PII findings from redaction engine.
 * @param {{ pathRules?: Object[] }} [opts={}] - Additional options.
 * @returns {{ level: string, reason: string, policy: Object, details: Object }}
 */
function classify(filePath, text, piiFindings, opts = {}) {
  if (!filePath || typeof filePath !== 'string') {
    return { level: 'internal', reason: 'no file path provided (fail-safe)', policy: LEVEL_POLICY.internal, details: {} };
  }
  const pathResult = classifyByPath(filePath, opts.pathRules);
  const contentResult = text ? classifyByContent(text, piiFindings) : { level: 'public', reason: 'content not analysed' };

  // Check for manual classification markers in the first few lines
  let manualLevel = null;
  if (text) {
    const header = text.slice(0, 500).toLowerCase();
    for (const level of [...LEVELS].reverse()) {
      if (header.includes(`classification: ${level}`) || header.includes(`@classification ${level}`)) {
        manualLevel = { level, reason: 'manual classification marker' };
        break;
      }
    }
  }

  // Pick the most restrictive
  const candidates = [pathResult, contentResult];
  if (manualLevel) candidates.push(manualLevel);

  let winner = candidates[0];
  for (const c of candidates) {
    if (LEVEL_RANK[c.level] > LEVEL_RANK[winner.level]) winner = c;
  }

  return {
    level: winner.level,
    reason: winner.reason,
    policy: LEVEL_POLICY[winner.level],
    details: {
      byPath: pathResult,
      byContent: contentResult,
      manual: manualLevel,
    },
  };
}

// ── Batch classification ───────────────────────────────────────────────
// Classify all files in a directory tree.

/**
 * Classify all files in a directory tree.
 * @param {string} dirPath - Root directory to scan.
 * @param {{ analyseContent?: boolean, findPii?: boolean, types?: string[], pathRules?: Object[] }} [opts={}]
 * @returns {{ files: Object[], summary: Object, total: number }}
 */
function classifyDirectory(dirPath, opts = {}) {
  if (!dirPath || typeof dirPath !== 'string') {
    return { files: [], summary: { public: 0, internal: 0, confidential: 0, restricted: 0 }, total: 0 };
  }
  // Prevent path traversal
  const resolved = path.resolve(dirPath);
  if (resolved.includes('..')) {
    return { files: [], summary: { public: 0, internal: 0, confidential: 0, restricted: 0 }, total: 0 };
  }
  const results = [];
  const { matchPath, normalisePath } = require('./glob');

  function walk(dir) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.pawsoff') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          const rel = normalisePath(path.relative(dirPath, full));
          let text = null;
          let piiFindings = null;

          // Only read text files for content analysis
          if (opts.analyseContent !== false) {
            try {
              const buf = fs.readFileSync(full);
              // Skip binary files
              const isBinary = buf.slice(0, 8000).some(b => b === 0);
              if (!isBinary && buf.length < 512 * 1024) { // skip files > 512KB for safety
                text = buf.toString('utf8');
                if (opts.findPii) {
                  const { findAll } = require('./redact');
                  piiFindings = findAll(text, { types: opts.types });
                }
              }
            } catch (e) { /* unreadable */ }
          }

          const result = classify(rel, text, piiFindings, opts);
          results.push({ file: rel, ...result });
        }
      }
    } catch (e) { /* permission denied */ }
  }

  walk(path.resolve(dirPath));

  // Summary
  const summary = { public: 0, internal: 0, confidential: 0, restricted: 0 };
  for (const r of results) summary[r.level]++;

  return { files: results, summary, total: results.length };
}

// ── Classification-based policy generation ─────────────────────────────
// Generate PawsOff rules from classification results.

/**
 * Generate PawsOff rules from classification results.
 * @param {{ files?: Object[] }} classificationResults - Results from classifyDirectory().
 * @returns {Object[]} Array of policy rules.
 */
function generateRulesFromClassification(classificationResults) {
  if (!classificationResults || !Array.isArray(classificationResults.files)) return [];
  const rules = [];
  const seen = new Set();

  // Group files by directory + level
  const byDirLevel = {};
  for (const r of classificationResults.files || []) {
    const dir = path.dirname(r.file);
    const key = `${dir}:${r.level}`;
    if (!byDirLevel[key]) byDirLevel[key] = { dir, level: r.level, files: [] };
    byDirLevel[key].files.push(r.file);
  }

  for (const group of Object.values(byDirLevel)) {
    if (group.level === 'public') continue; // no rules needed for public files

    const pol = LEVEL_POLICY[group.level];
    const pattern = group.files.length > 3 ? `${group.dir}/**` : group.files[0];

    if (seen.has(pattern)) continue;
    seen.add(pattern);

    const rule = {
      path: pattern,
      ai_read: pol.ai_read,
      ai_edit: pol.ai_edit,
      reason: `Auto-classified as ${group.level}`,
    };
    if (pol.reviewers) rule.reviewers = pol.reviewers;
    rules.push(rule);
  }

  return rules;
}

module.exports = {
  LEVELS,
  LEVEL_RANK,
  LEVEL_POLICY,
  DEFAULT_PATH_RULES,
  CONTENT_SIGNALS,
  PII_WEIGHTS,

  classifyByContent,
  classifyByPath,
  classify,
  classifyDirectory,
  generateRulesFromClassification,
};
