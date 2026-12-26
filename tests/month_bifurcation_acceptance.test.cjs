'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const extract = name => source.match(new RegExp(`function ${name}\\([^\\n]+`))?.[0];
const helpers = ['monthExclusive', 'hasKnownDueBeforeMonth', 'dueThroughMonth', 'hasDueThroughMonth'].map(extract);
assert.ok(helpers.every(Boolean), 'the production month population and amount predicates exist');
const context = vm.createContext({
  MONTH_ORDER: ['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],
  monthAmounts: student => student.months,
  hasEarlierDue: (student, key) => ['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'].slice(0, ['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'].indexOf(key)).some(month => Number(student.months[month] || 0) > 0),
});
vm.runInContext(`${helpers.join('\n')}\nthis.exclusive=monthExclusive;this.prior=hasKnownDueBeforeMonth;this.through=dueThroughMonth;this.any=hasDueThroughMonth`, context);
const students = [
  {name:'A', months:{JUNE:2000,AUGUST:3000}},
  {name:'B', months:{JULY:4000}},
  {name:'C', months:{AUGUST:3000}},
];
const till = students.filter(student => context.prior(student,'AUGUST'));
const only = students.filter(student => context.exclusive(student,'AUGUST'));
const combined = [...new Set([...till,...only])];
assert.deepEqual(till.map(item => item.name), ['A','B']);
assert.deepEqual(only.map(item => item.name), ['C']);
assert.deepEqual(combined.map(item => item.name), ['A','B','C']);
assert.equal(till.reduce((sum,item)=>sum+context.through(item,'AUGUST'),0),9000);
assert.equal(only.reduce((sum,item)=>sum+item.months.AUGUST,0),3000);
assert.equal(till.reduce((sum,item)=>sum+context.through(item,'AUGUST'),0)+only.reduce((sum,item)=>sum+item.months.AUGUST,0),12000);
assert.match(source,/monthGroupFilter==='TILL'&&!hasKnownDueBeforeMonth/,'Till month button opens students with earlier known balances');
assert.match(source,/monthGroupFilter==='ONLY'&&!monthExclusive/,'Only month button opens its exclusive student population');
assert.match(source,/monthGroupFilter==='ALL'&&!hasDueThroughMonth/,'combined button opens the union without duplicate students');
assert.match(source,/if\(!filtersApplied\)[^\n]+tillMonthPill'\)\.hidden=true[^\n]+allMonthPill'\)\.hidden=true/,'month summary pills stay hidden until filters are applied');
console.log('Till/Only/combined month filter fixture passed: 2 students/$9,000 + 1 student/$3,000 = 3 unique students/$12,000.');
