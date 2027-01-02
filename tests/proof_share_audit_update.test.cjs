'use strict';
// Permission record, list sharing, login table, sorting and the Update button.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);};
const plain=value=>JSON.parse(JSON.stringify(value));
{ // What happened after each permission is judged from the payments.
  const context=vm.createContext({Number,Date,toIsoDate:value=>String(value||'').slice(0,10),indiaToday:()=>'2026-12-28',indiaDateKey:value=>String(value).slice(0,10),money:value=>`₹${value}`,ledgerDate:value=>value.slice(8)+'/'+value.slice(5,7)});
  vm.runInContext(fn('permissionOutcome'),context);const outcome=(event,payments)=>{const result=context.permissionOutcome({changedAt:'2026-12-05T05:00:00Z',permissionDate:'2026-12-20',due:5000,...event},payments);return [result.text,result.tone];};
  assert.deepEqual(outcome({},[{day:'2026-12-10',amount:5000}]),['Paid ₹5000 by 20/12','good']);
  assert.deepEqual(outcome({},[{day:'2026-12-10',amount:1000}]),['Paid only ₹1000 by 20/12','part']);
  assert.deepEqual(outcome({due:null},[{day:'2026-12-05',amount:1000}]),['Paid ₹1000 on the same day','good']);
  assert.deepEqual(outcome({},[{day:'2026-12-01',amount:900},{day:'2026-12-24',amount:700}]),['Not paid by the date. Paid ₹700 late, on 24/12','bad'],'an earlier payment is not credited to this permission');
  assert.deepEqual(outcome({},[]),['Not paid','bad']);assert.equal(outcome({permissionDate:'2026-12-28'},[])[1],'plain','today is still running');
  assert.deepEqual(outcome({removedAt:'2026-12-06T05:00:00Z'},[]),['Removed on 2026-12-06T05:00:00Z'.replace('2026-12-06T05:00:00Z','06T05:00:00Z/12'),'plain']);
  assert.match(source,/\['Given on','Valid till','What happened'\]/,'the record shows only what staff read');
  assert.match(html,/@media print\{[\s\S]*?body\.print-ledger>\*:not\(#ledgerModal\)\{display:none!important\}/,'only the student record is printed');
}
{ // Sharing sends only the students left; the finished ones made the list too long for WhatsApp.
  const context=vm.createContext({Map,Set,Array,String,Date,safe:value=>String(value??''),parseDate:value=>new Date(`${value}T12:00:00`),effectivePermissionDate:()=>'2026-12-31',workItemDone:student=>student.done,actionDecision:student=>student.choice||'',actionGroup:student=>student.choice||'',noCardWorkflowGroup:()=>false});
  vm.runInContext(`function noCardView(){return false;}\n${source.match(/const WORK_TITLES=[^\n]+/)[0]}\n${source.match(/function workTitle[^\n]+/)[0]}\n${fn('workListText')}`,context);
  const list=[{name:'A',className:'1 X',done:true},{name:'B',className:'1 X'}];
  assert.equal(context.workListText('COLLECT_BACK_CARD',list),'*CARDS TO COLLECT BACK*\n2 students left\n\n*1 X:*\nA, B');
  assert.equal(context.workListText('BIOMETRIC_TO_ISSUE',[list[1]]),'*CARDS TO ISSUE*\n1 students left\n\n*1 X:*\nB'.replace('1 students','1 student'));
  let sent;Object.assign(context,{paidNotInList:new Set(),studentRevisionKey:student=>String(student.id||student.name),sessionStorage:{getItem:()=>'x'},workQueueReconciliationIssue:()=>'',checkPaymentsFirst:options=>options.go(),inchargeWorkStudents:()=>list,noSlipView:()=>false,sendWorkList:(category,students)=>{sent=students.map(student=>student.name).join();}});vm.runInContext(`${fn('shareTodayWork')}\n${fn('shareCheckedWork')}`,context);
  for(const [category,names] of [['PERMISSION_TO_ISSUE_PAID','B'],['BIOMETRIC_TO_ISSUE','B'],['COLLECT_BACK_CARD','B'],['TODAY_ACTION_LIST','A,B']]){context.shareTodayWork(category);assert.equal(sent,names,category);}
  assert.doesNotMatch(html,/shareListModal|Full list/);
  // A long list is divided: every name once, each part small enough, headings repeated.
  vm.runInContext(fn("workListParts"),context);const short='*T*\n1 student left\n\n*1 X:*\nB';assert.deepEqual(plain(context.workListParts(short)),[short]);
  for(const category of ['PERMISSION_TO_ISSUE_PAID','COLLECT_BACK_CARD','TODAY_ACTION_LIST']){
    Object.assign(context,{MONTH_ORDER:[],pastDueMonthAmounts:()=>({}),pastDueTotal:()=>0,boldInSendList:()=>false});
    const many=Array.from({length:840},(_,i)=>({name:`N${1000+i} LONG STUDENT NAME`,className:`${i%60} X`,choice:i%2?'SEND':'STOP'})),parts=plain(context.workListParts(context.workListText(category,many)));
    assert.ok(parts.length>2,category);const names=parts.join('\n').match(/N1\d{3}/g);assert.equal(names.length,840);assert.equal(new Set(names).size,840,'no name lost or repeated');
    parts.forEach((part,i)=>{assert.ok(encodeURIComponent(part).length<=6000,'fits');assert.ok(part.split('\n')[0].endsWith(` (${i+1} of ${parts.length})*`));assert.doesNotMatch(part,/:\*\s*$/,'no heading left alone at the end');if(i)assert.match(part.split('\n')[2],/^\*.*:\*/,'a part starts under a heading');});
  }
}
{ // Action list, sorted by Permission Till: SEND, STOP, one day, not chosen.
  const context=vm.createContext({Number,String,boldInSendList:student=>Boolean(student.must),sortState:{key:'permissionDate',descending:true},document:{getElementById:()=>({value:'TODAY_ACTION_LIST'})},actionDecision:student=>student.choice,stopTillPrayer:()=>false,workItemDone:student=>Boolean(student.choice),latestPayment:()=>null,shownPayment:()=>null,parseDate:()=>null,pastDueTotal:()=>0,effectivePermissionDate:()=>''});
  vm.runInContext(`${fn('actionRank')}\n${fn('actionOrder')}\n${fn('sortableValue')}\n${fn('sortStudentList')}`,context);
  const order=()=>context.sortStudentList(['','STOP','ONE_DAY','SEND','STOP','MUST'].map(choice=>({choice:choice==='MUST'?'SEND':choice,must:choice==='MUST'}))).map(item=>item.must?'MUST':item.choice);
  assert.deepEqual(plain(order()),['MUST','SEND','','STOP','STOP','ONE_DAY']);context.sortState.descending=false;assert.deepEqual(plain(order()),['ONE_DAY','','STOP','STOP','SEND','MUST']);
}
{ // One table with every login time.
  const node=(tag,className='',text='')=>({tag,text,kids:[],append(...items){this.kids.push(...items);}}),flat=item=>item.text+item.kids.map(flat).join(' ');
  const context=vm.createContext({ACCOUNTS_LOGIN:'Accounts Dept',Set,Date,String,Number,Array,analyticsNode:node,isInChargeLogin:()=>false,currentAccessGroup:()=>'All Groups',ALL_SCHOOL_GROUPS:['SSC 1-5','CBSE 1-10'],COMBINED_GROUP:'SSC 1-5 + SSC 6-10 + CBSE 1-10',groupTitle:group=>group.includes('+')?'SSC&CBSE 1-10':group,indiaTodayKey:()=>'2026-12-28',safe:value=>String(value??''),parseDate:value=>new Date(`${value}T12:00:00`),toIsoDate:date=>date.toISOString().slice(0,10),shortDayMonth:day=>day.slice(8),listInWords:items=>items.join(' and ')});
  vm.runInContext(fn('loginAuditTable').replace(/\nasync function[\s\S]*/,''),context);
  const [head,body]=context.loginAuditTable([{date:'2026-12-28',time:'18:05',group:'SSC 1-5'},{date:'2026-12-28',time:'00:07',group:'SSC 1-5'},{date:'2026-12-27',time:'12:00',group:'SSC 1-5 + SSC 6-10 + CBSE 1-10'}]).kids;
  assert.deepEqual(plain(head.kids[0].kids.map(flat)),['School','Today28','Yesterday27']);assert.deepEqual(plain(body.kids.map(row=>flat(row.kids[0]))),['Management','SSC 1-5','CBSE 1-10','SSC&CBSE 1-10'],'the combined login has its own row');
  assert.deepEqual(plain(body.kids[1].kids.map(flat)),['SSC 1-5','00:07 18:05','–']);assert.deepEqual(plain(body.kids[3].kids.map(flat)),['SSC&CBSE 1-10','–','12:00']);
}
{ // Update: the wait starts now, not at login, and can be repeated.
  let delay=0,timeout;const calls=[];const context=vm.createContext({Date,pollTimer:null,loginPaymentDeltaInFlight:true,loginPaymentDeltaStarted:true,loginPaymentDeltaTimer:null,loginPaymentDeltaWarning:'',loginStatsPaymentCheckDone:false,loginStatsStartedAt:Date.now()-9e6,clearTimeout(){},clearInterval(){},setTimeout:(callback,ms)=>{timeout=callback;delay=ms;return 1;},setInterval:()=>5,pollStatus(){},restorePaymentRefreshButton:()=>calls.push('button'),finishUpdatePopup:title=>calls.push(title),showLoginPaymentDeltaWarning(){},finishLoginStatsPreviewIfReady(){}});
  vm.runInContext(fn('beginPolling'),context);context.beginPolling();assert.ok(delay>=180000,'an update pressed long after login is still waited for');
  timeout();assert.deepEqual([context.loginPaymentDeltaStarted,context.pollTimer,calls.join()],[false,null,'button,Still checking'],'Update works again after a slow check');
  assert.match(fn('startUpdate'),/if\(loginPaymentDeltaInFlight\|\|pollTimer\)return;/,'pressing Update during a check shows its progress');
  assert.match(html,/id="inchargeUpdateButton" type="button" onclick="dismissUpdatePopup\(\)"/);
}
console.log('Permission record, sharing, login table, sorting and Update checks passed.');
