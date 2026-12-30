'use strict';
// One day permission saves on one tap, and a second tap removes it.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const cut=name=>{const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);const next=source.slice(start).search(/\n(?=(?:async )?function |\/\/)/);return source.slice(start,start+next);};
assert.doesNotMatch(cut('grantOneDayPermission'),/confirm\(|prompt\(|alert\(/,'there is no pop-up');
(async()=>{
  const calls=[];let reply={ok:true,data:{revokedAt:'2026-12-28T05:00:00Z',workflowRevision:7}};
  const context=vm.createContext({Date,Error,permissionActionStudent:null,oneDayPermissionActiveOrDue:()=>true,localIsoToday:()=>'2026-12-28',safe:value=>String(value??''),status(...args){context.last=args;},publicActionError:error=>error.message,advanceWorkflowRevision:value=>{context.revision=value;},invalidateStudentMetrics(){},cacheCurrentData(){},renderRowsInPlace(){},renderPermissionActions(){},
    requireFreshStudentData:()=>true,closePermissionActions(){},nextStudentWriteEpoch:()=>1,isCurrentStudentWriteEpoch:()=>true,
    saveStudentWork:(action,payload)=>{calls.push([action,payload]);return Promise.resolve(reply);}});
  vm.runInContext(['setOneDayPermission','showOneDayPermission','saveOneDayPermission','grantOneDayPermission','undoOneDayPermission'].map(cut).join('\n'),context);
  const item={eventKey:'E1',expiresOn:'2026-12-28'},student={admission:'1',group:'SSC KG',name:'Test',temporaryAuthorizations:{ONE_DAY_PERMISSION:item},messageTasks:[{eventKey:'E1'},{eventKey:'E2'}]},button={disabled:false};
  context.undoOneDayPermission(student,button);assert.ok(student.temporaryAuthorizations.ONE_DAY_PERMISSION.revokedAt,'the tap shows before the reply');context.undoOneDayPermission(student,button);
  assert.equal(calls.length,1,'a double tap sends one request');assert.equal(calls[0][0],'revokeTemporaryAuthorization');assert.equal(calls[0][1].type,'ONE_DAY_PERMISSION');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(student.temporaryAuthorizations.ONE_DAY_PERMISSION.revokedAt,'2026-12-28T05:00:00Z');assert.deepEqual(student.messageTasks.map(task=>task.eventKey),['E2']);assert.equal(context.revision,7);
  reply={ok:false,error:'Try again'};const retry={disabled:false};context.grantOneDayPermission(student,retry);assert.equal(retry.disabled,true);assert.equal(student.oneDayPermissionAuthorization.revokedAt,'','shown at once');
  await new Promise(resolve=>setImmediate(resolve));assert.equal(retry.disabled,false,'the button works again after a failed save');assert.equal(context.last[0],'Could not save permission');assert.equal(student.oneDayPermissionAuthorization.revokedAt,'2026-12-28T05:00:00Z','a failed save puts back the old state');
  console.log('One day permission tap checks passed.');
})().catch(error=>{console.error(error);process.exit(1);});
