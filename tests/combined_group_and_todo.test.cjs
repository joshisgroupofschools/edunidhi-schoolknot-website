'use strict';
// SSC&CBSE 1-10 as one choice for management, Paid today, and "What to do now".
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const line=name=>source.split(/\r?\n/).find(text=>text.startsWith(`function ${name}(`)||text.startsWith(`const ${name}=`));
const context=vm.createContext({Number,Math,String,Array,Object,displayGroup:value=>value,isInChargeLogin:()=>false,currentAccessGroup:()=>'All Groups',accessGroupHas:()=>true,
  feeClearanceEligible:student=>!student.owes,pastDueMonthAmounts:student=>({only:{DECEMBER:1},old:{NOVEMBER:1,DECEMBER:1}})[student.owes]||{},analyticsCard:(title)=>({title,kids:[],append(...items){this.kids.push(...items);}}),
  analyticsNode:(tag,className='',text='')=>({tag,className,text,kids:[],append(...items){this.kids.push(...items);}}),analyticsPercent:value=>`${Math.round(value)}%`});
vm.runInContext(['COMBINED_GROUP','groupMembers','groupTitle','studentMatchesAccessGroup'].map(line).join('\n')+'\n'+fn('firstOwedMonth')+'\n'+fn('analyticsActions'),context);
const groups=['SSC KG','SSC 1-5','SSC 6-10','EUROKIDS','CBSE 1-10','Kakatiya School'],key=vm.runInContext('COMBINED_GROUP',context);
assert.deepEqual(groups.filter(group=>context.studentMatchesAccessGroup({group},key)),['SSC 1-5','SSC 6-10','CBSE 1-10']);
assert.deepEqual(groups.filter(group=>context.studentMatchesAccessGroup({group},'SSC 1-5')),['SSC 1-5']);
assert.equal(groups.filter(group=>context.studentMatchesAccessGroup({group},'All')).length,6);assert.equal(context.groupTitle(key),'SSC&CBSE 1-10');
assert.match(html,/id="bulkPermissionGroup"[^>]*>[\s\S]{0,200}<option value="SSC 1-5 \+ SSC 6-10 \+ CBSE 1-10">SSC&amp;CBSE 1-10<\/option>/);
assert.match(fn('renderStats'),/groupTitle\(COMBINED_GROUP\)/);
// Paid today is only a good-news count; it is never added to the messages left.
const cards=fn('renderPermissionActions');assert.match(cards,/\['Paid today','PAID_TODAY'\]/);assert.doesNotMatch(cards,/messageTotal\+=paidToday|messageParts\.PAID_TODAY/);
// What to do now: every line leads to a list of those students.
const months=[{name:'OCTOBER'},{name:'NOVEMBER'},{name:'DECEMBER'}],students=[...Array(5).fill({owes:''}),...Array(3).fill({owes:'only'}),...Array(2).fill({owes:'old'})];
const group=(name,clear)=>({label:name,name,clear}),classes=[90,50,20].map((clear,index)=>({name:`Class ${index}`,search:`${index}`,group:'SSC 1-5',clear,students:Array(10),list:[]}));
const text=node=>[node.text,...(node.kids||[]).map(text)].filter(Boolean).join(' | ');
const all=text(context.analyticsActions({...group('Overall',50),byMonth:[95,80,50],students,week:5,before:9},[group('EUROKIDS',80),group('SSC 6-10',20)],classes,months));
assert.match(all,/SSC 6-10 needs the most help\. Only 20%/);assert.match(all,/Class 2 · 80% owe \| Class 1 · 50% owe/);assert.match(all,/30% of students owe only December\. If they pay, fees clear goes up to 80%/);assert.match(all,/Most old dues started in November/);assert.match(all,/Payments slowed down: 5% .* 9% the week before/);
assert.equal(context.analyticsActions({...group('SSC KG',100),byMonth:[100],students:[{owes:''}],week:5,before:5},[],[],[{name:'JUNE'}]),null,'nothing is invented when nothing is owed');
assert.doesNotMatch(fn('analyticsActions')+fn('analyticsTiles'),/innerHTML|money\(|₹/,'percentages only');
const list=context.analyticsActions({...group('SSC KG',50),byMonth:[95,80,50],students,week:5,before:5},[],[],months).kids[0].kids;assert.equal(list.length,2);
for(const name of ['filterChanged','monthChanged','changeInchargeMonth','clearFilters','showMyGroupData','selectTodayWork','selectManagementGroup'])assert.match(fn(name),/reportList=null|closeReportList\(\)/,`${name} leaves the report list`);
console.log('Combined group and what-to-do checks passed.');
