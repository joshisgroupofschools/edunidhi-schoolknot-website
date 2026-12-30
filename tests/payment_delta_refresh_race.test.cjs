'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
function functionSource(name){const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} exists`);return source.slice(start,end);}

async function pollFixture({newReceipts=0,changedReceipts=0,inFlightLoads=0}={}){
  let reloads=0,completedPreviews=0;
  const context=vm.createContext({followOwnCheck:result=>result,loginRefreshInProgress:false,updatePopupTimer:null,finishUpdatePopup(){},
    sessionToken:'synthetic-session',
    loginPaymentDeltaInFlight:true,loginPaymentDeltaStarted:true,loginPaymentDeltaTimer:1,
    loginPaymentDeltaWarning:'',loginDashboardLoadsInFlight:inFlightLoads,paymentDashboardRefreshPending:false,
    dashboardVersionVerificationAfterPayment:false,loginStatsAwaitingDashboard:false,loginStatsPaymentCheckDone:false,
    pollTimer:2,pollInFlight:false,data:{lastPaymentCheck:'',groups:{}},
    callApi:async()=>({ok:true,data:{status:'success',paymentDelta:true,newReceipts,changedReceipts,lastPaymentCheck:'2026-12-24T11:30:00Z'}}),
    clearInterval(){},clearTimeout(){},restorePaymentRefreshButton(){},cacheCurrentData(){},
    status(){},indiaTimeSeconds:()=> '11:30 AM',finishLoginStatsPreviewIfReady(){completedPreviews++;},
    showLoginPaymentDeltaWarning(){},isInChargeLogin:()=>true,refreshInchargeFreshnessNotice(){},
    loadData(){reloads++;},
  });
  vm.runInContext(`${functionSource('pollStatus')}\n${functionSource('consumePendingPaymentDashboardRefresh')}\nthis.poll=pollStatus;this.consume=consumePendingPaymentDashboardRefresh`,context);
  context.poll();await new Promise(resolve=>setImmediate(resolve));
  return {context,reloads:()=>reloads,completedPreviews:()=>completedPreviews};
}

(async()=>{
  const unchanged=await pollFixture();
  assert.equal(unchanged.reloads(),0,'a successful payment check with no receipt changes does not reload the saved roster');
  assert.equal(unchanged.context.data.lastPaymentCheck,'2026-12-24T11:30:00Z','the payment-check timestamp is still saved');
  assert.equal(unchanged.completedPreviews(),1,'the loading preview completes after a no-change check');

  const changed=await pollFixture({newReceipts:1,inFlightLoads:1});
  assert.equal(changed.reloads(),0,'a receipt change waits for the login roster request instead of starting a duplicate');
  assert.equal(changed.context.paymentDashboardRefreshPending,true,'the successful receipt change is queued for version verification');
  changed.context.loginDashboardLoadsInFlight=0;
  assert.equal(changed.context.consume(),true,'the pending check schedules one dashboard version check after the original load');
  assert.equal(changed.reloads(),1,'the changed receipt causes exactly one dashboard verification');
  assert.equal(changed.context.consume(),false,'the same receipt change cannot schedule a duplicate refresh');
  changed.context.paymentDashboardRefreshPending=true;changed.context.sessionToken='';
  assert.equal(changed.context.consume(),false,'a pending payment refresh cannot run after staff sign out');
  assert.equal(changed.context.paymentDashboardRefreshPending,false,'sign-out clears the pending refresh safely');
  console.log('Payment refresh race passed: unchanged checks avoid reloads; changed checks wait for the in-flight dashboard and trigger one verification.');
})().catch(error=>{console.error(error);process.exitCode=1;});
