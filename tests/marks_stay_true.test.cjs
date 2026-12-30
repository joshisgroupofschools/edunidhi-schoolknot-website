'use strict';
// Saved marks keep their meaning after undo, list updates and new payments.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const box=vm.createContext({});vm.runInContext(source.match(/^function paymentWorkKey\(.*$/m)[0],box);
assert.equal(box.paymentWorkKey('R1|1798093680000|1798093680000|150000'),'R1|1798093680000|150000','the old form names the same payment');
assert.equal(box.paymentWorkKey('R1|1798093680000|150000'),'R1|1798093680000|150000');
assert.equal(box.paymentWorkKey('SLIP|2026-12-29|1234567|abc'),'SLIP|2026-12-29|1234567|abc');
// An undone message has no key; its time is not a sent time.
assert.match(source,/lastSent=Math\.max\(0,[^;]*student\[`\$\{field\}Key`\]&&Date\.parse\(student\[`\$\{field\}SentAt`\]/);
// A date given for an earlier payment does not answer a newer one.
const line=source.slice(source.indexOf("if(change?.type==='partialPaymentReviewed')"));const body=line.slice(0,line.indexOf('return;}')+8);
const apply=vm.runInNewContext(`(function(student,change,invalidateStudentMetrics){${body}})`);
const change={type:'partialPaymentReviewed',paymentKey:'A',permissionDate:'2027-01-08',updatedAt:'2026-12-30T05:00:00Z'};
const newer={partialPaymentEventKey:'B',partialPaymentReviewDate:'',partialPaymentReviewPending:true};apply(newer,change,()=>{});
assert.equal(newer.partialPaymentReviewPending,true);assert.equal(newer.partialPaymentReviewDate,'');assert.equal(newer.permissionDate,'2027-01-08');
const same={partialPaymentEventKey:'A',partialPaymentReviewPending:true};apply(same,change,()=>{});assert.equal(same.partialPaymentReviewPending,false);assert.equal(same.partialPaymentReviewDate,'2027-01-08');
console.log('Saved mark checks passed.');
