'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const extract = name => {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf('\nfunction ', start + 10);
  assert.ok(start >= 0 && end > start, `${name} exists`);
  return source.slice(start, end);
};
const context = vm.createContext({oneDayPermissionActive:student=>student?.oneDay===true,
  String,
  pastDueTotal: student => Number(student.due || 0),
  permissionIsActive: student => Boolean(student.activePermission),
  biometricCardWorkEligible: () => true,
  permissionSlipPopulationEligible: () => true,
  inchargeActionNeeded: () => false,
  cardToCollectBackEligible: () => false,
  slipExpiredToCollect: () => false,
  parentMessageToday: () => false,
  parentMessageSentToday: () => false,
  permissionGivenTodayToMessage: () => false,
  todayWorkCategory: () => '',
});
vm.runInContext(`${extract('noCardWorkflowGroup')}\n${extract('specialGroupWorkCategory')}\n${extract('workQueueEligible')}\nthis.noCard=noCardWorkflowGroup;this.category=specialGroupWorkCategory;this.eligible=workQueueEligible`, context);

for (const group of ['SSC KG', 'EUROKIDS', 'Sri Gayatri School']) {
  assert.equal(context.noCard(group), true, `${group} uses the no-card fee-status workflow`);
}
assert.equal(context.noCard('Kakatiya School'), false, 'Kakatiya retains the standard card workflow');
assert.equal(context.noCard('SSC 1-5'), false, 'regular card-issue groups retain the standard card workflow');

const clear = {group: 'SSC KG', due: 0, activePermission: false};
const permitted = {group: 'EUROKIDS', due: 6000, activePermission: true};
const reviewNeeded = {group: 'Sri Gayatri School', due: 6000, activePermission: false};
for (const category of ['SPECIAL_NO_DUE', 'SPECIAL_WITH_PERMISSION', 'SPECIAL_NO_PERMISSION']) {
  const matches = [clear, permitted, reviewNeeded].filter(student => context.category(student, category));
  assert.equal(matches.length, 1, `${category} has one mutually exclusive fee-status cohort`);
}
assert.equal(context.eligible(clear, 'SPECIAL_NO_DUE'), true);
assert.equal(context.eligible(permitted, 'SPECIAL_WITH_PERMISSION'), true);
assert.equal(context.eligible(reviewNeeded, 'SPECIAL_NO_PERMISSION'), true);
assert.equal(context.eligible(clear, 'SPECIAL_WITH_PERMISSION'), false);
assert.equal(context.eligible(permitted, 'SPECIAL_NO_PERMISSION'), false);
const kakatiyaStudent = {group: 'Kakatiya School', due: 6000, activePermission: false};
assert.equal(context.eligible(kakatiyaStudent, 'BIOMETRIC_TO_ISSUE'), true, 'Kakatiya card queue remains available');
assert.equal(context.eligible(kakatiyaStudent, 'SPECIAL_NO_PERMISSION'), false, 'a stale special-school filter cannot leak Kakatiya rows into the no-card queue');
let selectedWork = 'SPECIAL_WITH_PERMISSION';
let messageTask = {due: true, workType: 'GIVEN_MESSAGE', key: 'GIVEN|2026-12-25|synthetic'};
const messageContext = vm.createContext({oneDayPermissionActive:student=>student?.oneDay===true,
  document: {getElementById: () => ({value: selectedWork})},
  parentMessageTask: () => messageTask,
});
vm.runInContext(`${extract('selectedStudentWorkType')}\nthis.selectedType=selectedStudentWorkType`, messageContext);
for (selectedWork of ['SPECIAL_NO_DUE', 'SPECIAL_WITH_PERMISSION', 'SPECIAL_NO_PERMISSION']) {
  assert.equal(messageContext.selectedType({group: 'SSC KG'}), 'GIVEN_MESSAGE', `${selectedWork} exposes the durable special-school parent-message task`);
}
messageTask = {...messageTask, due: false};
assert.equal(messageContext.selectedType({group: 'EUROKIDS'}), '', 'an old sent event is not presented as actionable in a special-school queue');
assert.match(source, /'PARENT_MESSAGES_SENT_TODAY'\]\.includes\(selectedWork\)\|\|selectedWork\.startsWith\('SPECIAL_'\)/, 'special-school action rows use the event-specific message controls');
assert.match(source, /const task=parentMessageTask\(student\),requested=/, 'special-school message text follows its saved permission or payment event');
console.log('SSC KG, EuroKids, Sri Gayatri, and Kakatiya local workflow-routing fixtures passed.');
