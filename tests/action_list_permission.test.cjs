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
const activePermission = source.match(/function permissionIsActive\(student\)\{[^\n]+\}/)?.[0];
assert.ok(latestPermission&&validPermission&&activePermission, 'current permission helpers exist');
const cardPredicate = source.match(/function cardToCollectBackEligible\(student\)\{[^\n]+\}/)?.[0];
assert.ok(cardPredicate, 'card collection predicate exists');
const slipEligible = source.match(/function permissionSlipEligible\(student\)\{[^\n]+\}/)?.[0];
const slipPopulation = source.match(/function permissionSlipPopulationEligible\(student\)\{[^\n]+\}/)?.[0];
const slipPending = source.match(/function permissionToIssueToday\(student\)\{[^\n]+\}/)?.[0];
const slipKey = source.match(/function permissionSlipKey\(student\)\{[^\n]+\}/)?.[0];
assert.ok(slipKey&&slipEligible&&slipPopulation&&slipPending, 'slip work and population predicates exist independently of Action List');

const context = vm.createContext({smallDue:()=>false,
  safe: value => String(value ?? ''),
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  effectivePermissionDate: student => context.latestRecordedPermissionDate(student) || student.expiry || '',
  toIsoDate: value => value instanceof Date ? '2026-12-22' : value,
  indiaToday: () => new Date('2026-12-22T12:00:00+05:30'),
  bulkPermissionSlipKey: student => student.bulkKey || '',
  paidPermissionWorkEligible: student => Boolean(student.paidSlip),
  permissionNoPaymentWorkKey: student => student.noPaymentSlipKey || '',
  noPaymentSincePermission: student => student.noPaymentSincePermission !== false,
  studentTier: student => student.paidSlip ? 'PERMISSION_SLIP' : student.tier || 'STOP',
  currentYearPaymentWorkKey: student => student.paymentWorkKey || '',
  biometricCardWorkEligible: student => Number(student.due || 0) <= Number(student.tolerance || 0),
  parseDate: value => value ? new Date(value) : null, indiaDateKey: value => String(value || '').slice(0, 10),
});
vm.runInContext(`${source.match(/function noSlipGroup\([^\n]+/)[0]}; function noSlipView(){return false;}; ${source.match(/function slipWorkEligible\([^\n]+/)[0]}; ${latestPermission}; ${validPermission}; ${activePermission}; ${predicate}; ${cardPredicate}; ${slipEligible}; ${slipPopulation}; ${slipKey}; ${slipPending}; this.latestRecordedPermissionDate=latestRecordedPermissionDate; this.needsAction=inchargeActionNeeded; this.cardPopulation=cardToCollectBackEligible; this.slipPopulation=permissionSlipPopulationEligible; this.slipPending=permissionToIssueToday`, context);

const overdue = {due: 1000, tolerance: 0, permissionDate: '2026-12-21', tier: 'STOP'};
assert.equal(context.needsAction(overdue), true, 'expired permission with no slip workflow belongs to Action List');
for(const date of ['2026-12-23','2026-12-28','2026-12-30','2026-12-31']){
  const permitted={...overdue,permissionDate:date};
  assert.equal(context.slipPopulation(permitted),true,`valid permission through ${date} is in the slip/permission population`);
  assert.equal(context.needsAction(permitted),false,`valid permission through ${date} excludes the student from Action List`);
}
assert.equal(context.slipPopulation({...overdue,permissionDate:'2026-12-20',permissionDateUpdatedAt:'2026-12-20T10:00:00Z',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-22T11:00:00Z'}]}),true,'a newer saved permission-history event wins over an older dashboard permission date');
assert.equal(context.needsAction({...overdue,permissionDate:'2026-12-20',permissionDateUpdatedAt:'2026-12-20T10:00:00Z',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-22T11:00:00Z'}]}),false,'a newer valid permission history event always removes the student from Action List');
assert.equal(context.slipPopulation({...overdue,paidSlip:true}),true,'a paid slip workflow belongs to the slip population');
assert.equal(context.needsAction({...overdue,paidSlip:true}),false,'a paid slip workflow is excluded from Action List');
assert.equal(context.needsAction({...overdue,due:0}),false,'students inside card eligibility are outside both follow-up populations');

// Exercise the same predicates used by the table and the action-card share
// list against the permission dates visible in the reported screenshot.
const actualParseDate = source.match(/function parseDate\(value\)\{[^\n]+\}/)?.[0];
const actualToIsoDate = source.match(/function toIsoDate\(value\)\{[^\n]+\}/)?.[0];
const actualLatestPermission = source.match(/function latestRecordedPermissionDate\(student\)\{[^\n]+\}/)?.[0];
const actualEffectiveDate = source.match(/function effectivePermissionDate\(student\)\{[\s\S]*?\n\}/)?.[0];
const actualWorkQueueEligible = source.match(/function workQueueEligible\(student,category\)\{[^\n]+\}/)?.[0];
const actualMatchTodayWork = source.match(/function matchesTodayWork\(student,selected\)\{[^\n]+\}/)?.[0];
const actualWorkStudents = source.match(/function inchargeWorkStudents\(category,source=allStudents\(\)\)\{[^\n]+\}/)?.[0];
assert.ok(actualParseDate&&actualToIsoDate&&actualLatestPermission&&actualEffectiveDate&&actualWorkQueueEligible&&actualMatchTodayWork&&actualWorkStudents, 'the displayed action-list filter functions exist');
const listContext = vm.createContext({smallDue:()=>false,
  safe: value => String(value ?? ''),
  indiaToday: () => new Date('2026-12-23T12:00:00+05:30'),
  automaticPermissionDueDate: () => '',
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  noPaymentSincePermission: () => true,
  studentTier: student => student.paidSlip ? 'PERMISSION_SLIP' : student.tier || 'STOP',
  isInChargeLogin: () => true,
  currentAccessGroup: () => 'CBSE 1-10',
  studentMatchesAccessGroup: () => true,
  bulkPermissionSlipKey: student => student.bulkKey || '',
  paidPermissionWorkEligible: student => Boolean(student.paidSlip),
  permissionNoPaymentWorkKey: student => student.noPaymentSlipKey || '',
  currentYearPaymentWorkKey: student => student.paymentWorkKey || '',
  indiaDateKey: value => String(value || '').slice(0, 10),
  biometricCardWorkEligible: student => Number(student.due || 0) <= Number(student.tolerance || 0),
  biometricCardToIssue: student => Number(student.due || 0) <= Number(student.tolerance || 0) && !student.issued,
  permissionToIssueToday: student => {
    const key = student.bulkKey || student.paymentWorkKey || '';
    return Boolean((student.bulkKey && listContext?.validPermission?.(student)) || student.paidSlip) && Boolean(key) && student.issuedSlipKey !== key;
  },
  cardToCollectBack: student => Number(student.due || 0) > Number(student.tolerance || 0) && student.cardStatus === 'ISSUED',
  slipExpiredToCollect: () => false,
  parentMessageToday: () => false,
  permissionGivenTodayToMessage: () => false,
  specialGroupWorkCategory: () => false,
  todayWorkCategory: () => '',
});
vm.runInContext(`${source.match(/function noSlipGroup\([^\n]+/)[0]}; function noSlipView(){return false;}; ${source.match(/function slipWorkEligible\([^\n]+/)[0]}; ${actualParseDate}; ${actualToIsoDate}; ${actualLatestPermission}; ${actualEffectiveDate}; ${validPermission}; ${activePermission}; ${predicate}; ${cardPredicate}; ${slipEligible}; ${slipPopulation}; ${slipKey}; ${slipPending}; ${actualWorkQueueEligible}; ${actualMatchTodayWork}; ${actualWorkStudents}; this.validPermission=hasValidCurrentPermission; this.permissionActive=permissionIsActive; this.needsAction=inchargeActionNeeded; this.matches=matchesTodayWork; this.workStudents=inchargeWorkStudents; this.cardPopulation=cardToCollectBackEligible; this.slipPopulation=permissionSlipPopulationEligible`, listContext);
const screenshotRows = ['2026-12-30','2026-12-28','2026-12-31','2026-12-23'].map((permissionDate,index)=>({id:`permitted-${index}`,permissionDate,due:42652,tolerance:1000,tier:'STOP'}));
const expiredRow = {id:'expired',permissionDate:'2026-12-22',due:42652,tolerance:1000,tier:'STOP'};
for(const row of screenshotRows){
  assert.equal(listContext.matches(row,'TODAY_ACTION_LIST'), false, `${row.permissionDate} shown as Permission Till must not enter the 23-Dec Action List`);
  assert.equal(listContext.matches(row,'PERMISSION_TO_ISSUE_PAID'), true, 'everyone with a running permission date is in Slips to Issue');
}
for(const permissionDate of ['30 Dec 2026','28 Dec 2026','31 Dec 2026','2026-12-30']){
  const visiblePermissionRow={id:`visible-${permissionDate}`,permissionDate,due:42652,tolerance:1000,tier:'STOP'};
  assert.equal(listContext.permissionActive(visiblePermissionRow),true,`${permissionDate} is recognised as active when shown in the Permission Till column`);
  assert.equal(listContext.matches(visiblePermissionRow,'TODAY_ACTION_LIST'),false,`${permissionDate} is excluded from the actual Action List table filter`);
}
assert.equal(listContext.matches(expiredRow,'TODAY_ACTION_LIST'), true, 'a permission that expired before 23 Dec remains on the Action List');
assert.deepEqual(Array.from(listContext.workStudents('TODAY_ACTION_LIST',[...screenshotRows,expiredRow]), student=>student.id), ['expired'], 'the actual Action List source filter excludes every still-valid permission row');
const staleAndNewerPermission={id:'newer-history-wins',due:42652,tolerance:1000,permissionDate:'2026-12-20',permissionDateUpdatedAt:'2026-12-20T10:00:00Z',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-22T11:00:00Z'}],tier:'STOP'};
assert.equal(listContext.permissionActive(staleAndNewerPermission),true,'a newer permission history record is the effective current permission');
assert.equal(listContext.matches(staleAndNewerPermission,'TODAY_ACTION_LIST'),false,'the newer valid permission wins over stale row state in the actual click filter');
const slipKeyRow={id:'slip-key',permissionDate:'2026-12-30',due:42652,tolerance:1000,permissionDateSource:'BULK',permissionDateUpdatedAt:'2026-12-23T10:00:00Z',bulkKey:'BULK_PERMISSION|2026-12-30|2026-12-23T10:00:00Z'};
const slipQueue=listContext.workStudents('PERMISSION_TO_ISSUE_PAID',[slipKeyRow,expiredRow]);
const actionQueue=listContext.workStudents('TODAY_ACTION_LIST',[slipKeyRow,expiredRow]);
assert.deepEqual(Array.from(slipQueue,student=>student.id),['slip-key'],'clicking Slips to Issue returns exactly its pending bulk-permission slip rows');
assert.deepEqual(Array.from(actionQueue,student=>student.id),['expired'],'clicking Action List returns exactly its complementary students');
assert.equal(slipQueue.filter(student=>actionQueue.includes(student)).length,0,'slip and Action List queues have zero overlap');
const relevant=[...screenshotRows,expiredRow,slipKeyRow],collectBack=relevant.filter(listContext.cardPopulation),slips=relevant.filter(listContext.slipPopulation),actions=relevant.filter(listContext.needsAction);
assert.equal(slips.length+actions.length,collectBack.length,'slip and Action List populations cover the full card-return group');
assert.equal(collectBack.length+relevant.filter(student=>!listContext.cardPopulation(student)).length,relevant.length,'card-eligible and card-return populations cover total strength');

const cbse = Array.from({length: 528}, (_, index) => ({due: index < 177 ? 0 : 2000, tolerance: 1000}));
assert.equal(cbse.filter(context.biometricCardWorkEligible).length, 177, '177 of 528 students are currently card-eligible');
assert.equal(cbse.filter(context.cardPopulation).length, 351, 'card collection population equals total strength minus currently card-eligible students');
assert.equal(cbse.filter(context.cardPopulation).length, 528 - cbse.filter(context.biometricCardWorkEligible).length, 'collection formula reconciles');
const fullCohort=Array.from({length:528},(_,index)=>({id:`student-${index}`,due:index<177?0:2000,tolerance:1000,permissionDate:index>=177&&index<407?'2026-12-30':index>=457?'2026-12-20':'',permissionDateSource:index>=177&&index<407?'BULK':'',permissionDateUpdatedAt:index>=177&&index<407?'2026-12-23T10:00:00Z':'',bulkKey:index>=177&&index<407?`BULK_PERMISSION|2026-12-30|${index}`:'',paidSlip:index>=407&&index<457,paymentWorkKey:index>=407&&index<457?`PAY-${index}`:'',cardStatus:index>177&&index%10===1?'ISSUED':index%5===0?'COLLECTED':''}));
const cardIssueQueue=fullCohort.filter(student=>listContext.matches(student,'BIOMETRIC_TO_ISSUE'));
const cardReturnQueue=listContext.workStudents('COLLECT_BACK_CARD',fullCohort);
const fullSlipPopulation=fullCohort.filter(listContext.slipPopulation);
const fullActionQueue=listContext.workStudents('TODAY_ACTION_LIST',fullCohort);
const fullSlipQueue=listContext.workStudents('PERMISSION_TO_ISSUE_PAID',fullCohort);
assert.equal(cardIssueQueue.length,177,'Card to Issue click result matches its synthetic count');
assert.equal(cardReturnQueue.length,351,'Cards to Collect Back click returns everyone who owes fees');
assert.equal(fullSlipPopulation.length,280,'valid permissions and paid-slip work form the 280-student protected/slip population');
assert.equal(fullActionQueue.length,71,'Action List click returns exactly the 71-student complement');
assert.equal(fullSlipQueue.length,280,'Slips to Issue click returns the 230 bulk slips plus 50 keyed payment slips');
assert.equal(fullSlipPopulation.length+fullActionQueue.length,351,'slip population plus Action List partitions all overdue students');
assert.equal(fullSlipQueue.filter(student=>fullActionQueue.includes(student)).length,0,'slip task and Action List clicks have no overlapping students');

console.log('Action-list permission and payment exclusions passed.');
