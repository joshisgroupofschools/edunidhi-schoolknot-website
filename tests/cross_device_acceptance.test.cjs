'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const start = source.indexOf('function applyWorkflowChangesToDashboard(');
const end = source.indexOf('\nfunction renderPin(', start);
assert.ok(start >= 0 && end > start, 'the client workflow-delta applier is present');
const context = vm.createContext({
  pastDueTotalCache:new WeakMap(), automaticPermissionDateCache:new WeakMap(),
  studentTierCache:new WeakMap(), studentDueStatusCache:new WeakMap(), permissionRecordsCache:new WeakMap(),
});
const invalidation = source.match(/function invalidateStudentMetrics\(student\)\{[^\n]+\}/)?.[0] || '';
assert.ok(invalidation, 'student-derived metrics have one production invalidation function');
vm.runInContext(`${invalidation}\n${source.slice(start, end)}`, context);
const makeDevice = () => ({groups: {'SSC 1-5': [{admission: 'TEST-1', permissionDate: '2026-12-15', permissionDateSource: 'MANUAL', permissionHistory: [], manualActionState: 'STOP'}]}});
const deviceA = makeDevice();
const deviceB = makeDevice();
const primeMetrics = student => {
  for (const name of ['pastDueTotalCache','automaticPermissionDateCache','studentTierCache','studentDueStatusCache','permissionRecordsCache']) context[name].set(student, 'old');
};
const assertMetricsInvalidated = student => {
  for (const name of ['pastDueTotalCache','automaticPermissionDateCache','studentTierCache','studentDueStatusCache','permissionRecordsCache']) assert.equal(context[name].has(student), false, `${name} must be invalidated after a workflow update`);
};
const change = (device, item) => context.applyWorkflowChangesToDashboard(device, [item]);

// Device A's confirmed permission extension is replayed to Device B from the
// server's workflow delta, then also reaches a second open tab on Device A.
const extension = {type: 'permission', admission: 'TEST-1', previousDate: '2026-12-15', permissionDate: '2026-12-25', source: 'MANUAL', updatedAt: '2026-12-22T04:00:00Z'};
change(deviceA, extension);
change(deviceB, extension);
assert.equal(deviceA.groups['SSC 1-5'][0].permissionDate, '2026-12-25');
assert.equal(deviceB.groups['SSC 1-5'][0].permissionDate, '2026-12-25');
assert.equal(deviceB.groups['SSC 1-5'][0].permissionHistory.length, 1, 'the remote device retains the confirmed permission event');

// SEND/STOP and issued/message state cross sessions, including undo/clear.
change(deviceB, {type: 'actionState', admission: 'TEST-1', state: 'SEND', updatedAt: '2026-12-22T04:01:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].manualActionState, 'SEND');
change(deviceA, {type: 'workIssued', admission: 'TEST-1', workType: 'CARD', paymentKey: 'PAY-1', cardStatus: 'ISSUED', issuedAt: '2026-12-22T04:02:00Z'});
primeMetrics(deviceB.groups['SSC 1-5'][0]);
change(deviceB, {type: 'workIssued', admission: 'TEST-1', workType: 'CARD', paymentKey: 'PAY-1', cardStatus: 'ISSUED', issuedAt: '2026-12-22T04:02:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].cardWorkIssuedPaymentKey, 'PAY-1');
assertMetricsInvalidated(deviceB.groups['SSC 1-5'][0]);
primeMetrics(deviceB.groups['SSC 1-5'][0]);
change(deviceB, {type: 'workCleared', admission: 'TEST-1', workType: 'CARD', updatedAt: '2026-12-22T04:03:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].cardWorkIssuedPaymentKey, '');
assert.equal(deviceB.groups['SSC 1-5'][0].cardStatus, '');
assertMetricsInvalidated(deviceB.groups['SSC 1-5'][0]);
change(deviceB, {type: 'actionState', admission: 'TEST-1', state: 'STOP', updatedAt: '2026-12-22T04:04:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].manualActionState, 'STOP');

// A late response from an earlier fetch generation is rejected before it can
// replace the newer roster with old balances or permission dates.
const loader = source.match(/function finishDashboardLoad\([\s\S]*?\n\}/)?.[0] || '';
assert.match(loader, /if\(generation!==dataRequestGeneration\)return;/, 'late dashboard generations are discarded before mutation');
assert.ok(loader.indexOf('if(generation!==dataRequestGeneration)return;') < loader.indexOf('data=result.data||{}'), 'a delayed old fetch cannot overwrite the newer device state');
assert.match(source, /dashboardSnapshotChanged\(version\.data\)/, 'a new payment dashboard revision is distinguished from a workflow-only update');
assert.match(source, /dashboardVersionVerificationAfterPayment=true;loadData\(\)/, 'a completed incremental payment check requests the newer dashboard state');

console.log('Deterministic cross-device workflow and stale-response acceptance checks passed.');
