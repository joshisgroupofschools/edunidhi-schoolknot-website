'use strict';
// The Action list opens with the most urgent first, one colour means one thing,
// and each number on a card opens exactly its own students.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const cut=name=>{const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);return source.slice(start,start+source.slice(start).search(/\n(?=function |\/\/|const |let )/));};
const c=vm.createContext({Date,Boolean,pastDueTotal:s=>s.clear?0:100,studentToleranceFor:()=>0,oneDayPermissionActive:s=>Boolean(s.one),actionDecision:s=>s.one?'ONE_DAY':s.d||'',boldInSendList:s=>Boolean(s.must),effectivePermissionDate:s=>s.till||'',indiaToday:()=>new Date(2026,11,30),toIsoDate:d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,noCardView:()=>false,sortState:{key:'dueTillDate',descending:true}});
vm.runInContext(['permissionTone','actionRank','sortForWork'].map(cut).join('\n'),c);
assert.deepEqual([{d:'SEND',must:1},{d:'SEND'},{d:'STOP'},{},{one:1}].map(c.actionRank),[4,3,2,2,1],'must send, send, stop, one day');
const tone=c.permissionTone;
assert.equal(tone({till:'2027-01-01'}),'tone-running');assert.equal(tone({till:'2026-12-31'}),'tone-ending');assert.equal(tone({till:'2026-12-30'}),'tone-ending');
assert.equal(tone({till:'2026-12-29',d:'STOP'}),'tone-ended');assert.equal(tone({till:'2026-12-20'}),'tone-stop');assert.equal(tone({d:'STOP'}),'tone-stop');
assert.equal(tone({d:'SEND',till:'2026-12-29'}),'tone-send');assert.equal(tone({d:'SEND',must:1}),'tone-must-send');assert.equal(tone({one:1,till:'2026-12-01'}),'tone-one-day');assert.equal(tone({clear:1}),'');
for(const name of ['running','ending','one-day','ended','stop','send','must-send'])assert.match(html,new RegExp(`\\.tone-${name}\\{--tone:`));
c.sortForWork('TODAY_ACTION_LIST','ALL');assert.equal(c.sortState.key,'permissionDate');c.sortForWork('COLLECT_BACK_CARD','TODAY_ACTION_LIST');assert.equal(c.sortState.key,'dueTillDate');
assert.match(source,/match:student=>workQueueEligible\(student,category\)&&\(opened\.has/,'a marked student stays in the opened list');
console.log('Action order, colours and card buttons passed.');
// The whole row takes the colour, not only the Permission cell.
assert.match(fs.readFileSync('app.js','utf8'),/if\(tone\)tr\.classList\.add\(tone\)/);assert.match(html,/tr\[class\*="tone-"\]>td\{background:var\(--tone\)/);
