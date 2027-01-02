'use strict';
// Appreciation: reaching the next place says usually X pay, but Y must pay.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),start=source.indexOf('function reachWords('),c=vm.createContext({Math,Number,shortDayMonth:iso=>`${Number(iso.slice(8))} Jan`});
vm.runInContext(source.slice(start,source.indexOf('\nfunction praiseGroups(',start)),c);
assert.equal(c.reachWords('3rd',3,7,'2027-01-10',22.1),'Usually 22 pay in a day, but 23 must pay each day till 10 Jan to get to 3rd place.');
assert.equal(c.reachWords('2nd',15,7,'2027-01-10',1),'Usually 1 pays in a day, but 4 must pay each day till 10 Jan to get to 2nd place.');
assert.equal(c.reachWords('1st',1,7,'2027-01-10',0.2),'Usually 0 or 1 pays in a day, but 1 must pay each day till 10 Jan to get to 1st place.');
assert.equal(c.reachWords('1st',1,7,'2027-01-10',NaN),'1 more student must clear the fees by 10 Jan to get to 1st place.','the usual is never guessed');
assert.match(source,/if\(!factReport&&Date\.now\(\)<praiseWaitTill\)/,'the window waits for the usual number');
assert.doesNotMatch(source,/paying daily/);
console.log('Reach place words passed.');
