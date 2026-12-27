'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const start = source.indexOf('async function fetchDashboardData(');
const end = source.indexOf('\nfunction applyWorkflowChangesToDashboard(', start);
assert.ok(start >= 0 && end > start, 'production dashboard loader exists');
const definition = source.slice(start, end);
const snapshotStart = source.indexOf('function dashboardSnapshotChanged(');
const snapshotEnd = source.indexOf('\nasync function reconcileDashboardWorkflowChanges(', snapshotStart);
assert.ok(snapshotStart >= 0 && snapshotEnd > snapshotStart, 'production snapshot-state comparator exists');
const snapshotDefinition = source.slice(snapshotStart, snapshotEnd);

let resolveVersion,resolveChanges;
let workflowCalls = 0;
const student = {admission:'A-1',manualActionState:'STOP'};
const context = vm.createContext({
  dataRequestGeneration:1,
  data:{dashboardRevision:'same:g1',dashboardStale:false,workflowRevision:0,groups:{'SSC 1-5':[student]}},
  callApi(method){
    if(method==='dashboardVersion')return new Promise(resolve=>{resolveVersion=resolve;});
    if(method==='workflowChanges'){workflowCalls++;return new Promise(resolve=>{resolveChanges=resolve;});}
    throw Error(`Unexpected request: ${method}`);
  },
  currentAccessGroup:()=> 'All Groups',
  applyWorkflowChangesToDashboard(target,changes){for(const change of changes){const row=Object.values(target.groups).flat().find(item=>item.admission===change.admission);if(row)row.manualActionState=change.state;}},
  dashboardMatchesAccessGroup:()=>true,
  reconcileDashboardWorkflowChanges:async()=>1,
  console:{warn(){}},
});
vm.runInContext(snapshotDefinition+'\n'+definition+'\nthis.fetch=fetchDashboardData',context);

(async()=>{
  const obsoleteRequest=context.fetch({generation:1});
  assert.equal(typeof resolveVersion,'function','first version request is waiting');
  context.dataRequestGeneration=2;
  resolveVersion({ok:true,data:{revision:'same:g1',workflowRevision:1}});
  const result=await obsoleteRequest;
  assert.equal(result.stale,true,'the old request reports itself stale immediately after the await');
  assert.equal(workflowCalls,0,'the old response never starts a workflow delta request');
  assert.equal(student.manualActionState,'STOP','the old response cannot mutate a newer shared roster');

  const oldDeltaRequest=context.fetch({generation:2});
  resolveVersion({ok:true,data:{revision:'same:g2',workflowRevision:1}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(workflowCalls,1,'the current request can proceed to fetch its workflow changes');
  context.dataRequestGeneration=3;
  resolveChanges({ok:true,data:{from:0,to:1,changes:[{admission:'A-1',state:'SEND',updatedAt:'2026-12-23T10:00:00Z',type:'actionState'}]}});
  const deltaResult=await oldDeltaRequest;
  assert.equal(deltaResult.stale,true,'a request invalidated during its workflow delta returns stale');
  assert.equal(student.manualActionState,'STOP','a delayed older permission/action delta cannot overwrite newer local state');
  assert.equal(context.dashboardSnapshotChanged({dashboardStale:true}),true,'a stale server response invalidates another device’s apparently fresh local dashboard');
  context.data.dashboardStale=true;context.data.financialDataUnavailable=true;
  assert.equal(context.dashboardSnapshotChanged({dashboardStale:false,financialDataUnavailable:false}),true,'a recovered server also invalidates devices that were showing stale read-only data');

  console.log('Dashboard generation guards rejected obsolete version and workflow responses before shared-state mutation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
