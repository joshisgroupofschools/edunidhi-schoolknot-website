'use strict';
// 30 Dec 2026: a part payment was followed by a date saved for that same day, so
// at midnight the student who had just paid was on STOP.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r/g,'');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\n}\n',start);assert.ok(start>=0&&end>start,name);return source.slice(start,end+2);};
const iso=value=>String(value||'').slice(0,10),context=vm.createContext({toIsoDate:iso,indiaDateKey:iso,indiaToday:()=>'2026-12-30',latestRecordedPermissionDate:student=>student.permissionDate,paymentReceivedInWorkWindow:student=>student.week!==false});
vm.runInContext(fn('paymentDateGaveNoTime'),context);
const gave=change=>context.paymentDateGaveNoTime({partialPaymentEventKey:'R',partialPaymentReviewDate:'2026-12-29',permissionDate:'2026-12-29',permissionDateUpdatedAt:'2026-12-29T11:00:00Z',permissionHistory:[],...change});
assert.equal(gave({}),true,'paid and got a date for the same day: ask a new date');
assert.equal(gave({permissionDateUpdatedAt:'2026-12-26T11:00:00Z'}),false,'three days were given and are over: STOP');
assert.equal(gave({week:false}),false,'a payment older than a week no longer protects');
assert.equal(gave({partialPaymentEventKey:''}),false,'no payment, no protection');
assert.equal(gave({permissionDate:'2027-01-04'}),false,'a later date is running');
assert.equal(gave({partialPaymentReviewDate:'2026-12-30',permissionDate:'2026-12-30',permissionDateUpdatedAt:'2026-12-30T05:00:00Z'}),false,'the day itself is still running');
assert.match(source,/if\(askNew\)input\.min=dayFromToday\(1\);/,'the calendar does not offer today after a payment');
assert.match(source,/&&date&&date<=localIsoToday\(\)\)\{input\.disabled=false;status\('Choose a later date'/,'today cannot be saved after a payment');
console.log('Paid yesterday is not on STOP.');
