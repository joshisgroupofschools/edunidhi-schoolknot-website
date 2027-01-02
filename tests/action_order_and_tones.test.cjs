'use strict';
// The Action list opens with the most urgent first, one colour means one thing,
// and each number on a card opens exactly its own students.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const cut=name=>{const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);return source.slice(start,start+source.slice(start).search(/\n(?=function |\/\/|const |let )/));};
const c=vm.createContext({Date,Math,parseDate:t=>t?new Date(t):null,Boolean,pastDueTotal:s=>s.clear?0:100,studentToleranceFor:()=>0,oneDayPermissionActive:s=>Boolean(s.one),actionDecision:s=>s.one?'ONE_DAY':s.d||'',effectivePermissionDate:s=>s.till||'',indiaToday:()=>new Date(2026,11,30),toIsoDate:d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,noCardView:()=>false,sortState:{key:'dueTillDate',descending:true}});
c.inchargeActionNeeded=s=>!s.clear&&(Boolean(s.d)||Boolean(s.one)||Boolean(s.list));vm.runInContext(`const PRAYER_DAYS=2;let prayerFromDay='',prayerFromIso='';${source.match(/const YEARLY_HOLIDAYS=[^\n]+/)[0]}\n${source.match(/const DATED_HOLIDAYS=[^\n]+/)[0]}`,c);vm.runInContext(['schoolHoliday','lastSchoolDay','prayerFrom','stopTillPrayer','actionGroup','permissionTone','actionRank','actionOrder','sortForWork'].map(cut).join('\n'),c);
assert.deepEqual([{d:'SEND',must:1},{d:'SEND'},{d:'STOP'},{},{one:1}].map(c.actionRank),[4,4,3,3,1],'one SEND group, then stop, one day');
const tone=c.permissionTone;
assert.equal(tone({till:'2027-01-01'}),'tone-running');assert.equal(tone({till:'2026-12-31'}),'tone-ending');assert.equal(tone({till:'2026-12-30'}),'tone-ending');
assert.equal(tone({till:'2026-12-29',d:'STOP'}),'tone-ended');assert.equal(tone({till:'2026-12-20'}),'tone-stop');assert.equal(tone({d:'STOP'}),'tone-stop');
assert.equal(tone({d:'SEND',till:'2026-12-29'}),'tone-send');assert.equal(tone({d:'SEND',must:1}),'tone-send');assert.equal(tone({one:1,till:'2026-12-01'}),'tone-one-day');assert.equal(tone({clear:1}),'');
for(const name of ['running','ending','one-day','ended','stop','send'])assert.match(html,new RegExp(`\\.tone-${name}\\{--tone:`));
// Today is 30 Dec: ended on 28 or 29 Dec is STOP TILL PRAYER, 27 Dec is STOP again.
assert.deepEqual(['2026-12-30','2026-12-29','2026-12-28','2026-12-27',''].map(till=>c.stopTillPrayer({d:'STOP',till})),[false,true,true,false,false]);
// Sundays and holidays are not counted.
const wed=c.indiaToday,on=(y,m,d)=>{c.indiaToday=()=>new Date(y,m-1,d);return [...c.prayerFrom()].join('');};
assert.deepEqual([on(2027,1,2),on(2027,1,3),on(2027,1,4),on(2027,1,5),on(2027,1,16)],['2026-12-31','2027-01-01','2027-01-01','2027-01-02','2027-01-12'],'Monday still has Friday; Sankranti is skipped');c.indiaToday=wed;
assert.deepEqual([{d:'SEND'},{one:1},{clear:1},{}].map(s=>c.stopTillPrayer({...s,till:'2026-12-29'})),[false,false,false,false],'SEND and One day stay, and only the Action list has it');
assert.equal(c.stopTillPrayer({list:1,till:'2026-12-29'}),true);assert.equal(c.actionGroup({d:'STOP',till:'2026-12-28'}),'PRAYER');assert.equal(c.actionRank({d:'STOP',till:'2026-12-28'}),2);assert.equal(tone({d:'STOP',till:'2026-12-28'}),'tone-ended');
assert.match(source,/STOP:student=>!\['SEND','ONE_DAY','PRAYER'\]\.includes\(actionGroup\(student\)\)/);assert.match(source,/\['PRAYER','STOP TILL PRAYER'\]/,'the shared list has its own heading');
c.sortForWork('TODAY_ACTION_LIST','ALL');assert.equal(c.sortState.key,'permissionDate');c.sortForWork('COLLECT_BACK_CARD','TODAY_ACTION_LIST');assert.equal(c.sortState.key,'dueTillDate');
assert.match(source,/match:student=>opened\.has\(studentRevisionKey\(student\)\)\?matchesTodayWork\(student,category\):workQueueEligible/,'a marked student stays in the opened list');
assert.doesNotMatch(source+html,/must[ -]?send/i,'MUST SEND and SEND are one group');
console.log('Action order, colours and card buttons passed.');
// The whole row takes the colour, not only the Permission cell.
assert.match(fs.readFileSync('app.js','utf8'),/if\(tone\)tr\.classList\.add\(tone\)/);assert.match(html,/tr\[class\*="tone-"\]>td\{background:var\(--tone\)/);
// Inside each group the permission that ended first is on top; no date is last.
const people=[{n:'one',one:1,till:'2026-12-01'},{n:'stopNone',d:'STOP'},{n:'stopNew',d:'STOP',till:'2026-12-29'},{n:'stopOld',d:'STOP',till:'2026-12-10'},{n:'send',d:'SEND',till:'2026-11-01'},{n:'mustNew',d:'SEND',must:1,till:'2026-12-20'},{n:'mustOld',d:'SEND',must:1,till:'2026-12-07'}];
assert.deepEqual(people.sort((a,b)=>c.actionOrder(b)-c.actionOrder(a)).map(p=>p.n),['send','mustOld','mustNew','stopOld','stopNone','stopNew','one']);
