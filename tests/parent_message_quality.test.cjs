'use strict';
// The exact words sent to parents, as approved by management.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const block=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,`${from} exists`);return source.slice(start,end);};
const line=name=>source.match(new RegExp(`function ${name}\\([^\\n]+`))[0];
const today='2026-12-28',at=day=>`${day}T06:00:00.000Z`;
class FixedDate extends Date{constructor(...args){super(...(args.length?args:[at(today)]));}static now(){return new Date(at(today)).getTime();}}
const context=vm.createContext({Date:FixedDate,Intl,String,Number,Boolean,Object,Array,Map,Math,WeakMap,safe:value=>String(value??''),money:value=>`₹${Number(value).toLocaleString('en-IN')}`,
  MONTH_ORDER:['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'],
  indiaToday:()=>new Date(2026,11,28,12),indiaDateKey:value=>value?String(value).slice(0,10):'',classLabel:value=>String(value).replace(/\s*\[.*/,''),
  pastDueTotal:student=>student.due,studentToleranceFor:()=>1000,studentDueStatus:student=>student.due<=0?'NO_DUE':student.due<=1000?'WITHIN_TOLERANCE':'DUE',pastDueMonthAmounts:student=>student.months||{},dueMonth:item=>item.month,studentComponents:student=>student.components||Object.entries(student.months||{}).map(([month,amount],index)=>({feeHead:'School Fee SSC',label:`INSTALLMENT ${index+6}`,month,dueTillDateAmount:amount})),
  latestPayment:student=>student.last||null,automaticPermissionDueDate:student=>student.auto||'',automaticPermissionDateCache:new WeakMap(),
  temporaryAuthorizationActive:student=>{const item=student.oneDayPermissionAuthorization;return Boolean(item&&!item.revokedAt&&item.expiresOn>=today);},parentMessageTask:student=>student.task||null});
vm.runInContext([line('parseDate'),line('toIsoDate'),line('oneDayPermissionActive'),block('function smallDue(','function permissionIsActive('),line('latestRecordedPermissionDate'),block('function permissionEvents(','function normalizedIndianMobile('),'this.text=reminderText;this.days=permissionGivenDays;this.till=smallDueTill'].join('\n'),context);
const given=(day,till,source='MANUAL')=>({changedAt:at(day),permissionDate:till,source}),old=[given('2026-11-05','2026-11-20'),given('2026-12-05','2026-12-20')];
const student=extra=>({name:'STUDENT ONE',className:'4 SAHAS [SSC]',due:4600,months:{OCTOBER:1500,NOVEMBER:1500,DECEMBER:1600},...extra});
const lines='\n• School Fee - Installment 6 [October]\n• School Fee - Installment 7 [November]\n• School Fee - Installment 8 [December]';
const saved=(till,day,source='INDIVIDUAL')=>({permissionDate:till,permissionDateSource:source,permissionDateUpdatedAt:at(day),permissionHistory:source==='BULK'?[]:[...old,given(day,till)]});
assert.equal(context.text(student(saved('2026-12-31',today))),'Dear Parent, *STUDENT ONE (Class 4)* has *₹4,600* pending:'+lines+'\nWe have co-operated by giving permission *3 times*: 5 Nov and 5, 28 Dec.\nOn your request, you can clear it by *31/12/2026*.');
assert.equal(context.text(student(saved('2026-12-29',today))),"Dear Parent, you requested to clear *STUDENT ONE's* dues of *₹4,600* by *tomorrow*.\nPending fees:"+lines+"\nWe have already given permission *3 times*: 5 Nov and 5, 28 Dec. Kindly clear it.");
assert.equal(context.text(student(saved('2026-12-27','2026-12-22'))),'Dear Parent, you requested time till *yesterday* to clear *₹4,600* for *STUDENT ONE*, but it is still not paid.\nPending fees:'+lines+'\nWe have already co-operated *3 times*: 5 Nov and 5, 22 Dec.\nKindly clear your dues immediately to avoid any inconvenience.');
assert.match(context.text(student({...saved('2026-12-27','2026-12-22'),last:{date:'2026-12-24',amount:500}})),/but it is still not fully paid\./,'a part payment is not denied');
const oneDay=expiresOn=>({oneDayPermissionAuthorization:{eventKey:'K',createdAt:at(expiresOn),expiresOn},permissionHistory:old});
assert.match(context.text(student(oneDay(today))),/\*3 times\*: 5 Nov and 5, 28 Dec\.\nOn your request, you can clear it by \*today\*\.$/,'one day permission counts as a permission');
assert.match(context.text(student({...oneDay('2026-12-27'),permissionHistory:[],task:{category:'PERMISSION_EXPIRED',key:'ONE_DAY_EXPIRED|K'}})),/^Dear Parent, you requested time till \*yesterday\*[\s\S]*already co-operated on 27 Dec\./);
const bulk=context.text(student(saved('2026-12-31',today,'BULK')));assert.match(bulk,/\nKindly clear it by \*31\/12\/2026\*\.$/);assert.doesNotMatch(bulk,/request|co-operated/,'nobody asked for a bulk permission');
const bulkTomorrow=context.text(student(saved('2026-12-29',today,'BULK')));assert.match(bulkTomorrow,/the last date to clear \*STUDENT ONE's\*/);assert.doesNotMatch(bulkTomorrow,/request/);
assert.equal(context.text(student({auto:'2026-12-10'})),'Dear Parent, the last date to clear *₹4,600* for *STUDENT ONE* was *20/12/2026*, but it is still not paid.\nPending fees:'+lines+'\nKindly clear your dues immediately to avoid any inconvenience.','an automatic date is never called a request');
assert.equal(context.text({name:'STUDENT TWO',className:'1 SAHAS [SSC]',due:1850,months:{DECEMBER:1850},work7DayPaidAmount:2150,...saved('2027-01-04','2026-12-27'),task:{category:'PARTIAL_PAYMENT_RECEIVED'}}),'Dear Parent, we received ₹2,150 for *STUDENT TWO (Class 1)*.\nBalance: *₹1,850*\n• School Fee - Installment 6 [December]\nPlease clear it by *04/01/2027*.');
const small={name:'STUDENT THREE',className:'5 SANKALP [SSC]',due:960,months:{DECEMBER:960}};
assert.equal(context.text(small),'Dear Parent, only *₹960* is left for *STUDENT THREE (Class 5)*.\n• School Fee - Installment 6 [December]\nPlease clear it by *05/01/2027* at your convenience.');
assert.equal(context.till({...small,permissionDate:'2027-01-20',permissionDateUpdatedAt:at(today)}),'2027-01-20','a later saved date is kept');assert.equal(context.till({...small,permissionDate:'2026-12-30',permissionDateUpdatedAt:at(today)}),'2027-01-05');assert.equal(context.till({...small,months:{OCTOBER:960}}),'2027-01-05','the date is never in the past');
assert.equal(context.text({...small,due:0}),'');
// Every kind of fee name in the two softwares, one line each, oldest first.
const kinds=[['Transport Fee CBSE','NOVEMBER 15 - DECEMBER 15','NOVEMBER',7],['School Fee CBSE','INSTALLMENT4','SEPTEMBER',1],['Tuition Fee SSC','OCTOBER','OCTOBER',2],['Annual/Sports Day','1','NOVEMBER',5],['Creche','Crech-Dec','DECEMBER',8],['Annual Day Fees','ANNUAL DAY FEES ? DECEMBER INSTALMENT 1/1','DECEMBER',9],['School Fees','SCHOOL FEES – OCTOBER INSTALMENT 5/9','OCTOBER',3],['School Tuition Fee','School Tuition Fee','OCTOBER',4],['School Tuition Fee','School Tuition Fee','OCTOBER',4],['Paid Fee','PAID','MAY',4,0]];
const listed=context.text(student({permissionDateSource:'BULK',components:kinds.map(([feeHead,label,month,day,amount=10])=>({feeHead,label,month,dueDate:`2026-12-0${day}`,dueTillDateAmount:amount}))}));
assert.deepEqual(listed.split('\n').filter(item=>item.startsWith('•')),['• School Fee - Installment 4 [September]','• Tuition Fee [October]','• School Fees - Installment 5/9 [October]','• School Tuition Fee [October]','• Annual/Sports Day [November]','• Transport Fee [15 Nov to 15 Dec]','• Creche [December]','• Annual Day Fees [December]']);
// Counting: only real records, one for each day, removed ones left out.
const count=extra=>context.days(student(extra)).length;
assert.equal(count({permissionHistory:[given('2026-12-05','2026-12-20'),given('2026-12-05','2026-12-22')]}),1,'a date corrected on the same day is one permission');
assert.equal(count({permissionHistory:[given('2026-12-05','2026-12-20'),{changedAt:'2026-12-05T09:00:00.000Z',permissionDate:''}]}),0,'a permission taken back the same day is not counted');
assert.equal(count({permissionHistory:[given('2026-03-05','2026-03-20')]}),0,'last school year is not counted');
assert.equal(count({oneDayPermissionAuthorization:{eventKey:'K',createdAt:at(today),expiresOn:today,revokedAt:'2026-12-28T07:00:00.000Z'},extraPermissions:[{changedAt:at(today),permissionDate:today,source:'ONE_DAY'}]}),0,'a removed one day permission is not counted');
assert.equal(count({permissionHistory:old,permissionProof:{events:[{changedAt:at('2026-11-05'),type:'PERMISSION',permissionDate:'2026-11-20'},{changedAt:at('2026-10-05'),type:'BULK',permissionDate:'2026-10-20'}]}}),3,'the saved record and the list are joined without counting twice');
// Short enough for one WhatsApp message, even in the worst case.
const many=['01','03','07','08','11','15','21','24','28'].map(day=>given(`2026-12-${day}`,'2026-12-27'));
const longest=context.text(student({permissionDate:'2026-12-27',permissionDateSource:'INDIVIDUAL',permissionDateUpdatedAt:at('2026-12-24'),permissionHistory:many.slice(0,8),months:{JUNE:1,JULY:1,AUGUST:1,SEPTEMBER:1,OCTOBER:1,NOVEMBER:1,DECEMBER:1}}));
assert.match(longest,/\*8 times\*: 1, 3, 7, 8, 11, 15, 21 and 24 Dec\./);assert.ok(longest.length<620,String(longest.length));
// An SMS has only plain letters, so the phone company counts fewer parts.
const sms=vm.runInContext(line('smsText')+';smsText',vm.createContext({String}));assert.equal(sms('Dear Parent, *₹4,600* is left for *STUDENT*.'),'Dear Parent, Rs.4,600 is left for STUDENT.');assert.match(sms(longest),/^[\x20-\x7e\n]+$/);
console.log('Parent message wording and permission counts passed.');
