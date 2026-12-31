'use strict';
// "Did you know?" facts: they must help staff collect, be true, and never show
// a student name or an amount.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const block=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,`${from} exists`);return source.slice(start,end);};
const motivation=block('function showInchargeMotivation(){','\n// The Update pop-up');
assert.match(motivation,/within the card limit/i);assert.doesNotMatch(motivation,/have no dues/i);
const store={};let paidToday=0;
const context=vm.createContext({messagesSentOn:()=>0,parentMessageTask:()=>null,biometricCardWorkEligible:()=>false,cardAlreadyIssued:()=>false,cardToCollectBack:()=>false,permissionToIssueToday:()=>false,diaryWritten:()=>true,noCardWorkflowGroup:()=>false,effectivePermissionDate:()=>'',latestRecordedPermissionDate:()=>'',familyOf:()=>[],permissionRecords:()=>[],parentMessageSentToday:()=>false,parentMessageToday:()=>false,shortDayMonth:value=>value,MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],Map,Set,Math,Number,Date,Array,Object,String,JSON,safe:value=>String(value??''),factBars:new Map(),inchargeGroupProgress:null,data:{groups:{}},login:false,isInChargeLogin(){return context.login;},ALL_SCHOOL_GROUPS:['SSC 1-5','CBSE 1-10','EUROKIDS'],currentAccessGroups:()=>null,currentAccessGroup:()=>'SSC 1-5',
  indiaToday:()=>new Date(2026,11,28,12),displayGroup:value=>value,parseDate:value=>value?new Date(`${String(value).slice(0,10)}T12:00:00`):null,indiaDateKey:value=>String(value||'').slice(0,10),dayFromToday:days=>new Date(Date.UTC(2026,11,28+days)).toISOString().slice(0,10),toIsoDate:value=>value instanceof Date?`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`:String(value||'').slice(0,10),
  feeClearanceEligible:student=>student.due<=100,countedClear:student=>student.due<=100,analyticsMonths:()=>['OCTOBER','NOVEMBER','DECEMBER'].map(name=>({name})),pastDueTotal:student=>student.due,pastDueMonthAmounts:student=>student.months||{},monthAmounts:student=>student.months||{},UNSCHEDULED_MONTH:'UNSCHEDULED',MONTH_ORDER:['OCTOBER','NOVEMBER','DECEMBER','JANUARY'],latestPayment:student=>student.paid?{date:student.paid}:null,studentPayments:()=>[],paymentWeekFacts:()=>['Week fact'],
  localStorage:{getItem:key=>store[key]??null,setItem:(key,value)=>{store[key]=value;}}});
vm.runInContext(`${block('function firstPendingMonth(','\nfunction ')}
${block('function classLabel(','\n// One fact: numbers count up')}\nthis.api={classLabel,todayGoalFacts,dailyTarget,afterPermission,permissionResults,promiseFacts,easyWinFacts,pendingMonthFacts,motivationFacts,bestGroupFacts,saveFacts,savedFacts}`,context);
const {api}=context,plain=value=>JSON.parse(JSON.stringify(value));
assert.equal(api.classLabel('4  SAHAS [SSC]'),'Class 4 SAHAS');assert.equal(api.classLabel('LKG SAHAS [SSC]'),'LKG SAHAS');
const school=[];['A','B','C','D','E','F','G'].forEach((name,index)=>{for(let i=0;i<10;i++)school.push({name:`SECRET NAME ${i}`,group:'SSC 1-5',className:`${index+1} ${name} [SSC]`,due:i<=index?0:5000,months:i<=index?{}:i===9?{NOVEMBER:2000,DECEMBER:3000}:{DECEMBER:5000},paid:i===0?'2026-12-27':'',total:i===0?0:1,totalPaid:10});});
const wins=plain(api.easyWinFacts(school));
assert.ok(!wins.some(fact=>/paid yesterday|full year/.test(fact)),'yesterday was a Sunday');
// Today and yesterday are one line, so yesterday never looks like the news.
const at=indiaToday=>{context.indiaToday=()=>new Date(indiaToday);},goal=(owing,part,clear,before)=>plain(api.todayGoalFacts([...Array(owing-part).fill({due:5000}),...Array(part).fill({due:5000,paid:'2026-12-28'}),...Array(clear).fill({due:0,paid:'2026-12-28'}),...Array(before).fill({due:0,paid:'2026-12-24'}),{due:0}]))[0];
assert.equal(goal(195,0,0,7),'Thursday 7 paid. Today 0 paid. 17 more must pay today.','Friday to Sunday were holidays');
assert.equal(goal(195,4,2,7),'Thursday 7 paid. Today 6 paid. 11 more must pay today.','a part payment counts as paid today');
assert.equal(goal(185,0,19,0),'Thursday 0 paid. Today 19 paid. Today\u2019s target is done!','students who cleared today stay in the target');
assert.equal(plain(api.todayGoalFacts([{due:0}])).length,0,'nobody owes');
// The report knows every payment; the list only the last one of each student.
assert.match(plain(api.todayGoalFacts([{due:5000}],{payingStudents:{until:'2026-12-27',days:[0,0,0,42]}}))[0],/^Thursday 42 paid\./);
const days=(...date)=>{at(new Date(...date,12));const target=api.dailyTarget([{due:5000}]);return [target.days,target.last];};
assert.equal(days(2027,0,4).join(),'6,2027-01-10');assert.equal(days(2027,0,10).join(),'0,2027-01-10');
assert.equal(days(2027,0,11).join(),'24,2027-02-10','Sundays, Bhogi, Sankranti and Republic Day are left out');
at(new Date(2027,0,15,12));assert.equal(api.todayGoalFacts([{due:5000}]).length,0,'no target on a holiday');at(new Date(2026,11,28,12));
const week=[...Array(10)].map((_,i)=>({group:'SSC KG',className:'UKG A',due:0,paid:i<6?'2026-12-24':''})).concat([...Array(10)].map((_,i)=>({group:'EUROKIDS',className:'UKG B',due:0,paid:i<3?'2026-12-24':'2026-11-01'})));
assert.doesNotMatch(source,/Star class|starClass/,'big classes always lost, so the owner removed it');
// After permission: only a date that is over counts, and only a payment made after it was given.
const given=(due,paid,till='2026-12-20',at='2026-12-10')=>({due,paid,permissionHistory:[{changedAt:`${at}T06:00:00Z`,permissionDate:till}]});
assert.deepEqual([given(0,'2026-12-15'),given(5000,'2026-12-15'),given(5000,'2026-12-10'),given(5000,''),given(5000,'2026-12-15','2026-12-31'),given(5000,'','2026-08-20','2026-08-01'),{due:5000}].map(api.afterPermission),['CLEAR','PART','UNPAID','UNPAID','','','']);
assert.deepEqual(plain(api.promiseFacts([...Array(6).fill(given(0,'2026-12-15')),...Array(2).fill(given(5000,'')),...Array(2).fill(given(0,'2026-12-24'))])),['60% of parents paid within the permission date.'],'a payment after the date is not within it');
assert.equal(api.promiseFacts([given(0,'2026-12-15')]).length,0,'a handful of parents is not a pattern');
const owes=(...months)=>({due:5000,months:Object.fromEntries(months.map(name=>[name,2000]))});
assert.deepEqual(plain(api.pendingMonthFacts([owes('DECEMBER'),owes('DECEMBER'),owes('NOVEMBER','DECEMBER'),owes('OCTOBER'),owes('OCTOBER','DECEMBER'),{due:0,months:{OCTOBER:5}}])),['2 students have to pay only one month to be clear.','1 student owes 2 months. Call before it becomes 3.','2 students owe 3 months or more. Speak to the parents.'],'each student is counted once');
const weeks={payingStudents:{until:'2026-12-28',weeks:[60,48,60,72],days:[]}},shown=plain(api.motivationFacts(school,weeks)),all=[...new Set(shown)];
// Every other line is yesterday, today and what must still be paid; the rest differ.
const isGoal=text=>/must pay today\.$|target is done!$/.test(text);assert.ok(shown.length>=10&&shown.every((text,index)=>isGoal(text)===(index%2===0)),shown.join('|'));
assert.ok(all.length>=5,String(all.length));assert.ok(all.includes('Week fact'));
// The owner turned these down: they do not help anyone on the day.
assert.doesNotMatch(source,/Busiest day this year|Most payments come from|only a small balance left|more \$\{row\.need|catches up|just 2 more students|needs the most help: |is the best section|Best in fees|factBoards|every working day|already paid the full year|Let us finish/);
for(const fact of all){assert.ok(fact.length<=75,`read in five seconds: ${fact}`);assert.doesNotMatch(fact,/₹|SECRET|NaN|undefined|Infinity|cohort|cache|parent messages remain/i);}
// Always against the best group, never against the one just above.
const share=(group,clear)=>Array.from({length:100},(_,i)=>({group,due:i<clear?0:5000}));
context.data.groups={'SSC 1-5':share('SSC 1-5',25),'CBSE 1-10':share('CBSE 1-10',23),EUROKIDS:share('EUROKIDS',49)};
assert.deepEqual(plain(api.bestGroupFacts()),['EUROKIDS is best: 49% are clear.']);
context.login=true;context.currentAccessGroups=()=>['SSC 1-5'];context.data.groups={'SSC 1-5':share('SSC 1-5',25)};
context.inchargeGroupProgress=[['CBSE 1-10',26],['EUROKIDS',49],['SSC 1-5',20]].map(([group,percentage])=>({group,percentage,students:100,progressVersion:5}));
assert.deepEqual(plain(api.bestGroupFacts()),['EUROKIDS is best: 49% are clear. SSC 1-5: 25%.']);
context.data.groups={'SSC 1-5':share('SSC 1-5',60)};assert.match(api.bestGroupFacts()[0],/^SSC 1-5 is best: 60% are clear\.$/);
context.inchargeGroupProgress=null;assert.equal(api.bestGroupFacts().length,0,'nothing to compare with yet');context.login=false;context.data.groups={};
assert.equal(api.motivationFacts([]).length,0);
api.saveFacts(all);const saved=plain(api.savedFacts());assert.deepEqual(saved,all.filter(fact=>!/today|yesterday|tomorrow|usual day|working day/i.test(fact)).slice(0,24),'the next login has the facts at once, but nothing about another day');assert.ok(saved.length);
assert.doesNotMatch(JSON.stringify(store),/SECRET/,'no student name is kept for the facts');
console.log('Did you know facts passed.');
