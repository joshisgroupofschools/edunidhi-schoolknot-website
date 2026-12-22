'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const predicate = source.match(/function inchargeActionNeeded\(student\)\{[^\n]+\}/)?.[0];
assert.ok(predicate, 'action-list predicate exists');

const context = vm.createContext({
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  effectivePermissionDate: student => student.expiry || '',
  toIsoDate: value => value instanceof Date ? '2026-12-22' : value,
  indiaToday: () => new Date('2026-12-22T12:00:00+05:30'),
  permissionIsActive: student => Boolean(student.activePermission),
  noPaymentSincePermission: student => student.noPaymentSincePermission !== false,
  studentTier: student => student.tier || '',
});
vm.runInContext(`${predicate}; this.needsAction=inchargeActionNeeded`, context);

const overdue = {due: 1000, tolerance: 0, expiry: '2026-12-21', tier: 'STOP'};
assert.equal(context.needsAction(overdue), true, 'expired permission, unpaid dues and STOP still require follow-up');
assert.equal(context.needsAction({...overdue, activePermission: true}), false, 'active permission always excludes a student from the action list');
assert.equal(context.needsAction({...overdue, expiry: '2026-12-23'}), false, 'future permission excludes a student from the action list');
assert.equal(context.needsAction({...overdue, noPaymentSincePermission: false}), false, 'payment after permission excludes a resolved follow-up');
assert.equal(context.needsAction({...overdue, due: 0}), false, 'cleared dues exclude a student from the action list');
assert.equal(context.needsAction({...overdue, tier: 'PERMISSION_SLIP'}), false, 'non SEND/STOP workflow states are excluded');

console.log('Action-list permission and payment exclusions passed.');
