// PawsOff Chrome Extension — Content Script
// Scans pasted/submitted text for PII before it reaches AI web apps.

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // PII detection patterns
  // ---------------------------------------------------------------------------

  const PII_PATTERNS = [
    {
      name: "Email",
      regex: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g,
    },
    {
      name: "Phone",
      regex: /(?:\+?\d{1,3}[\s\-]?)?\(?\d{2,4}\)?[\s\-]?\d{3,4}[\s\-]?\d{3,4}/g,
      validate: (match) => match.replace(/\D/g, "").length >= 8,
    },
    {
      name: "Credit Card",
      regex: /\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b/g,
      validate: (match) => luhn(match.replace(/\D/g, "")),
    },
    {
      name: "AU TFN",
      regex: /\b\d{3}[\s\-]?\d{3}[\s\-]?\d{3}\b/g,
      validate: (match) => tfnChecksum(match.replace(/\D/g, "")),
    },
    {
      name: "API Key",
      regex: /(?:sk|pk|api|key|token|secret|bearer)[-_]?[A-Za-z0-9\-_]{20,}/gi,
    },
  ];

  // ---------------------------------------------------------------------------
  // Luhn algorithm for credit card validation
  // ---------------------------------------------------------------------------

  function luhn(digits) {
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let alternate = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let n = parseInt(digits[i], 10);
      if (alternate) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      alternate = !alternate;
    }
    return sum % 10 === 0;
  }

  // ---------------------------------------------------------------------------
  // Australian Tax File Number checksum (weights: 1,4,3,7,5,8,6,9,10)
  // ---------------------------------------------------------------------------

  function tfnChecksum(digits) {
    if (digits.length !== 9) return false;
    const weights = [1, 4, 3, 7, 5, 8, 6, 9, 10];
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += parseInt(digits[i], 10) * weights[i];
    }
    return sum % 11 === 0;
  }

  // ---------------------------------------------------------------------------
  // Scan text and return an array of { name, value, start, end }
  // ---------------------------------------------------------------------------

  function scanText(text) {
    const findings = [];
    for (const pattern of PII_PATTERNS) {
      const re = new RegExp(pattern.regex.source, pattern.regex.flags);
      let m;
      while ((m = re.exec(text)) !== null) {
        if (pattern.validate && !pattern.validate(m[0])) continue;
        findings.push({
          name: pattern.name,
          value: m[0],
          start: m.index,
          end: m.index + m[0].length,
        });
      }
    }
    return findings;
  }

  // ---------------------------------------------------------------------------
  // Banner UI
  // ---------------------------------------------------------------------------

  let currentBanner = null;
  let autoDismissTimer = null;

  function removeBanner() {
    if (autoDismissTimer) clearTimeout(autoDismissTimer);
    if (currentBanner) {
      currentBanner.classList.add("pawsoff-slide-up");
      setTimeout(() => {
        currentBanner?.remove();
        currentBanner = null;
      }, 300);
    }
  }

  function showBanner(findings, inputEl) {
    removeBanner();

    const count = findings.length;
    const banner = document.createElement("div");
    banner.className = "pawsoff-banner";

    const msg = document.createElement("span");
    msg.className = "pawsoff-msg";
    msg.textContent = `PawsOff: Found ${count} personal value${count !== 1 ? "s" : ""} in your message.`;

    const reviewBtn = document.createElement("button");
    reviewBtn.className = "pawsoff-btn pawsoff-btn-review";
    reviewBtn.textContent = "Review";

    const sendBtn = document.createElement("button");
    sendBtn.className = "pawsoff-btn pawsoff-btn-send";
    sendBtn.textContent = "Send anyway";

    banner.appendChild(msg);
    banner.appendChild(reviewBtn);
    banner.appendChild(sendBtn);
    document.body.appendChild(banner);
    currentBanner = banner;

    // Force reflow for animation
    banner.offsetHeight; // eslint-disable-line no-unused-expressions
    banner.classList.add("pawsoff-visible");

    // Review: highlight PII in the input element
    reviewBtn.addEventListener("click", () => {
      highlightPII(findings, inputEl);
      removeBanner();
    });

    // Send anyway: just dismiss
    sendBtn.addEventListener("click", () => {
      removeBanner();
    });

    // Auto-dismiss after 10 seconds
    autoDismissTimer = setTimeout(removeBanner, 10000);
  }

  // ---------------------------------------------------------------------------
  // Highlight PII inside a textarea or contenteditable
  // ---------------------------------------------------------------------------

  function highlightPII(findings, inputEl) {
    if (!inputEl) return;

    // For contenteditable elements (Claude, ChatGPT use these)
    if (inputEl.getAttribute("contenteditable") === "true") {
      const text = inputEl.innerText;
      // Sort findings by start position descending so we can splice without
      // shifting indices.
      const sorted = [...findings].sort((a, b) => b.start - a.start);
      let html = escapeHtml(text);
      // We need to work on the escaped string — recalculate positions.
      // Simpler approach: rebuild from scratch.
      html = rebuildWithHighlights(text, findings);
      inputEl.innerHTML = html;
    } else if (inputEl.tagName === "TEXTAREA") {
      // Textareas can't render HTML. Create an overlay.
      showTextareaOverlay(findings, inputEl);
    }
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function rebuildWithHighlights(text, findings) {
    // Merge overlapping ranges, then build HTML.
    const sorted = [...findings].sort((a, b) => a.start - b.start);
    let result = "";
    let cursor = 0;
    for (const f of sorted) {
      if (f.start < cursor) continue; // skip overlapping
      result += escapeHtml(text.slice(cursor, f.start));
      result += `<span class="pawsoff-highlight" title="${f.name}">${escapeHtml(text.slice(f.start, f.end))}</span>`;
      cursor = f.end;
    }
    result += escapeHtml(text.slice(cursor));
    return result;
  }

  function showTextareaOverlay(findings, textarea) {
    // Create a positioned overlay that mirrors the textarea text with highlights
    const overlay = document.createElement("div");
    overlay.className = "pawsoff-textarea-overlay";

    const rect = textarea.getBoundingClientRect();
    const styles = window.getComputedStyle(textarea);

    Object.assign(overlay.style, {
      position: "absolute",
      top: rect.top + window.scrollY + "px",
      left: rect.left + window.scrollX + "px",
      width: rect.width + "px",
      height: rect.height + "px",
      padding: styles.padding,
      fontSize: styles.fontSize,
      fontFamily: styles.fontFamily,
      lineHeight: styles.lineHeight,
      whiteSpace: "pre-wrap",
      wordWrap: "break-word",
      overflow: "auto",
      pointerEvents: "none",
      zIndex: "999998",
    });

    overlay.innerHTML = rebuildWithHighlights(textarea.value, findings);
    document.body.appendChild(overlay);

    // Remove overlay when user clicks or types
    const cleanup = () => {
      overlay.remove();
      textarea.removeEventListener("focus", cleanup);
      textarea.removeEventListener("input", cleanup);
      document.removeEventListener("click", cleanup);
    };
    setTimeout(() => {
      textarea.addEventListener("focus", cleanup);
      textarea.addEventListener("input", cleanup);
      document.addEventListener("click", cleanup);
    }, 100);
  }

  // ---------------------------------------------------------------------------
  // Find the active input element (textarea or contenteditable)
  // ---------------------------------------------------------------------------

  function findInputElement() {
    // Try the focused element first
    const active = document.activeElement;
    if (active) {
      if (active.tagName === "TEXTAREA") return active;
      if (active.getAttribute("contenteditable") === "true") return active;
    }
    // Fallback: look for common AI chat input selectors
    const selectors = [
      'textarea[data-id="root"]', // ChatGPT
      'div[contenteditable="true"]', // Claude, Gemini
      "textarea",
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function getTextFromElement(el) {
    if (!el) return "";
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") return el.value;
    return el.innerText || el.textContent || "";
  }

  // ---------------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------------

  // Paste event — scan the pasted text
  document.addEventListener(
    "paste",
    (e) => {
      const pasted = e.clipboardData?.getData("text/plain");
      if (!pasted) return;

      const findings = scanText(pasted);
      if (findings.length > 0) {
        const inputEl = findInputElement();
        showBanner(findings, inputEl);
      }
    },
    true
  );

  // Intercept Enter key on input areas (common submit trigger in AI chats)
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Enter" || e.shiftKey) return;

      const inputEl = findInputElement();
      if (!inputEl) return;

      const text = getTextFromElement(inputEl);
      if (!text.trim()) return;

      const findings = scanText(text);
      if (findings.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showBanner(findings, inputEl);
      }
    },
    true
  );

  // Also watch for submit button clicks
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest(
        'button[data-testid="send-button"], button[aria-label="Send"], button[type="submit"]'
      );
      if (!btn) return;

      const inputEl = findInputElement();
      if (!inputEl) return;

      const text = getTextFromElement(inputEl);
      if (!text.trim()) return;

      const findings = scanText(text);
      if (findings.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showBanner(findings, inputEl);
      }
    },
    true
  );
})();
