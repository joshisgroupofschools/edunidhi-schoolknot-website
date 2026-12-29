'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const start = source.indexOf('function cardWasPreviouslyIssued(');
const end = source.indexOf('\nfunction slipExpiredToCollectEligible(', start);
assert.ok(start >= 0 && end > start, 'card return eligibility helpers are present');
const context = vm.createContext({smallDue:()=>false,
  String,
  Boolean,
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  biometricCardWorkEligible: student => Number(student.due || 0) <= Number(student.tolerance || 0),
});
vm.runInContext(source.slice(start, end), context);
const neverIssued = {due: 1200, tolerance: 0, cardStatus: '', cardWorkIssuedPaymentKey: ''};
assert.equal(context.cardToCollectBackEligible(neverIssued), true, 'students above tolerance belong to the collection denominator');
assert.equal(context.cardToCollectBack(neverIssued), true, 'everyone who owes fees stays to collect until staff mark the card collected');
const issuedAndOverdue = {due: 1200, tolerance: 0, cardStatus: 'ISSUED'};
assert.equal(context.cardToCollectBackEligible(issuedAndOverdue), true, 'an issued card becomes eligible when dues exceed tolerance');
assert.equal(context.cardToCollectBack(issuedAndOverdue), true, 'an issued card with dues remains pending until returned');
const returned = {...issuedAndOverdue, cardStatus: 'COLLECTED'};
assert.equal(context.cardToCollectBackEligible(returned), true, 'a returned card remains in the full non-eligible denominator');
assert.equal(context.cardToCollectBack(returned), false, 'a card already collected cannot remain pending');
const cleared = {...issuedAndOverdue, due: 0};
assert.equal(context.cardToCollectBackEligible(cleared), false, 'a payment that clears dues removes the card-return task');
const savedIssueKey = {due: 1200, tolerance: 0, cardWorkIssuedPaymentKey: 'PAYMENT-KEY'};
assert.equal(context.cardToCollectBack(savedIssueKey), true, 'a saved issue event also proves that a card was issued');
const cbseCohort = Array.from({length: 528}, (_, index) => ({due: index < 177 ? 0 : 1000, tolerance: 0, cardStatus: ''}));
assert.equal(cbseCohort.filter(context.biometricCardWorkEligible).length, 177, 'synthetic CBSE example has 177 card-eligible students');
assert.equal(cbseCohort.filter(context.cardToCollectBackEligible).length, 351, '351 students are above tolerance and form the full collect-back population');
assert.equal(cbseCohort.filter(context.cardToCollectBack).length, 351, 'every overdue student is left to collect until marked');
const actionPredicateSource = source.match(/function inchargeActionNeeded\(student\)\{[^\n]+\}/)?.[0];
assert.ok(actionPredicateSource, 'the action-list eligibility predicate exists');
const latestPermissionSource = source.match(/function latestRecordedPermissionDate\(student\)\{[^\n]+\}/)?.[0];
const validPermissionSource = source.match(/function hasValidCurrentPermission\(student\)\{[^\n]+\}/)?.[0];
const activePermissionSource = source.match(/function permissionIsActive\(student\)\{[^\n]+\}/)?.[0];
const effectivePermissionStart = source.indexOf('function effectivePermissionDate(student){');
const effectivePermissionEnd = source.indexOf('\nfunction permissionIsActive(', effectivePermissionStart);
const effectivePermissionSource = effectivePermissionStart >= 0 && effectivePermissionEnd > effectivePermissionStart ? source.slice(effectivePermissionStart, effectivePermissionEnd) : '';
assert.ok(latestPermissionSource&&validPermissionSource&&activePermissionSource&&effectivePermissionSource, 'current permission helpers exist');
const cardPopulationSource = source.match(/function cardToCollectBackEligible\(student\)\{[^\n]+\}/)?.[0];
const slipPopulationSource = source.match(/function permissionSlipPopulationEligible\(student\)\{[^\n]+\}/)?.[0];
assert.ok(cardPopulationSource&&slipPopulationSource, 'the card return and complementary slip population predicates exist');
const actionPredicateContext = vm.createContext({smallDue:()=>false,
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
  automaticPermissionDueDate: () => '',
  toIsoDate: value => value instanceof Date ? '2026-12-22' : String(value||''),
  indiaToday: () => new Date('2026-12-22T12:00:00+05:30'),
  noPaymentSincePermission: student => student.noPaymentSincePermission !== false,
  studentTier: student => student.paidSlip ? 'PERMISSION_SLIP' : student.tier || 'STOP',
  effectivePermissionDate: student => student.permissionDate || student.expiry || '',
  bulkPermissionSlipKey: student => student.bulkKey || '',
  paidPermissionWorkEligible: student => Boolean(student.paidSlip),
  permissionNoPaymentWorkKey: student => student.noPaymentSlipKey || '',
});
const slipEligibilitySource = source.match(/function permissionSlipEligible\(student\)\{[^\n]+\}/)?.[0];
assert.ok(slipEligibilitySource, 'physical slip eligibility predicate exists');
vm.runInContext(`${latestPermissionSource}; ${effectivePermissionSource}; ${validPermissionSource}; ${activePermissionSource}; ${slipEligibilitySource}; ${actionPredicateSource}; ${cardPopulationSource}; ${slipPopulationSource}; this.latestRecordedPermissionDate=latestRecordedPermissionDate; this.actionNeeded=inchargeActionNeeded; this.slipPopulation=permissionSlipPopulationEligible`, actionPredicateContext);
assert.equal(actionPredicateContext.latestRecordedPermissionDate({permissionDate:'2026-12-20',permissionDateUpdatedAt:'2026-12-20T10:00:00Z',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-21T10:00:00Z'}]}),'2026-12-30','latest permission helper chooses the newest timestamped history event');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-21',tier:'STOP'}), true, 'expired permission with dues and STOP remains in the action list');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-30',tier:'STOP'}), false, 'a student permitted through 30 Dec is excluded from the action list on 22 Dec');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-28',tier:'SEND'}), false, 'a student permitted through 28 Dec is excluded from the action list on 22 Dec');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-20',permissionDateUpdatedAt:'2026-12-20T10:00:00Z',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-21T10:00:00Z'}],tier:'STOP'}), false, 'a later valid permission history event overrides an old dashboard field');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-20',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-21T10:00:00Z'}],tier:'STOP'}), false, 'a timestamped newer permission event wins even when the saved dashboard date has no timestamp');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-21',tier:'STOP',paidSlip:true}), false, 'a student with a paid slip workflow is excluded from the action list');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-22',tier:'SEND'}), false, 'permission expiring today is not treated as expired');
assert.equal(actionPredicateContext.actionNeeded({due:0,permissionDate:'2026-12-21',tier:'STOP'}), false, 'a payment that clears dues removes the action');
assert.equal(actionPredicateContext.actionNeeded({due:1000,permissionDate:'2026-12-21',tier:'PERMISSION_SLIP',paidSlip:true}), false, 'a student in the slip workflow is not duplicated in the action list');
const splitCohort = Array.from({length:398}, (_, index) => ({due:index<99?0:1000,tolerance:0,permissionDate:index>=99&&index<170?'2026-12-21':index>=170?'2026-12-30':'',tier:index>=99&&index<170?'STOP':''}));
assert.equal(splitCohort.filter(student=>student.due<=student.tolerance).length,99,'card-issue population is 99 in the screenshot-sized example');
assert.equal(splitCohort.filter(actionPredicateContext.actionNeeded).length,71,'action-list population is 71 in the screenshot-sized example');
assert.equal(splitCohort.filter(actionPredicateContext.slipPopulation).length,228,'the slip population is every above-tolerance student outside the action list');
assert.equal(splitCohort.filter(actionPredicateContext.slipPopulation).length+splitCohort.filter(actionPredicateContext.actionNeeded).length,splitCohort.filter(context.cardToCollectBackEligible).length,'action list and slip populations exactly partition the card-return population');
assert.match(source, /if\(biometricCardWorkEligible\(student\)\)cardTotal\+\+;if\(noSlips\?permissionSlipPopulationEligible\(student\):slipWorkEligible\(student\)\)slipTotal\+\+;if\(cardToCollectBackEligible\(student\)\)collectCardTotal\+\+/, 'slip and action denominators partition the card-return population');
assert.match(source, /if\(cardToCollectBack\(student\)\)collectCardPending\+\+/, 'card collection numerator uses the exact clickable pending-card predicate');
assert.match(source, /inchargeCardsCount:count\(cardTotal\)/, 'the card shows one number: everyone in the list');
assert.match(source, /inchargeSlipsCount:count\(slipTotal\)/, 'the slip card shows one number');
assert.match(source, /inchargeCollectCardsCount:count\(collectCardTotal\)/, 'the collect card shows one number');
assert.match(source, /inchargeActionCount:count\(actionCount\)/, 'the action card shows one number');
assert.doesNotMatch(source, /require action`/, 'the confusing fraction is gone');
assert.match(source, /function selectTodayWork\(category\)\{[\s\S]*?filteredStudents=inchargeWorkStudents\(next\);renderRows\(\{refreshCounts:false,reuseFiltered:true,sortFiltered:true\}\)/, 'clicking a work card renders the exact queue used to calculate its count');
const listStart = source.indexOf('function workQueueEligible(');
const listEnd = source.indexOf('\nfunction matchesTodayWork(', listStart);
const matchStart = listEnd + 1;
const matchEnd = source.indexOf('\nfunction noPaymentSincePermission(', matchStart);
assert.ok(listStart >= 0 && listEnd > listStart && matchEnd > matchStart, 'card issue work-list predicates are present');
const workContext = vm.createContext({smallDue:()=>false,
  isInChargeLogin: () => true,
  currentAccessGroup: () => 'Test Group',
  studentMatchesAccessGroup: () => true,
  biometricCardWorkEligible: student => Number(student.due || 0) <= Number(student.tolerance || 0),
  permissionSlipPopulationEligible: () => false, slipWorkEligible: () => false, noSlipGroup: () => false,
  inchargeActionNeeded: student => Boolean(student.action),
  cardToCollectBackEligible: student => Number(student.due || 0) > Number(student.tolerance || 0),
  slipExpiredToCollect: () => false,
  permissionGivenTodayToMessage: () => false,
  specialGroupWorkCategory: () => false,
  todayWorkCategory: () => '',
});
vm.runInContext(`${source.slice(listStart, listEnd)}\n${source.slice(matchStart, matchEnd)}`, workContext);
const unissued = {id: 'not-issued', issued: false};
const alreadyIssued = {id: 'issued', issued: true};
const issueQueue = workContext.inchargeWorkStudents('BIOMETRIC_TO_ISSUE', [unissued, alreadyIssued]);
assert.deepEqual(Array.from(issueQueue, student => student.id), ['not-issued', 'issued'], 'Cards to Issue lists everyone it counts; issued cards are shown as done');
assert.equal(workContext.matchesTodayWork(unissued, 'BIOMETRIC_TO_ISSUE'), true, 'a card awaiting issue remains in the issue queue');
const collectPopulation = [
  {id:'outside-no-history', due:5000, tolerance:1000, cardStatus:''},
  {id:'outside-marked-collected', due:5000, tolerance:1000, cardStatus:'COLLECTED'},
  {id:'outside-issued', due:5000, tolerance:1000, cardStatus:'ISSUED'},
  {id:'eligible', due:0, tolerance:1000, cardStatus:'ISSUED'},
];
assert.deepEqual(Array.from(workContext.inchargeWorkStudents('COLLECT_BACK_CARD', collectPopulation),student=>student.id),['outside-no-history','outside-marked-collected','outside-issued'],'Cards to Collect Back lists everyone who owes fees');
const actionStudents = [{id: 'send', action: 'SEND'}, {id: 'stop', action: 'STOP'}, {id: 'clear', action: ''}];
assert.deepEqual(Array.from(workContext.inchargeWorkStudents('TODAY_ACTION_LIST', actionStudents), student => student.id), ['send', 'stop'], 'View Action List contains only records returned by the expired-permission action predicate');
for (const cardType of ['BIOMETRIC_TO_ISSUE', 'PERMISSION_TO_ISSUE_PAID', 'COLLECT_BACK_CARD', 'TODAY_ACTION_LIST']) {
  assert.match(html, new RegExp(`data-work-card="${cardType}"`), `${cardType} has a visible work card`);
}
assert.match(html, /data-work-card="TODAY_ACTION_LIST" onclick="selectTodayWork\('TODAY_ACTION_LIST'\)"[^>]*><strong>ACTION LIST<\/strong>/, 'the View Action List card opens the exact action queue');
const actionsStart = source.indexOf('function buildWorkActions(');
const actionsEnd = source.indexOf('\nfunction workTaskKey(', actionsStart);
assert.ok(actionsStart >= 0 && actionsEnd > actionsStart, 'queue action renderer is present');
const actionRenderer = source.slice(actionsStart, actionsEnd);
assert.match(actionRenderer, /selected==='BIOMETRIC_TO_ISSUE'[\s\S]*?Mark card issued[\s\S]*?return wrap;/, 'Cards to Issue exposes only the internal card-issued action');
assert.match(actionRenderer, /selected==='PERMISSION_TO_ISSUE_PAID'[\s\S]*?'Mark issued'[\s\S]*?return wrap;/, 'Slips to Issue exposes only the internal slip-issued action');
assert.match(actionRenderer, /selected==='COLLECT_BACK_CARD'[\s\S]*?'Collected back'[\s\S]*?return wrap;/, 'Cards to Collect Back exposes only the internal collection action');
assert.doesNotMatch(html, /data-work-card="COLLECT_BACK_SLIP"/, 'expired slips to collect are a table filter, not mislabeled as View Action List');
const targetStart = source.indexOf('function todayMessageTarget(');
const targetEnd = source.indexOf('\nfunction renderPermissionActions(', targetStart);
assert.ok(targetStart >= 0 && targetEnd > targetStart, 'today message target calculation is present');
vm.runInContext(source.slice(targetStart, targetEnd), workContext);
assert.deepEqual(JSON.parse(JSON.stringify(workContext.todayMessageTarget(18, 7, 11))), {target: 18, completed: 11, pending: 7, sent: 11, reconciled: true}, 'today target, pending and sent counts reconcile exactly');
assert.deepEqual(JSON.parse(JSON.stringify(workContext.todayMessageTarget(0, 0, 0))), {target: 0, completed: 0, pending: 0, sent: 0, reconciled: true}, 'zero means there are no permission follow-up messages due today');
assert.deepEqual(JSON.parse(JSON.stringify(workContext.todayMessageTarget(18, 19, 0))), {target: 18, completed: -1, pending: 19, sent: 0, reconciled: false}, 'a pending count above its denominator remains visible instead of being clamped');
assert.equal(workContext.todayMessageTarget(18, 7, 12).reconciled, false, 'sent and pending partitions that exceed the due population are flagged');
assert.equal(workContext.todayMessageTarget(-1, 0, 0).reconciled, false, 'negative queue populations are flagged instead of hidden');
assert.deepEqual(JSON.parse(JSON.stringify(workContext.reconcileSlipQueueCounts(276, 276))), {pending:276,total:276,reconciled:true}, 'slip queue counts reconcile for the same eligible population');
assert.deepEqual(JSON.parse(JSON.stringify(workContext.reconcileSlipQueueCounts(280, 276))), {pending:280,total:276,reconciled:false}, 'a 280/276 slip mismatch preserves both raw counts for staff visibility');
assert.equal(workContext.reconcileSlipQueueCounts(-1, 276).reconciled, false, 'invalid slip counts are not normalized into a false success');
assert.match(source, /!slipCountsReconciled\|\|!messageTarget\.reconciled[\s\S]*?setInchargeFreshnessNotice\(`The \$\{issue\} need a refresh/,'staff are told to refresh when either queue count disagrees');
assert.match(source, /function workQueueReconciliationIssue\(category,counts=currentWorkCounts\)[\s\S]*?slipCountsReconciled===false[\s\S]*?messageCountsReconciled===false/, 'slip and parent-message queue mismatches have a shared guard');
assert.match(source, /function selectTodayWork\(category\)\{[\s\S]*?issue=workQueueReconciliationIssue\(next\);if\(issue\)/, 'staff cannot enter an operational queue while its population counts disagree');
assert.match(source, /function shareTodayWork\(category\)\{[\s\S]*?workQueueReconciliationIssue\(category\)/, 'staff cannot share an unverified operational queue');
assert.match(source, /messageCountsReconciled:messageTarget\.reconciled/, 'parent-message partition validity is available to the queue click guard');
console.log('Card-return counter eligibility and completion checks passed.');
