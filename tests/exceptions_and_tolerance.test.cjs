'use strict';
// Saves for different students do not clash, a card exception is offered from
// Cards to collect back, and the tolerance box says whether it was saved.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const line=start=>{const at=source.indexOf(start);assert.ok(at>=0,start);return source.slice(at,source.indexOf('\n',at));};
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
(async()=>{
  const sent=[],context=vm.createContext({Map,Set,Math,Number,String,Promise,data:{workflowRevision:10},callApiPost:(action,payload)=>new Promise((resolve,reject)=>sent.push({action,payload,resolve,reject}))});
  vm.runInContext([line('const revisionCheckedWorkflowWrites='),line('const savedStudentRevisions='),fn('studentRevisionKey'),fn('advanceWorkflowRevision'),fn('noteStudentRevision'),fn('callApi'),'this.callApi=callApi;this.advance=advanceWorkflowRevision;'].join('\n'),context);
  const a={admission:'1',group:'SSC 1-5'},b={admission:'2',group:'SSC 1-5'};
  context.callApi('savePermission',{...a,date:'x'});context.callApi('saveActionState',{...a,state:'STOP'});context.callApi('savePermission',{...b,date:'y'});
  await settle();
  assert.deepEqual(sent.map(item=>item.payload.admission),['1','2'],'a second save for one student waits; another student does not');
  sent[0].resolve({ok:true,data:{workflowRevision:14}});context.advance(14);await settle();await settle();
  assert.equal(context.data.workflowRevision,10,'work saved by others in between is still seen as not loaded');
  assert.equal(sent[2].payload.expectedWorkflowRevision,'14','the waiting save knows about the save before it');
  assert.equal(sent[1].payload.expectedWorkflowRevision,'10');
  sent[2].reject(new Error('network'));await settle();
  context.callApi('saveActionState',{...a,state:'SEND'}).catch(()=>{});await settle();assert.equal(sent.length,4,'a failed save does not block the next one');
  context.advance(11);assert.equal(context.data.workflowRevision,11,'the next number in line moves the page on');
  assert.doesNotMatch(source+html,/permissionOneDayButton/,'one day permission is only in the Action list');
  assert.match(html,/Card exception/);assert.doesNotMatch(html,/Must Hold Card|Revoke authorization/);
  assert.match(fn('buildWorkActions'),/selected==='COLLECT_BACK_CARD'[^\n]*'Exception'[^\n]*openCardHoldDialog\(student\)/,'collect-back rows have an Exception button');
  assert.match(fn('buildWorkActions'),/selected==='BIOMETRIC_TO_ISSUE'[^\n]*Exception till/,'the exception can be changed from Cards to issue');
  assert.match(fn('renderPermissionActions'),/value\/students\.length\*100/,'percentages are out of the full strength');
  assert.doesNotMatch(fn('renderPermissionActions').match(/for\(const \[id,value\] of [^\n]*/)[0],/inchargeGivenCount/,'parent messages have no percentage');
  assert.match(fn('saveIdCardTolerance'),/✓ Saved\.[\s\S]*renderToleranceList\(group\)[\s\S]*Not saved\./,'tolerance says saved or not saved in the box itself');
  assert.doesNotMatch(fn('saveIdCardTolerance'),/closeTolerance\(\)/,'the box stays open so the result is seen');
  console.log('Exception, percentage, tolerance result and per-student save checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
