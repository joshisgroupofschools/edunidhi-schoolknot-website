const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const cut=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert(start>=0&&end>start,from);return source.slice(start,end);};
const context={data:null,today:'',indiaTodayKey:()=>'',shortDayMonth:()=>context.today,Date,Number,Set,Array,login:'All Groups',isInChargeLogin:()=>context.login!=='All Groups',currentAccessGroup:()=>context.login};
vm.runInNewContext(cut('function lastVerifiedDataTimestamp','\n')+'\n'+cut('function shortDateTime','function lastVerifiedDataLabel(')+cut('const CHECKING_STATUS','function status(')+';this.plain=plainPaymentStatus;',context);
const labels=['Update queued','Checking latest payments','Update failed','Payments not updated','Showing saved balances','Saved balances ready','Data service unavailable'];
for(const state of [null,{financialDataUnavailable:true},{workflowWritable:true,lastSuccess:'2026-12-23T15:10:00Z'},{workflowWritable:false,dashboardStale:true}]){
  context.data=state;
  for(const label of labels){const shown=context.plain(label);assert.doesNotMatch(`${shown.label} ${shown.detail}`,/runner|queue|sync|cloud|github|reconcil|roster|verified|server|cache/i,'staff never see technical words');}
}
context.data={workflowWritable:true,lastSuccess:'2026-12-23T15:10:00Z'};
assert.match(context.plain('Update failed').label,/^Updated till 23 Dec, 20:40$/);assert.equal(context.plain('Update failed').detail,'');assert.equal(context.plain('Update failed').tone,'warning','fees more than a day old show an amber dot');
context.data={workflowWritable:true,lastSuccess:'2026-12-23T15:10:00Z',lastPaymentCheck:'2026-12-22T15:10:00Z'};assert.match(context.plain('Update failed').label,/23 Dec/,'an older partial check never hides a later full update');
context.data={workflowWritable:true,lastSuccess:'2026-12-23T15:10:00Z',lastPaymentCheck:'2026-12-23T15:06:00Z'};assert.match(context.plain('Update failed').label,/20:36/,'the minute shown is when payments were read');
context.today='23 Dec';assert.equal(context.plain('Update failed').label,'Updated till 20:36','today needs only the time');context.today='';
context.data={workflowWritable:true,lastSuccess:new Date().toISOString()};assert.equal(context.plain('Checking latest payments').tone,'');
// Kakatiya and Sri Gayatri never show the SchoolKnot time as their own.
{const now=new Date().toISOString(),state={workflowWritable:true,lastSuccess:now,groups:{'SSC 1-5':[{}],'Kakatiya School':[{}],'Sri Gayatri School':[{}]},ktsFeesTill:{'Kakatiya School':'2026-12-18T10:00:00Z'}};context.data=state;
assert.match(context.plain('Checking latest payments').detail,/^Kakatiya School: till 18 Dec, 15:30 · Sri Gayatri School: date not known$/);
context.login='Kakatiya School';context.data={...state,groups:{'Kakatiya School':[{}]}};assert.match(context.plain('Checking latest payments').label,/^Updated till 18 Dec/);assert.equal(context.plain('Checking latest payments').tone,'warning');
context.data.ktsFeesTill={'Kakatiya School':now};assert.equal(context.plain('Checking latest payments').detail,'');
context.login='SSC 1-5';context.data={...state,groups:{'SSC 1-5':[{}]},ktsFeesTill:{}};assert.equal(context.plain('Checking latest payments').detail,'');context.login='All Groups';}
assert.equal(context.plain('Action saved'),null,'messages about a staff save are unchanged');
// A limited list is never kept on the device or accepted as up to date.
const writes=[],cache={data:{financialDataUnavailable:true},writeDeviceCache:value=>writes.push(value),scopedDashboardCacheKey:()=>'k',Date};
vm.runInNewContext(cut('function cacheCurrentData()','\n'),cache);cache.cacheCurrentData();assert.equal(writes.length,0);
cache.data={groups:{}};cache.cacheCurrentData();assert.equal(writes.length,1);
assert.match(cut('async function fetchDashboardData','let version'),/!data\?\.financialDataUnavailable/);
assert.match(cut('function pollStatus()','function handleApiError('),/state\.status==='failed'[\s\S]*data\.financialDataUnavailable\)\)\{staleDashboardRetryCount=0;dashboardVersionVerificationAfterPayment=true;loadData\(\{refresh:true\}\)/,'a failed payment check still opens the complete list');
console.log('plain status and limited list tests passed');
assert.match(source,/function startLoginPaymentDelta\(\{manual=false\}=\{\}\)\{if\(!manual&&Date\.now\(\)-paymentCheckFailedAt<10\*60\*1000\)return;/,'a failed check cannot restart itself in a loop');
