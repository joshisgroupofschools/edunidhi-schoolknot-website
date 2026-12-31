'use strict';
// A mark tapped by staff stays, also when a fresh student list arrives while it
// is still being saved, and a quick second tap does not undo it.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
const cut=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,from);return source.slice(start,end);};
(async()=>{
  let finish,list={groups:{'SSC 1-5':[{admission:'1',group:'SSC 1-5',cardStatus:'',due:500},{admission:'2',group:'SSC 1-5',cardStatus:'',due:10}]}};
  const context=vm.createContext({Map,Set,Object,Array,String,Number,setTimeout,allStudents:()=>Object.values(list.groups).flat(),invalidateStudentMetrics(){},saveWorkActionWithRetry:()=>new Promise((resolve,reject)=>{finish={resolve,reject};})});
  vm.runInContext(`${cut('function studentRevisionKey(','\nfunction ')}\n${cut('const EXCEPTION_FIELDS=','\nfunction saveWorkActionWithRetry')}\nthis.save=saveStudentWork;this.keep=keepStudentsBeingSaved;`,context);
  const tapped=list.groups['SSC 1-5'][0];tapped.cardStatus='COLLECTED';
  context.save('saveActionState',{admission:'1',group:'SSC 1-5',state:'CARD_COLLECTED'}).catch(()=>{});
  const fresh=()=>({groups:{'SSC 1-5':[{admission:'1',group:'SSC 1-5',cardStatus:'',due:300,permissionDate:'2026-12-31'},{admission:'2',group:'SSC 1-5',cardStatus:'ISSUED',due:0}]}});
  const next=fresh();context.keep(next);list=next;
  assert.equal(next.groups['SSC 1-5'][0],tapped,'the same row stays, so the reply reaches it');
  assert.equal(tapped.cardStatus,'COLLECTED','the mark stays while it is being saved');
  assert.equal(tapped.due,300,'the new balance is used');assert.equal(tapped.permissionDate,'2026-12-31','other staff work is taken from the new list');
  assert.equal(next.groups['SSC 1-5'][1].cardStatus,'ISSUED','other students are not touched');
  finish.resolve({ok:true});await new Promise(resolve=>setTimeout(resolve,10));
  const later=fresh();context.keep(later);assert.notEqual(later.groups['SSC 1-5'][0],tapped,'after the save the server list is used as it is');
  // Quick second tap.
  const taps=vm.createContext({WeakMap,Boolean,Date});vm.runInContext(`${cut('const lastTaps=','\n// The only buttons')}\nthis.second=secondTap;`,taps);
  const child={};assert.equal(taps.second(child,'Mark collected'),false);assert.equal(taps.second(child,'Mark collected'),true);assert.equal(taps.second(child,'Mark diary'),false,'a different button is a new tap');
  // A marked student keeps the same place until the list is opened again.
  const finished=new Set(),place=vm.createContext({Map,String,document:{getElementById:()=>({value:'SSC 1-5'})},studentRevisionKey:item=>item.id,workItemDone:item=>finished.has(item.id),parentMessageTask:item=>({sent:item.sent}),diaryWritten:item=>item.diary});
  vm.runInContext(`${cut('function workLeftOrder(','\nfunction sortStudentList')}\nthis.done=finishedWhenOpened;this.reopen=()=>{openedList='';};`,place);
  assert.equal(place.done({id:'a'},'COLLECT_BACK_CARD'),0);finished.add('a');assert.equal(place.done({id:'a'},'COLLECT_BACK_CARD'),0,'stays in place');
  place.reopen();assert.equal(place.done({id:'a'},'COLLECT_BACK_CARD'),3,'goes down when the list is opened again');
  // Parent messages: both left, only the message left, only the diary left, both done.
  assert.deepEqual([{id:'p'},{id:'q',diary:true},{id:'r',sent:true},{id:'s',sent:true,diary:true}].map(item=>place.done(item,'PARENT_MESSAGES_TODAY')),[0,1,2,3]);
  const one={id:'t'};assert.equal(place.done(one,'PARENT_MESSAGES_TODAY'),0);one.sent=true;assert.equal(place.done(one,'PARENT_MESSAGES_TODAY'),0,'a tap does not move the row');
  assert.match(source,/function selectTodayWork\(category,keepOpen=false\)\{openedList='';/);
  // Every place that swaps the list keeps the rows being saved.
  assert.match(source,/keepStudentsBeingSaved\(result\.data\);data=result\.data/);assert.match(source,/keepStudentsBeingSaved\(fresh\.data,studentRevisionKey\(payload\)\);data=fresh\.data/);
  assert.match(source,/callApi\('paymentDelta',soon\?\{quiet:'yes',soon:'yes'\}:\{quiet:'yes'\}\)/);
  console.log('Marks stay passed.');
})().catch(error=>{console.error(error);process.exit(1);});
