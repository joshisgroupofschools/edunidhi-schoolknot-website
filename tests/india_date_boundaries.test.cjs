'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const line = name => {
  const match = source.match(new RegExp(`function ${name}\\([^\\n]+`));
  assert.ok(match, `production helper ${name} exists`);
  return match[0];
};
const block = (startName, nextName) => {
  const start = source.indexOf(`function ${startName}(`), end = source.indexOf(`function ${nextName}(`, start);
  assert.ok(start >= 0 && end > start, `${startName} block exists`);
  return source.slice(start, end);
};

let fixedNow = '2026-12-23T18:29:59.000Z';
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [fixedNow])); }
  static now() { return new Date(fixedNow).getTime(); }
}
const context = vm.createContext({smallDue:()=>false,
  Date:FixedDate,Intl,String,Number,Boolean,
  INDIA_TODAY_PARTS_FORMATTER:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}),
  INDIA_DATE_KEY_FORMATTER:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}),
  INDIA_PAYMENT_WEEKDAY_FORMATTER:new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long'}),
  INDIA_PAYMENT_DAY_FORMATTER:new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric'}),
  indiaTodayCacheKey:'',indiaTodayCacheUntil:0,
  safe:value=>String(value??''),
  automaticPermissionDueDate:()=>'',
  pastDueTotal:student=>Number(student.due||0),
  studentToleranceFor:student=>Number(student.tolerance||0),
  noPaymentSincePermission:()=>true,
});
vm.runInContext(`${line('parseDate')}\n${line('indiaTodayKey')}\n${line('indiaToday')}\n${line('indiaDateKey')}\n${line('toIsoDate')}\n${line('latestRecordedPermissionDate')}\n${block('effectivePermissionDate','permissionIsActive')}\n${line('permissionIsActive')}\n${line('permissionExpiresTomorrow')}\n${line('permissionExpiredYesterday')}\n${line('expiredPermissions')}\nthis.date={parseDate,indiaTodayKey,indiaToday,indiaDateKey,toIsoDate,latestRecordedPermissionDate,effectivePermissionDate,permissionIsActive,permissionExpiresTomorrow,permissionExpiredYesterday,expiredPermissions}`, context);

const date = value => context.date.toIsoDate(value);
assert.equal(context.date.indiaDateKey(new Date('2026-12-23T18:29:59.000Z')), '2026-12-23', '23 Dec 11:59:59 PM IST remains 23 Dec');
assert.equal(context.date.indiaDateKey(new Date('2026-12-23T18:30:00.000Z')), '2026-12-24', 'UTC midnight/date rollover follows India midnight');
assert.equal(context.date.indiaDateKey(new Date('2026-12-23T20:00:00.000Z')), '2026-12-24', 'UTC and IST dates may differ without shifting the operational date incorrectly');
assert.equal(date('31/12/2026'), '2026-12-31', 'day-first date-only values parse without UTC conversion');
assert.equal(date('2028-02-29'), '2028-02-29', 'leap-day date-only values remain valid');
assert.equal(date('2026-02-29'), '', 'impossible date-only values are rejected instead of rolling into March');
assert.equal(date('31/04/2026'), '', 'day-first impossible dates are rejected');
assert.equal(date('2026-13-01'), '', 'out-of-range months are rejected');
assert.equal(date('2026-00-10'), '', 'month zero is rejected');
assert.equal(date('2026-01-00'), '', 'day zero is rejected');
assert.equal(date('not a date'), '', 'malformed dates are rejected');
assert.equal(date(''), '', 'missing dates stay empty');
assert.equal(context.date.latestRecordedPermissionDate({permissionDate:'2026-12-15',permissionDateUpdatedAt:'2026-12-22T11:00:00Z',permissionHistory:[{permissionDate:'2026-12-20',changedAt:'2026-12-21T10:00:00Z'},{permissionDate:'2026-12-25',changedAt:'2026-12-22T12:00:00Z'}]}),'2026-12-25','the latest confirmed permission event wins over saved older history');
assert.equal(context.date.latestRecordedPermissionDate({permissionDate:'2026-12-25',permissionDateUpdatedAt:'2026-12-22T12:00:00Z',permissionHistory:[{permissionDate:'2026-12-15',changedAt:'2026-12-22T11:00:00Z'}]}),'2026-12-25','a later arriving older history entry cannot roll back the current permission date');
assert.equal(context.date.latestRecordedPermissionDate({permissionDate:'2026-02-29',permissionDateUpdatedAt:'2026-12-22T12:00:00Z'}),'','an impossible saved permission date cannot become active');

const boundaryStudent = permissionDate => ({due:5000,tolerance:1000,permissionDate,permissionDateUpdatedAt:'2026-12-23T17:00:00Z'});
assert.equal(context.date.permissionIsActive(boundaryStudent('2026-12-23')),true,'permission through 23 Dec remains valid just before India midnight');
fixedNow = '2026-12-23T18:30:00.000Z';
assert.equal(context.date.permissionIsActive(boundaryStudent('2026-12-24')),true,'permission through the new India-local today remains valid at midnight IST');
assert.equal(context.date.permissionExpiresTomorrow(boundaryStudent('2026-12-25')),true,'permission through tomorrow enters the tomorrow category at midnight IST');
assert.equal(context.date.permissionExpiredYesterday(boundaryStudent('2026-12-23')),true,'permission ending the previous India date is identified at midnight IST');
assert.equal(context.date.expiredPermissions(boundaryStudent('2026-12-21')),true,'older expired permission remains expired across midnight IST');
assert.equal(context.date.permissionIsActive(boundaryStudent('2026-12-23')),false,'the previous date is no longer valid at midnight IST');
assert.equal(context.date.permissionIsActive(boundaryStudent('bad-date')),false,'a malformed permission date does not become active');

fixedNow = '2026-12-31T18:30:00.000Z';
assert.equal(context.date.toIsoDate(context.date.indiaToday()),'2027-01-01','India midnight changes year on 1 Jan even while UTC remains 31 Dec');
assert.equal(context.date.permissionExpiresTomorrow(boundaryStudent('2027-01-02')),true,'tomorrow rolls correctly over year end');

console.log('India-local date boundary, permission expiry, leap-day, and malformed-date checks passed.');
