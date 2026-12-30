'use strict';
// The Finance page. All figures here are invented.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const code=source.slice(source.indexOf("// Finance: this year's fee income"),source.indexOf('async function openFinance'));assert.ok(code.length>2000);
const make=(tag,className='',text)=>{const node={tagName:tag.toUpperCase(),className,children:[],style:{},text:text===undefined?'':String(text),append(...items){this.children.push(...items);},setAttribute(){},querySelectorAll(){return [];},all(){return this.text+this.children.map(item=>typeof item==='string'?item:item.all()).join(' ');}};return node;};
const tables=[],context=vm.createContext({money:value=>`₹${Number(value).toLocaleString('en-IN')}`,analyticsNode:make,analyticsPercent:value=>`${Math.round(value)}%`,analyticsCard:title=>make('section','',title),classLabel:name=>name,shortDayMonth:day=>day.slice(5),
  analyticsTable:(labels,rows)=>{tables.push({labels,rows:rows.map(row=>[row.name.replace('\u00a0',' '),...row.cells.map(cell=>typeof cell==='string'?cell:cell.all().trim())])});return make('div');}});
vm.runInContext(`${code};this.api={financeSum,financeMoney,financeBig,financeOverview,financeFeeTypes,financeMonths,financeCollections,financeConcession,pick:type=>{financeType=type;}}`,context);const api=context.api,plain=value=>JSON.parse(JSON.stringify(value)),last=()=>plain(tables.pop());
const month=(students,received,now,later)=>({students,received,now,later});
const one={group:'CBSE 1-10',students:3,received:300000,now:50000,later:150000,left:1,leftReceived:20000,split:290000,modes:{CASH:100000,UPI:200000},paidMonths:{'2026-04':{CASH:100000},'2026-12':{UPI:150000},'2009-01':{UPI:50000}},days:{'2026-12-30':7000,'2026-12-29':3000,'2026-11-30':900},others:{},concession:null,
  types:{SCHOOL:{...month(3,200000,50000,150000),months:{'2026-06':month(3,200000,50000,0),'2027-01':month(3,0,0,150000)}},TUITION:{...month(2,90000,0,0),months:{'2026-06':month(2,60000,0,0),'2026-07':month(1,30000,0,0)}}},classes:[{name:'Class 2',students:3,received:280000,now:50000,later:150000}]};
const two={...one,group:'Kakatiya School',students:2,left:0,leftReceived:0,received:290000,modes:{CASH:290000},paidMonths:{'2026-12':{CASH:290000}},days:{},concession:{full:600000,concession:110000,students:2,types:{}},classes:[{name:'Class 1',students:2,received:290000,now:50000,later:150000,full:600000,concession:110000}]};
assert.deepEqual([api.financeMoney(99999),api.financeMoney(14000),api.financeMoney(12285536),api.financeBig(87037000)],['₹99,999','₹14,000','₹122.86L','₹8.70 Cr']);
const before=JSON.stringify([one,two]),sum=plain(api.financeSum([one,two]));assert.deepEqual([sum.students,sum.received,sum.now,sum.types.TUITION.months['2026-06'].students,sum.modes.CASH],[5,590000,100000,4,390000]);assert.equal(JSON.stringify([one,two]),before,'adding up never changes the figures it reads');
api.financeOverview(api.financeSum([one]),[one],false);let table=last();assert.deepEqual(table.rows.map(row=>row[0]),['Class 2','Left the school (1)','Total']);assert.deepEqual(table.rows[2].slice(1,6),['3','₹5.00L','₹3.00L','₹50,000','₹1.50L']);
api.financeFeeTypes(api.financeSum([one]));table=last();assert.deepEqual(table.rows.map(row=>row[0]),['School fee','Tuition','Fee type not written','Total']);assert.equal(table.rows[2][3],'₹10,000');
api.pick('TUITION');api.financeMonths(api.financeSum([one]),()=>{});table=last();assert.deepEqual(table.rows.map(row=>row.slice(0,3)),[['Jun 2026','2','₹60,000'],['Jul 2026','1','₹30,000'],['Total','2','₹90,000']]);
api.pick('ALL');api.financeMonths(api.financeSum([one]),()=>{});assert.equal(last().rows[0][1],'–','students are not added across fee types');
api.financeCollections(api.financeSum([one]),{today:'2026-12-30'});table=last();assert.deepEqual(table.rows.map(row=>row.slice(0,2)),[['Before June','₹1.00L'],['Dec 2026','₹1.50L'],['Date not clear','₹50,000'],['Total','₹3.00L']]);
const parts=api.financeConcession([one,two]);table=last();assert.deepEqual(table.rows[0],['Class 1','₹6.00L','₹1.10L','₹4.90L','18%']);assert.match(parts.map(part=>part.all()).join(' '),/CBSE 1-10: SchoolKnot does not send the concession yet/);
assert.match(source,/async function openFinance\(\)\{\s*if\(!sessionToken\|\|isInChargeLogin\(\)\)return;/,'management only');assert.match(source,/financeReport=null;closeFinance\(\);/,'nothing is kept after log out');
assert.match(html,/id="financeButton"/);assert.doesNotMatch(code,/innerHTML|localStorage|writeDeviceCache/,'money totals are not kept on the device');
console.log('Finance page checks passed.');
// The total on the home page counts a fee that was due last April, the same as Finance.
const due=vm.createContext({MONTH_ORDER:['JUNE','JULY','DECEMBER','JANUARY','APRIL'],defaultWorkMonth:()=>'DECEMBER',pastDueMonthAmounts:student=>student});
vm.runInContext(`${source.match(/function dueBeforeJune\(student\)\{[^\n]+\}/)[0]};this.dueBeforeJune=dueBeforeJune`,due);
assert.equal(due.dueBeforeJune({JUNE:5,DECEMBER:7,APRIL:500}),500);assert.match(source,/amountFor\(student,UNSCHEDULED_MONTH\)\+dueBeforeJune\(student\)/);
