'use strict';
// Weekly payment facts, and facts that keep changing by themselves.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const context=vm.createContext({Map,Set,Math,Number,Date,Array,String,safe:value=>String(value??''),data:{lastPaymentCheck:'2026-12-23T15:10:00Z'},factBars:new Map(),parseDate:value=>value?new Date(value):null,currentAcademicYearPayments:student=>student.pays.map(date=>({date}))});
vm.runInContext(`${fn('paymentWeekFacts')}\nthis.facts=paymentWeekFacts`,context);
const cohort=weeks=>({payingStudents:{until:'2026-12-23',weeks,busiestDay:{date:'2026-12-16',students:3}}}),plain=value=>JSON.parse(JSON.stringify(value));
assert.deepEqual(plain(context.facts(cohort([5,4,9]))),['5 students paid in the last 7 days, 1 more than the week before.'],'only the two latest weeks matter');
assert.deepEqual(plain([...context.factBars.values()][0]),[['Week before',4],['Last 7 days',5]]);
assert.match(context.facts(cohort([4,4]))[0],/, same as the week before/);assert.match(context.facts(cohort([1,4]))[0],/1 students? paid in the last 7 days\. Week before: 4\./);
for(const bad of [null,{},{payingStudents:null},{payingStudents:{until:'x',weeks:[1,2,3,4,5]}},cohort([3]),cohort([0,5]),cohort([5,0])])assert.equal(context.facts(bad).length,0);
// Years stay as written; only counts run up.
assert.match(fn('paintFact'),/January\|February/);
assert.match(fn('restartTodayInsightTimer'),/},5000\)/,'the main page fact changes every five seconds');
assert.match(html,/<section id="todayWorkInsight"/,'it cannot be closed');assert.doesNotMatch(html,/<details[^>]*todayWorkInsight|<summary>Did you know/);assert.match(html,/prefers-reduced-motion:reduce\)\{\.fact-card/);
console.log('Live fact checks passed.');
