'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const names = [
  'cardWasPreviouslyIssued','cardAlreadyIssued','biometricCardWorkEligible','biometricCardToIssue','permissionSlipEligible',
  'noSlipGroup','noSlipView','slipWorkEligible','permissionToIssueToday','permissionSlipKey','permissionSlipPopulationEligible','inchargeActionNeeded',
  'cardToCollectBackEligible','cardToCollectBack','workQueueEligible','inchargeWorkStudents','matchesTodayWork','todayActionType',
];
const definitions = names.map(name => {
  const match = source.match(new RegExp(`function ${name}\\([^\\n]+`));
  assert.ok(match, `production function ${name} exists`);
  return match[0];
}).join('\n');
const context = vm.createContext({
  pastDueTotal: student => student.due,
  studentToleranceFor: student => student.tolerance,
  bulkPermissionSlipKey: student => student.bulkKey || '',
  hasValidCurrentPermission: student => Boolean(student.currentPermission),
  paidPermissionWorkEligible: student => Boolean(student.paidSlip),
  permissionNoPaymentWorkKey: student => student.noPaymentSlipKey || '',
  currentYearPaymentWorkKey: student => student.paymentKey || '',
  parseDate: value => value ? new Date(value) : null, indiaDateKey: value => String(value || '').slice(0, 10),
  permissionIsActive: student => Boolean(student.activePermission),
  effectivePermissionDate: student => student.permissionDate || (student.activePermission ? '2026-12-30' : '2026-12-01'),
  toIsoDate: value => value instanceof Date ? '2026-12-22' : String(value || ''),
  indiaToday: () => new Date('2026-12-22T12:00:00+05:30'),
  studentTier: student => student.paidSlip ? 'PERMISSION_SLIP' : student.tier || (['SEND','STOP'].includes(student.action) ? student.action : 'STOP'),
  noPaymentSincePermission: () => true,
  temporaryAuthorizationActive: () => false,
  oneDayPermissionActive: () => false,
  slipExpiredToCollect: student => Boolean(student.expiredSlip && !student.slipCollected),
  parentMessageToday: student => Boolean(student.messagePending),
  parentMessageSentToday: student => Boolean(student.messageSentToday),
  permissionGivenTodayToMessage: student => Boolean(student.givenMessagePending),
  permissionExpiringTomorrowToMessage: student => Boolean(student.expiringMessagePending),
  todayWorkCategory: student => student.todayCategory || '',
  specialGroupWorkCategory: () => false,
  isInChargeLogin: () => true,
  currentAccessGroup: () => 'Test',
  studentMatchesAccessGroup: () => true,
});
vm.runInContext(definitions, context);

const dueStates = [0, 999, 1000, 1001, 50000];
const cardStates = [
  {name:'never issued',cardStatus:''},
  {name:'issued',cardStatus:'ISSUED'},
  {name:'collected',cardStatus:'COLLECTED'},
  {name:'issued then collected',cardStatus:'COLLECTED',cardWorkIssuedPaymentKey:'old'},
  {name:'stale historical issue',cardWorkIssuedPaymentKey:'old'},
];
const permissionStates = [
  {name:'none'},
  {name:'valid today',activePermission:true,currentPermission:true},
  {name:'expires today',activePermission:true,currentPermission:true},
  {name:'expires tomorrow',activePermission:true,currentPermission:true},
  {name:'expired yesterday'},
  {name:'expired long ago'},
  {name:'old expired plus newer valid',activePermission:true,currentPermission:true},
  {name:'multiple history with current valid',activePermission:true,currentPermission:true},
  {name:'malformed or missing date'},
];
const paymentStates = [
  {name:'none'},
  {name:'today',paymentKey:'today'},
  {name:'after permission',paymentKey:'after-permission'},
  {name:'partial',paymentKey:'partial',paidSlip:true},
  {name:'full',paymentKey:'full',paidSlip:true},
  {name:'moves under tolerance',paymentKey:'clearing',paidSlip:true},
];
const actionStates = ['', 'SEND', 'STOP', 'cleared', 'historical SEND'];

let id = 0;
const students = [];
for (const due of dueStates) for (const card of cardStates) for (const permission of permissionStates) for (const payment of paymentStates) for (const action of actionStates) {
  const student = {
    id:`state-${++id}`,admission:`A-${id}`,due,tolerance:1000,
    ...card,...permission,...payment,action,
    cardWorkIssuedPaymentKey:card.cardWorkIssuedPaymentKey || '',
    permissionWorkIssuedPaymentKey:'',
  };
  student.bulkKey = student.currentPermission ? `bulk-${id}` : '';
  students.push(student);
}

const cardEligible = student => context.biometricCardWorkEligible(student);
const collectBack = student => context.cardToCollectBackEligible(student);
const slipPopulation = student => context.permissionSlipPopulationEligible(student);
const actionList = student => context.inchargeActionNeeded(student);
const cardQueue = students.filter(student => context.workQueueEligible(student,'BIOMETRIC_TO_ISSUE'));
const slipQueue = students.filter(student => context.workQueueEligible(student,'PERMISSION_TO_ISSUE_PAID'));
const collectedCards = students.filter(student => context.workQueueEligible(student,'COLLECT_BACK_CARD'));
const actionQueue = students.filter(student => context.workQueueEligible(student,'TODAY_ACTION_LIST'));

for (const student of students) {
  assert.notEqual(cardEligible(student), collectBack(student), `card populations partition ${student.id}`);
  assert.equal(slipPopulation(student) || actionList(student), collectBack(student), `slips plus Action List cover collect-back for ${student.id}`);
  assert.equal(slipPopulation(student) && actionList(student), false, `slips and Action List do not overlap for ${student.id}`);
  assert.equal(context.permissionToIssueToday(student) && !slipPopulation(student), false, `slip issue work stays inside its displayed population for ${student.id}`);
  assert.equal(Boolean(student.activePermission && actionList(student)), false, `valid permission excludes Action List for ${student.id}`);
}
assert.equal(cardQueue.length,students.filter(cardEligible).length,'the card list has everyone the card counts');
assert.equal(slipQueue.length,students.filter(slipPopulation).length,'the slip list has everyone the card counts');
const staleNoDuePermission={admission:'NO-DUE-STALE-SLIP',due:0,tolerance:1000,noPaymentSlipKey:'NO_PAYMENT|2026-12-25|2026-12-24',permissionWorkIssuedPaymentKey:''};
assert.equal(context.permissionToIssueToday(staleNoDuePermission),false,'a stale no-payment permission marker cannot create a slip issue outside the outstanding-fee population');
assert.equal(context.permissionSlipPopulationEligible(staleNoDuePermission),false,'the slip denominator and clickable queue share the same outstanding-fee population');
assert.equal(collectedCards.length,students.filter(collectBack).length,'the collect-back list has everyone the card counts');
assert.equal(cardQueue.length+collectedCards.length,students.length,'cards to issue + cards to collect back = total strength');
assert.equal(slipQueue.length+actionQueue.length,collectedCards.length,'slips to issue + action list = cards to collect back');
assert.equal(actionQueue.length,students.filter(actionList).length,'Action List count equals the production click-through predicate');
for (const queue of [cardQueue,slipQueue,collectedCards,actionQueue]) assert.equal(new Set(queue.map(student=>student.admission)).size,queue.length,'each queue has no repeated admission number');

// Transition fixtures prove membership and counters react to each new state,
// rather than only proving that a static set is internally consistent.
const membership = (student, category) => context.workQueueEligible(student, category);
const populationCounts = student => ({
  cards: Number(membership(student,'BIOMETRIC_TO_ISSUE')),
  collect: Number(membership(student,'COLLECT_BACK_CARD')),
  slips: Number(membership(student,'PERMISSION_TO_ISSUE_PAID')),
  action: Number(membership(student,'TODAY_ACTION_LIST')),
});
const transitionStudent = {admission:'TRANSITION-1',due:1500,tolerance:1000,currentPermission:false,activePermission:false,paidSlip:false,paymentKey:'PAY-T1',permissionWorkIssuedPaymentKey:'',cardStatus:'',cardWorkIssuedPaymentKey:'',action:''};
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:0,action:1}, 'owes fees with no permission: collect back and act');
transitionStudent.cardStatus = 'ISSUED';
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:0,action:1}, 'an issued overdue card is pending collection');
transitionStudent.currentPermission = true;
transitionStudent.activePermission = true;
transitionStudent.permissionDate = '2026-12-30';
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:1,action:0}, 'a newly valid permission moves the student out of Action List into protected work');
transitionStudent.due = 500;
assert.deepEqual(populationCounts(transitionStudent), {cards:1,collect:0,slips:0,action:0}, 'a payment under the limit moves the student to the cards side');
assert.equal(context.biometricCardToIssue(transitionStudent), false, 'an already-issued card is not pending a second issue');
transitionStudent.due = 1500;
transitionStudent.paidSlip = true;
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:1,action:0});
assert.equal(context.permissionToIssueToday(transitionStudent), true);
transitionStudent.permissionWorkIssuedPaymentKey = context.permissionSlipKey(transitionStudent);
assert.equal(context.permissionToIssueToday(transitionStudent), false, 'issuing a slip marks it done');
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:1,action:0}, 'an issued slip stays counted in its card');
transitionStudent.paidSlip = false;
transitionStudent.activePermission = false;
transitionStudent.currentPermission = false;
transitionStudent.permissionDate = '2026-12-20';
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:0,action:1}, 'permission expiry moves the student to Action List');
transitionStudent.activePermission = true;
transitionStudent.currentPermission = true;
transitionStudent.permissionDate = '2026-12-30';
assert.deepEqual(populationCounts(transitionStudent), {cards:0,collect:1,slips:1,action:0}, 'a newer permission immediately removes the student from Action List');

assert.equal(context.biometricCardToIssue({due:1000,tolerance:1000}),true,'exact tolerance is eligible');
assert.equal(context.biometricCardToIssue({due:1001,tolerance:1000}),false,'one rupee above tolerance is not eligible');
assert.equal(context.biometricCardToIssue({due:1000,tolerance:1000,cardStatus:'ISSUED'}),false,'issued status removes the card from pending issue');
assert.equal(context.biometricCardToIssue({due:1000,tolerance:1000,cardStatus:'COLLECTED'}),true,'collected status permits a new card issue when eligible');

const paidStudent={admission:'PAYMENT-FLOW',due:10000,tolerance:1000,cardStatus:'',cardWorkIssuedPaymentKey:'',manualActionState:'STOP',currentPermission:false,activePermission:false,paidSlip:false,paymentKey:'',permissionWorkIssuedPaymentKey:'',slipCollected:false,messagePending:false};
const workflowCounts=student=>({card:context.workQueueEligible(student,'BIOMETRIC_TO_ISSUE'),collect:context.workQueueEligible(student,'COLLECT_BACK_CARD'),slip:context.workQueueEligible(student,'PERMISSION_TO_ISSUE_PAID'),action:context.workQueueEligible(student,'TODAY_ACTION_LIST'),message:context.workQueueEligible(student,'PARENT_MESSAGES_TODAY')});
assert.deepEqual(workflowCounts(paidStudent),{card:false,collect:true,slip:false,action:true,message:false},'a student who owes is in Collect Back and the Action List');
paidStudent.cardStatus='ISSUED';
assert.equal(workflowCounts(paidStudent).collect,true,'a previously issued card enters the return queue while dues remain');
paidStudent.due=1500;paidStudent.paidSlip=true;paidStudent.paymentKey='PAY-PARTIAL';
assert.deepEqual(workflowCounts(paidStudent),{card:false,collect:true,slip:true,action:false,message:false},'a partial payment above the card limit creates the permission-slip task and leaves Action List');
paidStudent.due=500;paidStudent.paidSlip=false;paidStudent.currentPermission=false;paidStudent.activePermission=false;paidStudent.cardStatus='COLLECTED';
assert.deepEqual(workflowCounts(paidStudent),{card:true,collect:false,slip:false,action:false,message:false},'a ₹9,500 payment against ₹10,000 leaves ₹500, moves into Cards to Issue and clears Collect Back, Action List and slip work');
assert.equal(context.todayActionType(paidStudent),'CARD','the remaining primary task after the partial payment is the card');
paidStudent.due=0;
assert.deepEqual(workflowCounts(paidStudent),{card:true,collect:false,slip:false,action:false,message:false},'full payment leaves the student eligible for a card while no fee-related queue is contradictory');
paidStudent.due=1500;paidStudent.paidSlip=true;paidStudent.paymentKey='PAY-PARTIAL';paidStudent.currentPermission=true;paidStudent.activePermission=true;
assert.equal(context.todayActionType(paidStudent),'PERMISSION','a student above the card limit with a paid permission task has one slip primary action');
paidStudent.due=500;paidStudent.paidSlip=true;paidStudent.permissionGivenToday=true;paidStudent.givenMessagePending=true;paidStudent.expiringMessagePending=true;
assert.equal(context.todayActionType(paidStudent),'CARD','card eligibility takes precedence over messages that should no longer be needed');

const zeroRoster=[{admission:'ZERO',due:0,tolerance:0,cardStatus:'ISSUED',activePermission:true,currentPermission:true,paidSlip:false,paymentKey:'',messagePending:false,messageSentToday:false,givenMessagePending:false,expiringMessagePending:false,expiredSlip:false,slipCollected:false}];
for(const category of ['COLLECT_BACK_CARD','PERMISSION_TO_ISSUE_PAID','TODAY_ACTION_LIST','COLLECT_BACK_SLIP','PARENT_MESSAGES_TODAY'])assert.deepEqual(Array.from(context.inchargeWorkStudents(category,zeroRoster)),[],`${category} zero queue does not display a stale student`);
const finalCard={admission:'FINAL',due:0,tolerance:0,cardStatus:'',activePermission:false,currentPermission:false,paidSlip:false,paymentKey:'',messagePending:false};
assert.equal(context.inchargeWorkStudents('BIOMETRIC_TO_ISSUE',[finalCard]).length,1,'the final pending card is visible before completion');
finalCard.cardStatus='ISSUED';
assert.equal(context.biometricCardToIssue(finalCard),false,'completing the final item leaves none pending');

const issueStart=source.indexOf('function workQueueReconciliationIssue('),issueEnd=source.indexOf('\nfunction ',issueStart+10);
const selectStart=source.indexOf('function selectTodayWork('),selectEnd=source.indexOf('\nfunction ',selectStart+10);
assert.ok(selectStart>=0&&selectEnd>selectStart,'queue-card click handler exists');
let renderedQueue=[];
const controls={permissionFilter:{value:'ALL'},feeStatus:{value:'ALL'},monthFilter:{value:'All'},dueFilter:{value:'ALL'},paidFilter:{value:'ALL'},search:{value:''},activeFilterSummary:{textContent:''}};
const selectContext=vm.createContext({resetInchargeMonth(){},document:{getElementById:id=>controls[id],querySelector:()=>null,querySelectorAll:()=>[]},
  inchargeWorkStudents:category=>category==='BIOMETRIC_TO_ISSUE'&&finalCard.cardStatus!=='ISSUED'?[finalCard]:[],
  workQueueReconciliationIssue:()=>'',
  currentAccessGroup:()=> 'Test group',filtersApplied:false,rowLimit:100,monthGroupFilter:'ALL',sortState:{},filteredStudents:[],
  renderRows(){renderedQueue=Array.from(selectContext.filteredStudents||[]);},
});
vm.runInContext(`${source.slice(selectStart,selectEnd)}\nthis.select=selectTodayWork`,selectContext);
selectContext.select('BIOMETRIC_TO_ISSUE');
assert.equal(renderedQueue.length,0,'clicking a zero-count queue renders no stale students');
assert.equal(controls.permissionFilter.value,'BIOMETRIC_TO_ISSUE');
const mismatchControls={...controls,permissionFilter:{value:'ALL'}};let blockedNotice='';const mismatchContext=vm.createContext({resetInchargeMonth(){},document:{getElementById:id=>mismatchControls[id],querySelector:()=>null,querySelectorAll:()=>[]},currentWorkCounts:{slipCountsReconciled:false,messageCountsReconciled:true},showQueueReconciliationIssue:message=>{blockedNotice=message;},filtersApplied:false,rowLimit:100,monthGroupFilter:'ALL',sortState:{},filteredStudents:[],renderRows(){throw new Error('mismatched queue must not render');}});
vm.runInContext(`${source.slice(issueStart,issueEnd)}\n${source.slice(selectStart,selectEnd)}\nthis.select=selectTodayWork`,mismatchContext);
mismatchContext.select('PERMISSION_TO_ISSUE_PAID');
assert.equal(mismatchControls.permissionFilter.value,'ALL','a slip-count mismatch does not switch staff into an unverified issue queue');
assert.match(blockedNotice,/Slip counts need a refresh/,'staff receive a plain-language refresh instruction when the slip queue is inconsistent');
console.log(`Queue property matrix passed: ${students.length} production-predicate combinations; all partition, count, no-overlap, and unique-row checks hold.`);
