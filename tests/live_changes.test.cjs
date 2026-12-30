'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// Synthetic data. What another device saves must show here without a reload.
const source=fs.readFileSync('app.js','utf8'),start=source.indexOf('let liveTimer=null'),end=source.indexOf("document.addEventListener('visibilitychange'",start);
assert.ok(start>0&&end>start);
const calls=[],seen=[];let reply;
const c=vm.createContext({document:{hidden:false},window:{scrollY:0},setInterval(){},setTimeout(){return 1;},clearTimeout(){},Date,Math,Number,String,Error,
  sessionToken:'t',data:{workflowRevision:5,dashboardRevision:'r1'},pollTimer:null,loginSubmitting:false,studentWriteQueue:new Map(),lastTouchAt:0,
  callApi:(api,args)=>{calls.push([api,args.since]);return reply();},applyWorkflowChangesToDashboard:(d,changes)=>{seen.push(...changes);return {unresolved:changes.filter(x=>x.lost).length};},
  loadData:()=>seen.push('LOAD'),renderRows:()=>seen.push('DRAW'),queueStudentCacheWrite(){},queueWorkSummaryRefresh(){}});
vm.runInContext(source.slice(start,end)+';globalThis.go=()=>{liveNextAt=0;checkLiveChanges();};',c);
const ok=data=>()=>Promise.resolve({ok:true,data}),run=async next=>{reply=next;c.go();await new Promise(r=>setImmediate(r));return seen.splice(0);};
(async()=>{
  assert.deepEqual(await run(ok({to:5,changes:[],revision:'r1'})),[],'nothing new draws nothing');
  assert.equal((await run(ok({to:6,changes:[{id:1}],revision:'r1'}))).at(-1),'DRAW');assert.equal(c.data.workflowRevision,6);
  assert.deepEqual(calls.at(-1),['liveChanges','5']);
  assert.deepEqual(await run(ok({to:6,changes:[],revision:'r2'})),['LOAD'],'new payments reload the list');c.data.dashboardRevision='r2';
  assert.deepEqual(await run(ok({reset:true,to:6,changes:[]})),['LOAD']);
  await run(ok({to:7,changes:[{lost:true}],revision:'r2'}));assert.equal(c.data.workflowRevision,6,'a student who was not found is not skipped');
  assert.deepEqual(await run(ok({to:7,changes:[{lost:true}],revision:'r2'})),[],'the same missing student does not redraw every time');
  c.pollTimer=1;const busy=await run(ok({to:9,changes:[{id:3}],revision:'r3'}));assert.ok(busy.includes('DRAW')&&!busy.includes('LOAD'),'staff changes still arrive during a payment check');c.pollTimer=null;c.data.dashboardRevision='r3';
  const before=calls.length;c.studentWriteQueue.set('x',1);await run(ok({to:8,changes:[{id:2}]}));assert.equal(calls.length,before,'the own save goes first');c.studentWriteQueue.clear();
  c.document.hidden=true;await run(ok({to:8,changes:[]}));assert.equal(calls.length,before,'a hidden page does not ask');c.document.hidden=false;
  await run(()=>Promise.reject(new Error('offline')));assert.deepEqual(seen,[]);
  // A check lost by a sleeping phone: coming back to the page asks again at once,
  // and the late answer of the lost one is ignored.
  c.data.workflowRevision=8;let late;reply=()=>new Promise(r=>{late=r;});c.go();const asked=calls.length;reply=ok({to:9,changes:[{id:5}],revision:'r3'});c.checkLiveNow();await new Promise(r=>setImmediate(r));
  assert.equal(calls.length,asked+1);assert.equal(c.data.workflowRevision,9);assert.ok(seen.splice(0).includes('DRAW'));late({ok:true,data:{to:20,changes:[{id:6}],revision:'r3'}});await new Promise(r=>setImmediate(r));assert.equal(c.data.workflowRevision,9);assert.deepEqual(seen,[]);
  assert.match(source,/action==='liveChanges'\?12000/,'a lost check is given up after 12 seconds, not 90');
  const marks=vm.createContext({indiaDateKey:v=>new Date(Date.parse(v)+19800000).toISOString().slice(0,10)});vm.runInContext(source.match(/^function paymentWorkKey[^\n]*/m)[0]+'\n'+source.match(/function readSavedMarks[^\n]*/)[0],marks);
  const old={groups:{A:[{slipCollectedKey:'Wed Dec 16 2026 00:00:00 GMT+0530 (India Standard Time)',diaryWrittenKey:'GIVEN_MESSAGE|2026-12-31|x'}]}};marks.readSavedMarks(old);assert.deepEqual(old.groups.A[0],{slipCollectedKey:'2026-12-16',diaryWrittenKey:'GIVEN_MESSAGE|2026-12-31|x'});
  assert.ok(!/\\nUndo|\\u00b7 Undo|tap Undo/.test(source),'finished buttons only say what was done');
  console.log('live changes ok');
})().catch(error=>{console.error(error);process.exit(1);});
