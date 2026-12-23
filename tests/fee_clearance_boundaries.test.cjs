'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const eligibility = source.match(/function feeClearanceEligible\(student\)\{[^\n]+\}/)?.[0];
const status = source.match(/function studentDueStatus\(student\)\{[^\n]+\}/)?.[0];
assert.ok(eligibility && status, 'production fee-clearance predicates exist');
const context = vm.createContext({
  studentDueStatusCache: new WeakMap(),
  pastDueTotal: student => student.due,
  studentToleranceFor: student => student.tolerance,
});
vm.runInContext(`${eligibility}\n${status}\nthis.clear=feeClearanceEligible; this.status=studentDueStatus`, context);

const tolerance = 1000;
const cases = [
  [0, 'NO_DUE', true],
  [1, 'WITHIN_TOLERANCE', true],
  [tolerance - 1, 'WITHIN_TOLERANCE', true],
  [tolerance, 'WITHIN_TOLERANCE', true],
  [tolerance + 1, 'DUE', false],
  [50000, 'DUE', false],
];
for (const [due, expected, eligible] of cases) {
  const student = {due, tolerance};
  assert.equal(context.status(student), expected, `₹${due} against ₹${tolerance} tolerance`);
  assert.equal(context.clear(student), eligible, `card eligibility at ₹${due} due`);
}
console.log('No-due/small-balance report boundary fixture passed: ₹0, ₹1, tolerance−₹1, tolerance, tolerance+₹1, and large due.');
