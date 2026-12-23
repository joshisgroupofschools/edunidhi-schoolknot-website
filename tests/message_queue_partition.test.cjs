'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const today = source.match(/function parentMessageToday\(student\)\{[^\n]+\}/)?.[0];
const sent = source.match(/function parentMessageSentToday\(student\)\{[^\n]+\}/)?.[0];
const queue = source.match(/function workQueueEligible\(student,category\)\{[^\n]+\}/)?.[0];
const count = source.match(/function todayMessageTarget\(total,pending\)\{[^\n]+\}/)?.[0];
assert.ok(today && sent && queue && count, 'message queue predicates and count helper exist');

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
assert.deepEqual(JSON.parse(JSON.stringify(context.target(3, remaining.length))), {target:3,completed:1,pending:2}, 'card headline totals reconcile remaining and sent messages');
assert.match(source, /Messages sent today \(\$\{messageSent\}\).*PARENT_MESSAGES_SENT_TODAY/, 'the completed message view is available separately');
assert.ok(source.includes('inchargeGivenCount:`${messageTarget.pending} remaining`'), 'the card count says how many remain');
assert.ok(source.includes('inchargeGivenShare:`${messageSent} sent today · ${messageTarget.target} due today'), 'the card separately shows how many were sent and the due-today total');
assert.match(html, /data-work-card="PARENT_MESSAGES_TODAY"/, 'the parent-message card opens the remaining queue');

console.log('Parent-message remaining/sent queue partition checks passed.');
