'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const functionSource = name => {
  const match = source.match(new RegExp(`function ${name}\\([^\\n]+`));
  assert.ok(match, `production helper ${name} exists`);
  return match[0];
};
let now = '2026-12-23T12:00:00.000Z';
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return new Date(now).getTime(); }
}
const context = vm.createContext({
  Date: FixedDate, Intl, String, Number, Boolean, Object, Array,
  safe: value => String(value ?? ''),
  money: value => `₹${Number(value).toLocaleString('en-IN')}`,
  pendingMonthRange: () => 'October till December',
  pastDueTotal: student => Number(student.due || 0),
  effectivePermissionDate: student => student.expiry || '',
  parseDate: value => value ? new Date(`${value}T12:00:00`) : null,
  toIsoDate: value => value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}` : String(value || ''),
  indiaToday: () => new Date('2026-12-23T12:00:00'),
  permissionIsActive: student => student.active !== false,
  permissionGivenToday: () => false,
  permissionGivenTodayEvent: () => null,
  permissionExpiresTomorrow: () => false,
  permissionExpiredYesterday: () => false,
  expiredPermissions: () => false,
  permissionNoPaymentToIssue: () => false,
  permissionToIssueToday: () => false,
  permissionNoPaymentWorkKey: () => '',
  studentTier: () => 'STOP',
  formatPermissionDisplayDate: value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-GB') : 'Set date',
  parentMessageTask: student => student.task || null,
  currentAcademicYearPayments: student => student.ledger || [],
  document: { getElementById: () => ({value: 'PARENT_MESSAGES_TODAY'}) },
});
const monthContext=vm.createContext({MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],UNSCHEDULED_MONTH:'UNSCHEDULED_MONTH',pastDueMonthAmountsCache:new WeakMap(),studentComponents:student=>student.items||[],dueMonth:item=>item.month,Number});
vm.runInContext(`${functionSource('pastDueMonthAmounts')}\n${functionSource('pendingMonthRange')}\nthis.range=pendingMonthRange`,monthContext);
assert.equal(monthContext.range({items:[{dueTillDateAmount:7825,month:'OCTOBER'},{dueTillDateAmount:13950,month:'DECEMBER'}]}),'October and December','non-contiguous unpaid months must not be described as October till December');
assert.equal(monthContext.range({items:[{dueTillDateAmount:100,month:'NOVEMBER'}]}),'November','one unpaid month is stated plainly');

const reminderStart = source.indexOf('function reminderText(');
const reminderEnd = source.indexOf('\nfunction normalizedIndianMobile(', reminderStart);
assert.ok(reminderStart >= 0 && reminderEnd > reminderStart, 'production reminder generator exists');
vm.runInContext(`${functionSource('recentWorkPaidAmount')}\n${source.slice(reminderStart, reminderEnd)}\nthis.api={recentWorkPaidAmount,reminderText}`, context);

const base = {
  name:'M. SAI MANINDRA', className:'10 PIONEERS [CBSE]', due:30600,
  expiry:'2026-12-25', active:true, task:{category:'GIVEN_TODAY'},
};
const recent = {...base, recent15DayPaidAmount:16076};
const recentMessage = context.api.reminderText(recent);
assert.equal(recentMessage, 'Dear Parent, our records show a recent fee payment of ₹16,076 for *M. SAI MANINDRA (Class 10)*. ₹30,600 remains pending from October till December. Your permission is extended up to 25/12/2026. Kindly clear the balance by then. Thank you.');
assert.match(recentMessage, /recent fee payment of ₹16,076/);
assert.match(recentMessage, /₹30,600 remains pending from October till December/);
assert.match(recentMessage, /permission is extended up to 25\/12\/2026/);
assert.doesNotMatch(recentMessage, /₹0\b/);

// The reported 11 Nov receipt is outside the 15-day window on 23 Dec. The
// message must never acknowledge it as a current payment or claim ₹0 received.
const oldPayment = {...base, ledger:[{date:'2026-11-11',paymentTimestampMs:Date.parse('2026-11-11T12:00:00Z'),amount:16076,currentAcademicYear:true}]};
const oldMessage = context.api.reminderText(oldPayment);
assert.equal(oldMessage, 'Dear Parent, your fee payment permission for *M. SAI MANINDRA (Class 10)* is extended up to 25/12/2026. ₹30,600 remains pending from October till December. Kindly clear the balance by the permitted date. Thank you.');
assert.doesNotMatch(oldMessage, /received|payment of ₹16,076|₹0\b/i);
assert.match(oldMessage, /permission.*extended up to 25\/12\/2026/);
assert.match(oldMessage, /₹30,600 remains pending from October till December/);

const noPaymentMessage = context.api.reminderText({...base, ledger:[]});
assert.doesNotMatch(noPaymentMessage, /received|partial payment|₹0\b/i);
assert.match(noPaymentMessage, /extended up to 25\/12\/2026/);

const expiredMessage = context.api.reminderText({...base, task:{category:'EXPIRED'}, expiry:'2026-12-22', active:false});
assert.equal(expiredMessage, 'Dear Parent, the fee payment date recorded for *M. SAI MANINDRA (Class 10)* was 22/12/2026 and has passed. ₹30,600 remains pending from October till December. Kindly clear the balance as soon as possible. Thank you.');
assert.match(expiredMessage, /payment date recorded.*22\/12\/2026 and has passed/);
assert.doesNotMatch(expiredMessage, /received|permission is extended/i);

const tomorrowMessage = context.api.reminderText({...base, task:{category:'EXPIRING_TOMORROW'}, expiry:'2026-12-24'});
assert.equal(tomorrowMessage, 'Dear Parent, fee payment permission for *M. SAI MANINDRA (Class 10)* expires tomorrow, 24/12/2026. ₹30,600 remains pending from October till December. Kindly clear the balance by the permitted date. Thank you.');
assert.match(tomorrowMessage, /permission.*expires tomorrow/);
assert.match(tomorrowMessage, /₹30,600 remains pending/);

console.log('Generated parent-message examples passed: recent vs old payment, zero suppression, permission date, and expiry wording.');
