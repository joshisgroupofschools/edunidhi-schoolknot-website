'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const prioritySource = source.split(/\r?\n/).find(line => line.startsWith('function todayWorkPriority('));
assert.ok(prioritySource, 'today work has one deterministic priority rule');
const priority = Function(`${prioritySource}; return todayWorkPriority`)();
assert.equal(priority({messages: 2, send: 1, stop: 4}).category, 'TODAY_ACTION_LIST', 'expired-permission actions are ahead of other daily work');
assert.match(priority({messages: 0, send: 1, stop: 4}).text, /SEND follow-up.*STOP follow-up/, 'the expired action queue follows its existing SEND-before-STOP order');
assert.equal(priority({messages: 2}).category, 'PARENT_MESSAGES_TODAY', 'parent messages are the next priority when no expired action remains');
assert.equal(priority({messages:1,collectCards:1800}).category,'PARENT_MESSAGES_TODAY','one parent message outranks a much larger low-priority card-collection queue');
assert.equal(priority({send:1,stop:0,cards:1800}).category,'TODAY_ACTION_LIST','urgent SEND work outranks a much larger internal card-issue queue');
assert.equal(priority({slips: 3}).category, 'PERMISSION_TO_ISSUE_PAID');
assert.equal(priority({collectCards: 2, cards: 8}).category, 'COLLECT_BACK_CARD');
assert.equal(priority({cards: 8}).category, 'BIOMETRIC_TO_ISSUE');
assert.equal(priority({}).category, '', 'no-work state has no false list button');
assert.match(html, /selectTodayWork\(this\.dataset\.category\)/, 'the priority button opens the queue named by the priority rule');
assert.match(html, /PARENT MESSAGES TODAY/, 'the daily message queue states what its count means');
assert.match(html, /Did you know\?/, 'the collection insight is available outside the login overlay');
assert.match(html, /@media\(max-width:1024px\)[\s\S]*?#studentRows>tr\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/, 'student rows become readable cards at mobile widths');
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
