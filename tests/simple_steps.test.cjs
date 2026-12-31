'use strict';
// Owner, 29 Dec 2026: no separate date button, a later date beats one day
// permission, one day permission in bulk, and only STOP / SEND on the buttons.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\n}',start),line=source.indexOf('\n',start);assert.ok(start>=0,name);const one=source.slice(start,line);return one.trimEnd().endsWith('}')?one:source.slice(start,end+2);};
assert.doesNotMatch(source,/'STOPPED'|'SENT']|One day given|give-date-btn/);assert.match(source,/for\(const state of \['STOP','SEND'\]\)/);
assert.equal((source.match(/askNewDate\(student\)/g)||[]).length>=2,true,'a tap on WhatsApp or SMS opens the date box');assert.match(fn('createCell'),/ask\.textContent='Give new date'/);

const context=vm.createContext({Boolean,String,Number,JSON,Map,Array,indiaToday:()=>'2026-12-29',toIsoDate:value=>String(value||'').slice(0,10),pastDueTotal:s=>s.due,studentToleranceFor:()=>1000,effectivePermissionDate:s=>s.till||'',invalidateStudentMetrics(){},
  noCardWorkflowGroup:g=>g==='SSC KG',oneDayPermissionActiveOrDue:s=>!(s.till>='2026-12-29')});
vm.runInContext(['temporaryAuthorizationActive','oneDayPermissionActive','bulkOneDayStudents','applyWorkflowChangesToDashboard'].map(fn).join('\n'),context);
const day={eventKey:'ONE_DAY_PERMISSION|x',expiresOn:'2026-12-29',commitmentConfirmed:true},student=extra=>({due:5000,group:'SSC 1-5',admission:'1',oneDayPermissionAuthorization:day,temporaryAuthorizations:{ONE_DAY_PERMISSION:day},...extra});
assert.equal(context.oneDayPermissionActive(student({till:'2026-12-21'})),true);assert.equal(context.oneDayPermissionActive(student({till:'2027-01-04'})),false,'4 Jan is running, so the one day does not count');
const free={due:5000,group:'SSC 1-5',admission:'2'};
assert.equal(context.bulkOneDayStudents([free,student({till:'2026-12-21'}),{...free,till:'2027-01-04'},{...free,group:'SSC KG'}]).length,1,'only students without a running date');
const dashboard={groups:{'SSC 1-5':[free]}},result=context.applyWorkflowChangesToDashboard(dashboard,[{type:'oneDayBulk',group:'SSC 1-5',date:'2026-12-29',updatedAt:'2026-12-29T05:00:00Z',items:[{admission:'2',originalAction:'STOP',eventKey:'ONE_DAY_PERMISSION|SSC 1-5|2|2026-12-29|t'}]}]);
assert.equal(result.applied,1);assert.equal(context.oneDayPermissionActive(free),true);assert.equal(free.messageTasks[0].messageType,'ONE_DAY_COMMITMENT','the parent message is due');
assert.match(html,/id="bulkPermissionKind"[\s\S]{0,200}One day \(today only\)\. Message, no slip/);assert.match(source,/\['LINK_PAYMENTS','Online payments'\]/);
console.log('simple steps ok');
