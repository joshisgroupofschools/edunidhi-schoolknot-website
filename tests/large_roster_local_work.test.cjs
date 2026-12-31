'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {performance} = require('node:perf_hooks');

const source = fs.readFileSync('app.js', 'utf8');
const helper = name => {
  const match = source.match(new RegExp(`function ${name}\\([^\\n]+`));
  assert.ok(match, `${name} production helper exists`);
  return match[0];
};
class CountedWeakMap extends WeakMap {
  gets=0;sets=0;
  get(key){this.gets++;return super.get(key);}
  set(key,value){this.sets++;return super.set(key,value);}
}
const searchCache = new CountedWeakMap();
let networkCalls=0;
const context=vm.createContext({
  studentSearchCache:searchCache,
  safe:value=>String(value??''),
  callApi(){networkCalls++;throw Error('Roster search must stay local');},
});
vm.runInContext(`${helper('displayGroup')}\n${helper('studentSearchText')}\nthis.search=studentSearchText`,context);

const groups=['SSC KG','SSC 1-5','SSC 6-10','EUROKIDS','CBSE 1-10'];
const roster=Array.from({length:1800},(_,index)=>({
  admission:String(10000+index),displayAdmission:String(10000+index),
  name:`Student ${String(index).padStart(4,'0')}`,
  className:`Class ${index%10+1}`,rollNo:String(index%45+1),
  phone:String(9000000000+index),group:groups[index%groups.length],
}));
const buildStart=performance.now();
const indexed=roster.map(student=>context.search(student));
const buildMs=performance.now()-buildStart;
assert.equal(indexed.length,1800);
assert.equal(searchCache.sets,1800,'search text is normalized once per student');

const queryList=['student 0000','student 1799','ssc kg','eurokids','class 10','9000001799','10042','student 0888','cbse 1-10','not-present'];
const searchStart=performance.now();
const results=queryList.map(query=>roster.filter(student=>context.search(student).includes(query)));
const searchMs=performance.now()-searchStart;
assert.equal(results[0].length,1);
assert.equal(results[1].length,1);
assert.equal(results[2].length,360);
assert.equal(results[3].length,360);
assert.equal(results[4].length,180);
assert.equal(results[5].length,1);
assert.equal(results[6].length,1);
assert.equal(results[7].length,1);
assert.equal(results[8].length,360);
assert.equal(results[9].length,0);
assert.equal(searchCache.sets,1800,'repeated local searches reuse the normalized text');
assert.equal(networkCalls,0,'search does not issue per-query requests');

const workSource=helper('workQueueEligible');
const workContext=vm.createContext({
  biometricCardWorkEligible:student=>student.due<=1000,
  permissionSlipPopulationEligible:student=>student.slipPending,slipWorkEligible:student=>student.slipPending,noSlipGroup:()=>false,noSlipView:()=>false,
  inchargeActionNeeded:student=>student.actionPending,
  cardToCollectBackEligible:student=>student.due>1000,
  slipExpiredToCollect:student=>student.expiredSlip,
  parentMessageToday:student=>student.messagePending,
  parentMessageSentToday:student=>student.messageSent,
  permissionGivenTodayToMessage:student=>student.givenMessage,
  todayWorkCategory:student=>student.category||'',
  specialGroupWorkCategory:()=>false,
});
vm.runInContext(`${workSource}\nthis.queue=workQueueEligible`,workContext);
const queueStart=performance.now();let queueMemberships=0;
for(const category of ['BIOMETRIC_TO_ISSUE','PERMISSION_TO_ISSUE_PAID','TODAY_ACTION_LIST','COLLECT_BACK_CARD','COLLECT_BACK_SLIP','PARENT_MESSAGES_TODAY'])for(const student of roster){workContext.queue(student,category);queueMemberships++;}
const queueMs=performance.now()-queueStart;
assert.equal(queueMemberships,10800,'six real queue predicates were measured over 1,800 students');

const applyStart=source.indexOf('function applyWorkflowChangesToDashboard('),applyEnd=source.indexOf('\nfunction ',applyStart+10);
assert.ok(applyStart>=0&&applyEnd>applyStart,'workflow patch helper exists');
const patchContext=vm.createContext({invalidateStudentMetrics(){}});
vm.runInContext(`${source.slice(applyStart,applyEnd)}\nthis.apply=applyWorkflowChangesToDashboard`,patchContext);
const dashboard={groups:Object.fromEntries(groups.map(group=>[group,roster.filter(student=>student.group===group)]))};
const changes=roster.slice(0,1800).map((student,index)=>({type:'actionState',admission:student.admission,state:index%2?'SEND':'STOP',updatedAt:'2026-12-23T12:00:00Z'}));
const patchStart=performance.now();patchContext.apply(dashboard,changes);const patchMs=performance.now()-patchStart;
assert.equal(dashboard.groups['SSC KG'][0].manualActionState,'STOP','bulk local payment/workflow patch updates the indexed student directly');
assert.equal(dashboard.groups['CBSE 1-10'].at(-1).manualActionState,'SEND');
const bulkTargets=roster.slice(0,1200).map(student=>({admission:student.admission,permissionDate:'2026-12-30',updatedAt:'2026-12-24T12:00:00Z'}));
const bulkStart=performance.now();patchContext.apply(dashboard,[{type:'permissionBulk',items:bulkTargets}]);const bulkPatchMs=performance.now()-bulkStart;
assert.equal(dashboard.groups['SSC KG'][0].permissionDate,'2026-12-30','a bulk permission change reaches the selected student');
assert.equal(dashboard.groups['CBSE 1-10'][0].permissionDate,'2026-12-30','bulk permission changes cover every group');
const unbatchedDashboard={groups:Object.fromEntries(groups.map(group=>[group,roster.filter(student=>student.group===group).map(student=>({...student}))]))};
const unbatchedStart=performance.now();bulkTargets.forEach(item=>patchContext.apply(unbatchedDashboard,[{type:'permissionBulk',items:[item]}]));const unbatchedBulkPatchMs=performance.now()-unbatchedStart;
assert.equal(unbatchedDashboard.groups['CBSE 1-10'][0].permissionDate,'2026-12-30','separate permission updates produce the same final result');
const resetStudent=roster[0];resetStudent.cardStatus='ISSUED';patchContext.apply(dashboard,[{type:'actionState',admission:resetStudent.admission,state:'STOP',cardStatus:''}]);
assert.equal(resetStudent.cardStatus,'','a current explicit empty card state clears stale issued state');

const factsStart=source.indexOf('function classLabel('),factsEnd=source.indexOf('\n// The last facts are kept on the device',factsStart),insightStart=source.indexOf('function feeInsightItems('),insightEnd=source.indexOf('\nfunction ',insightStart+10);
assert.ok(factsStart>=0&&factsEnd>factsStart&&insightStart>=0&&insightEnd>insightStart,'fact generation helpers exist');
const insightContext=vm.createContext({parentMessageSentToday:()=>false,parentMessageToday:()=>false,effectivePermissionDate:()=>'',latestRecordedPermissionDate:()=>'',familyOf:()=>[],permissionRecords:()=>[],shortDayMonth:value=>value,loginFactsSavedAt:0,factBars:new Map(),inchargeGroupProgress:null,safe:value=>String(value??''),
  messagesSentOn:()=>0,parentMessageTask:()=>null,biometricCardWorkEligible:()=>false,cardAlreadyIssued:()=>false,cardToCollectBack:()=>false,permissionToIssueToday:()=>false,diaryWritten:()=>true,noCardWorkflowGroup:()=>false,ALL_SCHOOL_GROUPS:['SSC 1-5'],data:{groups:{}},analyticsMonths:()=>[],groupTitle:group=>group,isInChargeLogin:()=>false,currentAccessGroup:()=>'All Groups',currentAccessGroups:()=>null,factCohort:()=>null,paymentWeekFacts:()=>[],saveFacts(){},savedFacts:()=>[],
  displayGroup:value=>value,parseDate:value=>value?new Date(value):null,indiaDateKey:value=>String(value||'').slice(0,10),dayFromToday:days=>new Date(Date.now()+days*864e5).toISOString().slice(0,10),
  indiaToday:()=>new Date(),toIsoDate:value=>value instanceof Date?value.toISOString().slice(0,10):'',feeClearanceEligible:student=>!(student.dueTillDate>0),pastDueTotal:student=>Number(student.dueTillDate||0),
  allStudents:()=>roster,pastDueMonthAmounts:student=>({DECEMBER:student.dueTillDate||0}),latestPayment:()=>({date:new Date()}),
});
vm.runInContext(`${source.slice(factsStart,factsEnd)}\n${source.slice(insightStart,insightEnd)}\nthis.facts=feeInsightItems`,insightContext);
const factStart=performance.now();const facts=insightContext.facts();const factMs=performance.now()-factStart;
assert.ok(facts.length>0,'fact generation reads data for the full synthetic roster');

const messageBlock=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,`${from} exists`);return source.slice(start,end);};
const messageContext=vm.createContext({
  safe:value=>String(value??''),money:value=>`₹${Number(value||0).toLocaleString('en-IN')}`,classLabel:value=>String(value||''),MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],
  pastDueTotal:student=>student.dueTillDate||0,studentToleranceFor:()=>0,studentDueStatus:()=>'DUE',studentComponents:student=>[{feeHead:'School Fee SSC',label:'INSTALLMENT 9',dueTillDateAmount:student.dueTillDate}],dueMonth:()=>'DECEMBER',pastDueMonthAmounts:student=>({DECEMBER:student.dueTillDate}),latestPayment:()=>null,automaticPermissionDueDate:()=>'',automaticPermissionDateCache:new WeakMap(),
  temporaryAuthorizationActive:()=>false,parentMessageTask:()=>null,indiaToday:()=>new Date(2026,11,23,12),indiaDateKey:value=>String(value||'').slice(0,10),
});
vm.runInContext([...['parseDate','toIsoDate','oneDayPermissionActive','latestRecordedPermissionDate'].map(name=>source.match(new RegExp(`function ${name}\\([^\\n]+`))[0]),messageBlock('function smallDue(','function permissionIsActive('),messageBlock('function permissionEvents(','function normalizedIndianMobile('),'this.message=reminderText'].join('\n'),messageContext);
const messageStudents=roster.map(student=>({...student,permissionDate:'2026-12-30',permissionDateUpdatedAt:'2026-12-22T06:00:00.000Z',permissionDateSource:'INDIVIDUAL',dueTillDate:2500}));
const messageStart=performance.now();const messages=messageStudents.map(student=>messageContext.message(student));const messageMs=performance.now()-messageStart;
assert.equal(messages.length,1800,'message generation handles the entire synthetic roster');
assert.ok(messages.every(message=>message.includes('30/12/2026')&&!message.includes('undefined')),'generated messages keep valid permission dates');

const groupStart=performance.now();const groupSwitches=groups.map(group=>roster.filter(student=>student.group===group));const groupMs=performance.now()-groupStart;
assert.equal(groupSwitches.reduce((sum,students)=>sum+students.length,0),1800,'all group switch filters preserve every student exactly once');
console.log(`1,800-student local work passed: search index ${buildMs.toFixed(2)} ms, 10 searches ${searchMs.toFixed(2)} ms, 10,800 queue checks ${queueMs.toFixed(2)} ms, 7 group switches ${groupMs.toFixed(2)} ms, 1,800 workflow patches ${patchMs.toFixed(2)} ms, 1,200 permissions batched ${bulkPatchMs.toFixed(2)} ms vs individually ${unbatchedBulkPatchMs.toFixed(2)} ms, 1,800 messages ${messageMs.toFixed(2)} ms, fact generation ${factMs.toFixed(2)} ms; 0 network calls.`);
