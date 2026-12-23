'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
function block(startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `source helper exists: ${startMarker}`);
  return source.slice(start, end);
}
const groups = [
  {group:'SSC KG',students:140,current:55,due:85,percentage:39},
  {group:'SSC 1-5',students:280,current:95,due:185,percentage:34},
  {group:'SSC 6-10',students:400,current:96,due:304,percentage:24},
  {group:'EUROKIDS',students:110,current:52,due:58,percentage:47},
  {group:'CBSE 1-10',students:530,current:170,due:360,percentage:32},
  {group:'Kakatiya School',students:230,current:100,due:130,percentage:43},
  {group:'Sri Gayatri School',students:55,current:21,due:34,percentage:38},
];
const students = [
  {id:'a', dueMonth:'NOVEMBER', dueDate:'2026-10-01', latest:{date:'2026-12-21',amount:900}, components:[{dueDate:'2026-10-01',dueTillDateAmount:100}]},
  {id:'b', dueMonth:'NOVEMBER', dueDate:'2026-11-01', latest:{date:'2026-12-18',amount:500}, components:[{dueDate:'2026-11-01',dueTillDateAmount:100}]},
  {id:'c', dueMonth:'OCTOBER', dueDate:'2026-11-20', latest:{date:'2026-12-15',amount:300}, components:[{dueDate:'2026-11-20',dueTillDateAmount:100}]},
  {id:'d', dueMonth:'', dueDate:'', latest:null, components:[]},
];
const report = {
  reconciliation:{verified:true}, datedReceiptCount:100, receiptCount:120, uniqueReceiptStudents:80,
  weekdays:[{day:'Monday',receipts:40},{day:'Tuesday',receipts:20}],
  days:Array.from({length:31},(_,index)=>({day:index+1,receipts:index>=9&&index<14?8:1})),
  months:[{month:'2026-11',receipts:60},{month:'2026-12',receipts:40}],
  modes:[{mode:'Cash',receipts:70},{mode:'Online',receipts:50}],
  paymentTiming:{late:60,early:20,onTime:20,matchedAllocations:100,lateDaysTotal:900,lateDaysHistogram:{15:25,23:12}},
  paymentFrequency:{recent7Receipts:8,recent30Receipts:19},
};
const context = vm.createContext({
  MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],
  loginPaymentInsights: report,
  currentWorkCounts:{cardPending:12,collectCardPending:31,slipPending:9,actionCount:18,messagesPending:7,messagesSent:11,sendCount:5,stopCount:13},
  feeInsightGroups:()=>groups,
  allStudents:()=>students,
  isInChargeLogin:()=>false,
  currentAccessGroup:()=> 'All Groups',
  document:{getElementById:()=>({value:'All'})},
  monthLabel:value=>String(value),
  pastDueMonthAmounts:student=>student.dueMonth?{[student.dueMonth]:100}:{},
  studentComponents:student=>student.components,
  latestPayment:student=>student.latest,
  parseDate:value=>value?new Date(`${value}T12:00:00+05:30`):null,
  feeGroupPerformanceFacts:null,
  paymentInsightFacts:null,
  feeRosterFacts:null,
  feeOperationalFacts:null,
});
vm.runInContext(`${block('function feeGroupPerformanceFacts(groups){','\nfunction feeOperationalFacts(')}\n${block('function paymentInsightFacts(){','\nfunction feeGroupPerformanceFacts(')}\n${block('function feeOperationalFacts(){','\nfunction feeInsightItems(')}\n${block('function feeRosterFacts(){','\nfunction feeInsightItems(')}\n${block('function feeInsightItems(){','\nfunction renderFeeInsightPanel(')}\nthis.items=feeInsightItems()`, context);
const facts = Array.from(context.items);
assert.ok(facts.length >= 25, `combined saved group, payment, roster and work data provides at least 25 useful facts (got ${facts.length})`);
assert.equal(new Set(facts).size, facts.length, 'facts are deduplicated before rotation');
for (const phrase of ['highest share of students under the card limit','oldest month with fees due','Most payments are recorded on Monday','more than 60 days ago','Late payments were about','Cash is the most-used payment method','eligible cards are still waiting','parent messages remain','SEND and']) {
  assert.ok(facts.some(fact=>fact.includes(phrase)), `fact rotation includes the distinct idea: ${phrase}`);
}
const concepts = [
  /of 1745 students are under the card limit/i,
  /students are over the card limit/i,
  /highest share of students under the card limit/i,
  /lowest share under the card limit/i,
  /gap between the highest and lowest shares under the card limit/i,
  /is the largest group/i,
  /has the most students under the card limit/i,
  /has the most students over the card limit/i,
  /groups have a higher share under the card limit/i,
  /most payments are recorded on monday/i,
  /more payments arrive from day/i,
  /has the most recorded payments/i,
  /most-used payment method/i,
  /most common late payment/i,
  /late payments were about/i,
  /oldest month with fees due/i,
  /last 7 days/i,
  /last 30 days/i,
  /more than 60 days ago/i,
  /eligible cards are still waiting/i,
  /students are in the card follow-up list/i,
  /permission slips still need to be issued/i,
  /students need a fee follow-up today/i,
  /parent messages remain/i,
  /send and .* stop follow-ups/i,
];
assert.equal(concepts.length,25,'the fact rotation has 25 named concepts, not 25 group-name variations');
const missingConcepts = concepts.filter(pattern=>!facts.some(fact=>pattern.test(fact)));
assert.deepEqual(missingConcepts, [], 'each of the 25 distinct fact concepts is present with the synthetic verified data');
assert.ok(facts.every(fact=>fact.length<180&&!/cohort|reconciliation|snapshot|payload|revision|cache/i.test(fact)), 'facts are short and avoid backend or analyst language');
console.log(`Did You Know fact variety checks passed (${facts.length} distinct data-backed facts).`);
