'use strict';

// The corner pop-up: PawsOff companion. Black, white, Soft Indigo.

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
  --bg: #FFFFFF; --fg: #111111; --muted: #888888; --line: #E8E8E8; --soft: #F5F5F5;
  --accent: #C26A5A; --accent2: #A85546; --accent-soft: #FDF2F0;
  --stop: #C26A5A; --ask: #D4943A; --back: #5A9E6F; --kept: #C26A5A;
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #111111; --fg: #F0F0F0; --muted: #777777; --line: #262626; --soft: #1A1A1A;
    --accent: #D88A7A; --accent2: #E5A99C; --accent-soft: #2A1A17;
    --stop: #D88A7A; --ask: #E8B86D; --back: #6CC485; --kept: #D88A7A; color-scheme: dark; }
}
* { box-sizing: border-box; margin: 0; }
html, body { height: 100%; }
body { background: var(--bg); color: var(--fg); font: 13px/1.5 var(--font); display: flex; flex-direction: column; overflow: hidden; -webkit-font-smoothing: antialiased; }

header { display: flex; align-items: center; gap: 10px; padding: 14px 16px 12px; border-bottom: 1px solid var(--line); }
.logo { width: 20px; height: 20px; flex: none; }
.logo-text { font-size: 15px; font-weight: 700; letter-spacing: -0.02em; }
.hdr-right { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.status { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--muted); }
.status .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--back); }
.status.off .dot { background: var(--stop); }
@media (prefers-reduced-motion: no-preference) { .status:not(.off) .dot { animation: pulse 2s infinite; } }
@keyframes pulse { 50% { opacity: .3; } }
@keyframes pulse-fast { 0%, 100% { opacity: 1; } 50% { opacity: .2; } }
.status.active .dot { animation: pulse-fast 1s infinite; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
@keyframes pop { 0% { transform: scale(1); } 50% { transform: scale(1.15); } 100% { transform: scale(1); } }
.feed li { animation: fadeIn .3s ease; }
.big-num.bump { animation: pop .35s ease; }
.gear { background: none; border: none; padding: 2px; cursor: pointer; color: var(--muted); display: flex; }
.gear:hover { color: var(--fg); }
.gear svg { width: 15px; height: 15px; }

.hero { padding: 18px 16px 14px; }
.big-num { font-size: 40px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--accent); }
.big-label { font-size: 12px; color: var(--muted); margin-top: 4px; }
.hero-summary { font-size: 12px; color: var(--muted); margin-top: 10px; line-height: 1.5; }
.hero-summary strong { color: var(--fg); font-weight: 600; }

.tabs { display: flex; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.tab { flex: 1; background: none; border: none; padding: 8px 0; font: inherit; font-size: 11px; font-weight: 600; color: var(--muted); cursor: pointer; text-transform: uppercase; letter-spacing: .05em; border-bottom: 2px solid transparent; text-align: center; }
.tab:hover { color: var(--fg); }
.tab.on { color: var(--fg); border-bottom-color: var(--accent); }

.session { padding: 10px 16px; background: var(--accent-soft); border-bottom: 1px solid var(--line); }
.session .label { font-size: 9.5px; color: var(--accent); text-transform: uppercase; letter-spacing: .06em; font-weight: 700; }
.session .detail { margin-top: 2px; font-size: 12px; }
.session .detail b { font-weight: 700; }

.panel { flex: 1; overflow: auto; }
.feed { list-style: none; padding: 4px 16px; }
.feed li { padding: 10px 0; border-bottom: 1px solid var(--line); }
.feed li:last-child { border-bottom: 0; }
.ev-top { display: flex; align-items: center; gap: 8px; }
.ev-tag { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; padding: 2px 7px; border-radius: 3px; flex: none; }
.ev-tag.kept { background: var(--accent); color: white; }
.ev-tag.stop { background: var(--accent2); color: white; }
.ev-tag.ask { background: var(--ask); color: white; }
.ev-tag.back { background: var(--back); color: white; }
.ev-time { margin-left: auto; font-size: 10px; color: var(--muted); white-space: nowrap; }
.ev-msg { font-size: 12px; margin-top: 4px; line-height: 1.4; overflow-wrap: anywhere; }
.ev-msg code { font-family: var(--mono); font-size: 11px; background: var(--soft); padding: 1px 4px; border-radius: 3px; }
.ev-repo { font-size: 10px; color: var(--muted); margin-top: 2px; }
.empty { color: var(--muted); padding: 24px 16px; text-align: center; font-size: 12px; line-height: 1.6; }
.empty svg { width: 48px; height: 48px; margin: 0 auto 10px; display: block; opacity: .2; }
.sdesc { font-size: 10.5px; color: var(--muted); margin-top: 1px; font-style: italic; }

.settings { padding: 14px 16px; display: none; flex-direction: column; gap: 12px; overflow: auto; }
.settings.show { display: flex; }
.sgroup { border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; }
.sgroup .stitle { font-size: 9.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 700; margin-bottom: 6px; }
.srow { display: flex; justify-content: space-between; align-items: center; padding: 3px 0; font-size: 12px; }
.srow .sval { font-size: 11.5px; font-family: var(--mono); }
.srow .sval.on { color: var(--back); }
.srow .sval.off { color: var(--stop); }
.rules-list { margin-top: 4px; }
.rule { display: flex; gap: 8px; align-items: center; padding: 4px 0; font-size: 12px; border-bottom: 1px solid var(--line); }
.rule:last-child { border-bottom: 0; }
.rule .rpath { font-family: var(--mono); font-size: 11px; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.badge { display: inline-block; font-size: 9px; font-weight: 700; padding: 2px 6px; border-radius: 3px; text-transform: uppercase; letter-spacing: .03em; }
.badge.block { background: var(--fg); color: var(--bg); }
.badge.review { background: var(--ask); color: white; }
.badge.warn { border: 1px solid var(--line); color: var(--muted); }
.badge.redact { background: var(--accent); color: white; }
.badge.allow { border: 1px solid var(--line); color: var(--muted); }

.toggle { background: none; border: 1px solid var(--line); border-radius: 4px; padding: 2px 10px; font: inherit; font-size: 11px; font-family: var(--mono); cursor: pointer; color: var(--fg); }
.toggle:hover { border-color: var(--accent); }
.toggle.on { color: var(--back); border-color: var(--back); }
.toggle.off { color: var(--muted); border-color: var(--line); }
.add-row { display: flex; gap: 4px; margin-top: 8px; align-items: center; }
.sinput { background: var(--bg); border: 1px solid var(--line); border-radius: 4px; padding: 4px 8px; font: inherit; font-size: 11px; font-family: var(--mono); color: var(--fg); outline: none; }
.sinput:focus { border-color: var(--accent); }
.sbtn { background: var(--fg); color: var(--bg); border: none; border-radius: 4px; padding: 4px 10px; font: inherit; font-size: 11px; font-weight: 600; cursor: pointer; }
.sbtn:hover { opacity: 0.8; }
.sbtn-x { background: none; border: none; color: var(--muted); cursor: pointer; font-size: 14px; padding: 0 4px; }
.sbtn-x:hover { color: var(--stop); }
.custom-item { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-size: 12px; border-bottom: 1px solid var(--line); }
.custom-item:last-child { border-bottom: 0; }
.custom-item .clabel { font-weight: 700; font-size: 10px; text-transform: uppercase; color: var(--accent); }
.custom-item .cpattern { font-family: var(--mono); font-size: 11px; flex: 1; color: var(--muted); overflow-wrap: anywhere; }

.rep-item { padding: 8px 16px; border-bottom: 1px solid var(--line); font-size: 12px; cursor: pointer; }
.rep-item:hover { background: var(--soft); }
.rep-type { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); margin-bottom: 2px; }
.rep-pair { display: flex; gap: 6px; align-items: baseline; font-family: var(--mono); font-size: 11px; }
.rep-real { color: var(--muted); }
.rep-real.shown { color: var(--ask); font-weight: 600; }
.rep-arrow { color: var(--muted); }
.rep-fake { color: var(--accent); font-weight: 600; }
.rep-files { font-size: 10px; color: var(--muted); margin-top: 2px; }
.rule-item { padding: 8px 16px; border-bottom: 1px solid var(--line); display: flex; justify-content: space-between; align-items: center; }
.rule-path { font-family: var(--mono); font-size: 11px; }
.rule-badge { font-size: 9px; font-weight: 700; padding: 2px 6px; border-radius: 3px; text-transform: uppercase; }
.rule-badge.block, .rule-badge.hidden { background: var(--stop); color: white; }
.rule-badge.review, .rule-badge.warn { background: var(--ask); color: white; }
.rule-badge.redact { background: var(--accent); color: white; }
.rule-badge.allow { background: var(--soft); color: var(--muted); }

footer { display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; border-top: 1px solid var(--line); font-size: 10.5px; color: var(--muted); }
footer a { color: var(--accent); text-decoration: none; font-weight: 600; }
footer a:hover { text-decoration: underline; }
</style>
</head>
<body>
<header>
  <svg class="logo" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <ellipse cx="8.5" cy="6" rx="2.2" ry="2.7" fill="var(--fg)"/>
    <ellipse cx="15.5" cy="6" rx="2.2" ry="2.7" fill="var(--fg)"/>
    <ellipse cx="5" cy="11.5" rx="1.9" ry="2.4" fill="var(--fg)"/>
    <ellipse cx="19" cy="11.5" rx="1.9" ry="2.4" fill="var(--fg)"/>
    <path d="M12 11c-3.5 0-6 2.5-6 5.2 0 2.8 2.2 5.3 6 5.3s6-2.5 6-5.3C18 13.5 15.5 11 12 11Z" fill="var(--fg)"/>
  </svg>
  <span class="logo-text">PawsOff</span>
  <span class="hdr-right">
    <span class="status" id="live"><span class="dot"></span><span>Active</span></span>
    <button class="gear" id="gear-btn" title="Settings"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9"/></svg></button>
  </span>
</header>

<section class="hero">
  <div class="big-num" id="kept">0</div>
  <div class="big-label" id="kept-label">values kept from AI today</div>
  <div class="hero-summary" id="hero-summary"></div>
</section>

<div class="tabs" id="tabs">
  <button class="tab on" data-tab="activity">Activity</button>
  <button class="tab" data-tab="replaced">Replaced</button>
  <button class="tab" data-tab="policy">Policy</button>
  <button class="tab" data-tab="settings">\u2699</button>
</div>

<section class="session" id="session" hidden>
  <div class="label" id="stitle"></div>
  <div class="detail" id="ssum"></div>
</section>

<div class="panel" id="panel-activity">
  <ul class="feed" id="feed"></ul>
</div>

<div class="panel" id="panel-replaced" style="display:none">
  <div style="padding:6px 16px 4px;font-size:10px;color:var(--muted)">Real values \u2192 what the AI saw. Tap to reveal for 10s.</div>
  <ul class="feed" id="replaced-list"></ul>
</div>

<div class="panel" id="panel-policy" style="display:none">
  <ul class="feed" id="policy-rules"></ul>
</div>

<div class="settings panel" id="panel-settings">
  <div class="sgroup">
    <div class="stitle">Protection</div>
    <div class="srow"><span>Redaction<div class="sdesc">Replace personal data with stand-ins before AI sees it</div></span><button class="toggle" id="s-redact-btn" data-key="enabled">-</button></div>
    <div class="srow"><span>Mode<div class="sdesc">Placeholder: [EMAIL_1] &middot; Fake: realistic but not real</div></span><button class="toggle" id="s-mode-btn" data-key="mode">-</button></div>
    <div class="srow"><span>Local model<div class="sdesc">Extra detection via a model on this machine</div></span><span class="sval" id="s-model">-</span></div>
    <div class="srow"><span>Shell output<div class="sdesc">Also redact command output before AI reads it</div></span><span class="sval" id="s-shell">-</span></div>
  </div>
  <div class="sgroup">
    <div class="stitle">Custom labels</div>
    <div id="s-custom"></div>
    <div class="add-row" id="add-custom">
      <input type="text" id="cl-label" placeholder="SALARY" class="sinput" style="width:30%">
      <input type="text" id="cl-pattern" placeholder="\\$[\\d,]+\\.\\d{2}" class="sinput" style="width:45%">
      <button class="sbtn" id="cl-add">Add</button>
    </div>
  </div>
  <div class="sgroup">
    <div class="stitle">Rules</div>
    <div class="rules-list" id="s-rules"></div>
  </div>
  <div class="sgroup">
    <div class="stitle">Local storage</div>
    <div class="srow"><span>Vault<div class="sdesc">Encrypted stand-in mappings on this machine</div></span><span class="sval" id="s-vault">-</span></div>
    <div class="srow"><span>Events<div class="sdesc">Activity log (counts only, never real values)</div></span><span class="sval" id="s-events">-</span></div>
    <div class="srow"><span>Location<div class="sdesc" id="s-dbpath" style="font-family:var(--mono);font-size:10px">~/.pawsoff/</div></span></div>
    <div style="margin-top:8px;display:flex;gap:6px">
      <button class="sbtn" id="clear-session" style="background:var(--stop)">Clear this session</button>
      <button class="sbtn" id="clear-all" style="background:var(--stop)">Clear all data</button>
    </div>
  </div>
  <div class="sgroup">
    <div class="stitle">Info</div>
    <div class="srow"><span>Policy</span><span class="sval" id="s-file">-</span></div>
    <div class="srow"><span>Repo</span><span class="sval" id="s-repo">-</span></div>
    <div class="srow"><span>Sessions today</span><span class="sval" id="s-sessions">0</span></div>
    <div class="srow"><span>Runs on</span><span class="sval on">This machine only</span></div>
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
  var last = "";
  var currentTab = "activity";

  document.querySelectorAll(".tab").forEach(function (btn) {
    btn.addEventListener("click", function () {
      currentTab = btn.dataset.tab;
      document.querySelectorAll(".tab").forEach(function (b) { b.className = "tab" + (b.dataset.tab === currentTab ? " on" : ""); });
      $("panel-activity").style.display = currentTab === "activity" ? "" : "none";
      $("panel-replaced").style.display = currentTab === "replaced" ? "" : "none";
      $("panel-policy").style.display = currentTab === "policy" ? "" : "none";
      $("panel-settings").className = "settings panel" + (currentTab === "settings" ? " show" : "");
      $("session").style.display = currentTab === "activity" ? "" : "none";
      if (currentTab === "settings") loadSettings();
      if (currentTab === "replaced" || currentTab === "policy") loadState();
    });
  });
  $("gear-btn").addEventListener("click", function () {
    document.querySelector('.tab[data-tab="settings"]').click();
  });

  var LABEL = { EMAIL: "email", PHONE: "phone", TFN: "TFN", ABN: "ABN", MEDICARE: "Medicare", CARD: "card", BSB: "BSB", ACCOUNT: "account", ADDRESS: "address", DOB: "DOB", NAME: "name", SECRET: "secret", PRIVATE_KEY: "key" };
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function words(f) { return Object.keys(f || {}).map(function (k) { return plural(f[k], LABEL[k] || k.toLowerCase()); }).join(", "); }
  function kind(e) { return e === "redacted" || e === "gateway_redacted" ? "kept" : e === "blocked" || e === "read_blocked" ? "stop" : e === "asked" || e === "warned" || e === "uncertain" || e === "image_warning" ? "ask" : "back"; }
  function tagLabel(e) {
    switch (e) {
      case "redacted": case "gateway_redacted": return "Redacted";
      case "read_blocked": case "blocked": return "Blocked";
      case "asked": return "Review";
      case "warned": return "Flagged";
      case "uncertain": return "Unsure";
      case "image_warning": return "Warning";
      case "restored": case "gateway_restored": return "Restored";
      default: return e;
    }
  }
  function line(e) {
    var f = e.path ? "<code>" + esc(e.path) + "</code>" : "";
    switch (e.event) {
      case "redacted": return esc(words(e.found)) + " in " + f;
      case "gateway_redacted": return esc(words(e.found)) + " in outgoing prompt";
      case "read_blocked": return f;
      case "blocked": return f;
      case "asked": return f;
      case "warned": return f;
      case "uncertain": return "Possible PII in " + f;
      case "image_warning": return f + " may contain personal data";
      case "restored": case "gateway_restored": return plural(e.count || 0, "value") + " back to real data";
      default: return esc(e.event);
    }
  }
  function ago(ts) {
    var s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
    return s < 10 ? "just now" : s < 60 ? Math.floor(s) + "s ago" : s < 3600 ? Math.floor(s / 60) + "m" : s < 86400 ? Math.floor(s / 3600) + "h" : new Date(ts).toLocaleDateString();
  }

  var prevKept = -1;
  function render(d) {
    var t = d.today;
    var keptEl = $("kept");
    if (prevKept >= 0 && t.kept !== prevKept) keptEl.classList.add("bump");
    setTimeout(function () { keptEl.classList.remove("bump"); }, 400);
    prevKept = t.kept;
    keptEl.textContent = t.kept;
    $("kept-label").textContent = (t.kept === 1 ? "value" : "values") + " kept from AI today";
    var bits = [];
    if (t.stopped) bits.push("<strong>" + t.stopped + "</strong> blocked");
    if (t.asked) bits.push("<strong>" + t.asked + "</strong> reviewed");
    if (t.restored) bits.push("<strong>" + t.restored + "</strong> restored");
    $("hero-summary").innerHTML = bits.length ? bits.join(" &middot; ") : "Nothing flagged yet today.";

    // Active / Idle detection
    var latestTs = d.events.length ? new Date(d.events[0].ts).getTime() : 0;
    var secsSince = latestTs ? (Date.now() - latestTs) / 1000 : 999;
    var live = $("live");
    if (secsSince < 30) { live.className = "status active"; live.lastElementChild.textContent = "Active"; }
    else if (secsSince < 120) { live.className = "status"; live.lastElementChild.textContent = "Active"; }
    else { live.className = "status"; live.lastElementChild.textContent = "Idle"; }

    var s = d.current;
    $("session").hidden = !s || currentTab !== "activity";
    if (s) {
      $("stitle").textContent = s.repo + (s.session ? " \u00b7 " + s.session.slice(0, 8) : "");
      var bits = [];
      if (s.kept) bits.push("<b>" + s.kept + "</b> redacted");
      if (s.stopped) bits.push("<b>" + s.stopped + "</b> blocked");
      if (s.asked) bits.push("<b>" + s.asked + "</b> pending");
      $("ssum").innerHTML = bits.length ? bits.join(" \u00b7 ") : "Session clean \u2014 nothing flagged";
      $("full").href = "/full?t=" + encodeURIComponent(TOKEN) + "&root=" + encodeURIComponent(s.root);
    }

    if (currentTab === "activity") {
      // Group consecutive redaction events within 5s of each other
      var grouped = [];
      for (var gi = 0; gi < d.events.length; gi++) {
        var ev = d.events[gi];
        if ((ev.event === "redacted" || ev.event === "gateway_redacted") && grouped.length) {
          var prev = grouped[grouped.length - 1];
          if ((prev._event === "redacted" || prev._event === "gateway_redacted") && Math.abs(new Date(ev.ts) - new Date(prev.ts)) < 5000) {
            prev._count = (prev._count || 1) + 1;
            prev._totalFound = (prev._totalFound || Object.values(prev.found || {}).reduce(function (a, b) { return a + b; }, 0))
              + Object.values(ev.found || {}).reduce(function (a, b) { return a + b; }, 0);
            continue;
          }
        }
        grouped.push(Object.assign({ _event: ev.event, _count: 1 }, ev));
      }

      $("feed").innerHTML = grouped.length ? grouped.map(function (e) {
        var k = kind(e._event || e.event);
        var msg = e._count > 1
          ? "Redacted " + e._totalFound + " values across " + e._count + " files"
          : line(e);
        return '<li>'
          + '<div class="ev-top"><span class="ev-tag ' + k + '">' + tagLabel(e._event || e.event) + '</span><span class="ev-time">' + ago(e.ts) + '</span></div>'
          + '<div class="ev-msg">' + msg + '</div>'
          + '<div class="ev-repo">' + esc(e.repo) + '</div>'
          + '</li>';
      }).join("") : '<li class="empty"><svg viewBox="0 0 24 24" fill="none"><ellipse cx="8.5" cy="6" rx="2.2" ry="2.7" fill="currentColor"/><ellipse cx="15.5" cy="6" rx="2.2" ry="2.7" fill="currentColor"/><ellipse cx="5" cy="11.5" rx="1.9" ry="2.4" fill="currentColor"/><ellipse cx="19" cy="11.5" rx="1.9" ry="2.4" fill="currentColor"/><path d="M12 11c-3.5 0-6 2.5-6 5.2 0 2.8 2.2 5.3 6 5.3s6-2.5 6-5.3C18 13.5 15.5 11 12 11Z" fill="currentColor"/></svg>PawsOff is watching.<br>Start an AI coding session and activity will appear here.</li>';
    }
  }

  var currentSettings = {};

  function postSettings(changes) {
    fetch("/api/settings", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify(changes) })
      .then(function () { loadSettings(); })
      .catch(function () {});
  }

  $("s-redact-btn").addEventListener("click", function () { postSettings({ enabled: !currentSettings.redactEnabled }); });
  $("s-mode-btn").addEventListener("click", function () { postSettings({ mode: currentSettings.mode === "fake" ? "placeholder" : "fake" }); });
  $("cl-add").addEventListener("click", function () {
    var label = $("cl-label").value.trim();
    var pattern = $("cl-pattern").value.trim();
    if (!label || !pattern) return;
    postSettings({ addCustom: { label: label, pattern: pattern } });
    $("cl-label").value = "";
    $("cl-pattern").value = "";
  });

  $("clear-session").addEventListener("click", function () {
    if (!confirm("Clear this session's data? The activity log entries for this session will be removed.")) return;
    fetch("/api/clear", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ type: "session" }) })
      .then(function () { refresh(); loadSettings(); });
  });
  $("clear-all").addEventListener("click", function () {
    if (!confirm("Clear ALL local PawsOff data for this repo? This removes all events and vault mappings. Your .pawsoff.yml policy is not affected.")) return;
    fetch("/api/clear", { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ type: "all" }) })
      .then(function () { refresh(); loadSettings(); });
  });

  function loadSettings() {
    fetch("/api/settings", { headers: { "x-pawsoff-token": TOKEN } })
      .then(function (r) { return r.json(); })
      .then(function (s) {
        currentSettings = s;
        $("s-redact-btn").textContent = s.redactEnabled ? "On" : "Off";
        $("s-redact-btn").className = "toggle " + (s.redactEnabled ? "on" : "off");
        $("s-mode-btn").textContent = s.mode || "placeholder";
        $("s-mode-btn").className = "toggle";
        $("s-model").textContent = s.localModel || "None";
        $("s-model").className = "sval " + (s.localModel ? "on" : "");
        $("s-shell").textContent = s.shellOutput ? "On" : "Off";
        $("s-shell").className = "sval " + (s.shellOutput ? "on" : "off");
        $("s-vault").textContent = (s.vaultEntries || 0) + " mappings";
        $("s-vault").className = "sval";
        $("s-events").textContent = (s.eventCount || 0) + " entries";
        $("s-events").className = "sval";
        if (s.dbPath) $("s-dbpath").textContent = s.dbPath;
        $("s-file").textContent = s.policyFile || "-";
        $("s-repo").textContent = s.repo || "-";
        $("s-sessions").textContent = s.sessions || "0";
        $("s-rules").innerHTML = (s.rules || []).map(function (r) {
          var action = r.ai_read === "block" ? "block" : r.ai_read === "redact" ? "redact" : r.ai_edit || "allow";
          return '<div class="rule"><span class="badge ' + esc(action) + '">' + esc(action) + '</span><span class="rpath">' + esc(r.path) + '</span></div>';
        }).join("") || '<div style="font-size:12px;color:var(--muted)">No rules</div>';
        $("s-custom").innerHTML = (s.custom || []).map(function (c) {
          return '<div class="custom-item"><span class="clabel">' + esc(c.label) + '</span><span class="cpattern">' + esc(c.pattern || c.columns.join(", ")) + '</span><button class="sbtn-x" data-remove="' + esc(c.label) + '">\u00d7</button></div>';
        }).join("") || '<div style="font-size:11px;color:var(--muted);padding:4px 0">No custom labels. Add one below.</div>';
        document.querySelectorAll(".sbtn-x[data-remove]").forEach(function (btn) {
          btn.addEventListener("click", function () { postSettings({ removeCustom: btn.dataset.remove }); });
        });
      })
      .catch(function () {});
  }

  var revealed = {};
  var revealPending = {};
  var LABEL = { EMAIL: "Email", PHONE: "Phone", TFN: "TFN", ABN: "ABN", MEDICARE: "Medicare", CARD: "Card", BSB: "BSB", ACCOUNT: "Account", ADDRESS: "Address", DOB: "DOB", NAME: "Name", SECRET: "Secret", PRIVATE_KEY: "Key", CONFIDENTIAL: "Confidential" };

  function loadState() {
    var root = (currentSettings && currentSettings.root) ? currentSettings.root : null;
    var q = root ? "?root=" + encodeURIComponent(root) : "";
    fetch("/api/state" + q, { headers: { "x-pawsoff-token": TOKEN } })
      .then(function (r) { return r.json(); })
      .then(function (state) {
        // Render replacements
        var allMappings = [];
        (state.sessions || []).forEach(function (s) { (s.mapping || []).forEach(function (m) { allMappings.push(m); }); });
        $("replaced-list").innerHTML = allMappings.length ? allMappings.map(function (m) {
          var shown = revealed[m.standIn];
          return '<div class="rep-item" data-standin="' + esc(m.standIn) + '"><div class="rep-type">' + esc(LABEL[m.label] || m.label) + '</div><div class="rep-pair"><span class="rep-real' + (shown ? " shown" : "") + '">' + esc(shown || m.masked) + '</span><span class="rep-arrow">\u2192</span><span class="rep-fake">' + esc(m.standIn) + '</span></div>'
            + (m.seenIn && m.seenIn.length ? '<div class="rep-files">' + esc(m.seenIn.join(", ")) + '</div>' : '') + '</div>';
        }).join("") : '<li class="empty">No replacements yet.</li>';

        // Render policy
        var rules = state.policy ? state.policy.rules : [];
        $("policy-rules").innerHTML = rules.length ? rules.map(function (r) {
          var k = r.ai_read === "block" ? "hidden" : r.ai_read === "redact" ? "redact" : r.ai_edit || "allow";
          return '<div class="rule-item"><span class="rule-path">' + esc(r.path) + '</span><span class="rule-badge ' + esc(k) + '">' + esc(k) + '</span></div>';
        }).join("") : '<li class="empty">No rules. Run pawsoff init.</li>';
      })
      .catch(function () {});
  }

  // Reveal on click
  document.addEventListener("click", function (e) {
    var item = e.target.closest(".rep-item[data-standin]");
    if (!item) return;
    var s = item.dataset.standin;
    if (revealed[s]) { delete revealed[s]; loadState(); return; }
    var root = (currentSettings && currentSettings.root) ? currentSettings.root : null;
    var q = root ? "?root=" + encodeURIComponent(root) : "";
    fetch("/api/reveal" + q, { method: "POST", headers: { "x-pawsoff-token": TOKEN, "content-type": "application/json" }, body: JSON.stringify({ standIn: s }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return;
        revealed[j.standIn] = j.value;
        loadState();
        clearTimeout(revealPending[j.standIn]);
        revealPending[j.standIn] = setTimeout(function () { delete revealed[j.standIn]; loadState(); }, 10000);
      });
  });

  function refresh() {
    fetch("/api/feed", { headers: { "x-pawsoff-token": TOKEN } })
      .then(function (r) { return r.text(); })
      .then(function (txt) {
        $("live").className = "status";
        $("live").lastElementChild.textContent = "Active";
        if (txt !== last) { last = txt; render(JSON.parse(txt)); }
      })
      .catch(function () {
        $("live").className = "status off";
        $("live").lastElementChild.textContent = "Offline";
      });
  }

  try { if (window.outerWidth > 500) { window.resizeTo(360, 540); window.moveTo(screen.availWidth - 380, screen.availHeight - 560); } } catch (e) {}
  refresh();
  setInterval(refresh, 2000);
})();
</script>
</body>
</html>`;
}

module.exports = { popupPage };
