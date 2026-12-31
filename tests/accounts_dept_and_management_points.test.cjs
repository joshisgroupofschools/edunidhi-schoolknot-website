'use strict';
// Accounts Dept page, the joined SSC&CBSE 1-10 group, long permissions and the read me. All names are invented.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
const cut=name=>{const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,name);const line=source.slice(start,source.indexOf('\n',start));return line.endsWith('}')?line:source.slice(start,source.indexOf('\n}',start)+2);};
const plain=value=>JSON.parse(JSON.stringify(value));
(async()=>{
  // Money: what is sent, and that a press repeated after a lost answer keeps its number.
  const sent=[],lists=()=>[{schoolId:'KAKATIYA',firstOk:true,open:[{id:'a',kind:'ONLINE',state:'WAITING',amount:100.5,date:'2026-12-30'},{id:'b',kind:'OTHER',state:'MISSING',amount:50,date:'2026-12-30'},{id:'c',kind:'LINK',state:'WAITING',amount:10,date:'2026-12-30'},{id:'d',kind:'ONLINE',state:'CHANGED',amount:9,date:'2026-12-30'}],done:[],doneCount:0,doneAmount:0},{schoolId:'SRI_GAYATRI',firstOk:true,open:[{id:'g',kind:'LINK',state:'WAITING',amount:20,date:'2026-12-30'}],done:[],doneCount:0,doneAmount:0}];
  let answer=()=>Promise.resolve({ok:true,data:{list:lists()[0],voucherNo:'HND-1'}}),number=0,ask=null;
  const box=vm.createContext({JSON,Set,Map,Math,Number,String,Object,Promise,Error,lists:lists(),deskToken:'desk',signedToken:()=>'desk',renderMoney(){},safe:value=>String(value??''),money:value=>`₹${value}`,crypto:{randomUUID:()=>`press-${++number}`},moneyAsk:(title,text,yes,action)=>{ask={text,action};},callApi:(action,params)=>{sent.push([action,plain(params)]);return action==='moneyList'?Promise.resolve({ok:true,data:lists()}):answer();}});
  const parts=source.slice(source.indexOf('const MONEY_PARTS='),source.indexOf('\nfunction openDesk('));
  vm.runInContext(`${parts}\n${['moneyCall','moneySay','moneyItems','moneyWaiting','moneyTotal','keepTicks','moneyCount','saveMoney','askReceived','saveMissing'].map(cut).join('\n')}\nmoneyWork.lists=lists;this.api={moneyWaiting,askReceived,saveMissing,work:()=>moneyWork,part:value=>{moneyWork.part=value;}};`,box);
  const {api}=box,settle=()=>new Promise(resolve=>setTimeout(resolve,5)),ids=()=>plain(api.moneyWaiting()).map(item=>item.id).join();
  assert.equal(ids(),'a,b','other online money is with the online fees; a changed receipt cannot be ticked');api.part('K_LINK');assert.equal(ids(),'c');api.part('G_LINK');assert.equal(ids(),'g');
  api.askReceived(api.moneyWaiting());assert.doesNotMatch(ask.text,/Mr\. Joshi/,'no handover for Sri Gayatri');
  api.part('K_ONLINE');api.askReceived(api.moneyWaiting());assert.match(ask.text,/handed over to Mr\. Joshi/);assert.equal(sent.length,0,'nothing is saved before Yes');
  answer=()=>Promise.reject(new Error('No answer.'));ask.action();await settle();
  assert.deepEqual(sent[0],['moneyConfirm',{token:'desk',schoolId:'KAKATIYA',ids:'["a","b"]',total:'150.5',press:'press-1'}]);assert.equal(sent[1][0],'moneyList','a lost answer is checked at once');assert.equal(api.work().bad,true);assert.equal(api.work().busy,false);
  answer=()=>Promise.resolve({ok:true,data:{list:lists()[0],voucherNo:'HND-1'}});api.askReceived(api.moneyWaiting());ask.action();await settle();
  assert.equal(sent[2][1].press,'press-1','the same choice pressed again is one confirmation');assert.match(api.work().said,/HND-1 is written/);
  api.askReceived(api.moneyWaiting());ask.action();await settle();assert.equal(sent[3][1].press,'press-2');
  api.work().ticked.add('a');api.saveMissing({id:'a'},'Not there',false);await settle();assert.deepEqual(sent[4],['moneyMissing',{token:'desk',schoolId:'KAKATIYA',id:'a',note:'Not there'}]);assert.equal(api.work().ticked.has('a'),false,'money that did not come is not ticked');
  box.deskToken='';api.saveMissing({id:'a'},'',true);assert.equal(sent.length,5,'management only looks');
  // This login never starts the student pages.
  assert.match(cut('receiveAuthResult'),/group===ACCOUNTS_LOGIN\)\{openDesk\([^\n]*return;\}[\s\S]*sessionToken=safe\(result\.token\)/);assert.match(cut('acceptLogin'),/if\(resumeDesk\(\)\)return;/);assert.match(cut('lockWebsite'),/^function lockWebsite\(message=''\)\{\n  if\(deskToken\)\{closeDesk\(message\);return;\}/);

  // The three classes together: counts are added, the percentage is of all students.
  const joined=vm.createContext({COMBINED_GROUP:'A + B',groupMembers:()=>['A','B'],Map,Math,Number,Object,Array,String});vm.runInContext(`${cut('joinCohorts')}\nthis.join=joinCohorts;`,joined);
  const cohort=(label,students,clear,weeks)=>({label,students,feesClear:{students,clear},modes:[{mode:'Cash',receipts:2}],payingStudents:{until:'2026-12-30',weeks,days:weeks}});
  const all=plain(joined.join([cohort('A',100,50,[1,2]),cohort('B',300,30,[3,4]),cohort('C',9,9,[9])]));
  assert.deepEqual([all.students,all.feesClear.percentage,all.payingStudents.weeks,all.modes],[400,20,[4,6],[{mode:'Cash',receipts:4}]]);assert.equal(joined.join([cohort('A',1,1,[1])]),null,'never a joined figure with a group missing');

  // More than 30 days needs management, but only when staff give it.
  const limit=vm.createContext({staff:true,isInChargeLogin:()=>limit.staff,dayFromToday:days=>new Date(Date.UTC(2026,11,1+days)).toISOString().slice(0,10),toIsoDate:value=>String(value||''),PERMISSION_LIMIT_DAYS:30,Boolean});vm.runInContext(`${cut('needsManagement')}\nthis.ask=needsManagement;`,limit);
  assert.deepEqual(['2026-12-31','2027-01-01',''].map(date=>limit.ask({},date)),[false,true,false]);assert.equal(limit.ask({permissionDate:'2027-02-01'},'2027-02-01'),false,'a date already given stays');limit.staff=false;assert.equal(limit.ask({},'2027-05-01'),false);

  // Read me: every login has its own, in short lines, with nothing it cannot open.
  const read=vm.createContext({ACCOUNTS_LOGIN:'Accounts Dept',noCardWorkflowGroup:group=>['SSC KG','EUROKIDS','Sri Gayatri School'].includes(group)});vm.runInContext(`${source.slice(source.indexOf('const READ_COMMON='),source.indexOf('\nfunction openReadMe('))}\nthis.items=readMeItems;`,read);
  const words=group=>plain(read.items(group)[1]).map(line=>{assert.ok(line.length===2&&line.every(Boolean),group);assert.ok(line[1].length<=230,`${group}: ${line[0]}`);return line.join(' ');}).join('\n');
  for(const group of ['All Groups','SSC KG','EUROKIDS','SSC 1-5','CBSE 1-10','SSC 1-5 + SSC 6-10 + CBSE 1-10','Kakatiya School','Sri Gayatri School','Accounts Dept'])assert.ok(words(group).length>300,group);
  assert.match(words('All Groups'),/Action rules/);for(const group of ['SSC KG','SSC 1-5','Kakatiya School'])assert.doesNotMatch(words(group),/Action rules|Audit log|Bulk permission/);assert.doesNotMatch(words('SSC KG'),/[Dd]iary|[Ss]lip|SEND|[Cc]ollect back/);assert.match(words('Accounts Dept'),/Put back/);
  console.log('Accounts Dept, joined group, long permission and read me checks passed.');
})().catch(error=>{console.error(error);process.exit(1);});
