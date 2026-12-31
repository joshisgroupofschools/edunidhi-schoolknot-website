'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),fn=name=>source.match(new RegExp(`^function ${name}\\([^\\n]+`,'m'))[0];
{ // WhatsApp and SMS stay shut for a part payment until a new date is saved.
  const context=vm.createContext({paymentReceivedInWorkWindow:s=>s.paid,pastDueTotal:s=>s.due,studentToleranceFor:()=>1000,permissionIsActive:s=>s.date,oneDayPermissionActive:s=>s.oneDay});
  vm.runInContext(fn('newDateNeeded'),context);const check=extra=>Boolean(context.newDateNeeded({paid:true,due:5000,...extra}));
  assert.equal(check(),true);assert.equal(check({date:true}),false,'opens after the date is given');assert.equal(check({oneDay:true}),false);
  assert.equal(check({due:900}),false);assert.equal(check({paid:false}),false,'other reminders are not blocked');
}
{ // A new page opens only when nobody is working, and once for each version.
  const store={};let reloads=0,modal=null,hidden=true;
  const context=vm.createContext({moneyWork:{busy:false,ticked:new Set()},Boolean,Date,Map,pinDigits:'',loginSubmitting:false,loginRefreshInProgress:false,pollTimer:null,accountsMode:'',studentWriteQueue:new Map(),lastTouchAt:Date.now(),newBuildReady:'new-1',
    document:{get hidden(){return hidden;},querySelector:()=>modal},sessionStorage:{getItem:key=>store[key]??null,setItem:(key,value)=>{store[key]=value;}},location:{reload(){reloads++;}}});
  vm.runInContext(fn('pageIsBusy')+'\n'+source.slice(source.indexOf('function openNewBuild('),source.indexOf('function checkNewBuild(')),context);
  modal={};context.openNewBuild();assert.equal(reloads,0,'a form is open');modal=null;
  context.studentWriteQueue.set('a',1);context.openNewBuild();assert.equal(reloads,0,'a save is running');context.studentWriteQueue.clear();
  hidden=false;context.openNewBuild();assert.equal(reloads,0,'someone just touched the page');
  hidden=true;context.openNewBuild();assert.equal(reloads,1);context.openNewBuild();assert.equal(reloads,1,'never a loop');
}
assert.doesNotMatch(source,/hour12:true|hour:'numeric'|12 AM|\? ?'am'/,'24 hour times only');
console.log('Message block, new page and 24 hour checks passed.');
