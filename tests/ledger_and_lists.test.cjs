'use strict';
// Signs beside names, one window for a family, fees by month, and the shared list.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const fn=name=>{const found=source.match(new RegExp(`^function ${name}\\([\\s\\S]*?(?=\\n(?:async )?function |\\n// |\\nconst |\\nlet )`,'m'));assert.ok(found,name);return found[0];};
let students=[];
const context=vm.createContext({Map,Set,Math,Number,String,Array,Object,data:{},FOLLOWUP_GROUPS:['Kakatiya School','Sri Gayatri School'],MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],
  safe:v=>String(v??''),displayGroup:v=>v,allStudents:()=>students,normalizedIndianMobile:v=>/^\d{10}$/.test(v||'')?v:'',studentComponents:s=>s.components||[],pastDueMonthAmounts:s=>s.owed||{},
  toIsoDate:v=>v instanceof Date?v.toISOString().slice(0,10):String(v||'').slice(0,10),parseDate:v=>v?new Date(`${v}T12:00:00Z`):null,indiaToday:()=>new Date('2026-12-29T12:00:00Z'),monthFromDate:v=>v?['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][Number(v.slice(5,7))-1]:'',
  permissionEvents:s=>s.events||[],currentAcademicYearPayments:s=>s.pays||[],isExcludedLateFee:i=>/late/i.test(i.feeHead||'')});
vm.runInContext(`let familyIndex=null;${source.match(/const COMMON_NAMES=[^\n]+/)[0]}\n${['nameDistance','fatherWords','sameFather','familyOf','usesTransport','lastYearDue','studentMarks','studentSearchMatches','permissionExtendedDays','feeRowName','ledgerFeeRows','monthUnpaidPercent','stopToSendStudents'].map(fn).join('\n')}\nthis.studentSearchText=()=>'busy goldsmith';this.api={sameFather,studentSearchMatches,familyOf,studentMarks,permissionExtendedDays,ledgerFeeRows,monthUnpaidPercent,stopToSendStudents}`,context);
const {api}=context,plain=v=>JSON.parse(JSON.stringify(v)),marks=s=>plain(api.studentMarks(s)).map(m=>m[0]).join(' ');

const kid=(name,group,fatherMobile,motherMobile,more={})=>({name,group,fatherMobile,motherMobile,...more});
const a=kid('A','SSC 1-5','9000000001','9000000002'),b=kid('B','SSC 6-10','','9000000002'),c=kid('C','SSC KG','9000000001',''),d=kid('D','SSC 1-5','9000000009',''),e=kid('E','SSC KG','9000000009',''),k1=kid('K1','Kakatiya School','9000000005','',{transport:true}),k2=kid('K2','Kakatiya School','9000000005','',{components:[{feeHead:'Old Due Carryover',amount:10}]}),office=[...Array(6)].map((_,i)=>kid(`O${i}`,'SSC 1-5','9000000099',''));
students=[a,b,c,d,e,k1,k2,...office];
assert.deepEqual(plain(api.familyOf(b).map(s=>s.name)).sort(),['A','B','C'],'linked by the father or the mother');
assert.equal(marks(a),'🧒🧒🧒');assert.equal(marks(d),'','two children are not marked');assert.equal(api.familyOf(d).length,2,'but both open in one window');
// Relatives also share numbers; the father's name decides.
{const same=(x,y,more={})=>api.sameFather({fatherName:x,fatherMobile:'1',...more},{fatherName:y,fatherMobile:'2',...more});
  for(const [x,y] of [['M. TEST RAJU','MODEL TESTRAJU'],['T. SAMPLA TEKHAR','T.SAMPLATHEKAR'],['','B. ANY'],['null','B. ANY'],['T. DEMTAIAH','T. DEMTHAYYA'],['DEMOPRAKASH','SAMPLE DEMO PRAKASH']])assert.equal(same(x,y),true,`${x} = ${y}`);
  for(const [x,y] of [['T. RAMESH','DEMO SAMPLE'],['MOHAMMED RAFI','MOHAMMED IQBAL'],['T.SRAVAN','T.SANTHOSH'],['SAMPLE DEMORSHI GOUD','MODEL TESTENDHAR'],['T. DEMO KIRAN','SAMPLE KIRAN']])assert.equal(same(x,y),false,`${x} is not ${y}`);
  assert.equal(same('T. DEMOTH','T. DEMRU',{fatherMobile:'9000000001'}),true,'one father number and the same initial');assert.equal(same('DEMOLAL','TESTRAM',{fatherMobile:'9000000001'}),false);}
assert.equal(marks(k1),'🚌');assert.equal(marks(k2),'⌛');assert.equal(marks(office[0]),'','a school number is not a parent');
assert.equal(marks({...d,components:[{feeHead:'SCHOLARSHIP',amount:5}]}),'','no old fee inside another word');

assert.equal(api.permissionExtendedDays({components:[{dueTillDateAmount:5,dueDate:'2026-08-10'},{dueTillDateAmount:0,dueDate:'2026-06-10'}],events:[{type:'GIVEN',permissionDate:'2026-09-01'},{type:'GIVEN',permissionDate:'2027-01-04'}]}),147);
assert.equal(api.permissionExtendedDays({events:[{type:'GIVEN',permissionDate:'2027-01-04'}]}),0,'nothing is due');

const rows=s=>plain(api.ledgerFeeRows(s));
assert.deepEqual(rows({ledgerFees:[['School Fee','July','2026-07-10',3000,3000],['OLD FEES','','2026-02-10',5000,1000]]}).rows,[{name:'School fees – July',due:'2026-07-10',paid:3000,left:0},{name:'Old fees – February',due:'2026-02-10',paid:1000,left:4000}]);
const joshi=rows({components:[{feeHead:'TUITION FEE',installment:'Term 2',dueDate:'2026-09-10',amount:1500}],feeTerms:[{feeHead:'TUITION FEE',termName:'Term 1',dueDate:'2026-07-10'}],
  pays:[{amount:3500,allocationStatus:'reconciled',allocations:[{fee_head:'TUITION FEE Term 1',amount:3000},{fee_head:'TUITION FEE-Term 2',amount:500},{fee_head:'LATE FEE',amount:50}]},{amount:700,allocationStatus:'pending',allocations:[]}]});
assert.deepEqual(joshi.rows.map(r=>[r.name,r.paid,r.left]),[['Tuition fees – July',3000,0],['Tuition fees – September',500,1500]]);assert.equal(joshi.unsplit,700,'a receipt with no split is said, never guessed');

// Three short words open a whole list.
const finds=(s,q)=>api.studentSearchMatches(s,q);assert.deepEqual([finds(k1,'bus'),finds(k2,'bus'),finds(k1,'old'),finds(k2,'old'),finds(a,'third'),finds(d,'third'),finds(d,'gold')],[true,false,false,true,true,false,true]);
const part=(left,fee)=>Math.round(api.monthUnpaidPercent({owed:{OCTOBER:left},monthBilled:fee?{OCTOBER:fee}:undefined},'OCTOBER'));
assert.deepEqual([part(4000,4000),part(2800,4000),part(0,4000),part(500)],[100,70,0,100]);
// Stop to send action: 70% or more of October, only from STOP.
const pupil=(name,left,decision='STOP',more={})=>({name,group:'SSC 1-5',owed:{OCTOBER:left},monthBilled:{OCTOBER:1000},decision,...more}),pool=[pupil('exact',700),pupil('less',699),pupil('all',1000),pupil('sent',1000,'SEND'),pupil('oneDay',1000,'ONE_DAY'),pupil('prayer',900,'STOP',{prayer:true}),pupil('other',800,'STOP',{group:'CBSE 1-10'}),pupil('noList',1000,'')];
Object.assign(context,{allStudents:()=>pool,actionDecision:s=>s.decision,stopTillPrayer:s=>Boolean(s.prayer),pastDueTotal:()=>0});const moves=(...args)=>api.stopToSendStudents('OCTOBER',70,...args).map(s=>s.name).join();
assert.equal(moves(),'all,other,exact');assert.equal(moves('SSC 1-5'),'all,exact');assert.equal(moves('All Groups',true),'all,prayer,other,exact','STOP TILL PRAYER only when ticked');
assert.match(source,/'Stop to send action','stopToSendModal'/);assert.doesNotMatch(source+html,/Bold names|boldInSendList/);

const share=fn('workListText');assert.match(share,/pastDueTotal\(b\)-pastDueTotal\(a\)/,'highest due first');assert.doesNotMatch(share,/a\.name\.localeCompare\(b\.name,'en',\{sensitivity/);
assert.match(fn('openPermissionActions'),/if\(pickPermissionDate\(student\)\)return;/,'the calendar opens directly');assert.match(html,/id="ledgerFamily"/);
assert.match(html,/id="sendBoldButton"/);assert.match(fn('applyAccessVisibility'),/'sendBoldButton'/,'only the management login sees it');
assert.match(html,/<option value="ACTION_LIST" hidden disabled>Everyone in the Action list</);
console.log('Ledger and lists passed.');
// The class number, never the word Class, in a shared list.
{const cut=source.match(/shortGrade=(student=>[^\n]*?'No class')/)[1],grade=vm.runInNewContext(cut,{safe:v=>String(v??'')});
  for(const [name,out] of [['Class 8','8'],['LKG','LKG'],['UKG SHOURYA [SSC]','UKG'],['10 SAHAS [SSC]','10'],['EUROKIDS NURSERY','NURSERY'],['','No class']])assert.equal(grade({className:name}),out);}
// Every button has a sign and a word, and the search says how many it found.
assert.match(fn('actionButton'),/buttonIcon\(className,label\)/);assert.match(html,/<output id="searchCount"/);assert.match(fn('renderRows'),/showSearchCount\(query\)/);
// Nothing of the payment analytics is cut: weeks, permission, groups, months, classes, days, dates and mode.
for(const part of ['Last ${weeks.length} weeks','After permission, out of 10','Which group is ahead?','Month by month','All classes','Which day do they pay?','Which dates?','Payment mode'])assert.ok(source.includes(part),part);
// Both schools have online payments, and the parent page knows the school from its link.
assert.equal((source.match(/\['LINK_PAYMENTS','Online payments'\]/g)||[]).length,2);
{const page=fs.readFileSync('pay/index.html','utf8');assert.match(page,/school=gayatri/);assert.match(page,/GAYATRI \? 'SRI_GAYATRI' : 'KAKATIYA'/);}
