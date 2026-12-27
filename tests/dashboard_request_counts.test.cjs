'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {gzipSync} = require('node:zlib');
const source = fs.readFileSync('app.js','utf8');
const start=source.indexOf('async function fetchDashboardData('),end=source.indexOf('\nfunction applyWorkflowChangesToDashboard(',start);
assert.ok(start>=0&&end>start,'production dashboard loader is present');
const definition=source.match(/function dashboardWorkflowBase\([^\n]*/)[0]+'\n'+source.slice(start,end);
const packed=dashboard=>gzipSync(Buffer.from(JSON.stringify(dashboard))).toString('base64');
async function harness({data=null,force=false,version={revision:'snapshot:g1',workflowRevision:0}}={}){
  const calls=[];const dashboard={groups:{'SSC 1-5':[{admission:'A-1'}]},dashboardRevision:'snapshot:g1',workflowRevision:0};
  const context=vm.createContext({data,dataRequestGeneration:1,Blob,Response,Uint8Array,DecompressionStream,atob,
    callApi:async method=>{calls.push(method);if(method==='dashboardVersion')return {ok:true,data:version};if(method==='dashboard')return {ok:true,encoding:'gzip-base64',payload:packed(dashboard),revision:dashboard.dashboardRevision,workflowRevision:0};if(method==='workflowChanges')return {ok:true,data:{from:0,to:0,changes:[]}};throw Error(`unexpected ${method}`);},
    dashboardSnapshotChanged:()=>false,dashboardMatchesAccessGroup:()=>true,
    reconcileDashboardWorkflowChanges:async (_dashboard,base)=>Number(base||0),console:{warn(){}}});
  vm.runInContext(definition+'\nthis.load=fetchDashboardData',context);
  const result=await context.load({force,generation:1});
  return {calls,result};
}
(async()=>{
  const first=await harness();assert.equal(first.result.ok,true);assert.deepEqual(first.calls,['dashboard'],'cold login opens the roster in one dashboard request');
  const cached=await harness({data:{dashboardRevision:'snapshot:g1',dashboardStale:false,workflowRevision:0}});assert.equal(cached.result.unchanged,true);assert.deepEqual(cached.calls,['dashboardVersion'],'cached login checks revision without redownloading roster');
  const switched=await harness({data:{dashboardRevision:'snapshot:g1',dashboardStale:false,workflowRevision:0},force:true});assert.equal(switched.result.ok,true);assert.deepEqual(switched.calls,['dashboard'],'forced group refresh retrieves one dashboard');
  console.log('Dashboard request-count fixture passed: cold login 1, unchanged cached login 1, forced roster refresh 1; search/fact rotation are independently tested at 0.');
})().catch(error=>{console.error(error);process.exitCode=1;});
