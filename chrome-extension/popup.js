// PawsOff Chrome Extension — Popup Script
// Manages toggle state, stats display, and site status.

(function () {
  "use strict";

  const SUPPORTED_PATTERNS = [
    "chat.openai.com",
    "chatgpt.com",
    "claude.ai",
    "gemini.google.com",
    "aistudio.google.com",
  ];

  // --- DOM elements ---
  const toggleEnabled = document.getElementById("toggle-enabled");
  const toggleBlock = document.getElementById("toggle-block");
  const statusEl = document.getElementById("status");
  const statScans = document.getElementById("stat-scans");
  const statCaught = document.getElementById("stat-caught");
  const statBlocked = document.getElementById("stat-blocked");
  const versionEl = document.getElementById("version");

  // --- Version ---
  const manifest = chrome.runtime.getManifest();
  versionEl.textContent = "v" + manifest.version;

  // --- Load saved settings ---
  chrome.storage.local.get(
    { enabled: true, blockOnDetect: true, stats: { scans: 0, caught: 0, blocked: 0 } },
    (data) => {
      toggleEnabled.checked = data.enabled;
      toggleBlock.checked = data.blockOnDetect;
      updateStats(data.stats);
    }
  );

  // --- Toggle handlers ---
  toggleEnabled.addEventListener("change", () => {
    const enabled = toggleEnabled.checked;
    chrome.storage.local.set({ enabled });
    // Notify content scripts
    sendToActiveTab({ type: "pawsoff-toggle", enabled });
    updateStatus();
  });

  toggleBlock.addEventListener("change", () => {
    chrome.storage.local.set({ blockOnDetect: toggleBlock.checked });
  });

  // --- Check current tab status ---
  function updateStatus() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab || !tab.url) {
        setStatus("unsupported", "Open an AI chat to activate PawsOff.");
        return;
      }

      const url = tab.url;
      const isSupported = SUPPORTED_PATTERNS.some((p) => url.includes(p));

      if (!toggleEnabled.checked) {
        setStatus("inactive", "Protection is paused.");
      } else if (isSupported) {
        const site = SUPPORTED_PATTERNS.find((p) => url.includes(p));
        setStatus("active", "Protecting on " + site);
      } else {
        setStatus("unsupported", "This site is not a supported AI chat.");
      }
    });
  }

  function setStatus(type, message) {
    statusEl.className = "status " + type;
    statusEl.textContent = message;
  }

  function updateStats(stats) {
    statScans.textContent = stats.scans || 0;
    statCaught.textContent = stats.caught || 0;
    statBlocked.textContent = stats.blocked || 0;
  }

  function sendToActiveTab(message) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, message).catch(() => {
          // Content script may not be loaded yet — that's fine
        });
      }
    });
  }

  // --- Listen for stats updates from background ---
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.stats) {
      updateStats(changes.stats.newValue);
    }
  });

  // Initial status check
  updateStatus();
})();
