'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('app.js','utf8');
const html=fs.readFileSync('index.html','utf8');
assert.doesNotMatch(html,/START HERE|today-work-priority/i,'the removed priority section is absent from the staff interface');
assert.match(source,/setInterval\(\(\)=>\{if\(!loginFactRotationActive\)/,'facts rotate on a timer without an added request');
assert.match(source,/\},5000\)/,'fact rotation interval remains five seconds');

const allStudentsSource=source.match(/function allStudents\(\)\{[^\n]+/)[0];
const dashboard={groupNames:['SSC 1-5','SSC 6-10'],groups:{
  'SSC 1-5':[{admission:'0915',group:'SSC 1-5',active:true},{admission:'A2',group:'SSC 1-5',active:false}],
  'SSC 6-10':[{admission:'0915',group:'SSC 1-5',active:true},{admission:'0915',group:'SSC 6-10',active:true},{admission:'B3',group:'SSC 6-10',active:true}],
}};
const rosterContext=vm.createContext({data:dashboard,liveRosterStudent:student=>student.active===true,isInChargeLogin:()=>false});
vm.runInContext(`${allStudentsSource}; this.allStudents=allStudents`,rosterContext);
assert.deepEqual(Array.from(rosterContext.allStudents(),student=>`${student.group}:${student.admission}`),['SSC 1-5:0915','SSC 6-10:0915','SSC 6-10:B3'],'same-group duplicates and inactive records are excluded while equal admissions in different authoritative groups remain distinct');

const currentPaymentKey=source.match(/function currentYearPaymentWorkKey\(student\)\{[^\n]+/)[0];
const paidSlip=source.match(/function paidPermissionWorkEligible\(student\)\{[^\n]+/)[0];
const slipKey=source.match(/function permissionSlipKey\(student\)\{[^\n]+/)[0];
const slipPending=source.match(/function permissionToIssueToday\(student\)\{[^\n]+/)[0];
const partialContext=vm.createContext({String,Boolean,pastDueTotal:s=>s.due,studentToleranceFor:s=>s.tolerance,totalPaid:s=>s.totalPaid,currentYearPaymentWorkKey:s=>s.partialPaymentEventKey||'',noPaymentSincePermission:()=>true,permissionGivenToday:()=>false,bulkPermissionSlipKey:()=>'',permissionNoPaymentWorkKey:()=>'',cardToCollectBackEligible:s=>s.due>s.tolerance,permissionSlipPopulationEligible:s=>s.due>s.tolerance,effectivePermissionDate:()=>'2026-12-30',toIsoDate:v=>String(v||''),permissionSlipEligible:s=>s.partialPaymentEventKey&&s.due>s.tolerance});
vm.runInContext(`${source.match(/function noSlipGroup\([^\n]+/)[0]}; ${source.match(/function slipWorkEligible\([^\n]+/)[0]}; ${source.match(/function dateGivenAfterPart\([^\n]+/)[0]};${currentPaymentKey};${paidSlip};${slipKey};${slipPending};this.paidSlip=paidPermissionWorkEligible;this.pending=permissionToIssueToday`,partialContext);
const pendingPartial={due:900,tolerance:100,totalPaid:25,partialPaymentEventKey:'R-NEW|HASH',permissionWorkIssuedPaymentKey:'OLD-KEY'};
assert.equal(partialContext.paidSlip(pendingPartial),true,'a genuine positive partial receipt qualifies even outside the old seven-day window');
assert.equal(partialContext.pending(pendingPartial),true,'a partial payment resets an old issued slip key into the pending queue');
pendingPartial.permissionWorkIssuedPaymentKey='SLIP|2026-12-30|R-NEW|HASH';
assert.equal(partialContext.pending(pendingPartial),false,'the new receipt event can be marked issued idempotently');
assert.match(source,/function refreshDashboardForWorkflowRetry[\s\S]*fetchDashboardData\(\{force:true\}\)/,'uncertain and stale action saves reread authoritative dashboard state');
assert.match(source,/function saveWorkActionWithRetry[\s\S]*refreshDashboardForWorkflowRetry\(payload\)/,'stale action saves verify the result before retrying');
assert.match(source,/partDateNeeded\(student\)\?latestRecordedPermissionDate\(student\):effectivePermissionDate\(student\)/,'partial-payment review offers the recorded permission date without fabricating a replacement');
assert.match(source,/workType==='PARTIAL_PAYMENT_MESSAGE'/,'reviewed partial payment creates an event-keyed parent-message task');
assert.match(source,/function reconcileSlipQueueCounts\(pending,total\)\{[\s\S]*?left<=population/,'queue population inconsistencies retain raw counts and are flagged instead of hidden by clamping');

const toleranceSource=source.match(/function updateToleranceButton\(\)\{[^\n]+/)[0];
const elements={groupFilter:{value:'All'},toleranceButton:{},bulkPermissionButton:{}};
const toleranceContext=vm.createContext({document:{getElementById:id=>elements[id]},studentToleranceType:()=> 'amount',studentTolerance:()=>1000,money:value=>`₹${value}`,toleranceSettingsFor:()=>({}),defaultWorkMonth:()=> 'DECEMBER',studentTolerancePercent:()=>0,isInChargeLogin:()=>false,currentAccessGroup:()=> 'All Groups',data:{}});
vm.runInContext(`${toleranceSource}; updateToleranceButton()`,toleranceContext);
assert.equal(elements.toleranceButton.textContent,'Tolerance','All Groups does not present one group tolerance as universal');

assert.match(source,/workFilter==='TODAY_ACTION_LIST'\)\{const decision=decided/,'SEND or STOP is rendered before the permission date in the action list');

const pendingRange=source.match(/function pendingMonthRange\(student\)\{[^\n]+/)[0];
const rangeContext=vm.createContext({MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'],UNSCHEDULED_MONTH:'UNSCHEDULED',pastDueMonthAmounts:student=>student.months});
vm.runInContext(`${pendingRange};this.range=pendingMonthRange`,rangeContext);
assert.equal(rangeContext.range({months:{OCTOBER:500,DECEMBER:700}}),'October and December','non-contiguous dues are named exactly and are not described as a continuous range');
assert.equal(rangeContext.range({months:{OCTOBER:500,NOVEMBER:700,DECEMBER:700}}),'October, November and December','contiguous months remain clear without implying missing dues');
assert.equal(rangeContext.range({months:{DECEMBER:700,UNSCHEDULED:200}}),'December, plus undated dues','undated dues remain distinct from dated months');
console.log('Product correction regressions passed.');
