'use strict';
// Weekly payment facts, and facts that keep changing by themselves.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const context=vm.createContext({Map,Set,Math,Number,Date,Array,String,safe:value=>String(value??''),data:{lastPaymentCheck:'2026-12-23T15:10:00Z'},factBars:new Map(),parseDate:value=>value?new Date(value):null,currentAcademicYearPayments:student=>student.pays.map(date=>({date}))});
vm.runInContext(`${fn('paymentWeekFacts')}\nthis.facts=paymentWeekFacts`,context);
const cohort=(weeks,busiestDay=null)=>({payingStudents:{until:'2026-12-23',weeks,busiestDay}});
const facts=context.facts(cohort([1,4,1,1],{date:'2026-12-16',students:3}));
assert.equal(facts[0],'Usually 2 students pay in a week. In the week till 23 Dec, 1 paid.');
assert.deepEqual(JSON.parse(JSON.stringify(context.factBars.get(facts[0]))),[['Usual week',2],['Week till 23 Dec',1]]);
assert.ok(facts.some(fact=>/^Best week this year: 10 Dec to 16 Dec\. 4 students/.test(fact)),facts.join('|'));
assert.ok(facts.some(fact=>/^Busiest day this year: 16 Dec\. 3 students/.test(fact)),facts.join('|'));
assert.equal(context.facts(cohort([3,2])).length,0,'no weekly habit is claimed from too few weeks');
for(const bad of [null,{},{payingStudents:null},{payingStudents:{until:'x',weeks:[1,2,3,4,5]}}])assert.equal(context.facts(bad).length,0);
assert.ok(!context.facts(cohort([0,5,5,5])).some(fact=>/Usually/.test(fact)),'a week without saved payments is not compared');
// Years stay as written; only counts run up.
assert.match(fn('paintFact'),/January\|February/);
const items=vm.createContext({Set,loginWeekFacts:()=>[],paymentInsightFacts:()=>[],feeRosterFacts:()=>[],feeOperationalFacts:()=>[],feeInsightGroups:()=>[],feeGroupPerformanceFacts:()=>['a','b','c']});
vm.runInContext(`${fn('feeInsightItems')}\nthis.result=feeInsightItems()`,items);
assert.deepEqual(Array.from(items.result),['a','b','c'],'login keeps changing even when only one kind of fact is ready');
assert.match(fn('restartTodayInsightTimer'),/},5000\)/,'the main page fact changes every five seconds');
assert.match(html,/id="todayWorkInsight"[^>]* open /);assert.match(html,/prefers-reduced-motion:reduce\)\{\.fee-insight-card/);
console.log('Live fact checks passed.');
