'use strict';

// Company-specific prompt generation for PawsOff Enterprise.
//
// Organisations have their own sensitive terms that a generic PII detector
// won't know about: internal project codenames, unreleased product names,
// client nicknames, internal metrics, proprietary jargon. This module lets
// an org define those terms and generates custom fine-tuning data so the
// local model learns what's confidential in *their* world.
//
// Three sources of company-specific terms:
//   1. Explicit term lists in .pawsoff-org.yml (simplest)
//   2. Document ingestion — feed in PDFs, Word docs, scanned images
//   3. Auto-discovery from code and config files
//
// Output: JSONL training examples that can be appended to the base
// training data and used to fine-tune a company-specific model.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ── Term definitions ───────────────────────────────────────────────────
// A term has: text, type (what it is), context (where it appears),
// and sensitivity (how bad it would be if it leaked).

const TERM_TYPES = [
  'project-name',       // internal codenames: Project Atlas, Operation Sunrise
  'product-name',       // unreleased products: Widget Pro, PlatformX
  'client-name',        // client/customer names the model should catch
  'metric',             // internal metrics: ARR, churn rate, NPS scores
  'financial-figure',   // specific dollar amounts, revenue targets
  'employee-name',      // names the model should always catch
  'code-term',          // internal API names, service names, DB table names
  'credential-pattern', // company-specific key/token formats
  'medical-term',       // org-specific medical terminology
  'legal-term',         // case numbers, matter references
  'custom',             // anything else
];

// ── Loading company terms ──────────────────────────────────────────────
// Terms can be defined in .pawsoff-org.yml under the "terms" key:
//
//   terms:
//     - text: "Project Atlas"
//       type: project-name
//       sensitivity: high
//     - text: "Widget Pro"
//       type: product-name
//     - pattern: "PROJ-\\d{4}"
//       type: project-name
//       label: "PROJECT_ID"

function loadTerms(orgConfigPath) {
  try {
    const { parseYaml } = require('./yaml');
    const raw = parseYaml(fs.readFileSync(orgConfigPath, 'utf8'));
    if (!raw || !Array.isArray(raw.terms)) return [];

    return raw.terms.map(t => ({
      text: t.text || null,
      pattern: t.pattern || null,
      type: TERM_TYPES.includes(t.type) ? t.type : 'custom',
      label: (t.label || t.type || 'CONFIDENTIAL').toUpperCase(),
      sensitivity: t.sensitivity || 'high',
      context: t.context || null,
    })).filter(t => t.text || t.pattern);
  } catch (e) {
    return [];
  }
}

// ── Training data generation ───────────────────────────────────────────
// Takes company terms and generates labeled training examples in the
// JSONL format the model expects. Uses templates to create realistic
// contexts where these terms might appear.

const TEMPLATES = {
  'project-name': [
    'Meeting notes: {name} presented the {term} update. {name2} raised concerns about timeline.',
    'The {term} team needs two more engineers for Q{q} delivery.',
    'Slack: @{handle} — can you review the {term} architecture doc before Thursday?',
    'Board update: {term} is on track for {month} launch. Budget utilisation at {pct}%.',
    'Risk register: {term} has 3 open blockers. Escalated to {name} for resolution.',
    'JIRA: {term}-{num} — Migrate user data to new schema. Assigned to {name}.',
  ],
  'product-name': [
    'Product brief: {term} targets the {industry} segment. Launch planned for {month} {year}.',
    'Customer feedback on {term} beta: "The onboarding flow needs work." — {name}',
    'Revenue projection: {term} expected to generate ${amount}K ARR by end of {year}.',
    'Competitive analysis: {term} vs {competitor} — our edge is {feature}.',
  ],
  'client-name': [
    'Account review: {term} renewed for ${amount}K/year. Main contact: {name}.',
    'Escalation from {term}: their API integration is returning 500s. Assigned to {name}.',
    'NDA signed with {term}. POC starts {month} {day}.',
    'Churn risk: {term} has not logged in for 30 days. CSM: {name}.',
  ],
  'metric': [
    'Weekly metrics: {term} is {value}, {direction} from last week.',
    'Dashboard alert: {term} crossed the {threshold} threshold.',
    'Investor update: {term} hit {value} this quarter, ahead of target.',
    'OKR review: {term} at {pct}% of goal. {name} to present remediation plan.',
  ],
  'financial-figure': [
    'Board memo: {term} approved by finance. Payment due {month} {day}.',
    'Budget variance: {term} is {pct}% over plan. {name} reviewing.',
    'Forecast update: {term} revised {direction} based on Q{q} actuals.',
  ],
  'medical-term': [
    'Patient notes: Diagnosis of {term}. Treatment plan discussed with {name}.',
    'Referral to specialist for {term} management. Follow-up in {weeks} weeks.',
    'Lab results indicate {term}. Physician: Dr. {name}.',
  ],
  'legal-term': [
    'Matter update: {term} — settlement conference scheduled for {month} {day}.',
    'Discovery request filed for {term}. Deadline: {month} {day}, {year}.',
    'Privileged: {term} opinion letter drafted by {name}.',
  ],
};

// Name pools for realistic examples
const NAMES = [
  'Sarah Kim', 'James Chen', 'Rebecca Foster', 'Michael Torres',
  'Angela Martinez', 'David Park', 'Kate Morrison', 'Ben Crawford',
  'Hannah Williams', 'Thomas Lee', 'Priya Sharma', 'Daniel Walker',
  'Sophie Anderson', 'Nathan Clarke', 'Emma Richardson', 'Liam Patel',
  'Yuki Tanaka', 'Peter Dawson', 'Lisa Tran', 'Robert Marsh',
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const INDUSTRIES = ['healthcare', 'fintech', 'edtech', 'enterprise', 'government', 'legal'];
const COMPETITORS = ['Acme Corp', 'TechCo', 'DataSync', 'CloudBase', 'SecureNet'];
const FEATURES = ['speed', 'compliance', 'local-first architecture', 'pricing', 'security'];
const HANDLES = ['sarah.k', 'james.c', 'becca.f', 'mike.t', 'angela.m'];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

function fillTemplate(template, term) {
  const name = pick(NAMES);
  const name2 = pick(NAMES.filter(n => n !== name));
  return template
    .replace(/\{term\}/g, term.text)
    .replace(/\{name\}/g, name)
    .replace(/\{name2\}/g, name2)
    .replace(/\{handle\}/g, pick(HANDLES))
    .replace(/\{month\}/g, pick(MONTHS))
    .replace(/\{year\}/g, String(2025 + randInt(0, 2)))
    .replace(/\{day\}/g, String(randInt(1, 28)))
    .replace(/\{q\}/g, String(randInt(1, 4)))
    .replace(/\{num\}/g, String(randInt(100, 9999)))
    .replace(/\{pct\}/g, String(randInt(10, 95)))
    .replace(/\{amount\}/g, String(randInt(50, 999)))
    .replace(/\{value\}/g, `${randInt(1, 999)}${pick(['K', 'M', '%', ''])}`)
    .replace(/\{direction\}/g, pick(['up', 'down']))
    .replace(/\{threshold\}/g, pick(['warning', 'critical', 'target']))
    .replace(/\{weeks\}/g, String(randInt(2, 12)))
    .replace(/\{industry\}/g, pick(INDUSTRIES))
    .replace(/\{competitor\}/g, pick(COMPETITORS))
    .replace(/\{feature\}/g, pick(FEATURES));
}

function generateExamplesForTerm(term, count = 5) {
  const templates = TEMPLATES[term.type] || TEMPLATES['project-name'];
  const examples = [];

  for (let i = 0; i < count; i++) {
    const template = pick(templates);
    const prompt = fillTemplate(template, term);

    // Build the expected completion
    const items = [];

    // The term itself
    if (prompt.includes(term.text)) {
      items.push({ type: term.label, text: term.text });
    }

    // Names that appear in the generated text
    for (const name of NAMES) {
      if (prompt.includes(name)) {
        items.push({ type: 'NAME', text: name });
      }
    }

    // Financial amounts
    const dollarMatch = prompt.match(/\$[\d,.]+[KMB]?/g);
    if (dollarMatch) {
      for (const m of dollarMatch) {
        items.push({ type: 'CONFIDENTIAL', text: m });
      }
    }

    examples.push({
      prompt,
      completion: JSON.stringify({ items }),
    });
  }

  return examples;
}

function generateTrainingData(terms, opts = {}) {
  const examplesPerTerm = opts.examplesPerTerm || 5;
  const all = [];

  for (const term of terms) {
    if (!term.text) continue; // skip pattern-only terms
    const examples = generateExamplesForTerm(term, examplesPerTerm);
    all.push(...examples);
  }

  // Add negative examples (benign text that mentions similar words)
  const negatives = [
    'The project management tool supports Kanban and Scrum workflows.',
    'Our tech stack includes React, Node.js, and PostgreSQL.',
    'The deployment pipeline runs ESLint, TypeScript checks, and 500 unit tests.',
    'Set up monitoring with CloudWatch alarms for CPU and memory usage.',
    'The API rate limit is 1000 requests per minute per client.',
  ];
  for (const neg of negatives) {
    all.push({ prompt: neg, completion: '{"items":[]}' });
  }

  return all;
}

function writeTrainingData(examples, outputPath) {
  const lines = examples.map(e => JSON.stringify(e));
  fs.writeFileSync(outputPath, lines.join('\n') + '\n');
  return { count: examples.length, path: outputPath };
}

// ── Custom redaction patterns from terms ────────────────────────────────
// Generates redact.custom entries for the policy from the company's terms.

function termsToCustomPatterns(terms) {
  const patterns = [];

  for (const term of terms) {
    if (term.pattern) {
      patterns.push({
        label: term.label,
        pattern: term.pattern,
        near: term.context ? [term.context] : null,
      });
    } else if (term.text && term.text.length >= 3) {
      // Escape regex special characters and create a literal pattern
      const escaped = term.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      patterns.push({
        label: term.label,
        pattern: `\\b${escaped}\\b`,
      });
    }
  }

  return patterns;
}

module.exports = {
  TERM_TYPES,
  loadTerms,
  generateExamplesForTerm,
  generateTrainingData,
  writeTrainingData,
  termsToCustomPatterns,
};
