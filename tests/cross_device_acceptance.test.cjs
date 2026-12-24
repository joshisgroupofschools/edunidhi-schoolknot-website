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
const makeDevice = () => ({groups: {'SSC 1-5': [{admission: 'TEST-1', group:'SSC 1-5', permissionDate: '2026-12-15', permissionDateSource: 'MANUAL', permissionHistory: [], manualActionState: 'STOP'}]}});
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
const extension = {type: 'permission', admission: 'TEST-1', group:'SSC 1-5', previousDate: '2026-12-15', permissionDate: '2026-12-25', source: 'MANUAL', updatedAt: '2026-12-22T04:00:00Z'};
change(deviceA, extension);
change(deviceB, extension);
assert.equal(deviceA.groups['SSC 1-5'][0].permissionDate, '2026-12-25');
assert.equal(deviceB.groups['SSC 1-5'][0].permissionDate, '2026-12-25');
assert.equal(deviceB.groups['SSC 1-5'][0].permissionHistory.length, 1, 'the remote device retains the confirmed permission event');

// Equal admission values in different authoritative groups remain isolated.
const collision = {groups:{'SSC 1-5':[{admission:'915',group:'SSC 1-5',permissionDate:'2026-12-15'}],'SSC 6-10':[{admission:'915',group:'SSC 6-10',permissionDate:'2026-12-15'}]}};
change(collision,{type:'permission',admission:'915',group:'SSC 6-10',permissionDate:'2026-12-25'});
assert.equal(collision.groups['SSC 1-5'][0].permissionDate,'2026-12-15','a same-number student in another group is untouched');
assert.equal(collision.groups['SSC 6-10'][0].permissionDate,'2026-12-25','the group-scoped workflow delta updates its intended student');
change(collision,{type:'permission',admission:'915',permissionDate:'2026-12-30'});
assert.equal(collision.groups['SSC 1-5'][0].permissionDate,'2026-12-15','legacy unscoped deltas are ignored when admission is ambiguous');
assert.equal(collision.groups['SSC 6-10'][0].permissionDate,'2026-12-25','legacy unscoped deltas cannot overwrite either duplicate');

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

// The remaining work and parent-message states must also be visible after a
// second client applies the same server delta.
const shareWithSecondDevice = item => { change(deviceA, item); change(deviceB, item); };
shareWithSecondDevice({type:'actionState',admission:'TEST-1',state:'SEND',updatedAt:'2026-12-22T04:05:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].manualActionState,'SEND');
shareWithSecondDevice({type:'actionState',admission:'TEST-1',state:'CLEAR',updatedAt:'2026-12-22T04:06:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].manualActionState,'CLEAR');
shareWithSecondDevice({type:'actionState',admission:'TEST-1',state:'STOP',cardStatus:'COLLECTED',updatedAt:'2026-12-22T04:07:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].cardStatus,'COLLECTED','card collection is reflected on the other client');
shareWithSecondDevice({type:'workIssued',admission:'TEST-1',workType:'PERMISSION',paymentKey:'PAY-2',issuedAt:'2026-12-22T04:08:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].permissionWorkIssuedPaymentKey,'PAY-2','issued slip leaves the pending queue on the other client');
shareWithSecondDevice({type:'workIssued',admission:'TEST-1',workType:'GIVEN_MESSAGE',paymentKey:'GIVEN|2026-12-22',issuedAt:'2026-12-22T04:09:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].permissionGivenTodayMessageKey,'GIVEN|2026-12-22','parent message sent state reaches the other client');
shareWithSecondDevice({type:'workCleared',admission:'TEST-1',workType:'GIVEN_MESSAGE',updatedAt:'2026-12-22T04:10:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].permissionGivenTodayMessageKey,'','message undo is reflected on the other client');

const hold={type:'temporaryAuthorization',admission:'TEST-1',group:'SSC 1-5',authorization:{type:'MUST_HOLD_CARD',eventKey:'HOLD-1',expiresOn:'2026-12-31',revokedAt:''}};
shareWithSecondDevice(hold);
assert.equal(deviceB.groups['SSC 1-5'][0].cardHoldAuthorization.expiresOn,'2026-12-31','a dated card hold reaches the second device');
shareWithSecondDevice({type:'temporaryAuthorizationRevoked',admission:'TEST-1',group:'SSC 1-5',authorizationType:'MUST_HOLD_CARD',eventKey:'HOLD-1',revokedAt:'2026-12-23T04:11:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].cardHoldAuthorization.revokedAt,'2026-12-23T04:11:00Z','hold revocation reaches the second device');
shareWithSecondDevice({type:'temporaryAuthorization',admission:'TEST-1',group:'SSC 1-5',authorization:{type:'ONE_DAY_PERMISSION',eventKey:'ONE-DAY-1',expiresOn:'2026-12-23',originalAction:'STOP',commitmentConfirmed:true},updatedAt:'2026-12-23T04:12:00Z'});
assert.equal(deviceB.groups['SSC 1-5'][0].messageTasks[0].messageType,'ONE_DAY_COMMITMENT','One Day Permission adds the durable message task on the second device');

// A late response from an earlier fetch generation is rejected before it can
// replace the newer roster with old balances or permission dates.
const loader = source.match(/function finishDashboardLoad\([\s\S]*?\n\}/)?.[0] || '';
assert.match(loader, /if\(generation!==dataRequestGeneration\)return;/, 'late dashboard generations are discarded before mutation');
assert.ok(loader.indexOf('if(generation!==dataRequestGeneration)return;') < loader.indexOf('data=result.data||{}'), 'a delayed old fetch cannot overwrite the newer device state');
assert.match(source, /dashboardSnapshotChanged\(version\.data\)/, 'a new payment dashboard revision is distinguished from a workflow-only update');
assert.match(source, /dashboardVersionVerificationAfterPayment=true;loadData\(\)/, 'a completed incremental payment check requests the newer dashboard state');

console.log('Deterministic cross-device workflow and stale-response acceptance checks passed.');
