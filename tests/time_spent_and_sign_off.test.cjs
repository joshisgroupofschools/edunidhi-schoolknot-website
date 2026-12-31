'use strict';
// Sign off after 30 minutes without use, with a question first; time in use only.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n'),page=fs.readFileSync('index.html','utf8');
const cut=name=>{const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);const line=source.slice(start,source.indexOf('\n',start));return line.endsWith('}')?line:source.slice(start,source.indexOf('\n}',start)+2);};
assert.match(page,/id="idleModal"[\s\S]*Are you there\?/);assert.match(page,/id="idleStay"/);
assert.match(source,/IDLE_END=30\*60000/);assert.match(source,/IDLE_ASK=28\*60000/);
// A reload keeps the clock of the last touch.
assert.match(source,/sessionToken&&expiresAt>Date\.now\(\)\)\{lastActiveAt=savedActiveAt\(\);loginBootstrap/);
const store={};let now=Date.parse('2026-12-30T06:00:00Z');class Clock extends Date{constructor(...a){a.length?super(...a):super(now);}static now(){return now;}}
const box=vm.createContext({Date:Clock,Math,JSON,Object,String,Array,Uint8Array,navigator:{userAgent:'iPhone'},crypto:{getRandomValues:list=>list.fill(11)},document:{hidden:false},localStorage:{getItem:key=>store[key]??null,setItem:(key,value)=>{store[key]=value;}},
  signedToken:()=>'x',signedGroup:()=>'SSC KG',indiaTodayKey:()=>new Date(now+19800000).toISOString().slice(0,10)});
vm.runInContext(`let spentMemory=null,spentBreak=false,lastActiveAt=${now};const IDLE_END=1800000;\n${['spentBook','saveSpentBook','countTimeSpent','timeSpentToSend','withOwnTime'].map(cut).join('\n')}`,box);
const step=(ms,touch=true)=>{now+=ms;vm.runInContext(`${touch?'lastActiveAt=Date.now();':''}countTimeSpent();`,box);},total=()=>Object.values(JSON.parse(store.edunidhi_time_spent).days).reduce((sum,item)=>sum+item.ms,0);
step(0);for(let i=0;i<4;i++)step(15000);assert.equal(total(),60000);
for(let i=0;i<40;i++)step(15000,false);assert.equal(total(),60000,'nothing is added before the next touch');
step(15000);assert.equal(total(),60000+615000,'reading or calling for ten minutes is work');
box.document.hidden=true;step(120000);assert.equal(total(),795000,'a page behind another window still counts from touch to touch');box.document.hidden=false;
step(1800001);assert.equal(total(),795000,'a break longer than 30 minutes is left out');
vm.runInContext('spentBreak=true;',box);step(600000);assert.equal(total(),795000,'the time between a sign off and the next sign in is not work');
let waiting=vm.runInContext('timeSpentToSend()',box);assert.equal(waiting.length,1);assert.equal(waiting[0].payload.seconds,'795');assert.equal(waiting[0].payload.kind,'PHONE');assert.match(waiting[0].payload.device,/^[a-z0-9]{6}$/);
waiting[0].saved();assert.equal(vm.runInContext('timeSpentToSend()',box).length,0,'a saved total is not sent again');
// The table opens without waiting for the sending, and still shows this device's own time once.
assert.doesNotMatch(cut('openLoginAudit'),/await[^;]*timeSpent/);
let rows=vm.runInContext('withOwnTime([])',box);assert.equal(rows.length,1);assert.equal(rows[0].seconds,795);
box.saved=[{day:rows[0].day,device:rows[0].device,group:'SSC KG',kind:'PHONE',seconds:100,first:1,last:2},{day:rows[0].day,device:'other1',group:'SSC KG',kind:'PHONE',seconds:50,first:1,last:2}];
assert.deepEqual(Array.from(vm.runInContext('withOwnTime(saved)',box),item=>item.seconds),[795,50]);
// The program is the last thing in the page, so every window exists when it starts.
assert.match(page.replace(/\r/g,''),/<script src="app\.js\?v=[\w-]+"><\/script>\n<\/body>/);
console.log('Time spent and sign off checks passed.');
