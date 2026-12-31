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
const task = source.match(/function messagesWaitFrom\(\)\{[^\n]+\}/)?.[0] + '\n' + source.match(/function parentMessageReasons\(student\)\{[\s\S]*?\n\}/)?.[0] + '\n' + source.match(/function parentMessageTask\(student\)\{[^\n]+\}/)?.[0] + '\n' + source.match(/function diaryLeftTask\(student\)\{[\s\S]*?\n\}/)?.[0] + '\n' + source.match(/function diaryWritten\(student,task\)\{[^\n]+\}/)?.[0] + '\n' + ['diaryNeeded', 'noSlipGroup'].map(name => source.match(new RegExp(`function ${name}\\([^\\n]+`))[0]).join('\n');
assert.ok(today && sent && queue && count && task, 'message queue predicates, task status, and count helper exist');

const context = vm.createContext({parentMessageTask: student => student.task, diaryWritten: student => Boolean(student.diary)});
vm.runInContext(`${today}; ${sent}; ${queue}; ${count}; this.pending=parentMessageToday; this.sentToday=parentMessageSentToday; this.matches=workQueueEligible; this.target=todayMessageTarget`, context);

const tasks = [
  {id:'remaining-1', task:{due:true,sent:false}},
  {id:'remaining-2', task:{due:true,sent:false}},
  {id:'diary-left', task:{due:true,sent:true}},
  {id:'message-left', diary:true, task:{due:true,sent:false}},
  {id:'both-done', diary:true, task:{due:true,sent:true}},
  {id:'not-due', task:{due:false,sent:false}},
];
vm.runInContext(`${source.match(/function matchesTodayWork\(student,selected\)\{[^\n]+\}/)[0]}; this.listed=matchesTodayWork`, context);
assert.deepEqual(tasks.filter(student => context.listed(student, 'PARENT_MESSAGES_TODAY')).map(student => student.id), ['remaining-1','remaining-2','diary-left','message-left','both-done'], 'finished students stay in the opened list, below the ones left');
const remaining = tasks.filter(student => context.matches(student, 'PARENT_MESSAGES_TODAY'));
const completed = tasks.filter(student => context.matches(student, 'PARENT_MESSAGES_SENT_TODAY'));
assert.deepEqual(remaining.map(student => student.id), ['remaining-1','remaining-2','diary-left','message-left'], 'a student stays until the message is sent and the diary is written');
assert.deepEqual(completed.map(student => student.id), ['both-done'], 'sent-today messages have a separate completed view');
assert.equal(remaining.length + completed.length, tasks.filter(student => student.task.due).length, 'remaining and sent partitions cover every task due today');
assert.equal(remaining.some(student => completed.includes(student)), false, 'remaining and sent queues do not overlap');
assert.deepEqual(JSON.parse(JSON.stringify(context.target(5, remaining.length, completed.length))), {target:5,completed:1,pending:4,sent:1,reconciled:true}, 'card headline totals reconcile remaining and sent messages');
assert.deepEqual(JSON.parse(JSON.stringify(context.target(18,7,11))), {target:18,completed:11,pending:7,sent:11,reconciled:true});
assert.deepEqual(JSON.parse(JSON.stringify(context.target(18,6,12))), {target:18,completed:12,pending:6,sent:12,reconciled:true}, 'marking one message sent updates both sides of the card count');
assert.match(source, /'Message sent and diary written'\} \(\$\{messageSent\}\).*PARENT_MESSAGES_SENT_TODAY/, 'the completed message view is available separately');
assert.ok(source.includes('inchargeGivenCount:count(messageTarget.pending)'), 'the card shows how many messages are left');
assert.match(source, /\$\{count\(messagesLeft\)\}\/\$\{count\(messageTotal\)\} messages yet to send\$\{diaryTotal\?`\\n\$\{count\(diariesLeft\)\}\/\$\{count\(diaryTotal\)\} diaries yet to write`/);
assert.match(html, /data-work-card="PARENT_MESSAGES_TODAY"/, 'the parent-message card opens the remaining queue');

let currentDay = '2026-12-23';
const taskContext = vm.createContext({oneDayAuthorization: student => student.oneDay || null,
  pastDueTotal: () => 100, studentToleranceFor: () => 0, oneDayPermissionActive: () => false, paymentReceivedInWorkWindow: () => false,
  toIsoDate: value => value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}` : String(value || ''),
  indiaToday: () => new Date(`${currentDay}T12:00:00`),
  permissionGivenToday: student => student.given === true && student.givenDay === currentDay, permissionGivenTodayMessageKey: student => student.givenKey || '',
  effectivePermissionDate: student => student.expiry || '', inchargeActionNeeded: student => student.action === true,
  permissionExpiringTomorrowWorkKey: student => student.tomorrowKey || '',
  indiaDateKey: value => value ? (value instanceof Date ? value.toISOString().slice(0,10) : String(value).slice(0,10)) : '',
});
Object.assign(taskContext, {latestPayment: student => student.last || null, MESSAGES_STAY_FROM: '2026-12-28', shortDayMonth: value => String(value).slice(5)});
vm.runInContext(`${task}; this.task=parentMessageTask`, taskContext);

// A message nobody sent stays the next day (owner, 30 Dec 2026).
{
  const label = (day, student) => { currentDay = day; return taskContext.task(student)?.label || ''; }, was = currentDay;
  const given = {permissionDate: '2027-01-04', expiry: '2027-01-04', permissionDateUpdatedAt: '2026-12-29T10:00:00Z'}, givenKey = 'GIVEN_MESSAGE|2027-01-04|2026-12-29T10:00:00Z';
  assert.equal(label('2026-12-30', given), 'Permission given 12-29');
  assert.equal(taskContext.task(given).key, givenKey, 'the same key as on the first day, so the server accepts the mark');
  assert.equal(label('2027-01-02', given), 'Permission given 12-29', 'it waits for the next days too');
  assert.equal(taskContext.task(given).category, 'PERMISSION_GIVEN_TODAY', 'counted in the Given recently box');
  assert.equal(label('2027-01-06', {...given, permissionDate: '2027-01-20', expiry: '2027-01-20'}), '', 'only the last seven days');
  assert.equal(label('2026-12-31', {...given, permissionGivenTodayMessageKey: givenKey, permissionGivenTodayMessageSentAt: '2026-12-30T10:00:00Z', diaryWrittenKey: givenKey, diaryWrittenAt: '2026-12-30T11:00:00Z'}), '', 'sent and diary written: gone the next day');
  const noDiary = {...given, permissionGivenTodayMessageKey: givenKey, permissionGivenTodayMessageSentAt: '2026-12-30T10:00:00Z'};
  assert.deepEqual([label('2026-12-31', noDiary), label('2027-01-02', noDiary), label('2027-01-02', {...noDiary, permissionDate: '', expiry: ''})], Array(3).fill('Message sent 12-30'), 'sent but no diary: stays until it is written, whatever happens to the date');
  assert.equal(taskContext.task(noDiary).sent, true);
  assert.equal(taskContext.task(noDiary).category, 'PERMISSION_GIVEN_TODAY');
  assert.deepEqual(['2027-01-06', '2027-01-07'].map(day => label(day, {...noDiary, permissionDate: '', expiry: ''})), ['Message sent 12-30', ''], 'a diary left also waits seven days');
  assert.equal(label('2027-01-02', {...noDiary, diaryWrittenKey: givenKey, diaryWrittenAt: '2027-01-02T05:00:00Z'}), 'Message sent 12-30', 'written today: shown as finished today');
  for (const group of ['SSC KG', 'EUROKIDS', 'Sri Gayatri School']) assert.equal(label('2026-12-31', {...noDiary, group}), '', `${group} writes no diary: sent is finished`);
  assert.equal(label('2026-12-31', {...noDiary, group: 'SSC 1-5'}), 'Message sent 12-30');
  const two = {...noDiary, partialPaymentMessageKey: 'R1|1|5', partialPaymentMessageSentAt: '2026-12-29T10:00:00Z'};
  assert.equal(label('2027-01-02', two), 'Message sent 12-30', 'only the last message needs a diary');
  assert.equal(label('2027-01-03', {...two, permissionDate: '', expiry: '', diaryWrittenKey: givenKey, diaryWrittenAt: '2027-01-02T05:00:00Z'}), '', 'and the older one does not come back');
  assert.equal(label('2027-01-08', {partialPaymentEventKey: 'R1|1|5', last: {date: '2026-12-31'}}), '', 'a payment older than 7 days is left out');
  assert.equal(label('2026-12-30', {...given, permissionGivenTodayMessageKey: givenKey, permissionGivenTodayMessageSentAt: '2026-12-30T10:00:00Z'}), 'Permission given 12-29', 'sent today: stays as finished');
  assert.equal(label('2026-12-31', {...given, partialPaymentMessageKey: 'x', partialPaymentMessageSentAt: '2026-12-30T10:00:00Z', diaryWrittenKey: 'x', diaryWrittenAt: '2026-12-30T10:00:00Z'}), '', 'a later message already told the parent');
  assert.equal(label('2026-12-30', {...given, permissionDateUpdatedAt: '2026-12-27T10:00:00Z'}), '', 'from before messages were marked');
  const ended = {permissionDate: '2026-12-30', expiry: '2026-12-30', permissionDateUpdatedAt: '2026-12-28T10:00:00Z'};
  assert.deepEqual(['2026-12-30', '2026-12-31', '2027-01-03'].map(day => label(day, ended)), ['Permission ends today', 'Permission ended yesterday', 'Permission ended 12-30']);
  assert.equal(taskContext.task(ended).category, 'PERMISSION_EXPIRED', 'counted in the Ended recently box');
  assert.deepEqual([label('2027-01-06', ended), label('2027-01-07', ended)], ['Permission ended 12-30', '']);
  assert.equal(label('2027-01-03', {...ended, slipCollectedMessageKey: '2026-12-30', slipCollectedMessageSentAt: '2026-12-31T10:00:00Z', diaryWrittenKey: '2026-12-30', diaryWrittenAt: '2026-12-31T10:00:00Z'}), '');
  assert.equal(label('2026-12-30', {expiry: '2026-12-20'}), '', 'very old dates do not flood the list');
  currentDay = was;
}
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23',permissionGivenTodayMessageKey:'GIVEN|2026-12-23'}), null, 'a message sent before today is not asked for again');
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23'}).due, true, 'an unsent message remains in today’s actionable queue');
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23',permissionGivenTodayMessageKey:'GIVEN|2026-12-23',permissionGivenTodayMessageSentAt:'2026-12-23T09:00:00Z'}).due, true, 'a message sent today appears in the completed-today view');
assert.equal(taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-23',permissionGivenTodayMessageKey:'GIVEN|2026-12-23',permissionGivenTodayMessageSentAt:'2026-12-22T09:00:00Z'}), null, 'a message sent before today does not appear in today’s sent view');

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

const expiredTask = taskContext.task({action:true,expiry:'2026-12-23'});
assert.equal(expiredTask.category,'PERMISSION_EXPIRED');
assert.equal(expiredTask.due,true);
assert.equal(taskContext.task({expiry:'2026-12-22'}), null, 'only a permission that ended yesterday is messaged');
const collisionTask = taskContext.task({given:true,givenDay:currentDay,givenKey:'GIVEN|2026-12-24|collision',action:true,expiry:'2026-12-22',tomorrowKey:'EXPIRY|2026-12-25'});
assert.equal(collisionTask.category,'PERMISSION_GIVEN_TODAY', 'a permission issued today takes priority over expired and tomorrow-expiry reminders');
assert.equal(collisionTask.workType,'GIVEN_MESSAGE', 'a student receives one deterministic message category');
assert.equal(taskContext.task({expiry:'2026-12-25',expiringTomorrowMessageKey:'2026-12-25',expiringTomorrowMessageSentAt:'2026-12-23T10:00:00+05:30'}), null, 'a message already sent before today is not asked for again');
const tomorrowTask = taskContext.task({expiry:'2026-12-25'});
assert.equal(tomorrowTask.category,'PERMISSION_EXPIRING_TOMORROW');
assert.equal(tomorrowTask.workType,'MESSAGE');
assert.equal(tomorrowTask.key,'2026-12-25');

// One message per parent, in the agreed order.
Object.assign(taskContext,{oneDayPermissionActive:s=>Boolean(s.oneDay),paymentReceivedInWorkWindow:s=>Boolean(s.paid),pastDueTotal:s=>s.due??100});
const all={oneDay:true,oneDayPermissionAuthorization:{eventKey:'ONE|1'},paid:true,work7DayPaymentKey:'R1|1|5',given:true,givenDay:currentDay,givenKey:'GIVEN|x',expiry:'2026-12-25'};
assert.equal(taskContext.task(all).messageType,'ONE_DAY_COMMITMENT','one day permission comes first');
assert.equal(taskContext.task({...all,oneDay:false}).category,'PARTIAL_PAYMENT_RECEIVED','then a payment in the last 7 days');
assert.equal(taskContext.task({...all,oneDay:false,paid:false}).category,'PERMISSION_GIVEN_TODAY','then permission given today');
assert.equal(taskContext.task({oneDay:true,oneDayPermissionAuthorization:{eventKey:'ONE|1'},expiry:'2026-12-25'}).messageType,'ONE_DAY_COMMITMENT','ending tomorrow is not counted under one day permission');
assert.equal(taskContext.task({...all,due:0}),null,'nothing left to pay: no message');
const paidSent={paid:true,work7DayPaymentKey:'R1|1|5',partialPaymentMessageKey:'R1|1|5',expiry:'2026-12-25'};
assert.equal(taskContext.task({...paidSent,partialPaymentMessageSentAt:`${currentDay}T10:00:00+05:30`}).sent,true,'one message per parent per day');
assert.equal(taskContext.task({...paidSent,partialPaymentMessageSentAt:'2026-12-22T10:00:00+05:30'}).category,'PERMISSION_EXPIRING_TOMORROW','a later day can bring the next reason');
assert.ok(!source.includes('From before'), 'older messages sit in the same boxes');
console.log('Parent-message remaining/sent queue partition checks passed.');
