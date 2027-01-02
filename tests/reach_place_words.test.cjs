'use strict';
// Appreciation: reaching the next place says the total, the usual and the extra.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),start=source.indexOf('function reachWords('),c=vm.createContext({Math,Number,shortDayMonth:iso=>`${Number(iso.slice(8))} Jan`});
vm.runInContext(source.slice(start,source.indexOf('\nfunction praiseGroups(',start)),c);
assert.equal(c.reachWords(6,7,'2027-01-10',4.2),'6 more students must clear the fees by 10 Jan. Usually 4 pay in a day, now 5 must pay (1 more).');
assert.equal(c.reachWords(15,7,'2027-01-10',1),'15 more students must clear the fees by 10 Jan. Usually 1 pays in a day, now 4 must pay (3 more).');
assert.equal(c.reachWords(1,7,'2027-01-10',0.2),'1 more student must clear the fees by 10 Jan. Usually 0 or 1 pays in a day, now 1 must pay (1 more).');
assert.equal(c.reachWords(6,7,'2027-01-10',NaN),'6 more students must clear the fees by 10 Jan.','without a payment report the usual is not guessed');
assert.doesNotMatch(source,/paying daily/);
console.log('Reach place words passed.');
