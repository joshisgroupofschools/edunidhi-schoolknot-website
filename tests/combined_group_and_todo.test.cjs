'use strict';
// SSC&CBSE 1-10 as one choice for management, Paid today, and "What to do now".
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const line=name=>source.split(/\r?\n/).find(text=>text.startsWith(`function ${name}(`)||text.startsWith(`const ${name}=`));
const context=vm.createContext({Number,Math,String,Array,Object,Boolean,dayFromToday:days=>new Date(Date.UTC(2026,11,28+days)).toISOString().slice(0,10),latestRecordedPermissionDate:s=>s.till||'',latestPayment:s=>({date:s.paid||'2026-12-01'}),toIsoDate:v=>String(v||''),permissionRecords:s=>Array(s.times||0),normalizedIndianMobile:v=>v,studentComponents:s=>s.fees||[],permissionResults:()=>({total:0}),displayGroup:value=>value,isInChargeLogin:()=>false,currentAccessGroup:()=>'All Groups',accessGroupHas:()=>true,
  feeClearanceEligible:student=>!student.owes,countedClear:student=>!student.owes,pastDueTotal:student=>student.small?2500:9000,money:value=>`Rs ${value}`,pastDueMonthAmounts:student=>({only:{DECEMBER:1},old:{NOVEMBER:1,DECEMBER:1},older:{OCTOBER:1}})[student.owes]||{},analyticsCard:(title)=>({title,kids:[],append(...items){this.kids.push(...items);}}),
  analyticsNode:(tag,className='',text='')=>({tag,className,text,kids:[],append(...items){this.kids.push(...items);}}),analyticsPercent:value=>`${Math.round(value)}%`});
vm.runInContext(['COMBINED_GROUP','groupMembers','groupTitle','studentMatchesAccessGroup'].map(line).join('\n')+'\n'+'const SMALL_BALANCE=3000;\n'+fn('firstOwedMonth')+'\n'+fn('analyticsActions'),context);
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
for(const item of students)item.phone='1';
const group=(name,clear)=>({label:name,name,clear}),classes=[90,50,20].map((clear,index)=>({name:`Class ${index}`,search:`${index}`,group:'SSC 1-5',clear,students:Array(10),list:[]}));
const text=node=>[node.text,...(node.kids||[]).map(text)].filter(Boolean).join(' | ');
const all=context.analyticsActions({...group('Overall',50),students},months).map(item=>`${item.count} ${item.text}. ${item.todo}`).join(' | ');
assert.match(all,/3 only December pending\. Easiest to finish\. Message them first\./);assert.match(all,/2 pending from November\. Finish before it becomes 3 months\./);assert.ok(all.indexOf('only December')<all.indexOf('from November')&&all.indexOf('from November')<all.indexOf('no payment date'),'the newest dues come first');
assert.equal(context.analyticsActions({...group('SSC KG',100),students:[{owes:''}]},[{name:'JUNE'}]).length,0,'nothing is invented when nothing is owed');
assert.doesNotMatch(fn('analyticsActions')+fn('analyticsTodo')+fn('analyticsOverview'),/innerHTML|money\((?!SMALL_BALANCE\))|₹/,'counts and percentages, never what a student owes');
const list=context.analyticsActions({...group('SSC KG',50),students},months);assert.equal(list.length,3);
// Up to ten things to do, each opening the right students.
const mix=[{owes:'only',small:1,till:'2026-12-20',phone:'1'},{owes:'only',till:'2026-12-28',phone:'1'},{owes:'old',paid:'2026-12-27',phone:'1',till:'2027-01-05',times:3},{owes:'older',paid:'2026-10-01',phone:''},{owes:'',till:'2026-12-20',phone:'1'},{owes:''}];
const ten=context.analyticsActions({...group('SSC KG',33),students:mix},months);assert.ok(ten.length<=10,'never more than ten');
const opened=[];context.openAnalyticsList=(title,label,match)=>{if(match)opened.push([title,mix.map((s,i)=>match(s)?i:-1).filter(i=>i>=0)]);};for(const item of ten){context.openAnalyticsList(...item.list);assert.equal(opened[opened.length-1][1].length,item.count,'the number shown is the list that opens');}
assert.deepEqual(JSON.parse(JSON.stringify(opened)),[['Only December due',[0,1]],['Dues from November',[2]],['Dues from October or before',[3]],['Permission over, still owe',[0]],['Permission ends today or tomorrow',[1]],['Owe Rs 3000 or less',[0]],['Paid a part in 7 days',[2]],['Owe, no payment date',[3]],['Given time 3 times or more',[2]],['Owe, no phone number',[3]]]);
// Ten people always add to ten, and one bar always adds to 100%.
vm.runInContext(['analyticsShares','analyticsTens','analyticsSpeed'].map(line).join('\n'),context);
for(const [clear,old] of [[24,43],[0,0],[100,0],[33.4,33.3],[99.6,.4],[5,5]]){const shares=context.analyticsShares({clear,old});assert.equal(Math.round(shares.reduce((a,b)=>a+b,0)),100);assert.equal(context.analyticsTens(shares).reduce((a,b)=>a+b,0),10);}
assert.deepEqual([[5,9],[9,5],[5,5.2]].map(([week,before])=>context.analyticsSpeed({week,before}).text),['▼ Slower','▲ Faster','Same as last week']);
// A month's fee counts even before its due date.
assert.match(fn('updateInchargeSelectedBalance'),/Number\(monthAmounts\(student\)/);assert.doesNotMatch(fn('updateInchargeSelectedBalance'),/pastDueMonthAmounts/);
for(const name of ['filterChanged','changeInchargeMonth','showMyGroupData','selectTodayWork','selectManagementGroup'])assert.match(fn(name),/reportList=null|closeReportList\(\)/,`${name} leaves the report list`);
// Whole people only, and no thanking.
assert.match(fn('analyticsOverview'),/'paid the full year'/);assert.match(fn('analyticsOverview'),/After permission, out of 10/);
assert.doesNotMatch(source,/Rough idea|Thank them/);
console.log('Combined group and what-to-do checks passed.');
