'use strict';
// "Did you know?" facts: they must help staff collect, be true, and never show
// a student name or an amount.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const block=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,`${from} exists`);return source.slice(start,end);};
const motivation=block('function showInchargeMotivation(){','\n// The Update pop-up');
assert.match(motivation,/within the card limit/i);assert.doesNotMatch(motivation,/have no dues/i);
const store={};
const context=vm.createContext({Map,Set,Math,Number,Date,Array,Object,String,JSON,safe:value=>String(value??''),factBars:new Map(),inchargeGroupProgress:null,data:{groups:{}},currentAccessGroups:()=>null,currentAccessGroup:()=>'SSC 1-5',
  indiaToday:()=>new Date(2026,11,28,12),toIsoDate:value=>value instanceof Date?`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`:String(value||'').slice(0,10),
  feeClearanceEligible:student=>student.due<=100,pastDueTotal:student=>student.due,pastDueMonthAmounts:student=>student.months||{},latestPayment:student=>student.paid?{date:student.paid}:null,paymentWeekFacts:()=>['Week fact'],
  localStorage:{getItem:key=>store[key]??null,setItem:(key,value)=>{store[key]=value;}}});
vm.runInContext(`${block('const factBoards=new Map();','\n// One fact: numbers count up')}\nthis.api={classLabel,classStandings,goalFacts,classLeaderFacts,groupFacts,easyWinFacts,payingTimeFacts,motivationFacts,saveFacts,savedFacts,factBoards}`,context);
const {api}=context,plain=value=>JSON.parse(JSON.stringify(value));
assert.equal(api.classLabel('4  SAHAS [SSC]'),'Class 4 SAHAS');assert.equal(api.classLabel('LKG SAHAS [SSC]'),'LKG SAHAS');
const row=(name,students,clear)=>({name,students,clear,percentage:Math.round(clear*100/students)});
assert.deepEqual(plain(api.goalFacts([row('Class 5',30,20),row('Class 6',30,30),row('Class 7',30,29),row('Class 8',30,1)])),['Only 1 more student and Class 7 is fully clear.','Only 1 more student and Class 5 crosses 70%.','Only 2 more students and Class 8 crosses 10%.'],'the closest classes come first');
for(let clear=0;clear<37;clear++){const [text]=plain(api.goalFacts([row('X',37,clear)],{most:40}));const need=Number(text.match(/\d+/)[0]),goal=text.includes('fully')?100:Number(text.match(/(\d+)%/)[1]);assert.ok((clear+need)*100/37>=goal&&(clear+need-1)*100/37<goal,`${clear}: ${text}`);}
const school=[];['A','B','C','D','E','F','G'].forEach((name,index)=>{for(let i=0;i<10;i++)school.push({name:`SECRET NAME ${i}`,group:'SSC 1-5',className:`${index+1} ${name} [SSC]`,due:i<=index?0:5000,months:i<=index?{}:i===9?{NOVEMBER:2000,DECEMBER:3000}:{DECEMBER:5000},paid:i===0?'2026-12-27':'',total:i===0?0:1,totalPaid:10});});
const [title,leader]=plain(api.classLeaderFacts(api.classStandings(school))),board=plain(api.factBoards.get(title));
assert.deepEqual(board.best.map(item=>item[0]),['Class 7 G','Class 6 F','Class 5 E']);assert.deepEqual(board.due[0],['Class 1 A','90% owe']);
assert.equal(leader,'Class 7 G is the best section with 70% clear. Class 6 F is next with 60%.');
const wins=plain(api.easyWinFacts(school));
assert.ok(wins.includes('35 students owe only one month. If they pay, 90% of students are clear.'),wins.join('|'));
assert.ok(wins.some(fact=>/^7 students paid yesterday/.test(fact)));
context.inchargeGroupProgress=[{group:'SSC 1-5',progressVersion:5,students:100,current:40},{group:'CBSE 1-10',progressVersion:5,students:100,current:46},null,{group:'Bad',progressVersion:5,students:Infinity,current:1},{group:'SSC 1-5 + SSC 6-10',progressVersion:5,students:5,current:5}];
assert.deepEqual(plain(api.groupFacts('SSC 1-5')),['SSC 1-5 is 6% behind CBSE 1-10. About 6 more students and it catches up.','CBSE 1-10 leads all groups: 46% of its students are clear.']);
assert.equal(plain(api.groupFacts('CBSE 1-10'))[0],'CBSE 1-10 leads all groups with 46% clear. SSC 1-5 is next with 40%.');
const cohort={reconciliation:{verified:true},weekdays:[{day:'Monday',receipts:9},{day:'Friday',receipts:2}],days:[{day:7,receipts:5},{day:30,receipts:4}]};
assert.deepEqual(plain(api.payingTimeFacts(cohort)),['Most parents pay on Monday. Send reminders a day before.','Most payments come from the 6th to the 10th of the month. Remind parents just before that.']);
assert.equal(api.payingTimeFacts({...cohort,reconciliation:{verified:false}}).length,0,'unverified payments give no fact');
const all=plain(api.motivationFacts(school,cohort,'SSC 1-5'));
assert.equal(new Set(all).size,all.length);assert.ok(all.length>=10,String(all.length));assert.ok(all.includes('Week fact'));
for(const fact of all){assert.ok(fact.length<140,fact);assert.doesNotMatch(fact,/₹|SECRET|NaN|undefined|Infinity|cohort|cache|parent messages remain/i);}
assert.equal(api.motivationFacts([]).length,0);
api.saveFacts(all);api.factBoards.clear();const saved=plain(api.savedFacts());assert.deepEqual(saved,all.slice(0,14),'the next login has the facts at once');assert.ok(api.factBoards.has(title),'the best and highest dues board is kept too');
assert.doesNotMatch(JSON.stringify(store),/SECRET/,'no student name is kept for the facts');
console.log('Did you know facts passed.');
