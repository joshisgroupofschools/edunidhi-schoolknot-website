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

// Exercise the same predicates used by the table and the action-card share
// list against the permission dates visible in the reported screenshot.
const actualParseDate = source.match(/function parseDate\(value\)\{[^\n]+\}/)?.[0];
const actualToIsoDate = source.match(/function toIsoDate\(value\)\{[^\n]+\}/)?.[0];
const actualEffectiveDate = source.match(/function effectivePermissionDate\(student\)\{[\s\S]*?\n\}/)?.[0];
const actualMatchTodayWork = source.match(/function matchesTodayWork\(student,selected\)\{[^\n]+\}/)?.[0];
const actualWorkStudents = source.match(/function inchargeWorkStudents\(category,source=allStudents\(\)\)\{[^\n]+\}/)?.[0];
assert.ok(actualParseDate&&actualToIsoDate&&actualEffectiveDate&&actualMatchTodayWork&&actualWorkStudents, 'the displayed action-list filter functions exist');
const listContext = vm.createContext({
  safe: value => String(value ?? ''),
  indiaToday: () => new Date('2026-12-23T12:00:00+05:30'),
  automaticPermissionDueDate: () => '',
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  noPaymentSincePermission: () => true,
  studentTier: student => student.tier || 'STOP',
  isInChargeLogin: () => true,
  currentAccessGroup: () => 'CBSE 1-10',
  studentMatchesAccessGroup: () => true,
  biometricCardToIssue: () => false,
  permissionToIssueToday: () => false,
  cardToCollectBack: () => false,
  slipExpiredToCollect: () => false,
  parentMessageToday: () => false,
  permissionGivenTodayToMessage: () => false,
  specialGroupWorkCategory: () => false,
  todayWorkCategory: () => '',
});
vm.runInContext(`${actualParseDate}; ${actualToIsoDate}; ${actualEffectiveDate}; ${validPermission}; ${predicate}; ${actualMatchTodayWork}; ${actualWorkStudents}; this.needsAction=inchargeActionNeeded; this.matches=matchesTodayWork; this.workStudents=inchargeWorkStudents`, listContext);
const screenshotRows = ['2026-12-30','2026-12-28','2026-12-31','2026-12-23'].map((permissionDate,index)=>({id:`permitted-${index}`,permissionDate,due:42652,tolerance:1000,tier:'STOP'}));
const expiredRow = {id:'expired',permissionDate:'2026-12-22',due:42652,tolerance:1000,tier:'STOP'};
for(const row of screenshotRows) assert.equal(listContext.matches(row,'TODAY_ACTION_LIST'), false, `${row.permissionDate} shown as Permission Till must not enter the 23-Dec Action List`);
assert.equal(listContext.matches(expiredRow,'TODAY_ACTION_LIST'), true, 'a permission that expired before 23 Dec remains on the Action List');
assert.deepEqual(Array.from(listContext.workStudents('TODAY_ACTION_LIST',[...screenshotRows,expiredRow]), student=>student.id), ['expired'], 'the actual Action List source filter excludes every still-valid permission row');

const cbse = Array.from({length: 528}, (_, index) => ({due: index < 177 ? 0 : 2000, tolerance: 1000}));
assert.equal(cbse.filter(context.biometricCardWorkEligible).length, 177, '177 of 528 students are currently card-eligible');
assert.equal(cbse.filter(context.cardPopulation).length, 351, 'card collection population equals total strength minus currently card-eligible students');
assert.equal(cbse.filter(context.cardPopulation).length, 528 - cbse.filter(context.biometricCardWorkEligible).length, 'collection formula reconciles');

console.log('Action-list permission and payment exclusions passed.');
