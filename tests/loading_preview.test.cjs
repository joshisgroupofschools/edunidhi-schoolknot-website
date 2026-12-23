'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const rotation = source.match(/function startInchargeFactRotation\(\)\{[^\n]+\}/)?.[0];
const stopRotation = source.match(/function stopInchargeFactRotation\(\)\{[^\n]+\}/)?.[0];
const finishPreview = source.match(/function finishLoginStatsPreviewIfReady\(\)\{[^\n]+\}/)?.[0];
const previewStart = source.indexOf('function showLoginStatsPreview(){');
const previewEnd = source.indexOf('\nfunction managementLoginFacts()', previewStart);
assert.ok(rotation && stopRotation && finishPreview && previewStart >= 0 && previewEnd > previewStart, 'loading preview and rotation functions exist');

let timerCallback;
let timerDelay = 0;
let timerCleared = false;
const context = vm.createContext({
  loginFactRotationTimer: null,
  loginFactRotationActive: false,
  loginFactRotationIndex: 0,
  loginStatsPreviewActive: true,
  loginStatsDashboardReady: false,
  loginStatsTimer: 77,
  data: null,
  feeInsightItems: () => ['fact one', 'fact two', 'fact three'],
  renderUpdateMotivationStats() {},
  renderLoginPreviewStat() {},
  setInterval(callback, delay) { timerCallback = callback; timerDelay = delay; return 88; },
  clearInterval(id) { if (id === 88) timerCleared = true; },
  document: { getElementById: () => ({ hidden: false, style: {}, classList: { remove() {} } }) },
});
vm.runInContext(`${rotation}; ${stopRotation}; ${finishPreview}`, context);
context.startInchargeFactRotation();
assert.equal(timerDelay, 5000, 'automatic fact rotation interval is exactly five seconds');
timerCallback();
assert.equal(context.loginFactRotationIndex, 1, 'the next fact appears on the first timer tick');
timerCallback();
assert.equal(context.loginFactRotationIndex, 2, 'the third fact appears on the next timer tick');
context.stopInchargeFactRotation();
assert.equal(timerCleared, true, 'rotation timer is stopped when requested');

context.loginStatsPreviewActive = true;
context.loginStatsDashboardReady = false;
context.data = null;
context.finishLoginStatsPreviewIfReady();
assert.equal(context.loginStatsPreviewActive, true, 'loading facts remain while workspace data is not ready');
context.loginStatsDashboardReady = true;
context.finishLoginStatsPreviewIfReady();
assert.equal(context.loginStatsPreviewActive, true, 'facts remain until actual workspace data exists');
context.data = {};
context.finishLoginStatsPreviewIfReady();
assert.equal(context.loginStatsPreviewActive, false, 'facts stop when the workspace data is ready');

const previewSource = source.slice(previewStart, previewEnd);
assert.doesNotMatch(previewSource, /seconds>=55\)\{loginStatsPreviewActive=false/, 'a timer alone cannot hide the loading experience before the workspace is ready');
assert.match(previewSource, /seconds>=55\?'Still checking\. Your student list will open when ready\.'/,'long waits keep the user informed without closing the screen into a second loader');
assert.match(previewSource, /if\(!isInChargeLogin\(\)\)loadManagementLoginStats\(\)/, 'the same loading experience works for both management and in-charge logins');
assert.match(html, /Checking latest payments/);
assert.match(html, /Your student list will open as soon as it is ready/);
assert.doesNotMatch(html.match(/id="inchargeUpdateOverlay"[^>]*>[\s\S]*?<\/div><\/section><\/div>/)?.[0] || '', /Reading SchoolKnot|validating|cache|snapshot|payload|revision|saved roster/i, 'loading copy uses plain staff-facing language');

console.log('Loading preview rotation and workspace-ready transition checks passed.');
