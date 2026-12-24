'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
assert.doesNotMatch(html, /START HERE|today-work-priority/i, 'the requested priority recommendation section is removed');
assert.doesNotMatch(source, /function todayWorkPriority\(/, 'obsolete priority recommendation logic is removed');
assert.match(html, /PARENT MESSAGES TODAY/, 'the daily message queue states what its count means');
assert.match(html, /Did you know\?/, 'the collection insight is available outside the login overlay');
assert.match(html, /@media\(max-width:1024px\)[\s\S]*?#studentRows>tr\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/, 'student rows become readable cards at mobile widths');
assert.match(html, /@media \(min-width:701px\) and \(max-width:1024px\)\{\.table-scroll>table\{width:100%!important;min-width:0!important/, 'tablet card layout overrides the desktop table minimum width');
assert.match(html, /\.pin-card\{width:calc\(100vw - 32px\);max-width:440px;min-width:0;/, 'the passcode card is constrained to the actual phone viewport');
const touchTargets = html.slice(html.indexOf('<style id="mobile-touch-target-final">'), html.indexOf('</style>', html.indexOf('<style id="mobile-touch-target-final">')));
assert.match(touchTargets, /max-width:700px[\s\S]*?grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/, 'phone action buttons share the row without a wasted seventh column');
assert.match(touchTargets, /min-height:44px!important/, 'phone action buttons retain a usable minimum tap height');
assert.match(touchTargets, /font-size:clamp\(9px,2\.7vw,11px\)!important/, 'phone action labels stay readable instead of collapsing to 5px');
assert.match(touchTargets, /max-width:360px[\s\S]*?font-size:9px!important/, 'narrow phones keep labels above the old 8px override');
assert.match(touchTargets, /min-width:701px[\s\S]*?font-size:9px/, 'desktop action labels remain readable at compact table widths');

const freshnessSource = ['function lastVerifiedDataTimestamp', 'function setInchargeFreshnessNotice', 'function refreshInchargeFreshnessNotice']
  .map(name => source.slice(source.indexOf(name), source.indexOf('\n', source.indexOf(name))))
  .join('\n');
const notice = {children: [], className: '', replaceChildren(){this.children=[];}, append(node){this.children.push(node);}};
const context = vm.createContext({
  data: null, loginPaymentDeltaWarning: '', loginStatsAwaitingDashboard: false,
  loginPaymentDeltaInFlight: false, loginRefreshInProgress: false,
  isInChargeLogin: () => true,
  document: {getElementById: id => id === 'inchargeSimpleNotice' ? notice : null, createElement: tag => ({tag, textContent:'', className:'', setAttribute(){}, onclick:null})},
  retryInchargePaymentUpdate() {},
  Date
});
vm.runInContext(freshnessSource, context);
context.data = {lastSuccess: new Date().toISOString(), dashboardStale:false};
context.refreshInchargeFreshnessNotice();
assert.match(notice.children[0].textContent, /Payments updated just now/);
context.loginPaymentDeltaInFlight = true;
context.refreshInchargeFreshnessNotice();
assert.equal(notice.children[0].textContent, 'Updating latest payments…');
context.loginPaymentDeltaInFlight = false;
context.loginPaymentDeltaWarning = 'private backend detail';
context.refreshInchargeFreshnessNotice();
assert.match(notice.children[0].textContent, /Payments not updated/);
assert.equal(notice.children[1].textContent, 'Retry');
assert.doesNotMatch(notice.children[0].textContent, /cache|roster|saved|revision|fallback/i);
console.log('Today’s work priority, queue routing, responsive action targets, and simple payment freshness checks passed.');
