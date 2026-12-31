'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
async function main(){
const pending=[];const statuses=[];const studentWriteEpochs=new WeakMap();
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
const context=vm.createContext({needsManagement:()=>false,paymentDateGaveNoTime:()=>false,
  WeakMap,Map,Date,Number,String,Boolean,Array,Object,Math,Promise,
  studentWriteEpochs,data:{workflowRevision:1},sessionToken:'session',
  requireFreshStudentData:()=>true,safe:value=>String(value??''),
  nextStudentWriteEpoch:null,isCurrentStudentWriteEpoch:null,
  invalidateStudentMetrics(){},cacheCurrentData(){},renderRows(){},renderRowsInPlace(){},renderFeeTiers(){},renderPermissionActions(){},closePermissionActions(){},
  status:(...args)=>statuses.push(args),
  document:{getElementById:()=>({textContent:'',classList:{remove(){},add(){}}})},
  callApi:(action,payload)=>{const d=deferred();pending.push({action,payload,...d});return d.promise;},
  queueStudentCacheWrite(){},queueWorkSummaryRefresh(){},isInChargeLogin:()=>false,loginPaymentDeltaWarning:false,
  permissionSlipKey:student=>student.paymentKey||'PAYMENT_KEY',bulkPermissionSlipKey:()=>'',currentYearPaymentWorkKey:student=>student.paymentKey||'PAYMENT_KEY',permissionExpiringTomorrowWorkKey:student=>student.expiryKey||'',permissionGivenTodayMessageKey:student=>student.givenKey||'',effectivePermissionDate:student=>student.expiry||'',
});
vm.runInContext(`${fn('advanceWorkflowRevision')}\n${fn('nextStudentWriteEpoch')}\n${fn('isCurrentStudentWriteEpoch')}\n${fn('saveManualActionState')}\n${fn('saveWorkActionWithRetry')}\nfunction saveStudentWork(action,payload){return saveWorkActionWithRetry(action,payload);}\n${fn('savePermissionDate')}\n${fn('saveCardCollected')}\n${fn('savePermissionWorkIssued')}\nthis.saveManual=saveManualActionState;this.savePermission=savePermissionDate;this.saveCollected=saveCardCollected;this.saveWork=savePermissionWorkIssued`,context);
const student={admission:'1001',name:'Test Student',manualActionState:'STOP'};
const b1={disabled:false},b2={disabled:false};
context.saveManual(student,'SEND',b1);
context.saveManual(student,'STOP',b2);
assert.equal(pending.length,2);
pending[1].resolve({ok:true,data:{state:'STOP',updatedAt:'newer',workflowRevision:3},revision:'newer-revision'});
await Promise.resolve();await Promise.resolve();
pending[0].resolve({ok:true,data:{state:'SEND',updatedAt:'older',workflowRevision:2},revision:'older-revision'});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(student.manualActionState,'STOP','late earlier response cannot overwrite the newest local action');
assert.equal(student.manualActionUpdatedAt,'newer');
assert.equal(context.data.workflowRevision,1,'a save that skips over unseen work leaves the page asking for that work');
assert.equal(context.data.dashboardRevision,'newer-revision');

const clearStudent={admission:'1002',name:'Clear Action',manualActionState:'SEND',manualActionUpdatedAt:'old'},clearButton={disabled:false},clearStart=pending.length;
context.saveManual(clearStudent,'',clearButton);
context.saveManual(clearStudent,'',clearButton);
assert.equal(pending.length,clearStart+1,'rapid clear taps send one logical write');
const clearRequest=pending[clearStart];
context.saveManual(clearStudent,'STOP',{disabled:false});
const stopRequest=pending[clearStart+1];
stopRequest.resolve({ok:true,data:{state:'STOP',updatedAt:'stop-wins',workflowRevision:5}});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
clearRequest.resolve({ok:true,data:{state:'',updatedAt:'clear-loses',workflowRevision:4}});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(clearStudent.manualActionState,'STOP','a delayed clear cannot overwrite a newer STOP action');
assert.equal(clearStudent.manualActionUpdatedAt,'stop-wins');

const cardStudent={admission:'2002',name:'Card Student',cardStatus:'',manualActionState:'STOP'};
const cardButton={disabled:false,dataset:{saved:''},classList:{add(){},remove(){}},querySelector(){return {textContent:''}},setAttribute(){},closest(){return {classList:{add(){},remove(){}}}}};
context.saveWork(cardStudent,cardButton,'CARD');
assert.equal(cardButton.disabled,true,'a card action is disabled while its save is pending');
const callsAfterFirst=pending.length;
context.saveWork(cardStudent,cardButton,'CARD');
assert.equal(pending.length,callsAfterFirst,'rapid second tap cannot issue a duplicate action request');
assert.equal(cardStudent.cardStatus,'ISSUED','card action gives immediate optimistic feedback');
pending.at(-1).resolve({ok:true,data:{cardStatus:'ISSUED',state:'CARD_ISSUED',updatedAt:'saved',workflowRevision:4},revision:'r4'});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(cardStudent.cardStatus,'ISSUED');
assert.equal(cardButton.dataset.saved,'yes','successful action becomes undoable');
assert.equal(cardButton.disabled,false,'button is enabled for explicit undo after confirmed save');

const failStudent={admission:'3003',name:'Failure Student',manualActionState:'STOP'};
const failButton={disabled:false};context.saveManual(failStudent,'SEND',failButton);
pending.at(-1).reject(new Error('permission denied'));
await new Promise(resolve=>setTimeout(resolve,0));await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(failStudent.manualActionState,'STOP','a failed current action rolls optimistic state back');
assert.ok(statuses.some(item=>item[0]==='Action save failed'));

const permissionStudent={admission:'4004',name:'Permission Student',permissionDate:'2026-12-15',permissionDateSource:'INDIVIDUAL',permissionHistory:[]};
const permissionInput1={value:'2026-12-25',disabled:false},permissionInput2={value:'2026-12-27',disabled:false};
context.savePermission(permissionStudent,permissionInput1);
assert.equal(permissionInput1.disabled,true,'permission date is locked while the first save is pending');
const permissionCallsAfterFirst=pending.length;
context.savePermission(permissionStudent,permissionInput1);
assert.equal(pending.length,permissionCallsAfterFirst,'a second tap on the same permission input does not send a duplicate request');
context.savePermission(permissionStudent,permissionInput2);
assert.equal(pending.length,permissionCallsAfterFirst+1,'a newly rendered replacement input can still express a later change');
pending.at(-1).resolve({ok:true,data:{permissionDateSource:'INDIVIDUAL',updatedAt:'new-permission-time'},workflowRevision:6});
await Promise.resolve();await Promise.resolve();
pending[permissionCallsAfterFirst-1].reject(new Error('stale request failed'));
await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(permissionStudent.permissionDate,'2026-12-27','an older permission response cannot roll back the latest date');
assert.equal(permissionInput2.disabled,false,'permission control unlocks after a confirmed latest save');
assert.equal(permissionStudent.permissionDateSource,'INDIVIDUAL');

const failedPermission={admission:'4005',name:'Failed Permission',permissionDate:'2026-12-15',permissionDateSource:'INDIVIDUAL',permissionHistory:[]},failedPermissionInput={value:'2026-12-28',disabled:false};
context.savePermission(failedPermission,failedPermissionInput);
pending.at(-1).reject(new Error('permission denied'));
await new Promise(resolve=>setTimeout(resolve,0));await Promise.resolve();await Promise.resolve();
assert.equal(failedPermission.permissionDate,'2026-12-15','failed permission write restores its previous date');
assert.equal(failedPermission.permissionDateSource,'INDIVIDUAL','failed permission write restores its previous source');
assert.equal(failedPermissionInput.disabled,false,'failed permission date can be edited and retried');
assert.deepEqual(failedPermission.permissionHistory,[],'failed permission write does not leave a false history entry');

function workButton(){return {disabled:false,dataset:{saved:''},title:'Mark task complete',classList:{add(){},remove(){}},querySelector(){return {textContent:''}},setAttribute(){},closest(){return {classList:{add(){},remove(){}}}}};}
const workFixtures=[
  ['PERMISSION','permissionWorkIssuedPaymentKey',{paymentKey:'PAY-1'}],
  ['MESSAGE','expiringTomorrowMessageKey',{expiryKey:'2026-12-24'}],
  ['GIVEN_MESSAGE','permissionGivenTodayMessageKey',{givenKey:'GIVEN-1'}],
  ['SLIP_COLLECTED','slipCollectedKey',{expiry:'2026-12-20'}],
  ['SLIP_MESSAGE','slipCollectedMessageKey',{expiry:'2026-12-20'}],
  ['PERMISSION_MESSAGE','permissionSlipMessageKey',{paymentKey:'PAY-1'}],
];
for(const [type,field,extra] of workFixtures){
  const row={admission:`WORK-${type}`,name:type,...extra},older=workButton(),newer=workButton(),before=pending.length;
  context.saveWork(row,older,type);assert.equal(older.disabled,true,`${type} control is disabled while saving`);
  context.saveWork(row,older,type);assert.equal(pending.length,before+1,`${type} cannot be tapped twice from the same rendered button`);
  context.saveWork(row,newer,type);assert.equal(pending.length,before+2,`${type} accepts a deliberate later write from a newly rendered control`);
  const first=pending[before],second=pending[before+1];
  second.resolve({ok:true,data:{paymentKey:'NEW-KEY',issuedAt:'2026-12-23T10:00:02Z'}});
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  first.resolve({ok:true,data:{paymentKey:'OLD-KEY',issuedAt:'2026-12-23T10:00:01Z'}});
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  assert.equal(row[field],'NEW-KEY',`${type} ignores an older response after a newer save`);
  if(type==='MESSAGE')assert.equal(row.expiringTomorrowMessageSentAt,'2026-12-23T10:00:02Z','message timestamp remains from the newest successful write');
}

const failedTask={admission:'FAILED-SLIP',name:'Failed Slip',paymentKey:'PAY-FAIL'},failedTaskButton=workButton();
context.saveWork(failedTask,failedTaskButton,'PERMISSION');
assert.equal(failedTask.permissionWorkIssuedPaymentKey,'PAY-FAIL','pending save is visibly optimistic');
pending.at(-1).resolve({ok:false,error:'write rejected'});
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(failedTask.permissionWorkIssuedPaymentKey,'','failed work write removes the optimistic success marker');
assert.equal(failedTaskButton.dataset.saved,'','failed work write is not left green or undoable');
assert.equal(failedTaskButton.disabled,false,'failed work write restores an actionable control');

const failedMessage={admission:'FAILED-MESSAGE',name:'Failed Message',expiryKey:'2026-12-24',expiringTomorrowMessageSentAt:''},failedMessageButton=workButton();
context.saveWork(failedMessage,failedMessageButton,'MESSAGE');
assert.equal(failedMessage.expiringTomorrowMessageSentAt!=='',true,'pending message save is shown optimistically');
pending.at(-1).reject(new Error('permission denied'));
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(failedMessage.expiringTomorrowMessageSentAt,'','failed parent-message save is not falsely marked sent');
assert.equal(failedMessage.expiringTomorrowMessageKey,'','failed parent-message save removes its optimistic key');
assert.equal(failedMessageButton.dataset.saved,'','failed parent-message save is not left green');
assert.equal(failedMessageButton.disabled,false,'failed parent-message save can be retried');

const collectStudent={admission:'COLLECT-CARD',name:'Collect Card',cardStatus:'ISSUED',manualActionState:'CARD_ISSUED'},collectButton={disabled:false,textContent:'Collected'},collectStart=pending.length;
context.saveCollected(collectStudent,collectButton);
context.saveCollected(collectStudent,collectButton);
assert.equal(pending.length,collectStart+1,'rapid Collect Card taps send one logical write');
assert.equal(collectStudent.cardStatus,'COLLECTED','Collect Card updates immediately while the save is pending');
pending[collectStart].resolve({ok:true,data:{cardStatus:'COLLECTED',state:'STOP',updatedAt:'collected',workflowRevision:8}});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(collectStudent.cardStatus,'COLLECTED','successful card collection remains saved');
assert.equal(collectButton.disabled,true,'the stale Collect Card control stays disabled after the completed item leaves its queue');

const failedCollect={admission:'FAILED-COLLECT',name:'Failed Collect',cardStatus:'ISSUED',manualActionState:'CARD_ISSUED'},failedCollectButton={disabled:false,textContent:'Collected'},failedCollectStart=pending.length;
context.saveCollected(failedCollect,failedCollectButton);
pending[failedCollectStart].reject(new Error('write unavailable'));
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(failedCollect.cardStatus,'ISSUED','failed Collect Card restores the prior card state');
assert.equal(failedCollectButton.disabled,false,'failed Collect Card can be retried');

const matcher=fn('workflowWriteMatchesDashboard'),uncertainClassifier=fn('isUncertainWriteTransportError'),retry=fn('saveWorkActionWithRetry');
let uncertainCalls=0;
const committed={group:'SSC 1-5',admission:'915',permissionDate:'2026-12-25',permissionDateSource:'INDIVIDUAL'};
const timeoutError=()=>Object.assign(new Error('The Google Sheet is taking longer than usual to respond.'),{code:'API_RESPONSE_TIMEOUT',outcomeUnknown:true,retryable:true});
const uncertainContext=vm.createContext({String,Boolean,Number,Promise,setTimeout,safe:value=>String(value??''),callApi:()=>{uncertainCalls++;return Promise.reject(timeoutError());},refreshDashboardForWorkflowRetry:async()=>({student:committed,workflowRevision:42}),publicActionError:error=>String(error.message||error)});
vm.runInContext(`${matcher}\n${uncertainClassifier}\n${retry}\nthis.save=saveWorkActionWithRetry`,uncertainContext);
const recovered=await uncertainContext.save('savePermission',{group:'SSC 1-5',admission:'915',date:'2026-12-25'});
assert.equal(recovered.verifiedAfterUncertainWrite,true,'a committed write with a lost response is confirmed from authoritative state');
assert.equal(uncertainCalls,1,'the exact production timeout wording triggers authoritative readback and prevents a duplicate write');

let uncommittedCalls=0,uncommittedReads=0;
const uncommittedContext=vm.createContext({String,Boolean,Number,Promise,setTimeout,safe:value=>String(value??''),callApi:()=>{uncommittedCalls++;if(uncommittedCalls===1)return Promise.reject(timeoutError());return Promise.resolve({ok:true,data:{permissionDateSource:'INDIVIDUAL',updatedAt:'retry-committed',workflowRevision:45}});},refreshDashboardForWorkflowRetry:async()=>{uncommittedReads++;return {student:{group:'SSC 1-5',admission:'916',permissionDate:'2026-12-15'},workflowRevision:44};},publicActionError:error=>String(error.message||error)});
vm.runInContext(`${matcher}\n${uncertainClassifier}\n${retry}\nthis.save=saveWorkActionWithRetry`,uncommittedContext);
const retried=await uncommittedContext.save('savePermission',{group:'SSC 1-5',admission:'916',date:'2026-12-25'});
assert.equal(retried.ok,true,'an uncommitted write is retried only after authoritative readback shows the old value');
assert.equal(uncommittedCalls,2,'one uncommitted timeout causes exactly one retry');
assert.equal(uncommittedReads,1,'the uncommitted timeout is checked against authoritative state first');

let repeatedTimeoutCalls=0,repeatedTimeoutReads=0;
const repeatedTimeoutContext=vm.createContext({String,Boolean,Number,Promise,setTimeout,safe:value=>String(value??''),callApi:()=>{repeatedTimeoutCalls++;return Promise.reject(timeoutError());},refreshDashboardForWorkflowRetry:async()=>{repeatedTimeoutReads++;return {student:repeatedTimeoutReads===1?{group:'SSC 1-5',admission:'917',permissionDate:'2026-12-15'}:{...committed,admission:'917'},workflowRevision:46};},publicActionError:error=>String(error.message||error)});
vm.runInContext(`${matcher}\n${uncertainClassifier}\n${retry}\nthis.save=saveWorkActionWithRetry`,repeatedTimeoutContext);
const recoveredAfterRetry=await repeatedTimeoutContext.save('savePermission',{group:'SSC 1-5',admission:'917',date:'2026-12-25'});
assert.equal(recoveredAfterRetry.verifiedAfterUncertainWrite,true,'a timed-out retry is read back and confirmed if the retry committed');
assert.equal(repeatedTimeoutCalls,2,'confirmation after a retry prevents a third duplicate write');
assert.equal(repeatedTimeoutReads,2,'each ambiguous timeout is resolved with an authoritative read');

let unverifiableCalls=0;
const unverifiableContext=vm.createContext({String,Boolean,Number,Promise,setTimeout,safe:value=>String(value??''),callApi:()=>{unverifiableCalls++;return Promise.reject(timeoutError());},refreshDashboardForWorkflowRetry:async()=>null,publicActionError:error=>String(error.message||error)});
vm.runInContext(`${matcher}\n${uncertainClassifier}\n${retry}\nthis.save=saveWorkActionWithRetry`,unverifiableContext);
await assert.rejects(unverifiableContext.save('savePermission',{group:'SSC 1-5',admission:'918',date:'2026-12-25'}),/outcome could not be verified/,'an ambiguous write is never replayed when authoritative readback is unavailable');
assert.equal(unverifiableCalls,1,'failed readback prevents a potentially duplicate financial/workflow write');

let conflictCalls=0;
const conflictContext=vm.createContext({String,Boolean,Number,Promise,setTimeout,safe:value=>String(value??''),callApi:()=>{conflictCalls++;return Promise.reject(new Error('Another staff member changed this student.'));},refreshDashboardForWorkflowRetry:async()=>({student:{...committed,permissionDate:'2026-12-30'},workflowRevision:43}),publicActionError:error=>String(error.message||error)});
vm.runInContext(`${matcher}\n${uncertainClassifier}\n${retry}\nthis.save=saveWorkActionWithRetry`,conflictContext);
await assert.rejects(conflictContext.save('savePermission',{group:'SSC 1-5',admission:'915',date:'2026-12-25'}),/Another staff member changed/,'a concurrent different value is not treated as a successful write or replayed');
assert.equal(conflictCalls,1,'a stale conflicting write is not replayed over another staff member');

const cardRace={admission:'CARD-RACE',name:'Card Race',cardStatus:'ISSUED',manualActionState:'CARD_ISSUED'},collectRaceButton={disabled:false,textContent:'Collected'},issueRaceButton=workButton(),cardRaceStart=pending.length;
context.saveCollected(cardRace,collectRaceButton);
context.saveWork(cardRace,issueRaceButton,'CARD');
pending[cardRaceStart+1].resolve({ok:true,data:{cardStatus:'ISSUED',state:'CARD_ISSUED',updatedAt:'issue-wins',workflowRevision:9}});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
pending[cardRaceStart].resolve({ok:true,data:{cardStatus:'COLLECTED',state:'STOP',updatedAt:'collect-loses',workflowRevision:8}});
await Promise.resolve();await Promise.resolve();await Promise.resolve();
assert.equal(cardRace.cardStatus,'ISSUED','late card collection cannot overwrite newer card issue state');
assert.equal(cardRace.manualActionState,'CARD_ISSUED');
console.log('Student action write races passed: latest reply wins, rapid duplicate taps are blocked, confirmed actions remain undoable, and failures roll back.');

}
main().catch(error=>{console.error(error);process.exitCode=1;});



