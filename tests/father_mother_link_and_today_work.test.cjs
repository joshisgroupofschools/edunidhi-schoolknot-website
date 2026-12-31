'use strict';
// Father and Mother boxes, the link to pay online, the tap on a row, today's work, and the groups in Finance. All names are invented.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n'),html=fs.readFileSync('index.html','utf8');
const cut=name=>{const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);const line=source.slice(start,source.indexOf('\n',start));return line.endsWith('}')?line:source.slice(start,source.indexOf('\n}',start)+2);};
const plain=value=>JSON.parse(JSON.stringify(value));
const node=tag=>({tag,children:[],append(...items){this.children.push(...items);},setAttribute(){},classList:{add(){}}});
// Two boxes, each with Call, SMS and WhatsApp.
{
  const box=vm.createContext({String,Boolean,window:{location:{}},document:{createElement:node},actionButton:(className,label,title)=>({className,label,title}),normalizedIndianMobile:value=>value?`91${value}`:'',newDateNeeded:s=>s.ask,pastDueTotal:s=>s.due,feeClearanceEligible:s=>s.due<=100,smallDue:s=>s.small,askNewDate:s=>box.did.push('ask'),messageParent:(s,phone,sms)=>box.did.push([phone,sms]),did:[]});
  vm.runInContext(['messageStop','parentNumbers','parentContactRows'].map(cut).join('\n')+'\nthis.rows=parentContactRows;this.stop=messageStop',box);
  const read=(student,ask)=>plain(box.rows(student,ask).children.map(row=>[row.children[0].textContent,...row.children.slice(1).map(item=>item.label?item.label+(item.disabled?' off':''):item.textContent)]));
  const both={fatherMobile:'1',motherMobile:'2',due:5000};
  assert.deepEqual(read(both),[['Father','Call','SMS','WhatsApp'],['Mother','Call','SMS','WhatsApp']]);
  assert.deepEqual(read({fatherMobile:'1',due:5000}),[['Father','Call','SMS','WhatsApp'],['Mother','No number']]);
  assert.deepEqual(read({phone:'3',due:5000}),[['Parent','Call','SMS','WhatsApp']]);
  assert.deepEqual(read({...both,due:0})[0],['Father','Call','SMS off','WhatsApp off'],'a parent who has paid gets no message');
  assert.deepEqual(read({...both,ask:true})[0],['Father','Call','SMS off','WhatsApp off']);assert.deepEqual(read({...both,ask:true},true)[0],['Father','Call','SMS','WhatsApp']);
  box.rows({...both,ask:true},true).children[0].children[3].onclick();box.rows(both).children[1].children[3].onclick();box.rows(both).children[1].children[2].onclick();
  assert.deepEqual(plain(box.did),['ask',['912',false],['912',true]],'the message goes to the parent whose button was pressed');
  assert.doesNotMatch(source,/'Call father'|'Call mother'|class.*message-actions/);
}
// The link to pay: each school its own page, no amount in it, and only after the payment check.
{
  let sent=[],menu=null,check=null,now={due:10};
  const box=vm.createContext({String,Boolean,Promise,ACCOUNTS_GROUP:'Sri Gayatri School',displayGroup:value=>value,safe:value=>String(value??''),classLabel:value=>value,normalizedIndianMobile:value=>value?`91${value}`:'',openSms:(phone,text)=>sent.push(['sms',phone,text]),openWhatsApp:(phone,text)=>sent.push(['wa',phone,text]),
    checkPaymentsFirst:options=>{if(!options.decide())options.go();},findStudentAgain:()=>now,outstandingTotal:s=>s.due,showMessageCheck:(...args)=>{check=args;},showMoreMenu:(button,items)=>{menu=items;},openStudentForm:(...args)=>sent.push(args[0]),status(){},navigator:{},window:{}});
  vm.runInContext(source.match(/const PAY_PAGE=[^\n]+/)[0]+'\n'+['parentNumbers','payLink','payLinkText','sendPayLink','openPayLink','copyPayLink'].map(cut).join('\n')+'\nthis.api={payLink,openPayLink}',box);
  const kakatiya={group:'Kakatiya School',name:'ASHA',className:'Class 5',fatherMobile:'9000000001'},button={removeAttribute(){}};
  assert.match(box.api.payLink(kakatiya),/\/pay\/$/);assert.match(box.api.payLink({group:'Sri Gayatri School'}),/\/pay\/\?school=gayatri$/);
  box.api.openPayLink(button,kakatiya);assert.deepEqual(plain(menu.map(item=>item&&item[0])),['Father: WhatsApp','Father: SMS',null,'Copy the link']);
  menu[0][1]();assert.equal(sent.length,1);assert.deepEqual(plain(sent[0].slice(0,2)),['wa','919000000001']);assert.match(sent[0][2],/ASHA \(Class 5\)[\s\S]*\/pay\/[\s\S]*\*9000000001\*/);assert.doesNotMatch(sent[0][2],/\u20b9|due|pending/i,'no amount, so nothing old can be sent');
  now={due:0};menu[1][1]();assert.equal(sent.length,1,'nothing goes to a parent who has paid');assert.equal(check[0],'Fee is paid');
  menu=null;box.api.openPayLink(button,{...kakatiya,fatherMobile:''});assert.equal(menu,null);assert.match(check[0],/Save the mobile number first/);check[3]();assert.equal(sent[1],'FEE_STRUCTURE');
  assert.doesNotMatch(cut('buildSchoolActions')+cut('addSettingsAction'),/'Collect fees'/,'fees are collected by a tap on the row');
  assert.match(source,/openOnTap\(tr,tr\.querySelector\('\.student-name'\),student\)/);assert.match(cut('openOnTap'),/closest\('button,a,\.permission-cell,\.parent-contacts'\)/);
}
// A receipt without a fee split is not the last payment; Kakatiya and Sri Gayatri have none by nature.
{
  const old=Date.now()-9*86400000,box=vm.createContext({String,Number,Date,KTS_SCHOOLS:['Kakatiya School'],safe:value=>String(value??''),parseDate:()=>null,studentPayments:s=>s.ledger});vm.runInContext(['currentAcademicYearPayments','lastPaidCounts','latestPayment','shownPayment'].map(cut).join('\n')+'\nthis.f=shownPayment;this.any=latestPayment',box);
  const ledger=[{amount:9000,allocationStatus:'reconciled',paymentTimestampMs:old-5},{amount:190,allocationStatus:'allocation_unavailable',paymentTimestampMs:old}];
  assert.equal(box.f({group:'SSC 1-5',ledger}).amount,9000);assert.equal(box.any({group:'SSC 1-5',ledger}).amount,190,'a parent who paid is still counted as paid');assert.equal(box.f({group:'SSC 1-5',ledger:[],latestPayment:ledger[1],shownPayment:ledger[0]}).amount,9000);assert.equal(box.f({group:'SSC 1-5',ledger:[],latestPayment:ledger[1]}),null);assert.equal(box.f({group:'Kakatiya School',ledger}).amount,190);
  assert.equal(box.f({group:'SSC 1-5',ledger:[...ledger,{amount:50,allocationStatus:'allocation_not_loaded',paymentTimestampMs:Date.now()-60000}]}).amount,50,'a payment of today still counts while its details come');
}
// Today's work of a group.
{
  const today='2026-12-31',bars=new Map(),box=vm.createContext({Boolean,Math,Number,factBars:bars,ALL_SCHOOL_GROUPS:['SSC 6-10','SSC KG','EUROKIDS'],dayFromToday:()=>today,indiaDateKey:value=>value,displayGroup:value=>value,noCardWorkflowGroup:group=>group!=='SSC 6-10',biometricCardWorkEligible:s=>s.card,cardAlreadyIssued:s=>s.cardStatus==='ISSUED',cardToCollectBack:s=>s.back,permissionToIssueToday:s=>s.slip,parentMessageTask:s=>s.task,diaryWritten:s=>Boolean(s.diaryWrittenKey)});
  vm.runInContext(cut('messagesSentOn')+'\n'+cut('workFacts')+'\nthis.f=workFacts',box);const group='SSC 6-10',sent={due:true,sent:true};
  const facts=plain(box.f([{group,card:true,cardStatus:'ISSUED',cardStatusUpdatedAt:today},{group,cardStatus:'COLLECTED',cardStatusUpdatedAt:'2026-12-30'},{group,permissionWorkIssuedPaymentKey:'k',permissionWorkIssuedAt:today},{group,task:sent,expiringTomorrowMessageKey:'k',expiringTomorrowMessageSentAt:today,diaryWrittenKey:'k',diaryWrittenAt:today},{group,back:true},{group,slip:true},{group,task:{due:true}},{group:'SSC KG',task:sent,expiringTomorrowMessageKey:'k',expiringTomorrowMessageSentAt:today},{group:'EUROKIDS',task:{due:true}}]));
  assert.deepEqual(facts,['Today so far, SSC 6-10: efficiency 50%.','Today so far, SSC KG: 1 message sent, efficiency 100%.'],'a group with no work done today is left out');
  assert.deepEqual(plain(bars.get(facts[0])),[['Cards issued',1],['Cards collected',0],['Slips issued',1],['Messages sent',1],['Diaries written',1]]);assert.ok(facts.every(text=>text.length<=75));
}
// Finance: the joined group is one more line, never counted twice, and the parents who paid at once.
{
  const box=vm.createContext({Object,Math,COMBINED_GROUP:'SSC 1-5 + SSC 6-10 + CBSE 1-10'});vm.runInContext(['groupMembers','groupTitle','financeSum','financeGroupLines'].map(cut).join('\n')+'\nthis.f=financeGroupLines;this.sum=financeSum',box);
  const list=['SSC KG','SSC 1-5','SSC 6-10','CBSE 1-10','Kakatiya School'].map((group,index)=>({group,students:index+1,received:10,atOnce:{students:1,months:{'2026-06':1}}})),lines=plain(box.f(list));
  assert.deepEqual(lines.map(item=>[item.group,item.students]),[['SSC KG',1],['SSC 1-5',2],['SSC 6-10',3],['CBSE 1-10',4],['SSC&CBSE 1-10',9],['Kakatiya School',5]]);assert.deepEqual(lines[4].atOnce,{students:3,months:{'2026-06':3}});assert.equal(lines[4].pick,'SSC 1-5 + SSC 6-10 + CBSE 1-10');
  assert.equal(plain(box.sum(list)).students,15,'the total has every student once');assert.equal(box.f(list.slice(1,4)).length,3,'not shown again when it is the chosen group');assert.equal(box.f(list.slice(0,2)).length,2);
}
assert.match(html,/#inchargeGivenShare\{flex-flow:column nowrap!important/,'the two lines beside the number do not touch');
console.log('Father, mother, link, row and today checks passed.');
