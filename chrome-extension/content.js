// PawsOff Chrome Extension — Content Script
// Scans pasted/submitted text for PII before it reaches AI web apps.

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // State — can be toggled from the popup
  // ---------------------------------------------------------------------------

  let pawsoffEnabled = true;
  let blockOnDetect = true;

  // Load saved state from extension storage
  if (typeof chrome !== "undefined" && chrome.storage) {
    chrome.storage.local.get({ enabled: true, blockOnDetect: true }, (data) => {
      pawsoffEnabled = data.enabled;
      blockOnDetect = data.blockOnDetect;
    });

    // Listen for toggle changes from popup
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === "pawsoff-toggle") {
        pawsoffEnabled = message.enabled;
        if (!pawsoffEnabled) removeBanner();
      }
    });

    chrome.storage.onChanged.addListener((changes) => {
      if (changes.enabled) pawsoffEnabled = changes.enabled.newValue;
      if (changes.blockOnDetect) blockOnDetect = changes.blockOnDetect.newValue;
    });
  }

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
    {
      name: "AWS Key",
      regex: /(?:AKIA|ASIA)[0-9A-Z]{16}/g,
    },
    {
      name: "GitHub Token",
      regex: /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}/g,
    },
  ];

  // ---------------------------------------------------------------------------
  // Luhn algorithm for credit card validation
  // ---------------------------------------------------------------------------

  function luhn(digits) {
    if (digits.length < 13 || digits.length > 19) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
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
    if (/^(\d)\1+$/.test(digits)) return false;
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
  // Report to background service worker
  // ---------------------------------------------------------------------------

  function reportScan(findingsCount, blocked) {
    if (typeof chrome !== "undefined" && chrome.runtime) {
      chrome.runtime.sendMessage({
        type: "pawsoff-scan-result",
        findingsCount,
        blocked,
      }).catch(() => {});
    }
  }

  function clearBadge() {
    if (typeof chrome !== "undefined" && chrome.runtime) {
      chrome.runtime.sendMessage({ type: "pawsoff-clear-badge" }).catch(() => {});
    }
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
    clearBadge();
  }

  function showBanner(findings, inputEl) {
    removeBanner();

    const count = findings.length;
    const types = [...new Set(findings.map((f) => f.name))];
    const banner = document.createElement("div");
    banner.className = "pawsoff-banner";

    const icon = document.createElement("span");
    icon.className = "pawsoff-icon";
    icon.textContent = "\uD83D\uDC3E";

    const msg = document.createElement("span");
    msg.className = "pawsoff-msg";
    msg.innerHTML =
      "<strong>PawsOff:</strong> Found " +
      count +
      " personal value" +
      (count !== 1 ? "s" : "") +
      " (" +
      escapeHtml(types.join(", ")) +
      ")";

    const reviewBtn = document.createElement("button");
    reviewBtn.className = "pawsoff-btn pawsoff-btn-review";
    reviewBtn.textContent = "Review";

    const sendBtn = document.createElement("button");
    sendBtn.className = "pawsoff-btn pawsoff-btn-send";
    sendBtn.textContent = "Send anyway";

    banner.appendChild(icon);
    banner.appendChild(msg);
    banner.appendChild(reviewBtn);
    banner.appendChild(sendBtn);
    document.body.appendChild(banner);
    currentBanner = banner;

    banner.offsetHeight; // force reflow
    banner.classList.add("pawsoff-visible");

    reviewBtn.addEventListener("click", () => {
      highlightPII(findings, inputEl);
      removeBanner();
    });

    sendBtn.addEventListener("click", () => {
      removeBanner();
    });

    autoDismissTimer = setTimeout(removeBanner, 15000);
  }

  // ---------------------------------------------------------------------------
  // Highlight PII inside a textarea or contenteditable
  // ---------------------------------------------------------------------------

  function highlightPII(findings, inputEl) {
    if (!inputEl) return;

    if (inputEl.getAttribute("contenteditable") === "true") {
      const text = inputEl.innerText;
      inputEl.innerHTML = rebuildWithHighlights(text, findings);
    } else if (inputEl.tagName === "TEXTAREA") {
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
    const sorted = [...findings].sort((a, b) => a.start - b.start);
    let result = "";
    let cursor = 0;
    for (const f of sorted) {
      if (f.start < cursor) continue;
      result += escapeHtml(text.slice(cursor, f.start));
      result +=
        '<span class="pawsoff-highlight" title="' +
        escapeHtml(f.name) +
        ": " +
        escapeHtml(f.value) +
        '">' +
        escapeHtml(text.slice(f.start, f.end)) +
        "</span>";
      cursor = f.end;
    }
    result += escapeHtml(text.slice(cursor));
    return result;
  }

  function showTextareaOverlay(findings, textarea) {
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
    const active = document.activeElement;
    if (active) {
      if (active.tagName === "TEXTAREA") return active;
      if (active.getAttribute("contenteditable") === "true") return active;
    }
    const selectors = [
      'textarea[data-id="root"]',
      "#prompt-textarea",
      'div[contenteditable="true"]',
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
  // Core handler
  // ---------------------------------------------------------------------------

  function handlePotentialPII(text, inputEl, event) {
    if (!pawsoffEnabled) return;
    if (!text || !text.trim()) return;

    const findings = scanText(text);
    if (findings.length === 0) return;

    reportScan(findings.length, blockOnDetect);

    if (blockOnDetect && event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    showBanner(findings, inputEl);
  }

  // ---------------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------------

  document.addEventListener(
    "paste",
    (e) => {
      if (!pawsoffEnabled) return;
      const pasted = e.clipboardData?.getData("text/plain");
      if (!pasted) return;

      const findings = scanText(pasted);
      if (findings.length > 0) {
        reportScan(findings.length, false);
        const inputEl = findInputElement();
        showBanner(findings, inputEl);
      }
    },
    true
  );

  document.addEventListener(
    "keydown",
    (e) => {
      if (!pawsoffEnabled) return;
      if (e.key !== "Enter" || e.shiftKey) return;

      const inputEl = findInputElement();
      if (!inputEl) return;

      const text = getTextFromElement(inputEl);
      handlePotentialPII(text, inputEl, e);
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      if (!pawsoffEnabled) return;

      const btn = e.target.closest(
        'button[data-testid="send-button"], button[aria-label="Send"], button[aria-label="Send message"], button[type="submit"], button.send-button'
      );
      if (!btn) return;

      const inputEl = findInputElement();
      if (!inputEl) return;

      const text = getTextFromElement(inputEl);
      handlePotentialPII(text, inputEl, e);
    },
    true
  );

  console.log(
    "%c[PawsOff]%c Content script loaded.",
    "color: #6366F1; font-weight: bold",
    "color: inherit"
  );
})();
