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
const motivation = block('function showInchargeMotivation(){', '\nfunction updateLoginRefreshTimer(');
assert.match(motivation, /within the card limit/i, 'the tolerance-based group comparison names the card limit instead of claiming all balances are zero');
assert.doesNotMatch(motivation, /have no dues/i, 'small balances within tolerance are not described as fee-free');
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
  reconciliation:{verified:true}, datedReceiptCount:100, timingReceipts:80, receiptCount:120, uniqueReceiptStudents:80,
  weekdays:[{day:'Monday',receipts:40},{day:'Tuesday',receipts:20}],
  days:Array.from({length:31},(_,index)=>({day:index+1,receipts:index>=9&&index<14?8:1})),
  months:[{month:'2026-11',receipts:60},{month:'2026-12',receipts:40}],
  modes:[{mode:'Cash',receipts:70},{mode:'Online',receipts:50}],
  paymentTiming:{late:60,early:20,onTime:20,matchedAllocations:100,lateDaysTotal:900,lateDaysHistogram:{15:25,23:12}},
  paymentFrequency:{recent7Receipts:8,recent30Receipts:19},
};
const context = vm.createContext({
  INDIA_DATE_KEY_FORMATTER:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}),
  INDIA_PAYMENT_WEEKDAY_FORMATTER:new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long'}),
  INDIA_PAYMENT_DAY_FORMATTER:new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric'}),
  MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],
  loginPaymentInsights: report,
  currentWorkCounts:{cardPending:12,collectCardPending:31,slipPending:9,actionCount:18,messagesPending:7,messagesSent:11,sendCount:5,stopCount:13},
  feeInsightGroups:()=>groups,
  allStudents:()=>students,
  isInChargeLogin:()=>false,
  currentAccessGroup:()=> 'All Groups',
  document:{getElementById:()=>({value:'All'})},
  safe:value=>String(value??''),
  analyticsMonthName:value=>String(value),
  pastDueMonthAmounts:student=>student.dueMonth?{[student.dueMonth]:100}:{},
  studentComponents:student=>student.components,
  latestPayment:student=>student.latest,
  parseDate:value=>{if(!value)return null;const parsed=new Date(`${value}T12:00:00+05:30`);return Number.isNaN(parsed.getTime())?null:parsed;},
  feeGroupPerformanceFacts:null,
  paymentInsightFacts:null,
  feeRosterFacts:null,
  feeOperationalFacts:null,
});
vm.runInContext(`${block('function feeGroupPerformanceFacts(groups){','\nfunction feeOperationalFacts(')}\n${block('function paymentTimingCovered(','\nfunction feeGroupPerformanceFacts(')}\n${block('function feeOperationalFacts(){','\nfunction feeInsightItems(')}\n${block('function feeRosterFacts(){','\nfunction feeInsightItems(')}\n${block('function feeInsightItems(){','\nfunction renderFeeInsightPanel(')}\nthis.items=feeInsightItems()`, context);
const facts = Array.from(context.items);
assert.ok(facts.length >= 25, `combined saved group, payment, roster and work data provides at least 25 useful facts (got ${facts.length})`);
assert.equal(new Set(facts).size, facts.length, 'facts are deduplicated before rotation');
for (const phrase of ['highest share of students under the card limit','oldest month with fees due','Most payments are recorded on Monday','more than 60 days ago','Late payments were about','Cash is the most-used payment method','eligible cards are still waiting','parent messages remain','SEND and']) {
  assert.ok(facts.some(fact=>fact.includes(phrase)), `fact rotation includes the distinct idea: ${phrase}`);
}
// Manual meaning audit: 9 fee-clearance comparisons, 6 receipt-pattern facts,
// 4 oldest-due/roster facts, and 6 actionable work facts. A changed school,
// month, weekday or count does not create a new concept.
const concepts = [
  // Fee clearance and group comparison.
  /of 1745 students are under the card limit/i,
  /students are over the card limit/i,
  /highest share of students under the card limit/i,
  /lowest share under the card limit/i,
  /gap between the highest and lowest shares under the card limit/i,
  /is the largest group/i,
  /has the most students under the card limit/i,
  /has the most students over the card limit/i,
  /groups have a higher share under the card limit/i,
  // Receipt timing and payment method.
  /most payments are recorded on monday/i,
  /more payments arrive from day/i,
  /most payments this year came in/i,
  /most-used payment method/i,
  /most common late payment/i,
  /late payments were about/i,
  // Outstanding-fee age and recent roster payments.
  /oldest month with fees due/i,
  /last 7 days/i,
  /last 30 days/i,
  /more than 60 days ago/i,
  // Work staff can act on today.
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
const insightGroupsStart=source.indexOf('function feeInsightGroups(){');
const insightGroupsEnd=source.indexOf('\nfunction paymentTimingCovered(',insightGroupsStart);
const fallbackInsightContext=vm.createContext({
  data:{financialDataUnavailable:true,groups:{'SSC 1-5':[{dueTillDate:250,components:[]}] }},
  inchargeGroupProgress:[{group:'SSC 1-5',progressVersion:5,students:1754,current:584}],
  currentAccessGroups:()=>null,feeClearanceEligible:()=>false,safe:value=>String(value??''),
});
vm.runInNewContext(source.slice(insightGroupsStart,insightGroupsEnd)+'\nthis.result=feeInsightGroups()',fallbackInsightContext);
assert.equal(fallbackInsightContext.result[0].students,1,'recovery insight uses the current committed roster instead of stale cached group totals');
const motivationSource=source.match(/function inchargeMotivationFacts\(\)\{[^\n]+\}/)?.[0];
assert.ok(motivationSource,'the in-charge quick insights are available');
const motivationContext=vm.createContext({
  document:{getElementById:()=>({value:'All'})},isInChargeLogin:()=>false,allStudents:()=>[
    {months:{OCTOBER:200},clear:true,latest:{date:new Date().toISOString()},message:true},
    {months:{DECEMBER:100},clear:false,latest:null,message:false},
  ],MONTH_ORDER:['OCTOBER','NOVEMBER','DECEMBER'],
  feeClearanceEligible:student=>student.clear,pastDueMonthAmounts:student=>student.months,
  monthYear:month=>`${month} 2026`,latestPayment:student=>student.latest,
  paymentWeekFacts:()=>[],factCohort:()=>null,feeInsightGroups:()=>[],feeGroupPerformanceFacts:()=>[],classFacts:()=>[],feeRosterFacts:()=>[],parseDate:value=>value?new Date(value):null,permissionGivenTodayToMessage:student=>student.message,
});
vm.runInContext(`${motivationSource};this.read=inchargeMotivationFacts`,motivationContext);
const motivationFacts=Array.from(motivationContext.read());
assert.ok(motivationFacts.some(fact=>fact.includes('50%)')),'quick fee facts include a useful percentage');
assert.ok(motivationFacts.some(fact=>fact.includes('fees due from OCTOBER 2026')),'quick fee facts state the oldest month in simple words');
assert.ok(motivationFacts.every(fact=>!/₹|\bINR\b|total of|balance of/i.test(fact)),'quick fee facts use counts and percentages without exposing fee amounts');
const categoryPools=[
  Array.from(context.feeGroupPerformanceFacts(groups)),
  Array.from(context.paymentInsightFacts()),
  Array.from(context.feeRosterFacts()),
  Array.from(context.feeOperationalFacts()),
];
const factCategory=new Map();categoryPools.forEach((pool,index)=>pool.forEach(fact=>{if(!factCategory.has(fact))factCategory.set(fact,index);}));
const categories=facts.map(fact=>factCategory.get(fact));
assert.ok(categories.slice(0,4).every((category,index)=>category!==categories[index-1]),'the first four facts rotate across fee, payment, roster and work categories');
assert.ok(categories.slice(1).every((category,index)=>category!==categories[index]),'adjacent facts do not repeat the same semantic source category while multiple categories have facts');
assert.ok(facts.every(fact=>fact.length<180&&!/cohort|reconciliation|snapshot|payload|revision|cache/i.test(fact)), 'facts are short and avoid backend or analyst language');

assert.deepEqual(Array.from(context.feeGroupPerformanceFacts([])),[],'empty groups produce no comparison facts');
const malformedGroups=Array.from(context.feeGroupPerformanceFacts([null,{group:'Bad',students:'not a count',current:Infinity},{group:'Valid',students:2,current:Infinity,due:NaN,percentage:Infinity}]));
assert.ok(malformedGroups.length>0&&malformedGroups.every(fact=>!/NaN|Infinity|undefined/.test(fact)),'malformed group counts are clamped or omitted without invalid values');
context.loginPaymentInsights={reconciliation:{verified:true},weekdays:[null,{day:'',receipts:Infinity}],days:[null,{day:'bad',receipts:Infinity},{day:1,receipts:2}],months:[null,{month:'',receipts:5}],modes:[null,{mode:'',receipts:9},{mode:'Unknown',receipts:1}],paymentTiming:{late:Infinity,lateDaysTotal:Infinity,lateDaysHistogram:{Infinity:Infinity}}};
context.loginPaymentInsights={...report,timingReceipts:49};assert.ok(!Array.from(context.paymentInsightFacts()).some(fact=>/late/i.test(fact)),'nothing is said about late payments when under half were checked');
const malformedPaymentFacts=Array.from(context.paymentInsightFacts());
assert.ok(malformedPaymentFacts.every(fact=>!/NaN|Infinity|undefined/.test(fact)),'bad dates, methods and timing values do not leak invalid analytics text');
assert.ok(malformedPaymentFacts.every(fact=>!/^Unknown is the most-used payment method\./i.test(fact)),'unmapped payment methods do not become a misleading staff fact');
context.currentWorkCounts={cardPending:Infinity,collectCardPending:'bad',slipPending:0,actionCount:-1,messagesPending:NaN,messagesSent:2,sendCount:Infinity,stopCount:0};
const malformedWorkFacts=Array.from(context.feeOperationalFacts());
assert.ok(malformedWorkFacts.every(fact=>!/NaN|Infinity|undefined/.test(fact)),'work-card facts ignore malformed counts');
students.push(null,{id:'malformed',dueMonth:'',latest:{date:'invalid'},components:[null,{dueDate:'invalid',dueTillDateAmount:Infinity}]});
assert.doesNotThrow(()=>context.feeRosterFacts(),'unmapped and malformed roster rows do not crash fact generation');
const emptyGroupsContext=vm.createContext({currentAccessGroups:()=>null,inchargeGroupProgress:[null,{group:'Invalid',progressVersion:5,students:Infinity,current:Infinity}],data:null,safe:value=>String(value??''),feeClearanceEligible:()=>false});
vm.runInContext(`${block('function feeInsightGroups(){','\n// Most payments arrive')}\nthis.read=feeInsightGroups`,emptyGroupsContext);
assert.deepEqual(Array.from(emptyGroupsContext.read()),[],'invalid saved group records and an empty dashboard produce an empty group fact set');
const zeroDenominator=Array.from(context.feeGroupPerformanceFacts([{group:'Empty',students:0,current:0},{group:'Bad',students:NaN,current:Infinity}]));
assert.deepEqual(zeroDenominator,[],'zero or malformed populations do not create a denominator or NaN percentage');
