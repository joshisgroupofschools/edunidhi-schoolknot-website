const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r/g,''),line=name=>{const found=source.match(new RegExp(`^function ${name}\\([^\\n]*`,'m'));assert.ok(found,name);return found[0].endsWith('{')?source.slice(found.index,source.indexOf('\n}',found.index)+2):found[0];};

// Everyone is listed until a card is tapped or the month slider is moved.
const nodes={inchargeMonthSlider:{},inchargeMonthCurrent:{},inchargeMonthLabels:{replaceChildren(){}},monthScope:{replaceChildren(...list){this.list=list;}}};
const context=vm.createContext({document:{getElementById:id=>nodes[id],createElement:()=>({setAttribute(){}})},MONTH_ORDER:['JUNE','JULY','AUGUST'],defaultWorkMonth:()=>'AUGUST',monthYear:month=>month,monthAmounts:student=>student.months,closeReportList(){},renderRows(){},rowLimit:0,monthGroupFilter:'',selectedWorkMonth:''});
context.UNSCHEDULED_MONTH='UNSCHEDULED';context.feeClearanceEligible=s=>Boolean(s.small);context.pastDueMonthAmounts=s=>s.past||s.months;
const listed=[{months:{JUNE:5}},{months:{AUGUST:5}},{months:{}}];Object.assign(context,{data:{},allStudents:()=>listed,studentMatchesAccessGroup:()=>true});
vm.runInContext(`let monthPicked=false,monthScope='ONLY';${['initInchargeMonthControl','showInchargeMonth','resetInchargeMonth','changeInchargeMonth','inchargeMonthMatches','monthScopeMatches','firstPendingMonth'].map(line).join('\n')}\nObject.assign(this,{initInchargeMonthControl,resetInchargeMonth,changeInchargeMonth,inchargeMonthMatches});`,context);
const students=[{months:{JUNE:5}},{months:{AUGUST:5}},{months:{}}],shown=()=>students.filter(context.inchargeMonthMatches).length;
context.initInchargeMonthControl();assert.equal(shown(),3,'all students, clear or not');assert.equal(nodes.inchargeMonthCurrent.textContent,'All students');assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (2)'],'counts before anything is chosen');
context.changeInchargeMonth(2);assert.equal(shown(),1);assert.equal(nodes.inchargeMonthCurrent.textContent,'AUGUST');
assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (2)']);nodes.monthScope.list[1].onclick();assert.equal(shown(),2,'that month and before');nodes.monthScope.list[0].onclick();assert.equal(shown(),1);nodes.monthScope.list[1].onclick();nodes.monthScope.list[1].onclick();assert.equal(shown(),3,'the chosen button again shows everyone');
context.resetInchargeMonth();assert.equal(shown(),3);context.changeInchargeMonth(0);assert.equal(shown(),1);context.changeInchargeMonth(2);assert.equal(shown(),1,'starts again with only that month');context.resetInchargeMonth();assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (2)'],'counts before anything is chosen');
nodes.permissionFilter={value:'TODAY_ACTION_LIST'};context.inchargeWorkStudents=()=>[listed[1]];context.initInchargeMonthControl();assert.equal(nodes.inchargeMonthCurrent.textContent,'This list only','with a card open the buttons count that list');assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (1)']);delete nodes.permissionFilter;
for(const name of ['selectTodayWork','selectManagementGroup','showMyGroupData'])assert.match(line(name),/resetInchargeMonth\(\)/,name);

// The buttons and "Did you know?" count by one rule: a balance within the tolerance is no due.
{const rule=vm.createContext({MONTH_ORDER:context.MONTH_ORDER,UNSCHEDULED_MONTH:'UNSCHEDULED',monthAmounts:s=>s.months,pastDueMonthAmounts:s=>s.past||{},feeClearanceEligible:s=>Boolean(s.small)});
vm.runInContext(`let selectedWorkMonth='JULY';${['firstPendingMonth','monthScopeMatches','owedSince'].map(line).join('\n')}\nthis.set=m=>selectedWorkMonth=m;Object.assign(this,{monthScopeMatches,owedSince});`,rule);
const owes=(months,small=false,past=months)=>({months,small,past}),list=[owes({JULY:500}),owes({JULY:20},true),owes({JUNE:20,AUGUST:900},true,{JUNE:20}),owes({JUNE:9,JULY:9}),owes({UNSCHEDULED:5}),owes({}),owes({AUGUST:900},true,{})],count=scope=>list.filter(s=>rule.monthScopeMatches(s,scope)).length;
assert.equal(count('ONLY'),1,'a small balance is not a pending month');assert.equal(count('BEFORE'),3);
const facts=rule.owedSince(list,[{name:'JUNE'},{name:'JULY'}]);assert.equal(facts[0],count('ONLY'),'the fact and the button say the same');assert.equal(facts[0]+facts[1]+facts[2],count('BEFORE'));
rule.set('AUGUST');assert.equal(count('ONLY'),2,'later fees still count for a student with no past due');}

// Sri Gayatri: one Reports page, and three things under More.
const pages=source.match(/'Sri Gayatri School':\{id:'SRI_GAYATRI'.*/)[0];assert.doesNotMatch(pages,/Finance/);assert.match(pages,/'Students'.*'Receipts'.*'Reports'.*'School expenses'/);
const menu=source.slice(source.indexOf('function toggleSchoolMore('),source.indexOf('menu.replaceChildren(',source.indexOf('function toggleSchoolMore(')));
assert.deepEqual([...menu.matchAll(/\['([^']+)',\(\)=>/g)].map(match=>match[1]).filter(name=>name!=='Class fees'),['Add student','Payment analytics','School settings']);

// One header row, Settings only under Actions, and tapping a student collects the fees.
const html=fs.readFileSync('index.html','utf8');assert.ok(html.indexOf('id="schoolTabs"')<html.indexOf('</header>')&&/id="schoolTabs"[^\n]*<\/nav>\s*<\/div>\s*<\/header>/.test(html),'the pages are inside the header row');
const block=name=>{const start=source.indexOf(`function ${name}(`);return source.slice(start,source.indexOf('\nfunction ',start+10));};
assert.doesNotMatch(block('schoolTaskLine'),/'Settings'|'Collect fees'/);assert.match(source,/addSettingsAction\(student,buildActions\(student\)\)/);
{const opened=[],tap=vm.createContext({String,data:{},window:{getSelection:()=>''},accountsStudentId:s=>s.kts,outstandingTotal:s=>s.due,openStudentForm:(form,s)=>opened.push([form,s.id]),openLedger:s=>opened.push(['LEDGER',s.id])});vm.runInContext(block('openOnTap').split('\n// ')[0]+'\nthis.tap=openOnTap',tap);
const cell=student=>{const td={classList:{add(){}}},name={setAttribute(){}};tap.tap(td,name,student);return td;},press=(td,inside=null)=>td.onclick?.({target:{closest:()=>inside}});
press(cell({id:1,kts:'a',due:5}));press(cell({id:2,kts:'b',due:0}));press(cell({id:3,kts:'',due:5}));press(cell({id:4,kts:'d',due:5}),{});assert.deepEqual(opened,[['PAYMENT',1],['LEDGER',2]],'other schools and the buttons in the cell are left alone');}
