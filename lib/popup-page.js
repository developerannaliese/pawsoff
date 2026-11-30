'use strict';

// PawsOff popup — the single UI for the free version.
// Activity, Replacements, Policy, Settings — all in one window.
// Same design language as the dashboard (indigo, clean, matches website).

function popupPage(token) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self';">
<title>PawsOff</title>
<style>
:root {
  --bg: #fff; --fg: #111; --muted: #666; --light: #999; --line: #e8e8e8; --soft: #f8f8f8;
  --accent: #6366F1; --accent2: #4F46E5; --accent-bg: #EEF2FF;
  --red: #DC2626; --red-bg: #FEF2F2; --amber: #D97706; --amber-bg: #FFFBEB; --green: #059669; --green-bg: #ECFDF5;
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #0f0f0f; --fg: #eee; --muted: #999; --light: #555; --line: #1e1e1e; --soft: #161616;
    --accent: #818CF8; --accent2: #A5B4FC; --accent-bg: #1e1b4b;
    --red: #F87171; --red-bg: #1f1010; --amber: #FBBF24; --amber-bg: #1a1708; --green: #34D399; --green-bg: #0a1f15;
    color-scheme: dark; }
}
* { box-sizing: border-box; margin: 0; }
html, body { height: 100%; }
body { background: var(--bg); color: var(--fg); font: 13px/1.5 var(--font); -webkit-font-smoothing: antialiased; display: flex; flex-direction: column; overflow: hidden; }

/* Header */
header { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--line); }
header svg { width: 18px; height: 18px; flex-shrink: 0; }
header .name { font-size: 14px; font-weight: 700; letter-spacing: -0.02em; }
header .status { margin-left: auto; display: flex; align-items: center; gap: 5px; font-size: 11px; color: var(--light); }
header .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--green); }
@media (prefers-reduced-motion: no-preference) { header .dot { animation: pulse 2s infinite; } }
@keyframes pulse { 50% { opacity: .3; } }

/* Status bar */
.status-bar { padding: 8px 16px; border-bottom: 1px solid var(--line); display: flex; align-items: center; gap: 8px; font-size: 12px; }
.status-bar .path { font: 11px var(--mono); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }

/* Unified tag/pill style */
.tag { display: inline-block; font-size: 10px; font-weight: 600; padding: 2px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: .03em; }
.tag-green { background: var(--green-bg); color: var(--green); }
.tag-red { background: var(--red-bg); color: var(--red); }
.tag-amber { background: var(--amber-bg); color: var(--amber); }
.tag-accent { background: var(--accent-bg); color: var(--accent); }
.tag-muted { background: var(--soft); color: var(--light); }

/* Tabs */
.tabs { display: flex; border-bottom: 1px solid var(--line); padding: 0 16px; }
.tabs button { all: unset; cursor: pointer; padding: 8px 12px; font-size: 12px; font-weight: 600; color: var(--light); border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tabs button:hover { color: var(--fg); }
.tabs button.on { color: var(--fg); border-color: var(--fg); }

/* Panels */
.panel { flex: 1; overflow-y: auto; }
.panel[hidden] { display: none; }

/* Activity feed */
.feed { list-style: none; padding: 0; }
.feed li { display: grid; grid-template-columns: 3px 1fr auto; gap: 8px; padding: 8px 16px; border-bottom: 1px solid var(--line); align-items: start; }
.feed li:last-child { border-bottom: none; }
.bar { width: 3px; border-radius: 2px; margin-top: 3px; min-height: 14px; }
.bar-accent { background: var(--accent); } .bar-red { background: var(--red); } .bar-amber { background: var(--amber); } .bar-green { background: var(--green); }
.ev-text { font-size: 12px; line-height: 1.4; }
.ev-text code { font: 11px var(--mono); background: var(--soft); padding: 1px 4px; border-radius: 3px; }
.ev-time { font-size: 10px; color: var(--light); white-space: nowrap; }

/* Replacements */
.rep-item { padding: 8px 16px; border-bottom: 1px solid var(--line); cursor: pointer; }
.rep-item:hover { background: var(--soft); }
.rep-type { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--light); }
.rep-pair { display: flex; gap: 6px; align-items: baseline; font: 11px var(--mono); margin-top: 2px; }
.rep-real { color: var(--muted); } .rep-real.shown { color: var(--fg); font-weight: 600; }
.rep-arrow { color: var(--light); } .rep-fake { color: var(--accent); font-weight: 600; }
.rep-files { font-size: 10px; color: var(--light); margin-top: 2px; }

/* Policy rules */
.rule-item { padding: 8px 16px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; }

/* Settings */
.settings { padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
.sgroup { border: 1px solid var(--line); border-radius: 6px; padding: 10px 12px; }
.sgroup .stitle { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: var(--light); margin-bottom: 6px; }
.srow { display: flex; justify-content: space-between; align-items: center; padding: 3px 0; font-size: 12px; }
.sdesc { font-size: 10px; color: var(--light); margin-top: 1px; }
.sval { font: 11px var(--mono); }
.sval.on { color: var(--green); } .sval.off { color: var(--light); }
/* Buttons — unified */
.btn { display: inline-block; border: none; border-radius: 4px; padding: 4px 10px; font: inherit; font-size: 11px; font-weight: 600; cursor: pointer; }
.btn:hover { opacity: .8; }
.btn-primary { background: var(--fg); color: var(--bg); }
.btn-danger { background: var(--red); color: #fff; }
.btn-outline { background: none; border: 1px solid var(--line); color: var(--fg); }
.btn-outline:hover { border-color: var(--accent); }
.btn-outline.on { border-color: var(--green); color: var(--green); }
.btn-x { all: unset; cursor: pointer; color: var(--light); font-size: 14px; padding: 0 4px; }
.btn-x:hover { color: var(--red); }

/* Form inputs */
.sinput { background: var(--bg); border: 1px solid var(--line); border-radius: 4px; padding: 4px 8px; font: 11px var(--mono); color: var(--fg); outline: none; }
.sinput:focus { border-color: var(--accent); }
.add-row { display: flex; gap: 4px; margin-top: 6px; }

/* Custom labels list */
.custom-item { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-size: 11px; border-bottom: 1px solid var(--line); }
.custom-item:last-child { border-bottom: none; }
.clabel { font-weight: 700; font-size: 10px; text-transform: uppercase; color: var(--accent); }
.cpattern { font: 11px var(--mono); color: var(--muted); flex: 1; }

.empty { color: var(--light); padding: 24px 16px; text-align: center; font-size: 12px; line-height: 1.6; }

/* Footer */
footer { padding: 8px 16px; border-top: 1px solid var(--line); font-size: 10px; color: var(--light); display: flex; justify-content: space-between; }
footer a { color: var(--accent); text-decoration: none; font-weight: 600; }

/* Toggle switch */
.switch { position: relative; display: inline-block; width: 32px; height: 18px; flex-shrink: 0; }
.switch input { opacity: 0; width: 0; height: 0; }
.slider { position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background: var(--line); border-radius: 18px; transition: .2s; }
.slider::before { content: ""; position: absolute; height: 14px; width: 14px; left: 2px; bottom: 2px; background: var(--bg); border-radius: 50%; transition: .2s; }
.switch input:checked + .slider { background: var(--accent); }
.switch input:checked + .slider::before { transform: translateX(14px); }
</style>
</head>
<body>

<header>
  <svg viewBox="0 0 24 24" fill="none"><ellipse cx="8.5" cy="6" rx="2.2" ry="2.7" fill="var(--fg)"/><ellipse cx="15.5" cy="6" rx="2.2" ry="2.7" fill="var(--fg)"/><ellipse cx="5" cy="11.5" rx="1.9" ry="2.4" fill="var(--fg)"/><ellipse cx="19" cy="11.5" rx="1.9" ry="2.4" fill="var(--fg)"/><path d="M12 11c-3.5 0-6 2.5-6 5.2 0 2.8 2.2 5.3 6 5.3s6-2.5 6-5.3C18 13.5 15.5 11 12 11Z" fill="var(--fg)"/></svg>
  <span class="name">PawsOff</span>
  <span class="status" id="live"><span class="dot"></span><span>Active</span></span>
  <button id="expand" title="Full screen" style="all:unset;cursor:pointer;color:var(--light);display:flex;padding:2px"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 1H1v5M10 1h5v5M6 15H1v-5M10 15h5v-5"/></svg></button>
</header>

<div class="status-bar">
  <span class="path" id="repo-path">Not connected</span>
  <span class="tag tag-red" id="proxy-badge">Idle</span>
</div>

<div class="tabs">
  <button class="on" data-tab="activity">Activity</button>
  <button data-tab="replaced">Replaced</button>
  <button data-tab="policy">Policy</button>
  <button data-tab="settings">Settings</button>
</div>

<div class="panel" id="panel-activity">
  <ul class="feed" id="feed"></ul>
</div>

<div class="panel" id="panel-replaced" hidden>
  <div style="padding:8px 16px 0;font-size:11px;color:var(--light)">Real values \u2192 what the AI saw. Tap a row to reveal the original for 10 seconds.</div>
  <div id="replaced-list"></div>
</div>

<div class="panel" id="panel-policy" hidden>
  <div style="padding:8px 16px 0;font-size:11px;color:var(--light)">Rules from .pawsoff.yml. Edit the file to change them.</div>
  <div id="policy-rules"></div>
</div>

<div class="panel settings" id="panel-settings" hidden>
  <div class="sgroup">
    <div class="stitle">Protection</div>
    <div class="srow"><span>Redaction<div class="sdesc">Replace personal data before AI sees it</div></span><button class="btn btn-outline" id="s-redact-btn">-</button></div>
    <div class="srow"><span>Mode<div class="sdesc">Placeholder [EMAIL_1] or realistic fakes</div></span><button class="btn btn-outline" id="s-mode-btn">-</button></div>
    <div class="srow"><span>Local model<div class="sdesc">AI detection on this machine</div></span><span class="sval" id="s-model">-</span></div>
  </div>
  <div class="sgroup">
    <div class="stitle">Custom labels</div>
    <div id="s-custom"></div>
    <div class="add-row">
      <input type="text" id="cl-label" placeholder="SALARY" class="sinput" style="width:30%">
      <input type="text" id="cl-pattern" placeholder="\\$[\\d,]+\\.\\d{2}" class="sinput" style="width:45%">
      <button class="btn btn-primary" id="cl-add">Add</button>
    </div>
  </div>
  <div class="sgroup">
    <div class="stitle">Alerts</div>
    <div class="sdesc" style="margin-bottom:6px">Native notifications when PawsOff catches something.</div>
    <div class="srow"><span>Blocked reads</span><label class="switch"><input type="checkbox" id="alert-blocked" checked><span class="slider"></span></label></div>
    <div class="srow"><span>Blocked edits</span><label class="switch"><input type="checkbox" id="alert-edits" checked><span class="slider"></span></label></div>
    <div class="srow"><span>Review needed</span><label class="switch"><input type="checkbox" id="alert-review" checked><span class="slider"></span></label></div>
    <div class="srow"><span>PII redacted</span><label class="switch"><input type="checkbox" id="alert-redacted"><span class="slider"></span></label></div>
    <div class="srow"><span>Prompt injection</span><label class="switch"><input type="checkbox" id="alert-injection" checked><span class="slider"></span></label></div>
  </div>
  <div class="sgroup">
    <div class="stitle">Local storage</div>
    <div class="srow"><span>Vault</span><span class="sval" id="s-vault">-</span></div>
    <div class="srow"><span>Events</span><span class="sval" id="s-events">-</span></div>
    <div style="margin-top:6px;display:flex;gap:6px">
      <button class="btn btn-danger" id="clear-session">Clear session</button>
      <button class="btn btn-danger" id="clear-all">Clear all</button>
    </div>
  </div>
</div>

<footer>
  <span>Everything stays on this machine</span>
  <a href="https://mdkt.dev/pawsoff" target="_blank" rel="noopener">pawsoff.dev</a>
</footer>

<script>
(function () {
  var TOKEN = ${JSON.stringify(token)};
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var currentTab = "activity";
  var last = "";
  var currentSettings = {};
  var revealed = {};
  var revealPending = {};

  var LABEL = { EMAIL: "Email", PHONE: "Phone", TFN: "TFN", ABN: "ABN", MEDICARE: "Medicare", CARD: "Card", BSB: "BSB", ACCOUNT: "Account", ADDRESS: "Address", DOB: "DOB", NAME: "Name", SECRET: "Secret", PRIVATE_KEY: "Key", CONFIDENTIAL: "Confidential" };
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function words(f) { return Object.keys(f || {}).map(function (k) { return plural(f[k], (LABEL[k] || k).toLowerCase()); }).join(", "); }
  function barClass(e) {
    if (e === "redacted" || e === "gateway_redacted") return "bar-accent";
    if (e === "blocked" || e === "read_blocked") return "bar-red";
    if (e === "asked" || e === "warned") return "bar-amber";
    return "bar-green";
  }
  function describe(e) {
    var f = e.path ? "<code>" + esc(e.path) + "</code>" : "";
    switch (e.event) {
      case "redacted": return "Replaced " + esc(words(e.found)) + " in " + f;
      case "gateway_redacted": return "Replaced " + esc(words(e.found)) + " in outgoing message";
      case "read_blocked": return "Blocked AI from reading " + f;
      case "blocked": return "Blocked AI edit to " + f;
      case "asked": return "Asked to approve edit to " + f;
      case "warned": return "Flagged AI edit to " + f;
      case "restored": case "gateway_restored": return "Restored " + plural(e.count || 0, "value");
      default: return esc(e.event);
    }
  }
  function ago(ts) {
    var s = (Date.now() - new Date(ts).getTime()) / 1000;
    return s < 10 ? "now" : s < 60 ? Math.floor(s) + "s" : s < 3600 ? Math.floor(s / 60) + "m" : s < 86400 ? Math.floor(s / 3600) + "h" : new Date(ts).toLocaleDateString();
  }

  // Tab switching
  document.querySelector(".tabs").addEventListener("click", function (e) {
    var btn = e.target.closest("button"); if (!btn) return;
    currentTab = btn.dataset.tab;
    document.querySelectorAll(".tabs button").forEach(function (b) { b.className = b.dataset.tab === currentTab ? "on" : ""; });
    ["activity", "replaced", "policy", "settings"].forEach(function (t) { $("panel-" + t).hidden = t !== currentTab; });
    if (currentTab === "settings") loadSettings();
    if (currentTab === "replaced" || currentTab === "policy") loadState();
  });

  // Render activity feed
  function render(d) {
    var t = d.today;

    // Status bar
    var latestTs = d.events.length ? new Date(d.events[0].ts).getTime() : 0;
    var secsSince = latestTs ? (Date.now() - latestTs) / 1000 : 999;
    var isActive = secsSince < 120;
    $("live").lastElementChild.textContent = isActive ? "Active" : "Idle";
    $("proxy-badge").textContent = isActive ? "Running" : "Idle";
    $("proxy-badge").className = "tag " + (isActive ? "tag-green" : "tag-muted");
    if (d.current && d.current.root) {
      $("repo-path").textContent = d.current.root;
    } else {
      $("repo-path").textContent = t.kept ? t.kept + " replaced today" : "No activity yet";
    }

    if (currentTab === "activity") {
      $("feed").innerHTML = d.events.length ? d.events.slice(0, 30).map(function (e) {
        return '<li><div class="bar ' + barClass(e.event) + '"></div><div class="ev-text">' + describe(e) + '</div><div class="ev-time">' + ago(e.ts) + '</div></li>';
      }).join("") : '<div class="empty">No activity yet.<br>Start an AI session and activity will show here.</div>';
    }
  }

  // Load full state for Replaced + Policy tabs
  function loadState() {
    fetch("/api/state", { headers: { "x-pawsoff-token": TOKEN } })
      .then(function (r) { return r.json(); })
      .then(function (state) {
        // Replacements
        var maps = [];
        (state.sessions || []).forEach(function (s) { (s.mapping || []).forEach(function (m) { maps.push(m); }); });
        $("replaced-list").innerHTML = maps.length ? maps.map(function (m) {
          var shown = revealed[m.standIn];
          return '<div class="rep-item" data-standin="' + esc(m.standIn) + '"><div class="rep-type">' + esc(LABEL[m.label] || m.label) + '</div><div class="rep-pair"><span class="rep-real' + (shown ? " shown" : "") + '">' + esc(shown || m.masked) + '</span><span class="rep-arrow">\u2192</span><span class="rep-fake">' + esc(m.standIn) + '</span></div>'
            + (m.seenIn && m.seenIn.length ? '<div class="rep-files">' + esc(m.seenIn.join(", ")) + '</div>' : '') + '</div>';
        }).join("") : '<div class="empty">No replacements yet.</div>';

        // Policy
        var rules = state.policy ? state.policy.rules : [];
        $("policy-rules").innerHTML = rules.length ? rules.map(function (r) {
          var k = r.ai_read === "block" ? "hidden" : r.ai_read === "redact" ? "redact" : r.ai_edit || "allow";
          var tagClass = {hidden:'tag-red',block:'tag-red',review:'tag-amber',warn:'tag-amber',redact:'tag-accent',allow:'tag-muted'}[k] || 'tag-muted';
          return '<div class="rule-item"><code style="font-size:11px">' + esc(r.path) + '</code><span class="tag ' + tagClass + '">' + esc(k) + '</span></div>';
        }).join("") : '<div class="empty">No rules. Run pawsoff init.</div>';
      }).catch(function () {});
  }

  // Reveal on click
  document.addEventListener("click", function (e) {
    var item = e.target.closest(".rep-item[data-standin]");
    if (!item) return;
    var s = item.dataset.standin;
    if (revealed[s]) { delete revealed[s]; loadState(); return; }
    fetch("/api/reveal", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ standIn: s }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return;
        revealed[j.standIn] = j.value; loadState();
        clearTimeout(revealPending[j.standIn]);
        revealPending[j.standIn] = setTimeout(function () { delete revealed[j.standIn]; loadState(); }, 10000);
      });
  });

  // Settings
  function postSettings(changes) {
    fetch("/api/settings", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify(changes) })
      .then(function () { loadSettings(); });
  }
  $("s-redact-btn").addEventListener("click", function () { postSettings({ enabled: !currentSettings.redactEnabled }); });
  $("s-mode-btn").addEventListener("click", function () { postSettings({ mode: currentSettings.mode === "fake" ? "placeholder" : "fake" }); });
  $("cl-add").addEventListener("click", function () {
    var l = $("cl-label").value.trim(), p = $("cl-pattern").value.trim();
    if (l && p) { postSettings({ addCustom: { label: l, pattern: p } }); $("cl-label").value = ""; $("cl-pattern").value = ""; }
  });
  $("clear-session").addEventListener("click", function () {
    if (confirm("Clear this session?")) fetch("/api/clear", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: '{"type":"session"}' }).then(function () { refresh(); loadSettings(); });
  });
  $("clear-all").addEventListener("click", function () {
    if (confirm("Clear ALL local PawsOff data?")) fetch("/api/clear", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: '{"type":"all"}' }).then(function () { refresh(); loadSettings(); });
  });

  function loadSettings() {
    fetch("/api/settings", { headers: { "x-pawsoff-token": TOKEN } })
      .then(function (r) { return r.json(); })
      .then(function (s) {
        currentSettings = s;
        $("s-redact-btn").textContent = s.redactEnabled ? "On" : "Off";
        $("s-redact-btn").className = "btn btn-outline" + (s.redactEnabled ? " on" : "");
        $("s-mode-btn").textContent = s.mode === "fake" ? "Fake" : "Placeholder";
        $("s-mode-btn").className = "btn btn-outline";
        $("s-model").textContent = s.localModel || "None";
        $("s-model").className = "sval" + (s.localModel ? " on" : "");
        $("s-vault").textContent = (s.vaultEntries || 0) + " mappings";
        $("s-events").textContent = (s.eventCount || 0) + " entries";
        $("s-custom").innerHTML = (s.custom || []).map(function (c) {
          return '<div class="custom-item"><span class="clabel">' + esc(c.label) + '</span><span class="cpattern">' + esc(c.pattern || "") + '</span><button class="btn-x" data-remove="' + esc(c.label) + '">\u00d7</button></div>';
        }).join("") || '<div style="font-size:11px;color:var(--light);padding:4px 0">None yet</div>';
        document.querySelectorAll(".sbtn-x[data-remove]").forEach(function (btn) {
          btn.addEventListener("click", function () { postSettings({ removeCustom: btn.dataset.remove }); });
        });
      }).catch(function () {});
  }

  function refresh() {
    fetch("/api/feed", { headers: { "x-pawsoff-token": TOKEN } })
      .then(function (r) { return r.text(); })
      .then(function (txt) { if (txt !== last) { last = txt; render(JSON.parse(txt)); } })
      .catch(function () { $("live").lastElementChild.textContent = "Offline"; });
  }

  $("expand").addEventListener("click", function () {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {
        // Fallback: resize the window
        try { window.resizeTo(screen.availWidth, screen.availHeight); window.moveTo(0, 0); } catch (e) {}
      });
    } else {
      document.exitFullscreen();
    }
  });

  // Wire alert checkboxes to localStorage
  ["alert-blocked","alert-edits","alert-review","alert-redacted","alert-injection"].forEach(function (id) {
    var el = $(id);
    if (!el) return;
    var saved = localStorage.getItem("pawsoff-" + id);
    if (saved !== null) el.checked = saved === "true";
    el.addEventListener("change", function () { localStorage.setItem("pawsoff-" + id, el.checked); });
  });

  refresh();
  setInterval(refresh, 2000);
})();
</script>
</body>
</html>`;
}

module.exports = { popupPage };
