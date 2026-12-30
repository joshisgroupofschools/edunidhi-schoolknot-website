'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const line=name=>{const found=source.match(new RegExp(`^(?:async )?function ${name}\\([^\\n]*`,'m'));assert.ok(found,name);return found[0];};
const block=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0,name);return source.slice(start,end);};

// Every login must have an option for every card, or the open list closes by
// itself after each save.
const counts=block('renderPermissionActions');
for(const card of html.match(/data-work-card="[A-Z_]+"/g).map(text=>text.slice(16,-1)))assert.ok(new RegExp(`(standardOptions|messageOptions)=\\[[\\s\\S]*'${card}'`).test(counts),`${card} can stay selected`);
assert.match(counts,/\.\.\.standardOptions,\.\.\.messageOptions/,'the KG, Eurokids and Sri Gayatri lists can stay selected too');

// STOP or SEND counts only when staff chose it after the permission ended.
let today='2027-01-21';
const context=vm.createContext({noCardWorkflowGroup:()=>false,indiaToday:()=>today,oneDayPermissionActive:s=>Boolean(s.oneDay),indiaDateKey:v=>String(v||'').slice(0,10),effectivePermissionDate:s=>s.expiry||'',toIsoDate:v=>String(v||'').slice(0,10),parseDate:v=>v?new Date(v):null,bulkPermissionSlipKey:s=>s.bulk||'',noPaymentSincePermission:s=>s.unpaid!==false,currentYearPaymentWorkKey:s=>s.pay||'',invalidateStudentMetrics(){},inchargeActionNeeded:s=>!s.covered});
vm.runInContext(`${source.match(/^const SEND_STAYS_FROM=.*$/m)[0]}
${line('sendStands')}
${line('actionDecision')}\n${line('dateGivenAfterPart')}\n${line('permissionSlipKey')}\n${block('applyWorkflowChangesToDashboard')}\nthis.api={actionDecision,permissionSlipKey,apply:applyWorkflowChangesToDashboard}`,context);
const decide=context.api.actionDecision;
assert.equal(decide({manualActionState:'STOP',expiry:'2026-12-20'}),'STOP','no permission means STOP');
assert.equal(decide({manualActionState:'SEND',manualActionUpdatedAt:'2027-01-10',expiry:'2027-01-20'}),'STOP','a SEND given before a newer permission ended is over');
assert.equal(decide({manualActionState:'SEND',manualActionUpdatedAt:'2027-01-21',expiry:'2027-01-20'}),'SEND');
assert.equal(decide({manualActionState:'STOP',manualActionUpdatedAt:'2026-12-21'}),'STOP','a student with no date can be decided');
assert.equal(decide({oneDay:true,manualActionState:'STOP',manualActionUpdatedAt:'2026-12-21'}),'ONE_DAY');

assert.equal(decide({manualActionState:'SEND',manualActionUpdatedAt:'2027-01-02',expiry:'2026-12-10'}),'SEND','SEND stays every day until staff change it');
assert.equal(decide({manualActionState:'SEND',manualActionUpdatedAt:'2027-01-02'}),'SEND','also with no date');
assert.equal(decide({manualActionState:'SEND',manualActionUpdatedAt:'2026-12-27',expiry:'2026-12-10'}),'STOP','a one day SEND from before the rule does not come back');
today='2026-12-29';

// Collecting a card on another phone must not look like a STOP choice here.
const student={admission:'1',group:'SSC 1-5',manualActionState:'STOP',expiry:'2026-12-20'};
const dashboard={groups:{'SSC 1-5':[student]}};
context.api.apply(dashboard,[{type:'actionState',admission:'1',group:'SSC 1-5',state:'STOP',cardStatus:'COLLECTED',updatedAt:'2026-12-27'}]);
assert.equal(student.cardStatus,'COLLECTED');assert.equal(decide(student),'STOP');
assert.equal(decide({manualActionState:'STOP',covered:true}),'','a student with permission is not stopped');
context.api.apply(dashboard,[{type:'actionState',admission:'1',group:'SSC 1-5',state:'SEND',updatedAt:'2026-12-29'}]);
assert.equal(decide(student),'SEND');
student.permissionWorkIssuedPaymentKey='SLIP|2026-12-30';
context.api.apply(dashboard,[{type:'workIssued',admission:'1',group:'SSC 1-5',workType:'CARD',paymentKey:'CARD_ELIGIBLE',cardStatus:'ISSUED'}]);
assert.equal(student.permissionWorkIssuedPaymentKey,'SLIP|2026-12-30','issuing a card leaves the slip record alone');

// A slip stays issued until there is a new date or a new payment.
const slip=context.api.permissionSlipKey,given={expiry:'2026-12-30',permissionHistory:[{permissionDate:'2026-12-30',changedAt:'2026-12-01T05:00:00Z'}]};
assert.equal(slip(given),'NO_PAYMENT|2026-12-30|2026-12-01');
assert.notEqual(slip({...given,expiry:'2027-01-05',permissionHistory:[{permissionDate:'2027-01-05',changedAt:'2026-12-27T05:00:00Z'}]}),slip(given),'a new date needs a new slip');
assert.equal(slip({...given,partialPaymentEventKey:'R1'}),'SLIP|2026-12-30|R1','a new part payment needs a new slip');
assert.equal(slip({expiry:'2026-12-30'}),'SLIP|2026-12-30','an automatic date can also be issued');

// Only the agreed buttons, and no Must Hold Card button in the lists.
const buttons=block('buildWorkActions');
assert.doesNotMatch(buttons,/Must hold/i);
for(const label of ['Mark card issued','Mark collected','Mark issued','Mark sent','Mark diary','One day','WhatsApp','SMS','Message sent','Ledger'])assert.ok(buttons.includes(`'${label}'`),label);
assert.doesNotMatch(buttons,/Action taken/);
assert.match(counts,/messageParts\[messageTask\.category\]\+\+/,'the message break-up counts the same messages as the total');
assert.match(html,/id="messageBreakup"/);
console.log('Simple work lists passed: selection survives saves, staff choices, slips and buttons.');
