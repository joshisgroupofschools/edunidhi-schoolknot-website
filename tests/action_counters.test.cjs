'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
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
console.log('Card-return counter eligibility and completion checks passed.');
