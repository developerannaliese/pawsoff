'use strict';

// Document ingestion pipeline for PawsOff Enterprise.
//
// Feed in company documents — contracts, HR files, medical records, legal
// briefs, financial reports — and PawsOff extracts the text, scans for
// PII patterns, and generates custom training data so the local model
// learns what your organisation considers sensitive.
//
// Supported formats:
//   - PDF (via pdftotext from poppler)
//   - Word .docx (via built-in unzip + XML parsing)
//   - Images .png/.jpg/.tiff (via macOS Vision OCR or Tesseract)
//   - Plain text / CSV / JSON / YAML
//   - Scanned PDFs (OCR the pages as images)
//
// The pipeline:
//   1. Extract text from each document
//   2. Split into chunks (paragraphs or sliding window)
//   3. Run PawsOff's pattern detectors on each chunk
//   4. Run the local model (if available) for context-aware detection
//   5. Generate labeled training examples from findings
//   6. Output a company-specific training JSONL file
//
// No document content ever leaves the machine. The extracted text is
// processed in memory and only the training examples are written to disk.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// ── Text extraction ────────────────────────────────────────────────────

function extractText(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const abs = path.resolve(filePath);

  if (!fs.existsSync(abs)) {
    throw new Error(`File not found: ${filePath}`);
  }

  switch (ext) {
    case '.pdf':  return extractPDF(abs);
    case '.docx': return extractDocx(abs);
    case '.doc':  return extractDoc(abs);
    case '.png':
    case '.jpg':
    case '.jpeg':
    case '.tiff':
    case '.tif':
    case '.bmp':  return extractImage(abs);
    case '.csv':
    case '.tsv':
    case '.txt':
    case '.md':
    case '.json':
    case '.yml':
    case '.yaml': return fs.readFileSync(abs, 'utf8');
    default:
      // Try reading as text
      try {
        const buf = fs.readFileSync(abs);
        if (buf.slice(0, 8000).some(b => b === 0)) {
          throw new Error(`Binary file not supported: ${ext}`);
        }
        return buf.toString('utf8');
      } catch (e) {
        throw new Error(`Cannot extract text from ${ext}: ${e.message}`);
      }
  }
}

function extractPDF(filePath) {
  // Try pdftotext (from poppler) first — it preserves layout
  try {
    return execFileSync('pdftotext', ['-layout', filePath, '-'], {
      encoding: 'utf8', timeout: 30000, maxBuffer: 50 * 1024 * 1024,
    });
  } catch (e) {
    // Fall back to basic extraction without layout
    try {
      return execFileSync('pdftotext', [filePath, '-'], {
        encoding: 'utf8', timeout: 30000, maxBuffer: 50 * 1024 * 1024,
      });
    } catch (e2) {
      throw new Error('PDF extraction requires pdftotext (poppler). Install: brew install poppler');
    }
  }
}

function extractDocx(filePath) {
  // .docx is a ZIP of XML files. Extract word/document.xml and strip tags.
  try {
    const xml = execFileSync('unzip', ['-p', filePath, 'word/document.xml'], {
      encoding: 'utf8', timeout: 15000, maxBuffer: 50 * 1024 * 1024,
    });
    // Strip XML tags, decode entities, normalise whitespace
    return xml
      .replace(/<w:br[^>]*\/>/gi, '\n')
      .replace(/<w:p[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch (e) {
    throw new Error(`DOCX extraction failed: ${e.message}`);
  }
}

function extractDoc(filePath) {
  // .doc (legacy) — try textutil on macOS, antiword elsewhere
  try {
    return execFileSync('textutil', ['-convert', 'txt', '-stdout', filePath], {
      encoding: 'utf8', timeout: 15000,
    });
  } catch (e) {
    try {
      return execFileSync('antiword', [filePath], {
        encoding: 'utf8', timeout: 15000,
      });
    } catch (e2) {
      throw new Error('Legacy .doc extraction requires textutil (macOS) or antiword');
    }
  }
}

function extractImage(filePath) {
  // Try macOS Vision framework first (best quality, no install needed)
  if (process.platform === 'darwin') {
    try {
      const swift = `
import Vision
import Foundation
let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let img = CGImageSourceCreateWithURL(url as CFURL, nil),
      let cgImage = CGImageSourceCreateImageAtIndex(img, 0, nil) else { exit(1) }
let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.usesLanguageCorrection = true
try VNImageRequestHandler(cgImage: cgImage).perform([req])
let text = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\\n")
print(text)
`;
      return execFileSync('swift', ['-e', swift, filePath], {
        encoding: 'utf8', timeout: 30000,
      });
    } catch (e) {
      // Fall through to Tesseract
    }
  }

  // Tesseract OCR (cross-platform)
  try {
    return execFileSync('tesseract', [filePath, 'stdout', '-l', 'eng'], {
      encoding: 'utf8', timeout: 60000,
    });
  } catch (e) {
    throw new Error('Image OCR requires either macOS (Vision) or Tesseract. Install: brew install tesseract');
  }
}

// ── Chunking ───────────────────────────────────────────────────────────
// Split extracted text into chunks suitable for training examples.
// Each chunk should be a self-contained passage, like a paragraph or
// a section of a document.

function chunkText(text, opts = {}) {
  const maxChunkSize = opts.maxChunkSize || 500;  // characters
  const overlap = opts.overlap || 50;

  // First try splitting by paragraphs
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 20);

  if (paragraphs.length > 0 && paragraphs.every(p => p.length <= maxChunkSize * 2)) {
    // Paragraphs are a good size — use them
    return paragraphs.map(p => p.trim()).filter(p => p.length >= 30);
  }

  // Fall back to sliding window for long documents
  const chunks = [];
  let pos = 0;
  while (pos < text.length) {
    const end = Math.min(pos + maxChunkSize, text.length);
    // Try to break at a sentence boundary
    let breakAt = end;
    if (end < text.length) {
      const slice = text.slice(pos, end);
      const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('.\n'));
      if (lastPeriod > maxChunkSize * 0.5) breakAt = pos + lastPeriod + 1;
    }
    const chunk = text.slice(pos, breakAt).trim();
    if (chunk.length >= 30) chunks.push(chunk);
    pos = breakAt - overlap;
    if (pos >= text.length) break;
  }

  return chunks;
}

// ── PII scanning of chunks ─────────────────────────────────────────────

function scanChunk(chunk, opts = {}) {
  const { findAll } = require('./redact');
  const findings = findAll(chunk, {
    types: opts.types || require('./redact').ALL_TYPES,
  });

  // Optionally run local model too
  if (opts.localModel) {
    try {
      const { detectWithLocalModel } = require('./local-model');
      const modelFindings = detectWithLocalModel(chunk, {
        localModel: opts.localModel,
        localModelUrl: opts.localModelUrl,
        timeoutMs: opts.timeoutMs || 15000,
      });
      findings.push(...modelFindings);
    } catch (e) {
      // Model not available — pattern findings are still useful
    }
  }

  return findings;
}

// ── Training example generation from documents ─────────────────────────

function findingsToTrainingExample(chunk, findings) {
  if (findings.length === 0) {
    return { prompt: chunk, completion: '{"items":[]}' };
  }

  const items = findings.map(f => ({
    type: (f.label || f.type || 'CONFIDENTIAL').toUpperCase(),
    text: chunk.slice(f.start, f.end),
  }));

  // De-duplicate
  const seen = new Set();
  const unique = items.filter(it => {
    const key = `${it.type}:${it.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    prompt: chunk,
    completion: JSON.stringify({ items: unique }),
  };
}

// ── Full ingestion pipeline ────────────────────────────────────────────

function ingestDocument(filePath, opts = {}) {
  const text = extractText(filePath);
  const chunks = chunkText(text, opts);
  const examples = [];

  for (const chunk of chunks) {
    const findings = scanChunk(chunk, opts);
    const example = findingsToTrainingExample(chunk, findings);
    examples.push({
      ...example,
      source: path.basename(filePath),
      chunkIndex: examples.length,
      findingCount: findings.length,
    });
  }

  return {
    file: filePath,
    textLength: text.length,
    chunkCount: chunks.length,
    examplesWithFindings: examples.filter(e => e.findingCount > 0).length,
    examplesClean: examples.filter(e => e.findingCount === 0).length,
    examples,
  };
}

function ingestDirectory(dirPath, opts = {}) {
  const supportedExts = new Set([
    '.pdf', '.docx', '.doc', '.txt', '.csv', '.tsv', '.md',
    '.json', '.yml', '.yaml', '.png', '.jpg', '.jpeg', '.tiff', '.tif',
  ]);
  const results = [];
  const errors = [];

  function walk(dir) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (supportedExts.has(path.extname(entry.name).toLowerCase())) {
          try {
            results.push(ingestDocument(full, opts));
          } catch (e) {
            errors.push({ file: full, error: e.message });
          }
        }
      }
    } catch (e) {
      errors.push({ file: dir, error: e.message });
    }
  }

  walk(path.resolve(dirPath));

  const allExamples = results.flatMap(r => r.examples);
  return {
    filesProcessed: results.length,
    filesErrored: errors.length,
    totalChunks: allExamples.length,
    totalFindings: allExamples.reduce((s, e) => s + e.findingCount, 0),
    examples: allExamples,
    errors,
  };
}

function writeIngestedTrainingData(result, outputPath) {
  const lines = result.examples.map(e =>
    JSON.stringify({ prompt: e.prompt, completion: e.completion })
  );
  fs.writeFileSync(outputPath, lines.join('\n') + '\n');
  return {
    path: outputPath,
    exampleCount: result.examples.length,
    withFindings: result.examples.filter(e => e.findingCount > 0).length,
  };
}

module.exports = {
  extractText,
  extractPDF,
  extractDocx,
  extractImage,
  chunkText,
  scanChunk,
  ingestDocument,
  ingestDirectory,
  writeIngestedTrainingData,
};
