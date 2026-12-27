'use strict';
// Payment analytics dashboard: correct figures for the chosen group.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const context=vm.createContext({Object,Number,Math,String,Array,currentAccessGroup:()=>'CBSE 1-10',indiaToday:()=>0,toIsoDate:()=>'2026-12-28'});
vm.runInContext(['paymentTimingCovered','analyticsCohorts','analyticsTiming','analyticsOldDues'].map(fn).join('\n'),context);
const plain=value=>JSON.parse(JSON.stringify(value));
const timing={early:2,onTime:3,late:5,matchedAllocations:10,lateDaysTotal:200,lateDaysHistogram:{5:1,30:1,31:1,60:1,74:1}};
assert.deepEqual(plain(context.analyticsTiming({datedReceiptCount:10,timingReceipts:5,paymentTiming:timing})),{matched:10,steps:[5,2,2,1],late:5,averageDelay:40});
assert.equal(context.analyticsTiming({datedReceiptCount:100,timingReceipts:5,paymentTiming:timing}).matched,0,'no on-time figure is shown when most payments could not be checked');
assert.equal(context.analyticsOldDues({outstandingByMonth:[{month:'2026-10',students:4},{month:'2026-11',students:3},{month:'2026-12',students:9},{month:'2027-01',students:8},{month:'UNDATED',students:7}]}),7,'only months before this one are old');
assert.deepEqual(plain(context.analyticsCohorts({comparisonSeries:[{label:'SSC KG',students:0,receiptCount:0},{label:'CBSE 1-10',students:5},{label:'Overall',students:5}]}).map(item=>item.label)),['CBSE 1-10','Overall'],'groups without students are left out');
const single=context.analyticsCohorts({uniqueStudents:9,uniqueOutstandingByFirstDueMonth:[{month:'2026-10',students:4}],paymentFrequency:{recent7Receipts:2,recent30Receipts:6}});
assert.deepEqual([single.length,single[0].label,single[0].students,single[0].recent7Receipts,context.analyticsOldDues(single[0])],[1,'CBSE 1-10',9,2,4],'an in-charge login sees one dashboard for its own group');
assert.match(html,/\.an-dash\{display:grid;grid-template-columns:minmax\(0,1fr\)/,'charts never push the page wider than a phone');
assert.doesNotMatch(source.slice(source.indexOf('function renderPaymentAnalytics'),source.indexOf('function percentOf')),/innerHTML/);
console.log('Payment analytics dashboard checks passed.');
