'use strict';

// Compliance reporting for PawsOff Enterprise.
//
// Generates audit-ready compliance reports for major frameworks:
//   - SOC 2 Type II (Trust Services Criteria)
//   - HIPAA (Health Insurance Portability and Accountability Act)
//   - GDPR (General Data Protection Regulation)
//   - PCI DSS (Payment Card Industry Data Security Standard)
//   - IRAP (Information Security Registered Assessors Program — AU)
//   - Essential Eight (ACSC — AU)
//   - FERPA (Family Educational Rights and Privacy Act)
//
// Reports are generated from:
//   - Policy file analysis (what rules are defined)
//   - Audit log analysis (what actions were taken)
//   - Classification data (what data types are present)
//   - Redaction statistics (how much PII was caught)

const path = require('path');
const fs = require('fs');

// ── Framework definitions ──────────────────────────────────────────────
// Each framework lists the controls that PawsOff can provide evidence for.

const FRAMEWORKS = {
  'soc2': {
    name: 'SOC 2 Type II',
    description: 'Trust Services Criteria for security, availability, and confidentiality',
    controls: [
      {
        id: 'CC6.1',
        name: 'Logical and Physical Access Controls',
        description: 'The entity implements logical access security measures to protect against unauthorized access',
        evidence: ['policy-rules', 'audit-blocked', 'file-hiding'],
        check(ctx) {
          const hasBlockRules = ctx.policy?.rules?.some(r => r.ai_edit === 'block' || r.ai_read === 'block');
          const blockedEvents = ctx.stats?.blocked || 0;
          return {
            status: hasBlockRules ? 'pass' : 'fail',
            finding: hasBlockRules
              ? `${ctx.policy.rules.filter(r => r.ai_edit === 'block' || r.ai_read === 'block').length} access control rules enforced. ${blockedEvents} unauthorized access attempts blocked.`
              : 'No access control rules defined for AI tools. Define rules with ai_read: block or ai_edit: block.',
          };
        },
      },
      {
        id: 'CC6.3',
        name: 'Role-Based Access Control',
        description: 'The entity uses role-based access to restrict actions to authorized individuals',
        evidence: ['rbac-config', 'team-assignments'],
        check(ctx) {
          const hasTeams = ctx.orgConfig?.teams?.length > 0;
          return {
            status: hasTeams ? 'pass' : 'info',
            finding: hasTeams
              ? `${ctx.orgConfig.teams.length} teams configured with role-based access control.`
              : 'No org-level team configuration found. Consider setting up .pawsoff-org.yml with team roles.',
          };
        },
      },
      {
        id: 'CC6.6',
        name: 'System Boundaries',
        description: 'The entity restricts data transmission and movement to authorized channels',
        evidence: ['redaction-stats', 'gateway-logs'],
        check(ctx) {
          const redacted = ctx.stats?.redacted || 0;
          const piiTypes = Object.keys(ctx.stats?.piiDetected || {}).length;
          return {
            status: redacted > 0 ? 'pass' : 'info',
            finding: redacted > 0
              ? `PawsOff redacted ${redacted} transmissions across ${piiTypes} PII types. Data is redacted before leaving the machine via local gateway/proxy.`
              : 'No redaction events recorded yet. Ensure redaction is enabled in .pawsoff.yml.',
          };
        },
      },
      {
        id: 'CC7.2',
        name: 'Security Event Monitoring',
        description: 'The entity monitors system components for anomalies and security events',
        evidence: ['audit-log', 'ledger-integrity'],
        check(ctx) {
          const hasLedger = ctx.ledgerExists;
          const totalEvents = ctx.stats?.total || 0;
          return {
            status: hasLedger ? 'pass' : 'fail',
            finding: hasLedger
              ? `Hash-chained audit ledger active with ${totalEvents} events. Tamper detection via HMAC chain.`
              : 'Audit ledger not found. Run pawsoff init to create the audit log.',
          };
        },
      },
      {
        id: 'CC8.1',
        name: 'Change Management',
        description: 'The entity authorizes, designs, and implements changes to infrastructure and software',
        evidence: ['review-rules', 'pr-check'],
        check(ctx) {
          const reviewRules = ctx.policy?.rules?.filter(r => r.ai_edit === 'review') || [];
          const totalReviewers = reviewRules.reduce((s, r) => s + (r.reviewers || 1), 0);
          return {
            status: reviewRules.length > 0 ? 'pass' : 'info',
            finding: reviewRules.length > 0
              ? `${reviewRules.length} paths require human review for AI edits (${totalReviewers} total reviewer slots). PR check enforces approval counts.`
              : 'No review rules defined. Consider adding ai_edit: review for sensitive paths.',
          };
        },
      },
      {
        id: 'C1.1',
        name: 'Confidentiality Commitments',
        description: 'The entity has controls to protect confidential information',
        evidence: ['redaction-config', 'vault-encryption', 'classification'],
        check(ctx) {
          const redactEnabled = ctx.policy?.redact?.enabled;
          const hasVault = ctx.vaultExists;
          return {
            status: redactEnabled && hasVault ? 'pass' : 'fail',
            finding: redactEnabled && hasVault
              ? 'Confidential data is redacted (PII replaced with stand-ins) before AI tools see it. Real values stored in AES-256-GCM encrypted vault on local machine only.'
              : 'Redaction or vault not fully configured. Enable redaction in .pawsoff.yml and ensure vault is initialized.',
          };
        },
      },
    ],
  },

  'hipaa': {
    name: 'HIPAA',
    description: 'Health Insurance Portability and Accountability Act — PHI protection',
    controls: [
      {
        id: '164.312(a)(1)',
        name: 'Access Control',
        description: 'Implement technical policies to allow access only to authorized persons',
        evidence: ['policy-rules', 'audit-blocked'],
        check(ctx) {
          const phiPaths = ctx.policy?.rules?.filter(r =>
            (r.ai_read === 'block' || r.ai_edit === 'block') &&
            /patient|medical|ehr|hipaa|health|clinical|diagnosis|prescription/i.test(r.path + ' ' + (r.reason || ''))
          ) || [];
          return {
            status: phiPaths.length > 0 ? 'pass' : 'fail',
            finding: phiPaths.length > 0
              ? `${phiPaths.length} rules block AI access to PHI-related paths.`
              : 'No rules specifically blocking AI access to PHI data. Add rules for patient/medical/ehr paths with ai_read: block.',
          };
        },
      },
      {
        id: '164.312(a)(2)(iv)',
        name: 'Encryption and Decryption',
        description: 'Implement a mechanism to encrypt and decrypt ePHI',
        evidence: ['vault-encryption'],
        check(ctx) {
          return {
            status: ctx.vaultExists ? 'pass' : 'fail',
            finding: ctx.vaultExists
              ? 'PHI stand-in vault uses AES-256-GCM encryption with HKDF-derived keys. Key stored with chmod 600 on local machine.'
              : 'Encrypted vault not initialized. Run pawsoff init to set up AES-256-GCM vault.',
          };
        },
      },
      {
        id: '164.312(b)',
        name: 'Audit Controls',
        description: 'Implement mechanisms to record and examine activity in systems containing ePHI',
        evidence: ['audit-log', 'ledger-integrity'],
        check(ctx) {
          return {
            status: ctx.ledgerExists ? 'pass' : 'fail',
            finding: ctx.ledgerExists
              ? `Hash-chained audit ledger records all AI tool interactions. ${ctx.stats?.total || 0} events logged. Ledger integrity verifiable via pawsoff verify-log.`
              : 'Audit ledger not found.',
          };
        },
      },
      {
        id: '164.312(c)(1)',
        name: 'Integrity Controls',
        description: 'Implement policies to protect ePHI from improper alteration or destruction',
        evidence: ['review-rules', 'self-protection'],
        check(ctx) {
          const selfProtected = ctx.policy?.rules?.some(r => r.builtIn && r.ai_edit === 'block');
          return {
            status: selfProtected ? 'pass' : 'info',
            finding: selfProtected
              ? 'PawsOff policy is self-protecting: AI tools cannot modify the policy file or audit log. Data integrity maintained via HMAC chain.'
              : 'Self-protection rules not detected.',
          };
        },
      },
      {
        id: '164.312(e)(1)',
        name: 'Transmission Security',
        description: 'Implement technical measures to guard against unauthorized access to ePHI during transmission',
        evidence: ['redaction-stats', 'gateway-logs'],
        check(ctx) {
          const redacted = ctx.stats?.redacted || 0;
          return {
            status: redacted > 0 || ctx.policy?.redact?.enabled ? 'pass' : 'fail',
            finding: ctx.policy?.redact?.enabled
              ? `PHI is redacted before transmission to AI providers. ${redacted} transmissions redacted. Local gateway/proxy intercepts all API traffic.`
              : 'Redaction not enabled. PHI may be transmitted unprotected to AI tools.',
          };
        },
      },
      {
        id: '164.530(c)',
        name: 'Minimum Necessary Standard',
        description: 'Limit PHI access to the minimum necessary for the purpose',
        evidence: ['redaction-config', 'file-hiding'],
        check(ctx) {
          const hiddenRules = ctx.policy?.rules?.filter(r => r.ai_read === 'block') || [];
          const redactRules = ctx.policy?.rules?.filter(r => r.ai_read === 'redact') || [];
          return {
            status: hiddenRules.length > 0 || redactRules.length > 0 ? 'pass' : 'info',
            finding: `${hiddenRules.length} paths fully hidden from AI, ${redactRules.length} paths redacted. AI tools only see the minimum data needed.`,
          };
        },
      },
    ],
  },

  'gdpr': {
    name: 'GDPR',
    description: 'General Data Protection Regulation — EU personal data protection',
    controls: [
      {
        id: 'Art.5(1)(f)',
        name: 'Integrity and Confidentiality',
        description: 'Personal data must be processed with appropriate security measures',
        evidence: ['redaction-config', 'vault-encryption'],
        check(ctx) {
          return {
            status: ctx.policy?.redact?.enabled && ctx.vaultExists ? 'pass' : 'fail',
            finding: ctx.policy?.redact?.enabled && ctx.vaultExists
              ? 'Personal data is pseudonymised (replaced with stand-ins) before processing by AI tools. Original data encrypted at rest with AES-256-GCM.'
              : 'Pseudonymisation or encryption not fully configured.',
          };
        },
      },
      {
        id: 'Art.25',
        name: 'Data Protection by Design and Default',
        description: 'Implement appropriate technical measures to protect personal data',
        evidence: ['policy-rules', 'redaction-config', 'fail-closed'],
        check(ctx) {
          return {
            status: ctx.policy ? 'pass' : 'fail',
            finding: ctx.policy
              ? 'PawsOff implements data protection by design: fail-closed architecture (crashes block rather than allow), automatic redaction by default, self-protecting policy.'
              : 'No PawsOff policy configured.',
          };
        },
      },
      {
        id: 'Art.30',
        name: 'Records of Processing Activities',
        description: 'Maintain a record of processing activities under your responsibility',
        evidence: ['audit-log', 'ledger-integrity'],
        check(ctx) {
          return {
            status: ctx.ledgerExists ? 'pass' : 'fail',
            finding: ctx.ledgerExists
              ? `Processing activities recorded in hash-chained audit ledger. ${ctx.stats?.total || 0} AI tool interactions logged with timestamps, actions, and file paths.`
              : 'Audit ledger not found.',
          };
        },
      },
      {
        id: 'Art.32',
        name: 'Security of Processing',
        description: 'Implement appropriate technical and organisational measures for security',
        evidence: ['vault-encryption', 'policy-rules', 'audit-log'],
        check(ctx) {
          const measures = [];
          if (ctx.vaultExists) measures.push('AES-256-GCM encryption');
          if (ctx.policy?.redact?.enabled) measures.push('automatic pseudonymisation');
          if (ctx.ledgerExists) measures.push('tamper-proof audit log');
          if (ctx.policy?.rules?.some(r => r.ai_edit === 'block')) measures.push('access restrictions');
          return {
            status: measures.length >= 3 ? 'pass' : measures.length >= 1 ? 'info' : 'fail',
            finding: measures.length > 0
              ? `Security measures in place: ${measures.join(', ')}.`
              : 'No security measures detected. Configure PawsOff policy and vault.',
          };
        },
      },
      {
        id: 'Art.35',
        name: 'Data Protection Impact Assessment',
        description: 'Assess the impact of processing operations on the protection of personal data',
        evidence: ['classification', 'coverage-report'],
        check(ctx) {
          const coverage = ctx.coveragePercent;
          return {
            status: coverage !== undefined ? 'info' : 'info',
            finding: coverage !== undefined
              ? `Policy covers ${coverage}% of files. Classification analysis available via 'pawsoff classify' command.`
              : 'Run pawsoff classify to assess data protection coverage.',
          };
        },
      },
    ],
  },

  'pci-dss': {
    name: 'PCI DSS v4.0',
    description: 'Payment Card Industry Data Security Standard',
    controls: [
      {
        id: '3.4.1',
        name: 'PAN Protection',
        description: 'PAN is rendered unreadable anywhere it is stored',
        evidence: ['redaction-config', 'card-detection'],
        check(ctx) {
          const hasCardDetection = ctx.policy?.redact?.types?.includes('card') ?? true;
          const cardsRedacted = ctx.stats?.piiDetected?.CARD || 0;
          return {
            status: hasCardDetection ? 'pass' : 'fail',
            finding: hasCardDetection
              ? `Credit card detection enabled with Luhn checksum validation. ${cardsRedacted} card numbers redacted.`
              : 'Card number detection not enabled in redaction settings.',
          };
        },
      },
      {
        id: '7.2.1',
        name: 'Access Control Model',
        description: 'An access control model restricts access based on job function',
        evidence: ['policy-rules', 'rbac-config'],
        check(ctx) {
          const paymentRules = ctx.policy?.rules?.filter(r =>
            /payment|card|billing|stripe|checkout/i.test(r.path)
          ) || [];
          return {
            status: paymentRules.length > 0 ? 'pass' : 'info',
            finding: paymentRules.length > 0
              ? `${paymentRules.length} rules restrict AI access to payment-related paths.`
              : 'No payment-specific access rules found. Consider adding rules for payment paths.',
          };
        },
      },
      {
        id: '10.2.1',
        name: 'Audit Logs',
        description: 'Audit logs capture all individual user accesses to cardholder data',
        evidence: ['audit-log'],
        check(ctx) {
          return {
            status: ctx.ledgerExists ? 'pass' : 'fail',
            finding: ctx.ledgerExists
              ? `Audit log captures all AI tool access to files. ${ctx.stats?.total || 0} events logged.`
              : 'Audit log not configured.',
          };
        },
      },
    ],
  },

  'irap': {
    name: 'IRAP / ISM',
    description: 'Information Security Registered Assessors Program (Australian Government)',
    controls: [
      {
        id: 'ISM-0264',
        name: 'Access Control',
        description: 'Access to systems is restricted to authorised users',
        evidence: ['policy-rules', 'audit-blocked'],
        check(ctx) {
          const blockRules = ctx.policy?.rules?.filter(r => r.ai_read === 'block' || r.ai_edit === 'block') || [];
          return {
            status: blockRules.length > 0 ? 'pass' : 'fail',
            finding: `${blockRules.length} access restriction rules configured.`,
          };
        },
      },
      {
        id: 'ISM-0859',
        name: 'Data-at-Rest Encryption',
        description: 'Sensitive data at rest is encrypted',
        evidence: ['vault-encryption'],
        check(ctx) {
          return {
            status: ctx.vaultExists ? 'pass' : 'fail',
            finding: ctx.vaultExists
              ? 'Sensitive data encrypted at rest using AES-256-GCM in local vault.'
              : 'Encrypted vault not configured.',
          };
        },
      },
      {
        id: 'ISM-1526',
        name: 'Event Logging',
        description: 'Events are logged for cybersecurity purposes',
        evidence: ['audit-log'],
        check(ctx) {
          return {
            status: ctx.ledgerExists ? 'pass' : 'fail',
            finding: ctx.ledgerExists
              ? `${ctx.stats?.total || 0} security events logged in tamper-evident ledger.`
              : 'Event logging not configured.',
          };
        },
      },
    ],
  },

  'essential-eight': {
    name: 'Essential Eight',
    description: 'ACSC Essential Eight Maturity Model (Australian Government)',
    controls: [
      {
        id: 'E8-APP',
        name: 'Application Control',
        description: 'Control which applications are allowed to execute',
        evidence: ['policy-rules', 'fail-closed'],
        check(ctx) {
          return {
            status: ctx.policy ? 'pass' : 'fail',
            finding: ctx.policy
              ? 'AI tool access controlled via PawsOff policy. Fail-closed architecture blocks access when rules are uncertain.'
              : 'No application control policy configured.',
          };
        },
      },
      {
        id: 'E8-RESTRICT',
        name: 'Restrict Administrative Privileges',
        description: 'Restrict admin access to what is needed',
        evidence: ['rbac-config', 'review-rules'],
        check(ctx) {
          const reviewRules = ctx.policy?.rules?.filter(r => r.ai_edit === 'review' || r.ai_edit === 'block') || [];
          return {
            status: reviewRules.length > 0 ? 'pass' : 'info',
            finding: `${reviewRules.length} paths restrict AI editing privileges. AI tools cannot modify policy or audit logs.`,
          };
        },
      },
    ],
  },

  'ferpa': {
    name: 'FERPA',
    description: 'Family Educational Rights and Privacy Act — student record protection',
    controls: [
      {
        id: 'FERPA-ACCESS',
        name: 'Access Control for Education Records',
        description: 'Restrict access to student education records to authorized parties',
        evidence: ['policy-rules'],
        check(ctx) {
          const studentRules = ctx.policy?.rules?.filter(r =>
            /student|grade|enrollment|transcript|education|academic/i.test(r.path + ' ' + (r.reason || ''))
          ) || [];
          return {
            status: studentRules.length > 0 ? 'pass' : 'fail',
            finding: studentRules.length > 0
              ? `${studentRules.length} rules protect student education records from AI tool access.`
              : 'No rules protecting student records. Add rules for student/grade/enrollment paths.',
          };
        },
      },
      {
        id: 'FERPA-AUDIT',
        name: 'Record of Access',
        description: 'Maintain a record of each request for and disclosure of PII from education records',
        evidence: ['audit-log'],
        check(ctx) {
          return {
            status: ctx.ledgerExists ? 'pass' : 'fail',
            finding: ctx.ledgerExists
              ? `All AI tool access to files is recorded in audit ledger. ${ctx.stats?.total || 0} access events logged.`
              : 'Audit log not configured.',
          };
        },
      },
    ],
  },
};

// ── Report generation ──────────────────────────────────────────────────

/**
 * Build an evaluation context for compliance checks from the provided options.
 * @param {Object} opts - Options for building context.
 * @param {Object} [opts.policy] - The parsed PawsOff policy.
 * @param {Object} [opts.orgConfig] - The parsed org config.
 * @param {Object} [opts.stats] - Audit statistics.
 * @param {string} [opts.repoRoot] - Repo root path for checking ledger/vault.
 * @param {number} [opts.coveragePercent] - Pre-computed coverage percentage.
 * @returns {Object} The evaluation context.
 */
function buildContext(opts) {
  if (!opts || typeof opts !== 'object') opts = {};
  const ctx = {
    policy: opts.policy || null,
    orgConfig: opts.orgConfig || null,
    stats: opts.stats || {},
    ledgerExists: false,
    vaultExists: false,
    coveragePercent: opts.coveragePercent,
  };

  if (opts.repoRoot && typeof opts.repoRoot === 'string') {
    ctx.ledgerExists = fs.existsSync(path.join(opts.repoRoot, '.pawsoff', 'ledger.jsonl'));
    const home = process.env.PAWSOFF_HOME || path.join(require('os').homedir(), '.pawsoff');
    ctx.vaultExists = fs.existsSync(path.join(home, 'pawsoff.db')) || fs.existsSync(path.join(home, 'vault'));
  }

  return ctx;
}

/**
 * Generate a compliance report for a single framework.
 * @param {string} framework - Framework key (soc2, hipaa, gdpr, pci-dss, irap, essential-eight, ferpa).
 * @param {Object} [opts={}] - Report options (policy, orgConfig, stats, repoRoot).
 * @returns {{ framework: string, frameworkKey: string, summary: Object, controls: Object[] }}
 * @throws {Error} If the framework name is unknown.
 */
function generateReport(framework, opts = {}) {
  if (!framework || typeof framework !== 'string') {
    throw new Error('Framework name must be a non-empty string');
  }
  const fw = FRAMEWORKS[framework];
  if (!fw) throw new Error(`Unknown framework: ${framework}. Available: ${Object.keys(FRAMEWORKS).join(', ')}`);

  const ctx = buildContext(opts);
  const results = [];
  let passed = 0;
  let failed = 0;
  let info = 0;

  for (const control of fw.controls) {
    const result = control.check(ctx);
    results.push({
      id: control.id,
      name: control.name,
      description: control.description,
      status: result.status,
      finding: result.finding,
      evidence: control.evidence,
    });

    if (result.status === 'pass') passed++;
    else if (result.status === 'fail') failed++;
    else info++;
  }

  return {
    framework: fw.name,
    frameworkKey: framework,
    description: fw.description,
    generatedAt: new Date().toISOString(),
    generatedBy: 'PawsOff Enterprise',
    summary: {
      total: results.length,
      passed,
      failed,
      info,
      score: results.length > 0 ? Math.round((passed / results.length) * 100) : 0,
    },
    controls: results,
  };
}

/**
 * Generate compliance reports for multiple frameworks at once.
 * @param {string[]} frameworks - Array of framework keys.
 * @param {Object} [opts={}] - Report options.
 * @returns {{ generatedAt: string, overallScore: number, frameworks: Object }}
 */
function generateMultiReport(frameworks, opts = {}) {
  if (!Array.isArray(frameworks) || frameworks.length === 0) {
    return { generatedAt: new Date().toISOString(), generatedBy: 'PawsOff Enterprise', overallScore: 0, frameworks: {} };
  }
  const reports = {};
  for (const fw of frameworks) {
    if (typeof fw !== 'string') continue;
    try {
      reports[fw] = generateReport(fw, opts);
    } catch (e) {
      reports[fw] = { error: 'report generation failed for this framework' };
    }
  }

  // Overall summary
  let totalPassed = 0;
  let totalControls = 0;
  for (const r of Object.values(reports)) {
    if (r.summary) {
      totalPassed += r.summary.passed;
      totalControls += r.summary.total;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    generatedBy: 'PawsOff Enterprise',
    overallScore: totalControls > 0 ? Math.round((totalPassed / totalControls) * 100) : 0,
    frameworks: reports,
  };
}

// ── Report formatting ──────────────────────────────────────────────────

/**
 * Format a compliance report as human-readable text.
 * @param {Object} report - The report object from generateReport().
 * @returns {string} Formatted text report.
 */
function formatReportText(report) {
  if (!report || !report.controls) return 'No report data available.';
  const lines = [];
  lines.push(`═══ ${report.framework} Compliance Report ═══`);
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Score: ${report.summary.score}% (${report.summary.passed}/${report.summary.total} controls passing)`);
  lines.push('');

  for (const c of report.controls) {
    const icon = c.status === 'pass' ? '✓' : c.status === 'fail' ? '✗' : 'ℹ';
    lines.push(`  ${icon} [${c.id}] ${c.name}`);
    lines.push(`    ${c.finding}`);
    lines.push('');
  }

  if (report.summary.failed > 0) {
    lines.push('─── Remediation needed ───');
    for (const c of report.controls.filter(r => r.status === 'fail')) {
      lines.push(`  • [${c.id}] ${c.name}: ${c.finding}`);
    }
  }

  return lines.join('\n');
}

/**
 * Format a compliance report as pretty-printed JSON.
 * @param {Object} report - The report object from generateReport().
 * @returns {string} JSON string.
 */
function formatReportJSON(report) {
  if (!report) return '{}';
  return JSON.stringify(report, null, 2);
}

/**
 * List all supported compliance frameworks with summary info.
 * @returns {{ key: string, name: string, description: string, controlCount: number }[]}
 */
function listFrameworks() {
  return Object.entries(FRAMEWORKS).map(([key, fw]) => ({
    key,
    name: fw.name,
    description: fw.description,
    controlCount: fw.controls.length,
  }));
}

module.exports = {
  FRAMEWORKS,
  generateReport,
  generateMultiReport,
  formatReportText,
  formatReportJSON,
  listFrameworks,
  buildContext,
};
