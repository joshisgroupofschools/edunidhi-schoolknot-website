'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const start = source.indexOf('function cardWasPreviouslyIssued(');
const end = source.indexOf('\nfunction slipExpiredToCollectEligible(', start);
assert.ok(start >= 0 && end > start, 'card return eligibility helpers are present');
const context = vm.createContext({
  String,
  Boolean,
  pastDueTotal: student => Number(student.due || 0),
  studentToleranceFor: student => Number(student.tolerance || 0),
});
vm.runInContext(source.slice(start, end), context);
const neverIssued = {due: 1200, tolerance: 0, cardStatus: '', cardWorkIssuedPaymentKey: ''};
assert.equal(context.cardToCollectBackEligible(neverIssued), false, 'a student without an issued card is not counted as a card-return task');
assert.equal(context.cardToCollectBack(neverIssued), false, 'the UI cannot offer card collection for a card that was never issued');
const issuedAndOverdue = {due: 1200, tolerance: 0, cardStatus: 'ISSUED'};
assert.equal(context.cardToCollectBackEligible(issuedAndOverdue), true, 'an issued card becomes eligible when dues exceed tolerance');
assert.equal(context.cardToCollectBack(issuedAndOverdue), true, 'an issued card with dues remains pending until returned');
const returned = {...issuedAndOverdue, cardStatus: 'COLLECTED'};
assert.equal(context.cardToCollectBackEligible(returned), true, 'a returned card stays in the eligible denominator for completion');
assert.equal(context.cardToCollectBack(returned), false, 'a returned card is removed from the pending numerator');
const cleared = {...issuedAndOverdue, due: 0};
assert.equal(context.cardToCollectBackEligible(cleared), false, 'a payment that clears dues removes the card-return task');
const savedIssueKey = {due: 1200, tolerance: 0, cardWorkIssuedPaymentKey: 'PAYMENT-KEY'};
assert.equal(context.cardToCollectBack(savedIssueKey), true, 'a saved issue event also proves that a card was issued');
assert.match(source, /if\(cardToCollectBackEligible\(student\)\)\{collectCardTotal\+\+;if\(cardToCollectBack\(student\)\)collectCardPending\+\+;\}/, 'the visible counter uses the same eligibility and pending rules');
const listStart = source.indexOf('function inchargeWorkStudents(');
const listEnd = source.indexOf('\nfunction matchesTodayWork(', listStart);
const matchStart = listEnd + 1;
const matchEnd = source.indexOf('\nfunction noPaymentSincePermission(', matchStart);
assert.ok(listStart >= 0 && listEnd > listStart && matchEnd > matchStart, 'card issue work-list predicates are present');
const workContext = vm.createContext({
  isInChargeLogin: () => true,
  currentAccessGroup: () => 'Test Group',
  studentMatchesAccessGroup: () => true,
  biometricCardToIssue: student => !student.issued,
  permissionToIssueToday: () => false,
  inchargeActionNeeded: student => Boolean(student.action),
  cardToCollectBack: () => false,
  slipExpiredToCollect: () => false,
  permissionGivenTodayToMessage: () => false,
  specialGroupWorkCategory: () => false,
  todayWorkCategory: () => '',
});
vm.runInContext(`${source.slice(listStart, listEnd)}\n${source.slice(matchStart, matchEnd)}`, workContext);
const unissued = {id: 'not-issued', issued: false};
const alreadyIssued = {id: 'issued', issued: true};
const issueQueue = workContext.inchargeWorkStudents('BIOMETRIC_TO_ISSUE', [unissued, alreadyIssued]);
assert.deepEqual(Array.from(issueQueue, student => student.id), ['not-issued'], 'opening Cards to Issue lists only students whose card remains pending');
assert.equal(workContext.matchesTodayWork(alreadyIssued, 'BIOMETRIC_TO_ISSUE'), false, 'an already-issued card cannot remain in the issue queue');
assert.equal(workContext.matchesTodayWork(unissued, 'BIOMETRIC_TO_ISSUE'), true, 'a card awaiting issue remains in the issue queue');
const actionStudents = [{id: 'send', action: 'SEND'}, {id: 'stop', action: 'STOP'}, {id: 'clear', action: ''}];
assert.deepEqual(Array.from(workContext.inchargeWorkStudents('TODAY_ACTION_LIST', actionStudents), student => student.id), ['send', 'stop'], 'View Action List contains only students marked SEND or STOP');
for (const cardType of ['BIOMETRIC_TO_ISSUE', 'PERMISSION_TO_ISSUE_PAID', 'COLLECT_BACK_CARD', 'TODAY_ACTION_LIST']) {
  assert.match(html, new RegExp(`data-work-card="${cardType}"`), `${cardType} has a visible work card`);
}
assert.match(html, /data-work-card="TODAY_ACTION_LIST" onclick="selectTodayWork\('TODAY_ACTION_LIST'\)"[^>]*><strong>VIEW ACTION LIST<\/strong>/, 'the View Action List card opens the STOP/SEND work queue');
assert.doesNotMatch(html, /data-work-card="COLLECT_BACK_SLIP"/, 'expired slips to collect are a table filter, not mislabeled as View Action List');
const targetStart = source.indexOf('function todayMessageTarget(');
const targetEnd = source.indexOf('\nfunction renderPermissionActions(', targetStart);
assert.ok(targetStart >= 0 && targetEnd > targetStart, 'today message target calculation is present');
vm.runInContext(source.slice(targetStart, targetEnd), workContext);
assert.deepEqual(JSON.parse(JSON.stringify(workContext.todayMessageTarget(18, 7))), {target: 18, completed: 11, pending: 7}, 'today target is only parents given permission today; completed and remaining reconcile exactly');
assert.deepEqual(JSON.parse(JSON.stringify(workContext.todayMessageTarget(0, 0))), {target: 0, completed: 0, pending: 0}, 'zero means there are no permission follow-up messages due today');
console.log('Card-return counter eligibility and completion checks passed.');
