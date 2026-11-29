'use strict';

// The session view. One page used two ways:
//  - inside VS Code / Cursor / Windsurf as a panel (webview), where it takes the
//    editor's own colours and fonts, so it looks native;
//  - in a browser via `pawsoff ui`, with the same design as mdkt.dev/pawsoff.
// No outside requests: no web fonts, no scripts from the internet.

function paw() {
  return '<svg class="paw" viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="8.5" cy="6" rx="2.2" ry="2.7" fill="currentColor"/><ellipse cx="15.5" cy="6" rx="2.2" ry="2.7" fill="currentColor"/><ellipse cx="5" cy="11.5" rx="1.9" ry="2.4" fill="currentColor"/><ellipse cx="19" cy="11.5" rx="1.9" ry="2.4" fill="currentColor"/><path d="M12 11c-3.5 0-6 2.5-6 5.2 0 2.8 2.2 5.3 6 5.3s6-2.5 6-5.3C18 13.5 15.5 11 12 11Z" fill="currentColor"/></svg>';
}

function shield() {
  return '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.2 2.5 3.2v4.1c0 3.4 2.3 6.1 5.5 7.4 3.2-1.3 5.5-4 5.5-7.4V3.2L8 1.2Z" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.6 8.1 7.2 9.7l3.2-3.3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

function page({ token = '', webview = false, cspSource = '', nonce = '', root = '' } = {}) {
  const csp = webview
    ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">`
    : `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self';">`;

  // VS Code injects --vscode-* vars. When present, honour them. When absent (browser),
  // use the same palette as the landing page.
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${csp}
<title>PawsOff</title>
<style>
:root {
  --bg: var(--vscode-editor-background, #fff);
  --fg: var(--vscode-foreground, #111);
  --muted: var(--vscode-descriptionForeground, #777);
  --line: var(--vscode-panel-border, var(--vscode-widget-border, #e8e8e8));
  --soft: #f5f5f5;
  --side: var(--vscode-sideBar-background, #fafafa);
  --hover: var(--vscode-list-hoverBackground, #f0f0f0);
  --active: var(--vscode-list-activeSelectionBackground, #111);
  --active-fg: var(--vscode-list-activeSelectionForeground, #fff);
  --accent: var(--vscode-textLink-foreground, #6366F1);
  --accent2: #4F46E5;
  --chip: var(--vscode-badge-background, #f0f0f0);
  --chip-fg: var(--vscode-badge-foreground, #111);
  --kept: var(--vscode-charts-blue, #6366F1);
  --stop: var(--vscode-charts-red, #DC2626);
  --ask: var(--vscode-charts-yellow, #D97706);
  --back: var(--vscode-charts-green, #059669);
  --code-bg: var(--vscode-textCodeBlock-background, #f5f5f5);
  --font: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
  --size: var(--vscode-font-size, 14px);
  --mono: var(--vscode-editor-font-family, ui-monospace, "SF Mono", Menlo, Consolas, monospace);
}
@media (prefers-color-scheme: dark) {
  :root:not(.vscode-light) {
    --bg: var(--vscode-editor-background, #111);
    --fg: var(--vscode-foreground, #f0f0f0);
    --muted: var(--vscode-descriptionForeground, #888);
    --line: var(--vscode-panel-border, var(--vscode-widget-border, #262626));
    --soft: #1a1a1a;
    --side: var(--vscode-sideBar-background, #161616);
    --hover: var(--vscode-list-hoverBackground, #1f1f1f);
    --active: var(--vscode-list-activeSelectionBackground, #f0f0f0);
    --active-fg: var(--vscode-list-activeSelectionForeground, #111);
    --accent: var(--vscode-textLink-foreground, #818CF8);
    --accent2: #A5B4FC;
    --chip: var(--vscode-badge-background, #262626);
    --chip-fg: var(--vscode-badge-foreground, #f0f0f0);
    --kept: var(--vscode-charts-blue, #818CF8);
    --stop: var(--vscode-charts-red, #F87171);
    --ask: var(--vscode-charts-yellow, #FBBF24);
    --back: var(--vscode-charts-green, #34D399);
    --code-bg: var(--vscode-textCodeBlock-background, #1a1a1a);
    color-scheme: dark;
  }
}

/* Reset */
* { box-sizing: border-box; margin: 0; }
html, body { height: 100%; }
body { background: var(--bg); color: var(--fg); font: var(--size)/1.6 var(--font); -webkit-font-smoothing: antialiased; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }

/* Layout: sidebar + main on wide, single column on narrow */
.app { display: grid; grid-template-columns: 260px minmax(0, 1fr); min-height: 100%; }
@media (max-width: 720px) {
  .app { grid-template-columns: 1fr; }
  .app aside { display: none; }
  .top { display: flex !important; }
}

/* ── Sidebar ── */
aside { background: var(--side); border-right: 1px solid var(--line); padding: 20px 14px; display: flex; flex-direction: column; gap: 12px; }
.brand { display: flex; align-items: center; gap: 10px; padding: 0 6px 8px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
.brand .paw { width: 24px; height: 24px; flex: none; }
.brand .name { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; }
.brand .repo { font-size: 13px; color: var(--muted); font-weight: 400; margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.label { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; padding: 8px 6px 4px; }

.slist { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; overflow: auto; }
.slist button { all: unset; box-sizing: border-box; width: 100%; display: grid; gap: 3px; padding: 10px 10px; border-radius: 6px; cursor: pointer; transition: background .15s; }
.slist button:hover { background: var(--hover); }
.slist button[aria-current="true"] { background: var(--active); color: var(--active-fg); }
.slist button[aria-current="true"] .sm { color: inherit; opacity: .7; }
.slist button:focus-visible, button:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.slist .t { font-weight: 600; font-size: 13px; font-variant-numeric: tabular-nums; }
.sm { color: var(--muted); font-size: 12px; }

.foot { margin-top: auto; color: var(--muted); font-size: 12px; padding: 8px 6px 0; border-top: 1px solid var(--line); display: grid; gap: 3px; }

/* ── Main ── */
main { max-width: 800px; padding: 24px 32px 40px; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
@media (max-width: 720px) { main { padding: 16px 20px 32px; } }

.top { display: none; align-items: center; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
.top .paw { width: 20px; height: 20px; }
.top strong { font-size: 16px; font-weight: 800; letter-spacing: -0.02em; }
.top select { flex: 1; min-width: 0; font: inherit; font-size: 13px; color: var(--fg); background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 6px 10px; }

/* Title area */
h1 { font-size: 24px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.2; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
h1 .sm { font-size: 14px; font-weight: 400; color: var(--muted); }
.summary { color: var(--muted); max-width: 70ch; font-size: 15px; }
.summary b { color: var(--fg); font-weight: 600; }

/* Stat chips */
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px; background: var(--chip); color: var(--chip-fg); font-size: 13px; font-weight: 500; }
.chip b { font-variant-numeric: tabular-nums; font-weight: 700; }
.chip i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; font-style: normal; }
.k-kept { background: var(--kept); } .k-stop { background: var(--stop); } .k-ask { background: var(--ask); } .k-back { background: var(--back); }

/* Tabs */
.tabs { display: flex; gap: 0; border-bottom: 1px solid var(--line); }
.tabs button { all: unset; cursor: pointer; padding: 10px 18px; font-size: 14px; font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent; margin-bottom: -1px; transition: color .15s; }
.tabs button:hover { color: var(--fg); }
.tabs button[aria-selected="true"] { color: var(--accent); border-color: var(--accent); }

/* Activity feed */
.feed, .map, .rules { list-style: none; margin: 0; padding: 0; }
.feed li { display: grid; grid-template-columns: 4px minmax(0, 1fr) auto; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 14px; align-items: start; }
.feed li:last-child, .map li:last-child, .rules li:last-child { border-bottom: 0; }
.bar { border-radius: 2px; margin-top: 6px; height: 16px; }
.when { color: var(--muted); font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }

/* Code */
code, .mono { font-family: var(--mono); font-size: .9em; }
code { background: var(--code-bg); padding: 2px 6px; border-radius: 4px; overflow-wrap: anywhere; }

/* Mapping (What AI saw) */
.map li { display: grid; grid-template-columns: 90px minmax(0, 1fr) auto; gap: 4px 14px; align-items: baseline; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.type { color: var(--muted); font-size: 11px; letter-spacing: .05em; text-transform: uppercase; font-weight: 700; }
.pair { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; min-width: 0; }
.real.shown { color: var(--ask); font-weight: 600; }
.arrow { color: var(--muted); }
.saw { color: var(--accent); font-weight: 600; }
.files { grid-column: 2 / -1; color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
.link { all: unset; cursor: pointer; color: var(--accent); font-size: 13px; font-weight: 600; }
.link:hover { text-decoration: underline; }

/* Rules */
.rules li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.tag { font-size: 12px; font-weight: 700; white-space: nowrap; padding: 2px 10px; border-radius: 4px; text-transform: uppercase; letter-spacing: .03em; }
.tag.hidden, .tag.block { background: var(--stop); color: white; }
.tag.review, .tag.warn { background: var(--ask); color: white; }
.tag.redact { background: var(--accent); color: white; }
.tag.allow { background: var(--chip); color: var(--muted); }

.empty { color: var(--muted); padding: 32px 0; font-size: 14px; text-align: center; line-height: 1.6; }
.note { color: var(--muted); font-size: 13px; margin: 12px 0 0; }
.tab-desc { color: var(--muted); font-size: 13px; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.label-hint { font-weight: 400; text-transform: none; letter-spacing: 0; }
.app-footer { grid-column: 1 / -1; border-top: 1px solid var(--line); padding: 16px 32px; display: flex; justify-content: space-between; font-size: 13px; color: var(--muted); flex-wrap: wrap; gap: 8px; }
.app-footer a { color: var(--accent); text-decoration: none; }
.app-footer a:hover { text-decoration: underline; }
[hidden] { display: none !important; }

@media (max-width: 720px) {
  .map li { grid-template-columns: minmax(0, 1fr) auto; }
  .map .type { grid-column: 1 / -1; }
  .files { grid-column: 1 / -1; }
}
</style>
</head>
<body>
<div class="app">
  <aside aria-label="Sessions">
    <div class="brand">${paw()}<span class="name">PawsOff</span><span class="repo" id="repo"></span></div>
    <div class="label">Sessions <span class="label-hint" id="session-hint"></span></div>
    <ul class="slist" id="slist"></ul>
    <div class="foot"><span id="mode"></span><span id="logline"></span><span>Everything stays on this machine</span></div>
  </aside>
  <main>
    <div class="top">${paw()}<strong>PawsOff</strong><select id="spick" aria-label="Session"></select></div>
    <section>
      <h1 id="title"></h1>
      <p class="summary" id="summary"></p>
    </section>
    <div class="chips" id="chips"></div>
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected="true" data-tab="activity">Activity</button>
      <button role="tab" aria-selected="false" data-tab="saw">Replacements</button>
      <button role="tab" aria-selected="false" data-tab="rules">Policy</button>
    </div>
    <section data-panel="activity">
      <p class="tab-desc">Every time PawsOff blocks, redacts, or flags something, it shows here.</p>
      <ul class="feed" id="feed"></ul>
    </section>
    <section data-panel="saw" hidden>
      <p class="tab-desc">Real values → what the AI saw instead. Click Reveal to see the original (shown for 10 seconds, never sent anywhere).</p>
      <ul class="map" id="map"></ul>
    </section>
    <section data-panel="rules" hidden>
      <p class="tab-desc">Rules from your <code>.pawsoff.yml</code>. Edit the file to change them.</p>
      <ul class="rules" id="rules"></ul>
      <p class="note" id="lognote"></p>
    </section>
  </main>
</div>
<footer class="app-footer">
  <span>&copy; 2026 PawsOff &middot; Everything stays on your machine</span>
  <span><a href="https://mdkt.dev/pawsoff">Website</a> &middot; <a href="https://github.com/developerannaliese/pawsoff">GitHub</a></span>
</footer>
<script${nonce ? ` nonce="${nonce}"` : ''}>
(function () {
  var TOKEN = ${JSON.stringify(token)};
  var Q = ${JSON.stringify(root)} ? "?root=" + encodeURIComponent(${JSON.stringify(root)}) : "";
  var vscode = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var state = null, current = null, tab = "activity", last = "", revealed = {}, pending = {};

  var LABEL = { EMAIL: "Email", PHONE: "Phone", TFN: "TFN", ABN: "ABN", MEDICARE: "Medicare", CARD: "Card", BSB: "BSB", ACCOUNT: "Account", ADDRESS: "Address", DOB: "Birth date", NAME: "Name", SECRET: "Secret", PRIVATE_KEY: "Private key", CONFIDENTIAL: "Confidential" };
  var ACR = { TFN: 1, ABN: 1, BSB: 1 };
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function words(f) { return Object.keys(f || {}).map(function (k) { return plural(f[k], ACR[k] ? k : (LABEL[k] || k).toLowerCase()); }).join(", "); }
  function kind(e) {
    if (e === "redacted" || e === "gateway_redacted") return "kept";
    if (e === "blocked" || e === "read_blocked") return "stop";
    if (e === "asked" || e === "warned") return "ask";
    return "back";
  }
  function describe(e) {
    var f = e.path ? "<code>" + esc(e.path) + "</code>" : "";
    switch (e.event) {
      case "redacted": return "Swapped " + esc(words(e.found)) + " in " + f + " before the AI read it";
      case "gateway_redacted": return "Swapped " + esc(words(e.found)) + " in a message to the AI";
      case "read_blocked": return "Stopped the AI reading " + f;
      case "blocked": return "Stopped an AI edit to " + f;
      case "asked": return "Asked you to approve an AI edit to " + f;
      case "warned": return "Flagged an AI edit to " + f;
      case "edited": return "AI edited protected file " + f;
      case "restored": return "Put back " + plural(e.count || 0, "real value") + " before saving " + f;
      case "gateway_restored": return "Put back " + plural(e.count || 0, "real value") + " in the reply";
      default: return esc(e.event) + " " + f;
    }
  }
  function time(ts) { var d = new Date(ts); return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function day(ts) {
    var d = new Date(ts), now = new Date();
    if (d.toDateString() === now.toDateString()) return "Today";
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], { day: "numeric", month: "short" });
  }
  function ago(ts) {
    var s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return day(ts);
  }

  function sessionTitle(s) { return s.id === "none" ? "Outside a session" : "Session " + s.short; }
  function summary(s) {
    var st = s.stats, parts = [];
    if (st.replaced) parts.push("kept <b>" + plural(st.replaced, "value") + "</b> away from the AI");
    if (st.restored) parts.push("put <b>" + st.restored + "</b> back for your tools");
    var stops = st.readsBlocked + st.editsBlocked;
    if (stops) parts.push("stopped <b>" + plural(stops, "action") + "</b>");
    if (st.asked) parts.push("asked you to approve <b>" + st.asked + "</b>");
    if (!parts.length) return "Nothing needed guarding in this session.";
    var text = parts.join(", ");
    return "PawsOff " + text.replace(/, ([^,]*)$/, " and $1") + ".";
  }

  function render() {
    if (!state) return;
    $("repo").textContent = state.repo;
    var r = state.policy && state.policy.redact;
    $("mode").textContent = state.policyError ? "Policy has problems" : !r || !r.enabled ? "Redaction off" : r.mode === "fake" ? "Swapping in realistic fakes" : "Swapping in placeholders";
    $("logline").textContent = state.log.intact ? "Log intact \u00b7 " + plural(state.log.entries, "entry").replace("entrys", "entries") : "Log broken: " + state.log.reason;

    var ss = state.sessions;
    if (!current || !ss.some(function (s) { return s.id === current; })) current = ss.length ? ss[0].id : null;
    $("slist").innerHTML = ss.length ? ss.map(function (s) {
      var n = s.stats.replaced + s.stats.readsBlocked + s.stats.editsBlocked + s.stats.asked;
      return '<li><button data-id="' + esc(s.id) + '" aria-current="' + (s.id === current) + '"><span class="t">' + esc(day(s.end)) + ", " + esc(time(s.start)) + '</span><span class="sm">' + esc(sessionTitle(s)) + " \u00b7 " + n + " guarded" + (s.viaAgent ? " \u00b7 agent" : "") + "</span></button></li>";
    }).join("") : '<li class="empty sm">No sessions yet.<br>Run <code>pawsoff run claude</code> to start.</li>';
    $("session-hint").textContent = ss.length ? "(" + ss.length + ")" : "";
    $("spick").innerHTML = ss.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === current ? " selected" : "") + ">" + esc(day(s.end) + ", " + time(s.start) + " \u00b7 " + sessionTitle(s)) + "</option>"; }).join("");

    var s = ss.find(function (x) { return x.id === current; });
    if (!s) {
      $("title").textContent = "No activity yet";
      $("summary").textContent = "Start an AI coding session with PawsOff running and activity will appear here.";
      $("chips").innerHTML = ""; $("feed").innerHTML = ""; $("map").innerHTML = "";
    } else {
      $("title").innerHTML = esc(sessionTitle(s)) + ' <span class="sm">' + esc(day(s.start)) + " " + esc(time(s.start)) + "\u2013" + esc(time(s.end)) + (s.viaAgent ? " \u00b7 through the local agent" : "") + "</span>";
      $("summary").innerHTML = summary(s);
      var st = s.stats;
      var chip = function (cls, n, w) { return n ? '<span class="chip"><i class="' + cls + '"></i><b>' + n + "</b> " + w + "</span>" : ""; };
      $("chips").innerHTML = chip("k-kept", st.replaced, "swapped") + chip("k-back", st.restored, "put back") + chip("k-stop", st.readsBlocked, "reads stopped") + chip("k-stop", st.editsBlocked, "edits stopped") + chip("k-ask", st.asked, "approvals") + (s.files.length ? '<span class="chip">' + plural(s.files.length, "file") + "</span>" : "");
      $("feed").innerHTML = s.events.length ? s.events.map(function (e) {
        return '<li><span class="bar k-' + kind(e.event) + '"></span><span>' + describe(e) + '</span><span class="when" title="' + esc(e.ts) + '">' + esc(ago(e.ts)) + "</span></li>";
      }).join("") : '<li class="empty">Nothing in this session.</li>';
      $("map").innerHTML = s.mapping.length ? s.mapping.map(function (m) {
        var shown = revealed[m.standIn];
        var can = m.label !== "PRIVATE_KEY" && m.label !== "SECRET";
        return '<li><span class="type">' + esc(LABEL[m.label] || m.label) + '</span><span class="pair"><span class="mono real' + (shown ? " shown" : "") + '">' + esc(shown || m.masked) + '</span><span class="arrow">\u2192</span><span class="mono saw">' + esc(m.standIn) + "</span></span>"
          + (can ? '<button class="link" data-s="' + esc(m.standIn) + '">' + (shown ? "Hide" : "Reveal") + "</button>" : "<span></span>")
          + (m.seenIn.length ? '<span class="files">' + esc(m.seenIn.join(", ")) + "</span>" : "") + "</li>";
      }).join("") : '<li class="empty">Nothing was swapped in this session.</li>';
    }

    var rules = state.policy ? state.policy.rules : [];
    $("rules").innerHTML = state.policyError ? '<li class="empty">' + esc(state.policyError) + "</li>" : rules.length ? rules.map(function (ru) {
      var k = ru.ai_read === "block" ? "hidden" : ru.ai_read === "redact" ? "redact" : ru.ai_edit;
      var t = { hidden: "Hidden", redact: "Redact", block: "Block", review: "Review", warn: "Warn", allow: "Allow" }[k];
      return '<li><code>' + esc(ru.path) + '</code><span class="tag ' + esc(k) + '">' + esc(t) + "</span></li>";
    }).join("") : '<li class="empty">No rules yet. Run pawsoff init.</li>';
    $("lognote").textContent = (state.log.intact ? "The edit log is intact" : "The edit log is broken") + " (" + plural(state.log.entries, "entry").replace("entrys", "entries") + "). Each entry is chained by hash, so changing a past one shows up here and fails the pull request check.";
  }

  function received(text) {
    if (text === last) return;
    last = text;
    state = JSON.parse(text);
    render();
  }
  function refresh() {
    if (vscode) { vscode.postMessage({ type: "state" }); return; }
    fetch("/api/state" + Q, { headers: { "x-pawsoff-token": TOKEN } }).then(function (r) { return r.text(); }).then(received).catch(function () {});
  }
  function askReveal(standIn) {
    if (vscode) { vscode.postMessage({ type: "reveal", standIn: standIn }); return; }
    fetch("/api/reveal" + Q, { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ standIn: standIn }) })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) showRevealed(j.standIn, j.value); });
  }
  function showRevealed(standIn, value) {
    revealed[standIn] = value;
    render();
    clearTimeout(pending[standIn]);
    pending[standIn] = setTimeout(function () { delete revealed[standIn]; render(); }, 10000);
  }
  window.addEventListener("message", function (ev) {
    var m = ev.data || {};
    if (m.type === "state") received(m.json);
    if (m.type === "revealed") showRevealed(m.standIn, m.value);
    if (m.type === "focus" && m.session) { current = m.session; render(); }
  });
  $("slist").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { current = b.dataset.id; render(); } });
  $("spick").addEventListener("change", function (e) { current = e.target.value; render(); });
  document.querySelector(".tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    tab = b.dataset.tab;
    document.querySelectorAll(".tabs button").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
    document.querySelectorAll("[data-panel]").forEach(function (p) { p.hidden = p.dataset.panel !== tab; });
  });
  $("map").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-s]"); if (!b) return;
    var s = b.dataset.s;
    if (revealed[s]) { delete revealed[s]; render(); } else askReveal(s);
  });
  refresh();
  setInterval(refresh, 3000);
})();
</script>
</body>
</html>`;
}

module.exports = { page };
