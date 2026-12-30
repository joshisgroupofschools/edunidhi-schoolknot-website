'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
function fn(name){const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);}
async function main(){
 let calls=0,restored=0,warnings=0,previewFinished=0;
 const context=vm.createContext({sessionToken:'session',dashboardVersionVerificationAfterPayment:false,loginPaymentDeltaStarted:false,loginPaymentDeltaInFlight:false,pollTimer:null,loginRefreshInProgress:false,loginPaymentDeltaWarning:'',loginPaymentDeltaBusyRetries:0,loginStatsPaymentCheckDone:false,loginStatsPreviewActive:true,loginStatsDashboardReady:true,data:{groups:{'SSC 1-5':[{admission:'A-1'}]},dashboardStale:false},
  callApi:()=>{calls++;return Promise.reject(new Error('backend internal detail should not reach staff'));},
  refreshKtsFees:()=>false,isInChargeLogin:()=>true,refreshInchargeFreshnessNotice(){},restorePaymentRefreshButton(){restored++;},showLoginPaymentDeltaWarning(){warnings++;},finishLoginStatsPreviewIfReady(){previewFinished++;},status(){},clearTimeout(){},setTimeout(){return 1;},beginPolling(){throw Error('failed start must not poll');},
 });
 const start=source.indexOf('function startLoginPaymentDelta('),end=source.indexOf('\n',start);assert.ok(start>=0&&end>start);
 vm.runInContext(`${fn('retryInchargePaymentUpdate')}\n${fn('reconcileTimedOutPaymentDeltaStart')}\n${source.slice(start,end)}\nthis.start=startLoginPaymentDelta;this.retry=retryInchargePaymentUpdate`,context);
 context.start();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1,'login starts one incremental payment check');
 assert.equal(context.loginPaymentDeltaInFlight,false,'payment check failure releases the in-flight guard');
 assert.equal(context.loginPaymentDeltaStarted,false,'payment check failure allows a retry');
 assert.match(context.loginPaymentDeltaWarning,/Could not check for new payments yet/);
 assert.doesNotMatch(context.loginPaymentDeltaWarning,/backend internal detail/,'technical backend errors are not shown to staff');
 assert.equal(restored,1,'refresh becomes usable after failure');
 assert.equal(warnings,1,'the failed check gets a visible retry notice');
 assert.equal(previewFinished,1,'a failed payment check does not leave the login preview stuck');
 assert.ok(context.data.groups['SSC 1-5'],'saved roster remains available after payment-check failure');
 context.callApi=method=>method==='paymentDelta'?Promise.reject(new Error('taking longer: internal callback detail')):Promise.reject(new Error('status unavailable'));
 context.start();
 await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
 assert.equal(context.loginPaymentDeltaInFlight,false,'a timeout with no running server job releases the payment-check guard');
 assert.equal(context.loginPaymentDeltaStarted,false,'a timeout with no running server job allows manual retry');
 assert.doesNotMatch(context.loginPaymentDeltaWarning,/internal callback detail|taking longer/,'timeout diagnostics stay out of the staff message');
 assert.match(context.loginPaymentDeltaWarning,/saved figures remain available/);
 // A full read already running is followed to its end, not given up on.
 let polls=0;Object.assign(context,{updatePopupTimer:null,beginPolling(){polls++;},callApi:()=>Promise.resolve({ok:true,data:{accepted:false,busy:true,paymentDelta:false,requestId:'r'}})});
 context.start();await new Promise(resolve=>setImmediate(resolve));assert.equal(polls,1,'login follows the running full read');assert.equal(context.loginPaymentDeltaInFlight,false);
 // A list reload that never finished must not make the Update button do nothing.
 context.dashboardVersionVerificationAfterPayment=true;context.start();await new Promise(resolve=>setImmediate(resolve));assert.equal(polls,1);
 context.start({manual:true});await new Promise(resolve=>setImmediate(resolve));assert.equal(polls,2,'pressing Update always checks');
 assert.doesNotMatch(source,/callApi\('update'\)/,'Update starts the quick check for every login');assert.match(source,/\n  if\(!refresh\)startLoginPaymentDelta\(\);/,'every login checks at once');
 // The page's own check ended and another login's check runs: say done. If the
 // own check was dropped instead, keep waiting with the new one.
 for(const [age,expected] of [[40000,'success'],[400000,'running']]){
  const own=vm.createContext({performance:{now:()=>60000},Date,String,loginPaymentDeltaInFlight:true,paymentCheckRequest:'a',paymentCheckAskedAt:0,data:{dashboardRevision:'r1'},callApi:()=>Promise.resolve({ok:true,data:{revision:'r2',serverTime:new Date(1e12).toISOString(),lastPaymentCheck:new Date(1e12-age).toISOString()}})});
  vm.runInContext(fn('followOwnCheck'),own);const same={ok:true,data:{status:'running',requestId:'a'}};assert.equal(own.followOwnCheck(same),same);
  const answer=await own.followOwnCheck({ok:true,data:{status:'running',requestId:'b'}});assert.equal(answer.data.status,expected);if(expected==='success')assert.equal(answer.data.changedReceipts,1);else assert.equal(own.paymentCheckRequest,'b');
 }
 let retryCalls=0;context.startLoginPaymentDelta=options=>{retryCalls++;assert.equal(options.manual,true,'the staff Retry control starts a manual payment check');};
 context.retry();
 assert.equal(retryCalls,1,'tapping Retry starts a new payment check');
 assert.equal(context.loginPaymentDeltaWarning,'','Retry clears the old warning before starting again');
 console.log('Payment check recovery passed: saved data stays available, failure releases locks, staff get a retry, and internal errors stay hidden.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
