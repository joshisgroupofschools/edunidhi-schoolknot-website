'use strict';
// Appreciation: reaching the next place says one number and a date.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),start=source.indexOf('function reachWords('),c=vm.createContext({Math,Number,shortDayMonth:iso=>`${Number(iso.slice(8))} Jan`});
vm.runInContext(source.slice(start,source.indexOf('\nfunction praiseGroups(',start)),c);
assert.equal(c.reachWords('3rd',3,'2027-01-10'),'To be 3rd, 3 more students must clear the fees by 10 Jan.');
assert.equal(c.reachWords('1st',1,'2027-01-10'),'To be 1st, 1 more student must clear the fees by 10 Jan.');
assert.doesNotMatch(source,/pay in a day|now \$\{number\(normal/,'payments in a day are not mixed in');
assert.doesNotMatch(source,/paying daily/);
console.log('Reach place words passed.');
