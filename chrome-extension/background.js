// PawsOff Chrome Extension — Background Service Worker
// Manages stats, badge updates, and cross-tab state.

"use strict";

// --- Default state ---
const DEFAULTS = {
  enabled: true,
  blockOnDetect: true,
  stats: { scans: 0, caught: 0, blocked: 0 },
};

// --- Initialise storage on install ---
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.storage.local.set(DEFAULTS);
    // Open a welcome page (optional — just sets badge for now)
    updateBadge(true);
  }
});

// --- Listen for messages from content scripts ---
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "pawsoff-scan-result") {
    // Content script reports a scan happened
    chrome.storage.local.get(DEFAULTS, (data) => {
      const stats = data.stats || { scans: 0, caught: 0, blocked: 0 };
      stats.scans += 1;
      stats.caught += message.findingsCount || 0;
      if (message.blocked) {
        stats.blocked += 1;
      }
      chrome.storage.local.set({ stats });

      // Update badge on the tab
      if (sender.tab?.id && message.findingsCount > 0) {
        chrome.action.setBadgeText({
          text: String(message.findingsCount),
          tabId: sender.tab.id,
        });
        chrome.action.setBadgeBackgroundColor({
          color: "#EF4444",
          tabId: sender.tab.id,
        });
      }
    });
    sendResponse({ ok: true });
  }

  if (message.type === "pawsoff-clear-badge") {
    if (sender.tab?.id) {
      chrome.action.setBadgeText({ text: "", tabId: sender.tab.id });
    }
    sendResponse({ ok: true });
  }

  // Return true to indicate async response
  return true;
});

// --- Badge helper ---
function updateBadge(enabled) {
  chrome.action.setBadgeText({ text: enabled ? "" : "OFF" });
  chrome.action.setBadgeBackgroundColor({
    color: enabled ? "#6366F1" : "#999",
  });
}

// --- Watch for enable/disable changes ---
chrome.storage.onChanged.addListener((changes) => {
  if (changes.enabled) {
    updateBadge(changes.enabled.newValue);
  }
});

// --- Reset session stats daily ---
chrome.alarms.create("reset-daily-stats", { periodInMinutes: 1440 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "reset-daily-stats") {
    chrome.storage.local.set({ stats: { scans: 0, caught: 0, blocked: 0 } });
  }
});
