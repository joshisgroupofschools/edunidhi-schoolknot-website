'use strict';
// Payment analytics: groups, months and classes compared in percentages only.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
let students=[],access='All Groups',today=new Date(2026,11,28,12);
const context=vm.createContext({isInChargeLogin:()=>true,groupTitle:value=>value,COMBINED_GROUP:'SSC 1-5 + SSC 6-10 + CBSE 1-10',Object,Number,Math,String,Array,MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],ALL_SCHOOL_GROUPS:['SSC 1-5','CBSE 1-10'],currentAccessGroup:()=>access,indiaToday:()=>today,allStudents:()=>students,displayGroup:value=>value,feeClearanceEligible:student=>!Object.keys(student.months).length,countedClear:student=>!Object.keys(student.months).length,pastDueMonthAmounts:student=>student.months});
vm.runInContext(['analyticsPercent','analyticsMonths','clearByMonth','clearByMonthSaved','analyticsRows'].map(fn).join('\n'),context);
const plain=value=>JSON.parse(JSON.stringify(value)),keys=()=>plain(context.analyticsMonths()).map(month=>month.key);
assert.deepEqual(keys(),['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12']);
today=new Date(2027,1,3,12);assert.deepEqual(keys().slice(-3),['2026-12','2027-01','2027-02'],'months after December belong to the next year');today=new Date(2027,5,1,12);assert.deepEqual(keys(),['2027-06'],'June starts a new year');today=new Date(2026,11,28,12);
students=[{group:'SSC 1-5',months:{}},{group:'SSC 1-5',months:{OCTOBER:1,DECEMBER:1}},{group:'SSC 1-5',months:{DECEMBER:1}},{group:'CBSE 1-10',months:{}}];
const report={comparisonSeries:[{label:'SSC 1-5',students:3,payingStudents:{weeks:[1,2]}},{label:'CBSE 1-10',students:1,payingStudents:{weeks:[0,1]}},{label:'Overall',payingStudents:{weeks:[1,3]}},{label:'Kakatiya School',students:0,feesClear:null}]};
let rows=context.analyticsRows(report,context.analyticsMonths());
assert.deepEqual(rows.map(row=>row.name),['SSC 1-5','CBSE 1-10','All groups'],'groups without students are left out');
assert.deepEqual([rows[0].clear,rows[0].week,rows[0].old].map(Math.round),[33,33,33]);assert.deepEqual(plain(rows[0].byMonth).map(Math.round),[100,100,100,100,67,67,33],'each student counts from the oldest unpaid month');assert.equal(rows[2].clear,50);
// An in-charge compares the own group with the saved shares of the others.
access='SSC 1-5';students=students.slice(0,3);
rows=context.analyticsRows({comparisonSeries:[report.comparisonSeries[0],{label:'Other groups',feesClear:{students:200,clear:50,percentage:25},payingStudents:{weeks:[20,40]},outstandingByMonth:[{month:'2026-04',students:2},{month:'2026-10',students:48},{month:'2026-12',students:100},{month:'2027-02',students:9}]}]},context.analyticsMonths());
assert.deepEqual(rows.map(row=>row.name),['SSC 1-5','Other groups']);assert.deepEqual([rows[1].clear,rows[1].week,rows[1].before,rows[1].old],[25,10,20,25]);assert.deepEqual(plain(rows[1].byMonth),[99,99,99,99,75,75,25]);
assert.deepEqual([0,.4,24.6,99.6,100,NaN].map(context.analyticsPercent),['0%','<1%','25%','99%','100%','–'],'100% means everyone');
const render=source.slice(source.indexOf('// Payment analytics: groups, months'),source.indexOf('function closePaymentAnalytics'));
assert.doesNotMatch(render,/innerHTML|money\((?!SMALL_BALANCE\))|toLocaleString\('en-IN'\)\}? students/,'only percentages are shown');
assert.match(html,/\.an-dash\{display:grid;grid-template-columns:minmax\(0,1fr\)/,'charts never push the page wider than a phone');
assert.match(html,/class="incharge-analytics" type="button" onclick="openPaymentAnalytics\(\)"/,'in-charges can open the comparison');
console.log('Payment analytics comparison passed.');
