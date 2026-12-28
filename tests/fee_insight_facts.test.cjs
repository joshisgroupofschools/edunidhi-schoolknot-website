'use strict';
// "Did you know?" facts: they must help staff collect, be true, and never show
// a student name or an amount.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const block=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,`${from} exists`);return source.slice(start,end);};
const motivation=block('function showInchargeMotivation(){','\n// The Update pop-up');
assert.match(motivation,/within the card limit/i);assert.doesNotMatch(motivation,/have no dues/i);
const store={};let paidToday=0;
const context=vm.createContext({Map,Set,Math,Number,Date,Array,Object,String,JSON,safe:value=>String(value??''),factBars:new Map(),inchargeGroupProgress:null,data:{groups:{}},login:false,isInChargeLogin(){return context.login;},ALL_SCHOOL_GROUPS:['SSC 1-5','CBSE 1-10','EUROKIDS'],currentAccessGroups:()=>null,currentAccessGroup:()=>'SSC 1-5',
  indiaToday:()=>new Date(2026,11,28,12),displayGroup:value=>value,parseDate:value=>value?new Date(`${String(value).slice(0,10)}T12:00:00`):null,indiaDateKey:value=>String(value||'').slice(0,10),dayFromToday:days=>new Date(Date.UTC(2026,11,28+days)).toISOString().slice(0,10),toIsoDate:value=>value instanceof Date?`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`:String(value||'').slice(0,10),
  feeClearanceEligible:student=>student.due<=100,analyticsMonths:()=>['OCTOBER','NOVEMBER','DECEMBER'].map(name=>({name})),pastDueTotal:student=>student.due,pastDueMonthAmounts:student=>student.months||{},latestPayment:student=>student.paid?{date:student.paid}:null,paymentWeekFacts:()=>['Week fact'],
  localStorage:{getItem:key=>store[key]??null,setItem:(key,value)=>{store[key]=value;}}});
vm.runInContext(`${block('function classLabel(','\n// One fact: numbers count up')}\nthis.api={classLabel,starClassFacts,todayGoalFacts,payingStreakFacts,afterPermission,permissionResults,promiseFacts,easyWinFacts,monthFinishFacts,motivationFacts,bestGroupFacts,saveFacts,savedFacts}`,context);
const {api}=context,plain=value=>JSON.parse(JSON.stringify(value));
assert.equal(api.classLabel('4  SAHAS [SSC]'),'Class 4 SAHAS');assert.equal(api.classLabel('LKG SAHAS [SSC]'),'LKG SAHAS');
const school=[];['A','B','C','D','E','F','G'].forEach((name,index)=>{for(let i=0;i<10;i++)school.push({name:`SECRET NAME ${i}`,group:'SSC 1-5',className:`${index+1} ${name} [SSC]`,due:i<=index?0:5000,months:i<=index?{}:i===9?{NOVEMBER:2000,DECEMBER:3000}:{DECEMBER:5000},paid:i===0?'2026-12-27':'',total:i===0?0:1,totalPaid:10});});
const wins=plain(api.easyWinFacts(school));
assert.ok(wins.includes('35 students owe only one month. If they pay, 90% of students are clear. Call them first.'),wins.join('|'));
assert.ok(wins.some(fact=>/^7 students paid yesterday/.test(fact)));
// Today against a usual working day, and it cheers at every stage.
const weeks={payingStudents:{until:'2026-12-28',weeks:[60,48,60,72]}},payers=count=>Array.from({length:20},(_,i)=>({group:'A',className:'1 A',due:0,paid:i<count?'2026-12-28':''}));
assert.deepEqual([0,4,10,12].map(count=>plain(api.todayGoalFacts(payers(count),weeks))[0]),['About 10 students pay on a usual day. Let us cross 10 today!',"Today's goal: 10 students. 4 done, 6 to go!",'10 students paid today, already as good as a usual day. One more beats it!','12 students paid today. A usual day has 10. Excellent work!']);
assert.equal(api.todayGoalFacts(payers(3),{payingStudents:{weeks:[3,2]}}).length,0,'no goal without four weeks of payments');
const week=[...Array(10)].map((_,i)=>({group:'SSC KG',className:'UKG A',due:0,paid:i<6?'2026-12-24':''})).concat([...Array(10)].map((_,i)=>({group:'EUROKIDS',className:'UKG B',due:0,paid:i<3?'2026-12-24':'2026-11-01'})));
assert.deepEqual(plain(api.starClassFacts(week)),['Star class of the week: UKG A (SSC KG). 60% of its students paid in the last 7 days. Which class will beat it?']);
assert.equal(api.starClassFacts(week.map(item=>({...item,paid:'2026-11-01'}))).length,0);
// Every working day has a payment; Sunday 27 Dec does not break the row.
const days=['28','26','25','24','23','22'].map(day=>({paid:`2026-12-${day}`}));
assert.deepEqual(plain(api.payingStreakFacts(days,weeks)),['Parents have paid every working day for the last 6 days. Keep it going today!']);assert.equal(api.payingStreakFacts(days.filter(item=>!item.paid.endsWith('24')),weeks).length,0,'one day without a payment ends it');
// After permission: only a date that is over counts, and only a payment made after it was given.
const given=(due,paid,till='2026-12-20',at='2026-12-10')=>({due,paid,permissionHistory:[{changedAt:`${at}T06:00:00Z`,permissionDate:till}]});
assert.deepEqual([given(0,'2026-12-15'),given(5000,'2026-12-15'),given(5000,'2026-12-10'),given(5000,''),given(5000,'2026-12-15','2026-12-31'),given(5000,'','2026-08-20','2026-08-01'),{due:5000}].map(api.afterPermission),['CLEAR','PART','UNPAID','UNPAID','','','']);
assert.deepEqual(plain(api.promiseFacts([...Array(6).fill(given(0,'2026-12-15')),...Array(4).fill(given(5000,''))])),['Asking for a date works: 60% of parents who were given time have paid.']);
assert.equal(api.promiseFacts([given(0,'2026-12-15')]).length,0,'a handful of parents is not a pattern');
assert.deepEqual(plain(api.monthFinishFacts(school)),['November fees: 90% of students have paid. 7 left. Let us finish November!'],'only old months that are nearly finished');
const all=plain(api.motivationFacts(school,weeks));
assert.equal(new Set(all).size,all.length);assert.ok(all.length>=5,String(all.length));assert.ok(all.includes('Week fact'));
// The owner turned these down: they do not help anyone on the day.
assert.doesNotMatch(source,/Busiest day this year|Most payments come from|only a small balance left|more \$\{row\.need|catches up|just 2 more students|needs the most help: |is the best section|Best in fees|factBoards/);
for(const fact of all){assert.ok(fact.length<140,fact);assert.doesNotMatch(fact,/₹|SECRET|NaN|undefined|Infinity|cohort|cache|parent messages remain/i);}
// Always against the best group, never against the one just above.
const share=(group,clear)=>Array.from({length:100},(_,i)=>({group,due:i<clear?0:5000}));
context.data.groups={'SSC 1-5':share('SSC 1-5',25),'CBSE 1-10':share('CBSE 1-10',23),EUROKIDS:share('EUROKIDS',49)};
assert.deepEqual(plain(api.bestGroupFacts()),['EUROKIDS is the best group: 49% of its students are clear. SSC 1-5 is next at 25%.','EUROKIDS is the best group: 49% of its students are clear. CBSE 1-10 is at 23% and needs the most calls.']);
context.login=true;context.currentAccessGroups=()=>['SSC 1-5'];context.data.groups={'SSC 1-5':share('SSC 1-5',25)};
context.inchargeGroupProgress=[['CBSE 1-10',26],['EUROKIDS',49],['SSC 1-5',20]].map(([group,percentage])=>({group,percentage,students:100,progressVersion:5}));
assert.deepEqual(plain(api.bestGroupFacts()),['EUROKIDS is the best group: 49% of its students are clear. SSC 1-5 is at 25%. Aim for 49%!']);
context.data.groups={'SSC 1-5':share('SSC 1-5',60)};assert.match(api.bestGroupFacts()[0],/^SSC 1-5 is the best group: 60%.*EUROKIDS is next at 49%\. Stay on top!$/);
context.inchargeGroupProgress=null;assert.equal(api.bestGroupFacts().length,0,'nothing to compare with yet');context.login=false;context.data.groups={};
assert.equal(api.motivationFacts([]).length,0);
api.saveFacts(all);const saved=plain(api.savedFacts());assert.deepEqual(saved,all.slice(0,14),'the next login has the facts at once');
assert.doesNotMatch(JSON.stringify(store),/SECRET/,'no student name is kept for the facts');
console.log('Did you know facts passed.');
