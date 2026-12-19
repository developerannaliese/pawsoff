'use strict';

// Enterprise CLI command handlers for PawsOff.
// Separated into its own module to keep bin/pawsoff.js focused.

const fs = require('fs');
const path = require('path');

/**
 * Register enterprise CLI command handlers.
 * Routes enterprise subcommands (dashboard, classify, compliance-report, etc.)
 * to their implementation. Returns true if the command was handled.
 * @param {Object} ctx - CLI context with cmd, args, root, and formatting helpers.
 * @returns {Promise<boolean>} True if the command was handled.
 */
async function register(ctx) {
  if (!ctx || typeof ctx !== 'object') return false;
  const { cmd, args, root, c, ok, no, PAW, loadPolicy } = ctx;
  if (!cmd || typeof cmd !== 'string') return false;

  // ── dashboard: menu bar app / web dashboard ──
  if (cmd === 'dashboard') {
    const { createServer } = require('./menubar-server');
    let port = 4400;
    if (args.includes('--port')) {
      const portArg = parseInt(args[args.indexOf('--port') + 1], 10);
      if (Number.isInteger(portArg) && portArg >= 1024 && portArg <= 65535) {
        port = portArg;
      } else {
        console.error(no('Invalid port number. Must be 1024-65535.'));
        process.exitCode = 1;
        return true;
      }
    }

    console.log(PAW);
    console.log(c.bold('PawsOff Dashboard\n'));

    const server = createServer({ port, root });
    const url = `http://127.0.0.1:${port}`;

    server.on('listening', () => {
      console.log(`  ${c.green('\u2713')} Dashboard running at ${c.cyan(url)}`);
      console.log(`  ${c.dim('Open in your browser, or use the Tauri menu bar app.')}`);
      console.log(`  ${c.dim('Press Ctrl+C to stop.\n')}`);

      // Try to open in browser
      if (!args.includes('--no-open')) {
        try {
          const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
          require('child_process').execFileSync(opener, [url], { stdio: 'ignore', timeout: 5000 });
        } catch (e) { /* can't open browser — that's fine */ }
      }
    });

    // Keep running until Ctrl+C
    await new Promise(() => {});
    return true;
  }

  // ── classify: data classification ──
  if (cmd === 'classify') {
    const { classifyDirectory, LEVELS } = require('./classification');
    const target = args[0] || root;
    // Validate the target path exists and is a directory
    if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
      console.error(no('Target path does not exist or is not a directory.'));
      process.exitCode = 1;
      return true;
    }
    const analyseContent = !args.includes('--path-only');
    const findPii = !args.includes('--no-pii');

    console.log(PAW);
    console.log(c.bold('Data Classification Report'));
    console.log(c.dim(`Scanning ${target}...\n`));

    const result = classifyDirectory(target, { analyseContent, findPii });
    const levelColors = { public: 'green', internal: 'blue', confidential: 'yellow', restricted: 'red' };

    for (const level of LEVELS) {
      const count = result.summary[level] || 0;
      if (count === 0) continue;
      const colorFn = c[levelColors[level]] || ((s) => s);
      console.log(`  ${colorFn(level.toUpperCase().padEnd(14))} ${count} files`);
    }
    console.log(`\n  ${c.bold('Total')}: ${result.total} files`);
    console.log(`  ${c.bold('Coverage')}: ${result.files.filter(f => f.level !== 'public').length}/${result.total} files classified above public\n`);

    if (args.includes('--details')) {
      for (const f of result.files.filter(f => f.level !== 'public')) {
        const colorFn = c[levelColors[f.level]] || ((s) => s);
        console.log(`  ${colorFn(f.level.padEnd(14))} ${f.file}  ${c.dim(f.reason)}`);
      }
    }
    return true;
  }

  // ── compliance-report: generate compliance reports ──
  if (cmd === 'compliance-report') {
    const compliance = require('./compliance');

    const framework = args[0];

    console.log(PAW);

    if (!framework || framework === '--list') {
      console.log(c.bold('Available Compliance Frameworks:\n'));
      for (const fw of compliance.listFrameworks()) {
        console.log(`  ${c.cyan(fw.key.padEnd(18))} ${fw.name} (${fw.controlCount} controls)`);
        console.log(`  ${' '.repeat(18)} ${c.dim(fw.description)}`);
      }
      console.log(`\nUsage: ${c.cyan('pawsoff compliance-report <framework>')}  (e.g. soc2, hipaa, gdpr)`);
      console.log(`       ${c.cyan('pawsoff compliance-report --all')}  (run all frameworks)`);
      return true;
    }

    const enterprise = require('./enterprise');
    const policy = loadPolicy(root);
    const orgConfig = enterprise.loadOrgConfig(root);
    let stats = {};
    try {
      const events = enterprise.aggregateAuditEvents([root], new Date(Date.now() - 90 * 86400000).toISOString());
      stats = enterprise.auditStats(events);
    } catch (e) { /* no audit data yet */ }

    const opts = { policy, orgConfig, stats, repoRoot: root };

    if (framework === '--all') {
      const report = compliance.generateMultiReport(
        compliance.listFrameworks().map(f => f.key), opts
      );
      console.log(c.bold('Multi-Framework Compliance Report'));
      console.log(c.dim(`Generated: ${report.generatedAt}\n`));
      console.log(`  ${c.bold('Overall Score')}: ${report.overallScore}%\n`);
      for (const [key, r] of Object.entries(report.frameworks)) {
        if (r.error) { console.log(`  ${c.red('\u2717')} ${key}: ${r.error}`); continue; }
        const icon = r.summary.score >= 80 ? c.green('\u2713') : r.summary.score >= 50 ? c.yellow('~') : c.red('\u2717');
        console.log(`  ${icon} ${r.framework.padEnd(30)} ${r.summary.score}% (${r.summary.passed}/${r.summary.total} passing)`);
      }
    } else {
      try {
        const report = compliance.generateReport(framework, opts);
        console.log(compliance.formatReportText(report));
        if (args.includes('--json')) {
          const jsonFile = `compliance-${framework}-${new Date().toISOString().slice(0, 10)}.json`;
          fs.writeFileSync(jsonFile, compliance.formatReportJSON(report), { mode: 0o600 });
          console.log(`\n${ok(`JSON report saved to ${jsonFile}`)}`);
        }
      } catch (e) {
        console.error(no(e.message));
        process.exitCode = 1;
      }
    }
    return true;
  }

  // ── org-init: initialise org configuration ──
  if (cmd === 'org-init') {
    const orgFile = path.join(root, '.pawsoff-org.yml');
    if (fs.existsSync(orgFile) && !args.includes('--force')) {
      console.log(`${c.yellow('!')} Org config already exists: ${orgFile}`);
      console.log(`  Use ${c.cyan('--force')} to overwrite.`);
      return true;
    }
    const templateArg = args.find(a => a.startsWith('--template='));
    const templateName = templateArg ? templateArg.split('=')[1] : null;

    let orgContent = `# PawsOff Enterprise \u2014 Organisation Configuration
# This file defines teams, roles, policy inheritance, and compliance settings.

org:
  name: "My Organisation"
  domain: ""

teams:
  - name: "engineering"
    default_role: developer
    members:
      - identity: "developer@example.com"
        role: developer

  - name: "security"
    default_role: auditor
    members:
      - identity: "security@example.com"
        role: admin

policies:
  inherit: []
  overrides: []

classification:
  default_level: internal
  auto_classify: true

compliance:
  frameworks: [soc2]
  retention_days: 365
`;
    if (templateName) {
      const enterprise = require('./enterprise');
      const tmpl = enterprise.getTemplate(templateName);
      if (tmpl) {
        orgContent += `\n# Policy template: ${tmpl.name}\n# ${tmpl.description}\n`;
        orgContent += `  frameworks: [${tmpl.compliance.join(', ')}]\n`;
      } else {
        console.log(`${c.yellow('!')} Unknown template "${templateName}". Use ${c.cyan('pawsoff templates')} to list.`);
      }
    }

    fs.writeFileSync(orgFile, orgContent, { mode: 0o600 });
    console.log(PAW);
    console.log(ok(`Created org config: ${orgFile}`));
    console.log('\nEdit the file to add your teams and configure compliance settings.');
    return true;
  }

  // ── roles: show RBAC roles and capabilities ──
  if (cmd === 'roles') {
    const { listRoles } = require('./enterprise');
    console.log(PAW);
    console.log(c.bold('PawsOff Enterprise Roles\n'));
    for (const role of listRoles()) {
      console.log(`  ${c.cyan(role.name.padEnd(12))} ${role.description}`);
      if (args.includes('--capabilities')) {
        for (const cap of role.capabilities) {
          console.log(`    ${c.dim('\u2022')} ${cap}`);
        }
      }
      console.log('');
    }
    if (!args.includes('--capabilities')) {
      console.log(c.dim(`  Use ${c.cyan('--capabilities')} to show all permissions per role.`));
    }
    return true;
  }

  // ── templates: list policy templates ──
  if (cmd === 'templates') {
    const { listTemplates, getTemplate } = require('./enterprise');
    console.log(PAW);

    const detail = args[0] && !args[0].startsWith('-') ? args[0] : null;
    if (detail) {
      const tmpl = getTemplate(detail);
      if (!tmpl) { console.error(no(`Unknown template: ${detail}`)); process.exitCode = 1; return true; }
      console.log(c.bold(`Template: ${tmpl.name}\n`));
      console.log(`  ${tmpl.description}\n`);
      console.log(c.bold('  Rules:'));
      for (const r of tmpl.rules) {
        const read = r.ai_read ? `read:${r.ai_read}` : '';
        const edit = r.ai_edit ? `edit:${r.ai_edit}` : '';
        console.log(`    ${c.dim(r.path.padEnd(30))} ${[read, edit].filter(Boolean).join(', ')}  ${c.dim(r.reason || '')}`);
      }
      if (tmpl.compliance.length) console.log(`\n  ${c.bold('Compliance')}: ${tmpl.compliance.join(', ')}`);
      return true;
    }

    console.log(c.bold('Policy Templates\n'));
    for (const t of listTemplates()) {
      console.log(`  ${c.cyan(t.key.padEnd(14))} ${t.name} (${t.ruleCount} rules)`);
      console.log(`  ${' '.repeat(14)} ${c.dim(t.description)}`);
      if (t.compliance.length) console.log(`  ${' '.repeat(14)} ${c.dim('Compliance: ' + t.compliance.join(', '))}`);
      console.log('');
    }
    console.log(`  Use ${c.cyan('pawsoff templates <name>')} for details.`);
    console.log(`  Use ${c.cyan('pawsoff org-init --template=<name>')} to create org config from a template.`);
    return true;
  }

  // ── coverage: policy coverage report ──
  if (cmd === 'coverage') {
    const enterprise = require('./enterprise');
    const policy = loadPolicy(root);
    if (!policy) { console.error(no('No policy file found. Run pawsoff init first.')); process.exitCode = 1; return true; }

    console.log(PAW);
    console.log(c.bold('Policy Coverage Report\n'));

    const result = enterprise.policyCoverage(policy, root);
    const pct = result.coveragePercent;
    const bar = pct >= 80 ? c.green : pct >= 50 ? c.yellow : c.red;

    console.log(`  ${c.bold('Coverage')}: ${bar(pct + '%')} (${result.protected} of ${result.total} files protected)\n`);
    console.log(`  ${c.red('block'.padEnd(10))}  ${result.byAction.block} files`);
    console.log(`  ${c.yellow('review'.padEnd(10))} ${result.byAction.review} files`);
    console.log(`  ${c.blue('warn'.padEnd(10))}   ${result.byAction.warn} files`);
    console.log(`  ${c.dim('allow'.padEnd(10))}  ${result.byAction.allow} files`);

    if (args.includes('--unprotected') && result.files.allow.length > 0) {
      console.log(`\n  ${c.bold('Unprotected files')}:`);
      for (const f of result.files.allow.slice(0, 50)) {
        console.log(`    ${c.dim(f)}`);
      }
      if (result.files.allow.length > 50) {
        console.log(`    ${c.dim(`... and ${result.files.allow.length - 50} more`)}`);
      }
    }
    return true;
  }

  // ── enroll: connect this machine to an org's remote policy ──
  if (cmd === 'enroll') {
    const remote = require('./remote-policy');
    const url = args[0];
    if (!url) {
      console.log(PAW);
      console.log(`${c.bold('Enroll this machine in your organisation')}\n`);
      console.log(`  Your IT admin will give you a URL that points to the org policy.`);
      console.log(`  It can be an HTTPS endpoint, a git repo, an S3 bucket, or a file path.\n`);
      console.log(`  ${c.cyan('pawsoff enroll')} <url>                     Connect to the org policy`);
      console.log(`  ${c.cyan('pawsoff enroll')} <url> ${c.dim('--org "Acme Corp"')}   Set the org name too`);
      console.log(`\n  ${c.dim('Examples:')}`);
      console.log(`    pawsoff enroll https://policy.acme.com/pawsoff.yml`);
      console.log(`    pawsoff enroll git@github.com:acme/pawsoff-policy.git`);
      console.log(`    pawsoff enroll s3://acme-security/pawsoff/policy.yml`);
      console.log(`    pawsoff enroll /mnt/shared/security/policy.yml`);
      return true;
    }

    console.log(PAW);
    const orgName = args.includes('--org') ? args[args.indexOf('--org') + 1] : '';
    const config = remote.registerOrg({ url, orgName });
    console.log(ok(`Enrolled in ${orgName || 'org'}`));
    console.log(`  ${c.dim('Source:')} ${url}`);
    console.log(`  ${c.dim('Type:')}   ${config.type}`);
    console.log(`  ${c.dim('Sync:')}   every ${Math.round(config.syncInterval / 60)} minutes\n`);

    // Do the first sync immediately
    console.log(c.dim('Fetching org policy...'));
    try {
      const result = await remote.syncPolicy({ force: true });
      if (result.synced) {
        console.log(ok('Org policy downloaded and cached'));
        console.log(`  ${c.dim('Hash:')} ${result.hash}`);
      } else {
        console.log(`${c.yellow('!')} First sync skipped: ${result.reason}`);
      }
    } catch (e) {
      console.log(`${c.yellow('!')} Could not fetch policy yet: ${e.message}`);
      console.log(`  PawsOff will retry on next command.`);
    }
    return true;
  }

  // ── policy-sync: manually pull the latest org policy ──
  if (cmd === 'policy-sync') {
    const remote = require('./remote-policy');
    console.log(PAW);

    if (args.includes('--status')) {
      const status = remote.syncStatus();
      if (!status.enrolled) {
        console.log(`  Not enrolled in an organisation. Run ${c.cyan('pawsoff enroll <url>')} first.`);
        return true;
      }
      console.log(c.bold('Organisation Policy Sync Status\n'));
      console.log(`  ${c.dim('Org:')}        ${status.orgName || status.orgId}`);
      console.log(`  ${c.dim('Source:')}     ${status.source} (${status.sourceType})`);
      console.log(`  ${c.dim('Interval:')}   every ${Math.round(status.syncInterval / 60)} minutes`);
      console.log(`  ${c.dim('Last sync:')}  ${status.lastSync || 'never'}`);
      console.log(`  ${c.dim('Cache:')}      ${status.cachePresent ? 'present' : 'missing'}${status.stale ? ' (stale)' : ''}`);
      if (status.cacheAge !== null) {
        console.log(`  ${c.dim('Cache age:')}  ${Math.round(status.cacheAge / 60)} minutes`);
      }
      console.log(`  ${c.dim('Machine:')}    ${status.machineId}`);
      return true;
    }

    const status = remote.syncStatus();
    if (!status.enrolled) {
      console.error(no(`Not enrolled. Run ${c.cyan('pawsoff enroll <url>')} first.`));
      process.exitCode = 1;
      return true;
    }

    console.log(c.dim(`Syncing from ${status.source}...`));
    try {
      const result = await remote.syncPolicy({ force: args.includes('--force') });
      if (result.synced) {
        console.log(ok(`Policy synced (${result.changed ? 'updated' : 'unchanged'})`));
        console.log(`  ${c.dim('Hash:')} ${result.hash}`);
      } else {
        console.log(`  ${c.dim(result.reason)}${result.usingCached ? ' — using cached version' : ''}`);
      }
    } catch (e) {
      console.error(no(`Sync failed: ${e.message}`));
      process.exitCode = 1;
    }
    return true;
  }

  // ── ingest: feed documents into the training pipeline ──
  if (cmd === 'ingest') {
    const ingest = require('./ingest');
    const target = args[0];

    console.log(PAW);

    if (!target) {
      console.log(`${c.bold('Document Ingestion Pipeline')}\n`);
      console.log(`  Feed company documents to PawsOff so the local model learns what's`);
      console.log(`  sensitive in your organisation. Supports PDF, Word, images (OCR),`);
      console.log(`  CSV, and plain text. Everything stays on your machine.\n`);
      console.log(`  ${c.cyan('pawsoff ingest')} <file>              Process a single document`);
      console.log(`  ${c.cyan('pawsoff ingest')} <directory>         Process all documents in a folder`);
      console.log(`  ${c.cyan('pawsoff ingest')} <file> ${c.dim('--output training.jsonl')}`);
      console.log(`                                   Write training data to a custom path\n`);
      console.log(`  ${c.dim('Supported: .pdf .docx .doc .png .jpg .tiff .csv .txt .md .json .yml')}`);
      return true;
    }

    const outputPath = args.includes('--output')
      ? args[args.indexOf('--output') + 1]
      : path.join(root, 'model', 'company-training-data.jsonl');

    console.log(c.bold('Document Ingestion\n'));

    let result;
    if (!fs.existsSync(target)) {
      console.error(no(`Target not found: ${path.basename(target)}`));
      process.exitCode = 1;
      return true;
    }
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      console.log(c.dim(`Scanning ${target} for documents...\n`));
      result = ingest.ingestDirectory(target);
    } else {
      console.log(c.dim(`Processing ${path.basename(target)}...\n`));
      const single = ingest.ingestDocument(target);
      result = {
        filesProcessed: 1,
        filesErrored: 0,
        totalChunks: single.examples.length,
        totalFindings: single.examples.reduce((s, e) => s + e.findingCount, 0),
        examples: single.examples,
        errors: [],
      };
    }

    console.log(`  ${c.bold('Files processed:')}  ${result.filesProcessed}`);
    if (result.filesErrored) console.log(`  ${c.red('Files errored:')}    ${result.filesErrored}`);
    console.log(`  ${c.bold('Text chunks:')}      ${result.totalChunks}`);
    console.log(`  ${c.bold('PII findings:')}     ${result.totalFindings}`);
    console.log(`  ${c.bold('Training examples:')} ${result.examples.length} (${result.examples.filter(e => e.findingCount > 0).length} with findings)\n`);

    if (result.errors.length > 0) {
      console.log(c.yellow('  Errors:'));
      for (const e of result.errors.slice(0, 10)) {
        console.log(`    ${c.dim(e.file)}: ${e.error}`);
      }
      console.log('');
    }

    const written = ingest.writeIngestedTrainingData(result, outputPath);
    console.log(ok(`Training data written to ${written.path}`));
    console.log(`  ${written.exampleCount} examples (${written.withFindings} with PII findings)`);
    console.log(`\n  ${c.dim('Next: fine-tune with')} ${c.cyan(`python model/finetune.py --data ${written.path}`)}`);
    return true;
  }

  // ── generate-prompts: build company-specific training data from terms ──
  if (cmd === 'generate-prompts') {
    const prompts = require('./company-prompts');
    const orgFile = args[0] || path.join(root, '.pawsoff-org.yml');

    console.log(PAW);

    if (!fs.existsSync(orgFile)) {
      console.log(`${c.bold('Generate Company-Specific Training Data')}\n`);
      console.log(`  Define your organisation's sensitive terms in .pawsoff-org.yml`);
      console.log(`  under the "terms" key, then run this command to generate`);
      console.log(`  training examples the local model can learn from.\n`);
      console.log(`  ${c.bold('Example .pawsoff-org.yml:')}`);
      console.log(c.dim(`    terms:`));
      console.log(c.dim(`      - text: "Project Atlas"`));
      console.log(c.dim(`        type: project-name`));
      console.log(c.dim(`      - text: "Widget Pro"`));
      console.log(c.dim(`        type: product-name`));
      console.log(c.dim(`      - text: "Acme Corp"`));
      console.log(c.dim(`        type: client-name`));
      console.log(c.dim(`      - pattern: "PROJ-\\\\d{4}"`));
      console.log(c.dim(`        type: project-name`));
      console.log(c.dim(`        label: PROJECT_ID`));
      return true;
    }

    const terms = prompts.loadTerms(orgFile);
    if (terms.length === 0) {
      console.log(`${c.yellow('!')} No terms found in ${path.basename(orgFile)}.`);
      console.log(`  Add a "terms:" section with your sensitive terms.`);
      return true;
    }

    console.log(c.bold('Generating Company-Specific Training Data\n'));
    console.log(`  ${c.dim('Terms loaded:')} ${terms.length}`);

    const rawCount = args.includes('--count')
      ? parseInt(args[args.indexOf('--count') + 1], 10)
      : 5;
    const perTerm = Number.isInteger(rawCount) && rawCount > 0 && rawCount <= 100 ? rawCount : 5;

    const examples = prompts.generateTrainingData(terms, { examplesPerTerm: perTerm });

    const outputPath = args.includes('--output')
      ? args[args.indexOf('--output') + 1]
      : path.join(root, 'model', 'company-training-data.jsonl');

    const result = prompts.writeTrainingData(examples, outputPath);
    console.log(`  ${c.dim('Examples generated:')} ${result.count}`);
    console.log(`\n${ok(`Written to ${result.path}`)}`);

    // Also generate custom redaction patterns
    const patterns = prompts.termsToCustomPatterns(terms);
    if (patterns.length > 0) {
      console.log(`\n  ${c.bold('Custom redaction patterns')} (add to your policy under redact.custom):\n`);
      for (const p of patterns.slice(0, 10)) {
        console.log(`    - label: ${p.label}`);
        console.log(`      pattern: "${p.pattern}"`);
        if (p.near) console.log(`      near: [${p.near.join(', ')}]`);
      }
      if (patterns.length > 10) console.log(c.dim(`    ... and ${patterns.length - 10} more`));
    }

    console.log(`\n  ${c.dim('Next: fine-tune with')} ${c.cyan(`python model/finetune.py --data ${result.path}`)}`);
    return true;
  }

  return false; // not an enterprise command
}

module.exports = { register };
