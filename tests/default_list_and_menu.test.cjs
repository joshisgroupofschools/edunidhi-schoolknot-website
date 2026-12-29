const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r/g,''),line=name=>{const found=source.match(new RegExp(`^function ${name}\\([^\\n]*`,'m'));assert.ok(found,name);return found[0].endsWith('{')?source.slice(found.index,source.indexOf('\n}',found.index)+2):found[0];};

// Everyone is listed until a card is tapped or the month slider is moved.
const nodes={inchargeMonthSlider:{},inchargeMonthCurrent:{},inchargeMonthLabels:{replaceChildren(){}},monthScope:{replaceChildren(...list){this.list=list;}}};
const context=vm.createContext({document:{getElementById:id=>nodes[id],createElement:()=>({setAttribute(){}})},MONTH_ORDER:['JUNE','JULY','AUGUST'],defaultWorkMonth:()=>'AUGUST',monthYear:month=>month,monthAmounts:student=>student.months,closeReportList(){},renderRows(){},rowLimit:0,monthGroupFilter:'',selectedWorkMonth:''});
context.UNSCHEDULED_MONTH='UNSCHEDULED';context.monthExclusive=(s,m)=>s.months[m]>0&&!['JUNE','JULY','AUGUST'].slice(0,['JUNE','JULY','AUGUST'].indexOf(m)).some(x=>s.months[x]>0);context.hasDueThroughMonth=(s,m)=>['JUNE','JULY','AUGUST'].slice(0,['JUNE','JULY','AUGUST'].indexOf(m)+1).some(x=>s.months[x]>0);
const listed=[{months:{JUNE:5}},{months:{AUGUST:5}},{months:{}}];Object.assign(context,{data:{},allStudents:()=>listed,studentMatchesAccessGroup:()=>true});
vm.runInContext(`let monthPicked=false,monthScope='ONLY';${['initInchargeMonthControl','showInchargeMonth','resetInchargeMonth','changeInchargeMonth','inchargeMonthMatches','monthScopeMatches'].map(line).join('\n')}\nObject.assign(this,{initInchargeMonthControl,resetInchargeMonth,changeInchargeMonth,inchargeMonthMatches});`,context);
const students=[{months:{JUNE:5}},{months:{AUGUST:5}},{months:{}}],shown=()=>students.filter(context.inchargeMonthMatches).length;
context.initInchargeMonthControl();assert.equal(shown(),3,'all students, clear or not');assert.equal(nodes.inchargeMonthCurrent.textContent,'All students');assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (2)'],'counts before anything is chosen');
context.changeInchargeMonth(2);assert.equal(shown(),1);assert.equal(nodes.inchargeMonthCurrent.textContent,'AUGUST');
assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (2)']);nodes.monthScope.list[1].onclick();assert.equal(shown(),2,'that month and before');nodes.monthScope.list[0].onclick();assert.equal(shown(),1);nodes.monthScope.list[1].onclick();nodes.monthScope.list[1].onclick();assert.equal(shown(),3,'the chosen button again shows everyone');
context.resetInchargeMonth();assert.equal(shown(),3);context.changeInchargeMonth(0);assert.equal(shown(),1);context.changeInchargeMonth(2);assert.equal(shown(),1,'starts again with only that month');context.resetInchargeMonth();assert.deepEqual(nodes.monthScope.list.map(b=>b.textContent),['Only Aug (1)','Aug & before (2)'],'counts before anything is chosen');
for(const name of ['selectTodayWork','selectManagementGroup','clearFilters','showMyGroupData'])assert.match(line(name),/resetInchargeMonth\(\)/,name);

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
