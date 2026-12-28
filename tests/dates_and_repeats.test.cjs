'use strict';
// Owner, 29 Dec 2026: the right date beside a one day permission, one line per
// permission in the record, "Ending today", and three days of login times.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const context=vm.createContext({Map,Date,String,indiaDateKey:value=>String(value).slice(0,10),toIsoDate:value=>String(value||'').slice(0,10),permissionEvents:student=>student.events,parentMessageTask:student=>student.task,oneDayAuthorization:student=>student.oneDay,
  pastDueTotal:student=>student.due,studentToleranceFor:()=>1000,oneDayPermissionActive:student=>Boolean(student.oneDayNow),effectivePermissionDate:student=>student.till||'',dayFromToday:()=>'2026-12-29'});
vm.runInContext([fn('permissionLines'),fn('messageTillDate'),fn('permissionEndsToday')].join('\n'),context);
const plain=value=>JSON.parse(JSON.stringify(value)),event=(at,till,more={})=>({changedAt:at,permissionDate:till,type:'PERMISSION',givenBy:'',due:null,months:'',...more});
const events=[event('2026-12-07T07:26:30Z','2026-12-10'),event('2026-12-07T07:26:00Z','2026-12-10',{givenBy:'Management',due:0,months:'December'}),event('2026-12-07T07:11:00Z','2026-12-10'),event('2026-12-07T07:00:00Z','2026-12-12'),event('2026-12-01T07:00:00Z','2026-12-10')];
const lines=plain(context.permissionLines({events}));
assert.deepEqual(lines.map(item=>[item.changedAt.slice(0,16),item.permissionDate]),[['2026-12-07T07:26','2026-12-10'],['2026-12-07T07:00','2026-12-12'],['2026-12-01T07:00','2026-12-10']],'same given day and same date: once');
assert.equal(lines[0].givenBy,'Management');assert.equal(lines[0].due,0,'what another save recorded is kept');assert.equal(events[0].givenBy,'','the saved records are not changed');
const removed=[event('2026-12-07T09:00:00Z','2026-12-10'),event('2026-12-07T07:00:00Z','2026-12-10',{removedAt:'2026-12-07T08:00:00Z'})];
assert.equal(plain(context.permissionLines({events:removed})).length,1);assert.equal(plain(context.permissionLines({events:removed}))[0].removedAt,undefined,'given again after it was removed');
assert.equal(plain(context.permissionLines({events:[event('2026-12-07T09:00:00Z','',{type:'REMOVED'}),removed[1]]})).length,2);
assert.equal(context.messageTillDate({task:{messageType:'ONE_DAY_FOLLOW_UP'},oneDay:{expiresOn:'2026-12-28'},till:'2026-12-17'}),'2026-12-28');
assert.equal(context.messageTillDate({task:{messageType:'PERMISSION_EXPIRED'},oneDay:{expiresOn:'2026-12-28'}}),'');
assert.match(fn('createCell'),/formatPermissionDisplayDate\(messageTillDate\(student\)\|\|iso\)/);
assert.deepEqual([{due:5000,till:'2026-12-29'},{due:5000,oneDayNow:1},{due:500,till:'2026-12-29'},{due:5000,till:'2026-12-30'}].map(context.permissionEndsToday),[true,true,false,false]);
assert.match(fn('renderPermissionActions'),/\['Ended yesterday','PERMISSION_EXPIRED'\],\['Ending today','ENDING_TODAY'\],\['Ending tomorrow'/);
assert.match(fn('loginAuditTable'),/\['Today','Yesterday'\]/);assert.doesNotMatch(html,/last 7 days\./);
assert.doesNotMatch(source,/Fee details not given/);
console.log('dates and repeats ok');
