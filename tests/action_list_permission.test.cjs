'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const savePermission = source.match(/function savePermissionDate\(student,input\)\{[\s\S]*?\n\}/)?.[0];
assert.ok(savePermission, 'permission save handler exists');
assert.match(savePermission, /student\.permissionDate=date[\s\S]*?invalidateStudentMetrics\(student\);closePermissionActions\(\);renderRows\(\{refreshCounts:true\}\)/, 'changing a permission immediately recalculates the visible work-list filter');
assert.match(savePermission, /student\.permissionDate=previousDate[\s\S]*?invalidateStudentMetrics\(student\);renderRows\(\{refreshCounts:true\}\)/, 'a failed permission save restores the filtered list');
const predicate = source.match(/function inchargeActionNeeded\(student\)\{[^\n]+\}/)?.[0];
assert.ok(predicate, 'action-list predicate exists');
const latestPermission = source.match(/function latestRecordedPermissionDate\(student\)\{[^\n]+\}/)?.[0];
const validPermission = source.match(/function hasValidCurrentPermission\(student\)\{[^\n]+\}/)?.[0];
assert.ok(latestPermission&&validPermission, 'latest current permission helpers exist');
const cardPredicate = source.match(/function cardToCollectBackEligible\(student\)\{[^\n]+\}/)?.[0];
assert.ok(cardPredicate, 'card collection predicate exists');

const context = vm.createContext({
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  effectivePermissionDate: student => student.expiry || '',
  toIsoDate: value => value instanceof Date ? '2026-12-22' : value,
  indiaToday: () => new Date('2026-12-22T12:00:00+05:30'),
  latestRecordedPermissionDate: student => student.expiry || '',
  hasValidCurrentPermission: student => Boolean(student.expiry&&student.expiry>='2026-12-22'),
  noPaymentSincePermission: student => student.noPaymentSincePermission !== false,
  biometricCardWorkEligible: student => Number(student.due || 0) <= Number(student.tolerance || 0),
  studentTier: student => student.tier || '',
});
vm.runInContext(`${latestPermission}; ${validPermission}; ${predicate}; ${cardPredicate}; this.needsAction=inchargeActionNeeded; this.cardPopulation=cardToCollectBackEligible`, context);

const overdue = {due: 1000, tolerance: 0, expiry: '2026-12-21', tier: 'STOP'};
assert.equal(context.needsAction(overdue), true, 'expired permission, unpaid dues and STOP still require follow-up');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-30'}), false, 'active permission always excludes a student from the action list');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-23'}), false, 'future permission excludes a student from the action list');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-30'}), false, 'permission through 30 Dec excludes a student from the action list');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-28'}), false, 'permission through 28 Dec excludes a student from the action list');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-20', permissionDate: '2026-12-30'}), false, 'the saved permission date shown in the table takes priority over a stale derived deadline');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-30', permissionDate: '2026-12-30', permissionHistory: [{permissionDate:'2026-12-20',changedAt:'2026-12-22T11:00:00Z'}]}), false, 'a stale earlier history entry cannot override the current permission date shown to staff');
assert.equal(context.needsAction({...overdue, noPaymentSincePermission: false}), false, 'payment after permission excludes a resolved follow-up');
assert.equal(context.needsAction({...overdue, due: 0}), false, 'cleared dues exclude a student from the action list');
assert.equal(context.needsAction({...overdue, tier: 'PERMISSION_SLIP'}), false, 'non SEND/STOP workflow states are excluded');

const cbse = Array.from({length: 528}, (_, index) => ({due: index < 177 ? 0 : 2000, tolerance: 1000}));
assert.equal(cbse.filter(context.biometricCardWorkEligible).length, 177, '177 of 528 students are currently card-eligible');
assert.equal(cbse.filter(context.cardPopulation).length, 351, 'card collection population equals total strength minus currently card-eligible students');
assert.equal(cbse.filter(context.cardPopulation).length, 528 - cbse.filter(context.biometricCardWorkEligible).length, 'collection formula reconciles');

console.log('Action-list permission and payment exclusions passed.');
