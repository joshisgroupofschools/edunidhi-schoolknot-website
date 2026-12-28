'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n'),page=fs.readFileSync('index.html','utf8');
const between=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start,from);return source.slice(start,end);};

// The fourth digit signs in by itself, once.
{
 let sent=0;const nodes={};const node=id=>nodes[id]||(nodes[id]={textContent:'',value:'',submit(){sent++;},append(child){(this.keys||=[]).push(child);},replaceChildren(){}});
 const context=vm.createContext({pinDigits:'',loginSubmitting:false,authChallenge:'',authTimer:null,crypto:{getRandomValues:list=>list},document:{getElementById:node,createElement:()=>({})},setTimeout(){},clearTimeout(){},renderPin(){}});
 vm.runInContext(`${between('const PIN_LENGTH=4;','function receiveAuthResult(')};this.build=buildPinKeypad;`,context);
 context.build();
 const keys=node('pinKeypad').keys;assert.deepEqual(keys.map(key=>key.textContent),['1','2','3','4','5','6','7','8','9','Clear','0','Delete'],'there is no Enter key');
 const press=text=>keys.find(key=>key.textContent===text).onclick();
 ['1','2','Delete','3','4'].forEach(press);assert.equal(sent,0);
 press('5');assert.equal(sent,1,'the fourth digit signs in');assert.equal(node('loginPin').value,'1345');
 press('6');press('Clear');assert.equal(sent,1,'keys wait while the passcode is checked');
 assert.doesNotMatch(page,/press Enter/i);assert.match(source,/if\(\/\^\[0-9\]\$\/\.test\(event\.key\)\)\{event\.preventDefault\(\);pressPinKey\(event\.key\)/,'the keyboard works too');
}

// Kakatiya and Sri Gayatri fees are checked at sign-in.
async function kts(group,answer,options={}){
 const calls=[],log=[];
 const context=vm.createContext({console:{warn(){}},APP_BUILD:'t',KTS_SCHOOLS:['Kakatiya School','Sri Gayatri School'],sessionToken:'s',currentAccessGroup:()=>group,data:{ktsFeesTill:{[group]:'old'}},loginPaymentDeltaInFlight:false,loginDashboardLoadsInFlight:0,paymentDashboardRefreshPending:false,dashboardVersionVerificationAfterPayment:false,loginPaymentDeltaWarning:'',
  callApi:name=>{calls.push(name);return answer instanceof Error?Promise.reject(answer):Promise.resolve({ok:true,data:answer});},cacheCurrentData(){},lastVerifiedDataLabel:()=>'',document:{getElementById:()=>({})},refreshInchargeFreshnessNotice(){},restorePaymentRefreshButton(){},finishUpdatePopup:title=>log.push(title),finishLoginStatsPreviewIfReady(){},showLoginPaymentDeltaWarning(){log.push('warning');},loadData(){log.push('load');}});
 vm.runInContext(`${between('let ktsSyncInFlight=false','function startLoginPaymentDelta(')};this.run=refreshKtsFees;`,context);
 const own=context.run(options);await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
 const again=calls.length;context.run();assert.equal(calls.length,again,'not asked again within a minute');
 return {own,calls,log,context};
}
(async()=>{
 let result=await kts('Kakatiya School',{changed:true,failed:[],ktsFeesTill:{'Kakatiya School':'new'}},{manual:true});
 assert.equal(result.own,true,'a KTS school never waits for the SchoolKnot check');assert.equal(result.context.data.ktsFeesTill['Kakatiya School'],'new');assert.deepEqual(result.log,['Payments are up to date','load']);assert.equal(result.context.loginPaymentDeltaInFlight,false);
 result=await kts('Sri Gayatri School',{changed:false,failed:[],ktsFeesTill:{}});assert.deepEqual(result.log,['Payments are up to date'],'no reload when nothing is new');
 result=await kts('Kakatiya School',new Error('internal detail'));assert.deepEqual(result.log,['warning']);assert.doesNotMatch(result.context.loginPaymentDeltaWarning,/internal/);assert.equal(result.context.loginPaymentDeltaInFlight,false);
 result=await kts('All Groups',{changed:true,failed:[],ktsFeesTill:{}});assert.equal(result.own,false,'management still checks SchoolKnot too');assert.deepEqual(result.log,['load']);
 result=await kts('SSC 1-5',{});assert.deepEqual([result.own,result.calls.length],[false,0]);
 console.log('Four-digit sign-in and KTS fee check passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
