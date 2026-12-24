'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const today = source.match(/function parentMessageToday\(student\)\{[^\n]+\}/)?.[0];
const sent = source.match(/function parentMessageSentToday\(student\)\{[^\n]+\}/)?.[0];
const queue = source.match(/function workQueueEligible\(student,category\)\{[^\n]+\}/)?.[0];
const count = source.match(/function todayMessageTarget\(total,pending,sent\)\{[^\n]+\}/)?.[0];
const task = source.match(/function parentMessageTask\(student\)\{[^\n]+\}/)?.[0];
assert.ok(today && sent && queue && count && task, 'message queue predicates, task status, and count helper exist');

const context = vm.createContext({parentMessageTask: student => student.task});
vm.runInContext(`${today}; ${sent}; ${queue}; ${count}; this.pending=parentMessageToday; this.sentToday=parentMessageSentToday; this.matches=workQueueEligible; this.target=todayMessageTarget`, context);

const tasks = [
  {id:'remaining-1', task:{due:true,sent:false}},
  {id:'remaining-2', task:{due:true,sent:false}},
  {id:'sent-1', task:{due:true,sent:true}},
  {id:'not-due', task:{due:false,sent:false}},
];
const remaining = tasks.filter(student => context.matches(student, 'PARENT_MESSAGES_TODAY'));
const completed = tasks.filter(student => context.matches(student, 'PARENT_MESSAGES_SENT_TODAY'));
assert.deepEqual(remaining.map(student => student.id), ['remaining-1','remaining-2'], 'remaining count and click-through include only unsent messages due today');
assert.deepEqual(completed.map(student => student.id), ['sent-1'], 'sent-today messages have a separate completed view');
assert.equal(remaining.length + completed.length, tasks.filter(student => student.task.due).length, 'remaining and sent partitions cover every task due today');
assert.equal(remaining.some(student => completed.includes(student)), false, 'remaining and sent queues do not overlap');
assert.deepEqual(JSON.parse(JSON.stringify(context.target(3, remaining.length, completed.length))), {target:3,completed:1,pending:2,sent:1,reconciled:true}, 'card headline totals reconcile remaining and sent messages');
assert.deepEqual(JSON.parse(JSON.stringify(context.target(18,7,11))), {target:18,completed:11,pending:7,sent:11,reconciled:true});
assert.deepEqual(JSON.parse(JSON.stringify(context.target(18,6,12))), {target:18,completed:12,pending:6,sent:12,reconciled:true}, 'marking one message sent updates both sides of the card count');
assert.match(source, /Messages sent today \(\$\{messageSent\}\).*PARENT_MESSAGES_SENT_TODAY/, 'the completed message view is available separately');
assert.ok(source.includes('inchargeGivenCount:`${messageTarget.pending} remaining`'), 'the card count says how many remain');
assert.ok(source.includes('inchargeGivenShare:`${messageSent} sent today · ${messageTarget.target} due today'), 'the card separately shows how many were sent and the due-today total');
assert.match(html, /data-work-card="PARENT_MESSAGES_TODAY"/, 'the parent-message card opens the remaining queue');

let currentDay = '2026-12-23';
const taskContext = vm.createContext({
  toIsoDate: value => value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}` : String(value || ''),
  indiaToday: () => new Date(`${currentDay}T12:00:00`),
  permissionGivenToday: student => student.given === true && student.givenDay === currentDay, permissionGivenTodayMessageKey: student => student.givenKey || '',
  effectivePermissionDate: student => student.expiry || '', inchargeActionNeeded: student => student.action === true,
  permissionExpiringTomorrowWorkKey: student => student.tomorrowKey || '',
  indiaDateKey: value => value ? (value instanceof Date ? value.toISOString().slice(0,10) : String(value).slice(0,10)) : '',
});
vm.runInContext(`${task}; this.task=parentMessageTask`, taskContext);
const oldSentWithoutTimestamp = taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23',permissionGivenTodayMessageKey:'GIVEN|2026-12-23'});
assert.equal(oldSentWithoutTimestamp.sent, true, 'a saved message key still records that a message was sent');
assert.equal(oldSentWithoutTimestamp.due, false, 'without a saved send time, an old sent message is not falsely counted as sent today');
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23'}).due, true, 'an unsent message remains in today’s actionable queue');
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23',permissionGivenTodayMessageKey:'GIVEN|2026-12-23',permissionGivenTodayMessageSentAt:'2026-12-23T09:00:00Z'}).due, true, 'a message sent today appears in the completed-today view');
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23',permissionGivenTodayMessageKey:'GIVEN|2026-12-23',permissionGivenTodayMessageSentAt:'2026-12-22T09:00:00Z'}).due, false, 'a message sent before today does not appear in today’s sent view');

const reconstructed = Array.from({length:18}, (_, index) => ({
  given:true, givenDay:currentDay, givenKey:`GIVEN|${currentDay}|${index}`, permissionGivenTodayMessageKey:index < 11 ? `GIVEN|${currentDay}|${index}` : '',
  permissionGivenTodayMessageSentAt:index < 11 ? `${currentDay}T10:00:00+05:30` : '',
}));
const countToday = () => ({
  remaining: reconstructed.filter(student => {const task=taskContext.task(student);return task?.due&&!task.sent;}).length,
  sent: reconstructed.filter(student => {const task=taskContext.task(student);return task?.due&&task.sent;}).length,
});
assert.deepEqual(countToday(), {remaining:7,sent:11});
reconstructed[11].permissionGivenTodayMessageKey = reconstructed[11].givenKey;
reconstructed[11].permissionGivenTodayMessageSentAt = `${currentDay}T11:00:00+05:30`;
assert.deepEqual(countToday(), {remaining:6,sent:12}, 'reloaded client state retains the new sent marker');
currentDay = '2026-12-24';
assert.deepEqual(countToday(), {remaining:0,sent:0}, 'yesterday’s sends are not counted in today’s message totals');

const expiredTask = taskContext.task({action:true,expiry:'2026-12-22'});
assert.equal(expiredTask.category,'PERMISSION_EXPIRED');
assert.equal(expiredTask.due,true);
const collisionTask = taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-24|collision',action:true,expiry:'2026-12-22',tomorrowKey:'EXPIRY|2026-12-25'});
assert.equal(collisionTask.category,'PERMISSION_GIVEN_TODAY', 'a permission issued today takes priority over expired and tomorrow-expiry reminders');
assert.equal(collisionTask.workType,'GIVEN_MESSAGE', 'a student receives one deterministic message category');
const tomorrowTask = taskContext.task({tomorrowKey:'EXPIRY|2026-12-25',expiringTomorrowMessageKey:'EXPIRY|2026-12-25',expiringTomorrowMessageSentAt:'2026-12-23T10:00:00+05:30'});
assert.equal(tomorrowTask.due,false, 'a message sent yesterday for tomorrow’s expiry does not count in today’s remaining or sent total');
assert.deepEqual(JSON.parse(JSON.stringify(taskContext.task({tomorrowKey:'EXPIRY|2026-12-25'}))), {category:'PERMISSION_EXPIRING_TOMORROW',workType:'MESSAGE',key:'EXPIRY|2026-12-25',sent:false,due:true,messageType:'PERMISSION_EXPIRY'});

console.log('Parent-message remaining/sent queue partition checks passed.');
