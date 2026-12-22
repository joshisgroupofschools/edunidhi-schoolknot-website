'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const appBuild = source.match(/const APP_BUILD='([^']+)'/)?.[1];
assert.ok(appBuild && html.includes(`app.js?v=${appBuild}`), 'the HTML cache-buster must match the deployed JavaScript build');

assert.match(source, /function lockWebsite\(message='?'?\)\s*\{[\s\S]*?callApi\('logout'\)/, 'logout must ask the server to revoke the active token');
assert.match(source, /dataRequestGeneration\+\+;activeLedgerAdmission='';data=null/, 'logout must invalidate in-flight loads and discard private roster state');
assert.match(source, /indexedDB\.deleteDatabase\(DATA_CACHE_DB\)/, 'logout must request deletion of the IndexedDB finance cache');
assert.match(source, /function closeLedger\(\)\{activeLedgerAdmission='';/, 'closing a ledger must invalidate its outstanding response');
assert.match(source, /if\(activeLedgerAdmission!==admission\)return;if\(!result\.ok\)/, 'late ledger responses must not reopen a closed or switched ledger');
assert.match(source, /backgroundRefreshFailures===3&&data/, 'version-check failures must only warn after repeated failures');
assert.match(source, /Could not confirm newer figures/, 'version-check failures must explain freshness uncertainty without erasing saved data');
const dashboardLoader = source.match(/function finishDashboardLoad\([\s\S]*?\n\}/)?.[0] || '';
assert.ok(dashboardLoader.includes('data=result.data||{}'), 'a stale verified roster must render immediately');
assert.ok(!dashboardLoader.includes("callApi('rebuildDashboard')"), 'login must not start a full Sheet rebuild for a stale dashboard');
assert.ok(dashboardLoader.includes('startLoginPaymentDelta()'), 'the incremental payment check must continue after rendering saved data');
assert.match(source, /function requireFreshStudentData\(\)\{if\(data&&!data\.dashboardStale\)return true;if\(data\?\.dashboardStale\)status\('Student list is updating'/, 'staff cannot optimistically save action changes against a stale roster');
assert.match(source, /event\.key==='Tab'&&dialog\)[\s\S]*?first\.focus\(\)[\s\S]*?last\.focus\(\)|event\.key==='Tab'&&dialog\)[\s\S]*?last\.focus\(\)[\s\S]*?first\.focus\(\)/, 'keyboard focus stays inside open dialogs');
assert.match(source, /function lastVerifiedDataTimestamp\(dashboard=data\)[\s\S]*?return !dashboard\.dashboardStale[\s\S]*?dashboard\.lastPaymentCheck/, 'the last-updated time advances after a verified payment refresh, but stays on the last full update while stale');
const timestampSource = source.match(/function lastVerifiedDataTimestamp\(dashboard=data\)\{[^\n]+\}/)?.[0];
assert.ok(timestampSource, 'the verified timestamp helper exists');
const getVerifiedTimestamp = Function(`${timestampSource}; return lastVerifiedDataTimestamp`)();
assert.equal(getVerifiedTimestamp({lastSuccess:'2026-12-21T10:00:00Z',lastPaymentCheck:'2026-12-22T02:51:00Z',dashboardStale:false}), '2026-12-22T02:51:00Z', 'a completed payment refresh is shown as the latest verified update');
assert.equal(getVerifiedTimestamp({lastSuccess:'2026-12-21T10:00:00Z',lastPaymentCheck:'2026-12-22T02:51:00Z',dashboardStale:true}), '2026-12-21T10:00:00Z', 'a pending or stale dashboard does not advertise an unverified payment refresh as current');

console.log('Active Pages source reliability regression checks passed.');
