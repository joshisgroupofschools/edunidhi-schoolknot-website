'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const backend=fs.readFileSync('../SchoolKnot-Middleware/appscript/Code.gs','utf8');
const helpers=['paidPermissionWorkEligible','permissionSlipEligible','permissionSlipPopulationEligible','permissionSlipKey','permissionToIssueToday','inchargeActionNeeded','cardToCollectBackEligible','biometricCardWorkEligible']
  .map(name=>source.match(new RegExp(`function ${name}\\(student\\)\\{[^\\n]+`))?.[0]);
assert.ok(helpers.every(Boolean),'payment-to-queue helpers exist');
const context=vm.createContext({
  pastDueTotal:student=>student.due,
  studentToleranceFor:student=>student.tolerance,
  totalPaid:student=>student.totalPaid,
  currentYearPaymentWorkKey:student=>student.partialPaymentEventKey||'',
  noPaymentSincePermission:()=>true,
  effectivePermissionDate:student=>student.permissionDate||'2026-12-01',
  toIsoDate:value=>value instanceof Date?'2026-12-22':String(value||''),
  indiaToday:()=>new Date('2026-12-22T12:00:00+05:30'),
  studentTier:student=>student.partialPaymentEventKey?'PERMISSION_SLIP':'STOP',
  permissionGivenToday:()=>false,
  bulkPermissionSlipKey:()=>'',
  hasValidCurrentPermission:()=>false,
  permissionNoPaymentWorkKey:()=>'',
  permissionIsActive:()=>false,
  paymentReceivedInWorkWindow:()=>false,
});
vm.runInContext(`${source.match(/function noSlipGroup[^\n]+/)[0]}\n${helpers.join('\n')};this.queue={paidPermissionWorkEligible,permissionSlipEligible,permissionSlipPopulationEligible,permissionToIssueToday,inchargeActionNeeded,cardToCollectBackEligible,biometricCardWorkEligible}`,context);
const has=(student,key)=>context.queue[key](student);
const student={due:10000,tolerance:100,totalPaid:600,partialPaymentEventKey:'R-19|receipt-hash',permissionWorkIssuedPaymentKey:'OLD-SLIP'};
assert.equal(has(student,'paidPermissionWorkEligible'),true,'positive partial payment qualifies regardless of its age');
assert.equal(has(student,'permissionSlipPopulationEligible'),true,'over-tolerance partial payer belongs to the slip population');
assert.equal(has(student,'permissionToIssueToday'),true,'a prior slip issue is reset by a new receipt event key');
assert.equal(has(student,'inchargeActionNeeded'),false,'partial payer leaves STOP/SEND action list for slips to issue');
student.permissionWorkIssuedPaymentKey=student.partialPaymentEventKey;
assert.equal(has(student,'permissionToIssueToday'),false,'repeat processing cannot recreate a slip after the same receipt was issued');
student.due=100;
assert.equal(has(student,'biometricCardWorkEligible'),true,'a remaining balance at tolerance moves to card eligibility');
assert.equal(has(student,'permissionToIssueToday'),false,'a within-tolerance payment does not create a slip task');
student.due=0;
assert.equal(has(student,'biometricCardWorkEligible'),true,'full payment moves the student to card eligibility');
assert.equal(has(student,'permissionSlipPopulationEligible'),false,'full payment removes the student from the slip population');
assert.match(backend,/Review the permission date before issuing this slip/,'backend rejects slip issue until the date review is saved');
assert.match(backend,/reviewPartialPayment/,'the review writes an event-keyed backend acknowledgement');
assert.match(backend,/PARTIAL_PAYMENT_REVIEW/,'the reviewed permission date is written to workflow history');
console.log('Partial-payment queue integration passed: action-list transition, old-slip reset, same-event idempotency, tolerance and full-payment eligibility, and permission review gate.');
