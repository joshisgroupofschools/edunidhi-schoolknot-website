'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const moneyLine=source.match(/^const money=.*$/m)?.[0];
const summaryLine=source.match(/^const summaryMoney=.*$/m)?.[0];
const dateTime=source.match(/^function indiaDateTime\([^\n]+$/m)?.[0];
assert.ok(moneyLine&&summaryLine&&dateTime,'money and India date formatters exist');
const context=vm.createContext({Intl,Number,Math,String,Date});
vm.runInContext(`${moneyLine}\n${summaryLine}\n${dateTime}\nthis.format={money,summaryMoney,indiaDateTime}`,context);
for(const [input,expected] of [[0,'₹0'],[999,'₹999'],[1000,'₹1,000'],[10000,'₹10,000'],[100000000,'₹10,00,00,000']]) assert.equal(context.format.money(input),expected,`₹ formatting for ${input}`);
assert.equal(context.format.money('not a number'),'₹0','malformed amount never leaks NaN into staff UI');
assert.equal(context.format.money(Infinity),'₹0','infinite amounts never leak into staff UI');
assert.equal(context.format.summaryMoney('bad'),'₹0','summary amounts safely handle malformed input');
assert.match(context.format.indiaDateTime('2026-12-23T18:30:00.000Z'),/24 Dec 2026/,'timestamps render in India local time');
assert.equal(context.format.indiaDateTime('bad date'),'Not updated yet','bad timestamps produce plain staff copy');
console.log('Staff amount/date formatting passed: Indian grouping, invalid numeric inputs, and IST timestamps.');

