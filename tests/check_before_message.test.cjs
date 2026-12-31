'use strict';
// A parent message opens only after the newest payments are known.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
const cut=name=>{let start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);if(source.slice(start-6,start)==='async ')start-=6;const line=source.slice(start,source.indexOf('\n',start));return line.endsWith('}')?line:source.slice(start,source.indexOf('\n}',start)+2);};
// No button may open WhatsApp or SMS to a parent directly.
const calls=[...source.matchAll(/open(?:WhatsApp|Sms)\(/g)].filter(match=>!/function $/.test(source.slice(match.index-9,match.index)));assert.equal(calls.length,0,'every parent message goes through messageParent');
assert.match(source,/:messageParent\(student,phone,sms\);/,'both parents use the checked message');
assert.match(source,/action==='messageCheck'\?30000:/,'one slow reply must not hold the message for long');
assert.match(cut('shareTodayWork'),/checkPaymentsFirst\(/);
(async()=>{
  const now=Date.parse('2026-12-31T05:00:00Z');let clock=now,replies=[],asked=[],loaded=0,shown=[];const page={dashboardRevision:'r1'};
  const context=vm.createContext({Date:{now:()=>clock,parse:Date.parse},String,Promise,Boolean,KTS_SCHOOLS:['Kakatiya School'],PAYMENT_KNOWN_FOR:120000,PAYMENT_KNOWN_IN_FULL_UPDATE:480000,paidNotInList:new Set(),studentRevisionKey:item=>item.group+'|'+item.admission,data:page,rememberPaymentsKnown(){},safe:value=>String(value??''),currentAccessGroup:()=>'SSC KG',latestPayment:()=>({receiptNumber:'OLD'}),findStudentAgain:student=>student,closeMessageCheck(){},lockWebsite(){},showMessageCheck:title=>shown.push(title),messageCheckPause:ms=>{clock+=ms;return Promise.resolve();},
    loadData(){loaded++;page.dashboardRevision='r2';},callApi:async name=>{if(name!=='messageCheck'){asked.push(name);return {ok:true};}const next=replies.length>1?replies.shift():replies[0];return next&&{ok:true,data:{serverTime:new Date(clock).toISOString(),checkedTill:new Date(clock-(next.age||0)).toISOString(),revision:'r1',stale:false,paid:null,failed:false,busy:'',...next}};}});
  vm.runInContext(cut('newestPayments'),context);
  const run=async(list,group='SSC KG')=>{replies=list;asked=[];loaded=0;shown=[];clock=now;page.dashboardRevision='r1';const result=await context.newestPayments({group,admission:'1'},()=>true);return {...result};};
  assert.deepEqual(await run([{age:30000}]),{ok:true});assert.equal(asked.length,0,'fresh payments need no new check');
  assert.deepEqual(await run([{age:300000},{age:300000,busy:'PAYMENT_DELTA'},{age:5000}]),{ok:true});assert.deepEqual(asked,['paymentDelta'],'old payments are read again once');
  assert.deepEqual(await run([{age:5000,revision:'r2'}]),{ok:true});assert.equal(loaded,1,'a newer list opens before the message');
  assert.equal((await run([{age:5000,stale:true,paid:{amount:500,receipt:'NEW'}}])).paid.amount,500,'paid, but the balance is not ready');
  assert.deepEqual(await run([{age:5000,stale:true}]),{ok:true},'another student being updated does not stop this one');
  assert.deepEqual(await run([{age:900000,busy:'FULL'},{age:900000,busy:'FULL'},{age:1000}]),{ok:true});assert.equal(asked.length,0);
  assert.equal((await run([{age:1000,busy:'FULL',paid:{amount:900,receipt:'NEW',unsaved:true},unsaved:[{group:'SSC KG',admission:'1'}]}])).paid.amount,900,'paid during a full update');assert.equal(context.paidNotInList.has('SSC KG|1'),true,'and left out of a shared list');
  assert.deepEqual(await run([{age:1000,busy:'FULL',unsaved:[{group:'SSC KG',admission:'2'}]}]),{ok:true},'another parent paid');
  assert.deepEqual(await run([null]),{failed:true},'no answer never opens a message');
  assert.deepEqual(await run([{age:900000}]),{failed:true},'SchoolKnot that stays old never opens a message');
  assert.deepEqual(await run([{age:900000}],'Kakatiya School'),{failed:true});assert.equal(asked.length,0);
  // Instant only when this very list was confirmed in the last minute.
  const quick=vm.createContext({Date:{now:()=>clock,parse:Date.parse},Math,String,Boolean,KTS_SCHOOLS:['Kakatiya School'],PAYMENT_KNOWN_ON_PAGE:60000,data:{dashboardRevision:'r1'},safe:value=>String(value??'')});
  vm.runInContext(`let listConfirmedAt=${now},paymentsKnown={at:0,revision:''};${cut('rememberPaymentsKnown')}\n${cut('pageHasNewestPayments')}`,quick);clock=now;const one={group:'SSC KG'},told=(age,more={})=>quick.rememberPaymentsKnown({serverTime:new Date(clock).toISOString(),checkedTill:new Date(clock-age).toISOString(),revision:'r1',...more});
  assert.equal(quick.pageHasNewestPayments(one),false);told(10000,{revision:'r2'});assert.equal(quick.pageHasNewestPayments(one),false);told(10000,{stale:true});assert.equal(quick.pageHasNewestPayments(one),false);
  told(30000);assert.equal(quick.pageHasNewestPayments(one),true);assert.equal(quick.pageHasNewestPayments({group:'Kakatiya School'}),false);
  clock+=20000;assert.equal(quick.pageHasNewestPayments(one),false,'the live link has been silent');clock+=71000;vm.runInContext('listConfirmedAt=Date.now()',quick);assert.equal(quick.pageHasNewestPayments(one),false,'older than one minute');told(0);quick.data.dashboardRevision='r2';assert.equal(quick.pageHasNewestPayments(one),false,'another list');
  console.log('Payments are checked before a message.');
})().catch(error=>{console.error(error);process.exit(1);});
