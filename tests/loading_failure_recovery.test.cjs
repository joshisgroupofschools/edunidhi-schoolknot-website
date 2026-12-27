'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const fn=name=>{const start=source.indexOf(`function ${name}(`),end=source.indexOf('\nfunction ',start+10);assert.ok(start>=0&&end>start,`${name} function exists`);return source.slice(start,end);};
const postTransport=fn('callApiPost');
const apiTransport=fn('callApi');
assert.match(postTransport,/action==='dashboard'\|\|action==='data'\?45000/,'cold saved-roster POST reads get enough time to finish before the client reports missing data');
assert.match(apiTransport,/action==='dashboard'\|\|action==='data'\?45000/,'legacy saved-roster reads use the same cold-cache timeout');
const stopRotation=fn('stopInchargeFactRotation');
const hide=fn('hideInchargeUpdateOverlay');
const recover=fn('recoverSavedData');
let rotationCleared=false,refreshCleared=false,statuses=[],freshness=[];
let renderedSaved=0,staleWarnings=0,retriesScheduled=0;
const overlay={hidden:false,classList:{remove(){}}};
const rows={innerHTML:''};
const update={disabled:true,textContent:'Updating'};
const counts=Object.fromEntries(['inchargeCardsCount','inchargeSlipsCount','inchargeActionCount','inchargeCollectCardsCount','inchargeCollectSlipsCount','inchargeGivenCount'].map(id=>[id,{textContent:'Loading...'}]));
const context=vm.createContext({loginStatsPreviewActive:true,loginStatsTimer:11,loginFactRotationTimer:12,loginFactRotationActive:true,loginRefreshTimer:13,loginRefreshInProgress:true,loginRefreshVerified:false,loginPaymentDeltaInFlight:false,loginPaymentDeltaWarning:'',sessionToken:'session',data:null,
  clearInterval(id){if(id===12)rotationCleared=true;if(id===13)refreshCleared=true;},stopInchargeFactRotation:null,
  document:{getElementById(id){return id==='inchargeUpdateOverlay'?overlay:id==='studentRows'?rows:id==='update'?update:counts[id]||{textContent:''};}},
  safe:value=>String(value??''),finishLoginRefreshIfVerified(){},startLoginPaymentDelta(){context.loginPaymentDeltaInFlight=true;},
  finishLoginStatsPreviewIfReady(){if(context.loginStatsPreviewActive&&context.loginStatsDashboardReady&&context.data){context.loginStatsPreviewActive=false;overlay.hidden=true;}},
  status:(...args)=>statuses.push(args),setInchargeFreshnessNotice:(...args)=>freshness.push(args),isInChargeLogin:()=>true,currentAccessGroup:()=> 'SSC 1-5',
  cacheCurrentData(){},renderData(){renderedSaved++;},showStaleDataWarning(){staleWarnings++;},scheduleStaleDashboardRetry(){retriesScheduled++;},lockWebsite(){throw Error('unexpected logout')},
});
vm.runInContext(`${stopRotation}\n${hide}\n${recover}\nthis.recover=recoverSavedData;this.hide=hideInchargeUpdateOverlay`,context);
context.recover(new Error('dashboard timed out'));
assert.equal(overlay.hidden,true,'terminal cold dashboard failure closes the login fact overlay');
assert.equal(context.loginStatsPreviewActive,false,'failed cold load cannot leave a fact preview active forever');
assert.equal(rotationCleared,true,'fact rotation stops when its loading overlay is dismissed');
assert.equal(context.loginRefreshInProgress,false,'a terminal failure releases the refresh guard so staff can retry');
assert.equal(context.loginRefreshTimer,null,'the failed refresh timer is cleared before retry');
assert.equal(update.disabled,false,'staff can retry after dashboard failure');
assert.match(rows.innerHTML,/Could not load students\. Tap refresh to try again\./,'the workspace shows an actionable failure instead of an empty hang');
assert.equal(counts.inchargeCardsCount.textContent,'Unavailable');
assert.equal(statuses.length,1);
assert.equal(freshness.length,1);
assert.equal(refreshCleared,true);
context.data={groups:{'SSC 1-5':[{admission:'SAVED-1'}]},dashboardStale:false};
context.loginStatsPreviewActive=true;context.loginStatsDashboardReady=false;context.loginPaymentDeltaInFlight=false;context.loginRefreshInProgress=false;
context.recover(new Error('dashboard timed out after cached load'));
assert.equal(overlay.hidden,true,'cached login closes its progress preview after dashboard failure');
assert.equal(context.loginStatsPreviewActive,false,'cached roster keeps the page useful without a stuck fact overlay');
assert.equal(context.data.dashboardStale,true,'cached records are marked stale after refresh failure');
assert.equal(renderedSaved,1,'saved rows remain rendered while refresh recovery runs');
assert.equal(staleWarnings,1,'staff can see that the saved roster may be out of date');
assert.equal(retriesScheduled,1,'cached roster failures schedule a bounded retry');
console.log('Loading failure regression passed: a cold dashboard failure exits the fact overlay, stops rotation, exposes retry, and marks queue counts unavailable.');
