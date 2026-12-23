const SCRIPT_URL='https://script.google.com/macros/s/AKfycbzp3xB9EVdSsgjizwUrGb6rRQG3baz_dbgpmfGI_OiedIGoyUhLaBy758YcJRXHLnVUuA/exec';
const APP_BUILD='2026-12-23-r251-permission-messages-facts';
let inchargeStatsFromCache=false,inchargeStatsSavedAt=0;
let data=null,pollTimer=null,authTimer=null,sessionTimer=null,backgroundRefreshTimer=null,backgroundRefreshInFlight=false,backgroundRefreshFailures=0,warmConnectionTimer=null,warmConnectionInFlight=false,searchRenderTimer=null,sessionToken='',pinDigits='',authChallenge='',callbackNumber=0,pollInFlight=false,dataRequestGeneration=0,pendingLoginGroup='',filtersApplied=false,loginSubmitting=false,paymentAnalyticsSelectedGroups=[],paymentAnalyticsRequest=0,paymentAnalyticsSelectedMonths=[],paymentAnalyticsDraftMonths=null,selectedWorkMonth='',inchargeGroupProgress=null,inchargeProgressLoading=false,loginStatsPreviewActive=false,loginStatsDashboardReady=false,loginStatsLoaded=false,loginStatsPaymentCheckDone=false,loginStatsAwaitingDashboard=false,loginStatsStartedAt=0,loginStatsTimer=null,loginFactRotationTimer=null,loginFactRotationIndex=0,loginFactRotationActive=false,loginPaymentInsights=null,loginPaymentInsightsLoading=false,loginPaymentInsightsGroup='',loginPaymentDeltaInFlight=false,loginPaymentDeltaStarted=false,dashboardVersionVerificationAfterPayment=false,loginPaymentDeltaWarning='',loginPaymentDeltaTimer=null,loginPaymentDeltaBusyRetries=0,loginRefreshInProgress=false,loginRefreshVerified=false,loginRefreshStartedAt=0,loginRefreshTimer=null,loginBootstrapRefreshAttempted=false,activeLedgerAdmission='';
let initialDashboardRetryCount=0,initialDashboardRetryTimer=null,staleDashboardRetryCount=0,staleDashboardRetryTimer=null;
let loginStatsFactsSkipped=false,currentWorkCounts=null,loginFactItemsCache=null;
window.__edunidhiJsonp=window.__edunidhiJsonp||{};

const DATA_CACHE_DB='edunidhi-device-cache',DATA_CACHE_STORE='snapshots',DATA_CACHE_KEY='latest-verified-dashboard';
const TABLE_COLUMNS=[['student','Student Details'],['lastPaid','Last Paid'],['dueTillDate','Due Till Date'],['permissionDate','Permission Till'],['actions','Actions']];
const COLUMN_KEYS=TABLE_COLUMNS.map(([key])=>key);
let sortState={key:'dueTillDate',descending:true},filteredStudents=[],monthGroupFilter='ALL',rowLimit=100,permissionActionStudent=null,filterCountPreview=null,filterDraftOriginal=null;
const studentComponentsCache=new WeakMap(),monthAmountsCache=new WeakMap(),pastDueMonthAmountsCache=new WeakMap(),studentSearchCache=new WeakMap();
const pastDueTotalCache=new WeakMap(),automaticPermissionDateCache=new WeakMap(),studentTierCache=new WeakMap(),studentDueStatusCache=new WeakMap(),permissionRecordsCache=new WeakMap();

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(value||0));
const summaryMoney=value=>{const amount=Number(value||0),absolute=Math.abs(amount);if(absolute>=10000000)return `₹${(amount/10000000).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')} Cr`;if(absolute>=10000)return `₹${(amount/100000).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')}L`;return money(amount);};
const safe=value=>String(value==null?'':value);
function indiaDateTime(value){const date=new Date(value);return Number.isNaN(date.getTime())?'Not updated yet':date.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});}
function indiaTimeSeconds(value){const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit'});}
function lastVerifiedDataTimestamp(dashboard=data){if(!dashboard)return '';const full=Date.parse(dashboard.lastSuccess||''),payment=Date.parse(dashboard.lastPaymentCheck||'');return !dashboard.dashboardStale&&Number.isFinite(payment)&&(!Number.isFinite(full)||payment>full)?dashboard.lastPaymentCheck:dashboard.lastSuccess||dashboard.lastPaymentCheck||'';}
function lastVerifiedDataLabel(dashboard=data){const stamp=lastVerifiedDataTimestamp(dashboard);return stamp?indiaDateTime(stamp):'Not updated yet';}
function setInchargeFreshnessNotice(message,{state='current',retry=false}={}){if(!isInChargeLogin())return;const notice=document.getElementById('inchargeSimpleNotice');if(!notice)return;notice.replaceChildren();notice.className=`incharge-freshness is-${state}`;const text=document.createElement('span');text.textContent=message;notice.append(text);if(retry){const button=document.createElement('button');button.type='button';button.className='incharge-freshness-retry';button.textContent='Retry';button.setAttribute('aria-label','Retry payment update');button.onclick=retryInchargePaymentUpdate;notice.append(button);}}
function refreshInchargeFreshnessNotice(){if(!isInChargeLogin())return;if(loginPaymentDeltaWarning){const stamp=lastVerifiedDataTimestamp(data),parsed=Date.parse(stamp||''),time=Number.isFinite(parsed)?new Date(parsed).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}):'';setInchargeFreshnessNotice(`Payments not updated${time?` · Last checked ${time}`:''}`,{state:'failed',retry:true});return;}if(!data){setInchargeFreshnessNotice('Loading student list…',{state:'updating'});return;}if(loginStatsAwaitingDashboard||data.dashboardStale||loginRefreshInProgress||loginPaymentDeltaInFlight){setInchargeFreshnessNotice('Updating latest payments…',{state:'updating'});return;}const stamp=lastVerifiedDataTimestamp(data),parsed=Date.parse(stamp||'');if(!Number.isFinite(parsed)){setInchargeFreshnessNotice('Checking latest payments…',{state:'updating'});return;}const elapsed=Date.now()-parsed,time=new Date(parsed).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'});setInchargeFreshnessNotice(elapsed<60000?'✓ Payments updated just now':`✓ Payments updated ${time}`,{state:'current'});}
function retryInchargePaymentUpdate(){loginPaymentDeltaWarning='';loginPaymentDeltaStarted=false;if(data?.dashboardStale)loadData({refresh:true});else startLoginPaymentDelta({manual:true});}

function status(label,detail,error=false){
  const inchargeView=isInChargeLogin();
  if(inchargeView){if(error)setInchargeFreshnessNotice(safe(detail)||'Could not complete that action. Please try again.',{state:'failed'});else refreshInchargeFreshnessNotice();label='Payment status';detail='';error=false;}
  const ktsStatus=data?.ktsFollowupStatus,ktsFailed=Array.isArray(ktsStatus?.failedSchools)?ktsStatus.failedSchools:[];
  if(ktsStatus?.status==='failure'&&ktsFailed.length){const schools=ktsFailed.map(id=>id==='KAKATIYA'?'Kakatiya School':id==='SRI_GAYATRI'?'Sri Gayatri School':id).join(' and ');label='School follow-up refresh failed';detail=`${schools} still show their last saved figures. Tap UPDATE NOW to retry.`;error=true;}
  if(inchargeView&&ktsStatus?.status==='failure'&&ktsFailed.length)setInchargeFreshnessNotice('Some school payment updates are delayed. Retry shortly.',{state:'failed',retry:true});
  document.getElementById('statusText').textContent=label;
  const syncStamp=lastVerifiedDataTimestamp(data);const synced=syncStamp&&['Connected to Google Sheets','Saved balances ready','Payments checked','Last updated'].includes(label)?`Synced ${indiaTimeSeconds(syncStamp)}`:'';
  document.getElementById('statusDetail').textContent=inchargeView?'':synced||(data?.lastSuccess?`${detail||''}${detail?' · ':''}Last synced ${indiaTimeSeconds(data.lastSuccess)}`:detail||'');
  const staleWarning=Boolean(data?.dashboardStale)&&label==='Showing saved balances';
  document.getElementById('statusPill').classList.toggle('error',error&&!staleWarning);
  document.getElementById('statusPill').classList.toggle('warning',staleWarning);
  document.getElementById('errorText').textContent=error?detail||'There was a problem.':'';
}
function positionHeaderMenu(){const menu=document.getElementById('headerMenu'),button=document.getElementById('headerMenuToggle');if(!menu||menu.hidden||!button)return;const rect=button.getBoundingClientRect(),width=Math.min(360,window.innerWidth-16),right=Math.max(8,window.innerWidth-rect.right);menu.style.top=`${Math.min(window.innerHeight-80,rect.bottom+6)}px`;menu.style.right=`${right}px`;menu.style.width=`${width}px`;}
function toggleHeaderMenu(){const menu=document.getElementById('headerMenu'),button=document.getElementById('headerMenuToggle'),open=menu.hidden;menu.hidden=!open;button.setAttribute('aria-expanded',String(open));if(open)requestAnimationFrame(positionHeaderMenu);}
function closeHeaderMenu(){const menu=document.getElementById('headerMenu'),button=document.getElementById('headerMenuToggle');if(menu)menu.hidden=true;if(button)button.setAttribute('aria-expanded','false');}
function toggleManagementMobileMenu(){const panel=document.getElementById('managementMobileActions'),button=document.getElementById('managementMobileMenuToggle');if(!panel||!button)return;const open=!panel.classList.contains('open');panel.classList.toggle('open',open);button.setAttribute('aria-expanded',String(open));}
function closeManagementMobileMenu(){const panel=document.getElementById('managementMobileActions'),button=document.getElementById('managementMobileMenuToggle');if(panel)panel.classList.remove('open');if(button)button.setAttribute('aria-expanded','false');}
document.addEventListener('click',event=>{if(!event.target.closest('.top'))closeHeaderMenu();});
document.addEventListener('keydown',event=>{
  const modal=Array.from(document.querySelectorAll('.modal:not([hidden])')).pop()||null;
  const pin=document.getElementById('pinOverlay'),dialog=modal||(pin&&!pin.hidden?pin:null);
  if(event.key==='Escape'){
    if(modal){event.preventDefault();const close=modal.querySelector('.close');if(close)close.click();else modal.hidden=true;return;}
    closeHeaderMenu();return;
  }
  if(event.key==='Tab'&&dialog){
    const focusable=Array.from(dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')).filter(node=>!node.hidden&&node.getAttribute('aria-hidden')!=='true'&&node.getClientRects().length);
    if(!focusable.length){event.preventDefault();return;}
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
  }
  if((event.key==='Enter'||event.key===' ')&&event.target.matches('th.sortable')){event.preventDefault();event.target.click();}
});
window.addEventListener('resize',positionHeaderMenu);window.addEventListener('scroll',positionHeaderMenu,true);
function showStaleDataWarning(){if(data?.dashboardStale){if(isInChargeLogin()){refreshInchargeFreshnessNotice();return;}const stamp=data.lastSuccess?` Last full update ${indiaDateTime(data.lastSuccess)}.`:'';status('Showing saved balances',`This student list may be out of date.${stamp} Press UPDATE NOW before changing records.`,true);}}
function showLoginPaymentDeltaWarning(){if(!loginPaymentDeltaWarning)return;if(isInChargeLogin()){refreshInchargeFreshnessNotice();restorePaymentRefreshButton();return;}status('Payments not updated','Your saved student figures are still available. Press UPDATE NOW to check again.',true);}

function openDeviceCache(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window)){reject(new Error('Device cache unavailable'));return;}const request=indexedDB.open(DATA_CACHE_DB,1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(DATA_CACHE_STORE))request.result.createObjectStore(DATA_CACHE_STORE);};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Could not open device cache'));});}
function readDeviceCache(key=DATA_CACHE_KEY){return openDeviceCache().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction(DATA_CACHE_STORE,'readonly'),request=tx.objectStore(DATA_CACHE_STORE).get(key);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error||new Error('Could not read device cache'));tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||new Error('Could not read device cache'));};}));}
function writeDeviceCache(value,key=DATA_CACHE_KEY){openDeviceCache().then(db=>new Promise(resolve=>{const tx=db.transaction(DATA_CACHE_STORE,'readwrite');tx.objectStore(DATA_CACHE_STORE).put(value,key);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=tx.onabort=()=>{db.close();resolve();};})).catch(()=>{});}
function clearPrivateDeviceCache(){try{for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i)||'';if(key.startsWith('edunidhi_saved_data')||key.startsWith('edunidhi-group-progress-')||key.startsWith('edunidhi-payment-analytics-')||key.startsWith('edunidhi-payment-insights-'))localStorage.removeItem(key);}}catch(error){console.warn('Could not clear every saved finance item from this browser.',error);}try{indexedDB.deleteDatabase(DATA_CACHE_DB);}catch(error){console.warn('Could not request deletion of the saved finance database.',error);}}
function currentAccessGroup(){return safe(sessionStorage.getItem('edunidhi_login_group')||'All Groups');}
function currentAccessGroups(){const group=currentAccessGroup();return group==='All Groups'?null:group==='SSC 1-5 + SSC 6-10 + CBSE 1-10'?['SSC 1-5','SSC 6-10','CBSE 1-10']:[group];}
function accessGroupHas(group){const allowed=currentAccessGroups();return !allowed||allowed.includes(displayGroup(group));}
function studentMatchesAccessGroup(student,selected){if(!selected||selected==='All')return true;if(isInChargeLogin()&&selected===currentAccessGroup())return accessGroupHas(student.group);return displayGroup(student.group)===selected;}
function isInChargeLogin(){return Boolean(sessionStorage.getItem('edunidhi_session'))&&currentAccessGroup()!=='All Groups';}
function syncManagementGroupSelect(){const select=document.getElementById('managementGroupSelect'),source=document.getElementById('groupFilter');if(!select||!source)return;const value=source.value||'All';select.replaceChildren(...Array.from(source.options,option=>new Option(option.textContent,option.value)));if(!Array.from(select.options).some(option=>option.value===value))select.add(new Option(value==='All'?'All Groups':value,value));select.value=value;}
function updateActiveFilterSummary(){const target=document.getElementById('activeFilterSummary');if(target)target.textContent=[['groupFilter','All Groups'],['feeStatus','All Fee Statuses'],['monthFilter','All Months'],['paidFilter','All Paid Activity'],['permissionFilter','All Students']].map(([id,fallback])=>filterSummaryLabel(id,fallback)).join(' · ');}
function selectManagementGroup(value){if(isInChargeLogin())return;const source=document.getElementById('groupFilter');if(!source||!Array.from(source.options).some(option=>option.value===value))return;source.value=value;sessionStorage.setItem('edunidhi_selected_group_filter',value);const visible=document.getElementById('groupFilterVisible');if(visible)visible.value=value;filtersApplied=true;pendingLoginGroup='';rowLimit=100;monthGroupFilter='ALL';sortState={key:'dueTillDate',descending:true};filteredStudents=[];showInchargeMotivation();updateToleranceButton();updateActiveFilterSummary();refreshFilterCounts();renderRows({refreshCounts:false});}
function prepareManagementLoginDefaults(){if(currentAccessGroup()!=='All Groups')return;sessionStorage.setItem('edunidhi_selected_group_filter','All');const group=document.getElementById('groupFilter');if(group)group.value='All';for(const [id,value] of [['feeStatus','ALL'],['monthFilter','All'],['dueFilter','ALL'],['paidFilter','ALL'],['permissionFilter','ALL']]){const field=document.getElementById(id);if(field)field.value=value;}filtersApplied=true;rowLimit=100;updateActiveFilterSummary();}
function applyAccessVisibility(){const authenticated=Boolean(sessionStorage.getItem('edunidhi_session')),inCharge=isInChargeLogin(),menuButton=document.getElementById('headerMenuToggle'),groupField=document.getElementById('groupFilterField'),group=currentAccessGroup(),managementGroup=document.getElementById('managementGroupSelect');document.body.classList.toggle('incharge-mode',inCharge);document.body.classList.toggle('management-mode',authenticated&&!inCharge);if(menuButton)menuButton.hidden=!authenticated||inCharge;if(groupField)groupField.hidden=authenticated;if(managementGroup)managementGroup.hidden=!authenticated||inCharge;['filterButton','howToButton','scheduleButton','myGroupDataButton'].forEach(id=>{const button=document.getElementById(id);if(button)button.hidden=inCharge;});['toleranceButton','bulkPermissionButton','loginAuditButton','paymentAnalyticsButton'].forEach(id=>{const button=document.getElementById(id);if(button)button.hidden=!authenticated||inCharge;});const update=document.getElementById('update'),logout=document.getElementById('logoutButton'),adminLogout=document.getElementById('adminLogoutButton'),work=document.getElementById('inchargeWork'),heading=document.getElementById('inchargeWorkHeading'),headerTitle=document.getElementById('workHeaderTitle');if(update){update.hidden=!authenticated;update.textContent='↻';update.setAttribute('aria-label',inCharge?'Update my school group data':'Update SchoolKnot data now');}if(logout)logout.hidden=!authenticated||!inCharge;if(adminLogout)adminLogout.hidden=!authenticated||inCharge;if(work)work.hidden=!authenticated;if(heading)heading.hidden=authenticated;if(headerTitle){headerTitle.hidden=!authenticated;headerTitle.textContent=inCharge?group:(document.getElementById('groupFilter')?.value==='All'?'All Groups':document.getElementById('groupFilter')?.value||'All Groups');}if(inCharge){const source=document.getElementById('groupFilter'),visible=document.getElementById('groupFilterVisible');if(source)source.value=group;if(visible){if(!Array.from(visible.options).some(option=>option.value===group))visible.replaceChildren(new Option(group,group));visible.value=group;}}syncManagementGroupSelect();}
function scopedDashboardCacheKey(){return `${DATA_CACHE_KEY}:${currentAccessGroup()}`;}
function scopedDashboardStorageKey(){return `edunidhi_saved_data_v2_${currentAccessGroup().replace(/[^A-Za-z0-9_-]/g,'_')}`;}
function readLegacyDashboardCache(){const group=currentAccessGroup(),keys=[scopedDashboardStorageKey(),...(group==='All Groups'?['edunidhi_saved_data_v1','edunidhi_saved_data']:[])],candidates=keys.flatMap(key=>[localStorage.getItem(key),sessionStorage.getItem(key)]).map(value=>{try{return JSON.parse(value||'null');}catch(ignored){return null;}}).filter(value=>value?.data&&dashboardMatchesAccessGroup(value.data));return candidates.sort((a,b)=>Number(b.savedAt||0)-Number(a.savedAt||0))[0]||null;}
function dashboardMatchesAccessGroup(snapshot){const expected=currentAccessGroup(),allowed=currentAccessGroups();if(expected==='All Groups')return true;if(!snapshot||snapshot.accessGroup!==expected||!Array.isArray(snapshot.groupNames))return false;const names=Object.keys(snapshot.groups||{});return snapshot.groupNames.length===allowed.length&&allowed.every(name=>snapshot.groupNames.includes(name)&&names.includes(name))&&names.length===allowed.length;}
function cacheCurrentData(){if(!data)return;writeDeviceCache({savedAt:Date.now(),data},scopedDashboardCacheKey());}

function callApi(action,extraParams={},attempt=0){
  return new Promise((resolve,reject)=>{
    const number=++callbackNumber,callbackName=`cb${number}`,callbackPath=`__edunidhiJsonp.${callbackName}`;
    const script=document.createElement('script');let settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);delete window.__edunidhiJsonp[callbackName];script.remove();error?reject(error):resolve(value);};
    window.__edunidhiJsonp[callbackName]=result=>finish(null,result);
    script.referrerPolicy='no-referrer';
    script.onerror=()=>{const error=new Error('Private data service did not respond.');error.retryable=true;finish(error);};
    const query=new URLSearchParams({api:action,callback:callbackPath,token:sessionToken,...extraParams,_:String(Date.now())});
    script.src=`${SCRIPT_URL}?${query.toString()}`;
    // A page read must fail promptly and leave the saved copy usable. The
    // 3-minute legacy timeout made a cold/unsupported browser look hung; cloud
    // extraction status keeps its longer window because a run can take time.
    const timeoutMs=action==='warm'?8000:action==='dashboardVersion'||action==='groupProgress'?8000:action==='status'?12000:action==='dashboard'?12000:action==='data'?15000:action==='paymentDelta'?35000:action==='rebuildDashboard'?120000:90000;
    const timer=setTimeout(()=>finish(new Error('The Google Sheet is taking longer than usual to respond.')),timeoutMs);
    document.head.append(script);
  }).catch(error=>{
    // The plain dashboard endpoint is a fallback for the compressed route.
    // Two retries made a failed login read leave staff staring at Loading for
    // over a minute; allow just one short retry for this fallback.
    if(error.retryable&&(action==='data'||action==='status')&&attempt<(action==='data'?1:2))return new Promise(resolve=>setTimeout(resolve,700*(attempt+1))).then(()=>callApi(action,extraParams,attempt+1));
    throw error;
  });
}

// Warm Apps Script before a user submits their PIN. Its first request after
// idle can pay a cold-start delay; this endpoint returns no private data.
function warmApiConnection(){
  if(sessionToken||document.hidden||warmConnectionInFlight)return;
  warmConnectionInFlight=true;
  callApi('warm').catch(()=>{}).finally(()=>{warmConnectionInFlight=false;});
}
function startApiWarmup(){
  warmApiConnection();
  clearInterval(warmConnectionTimer);
  warmConnectionTimer=setInterval(warmApiConnection,4*60*1000);
}

function dashboardSnapshotChanged(version){
  if(!version||!data)return false;
  if(version.lastSuccess&&String(version.lastSuccess)!==String(data.lastSuccess||''))return true;
  const group=currentAccessGroup();
  if(group&&group!=='All Groups'){
    const serverCount=Number(version.groupCounts?.[group]);
    const localCount=Array.isArray(data.groups?.[group])?data.groups[group].length:NaN;
    return Number.isFinite(serverCount)&&Number.isFinite(localCount)&&serverCount!==localCount;
  }
  const serverCount=Number(version.totalStudents),localCount=Number(data.totalStudents);
  return Number.isFinite(serverCount)&&serverCount>0&&Number.isFinite(localCount)&&serverCount!==localCount;
}

async function reconcileDashboardWorkflowChanges(dashboard,baseRevision,targetRevision){
  let appliedRevision=Number(baseRevision||0);
  try{
    let target=Number(targetRevision);
    if(!Number.isFinite(target)){const latest=await callApi('dashboardVersion');if(!latest?.ok)return appliedRevision;target=Number(latest.data?.workflowRevision||0);}
    if(target<=appliedRevision)return appliedRevision;
    const delta=await callApi('workflowChanges',{since:String(appliedRevision)});
    if(delta?.ok&&delta.data&&!delta.data.reset){applyWorkflowChangesToDashboard(dashboard,delta.data.changes||[]);appliedRevision=Number(delta.data.to??target);}
  }catch(error){console.warn(`[Edunidhi ${APP_BUILD}] could not sync saved staff changes yet`,error);}
  return appliedRevision;
}

async function fetchDashboardData({force=false}={}){
  // A stale local copy must always re-read the server dashboard, even when its
  // lightweight revision matches. Otherwise a successful payment check with no
  // new receipts could leave this tab read-only forever.
  if(!force&&data?.dashboardRevision&&!data?.dashboardStale){
    let version=null;try{version=await callApi('dashboardVersion');}catch(error){console.warn(`[Edunidhi ${APP_BUILD}] dashboard version check failed; trying the saved roster endpoint`,error);}
    if(version?.ok&&version.data?.revision){
      const targetWorkflowRevision=Number(version.data.workflowRevision||0),localWorkflowRevision=Number(data.workflowRevision||0);
      let appliedWorkflowChanges=false;
      if(targetWorkflowRevision>localWorkflowRevision){
        const delta=await callApi('workflowChanges',{since:String(localWorkflowRevision)});
        if(delta?.ok&&delta.data){
          if(delta.data.reset)return fetchDashboardData({force:true});
          const changes=delta.data.changes||[];applyWorkflowChangesToDashboard(data,changes);appliedWorkflowChanges=true;
          data.workflowRevision=Number(delta.data.to??targetWorkflowRevision);
        }
      }
      const oldSnapshot=String(data.dashboardRevision).split(':g')[0],newSnapshot=String(version.data.revision).split(':g')[0],snapshotChanged=oldSnapshot!==newSnapshot;
      // Workflow-only writes advance the lightweight generation. Apply their
      // deltas without downloading the full roster, which can briefly replace
      // a just-saved STOP/SEND action with an older dashboard snapshot.
      const serverSnapshotChanged=dashboardSnapshotChanged(version.data);
      if(!snapshotChanged&&!serverSnapshotChanged&&(version.data.revision===data.dashboardRevision||appliedWorkflowChanges))return {ok:true,unchanged:true,revision:version.data.revision,workflowRevision:Number(data.workflowRevision||0),lastSuccess:version.data.lastSuccess||data.lastSuccess||'',lastPaymentCheck:version.data.lastPaymentCheck||data.lastPaymentCheck||''};
    }
  }
  const loadPlainDashboard=async()=>{const plain=await callApi('data');if(plain?.ok){if(!dashboardMatchesAccessGroup(plain.data))return {ok:false,error:'The saved dashboard does not match this passcode\'s school group. Sign in again.'};plain.workflowRevision=await reconcileDashboardWorkflowChanges(plain.data,plain.workflowRevision??plain.data?.workflowRevision??0,plain.latestWorkflowRevision);}return plain;};
  let result;
  try{result=await callApi('dashboard');}catch(error){try{return await loadPlainDashboard();}catch(ignored){throw error;}}
  if(result?.ok&&result.encoding==='gzip-base64'&&typeof result.payload==='string'){
    try{
      if(typeof DecompressionStream==='undefined')return await loadPlainDashboard();
      const binary=atob(result.payload),bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const text=await new Response(stream).text();
      const dashboard=JSON.parse(text);
      if(!dashboardMatchesAccessGroup(dashboard))throw new Error('The saved dashboard does not match this passcode\'s school group. Sign in again.');
      const workflowRevision=await reconcileDashboardWorkflowChanges(dashboard,result.workflowRevision??dashboard.workflowRevision??0,result.latestWorkflowRevision);
      return {ok:true,data:dashboard,revision:result.revision||'',workflowRevision};
    }catch(error){if(String(error?.message||'').includes('does not match this passcode')||String(error?.message||'').toLowerCase().includes('session expired'))throw error;return await loadPlainDashboard();}
  }
  // A failed compressed response should not force staff to run a full update.
  if(!result?.ok){const message=String(result?.error||'').toLowerCase();if(message.includes('session expired')||message.includes('does not match this passcode'))return result;return await loadPlainDashboard();}
  return {ok:false,error:'The saved dashboard response was incomplete.'};
}

function applyWorkflowChangesToDashboard(dashboard,changes){
  const byAdmission=new Map();Object.values(dashboard?.groups||{}).flat().forEach(student=>byAdmission.set(String(student.admission||'').trim(),student));
  (Array.isArray(changes)?changes:[]).forEach(change=>{
    if(change?.type==='permissionBulk'){(change.items||[]).forEach(item=>applyWorkflowChangesToDashboard(dashboard,[{...item,type:'permission'}]));return;}
    const student=byAdmission.get(String(change.admission||'').trim());if(!student)return;
    if(change?.type==='actionState'){student.manualActionState=change.state;student.manualActionUpdatedAt=change.updatedAt||'';if(change.cardStatus)student.cardStatus=change.cardStatus;invalidateStudentMetrics(student);return;}
    if(change?.type==='workIssued'){
      if(change.workType==='CARD'){student.cardWorkIssuedPaymentKey=change.paymentKey;student.cardStatus=change.cardStatus||'ISSUED';student.cardStatusUpdatedAt=change.issuedAt||'';}
      else if(change.workType==='MESSAGE'){student.expiringTomorrowMessageKey=change.paymentKey;student.expiringTomorrowMessageSentAt=change.issuedAt||'';}
      else if(change.workType==='GIVEN_MESSAGE'){student.permissionGivenTodayMessageKey=change.paymentKey;student.permissionGivenTodayMessageSentAt=change.issuedAt||'';}
      else if(change.workType==='SLIP_COLLECTED')student.slipCollectedKey=change.paymentKey;
      else if(change.workType==='SLIP_MESSAGE'){student.slipCollectedMessageKey=change.paymentKey;student.slipCollectedMessageSentAt=change.issuedAt||'';}
      else if(change.workType==='PERMISSION_MESSAGE')student.permissionSlipMessageKey=change.paymentKey;
      else student.permissionWorkIssuedPaymentKey=change.paymentKey;return;
    }
    if(change?.type==='workCleared'){
      if(change.workType==='CARD'){student.cardWorkIssuedPaymentKey='';student.cardStatus='';student.cardStatusUpdatedAt=change.updatedAt||'';student.manualActionState='STOP';}
      else if(change.workType==='MESSAGE'){student.expiringTomorrowMessageKey='';student.expiringTomorrowMessageSentAt='';}
      else if(change.workType==='GIVEN_MESSAGE'){student.permissionGivenTodayMessageKey='';student.permissionGivenTodayMessageSentAt='';}
      else if(change.workType==='SLIP_COLLECTED')student.slipCollectedKey='';
      else if(change.workType==='SLIP_MESSAGE'){student.slipCollectedMessageKey='';student.slipCollectedMessageSentAt='';}
      else if(change.workType==='PERMISSION_MESSAGE')student.permissionSlipMessageKey='';
      else student.permissionWorkIssuedPaymentKey='';return;
    }
    if(change?.type!=='permission')return;
    const date=String(change.permissionDate||''),previousDate=String(change.previousDate||''),previousSource=String(student.permissionDateSource||'').toUpperCase(),source=String(change.source||'MANUAL').toUpperCase();
    student.permissionDate=date;
    student.permissionDateSource=source;
    student.permissionDateUpdatedAt=change.updatedAt||student.permissionDateUpdatedAt||'';
    if((previousDate!==date||['BULK','MANUAL_BULK'].includes(previousSource))&&!['BULK','MANUAL_BULK'].includes(source)){student.permissionHistory=Array.isArray(student.permissionHistory)?student.permissionHistory:[];if(!student.permissionHistory.some(item=>String(item.changedAt||'')===String(change.updatedAt||'')&&String(item.permissionDate||'')===date))student.permissionHistory.push({changedAt:change.updatedAt||'',previousDate,permissionDate:date,source});}
    delete student.permissionWorkNoPaymentKey;
    invalidateStudentMetrics(student);
  });
}

function renderPin(){
  const root=document.getElementById('pinDots');root.replaceChildren();
  for(let i=0;i<4;i++){const dot=document.createElement('span');dot.className='pin-dot'+(i<pinDigits.length?' filled':'')+(i===pinDigits.length?' active':'');root.append(dot);}
}

function buildPinKeypad(){
  const root=document.getElementById('pinKeypad');
  [1,2,3,4,5,6,7,8,9,'Clear',0,'Delete'].forEach(value=>{
    const button=document.createElement('button');button.type='button';button.textContent=String(value);
    if(value==='Clear'||value==='Delete')button.className='subtle';
    button.onclick=()=>{if(loginSubmitting)return;if(value==='Clear')pinDigits='';else if(value==='Delete')pinDigits=pinDigits.slice(0,-1);else if(pinDigits.length<4)pinDigits+=String(value);renderPin();if(pinDigits.length===4)unlockWebsite();};
    root.append(button);
  });renderPin();
}

function unlockWebsite(){
  if(pinDigits.length!==4||loginSubmitting)return;loginSubmitting=true;
  document.getElementById('pinError').textContent='Checking passcode securely...';
  authChallenge=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  document.getElementById('loginPin').value=pinDigits;document.getElementById('loginChallenge').value=authChallenge;document.getElementById('pinForm').submit();
  clearTimeout(authTimer);authTimer=setTimeout(()=>{if(authChallenge){authChallenge='';loginSubmitting=false;document.getElementById('pinError').textContent='Sign-in took too long. Enter the passcode again.';}},60000);
}

function receiveAuthResult(event){
  let host='';try{host=new URL(event.origin).hostname.toLowerCase();}catch(e){return;}
  // HtmlService uses generated hosts like n-<id>-script.googleusercontent.com.
  if(host!=='script.google.com'&&!/(?:^|[-.])script\.googleusercontent\.com$/.test(host))return;
  const result=event.data;
  if(!result||result.type!=='edunidhi-auth-result'||!authChallenge||result.challenge!==authChallenge)return;
  authChallenge='';clearTimeout(authTimer);loginSubmitting=false;document.getElementById('loginPin').value='';document.getElementById('loginChallenge').value='';
  if(!result.ok){pinDigits='';renderPin();document.getElementById('pinError').textContent=safe(result.error||'That passcode was not accepted.');return;}
  loginPaymentInsights=null;loginPaymentInsightsLoading=false;loginPaymentInsightsGroup='';loginPaymentDeltaStarted=false;loginPaymentDeltaBusyRetries=0;clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;staleDashboardRetryCount=0;clearTimeout(staleDashboardRetryTimer);staleDashboardRetryTimer=null;
  sessionToken=safe(result.token);loginBootstrapRefreshAttempted=false;initialDashboardRetryCount=0;sessionStorage.setItem('edunidhi_session',sessionToken);
  const accessGroup=safe(result.group||'All Groups'),previousGroup=safe(data?.accessGroup||currentAccessGroup());
  if(previousGroup!==accessGroup){data=null;filteredStudents=[];filtersApplied=false;monthGroupFilter='ALL';paymentAnalyticsSelectedGroups=accessGroup==='All Groups'?[]:[accessGroup];document.getElementById('studentRows').replaceChildren();}
  sessionStorage.setItem('edunidhi_login_group',accessGroup);pendingLoginGroup=accessGroup;if(accessGroup!=='All Groups'){filtersApplied=false;rowLimit=100;}else prepareManagementLoginDefaults();applyAccessVisibility();
  const expiresIn=Math.max(1,Math.min(Number(result.expiresIn)||43200,43200));
  const expiresAt=Date.now()+expiresIn*1000;sessionStorage.setItem('edunidhi_session_expires_at',String(expiresAt));scheduleSessionLock(expiresAt);
  pinDigits='';renderPin();document.getElementById('pinError').textContent='';document.getElementById('pinOverlay').hidden=true;document.getElementById('loginAuditButton').disabled=false;document.getElementById('paymentAnalyticsButton').disabled=false;showLoginStatsPreview();loadData();
}
window.addEventListener('message',receiveAuthResult);

function lockWebsite(message=''){
  const tokenToRevoke=sessionToken||sessionStorage.getItem('edunidhi_session')||'';if(tokenToRevoke)callApi('logout').catch(()=>{});
  clearTimeout(sessionTimer);sessionTimer=null;
  clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;
  clearInterval(backgroundRefreshTimer);backgroundRefreshTimer=null;backgroundRefreshInFlight=false;
  sessionStorage.removeItem('edunidhi_session');sessionStorage.removeItem('edunidhi_session_expires_at');
  sessionStorage.removeItem('edunidhi_login_group');pendingLoginGroup='';
  dataRequestGeneration++;activeLedgerAdmission='';data=null;inchargeGroupProgress=null;loginPaymentInsights=null;loginPaymentInsightsGroup='';clearPrivateDeviceCache();
  closeHeaderMenu();applyAccessVisibility();
  // The server token is revoked above; private rows and browser caches are
  // discarded here so another school session cannot reuse this device's data.
  sessionToken='';pinDigits='';renderPin();
  document.getElementById('studentRows').replaceChildren();
  document.getElementById('ledgerList').replaceChildren();document.querySelectorAll('.modal').forEach(modal=>{modal.hidden=true;});
  document.getElementById('loginAuditModal').hidden=true;
  document.getElementById('lastUpdated').textContent='Not available while locked';
  document.getElementById('pinOverlay').hidden=false;document.getElementById('pinError').textContent=message;document.getElementById('loginAuditButton').disabled=true;document.getElementById('paymentAnalyticsButton').disabled=true;
  loginSubmitting=false;document.getElementById('update').disabled=true;
  clearInterval(pollTimer);pollTimer=null;
  loginRefreshInProgress=false;loginRefreshVerified=false;hideInchargeUpdateOverlay(true);
}

function scheduleSessionLock(expiresAt){
  clearTimeout(sessionTimer);
  const remaining=Number(expiresAt)-Date.now();
  if(!Number.isFinite(remaining)||remaining<=0){lockWebsite('Your session expired. Enter the passcode again.');return;}
  sessionTimer=setTimeout(()=>lockWebsite('Your session expired. Enter the passcode again.'),remaining);
}

function finishDashboardLoad(generation,loadStartedAt,{force=false}={}){
  fetchDashboardData({force}).then(result=>{
    if(generation!==dataRequestGeneration)return;
    if(!result.ok)throw new Error(result.error||'Could not read saved dues.');
    const recoveringStaleDashboard=staleDashboardRetryCount>0;
    // A stale response is still a usable last-verified roster. Render it now
    // and let the incremental payment check / one-minute cache worker continue
    // in the background. Starting a full dashboard rebuild from every login
    // made staff wait minutes and caused duplicate rebuilds across devices.
      if(result.unchanged&&data&&!dashboardMatchesAccessGroup(data))return fetchDashboardData({force:true});
      if(result.unchanged&&data){
      data.dashboardRevision=result.revision;data.workflowRevision=Number(result.workflowRevision??data.workflowRevision??0);data.dashboardStale=false;data.dashboardWarning='';if(result.lastSuccess)data.lastSuccess=result.lastSuccess;if(result.lastPaymentCheck)data.lastPaymentCheck=result.lastPaymentCheck;
      cacheCurrentData();renderData({deferCounts:true});if(!isInChargeLogin())renderUpdateMotivationStats();loginStatsLoaded=true;renderLoginPreviewStat();if(loginStatsAwaitingDashboard){loginStatsAwaitingDashboard=false;loginStatsPaymentCheckDone=true;}finishLoginRefreshIfVerified();refreshInchargeFreshnessNotice();hideInchargeUpdateOverlay();document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);status('Saved figures ready','No student-list reload was needed.');showStaleDataWarning();showLoginPaymentDeltaWarning();if(data.dashboardStale)refreshInchargeFreshnessNotice();const skipPaymentCheck=dashboardVersionVerificationAfterPayment;dashboardVersionVerificationAfterPayment=false;if(!skipPaymentCheck)startLoginPaymentDelta();return;
    }
    if(!dashboardMatchesAccessGroup(result.data))throw new Error("The saved dashboard does not match this passcode\'s school group. Sign in again.");
    if(result.data&&!result.data.dashboardStale){staleDashboardRetryCount=0;clearTimeout(staleDashboardRetryTimer);staleDashboardRetryTimer=null;}data=result.data||{};data.dashboardRevision=result.revision||data.dashboardRevision||'';data.workflowRevision=Number(result.workflowRevision??data.workflowRevision??0);cacheCurrentData();renderData({deferCounts:true});if(!isInChargeLogin())renderUpdateMotivationStats();loginStatsLoaded=true;renderLoginPreviewStat();finishLoginRefreshIfVerified();if(data.dashboardStale)scheduleStaleDashboardRetry();const skipPaymentCheck=dashboardVersionVerificationAfterPayment||recoveringStaleDashboard;dashboardVersionVerificationAfterPayment=false;if(!skipPaymentCheck)startLoginPaymentDelta();
    const elapsed=((performance.now()-loadStartedAt)/1000).toFixed(1),updated=data.lastSuccess?indiaDateTime(data.lastSuccess):'previously saved';
    status('Saved figures ready',`Last updated ${updated}.`);showStaleDataWarning();showLoginPaymentDeltaWarning();if(loginStatsAwaitingDashboard){loginStatsAwaitingDashboard=false;loginStatsPaymentCheckDone=true;}hideInchargeUpdateOverlay();refreshInchargeFreshnessNotice();document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);if(data.dashboardStale)refreshInchargeFreshnessNotice();
    document.getElementById('statusDetail').textContent=data.lastSuccess?`Loaded in ${elapsed}s · Last update ${indiaDateTime(data.lastSuccess)}`:`Loaded in ${elapsed}s · Not synced yet`;document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';
  }).catch(error=>{if(generation!==dataRequestGeneration)return;dashboardVersionVerificationAfterPayment=false;const message=safe(error&&error.message||error).toLowerCase(),retryable=message.includes('taking longer')||message.includes('did not respond');if(isInChargeLogin()&&!data&&retryable&&initialDashboardRetryCount<1){initialDashboardRetryCount++;const notice=document.getElementById('inchargeSimpleNotice');if(notice)setInchargeFreshnessNotice('Loading students…',{state:'updating'});const rows=document.getElementById('studentRows');if(rows)rows.innerHTML='<tr><td colspan="5" class="empty">Loading students... Please wait.</td></tr>';initialDashboardRetryTimer=setTimeout(()=>{if(generation!==dataRequestGeneration)return;const nextGeneration=++dataRequestGeneration;finishDashboardLoad(nextGeneration,performance.now());},1200*initialDashboardRetryCount);return;}recoverSavedData(error);if(data?.dashboardStale)scheduleStaleDashboardRetry();});
}
function loadData({refresh=false}={}){
  const generation=++dataRequestGeneration,loadStartedAt=performance.now();
  clearTimeout(initialDashboardRetryTimer);initialDashboardRetryTimer=null;
  if(refresh&&!data)initialDashboardRetryCount=0;
  // In-charge staff must be able to trigger a fresh sync even if the first
  // saved-dashboard request is stalled or the device has no local snapshot.
  if(isInChargeLogin())document.getElementById('update').disabled=false;
  // Begin the receipt-only payment check as soon as the session is established; cached figures stay visible.
  if(isInChargeLogin()&&!refresh)startLoginPaymentDelta();
  if(data&&!refresh){
    renderData({deferCounts:true});const stamp=data.lastSuccess?indiaDateTime(data.lastSuccess):'previously saved';document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);status('Saved balances ready',`Last updated ${stamp}. Checking for newer payments.`);showStaleDataWarning();document.getElementById('update').disabled=false;hideInchargeUpdateOverlay();finishDashboardLoad(generation,loadStartedAt);return;
  }
  if(!data){try{const legacy=readLegacyDashboardCache();if(legacy?.data){data=legacy.data;cacheCurrentData();renderData({deferCounts:true});loginStatsLoaded=true;renderLoginPreviewStat();document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);}}catch(ignored){}}
  if(data&&!refresh){
    renderData({deferCounts:true});const stamp=data.lastSuccess?indiaDateTime(data.lastSuccess):'previously saved';document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);status('Saved balances ready',`Saved figures from ${stamp}. Checking for newer figures.`);showStaleDataWarning();document.getElementById('update').disabled=false;finishDashboardLoad(generation,loadStartedAt);return;
  }
  if(!data&&!refresh){
    setInchargeFreshnessNotice('Loading students...');
    status('Loading saved balances','Opening the latest student list.');
    const cacheRead=readDeviceCache(scopedDashboardCacheKey()).catch(()=>null);
      cacheRead.then(cached=>{if(generation!==dataRequestGeneration||data||!cached?.data||!dashboardMatchesAccessGroup(cached.data))return;data=cached.data;cacheCurrentData();renderData({deferCounts:true});loginStatsLoaded=true;renderLoginPreviewStat();document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);document.getElementById('update').disabled=false;status('Saved balances ready',`Last updated ${data.lastSuccess?indiaDateTime(data.lastSuccess):'previously'}. Checking for newer payments.`);showStaleDataWarning();hideInchargeUpdateOverlay();}).catch(()=>{});
    const cacheWait=new Promise(resolve=>setTimeout(()=>resolve(null),120));
    Promise.race([cacheRead,cacheWait]).then(cached=>{
      if(generation!==dataRequestGeneration)return;
      if(cached?.data&&dashboardMatchesAccessGroup(cached.data)){
        data=cached.data;cacheCurrentData();renderData({deferCounts:true});loginStatsLoaded=true;renderLoginPreviewStat();document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);document.getElementById('update').disabled=false;
        const stamp=data.lastSuccess?indiaDateTime(data.lastSuccess):'previously saved';status('Saved balances ready',`Last updated ${stamp}. Checking for newer payments.`);showStaleDataWarning();hideInchargeUpdateOverlay();
      }else status('Loading saved balances','Opening the latest student list.');
      finishDashboardLoad(generation,loadStartedAt);
    });return;
  }
  status(data?'Showing saved data':'Loading saved balances',data?'Saved figures are visible; checking for newer payments.':'Opening the latest student list.');finishDashboardLoad(generation,loadStartedAt,{force:refresh});
}

function finishLoginRefreshIfVerified(){if(!loginRefreshVerified)return;loginRefreshVerified=false;loginRefreshInProgress=false;const button=document.getElementById('update');button.disabled=false;button.textContent='↻';hideInchargeUpdateOverlay(true);}
function scheduleStaleDashboardRetry(){if(staleDashboardRetryTimer||staleDashboardRetryCount>=8||!data?.dashboardStale)return;const delay=Math.min(60000,12000*Math.pow(1.5,staleDashboardRetryCount));staleDashboardRetryCount++;staleDashboardRetryTimer=setTimeout(()=>{staleDashboardRetryTimer=null;if(data?.dashboardStale)loadData({refresh:true});},delay);}
function recoverSavedData(error){if(loginRefreshVerified)finishLoginRefreshIfVerified();hideInchargeUpdateOverlay();const button=document.getElementById('update');button.disabled=false;button.textContent='↻';const message=safe(error&&error.message||error||'');if(message.toLowerCase().includes('session expired')){lockWebsite('Your session expired. Enter the passcode again.');return;}startLoginPaymentDelta();if(data){data.dashboardStale=true;data.dashboardWarning='The latest saved figures could not be loaded. Showing this device’s saved copy.';cacheCurrentData();renderData();showStaleDataWarning();scheduleStaleDashboardRetry();return;}if(isInChargeLogin()){status(loginPaymentDeltaInFlight?'Checking recent payments':'Group data unavailable',loginPaymentDeltaInFlight?'Checking for payments since the last update. Your group list will reload when it finishes.':`Could not load ${currentAccessGroup()} right now.`,true);setInchargeFreshnessNotice(loginPaymentDeltaInFlight?'Updating latest payments…':'Could not load students.',{state:loginPaymentDeltaInFlight?'updating':'failed',retry:!loginPaymentDeltaInFlight});const rows=document.getElementById('studentRows');if(rows)rows.innerHTML='<tr><td colspan="5" class="empty">Could not load students. Tap refresh to try again.</td></tr>';['inchargeCardsCount','inchargeSlipsCount','inchargeActionCount','inchargeCollectCardsCount','inchargeCollectSlipsCount','inchargeGivenCount'].forEach(id=>{const el=document.getElementById(id);if(el&&el.textContent==='Loading...')el.textContent='Unavailable';});return;}status('Saved data unavailable','The latest saved figures could not be opened. The recent-payment check will continue; retry the dashboard shortly.',true);const rows=document.getElementById('studentRows');if(rows)rows.innerHTML='<tr><td colspan="5" class="empty">Saved figures could not be opened. Recent payments are still being checked.</td></tr>';}

function inchargeMotivationFacts(){
  const group=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All');if(group==='All')return[];
  const allowed=currentAccessGroups()||[group],students=allowed.flatMap(name=>Array.isArray(data?.groups?.[name])?data.groups[name]:[]),progress=(inchargeGroupProgress||[]).filter(item=>Number(item.students)>0&&Number(item.progressVersion)>=5),savedRows=progress.filter(item=>allowed.includes(item.group));
  if(!students.length&&!savedRows.length)return[];
  const strength=students.length||savedRows.reduce((sum,item)=>sum+Number(item.students||0),0),noDues=students.length?students.filter(feeClearanceEligible).length:savedRows.reduce((sum,item)=>sum+Number(item.current||0),0),stillDue=Math.max(0,strength-noDues),percentage=strength?Math.round(noDues*100/strength):0,label=group==='SSC 1-5 + SSC 6-10 + CBSE 1-10'?'':` in ${group}`;
  const templates=[
    `${noDues} of ${strength} students${label} have no dues (${percentage}%).`,
    `${stillDue} of ${strength} students${label} still have fees due.`,
    `${percentage}% of students${label} have no dues.`,
    `${noDues} students${label} have no dues.`,
    `${stillDue} students${label} still have fees due.`,
    `${noDues} students${label} have no dues; ${stillDue} still have fees due.`,
    `Out of ${strength} students${label}, ${noDues} have no dues.`,
    `${percentage}% have no dues: ${noDues} students${label}.`,
    `${stillDue} students${label} have fees due.`,
    `${noDues} students${label} are clear of fees.`,
    `${noDues} students${label} have cleared their fees.`,
    `${stillDue} students${label} have a fee balance.`,
    `${noDues} have no dues; ${stillDue} have fees due${label}.`,
    `${percentage}% have no dues and ${100-percentage}% still have fees due${label}.`,
    `${noDues} of ${strength} students${label} are clear of fees.`,
    `${stillDue} of ${strength} students${label} are yet to clear fees.`,
    `No dues: ${noDues} students${label}. Fees due: ${stillDue}.`,
    `${strength} students${label} in total; ${noDues} have no dues.`,
    `${stillDue} students${label} have fees due (${strength?Math.round(stillDue*100/strength):0}%).`,
    `${noDues} students${label} have no dues (${percentage}%).`
  ];
  return templates;
}
function feeInsightGroups(){
  const allowed=currentAccessGroups(),allowedSet=allowed?new Set(allowed):null;
  const saved=(inchargeGroupProgress||[]).filter(item=>Number(item.progressVersion)>=5&&Number(item.students)>0&&(!allowedSet||allowedSet.has(item.group)));
  const source=saved.length?saved:Object.entries(data?.groups||{}).filter(([group,students])=>Array.isArray(students)&&students.length&&(!allowedSet||allowedSet.has(group))).map(([group,students])=>({group,students:students.length,current:students.filter(feeClearanceEligible).length}));
  return source.map(item=>{const students=Number(item.students)||0,current=Math.max(0,Math.min(students,Number(item.current)||0));return {group:item.group,students,current,due:students-current,percentage:students?Math.round(current*100/students):0};}).sort((a,b)=>b.percentage-a.percentage||b.current-a.current||a.group.localeCompare(b.group));
}
function paymentInsightFacts(){
  const report=loginPaymentInsights;if(!report||report.reconciliation?.verified!==true)return[];
  const facts=[],weekdays=(report.weekdays||[]).filter(item=>Number(item.receipts)>0).sort((a,b)=>Number(b.receipts)-Number(a.receipts));
  const days=(report.days||[]).map(item=>({day:Number(item.day),receipts:Number(item.receipts)||0})),dayBands=Array.from({length:6},(_,index)=>({start:index*5+1,end:index===5?31:index*5+5,receipts:days.filter(item=>item.day>=index*5+1&&item.day<=(index===5?31:index*5+5)).reduce((sum,item)=>sum+item.receipts,0)}));
  if(weekdays.length){const peak=weekdays[0];facts.push(`Most payments are recorded on ${peak.day} (${peak.receipts.toLocaleString('en-IN')} receipts).`);}
  const busiestBand=dayBands.slice().sort((a,b)=>b.receipts-a.receipts)[0];if(busiestBand?.receipts)facts.push(`More payments arrive from day ${busiestBand.start} to ${busiestBand.end} of the month than any other five-day period.`);
  const months=(report.months||[]).filter(item=>Number(item.receipts)>0).sort((a,b)=>Number(b.receipts)-Number(a.receipts));if(months.length)facts.push(`${monthLabel(months[0].month)} has the most recorded payments.`);
  const modes=(report.modes||[]).filter(item=>Number(item.receipts)>0).sort((a,b)=>Number(b.receipts)-Number(a.receipts));if(modes.length)facts.push(`${modes[0].mode} is the most-used payment method.`);
  const timing=report.paymentTiming||{},late=Number(timing.late)||0;
  if(late){const common=Object.entries(timing.lateDaysHistogram||{}).map(([delay,count])=>({delay:Number(delay),count:Number(count)||0})).filter(item=>item.delay>0&&item.count>0).sort((a,b)=>b.count-a.count||a.delay-b.delay)[0];if(common)facts.push(`The most common late payment was ${common.delay} days after its due date.`);facts.push(`Late payments were about ${Math.max(1,Math.round((Number(timing.lateDaysTotal)||0)/late))} days late on average.`);}
  return facts;
}
function feeGroupPerformanceFacts(groups){
  const rows=(Array.isArray(groups)?groups:[]).filter(item=>Number(item.students)>0);if(!rows.length)return[];
  const total=rows.reduce((sum,item)=>sum+Number(item.students),0),clear=rows.reduce((sum,item)=>sum+Number(item.current),0),overall=total?Math.round(clear*100/total):0,ranked=rows.slice().sort((a,b)=>b.percentage-a.percentage||a.group.localeCompare(b.group)),largest=rows.slice().sort((a,b)=>b.students-a.students||a.group.localeCompare(b.group))[0],smallest=rows.slice().sort((a,b)=>a.students-b.students||a.group.localeCompare(b.group))[0],mostClear=rows.slice().sort((a,b)=>b.current-a.current||a.group.localeCompare(b.group))[0],mostDue=rows.slice().sort((a,b)=>b.due-a.due||a.group.localeCompare(b.group))[0],facts=[];
  facts.push(`${clear} of ${total} students have no dues or are within the allowed balance (${overall}%).`,`${total-clear} students still have fees due.`,`${ranked[0].group} has the highest clear-fee rate (${ranked[0].percentage}%).`,`${ranked[ranked.length-1].group} has the lowest clear-fee rate (${ranked[ranked.length-1].percentage}%).`);
  if(ranked.length>1)facts.push(`The gap between the highest and lowest clear-fee rates is ${ranked[0].percentage-ranked[ranked.length-1].percentage} points.`);
  facts.push(`${largest.group} is the largest group, with ${largest.students} students.`,`${smallest.group} is the smallest group, with ${smallest.students} students.`,`${mostClear.group} has the most students with fees clear or within the allowed balance (${mostClear.current}).`,`${mostDue.group} has the most students with fees due (${mostDue.due}).`,`${rows.filter(item=>item.percentage>=50).length} of these groups have at least half their students clear or within the allowed balance.`,`${rows.filter(item=>item.percentage<25).length} groups have fewer than one in four students clear or within the allowed balance.`);
  const aboveOverall=rows.filter(item=>item.percentage>overall).length;if(rows.length>1)facts.push(`${aboveOverall} of ${rows.length} groups are above the combined clear-fee rate.`);
  const nextMark=item=>(Math.floor((item.percentage+1e-9)/5)+1)*5,weakest=ranked[ranked.length-1],mark=nextMark(weakest),needed=Math.max(0,Math.ceil(mark*weakest.students/100-weakest.current-1e-9));if(needed&&mark<=100)facts.push(`${weakest.group} needs ${needed} more students clear to reach ${mark}%.`);
  return facts;
}
function feeOperationalFacts(){const work=currentWorkCounts;if(!work)return[];const facts=[];if(work.cardPending)facts.push(`${work.cardPending} eligible cards are still waiting to be issued.`);if(work.collectCardPending)facts.push(`${work.collectCardPending} students are in the card follow-up list.`);if(work.slipPending)facts.push(`${work.slipPending} permission slips still need to be issued.`);if(work.actionCount)facts.push(`${work.actionCount} students need a fee follow-up today.`);if(work.messagesPending||work.messagesSent)facts.push(`${work.messagesPending} parent messages remain; ${work.messagesSent} are marked sent today.`);if(work.sendCount||work.stopCount)facts.push(`${work.sendCount} SEND and ${work.stopCount} STOP follow-ups are waiting.`);return facts;}
function feeRosterFacts(){const allowed=isInChargeLogin()?(currentAccessGroups()||[currentAccessGroup()]):(()=>{const group=document.getElementById('groupFilter')?.value||'All';return group==='All'?null:[group];})(),students=allowed?allowed.flatMap(group=>Array.isArray(data?.groups?.[group])?data.groups[group]:[]):allStudents();if(!students.length)return[];const facts=[],oldestCounts=new Map(),weekdays=new Map(),now=Date.now(),recent7=new Set(),recent30=new Set();let noReceipt=0,oldDue=0;for(const student of students){const months=pastDueMonthAmounts(student),oldest=MONTH_ORDER.find(month=>Number(months[month]||0)>0);if(oldest)oldestCounts.set(oldest,(oldestCounts.get(oldest)||0)+1);if(studentComponents(student).some(item=>Number(item.dueTillDateAmount||0)>0&&parseDate(item.dueDate)?.getTime()<=now-60*86400000))oldDue++;const payment=latestPayment(student),date=parseDate(payment?.date);if(!date){noReceipt++;continue;}const day=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long'}).format(date);weekdays.set(day,(weekdays.get(day)||0)+1);const timestamp=Number(payment?.paymentTimestampMs)||date.getTime();if(timestamp<=now&&timestamp>=now-7*86400000)recent7.add(student);if(timestamp<=now&&timestamp>=now-30*86400000)recent30.add(student);}const mostCommonMonth=[...oldestCounts].sort((a,b)=>b[1]-a[1]||MONTH_ORDER.indexOf(a[0])-MONTH_ORDER.indexOf(b[0]))[0];if(mostCommonMonth)facts.push(`${mostCommonMonth[0][0]+mostCommonMonth[0].slice(1).toLowerCase()} is the oldest unpaid month for the most students (${mostCommonMonth[1]}).`);const weekday=[...weekdays].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];if(weekday)facts.push(`Students' latest payments most often fall on ${weekday[0]} (${weekday[1]} students).`);if(recent7.size)facts.push(`${recent7.size} students have a payment recorded in the last 7 days.`);if(recent30.size)facts.push(`${recent30.size} students have a payment recorded in the last 30 days.`);if(noReceipt)facts.push(`${noReceipt} students have no payment receipt on this list.`);if(oldDue)facts.push(`${oldDue} students have dues dated more than 60 days ago.`);return facts;}
function feeInsightItems(){const paymentFacts=paymentInsightFacts(),rosterFacts=feeRosterFacts().filter(fact=>!paymentFacts.length||!(/latest payments most often|last 7 days|last 30 days/.test(fact)));return [...new Set(feeGroupPerformanceFacts(feeInsightGroups()).slice(0,10).concat(paymentFacts,rosterFacts,feeOperationalFacts()))].slice(0,25);}
function renderFeeInsightPanel(grid,title){if(!grid)return;const items=loginFactItemsCache||(loginFactItemsCache=feeInsightItems());loginFactRotationIndex=items.length?loginFactRotationIndex%items.length:0;grid.replaceChildren();if(title)title.hidden=!items.length;const card=document.createElement('div');card.className='incharge-update-stat fee-insight-card';const headline=document.createElement('strong');headline.textContent=items[loginFactRotationIndex]||'Loading saved fee figures?';card.append(headline);if(items.length>1){const position=document.createElement('small');position.className='fee-insight-position';position.textContent=`${loginFactRotationIndex+1} of ${items.length}`;card.append(position);}if(inchargeStatsFromCache){const note=document.createElement('small');note.textContent=`Saved group figures from ${inchargeStatsSavedAt?indiaDateTime(inchargeStatsSavedAt):'your last visit'}.`;card.append(note);}grid.append(card);}
function renderUpdateMotivationStats(){const grid=document.getElementById('inchargeUpdateStats'),title=document.querySelector('.incharge-update-stats-title');renderFeeInsightPanel(grid,title);}
function loginPreviewFacts(){return []}
function startInchargeFactRotation(){if(loginFactRotationTimer)return;loginFactRotationActive=true;renderUpdateMotivationStats();loginFactRotationTimer=setInterval(()=>{if(!loginFactRotationActive)return;const items=loginFactItemsCache||(loginFactItemsCache=feeInsightItems());if(items.length<2)return;loginFactRotationIndex=(loginFactRotationIndex+1)%items.length;renderUpdateMotivationStats();if(loginStatsPreviewActive)renderLoginPreviewStat();},5000);}
function stopInchargeFactRotation(){loginFactRotationActive=false;clearInterval(loginFactRotationTimer);loginFactRotationTimer=null;}
function loadInchargeGroupProgress(force=false){if(!isInChargeLogin()||inchargeProgressLoading)return;const dashboardUpdatedAt=parseDate(data?.lastSuccess)?.getTime()||0;if(!force&&inchargeGroupProgress&&(!dashboardUpdatedAt||(inchargeStatsSavedAt&&inchargeStatsSavedAt>=dashboardUpdatedAt)))return;inchargeProgressLoading=true;callApi('groupProgress').then(result=>{if(result.ok&&Array.isArray(result.data)){const verifiedLocal=(inchargeGroupProgress||[]).filter(item=>Number(item.progressVersion)>=5),fresh=result.data.map(item=>Number(item.progressVersion)>=5?item:(verifiedLocal.find(saved=>saved.group===item.group)||item));inchargeGroupProgress=fresh;loginFactItemsCache=null;inchargeStatsFromCache=false;inchargeStatsSavedAt=Date.now();try{localStorage.setItem('edunidhi-group-progress-v6',JSON.stringify({savedAt:Date.now(),data:fresh}));}catch(ignored){}renderUpdateMotivationStats();showInchargeMotivation();}}).catch(()=>{}).finally(()=>{inchargeProgressLoading=false;if(loginStatsPreviewActive){loginStatsLoaded=Boolean(inchargeGroupProgress||data);renderLoginPreviewStat();finishLoginStatsPreviewIfReady();}});}
function loadManagementLoginStats(){if(isInChargeLogin())return;callApi('groupProgress').then(result=>{if(!result.ok||!Array.isArray(result.data))return;const schoolGroups=new Set(ALL_SCHOOL_GROUPS),saved=result.data.filter(item=>schoolGroups.has(item.group)&&Number(item.progressVersion)>=5&&Number(item.students)>0);if(saved.length){inchargeGroupProgress=saved;loginFactItemsCache=null;inchargeStatsFromCache=false;inchargeStatsSavedAt=Date.now();try{localStorage.setItem('edunidhi-group-progress-v6',JSON.stringify({savedAt:Date.now(),data:saved}));}catch(ignored){}renderUpdateMotivationStats();}}).catch(()=>{}).finally(()=>{if(loginStatsPreviewActive){loginStatsLoaded=Boolean(inchargeGroupProgress||data);renderLoginPreviewStat();finishLoginStatsPreviewIfReady();}});}
function finishLoginStatsPreviewIfReady(){if(!loginStatsPreviewActive||!loginStatsDashboardReady||!data)return;loginStatsPreviewActive=false;clearInterval(loginStatsTimer);loginStatsTimer=null;stopInchargeFactRotation();const overlay=document.getElementById('inchargeUpdateOverlay');if(overlay){overlay.classList.remove('login-stats-preview');overlay.hidden=true;overlay.style.display='';}}
function skipLoginFacts(){if(!loginStatsPreviewActive)return;loginStatsFactsSkipped=true;stopInchargeFactRotation();const title=document.querySelector('.incharge-update-stats-title'),grid=document.getElementById('inchargeUpdateStats');if(title)title.hidden=true;if(grid)grid.replaceChildren();if(data){loginStatsDashboardReady=true;finishLoginStatsPreviewIfReady();return;}document.getElementById('inchargeUpdateTitle').textContent='Opening student list';document.getElementById('inchargeUpdateMessage').textContent='Your saved student figures will appear as soon as they are ready.';}
function showLoginStatsPreview(){
  try{const cached=JSON.parse(localStorage.getItem('edunidhi-group-progress-v6')||'null');if(Array.isArray(cached?.data)&&Date.now()-Number(cached.savedAt)<7*24*60*60*1000){inchargeGroupProgress=cached.data;inchargeStatsFromCache=true;inchargeStatsSavedAt=Number(cached.savedAt)||0;}}catch(ignored){}
  try{const cached=JSON.parse(localStorage.getItem(`edunidhi-payment-insights-v1:${currentAccessGroup()}`)||'null');if(cached?.data?.reconciliation?.verified&&Date.now()-Number(cached.savedAt)<24*60*60*1000){loginPaymentInsights=cached.data;loginPaymentInsightsGroup=currentAccessGroup();}}catch(ignored){}
  loginFactItemsCache=null;loginStatsPreviewActive=true;loginStatsFactsSkipped=false;loginStatsDashboardReady=false;loginStatsLoaded=Boolean(inchargeGroupProgress||data);loginStatsPaymentCheckDone=false;loginStatsAwaitingDashboard=false;loginStatsStartedAt=Date.now();inchargeProgressLoading=false;
  const overlay=document.getElementById('inchargeUpdateOverlay');if(!overlay)return;
  overlay.classList.add('login-stats-preview');overlay.hidden=false;overlay.style.display='grid';
  document.getElementById('inchargeUpdateTitle').textContent='Checking latest payments';
  document.getElementById('inchargeUpdateMessage').textContent='Your student list will open as soon as it is ready.';
  const timer=document.getElementById('inchargeUpdateTimer'),tick=()=>{if(!loginStatsPreviewActive)return;const seconds=Math.floor((Date.now()-loginStatsStartedAt)/1000);if(timer)timer.textContent=seconds>=55?'Still checking. Your student list will open when ready.':`Checking latest payments ? ${String(seconds).padStart(2,'0')} sec`;finishLoginStatsPreviewIfReady();};
  tick();clearInterval(loginStatsTimer);loginStatsTimer=setInterval(tick,1000);startInchargeFactRotation();primeInchargeStatsFromDeviceCache();renderLoginPreviewStat();if(!isInChargeLogin())loadManagementLoginStats();
}
function managementLoginFacts(){return [];}
function renderLoginPreviewStat(){if(!loginStatsPreviewActive)return;const grid=document.getElementById('inchargeUpdateStats'),title=document.querySelector('.incharge-update-stats-title');if(loginStatsFactsSkipped){if(title)title.hidden=true;if(grid)grid.replaceChildren();return;}renderFeeInsightPanel(grid,title);}

function primeInchargeStatsFromDeviceCache(){if(!isInChargeLogin())return;readDeviceCache(scopedDashboardCacheKey()).then(saved=>{if(!saved?.data)return;const group=currentAccessGroup(),allowed=currentAccessGroups()||[group],students=allowed.flatMap(name=>Array.isArray(saved.data.groups?.[name])?saved.data.groups[name]:[]);if(!students.length)return;const current=students.filter(student=>feeClearanceEligible(student)).length,derived={group,progressVersion:5,students:students.length,current,dueStudents:students.length-current,percentage:students.length?Math.round(current*100/students.length):0,lastSuccess:saved.data.lastSuccess||''},rest=(inchargeGroupProgress||[]).filter(item=>item.group!==group&&Number(item.progressVersion)>=5);inchargeGroupProgress=[...rest,derived];loginFactItemsCache=null;inchargeStatsFromCache=true;inchargeStatsSavedAt=Number(saved.savedAt)||0;renderUpdateMotivationStats();renderLoginPreviewStat();}).catch(()=>{});}
function showInchargeMotivation(){
  const group=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All');
  const el=document.getElementById('inchargeMotivation'),inline=document.getElementById('inchargeMotivationInline');
  const allowed=currentAccessGroups()||[group],students=allowed.flatMap(name=>Array.isArray(data?.groups?.[name])?data.groups[name]:[]);if(group==='All'||!students.length){if(el)el.textContent='';if(inline)inline.textContent='';return;}
  const cleared=students.filter(student=>feeClearanceEligible(student)).length;
  const percentage=students.length?Math.round(cleared*100/students.length):0;
  let peers=[];
  if(isInChargeLogin())peers=(inchargeGroupProgress||[]).filter(item=>Number(item.students)>0&&Number(item.progressVersion)>=5).map(item=>({group:item.group,percentage:Number(item.percentage)||0}));
  else peers=ALL_SCHOOL_GROUPS.filter(name=>name!==group&&Array.isArray(data.groups?.[name])&&data.groups[name].length).map(name=>{const rows=data.groups[name],count=rows.filter(student=>feeClearanceEligible(student)).length;return {group:name,percentage:Math.round(count*100/rows.length)};});
  const standings=[...peers.filter(item=>item.group!==group),{group,percentage}].sort((a,b)=>b.percentage-a.percentage);
  const best=standings[0],next=standings[1],tied=standings.filter(item=>item.percentage===percentage);
  const text=tied.length>1?`${tied.map(item=>item.group).join(' and ')} are tied at ${percentage}% of students have no dues.`:best?.group===group?(next?`${group} leads: ${percentage}% of students have no dues. Next is ${next.group} at ${next.percentage}%.`:`${group}: ${percentage}% of students have no dues.`):best?`${best.group} leads: ${best.percentage}% of students have no dues. ${group} has ${percentage}%. Keep improving.`:`${group}: ${percentage}% of students have no dues.`;
  if(el)el.textContent=text;if(inline)inline.textContent=text;
}
function updateLoginRefreshTimer(){const timer=document.getElementById('inchargeUpdateTimer');if(!timer||!loginRefreshStartedAt)return;const seconds=Math.max(0,Math.floor((Date.now()-loginRefreshStartedAt)/1000)),elapsed=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;timer.textContent=`Updating · ${elapsed}`;if(seconds>=45){document.getElementById('inchargeUpdateTitle').textContent='Update still running';document.getElementById('inchargeUpdateMessage').textContent='Saved figures remain available. The update continues in the background.';}if(seconds>=55){status('Update still running','Saved figures are available while the update continues in the background.');hideInchargeUpdateOverlay(true);}}
function beginLoginRefreshPopup(){loginRefreshInProgress=true;loginRefreshVerified=false;loginRefreshStartedAt=Date.now();clearInterval(loginRefreshTimer);loginRefreshTimer=setInterval(updateLoginRefreshTimer,1000);if(isInChargeLogin()){inchargeGroupProgress=null;try{const cached=JSON.parse(localStorage.getItem('edunidhi-group-progress-v6')||'null');if(Array.isArray(cached?.data)&&Date.now()-Number(cached.savedAt)<7*24*60*60*1000){inchargeGroupProgress=cached.data;inchargeStatsFromCache=true;inchargeStatsSavedAt=Number(cached.savedAt)||0;}}catch(ignored){}inchargeProgressLoading=false;showInchargeUpdateOverlay('Checking SchoolKnot. Your last saved figures remain available while it refreshes.');}}
function showInchargeUpdateOverlay(message='Checking the latest figures.'){if(!isInChargeLogin())return;const overlay=document.getElementById('inchargeUpdateOverlay');if(overlay){overlay.classList.remove('login-stats-preview');overlay.hidden=true;overlay.style.display='';}refreshInchargeFreshnessNotice();updateLoginRefreshTimer();}
function hideInchargeUpdateOverlay(force=false){if(loginRefreshInProgress&&!force)return;if(loginStatsPreviewActive&&!force){loginStatsDashboardReady=true;finishLoginStatsPreviewIfReady();return;}if(force){loginStatsPreviewActive=false;clearInterval(loginStatsTimer);loginStatsTimer=null;if(!sessionToken)stopInchargeFactRotation();}clearInterval(loginRefreshTimer);loginRefreshTimer=null;const overlay=document.getElementById('inchargeUpdateOverlay');if(overlay){overlay.classList.remove('login-stats-preview');overlay.hidden=true;}}
function startUpdate({automatic=false}={}){
  if(!sessionToken){lockWebsite();return;}
  if(isInChargeLogin()){
    if(loginPaymentDeltaStarted||loginPaymentDeltaInFlight||pollTimer||loginRefreshInProgress)return;
    const button=document.getElementById('update');
    if(button){button.disabled=true;button.textContent='◌';}
    if(isInChargeLogin())refreshInchargeFreshnessNotice();else status('Checking recent payments','Checking payments since the last update.');
    startLoginPaymentDelta({manual:true});
    return;
  }
  const selectedGroup=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All');
  const ktsFollowup=['Kakatiya School','Sri Gayatri School'].includes(selectedGroup);
  if(!loginRefreshInProgress)beginLoginRefreshPopup();
  if(isInChargeLogin())showInchargeUpdateOverlay('Checking latest payments. Your saved figures stay visible.');
  if(automatic){refreshInchargeFreshnessNotice();if(!isInChargeLogin())status('Checking latest payments','Your saved figures stay available.');}
  else if(!isInChargeLogin())status('Starting update','Checking the latest payments before saving.');
  const updateButton=document.getElementById('update');updateButton.disabled=true;updateButton.textContent='◌';if(!automatic)status('Update started','Checking the latest payments. Saved figures stay available.');
  callApi(ktsFollowup?'paymentDelta':'update',ktsFollowup?{group:selectedGroup}:{}).then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not start the update.');
    const state=result.data||{};
    if(state.accepted){if(!automatic)status('Update started','Checking the latest payments. Your saved figures stay available.');beginPolling();}
    else if(state.busy){if(!automatic)status('Update already running',publicUpdateMessage(state.message));beginPolling();}
    else{loginRefreshInProgress=false;updateButton.disabled=false;updateButton.textContent='↻';hideInchargeUpdateOverlay(true);if(automatic){if(isInChargeLogin())setInchargeFreshnessNotice('Could not update payments.',{state:'failed',retry:true});else status('Refresh could not start','Tap UPDATE NOW to retry.',true);}else status('Update could not start',publicUpdateMessage(state.message),true);}
  }).catch(error=>{loginRefreshInProgress=false;updateButton.disabled=false;updateButton.textContent='↻';hideInchargeUpdateOverlay(true);handleApiError(error);});
}

function beginPolling(){
  if(pollTimer)return;
  if(loginPaymentDeltaInFlight){clearTimeout(loginPaymentDeltaTimer);const remaining=Math.max(0,55000-(loginStatsStartedAt?Date.now()-loginStatsStartedAt:0));loginPaymentDeltaTimer=setTimeout(()=>{if(!loginPaymentDeltaInFlight)return;loginPaymentDeltaInFlight=false;clearInterval(pollTimer);pollTimer=null;loginStatsPaymentCheckDone=true;loginPaymentDeltaWarning='New payments are still being checked. Your saved student list remains available.';showLoginPaymentDeltaWarning();finishLoginStatsPreviewIfReady();},remaining);}
  pollStatus();pollTimer=setInterval(pollStatus,4000);
}

function pollStatus(){
  if(pollInFlight)return;pollInFlight=true;
  callApi('status').then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not check update status.');
    const state=result.data||{};if(state.lastPaymentCheck&&data)data.lastPaymentCheck=state.lastPaymentCheck;const labels={queued:'Update queued',running:'Checking latest payments',updating_sheet:'Saving student figures',success:'Update successful',failed:'Update failed',idle:'Saved figures ready'};
    if(loginPaymentDeltaInFlight&&state.paymentDelta===false){loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();}
    if(loginPaymentDeltaInFlight){if(['success','failed','idle'].includes(state.status)){clearInterval(pollTimer);pollTimer=null;clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();if(state.status==='success'){loginPaymentDeltaWarning='';const newReceipts=Number(state.newReceipts||0),changedReceipts=Number(state.changedReceipts||0),checkedAt=state.lastPaymentCheck||'';if(data&&checkedAt){data.lastPaymentCheck=checkedAt;cacheCurrentData();}status('Payments checked',`${newReceipts} new \u00b7 ${changedReceipts} changed${checkedAt?` \u00b7 Checked ${indiaTimeSeconds(checkedAt)}`:''}.`);loginStatsAwaitingDashboard=changedReceipts>0||newReceipts>0;dashboardVersionVerificationAfterPayment=true;loadData();}else{loginPaymentDeltaWarning=state.status==='failed'?'Recent payments could not be checked. Saved figures remain available.':'A full update is running, so the recent-payment check has not run yet.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();if(!data||data.dashboardStale)loadData({refresh:true});}return;}if(isInChargeLogin())refreshInchargeFreshnessNotice();else status('Checking recent payments','Your saved student list remains available while new receipts are checked.');return;}
    const currentLabel=labels[state.status]||'Update in progress';if(isInChargeLogin()){document.getElementById('inchargeUpdateTitle').textContent=currentLabel;document.getElementById('inchargeUpdateMessage').textContent='Checking the latest payments.';if(state.status!=='success'&&state.status!=='failed')refreshInchargeFreshnessNotice();}else status(currentLabel,publicUpdateMessage(state.message));
    if(state.lastPaymentCheck||state.lastSuccess){if(data){data.lastPaymentCheck=state.lastPaymentCheck||data.lastPaymentCheck;data.lastSuccess=state.lastSuccess||data.lastSuccess;}document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);}
    if(['success','failed','idle'].includes(state.status)){
      clearInterval(pollTimer);pollTimer=null;
      if(state.status==='success'){loginRefreshVerified=true;if(isInChargeLogin())refreshInchargeFreshnessNotice();loadData({refresh:true});}
      if(state.status==='failed'||state.status==='idle'){loginRefreshInProgress=false;document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';hideInchargeUpdateOverlay(true);if(state.status==='failed'){if(isInChargeLogin())setInchargeFreshnessNotice('Could not update payments.',{state:'failed',retry:true});else status('Update failed',publicUpdateMessage(state.message),true);}}
    }
  }).catch(error=>{
    if(safe(error&&error.message).toLowerCase().includes('taking longer')){
      status('Still waiting for update','The cloud update is still working. Checking again shortly.');
      return;
    }
    if(loginPaymentDeltaInFlight){if(isInChargeLogin())setInchargeFreshnessNotice(data?'Students ready. Still checking latest payments...':'Loading students while payments are checked...');else status('Checking recent payments','The last check did not answer yet. Retrying in the background.');return;}
    loginRefreshInProgress=false;hideInchargeUpdateOverlay(true);handleApiError(error);
  }).finally(()=>{pollInFlight=false;});
}

function handleApiError(error){
  const message=safe(error&&error.message||'The private data service did not respond.');
  if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}
  clearInterval(pollTimer);pollTimer=null;document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';
  const detail=publicUpdateMessage(message),incharge=isInChargeLogin();status(data?'Saved balances available':'Data service unavailable',data?`Saved records are available. ${detail}`:incharge?'The group data service did not respond. Your saved figures will be checked again.':'The secure data service is unavailable. Please retry UPDATE NOW.',true);
  if(data){data.dashboardStale=true;renderData();}else{if(incharge)setInchargeFreshnessNotice('Could not load students.',{state:'failed',retry:true});document.getElementById('studentRows').innerHTML='<tr><td colspan="5" class="empty">Could not load students. Tap refresh to try again.</td></tr>'; }
}
function publicUpdateMessage(value){const text=safe(value),lower=text.toLowerCase();if(lower.includes('saved finance tabs')||lower.includes('last verified copy')||lower.includes('could not refresh the saved sheet data'))return 'Edunidhi is rebuilding the verified saved copy. Please try UPDATE NOW again if this continues.';return text||'The private data service did not respond.';}

function acceptLogin(){
  // Never accept session tokens from URL fragments. Older login links used
  // that handoff and could leave a bearer session visible in the address bar.
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  sessionToken=sessionStorage.getItem('edunidhi_session')||'';
  pendingLoginGroup=sessionStorage.getItem('edunidhi_login_group')||'';
  const expiresAt=Number(sessionStorage.getItem('edunidhi_session_expires_at')||0);
  if(sessionToken&&expiresAt>Date.now()){loginBootstrapRefreshAttempted=false;initialDashboardRetryCount=0;prepareManagementLoginDefaults();applyAccessVisibility();document.getElementById('pinOverlay').hidden=true;document.getElementById('loginAuditButton').disabled=false;document.getElementById('paymentAnalyticsButton').disabled=false;scheduleSessionLock(expiresAt);showLoginStatsPreview();loadData();}
  else if(sessionToken){lockWebsite('Your session expired. Enter the passcode again.');}
  else{status('Passcode required','Enter the passcode to open the finance data.');}
}

const MONTH_ORDER=['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'];
function defaultWorkMonth(){const month=indiaToday().getMonth();return MONTH_ORDER[(month+7)%12];}
function initInchargeMonthControl(){const slider=document.getElementById('inchargeMonthSlider');if(!slider)return;if(!selectedWorkMonth)selectedWorkMonth=defaultWorkMonth();const index=Math.max(0,MONTH_ORDER.indexOf(selectedWorkMonth));slider.value=String(index);document.getElementById('inchargeMonthCurrent').textContent=monthYear(selectedWorkMonth);document.getElementById('inchargeMonthLabels').replaceChildren(...MONTH_ORDER.map(key=>{const label=document.createElement('span');label.textContent=key.slice(0,3);return label;}));}
function changeInchargeMonth(value){const index=Math.max(0,Math.min(11,Number(value)||0));selectedWorkMonth=MONTH_ORDER[index];const label=document.getElementById('inchargeMonthCurrent');if(label)label.textContent=monthYear(selectedWorkMonth);rowLimit=100;monthGroupFilter='ALL';renderRows({refreshCounts:false});}
const UNSCHEDULED_MONTH='UNSCHEDULED';
const MONTH_LABELS={JUN:'JUNE',JUL:'JULY',AUG:'AUGUST',SEP:'SEPTEMBER',SEPT:'SEPTEMBER',OCT:'OCTOBER',NOV:'NOVEMBER',DEC:'DECEMBER',JAN:'JANUARY',FEB:'FEBRUARY',MAR:'MARCH',APR:'APRIL'};
function componentMonth(label){const value=safe(label).trim().toUpperCase();if(MONTH_ORDER.includes(value))return value;return MONTH_LABELS[value]||'';}
function parseDate(value){const text=safe(value).trim();if(!text)return null;let match=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);if(match)return new Date(Number(match[1]),Number(match[2])-1,Number(match[3]),12);match=text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);if(match)return new Date(Number(match[3]),Number(match[2])-1,Number(match[1]),12);const parsed=new Date(text);return Number.isNaN(parsed.getTime())?null:parsed;}
function monthFromDate(value){const date=parseDate(value);return date?['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][date.getMonth()]:componentMonth(value);}
function dueMonth(item){const scheduled=monthFromDate(item.dueDate||item.due_date||item.dueMonth||item.due_month);if(scheduled)return scheduled;const text=safe(item.label||item.installment).toUpperCase(),matches=text.match(/\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T(?:EMBER)?)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\b/g);return matches?.length?componentMonth(matches[matches.length-1]):componentMonth(text)||UNSCHEDULED_MONTH;}
function displayGroup(value){const name=safe(value).replace(/[\u2013\u2014]/g,'-').trim();return name.toUpperCase().startsWith('CBSE')?'CBSE 1-10':name;}
const SCHOOL_GROUPS=['SSC KG','SSC 1-5','SSC 6-10','EUROKIDS','CBSE 1-10'];
const FOLLOWUP_GROUPS=['Kakatiya School','Sri Gayatri School'];
const ALL_SCHOOL_GROUPS=[...SCHOOL_GROUPS,...FOLLOWUP_GROUPS];
const ANALYTICS_GROUPS=ALL_SCHOOL_GROUPS.slice();
function allStudents(){const students=(data.groupNames||[]).flatMap(name=>data.groups[name]||[]);if(!isInChargeLogin())return students;return students.filter(student=>accessGroupHas(student.group));}
function isExcludedLateFee(item){const head=safe(item.feeHead||item.fee_head).toLowerCase().replace(/[^a-z0-9]/g,'');return head.includes('schoolfeessclatefee')||head.includes('schoolfeelatefee');}
function paymentCountsAsPaid(entry){return safe(entry.status).trim()==='2'&&Number(entry.amount)>0;}
function yearlyReceiptAmount(entry){const lines=(entry.allocations||[]).filter(line=>Number(line.amount)>0),lineCents=lines.reduce((sum,line)=>sum+Math.round(Number(line.amount)*100),0),receiptCents=Math.round(Number(entry.amount||0)*100),reconciled=lines.length>0&&String(entry.allocationStatus||'').startsWith('reconciled')&&lineCents===receiptCents;if(!reconciled)return {amount:Number(entry.amount||0),exact:false};return {amount:lines.filter(line=>!isExcludedLateFee({feeHead:line.fee_head})).reduce((sum,line)=>sum+Number(line.amount||0),0),exact:true};}
function studentPayments(student){return (student.ledger||[]).filter(paymentCountsAsPaid);}
function currentAcademicYearPayments(student){return studentPayments(student).filter(item=>item.currentAcademicYear!==false);}
function latestPayment(student){const ledgerLatest=currentAcademicYearPayments(student).slice().sort((a,b)=>(Number(b.paymentTimestampMs)||parseDate(b.date)?.getTime()||0)-(Number(a.paymentTimestampMs)||parseDate(a.date)?.getTime()||0))[0]||null,saved=student.latestPayment;if(!saved)return ledgerLatest;if(!ledgerLatest)return saved;return (Number(ledgerLatest.paymentTimestampMs)||parseDate(ledgerLatest.date)?.getTime()||0)>(Number(saved.paymentTimestampMs)||parseDate(saved.date)?.getTime()||0)?ledgerLatest:saved;}
function recentWorkPaidAmount(student){if(Object.prototype.hasOwnProperty.call(student,'recent15DayPaidAmount'))return Math.max(0,Number(student.recent15DayPaidAmount)||0);const now=Date.now(),start=now-15*86400000;return currentAcademicYearPayments(student).filter(payment=>{const timestamp=Number(payment.paymentTimestampMs)||parseDate(payment.date)?.getTime()||0;return timestamp>=start&&timestamp<=now;}).reduce((sum,payment)=>sum+Number(payment.amount||0),0);}
function lastPaidLabel(payment){const date=parseDate(payment?.date),dateText=date?`${String(date.getDate()).padStart(2,'0')} ${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][date.getMonth()]}`:safe(payment?.date),monthMatch=safe(payment?.feeMonth).match(/^(\d{4})-(\d{2})$/),month=monthMatch?['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][Number(monthMatch[2])-1]:'';return dateText+(month?` - ${month}`:'');}
function totalPaid(student){return Number.isFinite(Number(student.totalPaid))?Number(student.totalPaid):currentAcademicYearPayments(student).reduce((sum,item)=>sum+Number(item.amount||0),0);}
function paidInCurrentAcademicYear(student){return totalPaid(student);}
function studentComponents(student){let value=studentComponentsCache.get(student);if(!value){value=(student.components||[]).filter(item=>!isExcludedLateFee(item));studentComponentsCache.set(student,value);}return value;}
function studentSearchText(student){let value=studentSearchCache.get(student);if(value===undefined){value=`${student.name||''} ${student.displayAdmission||''} ${student.admission||''} ${student.rollNo||''} ${student.className||''} ${displayGroup(student.group)} ${student.phone||''}`.trim().toLocaleLowerCase();studentSearchCache.set(student,value);}return value;}
function outstandingTotal(student){return studentComponents(student).reduce((sum,item)=>sum+Number(item.amount||0),0);}
function pastDueTotal(student){let value=pastDueTotalCache.get(student);if(value===undefined){value=studentComponents(student).reduce((sum,item)=>sum+Number(item.dueTillDateAmount||0),0);pastDueTotalCache.set(student,value);}return value;}
function toleranceSettingsFor(studentOrGroup){const group=typeof studentOrGroup==='string'?studentOrGroup:displayGroup(studentOrGroup?.group||'');return data?.idCardToleranceByGroup?.[group]||{type:['percentage','monthPercentage'].includes(data?.idCardToleranceType)?data.idCardToleranceType:'amount',percent:Number(data?.idCardTolerancePercent||0),month:data?.idCardToleranceMonth||defaultWorkMonth(),cents:Number(data?.idCardToleranceCents||0)};}
function studentTolerance(group){return Number(toleranceSettingsFor(group||currentAccessGroup()).cents||0)/100;}
function studentToleranceType(group){const type=toleranceSettingsFor(group||currentAccessGroup()).type;return ['percentage','monthPercentage'].includes(type)?type:'amount';}
function studentTolerancePercent(group){return Number(toleranceSettingsFor(group||currentAccessGroup()).percent||0);}
function studentToleranceFor(student){const settings=toleranceSettingsFor(student),percent=Number(settings.percent||0);if(settings.type==='percentage')return Math.round(payableTillDate(student)*percent)/100;if(settings.type==='monthPercentage')return Math.round(Number(monthAmounts(student)?.[settings.month||defaultWorkMonth()]||0)*percent)/100;return Number(settings.cents||0)/100;}
// A saved permission date always wins. Otherwise the latest effective SchoolKnot
// due date supplies a default 10-day permission window.
// This is derived from read-only fee data and is never written back to SchoolKnot.
function automaticPermissionDueDate(student){
  const cached=automaticPermissionDateCache.get(student);if(cached!==undefined)return cached;
  const today=toIsoDate(indiaToday()),dueDates=studentComponents(student)
    .filter(item=>Number(item.dueTillDateAmount||0)>0)
    .map(item=>parseDate(item.dueDate))
    .filter(date=>date&&toIsoDate(date)<=today)
    .sort((a,b)=>b-a);
  const value=dueDates.length?toIsoDate(dueDates[0]):'';automaticPermissionDateCache.set(student,value);return value;
}
function effectivePermissionDate(student){
  const saved=latestRecordedPermissionDate(student);if(saved)return saved;
  const baseDueDate=automaticPermissionDueDate(student);if(!baseDueDate)return '';
  const expiry=parseDate(baseDueDate);expiry.setDate(expiry.getDate()+10);
  return toIsoDate(expiry);
}
function permissionIsActive(student){const expiry=effectivePermissionDate(student);return Boolean(expiry)&&expiry>=toIsoDate(indiaToday());}
function latestRecordedPermissionDate(student){let current=toIsoDate(student.permissionDate),currentAt=Date.parse(student.permissionDateUpdatedAt||'');if(!Number.isFinite(currentAt))currentAt=0;for(const item of Array.isArray(student.permissionHistory)?student.permissionHistory:[]){const changedAt=Date.parse(item.changedAt||'')||0;if(changedAt>currentAt){current=toIsoDate(item.permissionDate);currentAt=changedAt;}}return current;}
function hasValidCurrentPermission(student){const today=toIsoDate(indiaToday()),saved=latestRecordedPermissionDate(student),expiry=saved||effectivePermissionDate(student);return Boolean(expiry)&&expiry>=today;}
// ID Card tolerance applies to the amount due through today. Later scheduled
// installments remain visible but do not make a student overdue today.
function cardAlreadyIssued(student){if(String(student.cardStatus||'').toUpperCase()==='COLLECTED')return false;return String(student.cardStatus||'').toUpperCase()==='ISSUED'||student.manualActionState==='CARD_ISSUED'||Boolean(String(student.cardWorkIssuedPaymentKey||'').trim());}
function studentTier(student){let value=studentTierCache.get(student);if(value!==undefined)return value;const expiry=effectivePermissionDate(student),isExpired=Boolean(expiry)&&expiry<toIsoDate(indiaToday()),sendAfterExpiry=student.manualActionState==='SEND'&&(!isExpired||(expiry&&indiaDateKey(student.manualActionUpdatedAt)>expiry));if(pastDueTotal(student)<=studentToleranceFor(student))value=cardAlreadyIssued(student)?'CARD_ISSUED':'ID_CARD';else if(paidPermissionWorkEligible(student))value='PERMISSION_SLIP';else if(isExpired&&!sendAfterExpiry)value=!noPaymentSincePermission(student)?'PERMISSION_SLIP':'STOP';else if(permissionIsActive(student))value='PERMISSION_SLIP';else value=sendAfterExpiry?'SEND':'STOP';studentTierCache.set(student,value);return value;}
function feeClearanceEligible(student){return pastDueTotal(student)<=studentToleranceFor(student);}
function studentDueStatus(student){let value=studentDueStatusCache.get(student);if(value!==undefined)return value;const dueCents=Math.round(pastDueTotal(student)*100),toleranceCents=Math.round(studentToleranceFor(student)*100);value=dueCents===0?'NO_DUE':dueCents<=toleranceCents?'WITHIN_TOLERANCE':'DUE';studentDueStatusCache.set(student,value);return value;}
function invalidateStudentMetrics(student){if(!student)return;pastDueTotalCache.delete(student);automaticPermissionDateCache.delete(student);studentTierCache.delete(student);studentDueStatusCache.delete(student);permissionRecordsCache.delete(student);}
function indiaToday(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),get=type=>Number(parts.find(part=>part.type===type)?.value||0);return new Date(get('year'),get('month')-1,get('day'),12);}
function indiaDateKey(value){const date=parseDate(value);return date?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(date):'';}
function bulkPermissionEvent(student){const source=String(student.permissionDateSource||'').toUpperCase(),date=toIsoDate(student.permissionDate),changedAt=String(student.permissionDateUpdatedAt||'');if(!['BULK','MANUAL_BULK'].includes(source)||!date||indiaDateKey(changedAt)!==indiaDateKey(indiaToday())||pastDueTotal(student)<=studentToleranceFor(student))return null;return {permissionDate:date,changedAt,source:'BULK'};}
// A bulk permission changes the deadline; it does not mean staff physically
// handed out a slip. Keep the bulk work key stable after the day it was saved
// so an old payment-issued marker can never make that bulk slip look issued.
function bulkPermissionSlipKey(student){const source=String(student.permissionDateSource||'').toUpperCase(),permissionDate=toIsoDate(student.permissionDate),changedAt=String(student.permissionDateUpdatedAt||'');if(!['BULK','MANUAL_BULK'].includes(source)||!permissionDate||!changedAt||pastDueTotal(student)<=studentToleranceFor(student))return '';return `BULK_PERMISSION|${permissionDate}|${changedAt}`;}
function permissionGivenTodayEvent(student){const today=indiaDateKey(indiaToday()),history=(student.permissionHistory||[]).filter(item=>Boolean(item.permissionDate)&&indiaDateKey(item.changedAt)===today&&!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase()));if(!['BULK','MANUAL_BULK'].includes(String(student.permissionDateSource||'').toUpperCase())&&student.permissionDate&&indiaDateKey(student.permissionDateUpdatedAt)===today)history.push({permissionDate:student.permissionDate,changedAt:student.permissionDateUpdatedAt,source:'MANUAL'});const bulk=bulkPermissionEvent(student);if(bulk)history.push(bulk);history.sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0));return history[history.length-1]||null;}
function permissionGivenToday(student){return pastDueTotal(student)>studentToleranceFor(student)&&Boolean(permissionGivenTodayEvent(student));}
function permissionExpiresTomorrow(student){if(pastDueTotal(student)<=studentToleranceFor(student))return false;const expiry=effectivePermissionDate(student);if(!expiry)return false;const tomorrow=indiaToday();tomorrow.setDate(tomorrow.getDate()+1);return expiry===toIsoDate(tomorrow);}
function permissionRecords(student){let cached=permissionRecordsCache.get(student);if(cached)return cached;const allHistory=(student.permissionHistory||[]),history=allHistory.filter(item=>!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase())).slice().sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0)),seen=new Set(),records=[];history.forEach(item=>{const date=toIsoDate(item.permissionDate);if(date&&!seen.has(date)){seen.add(date);records.push({date,changedAt:item.changedAt||''});}});const saved=toIsoDate(student.permissionDate),savedEvent=allHistory.slice().reverse().find(item=>toIsoDate(item.permissionDate)===saved),savedSource=String(student.permissionDateSource||savedEvent?.source||'').toUpperCase(),isBulkDate=['BULK','MANUAL_BULK'].includes(savedSource);if(saved&&!isBulkDate&&!seen.has(saved)){seen.add(saved);records.push({date:saved,changedAt:''});}permissionRecordsCache.set(student,records);return records;}
function expiredPermissionRecords(student){const today=toIsoDate(indiaToday());return permissionRecords(student).filter(item=>item.date<today);}
function permissionExpiredYesterday(student){if(pastDueTotal(student)<=studentToleranceFor(student)||!noPaymentSincePermission(student))return false;const yesterday=indiaToday();yesterday.setDate(yesterday.getDate()-1);return effectivePermissionDate(student)===toIsoDate(yesterday);}
function expiredPermissions(student){if(pastDueTotal(student)<=studentToleranceFor(student)||!noPaymentSincePermission(student))return false;const expiry=effectivePermissionDate(student),yesterday=indiaToday();yesterday.setDate(yesterday.getDate()-1);return Boolean(expiry)&&expiry<toIsoDate(yesterday);}
function paymentReceivedInWorkWindow(student){return Number(student.work7DayPaymentCount||0)>0;}
function currentYearPaymentWorkKey(student){const recent=String(student.work7DayPaymentKey||'');if(recent)return recent;const payment=latestPayment(student);if(!payment||totalPaid(student)<=0)return '';const paymentTime=Number(payment.paymentTimestampMs)||paymentTimestamp(student),cents=Math.round(Number(payment.amount||0)*100),receipt=String(payment.receiptNumber||`${payment.date||''}|${payment.paymentMode||''}`);return paymentTime&&receipt?`${receipt}|${paymentTime}|${cents}`:'';}
function biometricCardToIssue(student){return biometricCardWorkEligible(student)&&!cardAlreadyIssued(student);}
function biometricCardWorkEligible(student){return pastDueTotal(student)<=studentToleranceFor(student);}
function paidPermissionWorkEligible(student){return totalPaid(student)>0&&pastDueTotal(student)>studentToleranceFor(student)&&Boolean(currentYearPaymentWorkKey(student))&&!noPaymentSincePermission(student)&&!permissionGivenToday(student);}
function permissionSlipEligible(student){return Boolean(bulkPermissionSlipKey(student)&&hasValidCurrentPermission(student))||paidPermissionWorkEligible(student)||Boolean(permissionNoPaymentWorkKey(student));}
// Establish the permission/slip population independently first. A valid
// current permission always protects a student from Action List, including
// when an older history entry or derived deadline says it expired.
function permissionSlipPopulationEligible(student){return cardToCollectBackEligible(student)&&(permissionIsActive(student)||permissionSlipEligible(student));}
function permissionToIssueToday(student){const key=bulkPermissionSlipKey(student)||permissionNoPaymentWorkKey(student)||currentYearPaymentWorkKey(student);return permissionSlipEligible(student)&&Boolean(key)&&String(student.permissionWorkIssuedPaymentKey||'')!==key;}
function permissionNoPaymentWorkKey(student){if(Object.prototype.hasOwnProperty.call(student,'permissionWorkNoPaymentKey'))return hasValidCurrentPermission(student)?safe(student.permissionWorkNoPaymentKey):'';const expiry=effectivePermissionDate(student),events=(student.permissionHistory||[]).filter(item=>!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase())&&toIsoDate(item.permissionDate)===expiry&&item.changedAt).sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0)),latest=events[events.length-1];if(!latest||!expiry||expiry<toIsoDate(indiaToday()))return '';const changed=parseDate(latest.changedAt);if(!changed||Date.now()-changed.getTime()>7*86400000||changed.getTime()>Date.now()||!noPaymentSincePermission(student))return '';return `NO_PAYMENT|${expiry}|${indiaDateKey(latest.changedAt)}`;}
function permissionGivenTodayWorkKey(student){const event=permissionGivenTodayEvent(student);if(!event)return '';return permissionNoPaymentWorkKey(student)||`GIVEN_TODAY|${toIsoDate(event.permissionDate)}|${event.changedAt}`;}
function permissionGivenTodayMessageKey(student){const event=permissionGivenTodayEvent(student);return event?`GIVEN_MESSAGE|${toIsoDate(event.permissionDate)}|${event.changedAt}`:'';}
function permissionGivenTodayToMessage(student){const key=permissionGivenTodayMessageKey(student);return permissionGivenToday(student)&&Boolean(key)&&String(student.permissionGivenTodayMessageKey||'')!==key;}
function permissionExpiringTomorrowWorkKey(student){return permissionExpiresTomorrow(student)?effectivePermissionDate(student):'';}
function permissionExpiringTomorrowToMessage(student){const key=permissionExpiringTomorrowWorkKey(student);return Boolean(key)&&String(student.expiringTomorrowMessageKey||'')!==key;}
function parentMessageTask(student){const today=toIsoDate(indiaToday()),givenKey=permissionGivenTodayMessageKey(student);if(permissionGivenToday(student)&&givenKey){const sent=String(student.permissionGivenTodayMessageKey||'')===givenKey;return {category:'GIVEN_TODAY',workType:'GIVEN_MESSAGE',key:givenKey,sent,due:!sent||!student.permissionGivenTodayMessageSentAt||indiaDateKey(student.permissionGivenTodayMessageSentAt)===today};}const expiry=effectivePermissionDate(student);if(inchargeActionNeeded(student)&&expiry){const key=String(student.slipCollectedMessageKey||'')===expiry,sentToday=key&&indiaDateKey(student.slipCollectedMessageSentAt)===today;if(!key||sentToday)return {category:'EXPIRED',workType:'SLIP_MESSAGE',key:expiry,sent:Boolean(key),due:true};return null;}const tomorrowKey=permissionExpiringTomorrowWorkKey(student);if(tomorrowKey){const sent=String(student.expiringTomorrowMessageKey||'')===tomorrowKey,sentToday=sent&&indiaDateKey(student.expiringTomorrowMessageSentAt)===today;if(!sent||sentToday)return {category:'EXPIRING_TOMORROW',workType:'MESSAGE',key:tomorrowKey,sent,due:true};}return null;}
function parentMessageToday(student){const task=parentMessageTask(student);return Boolean(task?.due&&!task.sent);}
function parentMessageSentToday(student){const task=parentMessageTask(student);return Boolean(task?.due&&task.sent);}
function todayActionType(student){if(biometricCardToIssue(student))return 'CARD';if(permissionToIssueToday(student))return 'PERMISSION';if(permissionGivenTodayToMessage(student))return 'GIVEN_MESSAGE';if(permissionExpiringTomorrowToMessage(student))return 'MESSAGE';return '';}
function inchargeActionNeeded(student){return cardToCollectBackEligible(student)&&!permissionIsActive(student)&&!permissionSlipEligible(student);}
function permissionNoPaymentToIssue(student){return false;}
function todayWorkCategory(student){if(biometricCardToIssue(student))return 'BIOMETRIC_TO_ISSUE';if(permissionGivenToday(student))return 'GIVEN_TODAY';if(paidPermissionWorkEligible(student))return 'PERMISSION_TO_ISSUE_PAID';if(permissionExpiredYesterday(student))return 'EXPIRED_YESTERDAY';if(expiredPermissions(student))return 'EXPIRED_PERMISSIONS';if(permissionExpiresTomorrow(student))return 'EXPIRING_TOMORROW';return '';}
function cardWasPreviouslyIssued(student){const status=String(student.cardStatus||'').toUpperCase();return status==='ISSUED'||status==='COLLECTED'||student.manualActionState==='CARD_ISSUED'||Boolean(String(student.cardWorkIssuedPaymentKey||'').trim());}
function cardToCollectBackEligible(student){return pastDueTotal(student)>studentToleranceFor(student);}
// This queue is the full complement of the card-eligible population. A past
// card-status marker must not change the strength equation or the click list.
function cardToCollectBack(student){return cardToCollectBackEligible(student);}
function slipExpiredToCollectEligible(student){const expiry=effectivePermissionDate(student),tier=studentTier(student);return pastDueTotal(student)>studentToleranceFor(student)&&Boolean(expiry)&&expiry<toIsoDate(indiaToday())&&(tier==='STOP'||tier==='SEND');}
function slipExpiredToCollect(student){const expiry=effectivePermissionDate(student);return slipExpiredToCollectEligible(student)&&String(student.slipCollectedKey||'')!==expiry;}
function inchargeMonthMatches(student){if(!selectedWorkMonth)return true;const outstanding=monthAmounts(student),selectedIndex=MONTH_ORDER.indexOf(selectedWorkMonth);if(selectedIndex<0)return true;const earliestIndex=MONTH_ORDER.findIndex(month=>Number(outstanding[month]||0)>0);return earliestIndex>=selectedIndex;}
function noCardWorkflowGroup(group){return ['SSC KG','EUROKIDS','KAKATIYA SCHOOL','SRI GAYATRI SCHOOL'].includes(String(group||'').toUpperCase());}
function specialGroupWorkCategory(student,category){const due=pastDueTotal(student),hasDue=due>0,permission=permissionIsActive(student);if(category==='SPECIAL_NO_DUE')return !hasDue;if(category==='SPECIAL_WITH_PERMISSION')return hasDue&&permission;if(category==='SPECIAL_NO_PERMISSION')return hasDue&&!permission;return null;}
function workQueueEligible(student,category){if(category.startsWith('SPECIAL_'))return specialGroupWorkCategory(student,category)===true;if(category==='BIOMETRIC_TO_ISSUE')return biometricCardToIssue(student);if(category==='PERMISSION_TO_ISSUE_PAID')return permissionToIssueToday(student);if(category==='TODAY_ACTION_LIST')return inchargeActionNeeded(student);if(category==='COLLECT_BACK_CARD')return cardToCollectBack(student);if(category==='COLLECT_BACK_SLIP')return slipExpiredToCollect(student);if(category==='PARENT_MESSAGES_TODAY')return parentMessageToday(student);if(category==='PARENT_MESSAGES_SENT_TODAY')return parentMessageSentToday(student);if(category==='PERMISSION_GIVEN_TODAY')return permissionGivenTodayToMessage(student);return todayWorkCategory(student)===category;}
function inchargeWorkStudents(category,source=allStudents()){const group=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All');return source.filter(student=>studentMatchesAccessGroup(student,group)&&workQueueEligible(student,category));}
function matchesTodayWork(student,selected){return selected==='ALL'||workQueueEligible(student,selected);}
function noPaymentSincePermission(student){const expiry=effectivePermissionDate(student),events=(student.permissionHistory||[]).filter(item=>!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase())&&toIsoDate(item.permissionDate)===expiry&&item.changedAt).sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0)),issuedAt=events.length?indiaDateKey(events[events.length-1].changedAt):automaticPermissionDueDate(student);if(!issuedAt)return totalPaid(student)<=0;const last=latestPayment(student);if(!last)return true;const lastPaidDay=indiaDateKey(last.date);return !lastPaidDay||lastPaidDay<issuedAt;}
function paymentDay(student){const paid=parseDate(latestPayment(student)?.date);return paid?new Date(paid.getFullYear(),paid.getMonth(),paid.getDate(),12):null;}
function paymentTimestamp(student){const timestamp=Number(latestPayment(student)?.paymentTimestampMs);if(Number.isFinite(timestamp)&&timestamp>0)return timestamp;return paymentDay(student)?.getTime()||0;}
function paymentPeriod(student){const day=paymentDay(student);if(!day)return '';const today=indiaToday(),days=Math.round((today-day)/86400000);return days===0?'TODAY':days===1?'YESTERDAY':'';}
function studentPaidInPeriod(student,period){const exact=paymentPeriod(student);if(period==='TODAY'||period==='YESTERDAY')return exact===period;if(period==='LAST_7_DAYS')return paymentReceivedInWorkWindow(student);const timestamp=paymentTimestamp(student);if(!timestamp)return false;const now=Date.now(),days=period==='LAST_30_DAYS'?30:0;if(!days)return false;return timestamp>=now-days*86400000&&timestamp<=now;}
function monthAmounts(student){let result=monthAmountsCache.get(student);if(!result){result={};studentComponents(student).forEach(item=>{const key=dueMonth(item);if(key)result[key]=(result[key]||0)+Number(item.amount||0);});monthAmountsCache.set(student,result);}return result;}
function pastDueMonthAmounts(student){let result=pastDueMonthAmountsCache.get(student);if(!result){result={};studentComponents(student).forEach(item=>{const amount=Number(item.dueTillDateAmount||0);if(amount<=0)return;const key=dueMonth(item);if(key)result[key]=(result[key]||0)+amount;});pastDueMonthAmountsCache.set(student,result);}return result;}
function oldestDueMonth(student){const amounts=pastDueMonthAmounts(student),month=MONTH_ORDER.find(item=>Number(amounts[item]||0)>0);return month?month[0]+month.slice(1).toLowerCase():(Number(amounts[UNSCHEDULED_MONTH]||0)>0?'Undated':'-');}
function pendingMonthRange(student){const amounts=pastDueMonthAmounts(student),months=MONTH_ORDER.filter(month=>Number(amounts[month]||0)>0).map(month=>month[0]+month.slice(1).toLowerCase()),hasUndated=Number(amounts[UNSCHEDULED_MONTH]||0)>0;if(months.length>1)return `${months[0]} till ${months[months.length-1]}${hasUndated?' and undated dues':''}`;if(months.length===1)return `${months[0]}${hasUndated?' and undated dues':''}`;return hasUndated?'undated dues':'the due date';}
function academicYearStart(students=allStudents()){return Number(String(students.find(student=>student.academicYear)?.academicYear||'').match(/\d{4}/)?.[0]||new Date().getFullYear());}
function monthYear(key,students=allStudents()){if(key===UNSCHEDULED_MONTH)return 'Undated dues';const index=MONTH_ORDER.indexOf(key),year=academicYearStart(students)+(index>=7?1:0);return `${key[0]+key.slice(1).toLowerCase()} ${year}`;}
function hasEarlierDue(student,key){const index=MONTH_ORDER.indexOf(key),amounts=monthAmounts(student);if(MONTH_ORDER.slice(0,index).some(month=>Number(amounts[month]||0)>0))return true;return studentComponents(student).some(item=>Number(item.amount)>0&&dueMonth(item)===UNSCHEDULED_MONTH);}
function monthExclusive(student,key){return Number(monthAmounts(student)[key]||0)>0&&!hasEarlierDue(student,key);}
function filterValue(name,id){return filterCountPreview?.[name]??document.getElementById(id).value;}
function studentMatchesFeeStatus(student,selected){if(selected==='ALL')return true;const tier=studentTier(student);return selected==='STOP_SEND'?tier==='STOP'||tier==='SEND':tier===selected;}
function filterMatch(student,{group=true,feeStatus=true,month=true,due=true,paid=true,permission=true}={}){
  if(group){const selected=filterValue('group','groupFilter');if(!studentMatchesAccessGroup(student,selected))return false;}
  if(feeStatus&&!studentMatchesFeeStatus(student,filterValue('feeStatus','feeStatus')))return false;
  if(month){const selected=filterValue('month','monthFilter');if(selected!=='All'&&!Number(monthAmounts(student)[selected]||0))return false;}
  if(due){const selected=filterValue('due','dueFilter');if(selected!=='ALL'&&studentDueStatus(student)!==selected)return false;}
  if(paid){const selected=filterValue('paid','paidFilter');if(selected!=='ALL'&&!studentPaidInPeriod(student,selected))return false;}
   if(permission&&!matchesTodayWork(student,filterValue('permission','permissionFilter')))return false;
  return true;
}
function replaceOptions(select,options,selected){select.replaceChildren(...options.map(([label,value])=>new Option(label,value)));select.value=options.some(([,value])=>value===selected)?selected:options[0][1];}
function renderFeeTiers(){if(!data)return;const select=document.getElementById('feeStatus'),old=select.value,students=allStudents().filter(student=>filterMatch(student,{feeStatus:false})),count=tier=>students.filter(student=>studentTier(student)===tier).length,stop=count('STOP'),send=count('SEND');replaceOptions(select,[[`All Fee Statuses (${students.length})`,'ALL'],[`Cards to Issue (${count('ID_CARD')})`,'ID_CARD'],[`Permission Slip (${count('PERMISSION_SLIP')})`,'PERMISSION_SLIP'],[`STOP (${stop}) \u00b7 SEND (${send})`,'STOP_SEND']],old);}
function renderDueFilter(){if(!data)return;const select=document.getElementById('dueFilter'),old=select.value,students=allStudents().filter(student=>filterMatch(student,{due:false})),count=key=>students.filter(student=>studentDueStatus(student)===key).length;replaceOptions(select,[[`All Dues (${students.length})`,'ALL'],[`Due (${count('DUE')})`,'DUE'],[`Small balance (${count('WITHIN_TOLERANCE')})`,'WITHIN_TOLERANCE'],[`No Due (${count('NO_DUE')})`,'NO_DUE']],old);}
function renderPaidFilter(){if(!data)return;const select=document.getElementById('paidFilter'),old=select.value,students=allStudents().filter(student=>filterMatch(student,{paid:false})),count=key=>students.filter(student=>studentPaidInPeriod(student,key)).length;replaceOptions(select,[[`All Paid Activity (${students.filter(student=>latestPayment(student)).length})`,'ALL'],[`Today (${count('TODAY')} students)`,'TODAY'],[`Yesterday (${count('YESTERDAY')} students)`,'YESTERDAY'],[`Last 7 Days (${count('LAST_7_DAYS')} students)`,'LAST_7_DAYS'],[`Last 30 Days (${count('LAST_30_DAYS')} students)`,'LAST_30_DAYS']],old);}
function todayMessageTarget(total,pending){const target=Math.max(0,Math.floor(Number(total)||0)),left=Math.min(target,Math.max(0,Math.floor(Number(pending)||0)));return {target,completed:target-left,pending:left};}
function todayWorkPriority({messages=0,send=0,stop=0,slips=0,collectCards=0,cards=0}={}){if(send>0||stop>0)return {category:'TODAY_ACTION_LIST',text:send>0?`${send} expired-permission SEND follow-up${send===1?'':'s'} first; ${stop} STOP follow-up${stop===1?'':'s'} also waiting.`:`${stop} expired-permission STOP follow-up${stop===1?'':'s'} waiting.`};if(messages>0)return {category:'PARENT_MESSAGES_TODAY',text:`${messages} parent message${messages===1?'':'s'} still to send today.`};if(slips>0)return {category:'PERMISSION_TO_ISSUE_PAID',text:`${slips} permission slip${slips===1?'':'s'} to issue after payment.`};if(collectCards>0)return {category:'COLLECT_BACK_CARD',text:`${collectCards} students are outside card eligibility.`};if(cards>0)return {category:'BIOMETRIC_TO_ISSUE',text:`${cards} biometric card${cards===1?'':'s'} ready to issue.`};return {category:'',text:'No parent follow-ups or card and slip tasks are waiting today.'};}
let todayWorkInsightIndex=0;
function renderTodayWorkPriority(values){const priority=todayWorkPriority(values),text=document.getElementById('todayWorkPriorityText'),button=document.getElementById('todayWorkPriorityButton');if(text)text.textContent=priority.text;if(button){button.hidden=!priority.category;button.dataset.category=priority.category;button.textContent=priority.category==='PARENT_MESSAGES_TODAY'?'Open messages':'Open list';}}
function inchargeMotivationFacts(){const selected=document.getElementById('groupFilter')?.value||'All',allowed=isInChargeLogin()?(currentAccessGroups()||[currentAccessGroup()]):selected==='All'?null:[selected],students=allowed?allowed.flatMap(group=>Array.isArray(data?.groups?.[group])?data.groups[group]:[]):allStudents();if(!students.length)return[];const clear=students.filter(feeClearanceEligible).length,percentage=Math.round(clear*100/students.length),facts=[`${clear} of ${students.length} students have no fees due today (${percentage}%).`],dueMonths=MONTH_ORDER.map(month=>({month,count:students.filter(student=>Number(pastDueMonthAmounts(student)[month]||0)>0).length,amount:students.reduce((sum,student)=>sum+Number(pastDueMonthAmounts(student)[month]||0),0)})).filter(item=>item.count>0);if(dueMonths.length){const oldest=dueMonths[0];facts.push(`${oldest.count} students have an overdue balance from ${monthYear(oldest.month,students)} (${money(oldest.amount)} total).`);}const recentCutoff=Date.now()-7*86400000,recentPayments=students.filter(student=>{const date=parseDate(latestPayment(student)?.date);return date&&date.getTime()>=recentCutoff;}).length;if(recentPayments)facts.push(`${recentPayments} students in this list have a payment recorded in the last 7 days.`);const messageCount=students.filter(permissionGivenTodayToMessage).length;if(messageCount)facts.push(`${messageCount} parent message${messageCount===1?' is':'s are'} due today after permission was given.`);return [...new Set(facts)];}
function renderTodayWorkInsight(){const details=document.getElementById('todayWorkInsight'),text=document.getElementById('todayWorkInsightText');if(!details||!text)return;const facts=inchargeMotivationFacts();details.hidden=!facts.length;if(!facts.length){text.textContent='';return;}todayWorkInsightIndex%=facts.length;text.textContent=facts[todayWorkInsightIndex];}
function nextTodayWorkInsight(){const facts=inchargeMotivationFacts();if(!facts.length)return;todayWorkInsightIndex=(todayWorkInsightIndex+1)%facts.length;renderTodayWorkInsight();}
function renderPermissionActions(){
  if(!data)return;
  initInchargeMonthControl();
  const select=document.getElementById('permissionFilter'),old=select.value;
  const all=allStudents(),selectedGroup=document.getElementById('groupFilter')?.value||'All',students=all.filter(student=>isInChargeLogin()||selectedGroup==='All'||displayGroup(student.group)===selectedGroup);
  const special=noCardWorkflowGroup(selectedGroup),standardGrid=document.getElementById('standardWorkGrid'),specialGrid=document.getElementById('nonCardGroupWorkGrid');
  if(standardGrid)standardGrid.hidden=special;if(specialGrid)specialGrid.hidden=!special;
  const expiryCounts={EXPIRED_YESTERDAY:0,GIVEN_TODAY:0,EXPIRING_TOMORROW:0};
   let cardTotal=0,cardPending=0,slipTotal=0,slipPending=0,givenTotal=0,givenPending=0,messageTotal=0,messagePending=0,messageSent=0,messagesExpired=0,messagesGiven=0,messagesTomorrow=0,stopCount=0,sendCount=0,collectCardTotal=0,collectCardPending=0,collectSlipTotal=0,collectSlipPending=0;
   for(const student of students){const category=todayWorkCategory(student),messageTask=parentMessageTask(student);if(Object.prototype.hasOwnProperty.call(expiryCounts,category))expiryCounts[category]++;if(biometricCardWorkEligible(student))cardTotal++;if(permissionSlipPopulationEligible(student))slipTotal++;if(cardToCollectBackEligible(student))collectCardTotal++;const tier=studentTier(student);if(inchargeActionNeeded(student)){if(tier==='SEND')sendCount++;else if(tier==='STOP')stopCount++;}if(biometricCardToIssue(student))cardPending++;if(permissionToIssueToday(student))slipPending++;if(permissionGivenToday(student)){givenTotal++;if(permissionGivenTodayToMessage(student))givenPending++;}if(messageTask?.due){messageTotal++;if(messageTask.sent)messageSent++;else{messagePending++;if(messageTask.category==='EXPIRED')messagesExpired++;else if(messageTask.category==='GIVEN_TODAY')messagesGiven++;else if(messageTask.category==='EXPIRING_TOMORROW')messagesTomorrow++;}}if(cardToCollectBack(student))collectCardPending++;if(slipExpiredToCollectEligible(student)){collectSlipTotal++;if(slipExpiredToCollect(student))collectSlipPending++;}}
   const actionCount=inchargeWorkStudents('TODAY_ACTION_LIST',students).length;
  const specialOptions=[[`Students with no due (${students.filter(student=>specialGroupWorkCategory(student,'SPECIAL_NO_DUE')).length})`,'SPECIAL_NO_DUE'],[`Students with permission (${students.filter(student=>specialGroupWorkCategory(student,'SPECIAL_WITH_PERMISSION')).length})`,'SPECIAL_WITH_PERMISSION'],[`Students with no permission (${students.filter(student=>specialGroupWorkCategory(student,'SPECIAL_NO_PERMISSION')).length})`,'SPECIAL_NO_PERMISSION']];
   if(isInChargeLogin())replaceOptions(select,[[`All Students (${students.length})`,'ALL'],...(special?specialOptions:[[`Cards to issue (${cardPending}/${cardTotal} pending)`,'BIOMETRIC_TO_ISSUE'],[`Slips to issue (${slipPending}/${slipTotal} pending)`,'PERMISSION_TO_ISSUE_PAID'],[`Cards to collect (${collectCardTotal} students outside eligibility)`,'COLLECT_BACK_CARD'],[`View action list (${actionCount}/${collectCardTotal} require action)`,'TODAY_ACTION_LIST'],[`Slips to collect (${collectSlipPending}/${collectSlipTotal} pending)`,'COLLECT_BACK_SLIP'],[`Parent messages today (${messagePending}/${messageTotal} remaining)`,'PARENT_MESSAGES_TODAY'],[`Messages sent today (${messageSent})`,'PARENT_MESSAGES_SENT_TODAY']])],old==='EXPIRING_TOMORROW'?'ALL':old);
  else replaceOptions(select,[[`All Students (${students.length})`,'ALL'],[`Cards to issue · ${cardPending} pending`,'BIOMETRIC_TO_ISSUE'],[`Permission slips to issue · ${slipPending} pending`,'PERMISSION_TO_ISSUE_PAID'],[`Cards to collect · ${collectCardPending}/${collectCardTotal} pending`,'COLLECT_BACK_CARD'],[`Slips to collect · ${collectSlipPending}/${collectSlipTotal} pending`,'COLLECT_BACK_SLIP'],[`Permission expired yesterday (${expiryCounts.EXPIRED_YESTERDAY})`,'EXPIRED_YESTERDAY'],[`Permission given today (${givenPending}/${givenTotal} messages pending)`,'PERMISSION_GIVEN_TODAY'],[`Permission expiring tomorrow (${expiryCounts.EXPIRING_TOMORROW})`,'EXPIRING_TOMORROW']],old);
   const messageTarget=todayMessageTarget(messageTotal,messagePending);loginFactItemsCache=null;currentWorkCounts={cardPending,cardTotal,collectCardPending,collectCardTotal,slipPending,actionCount,messagesPending:messageTarget.pending,messagesSent:messageSent,sendCount,stopCount};
   const labels={inchargeCardsCount:`${cardPending} / ${cardTotal} pending`,inchargeCardsShare:`${cardPending} cards still need issue from ${cardTotal} eligible students`,inchargeSlipsCount:`${slipPending} / ${slipTotal} pending`,inchargeSlipsShare:`${slipPending} slips still need issue from ${slipTotal} students in the permission/slip group`,inchargeGivenCount:`${messageTarget.pending} remaining`,inchargeGivenShare:`${messageSent} sent today · ${messageTarget.target} due today · Expired ${messagesExpired} · Given today ${messagesGiven} · Due tomorrow ${messagesTomorrow}`,inchargeActionCount:`${actionCount} / ${collectCardTotal} require action`,inchargeActionShare:`Students outside card eligibility · SEND ${sendCount} · STOP ${stopCount}`,inchargeCollectCardsCount:`${collectCardTotal} / ${collectCardTotal} students`,inchargeCollectSlipsCount:collectSlipPending?`${collectSlipPending} of ${collectSlipTotal} pending`:'No slips to collect'};Object.entries(labels).forEach(([id,value])=>{const target=document.getElementById(id);if(target)target.textContent=value;});
   const priorityCard=document.querySelector('.today-work-priority');if(priorityCard)priorityCard.hidden=special;if(!special)renderTodayWorkPriority({messages:messageTarget.pending,send:sendCount,stop:stopCount,slips:slipPending,collectCards:collectCardPending,cards:cardPending});const insight=document.getElementById('todayWorkInsight');if(insight)insight.hidden=!Boolean(data);
  const specialLabels={specialNoDueCount:`${students.filter(student=>specialGroupWorkCategory(student,'SPECIAL_NO_DUE')).length} students`,specialWithPermissionCount:`${students.filter(student=>specialGroupWorkCategory(student,'SPECIAL_WITH_PERMISSION')).length} students`,specialNoPermissionCount:`${students.filter(student=>specialGroupWorkCategory(student,'SPECIAL_NO_PERMISSION')).length} students`};Object.entries(specialLabels).forEach(([id,value])=>{const target=document.getElementById(id);if(target)target.textContent=value;});
  const groupLabel=isInChargeLogin()?currentAccessGroup():(selectedGroup==='All'?'All Groups':selectedGroup),workHeading=`${groupLabel} \u00b7 ${students.length} students`,heading=document.getElementById('inchargeWorkHeading'),headerTitle=document.getElementById('workHeaderTitle');if(heading)heading.textContent=workHeading;if(headerTitle)headerTitle.textContent=workHeading;showInchargeMotivation();
   const pendingByCard={BIOMETRIC_TO_ISSUE:cardPending,PERMISSION_TO_ISSUE_PAID:slipPending,COLLECT_BACK_CARD:collectCardPending,TODAY_ACTION_LIST:actionCount,COLLECT_BACK_SLIP:collectSlipPending,PARENT_MESSAGES_TODAY:messagePending};document.querySelectorAll('[data-work-card]').forEach(card=>{card.classList.toggle('active',card.dataset.workCard===select.value);const pending=pendingByCard[card.dataset.workCard];if(pending!==undefined){card.classList.toggle('is-pending',pending>0);card.classList.toggle('is-complete',pending===0);}});document.querySelectorAll('[data-special-work-card]').forEach(card=>card.classList.toggle('active',card.dataset.specialWorkCard===select.value));
}function refreshFilterCounts(){
  // Work cards are the first thing staff need after login. Render them before
  // filter menus, whose full-roster calculations can be substantially slower.
  try{renderPermissionActions();}catch(error){console.error(`[Edunidhi ${APP_BUILD}] work-card counts failed`,error);}
  for(const render of [renderStats,renderMonths,renderFeeTiers,renderDueFilter,renderPaidFilter,syncFilterOptions]){
    try{render();}catch(error){console.error(`[Edunidhi ${APP_BUILD}] filter count refresh failed`,error);}
  }
}
function renderHeaders(){const head=document.querySelector('#tableHeaders tr');if(!head)return;head.replaceChildren();TABLE_COLUMNS.forEach(([key,label])=>{const th=document.createElement('th');th.className='sortable';th.dataset.key=key;th.tabIndex=0;th.setAttribute('role','button');th.setAttribute('aria-label',`Sort by ${label}`);th.textContent=label;if(sortState.key===key)th.textContent+=sortState.descending?' ↓':' ↑';th.onclick=()=>sortBy(key);head.append(th);});}
function sortBy(key){if(sortState.key===key)sortState.descending=!sortState.descending;else{sortState.key=key;sortState.descending=true;}const pendingSearch=searchRenderTimer!==null;clearTimeout(searchRenderTimer);searchRenderTimer=null;renderRows({refreshCounts:false,reuseFiltered:!pendingSearch,sortFiltered:true});}
function payableTillDate(student){return pastDueTotal(student)+paidInCurrentAcademicYear(student);}
function sortableValue(student,key){const last=latestPayment(student);const available={student:student.name,lastPaid:last?parseDate(last.date)?.getTime()||0:0,dueTillDate:pastDueTotal(student),permissionDate:parseDate(effectivePermissionDate(student))?.getTime()||0,actions:''};return available[key]??'';}
function sortStudentList(students){const direction=sortState.descending?-1:1,work=document.getElementById('permissionFilter')?.value,issueList=work==='BIOMETRIC_TO_ISSUE'||work==='PERMISSION_TO_ISSUE_PAID',issued=student=>{if(work==='BIOMETRIC_TO_ISSUE')return cardAlreadyIssued(student);const key=workTaskKey(student,'PERMISSION');return Boolean(key&&workTaskSavedKey(student,'PERMISSION')===key);},prepared=students.map((student,index)=>({student,index,value:sortableValue(student,sortState.key)}));prepared.sort((a,b)=>{if(work==='TODAY_ACTION_LIST'){const aRank=studentTier(a.student)==='SEND'?0:1,bRank=studentTier(b.student)==='SEND'?0:1;if(aRank!==bRank)return aRank-bRank;}if(issueList){const aIssued=issued(a.student),bIssued=issued(b.student);if(aIssued!==bIssued)return aIssued?1:-1;}const comparison=typeof a.value==='number'&&typeof b.value==='number'?a.value-b.value:String(a.value).localeCompare(String(b.value),'en',{numeric:true});return comparison?direction*comparison:a.index-b.index;});return prepared.map(item=>item.student);}
function renderData({deferCounts=false}={}){
  updateToleranceButton();updateScheduleButton();
  document.getElementById('filterButton').disabled=false;
  if(currentAccessGroup()!=='All Groups')document.getElementById('groupFilter').value=currentAccessGroup();
  else{const select=document.getElementById('groupFilter'),allowed=['All',...ALL_SCHOOL_GROUPS],saved=sessionStorage.getItem('edunidhi_selected_group_filter')||'';if(allowed.includes(saved)){if(!Array.from(select.options).some(option=>option.value===saved))select.add(new Option(saved,saved));select.value=saved;pendingLoginGroup='';}else if(pendingLoginGroup){document.getElementById('groupFilter').value=allowed.includes(pendingLoginGroup)?pendingLoginGroup:'All';pendingLoginGroup='';}}
  applyAccessVisibility();
  const notice=document.getElementById('notice'),unmappedStudents=data.groups?.Unmapped||[],unmapped=unmappedStudents.length;
  const demoOnly=unmapped===1&&safe(unmappedStudents[0].className).trim().toUpperCase()==='DEMO';
  notice.textContent=demoOnly?'One SchoolKnot record is classed Demo. It remains visible in All Groups and is not counted in a school group.':unmapped?`${unmapped} SchoolKnot records could not be matched to a school group. They remain visible in All Groups and under Unmapped.`:'';
  notice.hidden=!unmapped;
  if(isInChargeLogin()&&!filtersApplied){document.getElementById('feeStatus').value='ALL';document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';document.getElementById('permissionFilter').value=currentAccessGroup()==='SSC 1-5 + SSC 6-10 + CBSE 1-10'?'ALL':'BIOMETRIC_TO_ISSUE';filtersApplied=true;rowLimit=100;}
  if(deferCounts){try{renderPermissionActions();}catch(error){console.error(`[Edunidhi ${APP_BUILD}] initial work-card render failed`,error);}}renderRows({refreshCounts:!deferCounts});if(deferCounts)queueFilterCountRefresh();document.getElementById('update').disabled=false;document.getElementById('toleranceButton').disabled=currentAccessGroup()!=='All Groups';
  startBackgroundRefreshMonitor();
  if(!filtersApplied&&!isInChargeLogin())openFilters();
}
function renderStats(){
  if(!data)return;const select=document.getElementById('groupFilter'),old=select.value,students=allStudents();
  if(currentAccessGroup()!=='All Groups'){const group=currentAccessGroup(),count=students.length;replaceOptions(select,[[`${group} (${count})`,group]],group);syncManagementGroupSelect();return;}
  const options=[[`All Groups (${students.length})`,'All']];ALL_SCHOOL_GROUPS.forEach(name=>{const count=students.filter(student=>displayGroup(student.group)===name).length;options.push([`${name} (${count})`,name]);});const unmappedCount=students.filter(student=>displayGroup(student.group)==='Unmapped').length;if(unmappedCount)options.push([`Unmapped (${unmappedCount})`,'Unmapped']);const saved=sessionStorage.getItem('edunidhi_selected_group_filter')||'';replaceOptions(select,options,filterCountPreview?old:(options.some(([,value])=>value===saved)?saved:old));syncManagementGroupSelect();
}
function renderMonths(){
  if(!data)return;
  const select=document.getElementById('monthFilter'),old=select.value,students=allStudents().filter(student=>filterMatch(student,{month:false}));
  const options=[[`All Months (${students.length})`,'All']];
  // Keep every month that exists anywhere in the loaded roster selectable.
  // If the current group/status intersection has zero students for a month,
  // dropping its option makes applyFilters assign an invalid value and reset
  // the user's month selection back to All.
  MONTH_ORDER.filter(key=>allStudents().some(student=>Number(monthAmounts(student)[key]||0)>0)).forEach(key=>{
    const cohort=students.filter(student=>Number(monthAmounts(student)[key]||0)>0),only=cohort.filter(student=>monthExclusive(student,key)).length;
    options.push([`${monthYear(key,students)} (${only}/${cohort.length})`,key]);
  });
  const undated=students.filter(student=>Number(monthAmounts(student)[UNSCHEDULED_MONTH]||0)>0);
  if(undated.length)options.push([`Undated Dues (${undated.length})`,UNSCHEDULED_MONTH]);
  replaceOptions(select,options,old);
}
function renderSummary(){
  const selected=document.getElementById('monthFilter').value,students=allStudents().filter(student=>filterMatch(student,{month:false}));
  document.getElementById('monthBanner').classList.toggle('summary-compact',selected==='All');
  const imageButton=document.getElementById('shareImageButton');if(imageButton){imageButton.textContent='OPEN IMAGE';imageButton.title='Open a compact image grouped by action and oldest due month.';imageButton.disabled=!filteredStudents.length;}
  if(selected==='All'){
    document.getElementById('monthBadge').textContent='OUTSTANDING DUES';
    // Match the first count to the exact student list/load-more total. Report
    // overdue balances separately because a student may have an outstanding
    // SchoolKnot balance that is not yet past due.
    const withDuesTillDate=filteredStudents.filter(student=>pastDueTotal(student)>0),dueTillDate=withDuesTillDate.reduce((sum,student)=>sum+pastDueTotal(student),0);
    document.getElementById('summaryText').textContent=`Showing ${filteredStudents.length} students in the current list · ${withDuesTillDate.length} with dues till date (Total: ${summaryMoney(dueTillDate)})`;
    document.getElementById('onlyMonthPill').hidden=true;document.getElementById('otherMonthPill').hidden=true;return;
  }
  if(selected===UNSCHEDULED_MONTH){
    const cohort=students.filter(student=>Number(monthAmounts(student)[selected]||0)>0);
    const visibleSet=new Set(filteredStudents),visible=cohort.filter(student=>visibleSet.has(student));
    const total=visible.reduce((sum,student)=>sum+Number(monthAmounts(student)[selected]||0),0);
    document.getElementById('monthBadge').textContent='UNDATED DUES';
    document.getElementById('summaryText').textContent=`Showing ${visible.length} of ${cohort.length} students with outstanding items that have no due date in SchoolKnot (Total: ${summaryMoney(total)})`;
    document.getElementById('onlyMonthPill').hidden=true;document.getElementById('otherMonthPill').hidden=true;return;
  }
  const cohort=students.filter(student=>Number(monthAmounts(student)[selected]||0)>0),only=cohort.filter(student=>monthExclusive(student,selected)),onlySet=new Set(only),other=cohort.filter(student=>!onlySet.has(student));
  const amount=student=>Number(monthAmounts(student)[selected]||0),onlyTotal=only.reduce((sum,student)=>sum+amount(student),0),otherTotal=other.reduce((sum,student)=>sum+amount(student),0),allTotal=cohort.reduce((sum,student)=>sum+amount(student),0),label=monthYear(selected,students);
  document.getElementById('monthBadge').textContent=`${selected} BIFURCATION`;
  const visibleSet=new Set(filteredStudents),visibleCohort=cohort.filter(student=>visibleSet.has(student));
  document.getElementById('summaryText').textContent=`Showing ${visibleCohort.length} of ${cohort.length} student names in ${label} (Total Dues: ${summaryMoney(visibleCohort.reduce((sum,student)=>sum+amount(student),0))})`;
  // Keep both category totals based on the full selected group/fee-status cohort;
  // clicking a pill filters the table but must not erase the other pill's count.
  document.getElementById('onlyMonthCount').textContent=`${only.length} students of only ${label}:`;document.getElementById('onlyMonthTotal').textContent=summaryMoney(onlyTotal);
  document.getElementById('otherMonthCount').textContent=`${other.length} from previous / unclassified dues + ${label}:`;document.getElementById('otherMonthTotal').textContent=summaryMoney(otherTotal);
  document.getElementById('onlyMonthPill').classList.toggle('selected',monthGroupFilter==='ONLY');document.getElementById('otherMonthPill').classList.toggle('selected',monthGroupFilter==='OTHER');
  document.getElementById('onlyMonthPill').hidden=false;document.getElementById('otherMonthPill').hidden=false;
}
function selectTodayWork(category){const current=document.getElementById('permissionFilter').value,next=category===current?'ALL':category;document.getElementById('permissionFilter').value=next;document.getElementById('feeStatus').value='ALL';document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';filtersApplied=true;rowLimit=100;monthGroupFilter='ALL';document.getElementById('search').value='';document.getElementById('activeFilterSummary').textContent=next==='ALL'?`${currentAccessGroup()} · All students`:next==='TODAY_ACTION_LIST'?'STOP and SEND action list':document.querySelector(`[data-work-card="${next}"] strong`)?.textContent||'Today’s work';if(next==='ALL'){sortState={key:'dueTillDate',descending:true};renderRows({refreshCounts:false});}else{filteredStudents=inchargeWorkStudents(next);renderRows({refreshCounts:false,reuseFiltered:true,sortFiltered:true});}document.querySelectorAll('[data-work-card]').forEach(card=>card.classList.toggle('active',card.dataset.workCard===next));}
function shareTodayWork(category){if(!sessionStorage.getItem('edunidhi_session'))return;const students=inchargeWorkStudents(category),title=category==='TODAY_ACTION_LIST'?'ACTION LIST':category==='COLLECT_BACK_SLIP'?'SLIPS TO COLLECT BACK':document.querySelector(`[data-work-card="${category}"] strong`)?.textContent||'STUDENT LIST',lines=[`*${title}*`];const grouped=(items,keyFn)=>{const map=new Map();items.forEach(student=>{const key=keyFn(student)||'Class not listed';if(!map.has(key))map.set(key,[]);map.get(key).push(student);});return map;},shortDate=value=>{const date=parseDate(value);return date?`${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')}`:'--/--';},shortGrade=student=>safe(student.className).trim().match(/^([A-Z0-9-]+)/i)?.[1]||'Class';
  if(category==='TODAY_ACTION_LIST'){for(const state of ['SEND','STOP']){lines.push('',`*${state}:*`);students.filter(student=>studentTier(student)===state).map(student=>({name:safe(student.name).trim(),grade:shortGrade(student)})).filter(item=>item.name).sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'})).forEach(item=>lines.push(`${item.name} [${item.grade}]`));}}
  else if(category==='PERMISSION_TO_ISSUE_PAID'){for(const expiry of [...new Set(students.map(student=>effectivePermissionDate(student)))].sort()){lines.push('',`*TILL ${shortDate(expiry)}:*`);const due=students.filter(student=>effectivePermissionDate(student)===expiry);for(const [className,list] of grouped(due,student=>student.className)){lines.push(`*${className}:* ${list.map(student=>`${safe(student.name)} (${shortDate(effectivePermissionDate(student))})`).join(', ')}`);}}}
  else{for(const [className,list] of grouped(students,student=>student.className))lines.push('',`*${className}:*`,list.map(student=>`${safe(student.name)}${['PERMISSION_TO_ISSUE_PAID','COLLECT_BACK_SLIP'].includes(category)?` (${shortDate(effectivePermissionDate(student))})`:''}`).join(', '));}
  const message=lines.join('\n');window.open(`https://wa.me/?text=${encodeURIComponent(message)}`,'_blank','noopener');}
function showMyGroupData(){if(!isInChargeLogin())return;document.getElementById('permissionFilter').value='ALL';document.getElementById('feeStatus').value='ALL';document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';filtersApplied=true;rowLimit=100;monthGroupFilter='ALL';sortState={key:'dueTillDate',descending:true};document.getElementById('activeFilterSummary').textContent=`${currentAccessGroup()} · My group data`;document.querySelectorAll('[data-work-card]').forEach(button=>button.classList.remove('active'));renderRows({refreshCounts:false});}
function filterChanged(){rowLimit=100;monthGroupFilter='ALL';clearTimeout(searchRenderTimer);searchRenderTimer=setTimeout(()=>{searchRenderTimer=null;renderRows({refreshCounts:false});},120);}
function monthChanged(){rowLimit=100;monthGroupFilter='ALL';renderRows();}
function toggleBifurcationGroup(group){rowLimit=100;monthGroupFilter=monthGroupFilter===group?'ALL':group;renderRows();}
function syncFilterOptions(preservedValues=null,skipTargetId=''){[['groupFilter','groupFilterVisible','group'],['feeStatus','feeStatusVisible','feeStatus'],['monthFilter','monthFilterVisible','month'],['paidFilter','paidFilterVisible','paid'],['permissionFilter','permissionFilterVisible','permission']].forEach(([sourceId,targetId,key])=>{const source=document.getElementById(sourceId),target=document.getElementById(targetId);if(!source||!target||target.id===skipTargetId)return;const preserved=preservedValues?.[key],previous=target.selectedOptions[0],selected=preserved??source.value;target.replaceChildren(...Array.from(source.options,option=>{const copy=new Option(option.textContent,option.value);copy.disabled=option.disabled;return copy;}));if(preserved!==undefined&&!Array.from(target.options).some(option=>option.value===preserved))target.add(new Option(previous?.textContent||String(preserved),preserved));target.value=selected;});}
function filterDraftValues(){return {group:document.getElementById('groupFilter').value,feeStatus:document.getElementById('feeStatusVisible').value,month:document.getElementById('monthFilterVisible').value,paid:document.getElementById('paidFilterVisible').value,permission:document.getElementById('permissionFilterVisible').value};}
function filterDraftHasChanges(){if(!filterDraftOriginal)return false;const draft=filterDraftValues();return ['group','feeStatus','month','paid','permission'].some(key=>draft[key]!==filterDraftOriginal[key]);}
function updateApplyFiltersButton(){const button=document.querySelector('#filterModal .filter-form-actions .primary-button');if(!button)return;const changed=filterDraftHasChanges();button.disabled=!changed;button.textContent=changed?'Apply filters':'No changes';}
function previewFilterCounts(event){if(!data)return;const draft=filterDraftValues(),changedControl=event?.currentTarget?.id||event?.target?.id||'';filterCountPreview=draft;renderStats();renderMonths();renderFeeTiers();renderDueFilter();renderPaidFilter();renderPermissionActions();syncFilterOptions(draft,changedControl);updateApplyFiltersButton();}
function openFilters(){if(!data)return;filterCountPreview=null;syncFilterOptions();filterDraftOriginal={group:document.getElementById('groupFilter').value,feeStatus:document.getElementById('feeStatus').value,month:document.getElementById('monthFilter').value,paid:document.getElementById('paidFilter').value,permission:document.getElementById('permissionFilter').value};['feeStatusVisible','monthFilterVisible','paidFilterVisible','permissionFilterVisible'].forEach(id=>document.getElementById(id).onchange=previewFilterCounts);document.getElementById('filterModal').hidden=false;updateApplyFiltersButton();}
function closeFilters(force=false){if(!filtersApplied&&!force)return;document.getElementById('filterModal').hidden=true;if(!force&&filterDraftOriginal){document.getElementById('groupFilter').value=filterDraftOriginal.group;document.getElementById('feeStatus').value=filterDraftOriginal.feeStatus;document.getElementById('monthFilter').value=filterDraftOriginal.month;document.getElementById('paidFilter').value=filterDraftOriginal.paid;document.getElementById('permissionFilter').value=filterDraftOriginal.permission;}filterDraftOriginal=null;if(!force){filterCountPreview=null;refreshFilterCounts();}}
function resetFilterDraft(){document.getElementById('feeStatusVisible').value='ALL';document.getElementById('monthFilterVisible').value='All';document.getElementById('paidFilterVisible').value='ALL';document.getElementById('permissionFilterVisible').value='ALL';previewFilterCounts();}
let filterCountRefreshId=0,pendingFilterApplyButton=null;
function queueFilterCountRefresh(button){
  if(button)pendingFilterApplyButton=button;
  const refreshId=++filterCountRefreshId,finish=()=>{if(refreshId!==filterCountRefreshId)return;refreshFilterCounts();if(pendingFilterApplyButton){pendingFilterApplyButton.disabled=false;pendingFilterApplyButton.textContent='Apply filters';pendingFilterApplyButton=null;}};
  if(typeof requestIdleCallback==='function')requestIdleCallback(finish,{timeout:800});else setTimeout(finish,0);
}
function filterSummaryLabel(id,fallback){const text=document.getElementById(id).selectedOptions[0]?.textContent||fallback;return text.replace(/\s*\([\d,]+\)\s*$/,'');}
function applyFilters(){
  if(!filterDraftHasChanges())return;
  if(currentAccessGroup()!=='All Groups')document.getElementById('groupFilter').value=currentAccessGroup();
  pendingLoginGroup='';if(currentAccessGroup()==='All Groups')sessionStorage.setItem('edunidhi_selected_group_filter',document.getElementById('groupFilter').value);
  [['feeStatusVisible','feeStatus'],['monthFilterVisible','monthFilter'],['paidFilterVisible','paidFilter'],['permissionFilterVisible','permissionFilter']].forEach(([from,to])=>{document.getElementById(to).value=document.getElementById(from).value;});
  filtersApplied=true;filterCountPreview=null;filterDraftOriginal=null;closeFilters(true);rowLimit=100;monthGroupFilter='ALL';if(document.getElementById('permissionFilter').value==='ALL')sortState={key:'dueTillDate',descending:true};
  document.getElementById('activeFilterSummary').textContent=[filterSummaryLabel('groupFilter','All Groups'),filterSummaryLabel('feeStatus','All Fee Statuses'),filterSummaryLabel('monthFilter','All Months'),filterSummaryLabel('paidFilter','All Paid Activity'),filterSummaryLabel('permissionFilter','All Students')].join(' · ');
  const applyButton=document.querySelector('#filterModal .filter-form-actions .primary-button');if(applyButton){applyButton.disabled=true;applyButton.textContent='Applying…';}
  // Counts were previewed as each filter changed. Refresh once against the
  // committed selections so every menu and the displayed rows agree.
  renderRows({refreshCounts:true});
  if(applyButton){applyButton.disabled=true;applyButton.textContent='No changes';}syncManagementGroupSelect();
}
function toIsoDate(value){const date=parseDate(value);if(!date)return '';return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function formatPermissionDisplayDate(value){const date=parseDate(value);return date?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(date):'Set date';}
function formatPermissionShortDate(value){const date=parseDate(value);return date?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'2-digit'}).format(date):safe(value);}
function openPermissionActions(student){permissionActionStudent=student;document.getElementById('permissionActionTitle').textContent=safe(student.name)+' - '+safe(student.className);const input=document.getElementById('permissionActionDate');input.value=effectivePermissionDate(student);input.disabled=false;document.getElementById('savePermissionDateButton').disabled=false;document.getElementById('permissionStopButton').disabled=false;document.getElementById('permissionSendButton').disabled=false;document.getElementById('permissionActionModal').hidden=false;}
function closePermissionActions(){document.getElementById('permissionActionModal').hidden=true;permissionActionStudent=null;}
function savePermissionActionDate(){if(!permissionActionStudent)return;savePermissionDate(permissionActionStudent,document.getElementById('permissionActionDate'));}
function requireFreshStudentData(){if(data&&!data.dashboardStale)return true;if(data?.dashboardStale)status('Student list is updating','Wait for the latest student list before saving this action.',true);else status('Student list unavailable','Wait for your saved student list to load before marking actions.',true);return false;}
function updateVisibleStudentRow(student,keys=['permissionDate']){const rows=document.querySelectorAll('#studentRows tr'),admission=safe(student.admission);let row=null;for(const item of rows){if(item.dataset.admission===admission){row=item;break;}}if(!row)return;keys.forEach(key=>{const oldCell=row.querySelector(`td[data-key="${key}"]`);if(oldCell)oldCell.replaceWith(createCell(key,student));});}
function queueStudentCacheWrite(){window.setTimeout(()=>{try{cacheCurrentData();}catch(error){console.warn('Could not save the latest action to this device cache.',error);}},0);}
function queueWorkSummaryRefresh(){const refresh=()=>{try{renderStats();renderPermissionActions();}catch(error){console.warn('Could not refresh action counts.',error);}};if('requestIdleCallback'in window)window.requestIdleCallback(refresh,{timeout:1200});else window.setTimeout(refresh,100);}
function savePermissionDate(student,input){
  if(!requireFreshStudentData())return;
  const date=input.value,previousDate=String(student.permissionDate||''),previousSource=student.permissionDateSource,previousUpdatedAt=student.permissionDateUpdatedAt,previousHistory=(student.permissionHistory||[]).slice(),optimisticAt=new Date().toISOString();
  student.permissionDate=date;student.permissionDateSource='INDIVIDUAL';student.permissionDateUpdatedAt=optimisticAt;
  if(date&&(date!==previousDate||String(previousSource||'').toUpperCase()==='BULK'))student.permissionHistory=previousHistory.concat([{changedAt:optimisticAt,previousDate,permissionDate:date,source:'MANUAL'}]);
  delete student.permissionWorkNoPaymentKey;invalidateStudentMetrics(student);closePermissionActions();renderRows({refreshCounts:true});
  saveWorkActionWithRetry('savePermission',{admission:safe(student.admission),date}).then(result=>{
    student.permissionDateSource=result.data?.permissionDateSource||'INDIVIDUAL';student.permissionDateUpdatedAt=result.data?.updatedAt||student.permissionDateUpdatedAt;
    if(result.data?.updatedAt){const item=student.permissionHistory?.find(entry=>entry.changedAt===optimisticAt);if(item)item.changedAt=result.data.updatedAt;}
    if(result.workflowRevision!==undefined)data.workflowRevision=Number(result.workflowRevision);queueStudentCacheWrite();queueWorkSummaryRefresh();
  }).catch(error=>{
    student.permissionDate=previousDate;student.permissionDateSource=previousSource;student.permissionDateUpdatedAt=previousUpdatedAt;student.permissionHistory=previousHistory;delete student.permissionWorkNoPaymentKey;invalidateStudentMetrics(student);renderRows({refreshCounts:true});queueStudentCacheWrite();
    const failure=`${safe(student.name||student.admission)}: Could not save the permission date. ${safe(error.message||'Please try again.')}`;status('Permission save failed',failure,true);const notice=document.getElementById('inchargeSimpleNotice');if(isInChargeLogin()&&notice){notice.textContent=failure;notice.classList.remove('is-stale');notice.classList.add('is-error');}
  });
}
function saveCardCollected(student,button){if(!requireFreshStudentData()||!student||button.disabled)return;const oldStatus=student.cardStatus,oldAction=student.manualActionState;student.cardStatus='COLLECTED';if(oldAction==='CARD_ISSUED')student.manualActionState='STOP';invalidateStudentMetrics(student);button.disabled=true;button.textContent='Saving...';cacheCurrentData();renderRows({refreshCounts:false});renderPermissionActions();callApi('saveActionState',{admission:safe(student.admission),state:'CARD_COLLECTED'}).then(result=>{if(!result.ok)throw new Error(result.error||'Could not save card collection.');student.cardStatus=result.data.cardStatus||'COLLECTED';student.manualActionState=result.data.state||'STOP';student.cardStatusUpdatedAt=result.data.updatedAt||new Date().toISOString();if(result.data.workflowRevision!==undefined)data.workflowRevision=Number(result.data.workflowRevision);cacheCurrentData();renderRows({refreshCounts:false});renderPermissionActions();}).catch(error=>{student.cardStatus=oldStatus;student.manualActionState=oldAction;invalidateStudentMetrics(student);button.disabled=false;button.textContent='Collected';cacheCurrentData();renderRows({refreshCounts:false});renderPermissionActions();status('Card not marked collected',safe(error.message||'Please retry.'),true);});}
function saveManualActionState(student,state,button){if(!requireFreshStudentData()||!student)return;const oldState=student.manualActionState,oldAt=student.manualActionUpdatedAt,now=new Date().toISOString();student.manualActionState=state;student.manualActionUpdatedAt=now;invalidateStudentMetrics(student);cacheCurrentData();renderRows({refreshCounts:false});renderFeeTiers();renderPermissionActions();closePermissionActions();status('Saving student action',`${safe(student.name)} \u00b7 ${state}`);callApi('saveActionState',{admission:safe(student.admission),state}).then(result=>{if(!result.ok)throw new Error(result.error||'Could not save the student action.');student.manualActionState=result.data.state;student.manualActionUpdatedAt=result.data.updatedAt;if(result.data.workflowRevision!==undefined)data.workflowRevision=Number(result.data.workflowRevision);if(result.revision)data.dashboardRevision=result.revision;cacheCurrentData();status('Action saved',`${safe(student.name)} moved to ${state}.`);}).catch(error=>{student.manualActionState=oldState;student.manualActionUpdatedAt=oldAt;invalidateStudentMetrics(student);cacheCurrentData();renderRows({refreshCounts:false});renderFeeTiers();renderPermissionActions();status('Action save failed',safe(error.message||'The change was rolled back. Try again.'),true);});}
function saveWorkActionWithRetry(action,payload,attempt=0){return callApi(action,payload).then(result=>{if(result?.ok)return result;throw new Error(result?.error||'The save did not complete.');}).catch(error=>{const message=safe(error?.message||error).toLowerCase(),retryable=/another change|still saving|refreshing|update is running|timed out|did not respond|network|try again in a moment|save did not complete/.test(message);if(!retryable||attempt>=5)throw error;return new Promise(resolve=>setTimeout(resolve,400*(attempt+1))).then(()=>saveWorkActionWithRetry(action,payload,attempt+1));});}
function savePermissionWorkIssued(student,button,workType='PERMISSION'){
  if(!requireFreshStudentData()||!student)return;
  const undoing=button.dataset.saved==='yes';if(button.disabled&&!undoing)return;
  const messageStatusOnly=workType==='SLIP_MESSAGE'||workType==='PERMISSION_MESSAGE';
  const field=workType==='CARD'?'cardWorkIssuedPaymentKey':workType==='MESSAGE'?'expiringTomorrowMessageKey':workType==='GIVEN_MESSAGE'?'permissionGivenTodayMessageKey':workType==='SLIP_COLLECTED'?'slipCollectedKey':workType==='SLIP_MESSAGE'?'slipCollectedMessageKey':workType==='PERMISSION_MESSAGE'?'permissionSlipMessageKey':'permissionWorkIssuedPaymentKey';
  const sentAtField=workType==='MESSAGE'?'expiringTomorrowMessageSentAt':workType==='GIVEN_MESSAGE'?'permissionGivenTodayMessageSentAt':workType==='SLIP_MESSAGE'?'slipCollectedMessageSentAt':'',oldSentAt=sentAtField?String(student[sentAtField]||''):'';
  const oldKey=String(student[field]||''),oldCardStatus=student.cardStatus,oldCardStatusUpdatedAt=student.cardStatusUpdatedAt,oldManualActionState=student.manualActionState;
  const key=undoing?oldKey:workType==='CARD'?'CARD_ELIGIBLE':workType==='PERMISSION'||workType==='PERMISSION_MESSAGE'?(bulkPermissionSlipKey(student)||currentYearPaymentWorkKey(student)):workType==='MESSAGE'?permissionExpiringTomorrowWorkKey(student):workType==='GIVEN_MESSAGE'?permissionGivenTodayMessageKey(student):workType==='SLIP_COLLECTED'||workType==='SLIP_MESSAGE'?effectivePermissionDate(student):'';
  if(!undoing&&!key){status('Cannot save this task','This item is no longer in the current list. Refresh and try again.',true);return;}
  if(undoing){
    student[field]='';if(sentAtField)student[sentAtField]='';if(workType==='CARD'){student.cardStatus='';student.manualActionState='';student.cardStatusUpdatedAt='';invalidateStudentMetrics(student);}
    button.dataset.saved='';button.disabled=true;button.classList.remove('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent='Saving...';
    const req=saveWorkActionWithRetry('saveWorkIssue',{admission:safe(student.admission),workType,paymentKey:''});
    cacheCurrentData();renderRows({refreshCounts:false});renderPermissionActions();
    req.then(result=>{if(!result.ok)throw new Error(result.error||'Could not undo this action.');if(workType==='CARD'){student.cardStatus=result.data.cardStatus||'';student.manualActionState=result.data.state||'STOP';student.cardStatusUpdatedAt=result.data.updatedAt||'';}if(result.data.workflowRevision!==undefined)data.workflowRevision=Number(result.data.workflowRevision);queueStudentCacheWrite();renderRows({refreshCounts:false});renderPermissionActions();})
      .catch(error=>{student[field]=oldKey;if(sentAtField)student[sentAtField]=oldSentAt;student.cardStatus=oldCardStatus;student.manualActionState=oldManualActionState;student.cardStatusUpdatedAt=oldCardStatusUpdatedAt;invalidateStudentMetrics(student);button.disabled=false;button.dataset.saved='yes';button.classList.add('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent='Undo';cacheCurrentData();renderRows({refreshCounts:false});renderPermissionActions();status('Undo failed',safe(error.message||'Please retry.'),true);});
    return;
  }
  const keyToSave=workType==='CARD'?'CARD_ELIGIBLE':workType==='PERMISSION'||workType==='PERMISSION_MESSAGE'?(bulkPermissionSlipKey(student)||currentYearPaymentWorkKey(student)):workType==='MESSAGE'?permissionExpiringTomorrowWorkKey(student):workType==='GIVEN_MESSAGE'?permissionGivenTodayMessageKey(student):workType==='SLIP_COLLECTED'||workType==='SLIP_MESSAGE'?effectivePermissionDate(student):'';
  if(!keyToSave){status('Cannot save this task','This item is no longer in the current list. Refresh and try again.',true);return;}
  const originalLabel=button.querySelector('span')?.textContent||'';student[field]=keyToSave;if(sentAtField)student[sentAtField]=new Date().toISOString();
  if(workType==='CARD'){student.cardStatus='ISSUED';student.manualActionState='CARD_ISSUED';student.cardStatusUpdatedAt=new Date().toISOString();invalidateStudentMetrics(student);}if(workType==='SLIP_COLLECTED')invalidateStudentMetrics(student);
  const savedLabel=workType==='CARD'?'Issued':workType==='SLIP_COLLECTED'?'Collected':messageStatusOnly?'Message sent':workType==='PERMISSION'?'Slip issued':'Saved';
  button.disabled=true;button.dataset.saved='';button.classList.add('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent=savedLabel;button.setAttribute('aria-label',savedLabel);button.closest('tr')?.classList.add('work-issued');
  const saveRequest=workType==='CARD'?saveWorkActionWithRetry('saveActionState',{admission:safe(student.admission),state:'CARD_ISSUED'}):saveWorkActionWithRetry('saveWorkIssue',{admission:safe(student.admission),workType,paymentKey:keyToSave});
  saveRequest.then(result=>{if(!result.ok)throw new Error(result.error||'Could not save this task status.');if(workType==='CARD'){student.cardStatus=result.data.cardStatus||'ISSUED';student.manualActionState=result.data.state||'CARD_ISSUED';student.cardStatusUpdatedAt=result.data.updatedAt||result.data.issuedAt||student.cardStatusUpdatedAt;invalidateStudentMetrics(student);}else student[field]=result.data.paymentKey;if(sentAtField)student[sentAtField]=result.data.issuedAt||student[sentAtField];if(result.data.workflowRevision!==undefined)data.workflowRevision=Number(result.data.workflowRevision);if(result.revision!==undefined)data.dashboardRevision=result.revision;queueStudentCacheWrite();button.dataset.saved='yes';button.disabled=false;if(button.querySelector('span'))button.querySelector('span').textContent=`${savedLabel} - Undo`;button.setAttribute('aria-label',`${savedLabel}. Tap to undo.`);button.classList.add('is-issued');if(isInChargeLogin()&&data&&!loginPaymentDeltaWarning)refreshInchargeFreshnessNotice();queueWorkSummaryRefresh();})
    .catch(error=>{student[field]=oldKey;if(sentAtField)student[sentAtField]=oldSentAt;if(workType==='CARD'){student.cardStatus=oldCardStatus;student.manualActionState=oldManualActionState;student.cardStatusUpdatedAt=oldCardStatusUpdatedAt;invalidateStudentMetrics(student);}if(workType==='SLIP_COLLECTED')invalidateStudentMetrics(student);button.closest('tr')?.classList.remove('work-issued');button.disabled=false;button.dataset.saved='';button.classList.remove('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent=originalLabel;button.setAttribute('aria-label',button.title);cacheCurrentData();if(!messageStatusOnly){renderRows({refreshCounts:false});renderPermissionActions();}const failure=`${safe(student.name||student.admission)}: Could not save this action. ${safe(error.message||'Please try again.')}`;status('Task status not saved',failure,true);const notice=document.getElementById('inchargeSimpleNotice');if(isInChargeLogin()&&notice){notice.textContent=failure;notice.classList.remove('is-stale');notice.classList.add('is-error');}});
}
function setIdCardTolerance(){const selectedGroup=document.getElementById('groupFilter')?.value||'All',groupSelect=document.getElementById('toleranceGroup');if(groupSelect)groupSelect.value=selectedGroup==='All'?'All Groups':selectedGroup;loadToleranceForSelectedGroup();document.getElementById('toleranceModal').hidden=false;}
function loadToleranceForSelectedGroup(){const group=document.getElementById('toleranceGroup')?.value||'All Groups',settings=group==='All Groups'?{type:data?.idCardToleranceType||'amount',percent:Number(data?.idCardTolerancePercent||0),month:data?.idCardToleranceMonth||defaultWorkMonth(),cents:Number(data?.idCardToleranceCents||0)}:toleranceSettingsFor(group);const type=document.getElementById('toleranceType'),value=document.getElementById('toleranceValue'),month=document.getElementById('toleranceMonth');type.value=['percentage','monthPercentage'].includes(settings.type)?settings.type:'amount';type.dataset.previous=type.value;value.value=type.value==='percentage'||type.value==='monthPercentage'?String(settings.percent||0):String(Number(settings.cents||0)/100);if(month)month.value=MONTH_ORDER.includes(settings.month)?settings.month:defaultWorkMonth();toggleToleranceUnit();}
function changeToleranceType(){const type=document.getElementById('toleranceType'),value=document.getElementById('toleranceValue');if(type.value==='monthPercentage'&&type.dataset.previous!=='monthPercentage')value.value='100';type.dataset.previous=type.value;toggleToleranceUnit();}
function toggleToleranceUnit(){const type=document.getElementById('toleranceType').value,input=document.getElementById('toleranceValue'),unit=document.getElementById('toleranceUnit'),hint=document.getElementById('toleranceHint'),monthField=document.getElementById('toleranceMonthField'),valueLabel=document.getElementById('toleranceValueLabel'),percent=type==='percentage'||type==='monthPercentage';if(monthField)monthField.hidden=type!=='monthPercentage';input.max=percent?'100':'1000000';input.step='0.01';unit.textContent=percent?'%':'₹';if(valueLabel)valueLabel.textContent=percent?'Allowed percentage':'Allowed amount';hint.textContent=type==='monthPercentage'?'Card eligibility allows a past-due balance up to this percentage of the selected month’s scheduled fees.':type==='percentage'?'Compared with this student’s fee payable through today.':'Maximum past-due amount allowed.';}
function closeTolerance(){document.getElementById('toleranceModal').hidden=true;}
function saveIdCardTolerance(event){event.preventDefault();const type=document.getElementById('toleranceType').value,value=Number(document.getElementById('toleranceValue').value),month=document.getElementById('toleranceMonth')?.value||defaultWorkMonth(),group=document.getElementById('toleranceGroup')?.value||'All Groups';if(!Number.isFinite(value)||value<0||(['percentage','monthPercentage'].includes(type)&&value>100)||(type==='amount'&&value>1000000)){window.alert(['percentage','monthPercentage'].includes(type)?'Enter a percentage from 0 to 100.':'Enter an amount from ₹0 to ₹10,00,000.');return;}const button=document.getElementById('saveTolerance');dataRequestGeneration++;button.disabled=true;callApi('saveTolerance',{type,value:String(value),month,group}).then(result=>{if(!result.ok)throw new Error(result.error||'Could not save the tolerance.');const saved=result.data||{},settings=type==='percentage'||type==='monthPercentage'?{type,percent:Number(saved.percent??value),month:type==='monthPercentage'?(saved.month||month):'',cents:0}:{type,cents:Number(saved.idCardToleranceCents??Math.round(value*100)),percent:0,month:''};if(group==='All Groups'){data.idCardToleranceType=type;if(type==='percentage'||type==='monthPercentage')data.idCardTolerancePercent=settings.percent;if(type==='monthPercentage')data.idCardToleranceMonth=settings.month;if(type==='amount')data.idCardToleranceCents=settings.cents;}else{data.idCardToleranceByGroup=data.idCardToleranceByGroup||{};data.idCardToleranceByGroup[group]=settings;}allStudents().forEach(invalidateStudentMetrics);cacheCurrentData();closeTolerance();renderRows();renderPermissionActions();renderUpdateMotivationStats();updateToleranceButton();status('Tolerance saved',`${group==='All Groups'?'Default':group} tolerance saved.`);}).catch(handleApiError).finally(()=>{button.disabled=false;});}
function updateToleranceButton(){const button=document.getElementById('toleranceButton'),selected=document.getElementById('groupFilter')?.value||'All',group=selected==='All'?'All Groups':selected,type=studentToleranceType(group);if(button){button.textContent=type==='monthPercentage'?`Tolerance ${safe(toleranceSettingsFor(group).month||defaultWorkMonth()).slice(0,3)} ${studentTolerancePercent(group)}%`:type==='percentage'?`Tolerance ${studentTolerancePercent(group)}%`:`Tolerance ${money(studentTolerance(group))}`;button.disabled=!data;}const bulk=document.getElementById('bulkPermissionButton');if(bulk)bulk.disabled=!data||currentAccessGroup()!=='All Groups';}
function bulkPermissionCandidates(){if(!data)return [];const criteria=document.getElementById('bulkPermissionCriteria').value,month=document.getElementById('bulkPermissionMonth').value,group=document.getElementById('bulkPermissionGroup')?.value||'All Groups',max=Number(document.getElementById('bulkPermissionMaxDue').value||0);return allStudents().filter(student=>{if(group!=='All Groups'&&displayGroup(student.group)!==group)return false;const components=studentComponents(student).filter(item=>Number(item.amount||0)>0),total=components.reduce((sum,item)=>sum+Number(item.amount||0),0);if(!components.length)return false;if(criteria==='MAX_DUE')return max>0&&total<=max;
  // Use the exact same definition as the month bifurcation report: the
  // selected month has an outstanding balance and there are no earlier or
  // unclassified outstanding components. Later due months do not disqualify.
  return monthExclusive(student,month);
});}
function updateBulkPermissionDefaults(){const criteria=document.getElementById('bulkPermissionCriteria').value,month=document.getElementById('bulkPermissionMonth').value,date=document.getElementById('bulkPermissionDate'),monthSelect=document.getElementById('bulkPermissionMonth'),help=document.getElementById('bulkPermissionHelp');document.getElementById('bulkPermissionMonthField').hidden=criteria==='MAX_DUE';document.getElementById('bulkPermissionMaxDueField').hidden=criteria!=='MAX_DUE';monthSelect.disabled=criteria==='MAX_DUE';if(criteria==='MONTH_ONLY'){if(month==='DECEMBER')date.value='2026-12-31';else if(month==='NOVEMBER')date.value='2026-12-28';help.textContent='Matches students in the selected group who owe for this month and have no earlier or unclassified dues. November defaults to 28 Dec; December defaults to 31 Dec.';}else help.textContent='Matches students in the selected group whose total current outstanding balance is at or below the amount entered.';previewBulkPermission();}
function previewBulkPermission(){const criteria=document.getElementById('bulkPermissionCriteria')?.value;if(!criteria)return;const candidates=bulkPermissionCandidates(),count=candidates.length,group=document.getElementById('bulkPermissionGroup')?.value||'All Groups',requested=toIsoDate(document.getElementById('bulkPermissionDate')?.value||''),preserved=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return Boolean(existing&&requested&&existing>requested);}).length,sameDate=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return Boolean(existing&&requested&&existing===requested);}).length,el=document.getElementById('bulkPermissionPreview');el.textContent=`${count.toLocaleString('en-IN')} students in ${group} match this rule. ${preserved} later deadlines will stay; ${sameDate} already have this date. Preview only; nothing is saved.`;}
function openBulkPermission(){if(!data||currentAccessGroup()!=='All Groups'){status('Bulk permission unavailable','Sign in with the universal passcode to use this control.',true);return;}const groupSelect=document.getElementById('bulkPermissionGroup');if(groupSelect)groupSelect.value='All Groups';updateBulkPermissionDefaults();document.getElementById('bulkPermissionModal').hidden=false;}
function applyBulkPermission(){
  const button=document.getElementById('applyBulkPermissionButton'),criteria=document.getElementById('bulkPermissionCriteria').value,month=document.getElementById('bulkPermissionMonth').value,group=document.getElementById('bulkPermissionGroup')?.value||'All Groups',date=document.getElementById('bulkPermissionDate').value,maxDue=document.getElementById('bulkPermissionMaxDue').value,candidates=bulkPermissionCandidates(),requestedDate=toIsoDate(date);
  if(!candidates.length){status('No matching students','Change the group, rule or month and preview again.',true);return;}
  if(!requestedDate){status('Choose a valid date','Select the permission deadline before saving.',true);return;}
  const toUpdate=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return !existing||existing<requestedDate;}),preserved=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return Boolean(existing&&existing>requestedDate);}).length,sameDate=candidates.length-toUpdate.length-preserved;
  if(!window.confirm(`Update ${toUpdate.length} permissions in ${group} through ${formatPermissionDisplayDate(requestedDate)}? Keep ${preserved} later deadlines and ${sameDate} matching dates unchanged?`))return;
  const previous=toUpdate.map(student=>({student,date:student.permissionDate,source:student.permissionDateSource,updatedAt:student.permissionDateUpdatedAt,history:student.permissionHistory,noPaymentKey:student.permissionWorkNoPaymentKey}));
  previous.forEach(({student})=>{student.permissionDate=requestedDate;student.permissionDateSource='BULK';delete student.permissionWorkNoPaymentKey;invalidateStudentMetrics(student);});
  cacheCurrentData();renderRows();status('Saving bulk permissions',`Updating ${toUpdate.length.toLocaleString('en-IN')} students in ${group}; keeping ${preserved} later deadlines.`);button.disabled=true;button.textContent='Saving…';
  callApi('bulkPermission',{criteria,month,maxDue,date:requestedDate,group,includeToday:'true',previewCount:String(candidates.length)}).then(result=>{
    if(!result.ok)throw new Error(result.error||'Bulk permissions could not be saved.');
    const saved=result.data||{},changed=Array.isArray(saved.changes)?saved.changes:[];applyWorkflowChangesToDashboard(data,changed.map(item=>({...item,type:'permission'})));
    const byAdmission=new Map(allStudents().map(student=>[String(student.admission||'').trim(),student]));
    (saved.unchangedStates||[]).forEach(item=>{const student=byAdmission.get(String(item.admission||'').trim());if(student){student.permissionDate=toIsoDate(item.permissionDate)||student.permissionDate;student.permissionDateSource=item.permissionDateSource||student.permissionDateSource||'';student.permissionDateUpdatedAt=item.permissionDateUpdatedAt||student.permissionDateUpdatedAt||'';invalidateStudentMetrics(student);}});
    if(saved.workflowRevision!==undefined)data.workflowRevision=Number(saved.workflowRevision);cacheCurrentData();renderRows();document.getElementById('bulkPermissionModal').hidden=true;
    status('Bulk permissions saved',`${Number(saved.updated||0).toLocaleString('en-IN')} updated; ${Number(saved.retained||0).toLocaleString('en-IN')} later deadlines kept; ${Number(saved.sameDate||0).toLocaleString('en-IN')} already had this date.`);
  }).catch(error=>{
    previous.forEach(({student,date:oldDate,source,updatedAt,history,noPaymentKey})=>{student.permissionDate=oldDate;student.permissionDateSource=source;student.permissionDateUpdatedAt=updatedAt;student.permissionHistory=history;student.permissionWorkNoPaymentKey=noPaymentKey;invalidateStudentMetrics(student);});
    cacheCurrentData();renderRows();status('Bulk permission failed',safe(error.message||'No permissions were saved. Retry after refreshing verified data.'),true);
  }).finally(()=>{button.disabled=false;button.textContent='Save permissions';});
}
function updateScheduleButton(){const button=document.getElementById('scheduleButton');if(!button)return;button.textContent='FULL REVIEW · 12 AM + 12 PM';button.title='SchoolKnot is fully reviewed twice daily in India time.';button.classList.remove('schedule-error');}
function startBackgroundRefreshMonitor(){
  if(backgroundRefreshTimer||!sessionToken)return;
  backgroundRefreshTimer=setInterval(()=>{
    if(!sessionToken||pollTimer||backgroundRefreshInFlight)return;
    backgroundRefreshInFlight=true;
    // Stale data already has a bounded retry path. Do not launch another full
    // roster request every timer tick while Sheets or Apps Script is slow.
    callApi('dashboardVersion').then(result=>{
      if(result?.ok)backgroundRefreshFailures=0;
      if(!sessionToken||!result?.ok)return;
      const revision=String(result.data?.revision||'');
      if((revision&&revision!==String(data?.dashboardRevision||''))||dashboardSnapshotChanged(result.data)||Number(result.data?.workflowRevision||0)>Number(data?.workflowRevision||0))loadData();
    }).catch(()=>{backgroundRefreshFailures=Math.min(3,backgroundRefreshFailures+1);if(backgroundRefreshFailures===3&&data){if(isInChargeLogin())setInchargeFreshnessNotice('Could not check the latest payments.',{state:'failed',retry:true});else status('Saved balances available','Could not confirm whether newer figures are available. Tap refresh to check.',true);}}).finally(()=>{backgroundRefreshInFlight=false;});
  },15000);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(!sessionToken){warmApiConnection();return;}if(!backgroundRefreshInFlight){backgroundRefreshInFlight=true;callApi('dashboardVersion').then(result=>{if(result?.ok)backgroundRefreshFailures=0;const revision=String(result?.data?.revision||'');if(result?.ok&&((revision&&revision!==String(data?.dashboardRevision||''))||dashboardSnapshotChanged(result.data)||Number(result.data?.workflowRevision||0)>Number(data?.workflowRevision||0)))loadData();}).catch(()=>{backgroundRefreshFailures=Math.min(3,backgroundRefreshFailures+1);if(backgroundRefreshFailures===3&&data){if(isInChargeLogin())setInchargeFreshnessNotice('Could not check the latest payments.',{state:'failed',retry:true});else status('Saved balances available','Could not confirm whether newer figures are available. Tap refresh to check.',true);}}).finally(()=>{backgroundRefreshInFlight=false;});}});
function editUpdateSchedule(){status('Full SchoolKnot review','Automatic full reviews run at 12 AM and 12 PM India time. Login opens the latest verified saved figures.');}
function clearFilters(){document.getElementById('search').value='';document.getElementById('feeStatus').value='ALL';document.getElementById('groupFilter').value=currentAccessGroup()==='All Groups'?'All':currentAccessGroup();if(currentAccessGroup()==='All Groups')sessionStorage.setItem('edunidhi_selected_group_filter','All');document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';document.getElementById('permissionFilter').value='ALL';syncFilterOptions();monthGroupFilter='ALL';rowLimit=100;renderRows();}
function loadMoreStudents(){const pendingSearch=searchRenderTimer!==null;clearTimeout(searchRenderTimer);searchRenderTimer=null;rowLimit+=100;renderRows({refreshCounts:false,reuseFiltered:!pendingSearch});}
function lakhMoney(value){return `\u20b9${(Number(value||0)/100000).toFixed(2)}L`;}
function updateInchargeSelectedBalance(){const el=document.getElementById('inchargeSelectedBalance');if(!el)return;el.hidden=!sessionStorage.getItem('edunidhi_session');if(el.hidden)return;const group=document.getElementById('groupFilter')?.value||'All',selected=document.getElementById('permissionFilter')?.value||'ALL',groupRoster=allStudents().filter(student=>studentMatchesAccessGroup(student,group)),roster=selected==='ALL'?groupRoster:inchargeWorkStudents(selected,groupRoster),monthKey=MONTH_ORDER.includes(selectedWorkMonth)?selectedWorkMonth:'';if(!monthKey){const total=roster.reduce((sum,student)=>sum+pastDueTotal(student),0);el.textContent=`Total due: ${lakhMoney(total)}`;return;}const monthIndex=MONTH_ORDER.indexOf(monthKey),amountFor=(student,month)=>{const value=Number(pastDueMonthAmounts(student)?.[month]);return Number.isFinite(value)?value:0;},monthTotal=roster.reduce((sum,student)=>sum+amountFor(student,monthKey),0),throughTotal=roster.reduce((sum,student)=>sum+MONTH_ORDER.slice(0,monthIndex+1).reduce((part,month)=>part+amountFor(student,month),0)+amountFor(student,UNSCHEDULED_MONTH),0),earlierTotal=Math.max(0,throughTotal-monthTotal),monthName=monthKey[0]+monthKey.slice(1).toLowerCase(),shortMonthName=monthKey.slice(0,3);el.textContent=`Due Till ${shortMonthName} ${lakhMoney(earlierTotal)} + ${monthName}: ${lakhMoney(monthTotal)} = ${lakhMoney(throughTotal)}`;}
function renderRows({refreshCounts=true,reuseFiltered=false,sortFiltered=false}={}){
  if(!data)return;if(pendingLoginGroup){const allowed=['All',...ALL_SCHOOL_GROUPS];document.getElementById('groupFilter').value=allowed.includes(pendingLoginGroup)?pendingLoginGroup:'All';pendingLoginGroup='';refreshCounts=true;}if(refreshCounts){renderStats();renderMonths();renderFeeTiers();renderDueFilter();renderPaidFilter();renderPermissionActions();syncFilterOptions();}const body=document.getElementById('studentRows');body.replaceChildren();renderHeaders();
  updateInchargeSelectedBalance();if(data?.dashboardStale&&!isInChargeLogin()){document.getElementById('activeFilterSummary').textContent='Showing the last verified student list. Updates are temporarily read-only.';document.getElementById('summaryText').textContent='Saved student figures are visible while the latest data is checked.';}if(!filtersApplied){document.getElementById('activeFilterSummary').textContent='Choose your filters, then tap Apply filters to view students.';document.getElementById('summaryText').textContent='Choose filters to view student dues.';document.getElementById('onlyMonthPill').hidden=true;document.getElementById('otherMonthPill').hidden=true;return;}
  const query=document.getElementById('search').value.trim().toLocaleLowerCase(),group=document.getElementById('groupFilter').value,feeStatus=document.getElementById('feeStatus').value,month=document.getElementById('monthFilter').value;
  const selectedWork=document.getElementById('permissionFilter').value;
  if(!reuseFiltered)filteredStudents=allStudents().filter(student=>{
    if(!studentMatchesAccessGroup(student,group))return false;
    if(!query&&sessionStorage.getItem('edunidhi_session')&&selectedWork==='ALL'&&!inchargeMonthMatches(student))return false;
    if(selectedWork!=='ALL'&&!matchesTodayWork(student,selectedWork))return false;
    if(!studentMatchesFeeStatus(student,feeStatus))return false;
    const dueStatus=document.getElementById('dueFilter').value;if(dueStatus!=='ALL'&&studentDueStatus(student)!==dueStatus)return false;
    const paidStatus=document.getElementById('paidFilter').value;if(paidStatus!=='ALL'&&!studentPaidInPeriod(student,paidStatus))return false;
    if(!query&&month!=='All'&&!Number(monthAmounts(student)[month]||0))return false;
    if(!query&&monthGroupFilter==='ONLY'&&!monthExclusive(student,month))return false;
    if(!query&&monthGroupFilter==='OTHER'&&(!Number(monthAmounts(student)[month]||0)||monthExclusive(student,month)))return false;
    return !query||studentSearchText(student).includes(query);
  });
  if(!reuseFiltered||sortFiltered)filteredStudents=sortStudentList(filteredStudents);
  renderSummary();
  updateInchargeSelectedBalance();
  const moreButton=document.getElementById('loadMoreStudents');moreButton.hidden=filteredStudents.length<=rowLimit;moreButton.textContent=`Load next ${Math.min(100,filteredStudents.length-rowLimit)} students (${Math.min(rowLimit,filteredStudents.length)} of ${filteredStudents.length} shown)`;
  if(!filteredStudents.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=COLUMN_KEYS.length;td.className='empty';td.textContent=query?'No students match your search.':'No students match these filters.';tr.append(td);body.append(tr);return;}
  filteredStudents.slice(0,rowLimit).forEach(student=>{const tr=document.createElement('tr'),workClass=sessionStorage.getItem('edunidhi_session')?inchargeWorkRowClass(student):'';tr.dataset.admission=safe(student.admission);if(workClass)tr.classList.add(workClass);COLUMN_KEYS.forEach(key=>tr.append(createCell(key,student)));body.append(tr);});
}
function createCell(key,student){
  const td=document.createElement('td'),last=latestPayment(student);td.dataset.key=key;
  if(key==='student'){const name=document.createElement('div'),meta=document.createElement('div'),dues=document.createElement('div');name.className='student-name';name.textContent=`${safe(student.name)} — ${safe(student.className)||'Class not listed'}`;meta.className='student-meta';const shownAdmission=String(student.displayAdmission||student.admission||'');meta.textContent='Admission No. '+safe(/^KTS::/i.test(shownAdmission)?(student.rollNo||'Not listed'):shownAdmission);dues.className='dues-line';const amounts=pastDueMonthAmounts(student),parts=MONTH_ORDER.filter(month=>amounts[month]>0).map(month=>month+': '+money(amounts[month]));if(Number(amounts[UNSCHEDULED_MONTH]||0)>0)parts.push('UNDATED: '+money(amounts[UNSCHEDULED_MONTH]));dues.textContent='Dues: '+(parts.length?parts.join(' · '):'None');td.append(name,meta);if(document.getElementById('permissionFilter').value!=='BIOMETRIC_TO_ISSUE')td.append(dues);}
  else if(key==='lastPaid'){td.className='last-paid';if(last){const amount=document.createElement('strong'),date=document.createElement('small');amount.textContent=money(last.amount);date.textContent=lastPaidLabel(last);td.append(amount,date);td.title=last.feeMonth?'Latest eligible receipt; the month shown is the latest fee month covered by its verified fee allocations.':'Latest eligible receipt; no reliable fee month could be matched to this receipt.';}else{td.textContent='No receipt';td.title='No eligible SchoolKnot receipt was found in the available payment history.';}}
  else if(key==='dueTillDate'){td.className='due-amount';td.textContent=money(pastDueTotal(student));td.title='Taken directly from SchoolKnot’s Past Due report, excluding late-fee heads.';}
   else if(key==='permissionDate'){const iso=effectivePermissionDate(student),explicitDate=toIsoDate(student.permissionDate),isAuto=!explicitDate&&Boolean(iso),eligibleForCard=pastDueTotal(student)<=studentToleranceFor(student),cardIssued=student.cardStatus==='ISSUED'||student.manualActionState==='CARD_ISSUED',tier=studentTier(student),actionLabel=tier==='SEND'?'SEND':tier==='STOP'?'STOP':'',today=toIsoDate(indiaToday()),tomorrow=new Date(indiaToday().getTime());tomorrow.setDate(tomorrow.getDate()+1);const nearEnd=toIsoDate(tomorrow);td.className='permission-cell permission-cell-button';if(eligibleForCard){td.classList.add(cardIssued?'card-issued-cell':'card-issue-cell');}else if(actionLabel){td.classList.add(actionLabel==='SEND'?'permission-send-cell':'permission-stop-cell');}else if(iso){if(iso<today)td.classList.add('permission-expired');else if(iso<=nearEnd)td.classList.add('permission-near-expiry');else{const afterTomorrow=new Date(indiaToday().getTime());afterTomorrow.setDate(afterTomorrow.getDate()+2);if(iso>=toIsoDate(afterTomorrow))td.classList.add('permission-valid');}}const value=document.createElement('span');value.className='permission-date-text';value.textContent=eligibleForCard?(cardIssued?'CARD ISSUED':'ISSUE CARD'):explicitDate?formatPermissionDisplayDate(explicitDate):actionLabel||(iso?formatPermissionDisplayDate(iso):'ACTION');td.setAttribute('role','button');td.tabIndex=0;td.setAttribute('aria-label',eligibleForCard?`${cardIssued?'Card issued':'Issue card'} for ${safe(student.name)}`:actionLabel?`${actionLabel} for ${safe(student.name)}. Click to change.`:`Change permission date or action for ${safe(student.name)}`);td.title=eligibleForCard?(cardIssued?'Biometric card marked as issued. Click to review or undo.':'No due or due is within tolerance. Click to mark the biometric card as issued.'):(actionLabel?`Current action: ${actionLabel}. Click to change the permission date or STOP/SEND status.`:isAuto?'Automatic default: 10 days after the latest effective SchoolKnot due date. Click to set an override or move STOP/SEND.':'Click to set the permission date or move this student between STOP and SEND');td.onclick=()=>openPermissionActions(student);td.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openPermissionActions(student);}};td.append(value);const workFilter=document.getElementById('permissionFilter').value;if(workFilter==='EXPIRED_YESTERDAY'){const records=permissionRecords(student),uniqueDates=[...new Map(records.map(item=>[formatPermissionShortDate(item.date),item])).values()],summary=document.createElement('small');summary.className='permission-history-summary';summary.textContent=`${uniqueDates.length} permission${uniqueDates.length===1?'':'s'} \u00b7 ${uniqueDates.map(item=>formatPermissionShortDate(item.date)).join(', ')}`;summary.title=uniqueDates.map(item=>formatPermissionDisplayDate(item.date)).join(', ');td.append(summary);}}
  else if(key==='actions'){td.className='actions-cell';td.append(buildActions(student));}
  return td;
}
function reminderText(student){
  const pendingRange=pendingMonthRange(student);
  const selectedWork=document.getElementById('permissionFilter').value;
  const classMatch=safe(student.className).match(/(?:class\s*)?(\d{1,2})/i);
  const classLabel=classMatch?`Class ${classMatch[1]}`:(safe(student.className).trim()||'class not listed');
  const who=`*${safe(student.name)} (${classLabel})*`;
  const amount=money(pastDueTotal(student));
  const expiry=parseDate(effectivePermissionDate(student));
  const dateText=expiry?`${String(expiry.getDate()).padStart(2,'0')}/${String(expiry.getMonth()+1).padStart(2,'0')}/${expiry.getFullYear()}`:'';
  const messageTask=parentMessageTask(student);
  if((selectedWork==='PARENT_MESSAGES_TODAY'||selectedWork==='TODAY_ACTION_LIST')&&messageTask){
    if(messageTask.category==='GIVEN_TODAY'){const paidAmount=recentWorkPaidAmount(student);if(paidAmount>0)return `Dear Parent, our records show a recent fee payment of ${money(paidAmount)} for ${who}. ${amount} remains pending from ${pendingRange}. Fee payment permission has been given until ${dateText}. Kindly clear the balance by then. Thank you.`;return `Dear Parent, fee payment permission has been given for ${who} until ${dateText}. ${amount} remains pending from ${pendingRange}. Kindly clear the balance by the permitted date. Thank you.`;}
    if(messageTask.category==='EXPIRED')return `Dear Parent, the fee payment date recorded for ${who} was ${dateText} and has passed. ${amount} remains pending from ${pendingRange}. Kindly clear the balance as soon as possible. Thank you.`;
    if(messageTask.category==='EXPIRING_TOMORROW')return `Dear Parent, fee payment permission for ${who} expires tomorrow, ${dateText}. ${amount} remains pending from ${pendingRange}. Kindly clear the balance by the permitted date. Thank you.`;
  }
  if(studentTier(student)==='ID_CARD')return '';
  if(selectedWork==='COLLECT_BACK_SLIP'&&expiry&&expiry<toIsoDate(indiaToday()))return `Dear Parent, the fee payment date recorded for ${who}, ${dateText}, has passed. Kindly clear the outstanding fees as soon as possible. Thank you.`;
  if(permissionNoPaymentToIssue(student)&&(selectedWork==='PERMISSION_TO_ISSUE_UNPAID'||selectedWork==='ALL'))return `Dear Parent, fee payment permission has been recorded for ${who} until ${dateText}. ${amount} remains pending from ${pendingRange}. No payment is recorded after that permission date. Kindly clear the fees by the permitted date. Thank you.`;
  if(permissionToIssueToday(student)&&(selectedWork==='PERMISSION_TO_ISSUE_PAID'||selectedWork==='ALL')){
    const paidAmount=recentWorkPaidAmount(student),permissionThrough=dateText||'the new permission date';
    if(paidAmount>0)return `Dear Parent, we have received a partial payment of ${money(paidAmount)} for ${who}. The remaining balance is ${amount}, pending from ${pendingRange}. Your permission is extended up to ${permissionThrough}. Kindly clear the balance by this date to avoid any inconvenience. Thank you.`;
     return `Dear Parent, fee payment permission has been given for ${who} until ${permissionThrough}. ${amount} remains pending from ${pendingRange}. Kindly clear the balance by the permitted date. Thank you.`;
  }
  if(permissionExpiredYesterday(student)&&(selectedWork==='EXPIRED_YESTERDAY'||selectedWork==='ALL')){
    const records=permissionRecords(student).slice().sort((a,b)=>a.date.localeCompare(b.date));
    const dates=records.map(item=>formatPermissionDisplayDate(item.date));
    const count=records.length,permissionText=count===1?'permission':'permissions';
    return `Dear Parent, the recorded fee payment permission dates ${dates.join(', ')} have passed. ${amount} remains pending from ${pendingRange}. Kindly clear the outstanding fees as soon as possible. Thank you.`;
  }
   if(selectedWork==='EXPIRED_PERMISSIONS'&&expiredPermissions(student)){const dates=permissionRecords(student).filter(item=>item.date<toIsoDate(indiaToday())).map(item=>item.date).sort().map(formatPermissionDisplayDate),count=dates.length;if(count)return `Dear Parent, the recorded fee payment permission dates ${dates.join(', ')} have passed. ${amount} remains pending from ${pendingRange}. Kindly clear the outstanding fees as soon as possible. Thank you.`;return `Dear Parent, the recorded payment deadline ${formatPermissionDisplayDate(effectivePermissionDate(student))} has passed. ${amount} remains pending from ${pendingRange}. Kindly clear the outstanding fees as soon as possible. Thank you.`;}
   if(selectedWork==='PERMISSION_GIVEN_TODAY'||selectedWork==='GIVEN_TODAY'||(selectedWork==='ALL'&&permissionGivenToday(student)))return `Dear Parent, fee payment permission has been given for ${who} until ${dateText}. ${amount} remains pending from ${pendingRange}. Kindly clear the balance by the permitted date. Thank you.`;
  if(selectedWork==='EXPIRING_TOMORROW'||(selectedWork==='ALL'&&!permissionGivenToday(student)&&permissionExpiresTomorrow(student))){
    const tomorrow=indiaToday();tomorrow.setDate(tomorrow.getDate()+1);
    const label=tomorrow.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric',timeZone:'Asia/Kolkata'});
     return `Dear Parent, fee payment permission for ${who} expires tomorrow, ${label}. ${amount} remains pending from ${pendingRange}. Kindly clear the balance by the permitted date. Thank you.`;
  }
  if(expiry){if(permissionIsActive(student))return `Dear Parent, ${amount} is pending from ${pendingRange} for ${who}. On your request, you may clear it by ${dateText}. Kindly pay by this date to avoid any inconvenience. Thank you.`;return `Dear Parent, ${amount} has been pending from ${pendingRange} for ${who}. The requested payment date, ${dateText}, has passed. Kindly clear it immediately to avoid any inconvenience. Thank you.`;}
  return `Dear Parent, ${amount} is pending from ${pendingRange} for ${who}. Kindly clear it immediately to avoid any inconvenience. Thank you.`;
}
function normalizedIndianMobile(value){
  let digits=safe(value).replace(/\D/g,'');
  if(digits.length===11&&digits.startsWith('0'))digits=digits.slice(1);
  if(digits.length===10&&/^[6-9]/.test(digits))return '91'+digits;
  if(digits.length===12&&digits.startsWith('91')&&/^[6-9]/.test(digits.slice(2)))return digits;
  return '';
}
function actionButton(className,label,title,icon){const button=document.createElement('button');button.type='button';button.className=className;button.setAttribute('aria-label',title);button.title=title;button.innerHTML=`${icon}<span>${label}</span>`;return button;}
function selectedStudentWorkType(student){const selected=document.getElementById('permissionFilter').value;if(selected==='BIOMETRIC_TO_ISSUE')return 'CARD';if(selected==='PERMISSION_TO_ISSUE_PAID')return 'PERMISSION';if(selected==='PARENT_MESSAGES_TODAY')return parentMessageTask(student)?.workType||'';if(selected==='PERMISSION_GIVEN_TODAY')return 'GIVEN_MESSAGE';if(selected==='EXPIRING_TOMORROW')return 'MESSAGE';if(selected==='COLLECT_BACK_SLIP')return 'SLIP_COLLECTED';return '';}
function workTaskKey(student,type){if(type==='CARD')return 'CARD_ELIGIBLE';if(type==='PERMISSION')return bulkPermissionSlipKey(student)||permissionNoPaymentWorkKey(student)||currentYearPaymentWorkKey(student);if(type==='MESSAGE')return permissionExpiringTomorrowWorkKey(student);if(type==='GIVEN_MESSAGE')return permissionGivenTodayMessageKey(student);if(type==='SLIP_COLLECTED'||type==='SLIP_MESSAGE')return effectivePermissionDate(student);if(type==='PERMISSION_MESSAGE')return bulkPermissionSlipKey(student)||currentYearPaymentWorkKey(student);return '';}
function workTaskSavedKey(student,type){return String((type==='CARD'?student.cardWorkIssuedPaymentKey:type==='MESSAGE'?student.expiringTomorrowMessageKey:type==='GIVEN_MESSAGE'?student.permissionGivenTodayMessageKey:type==='SLIP_COLLECTED'?student.slipCollectedKey:type==='SLIP_MESSAGE'?student.slipCollectedMessageKey:type==='PERMISSION_MESSAGE'?student.permissionSlipMessageKey:student.permissionWorkIssuedPaymentKey)||'');}
function inchargeWorkRowClass(student){const selected=document.getElementById('permissionFilter').value,type=selectedStudentWorkType(student);if(selected==='COLLECT_BACK_CARD')return String(student.cardStatus||'').toUpperCase()==='COLLECTED'?'work-issued':'work-pending';if(type){const key=workTaskKey(student,type),issued=type==='CARD'?cardAlreadyIssued(student):(Boolean(key)&&workTaskSavedKey(student,type)===key);return issued?'work-issued':'work-pending';}if(selected==='TODAY_ACTION_LIST')return studentTier(student)==='SEND'?'work-send':'work-stop';return '';}
function buildActions(student){
  const wrap=document.createElement('div');wrap.className='actions';
  const selectedWork=document.getElementById('permissionFilter').value;
  if(selectedWork==='PARENT_MESSAGES_TODAY'||selectedWork==='PARENT_MESSAGES_SENT_TODAY'||selectedWork==='TODAY_ACTION_LIST'){const task=parentMessageTask(student);if(task){const message=reminderText(student),phone=[student.phone,student.fatherMobile,student.motherMobile].map(normalizedIndianMobile).find(Boolean)||'',preview=document.createElement('details'),previewTitle=document.createElement('summary'),previewText=document.createElement('p');preview.className='parent-message-preview';previewTitle.textContent='Preview message';previewText.textContent=message;preview.append(previewTitle,previewText);const wa=actionButton('wa-btn','WhatsApp','Open this message in WhatsApp','<svg viewBox="0 0 24 24"><path d="M20.1 11.6a8.1 8.1 0 0 1-11.9 7.1L4 20l1.3-4A8.1 8.1 0 1 1 20.1 11.6Z"/><path d="M9.1 8.1c-.3 0-.6.2-.5 1.8.1 1 .8 2.2 1.9 3.3 1.2 1.2 2.6 2 3.9 2.2.8.1 1.5-.2 1.9-.6.3-.3.5-.7.5-1l-2.2-1.1-.9 1c-.2.2-.4.2-.7.1-.8-.3-1.6-.8-2.2-1.5-.5-.5-.9-1.1-1.1-1.7-.1-.2 0-.4.1-.6l.8-.8-.7-1.6Z"/></svg>'),sms=actionButton('sms-btn','SMS','Prepare this message as an SMS','<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>'),sent=actionButton(`issued-btn${task.sent?' is-issued':''}`,task.sent?'Sent today':'Mark message sent','Record that the parent message was sent','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>');wa.disabled=!phone||task.sent;sms.disabled=!phone||task.sent;sent.disabled=task.sent;if(phone&&!task.sent){wa.onclick=()=>window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener');sms.onclick=()=>window.location.href=`sms:+${phone}?body=${encodeURIComponent(message)}`;}sent.onclick=()=>savePermissionWorkIssued(student,sent,task.workType);wrap.append(preview,wa,sms,sent);return wrap;}}
  if(selectedWork==='COLLECT_BACK_SLIP')wrap.classList.add('slip-collection-actions');if(selectedWork==='PERMISSION_TO_ISSUE_PAID')wrap.classList.add('slip-issue-actions');
   if(selectedWork==='BIOMETRIC_TO_ISSUE'){const issued=actionButton('issued-btn card-issued-status','Mark card issued','Mark biometric card issued','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>');issued.disabled=false;issued.onclick=()=>savePermissionWorkIssued(student,issued,'CARD');wrap.append(issued);return wrap;}
   if(sessionStorage.getItem('edunidhi_session')&&selectedWork==='PERMISSION_TO_ISSUE_PAID'){const button=actionButton('issued-btn','Mark slip issued','Mark this permission slip as issued','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>');button.onclick=()=>savePermissionWorkIssued(student,button,'PERMISSION');wrap.append(button);return wrap;}
   if(sessionStorage.getItem('edunidhi_session')&&selectedWork==='COLLECT_BACK_CARD'){const button=actionButton('issued-btn','Mark card collected','Mark biometric card collected back','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>');button.onclick=()=>saveCardCollected(student,button);wrap.append(button);return wrap;}
  if(sessionStorage.getItem('edunidhi_session')&&selectedWork==='COLLECT_BACK_SLIP'){const expiry=effectivePermissionDate(student),collected=String(student.slipCollectedKey||'')===expiry,messageSent=String(student.slipCollectedMessageKey||'')===expiry,button=actionButton(`issued-btn${collected?' is-issued':''}`,collected?'Collected ✓':'Collected','Mark expired permission slip collected back','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>'),phone=[student.phone,student.fatherMobile,student.motherMobile].map(normalizedIndianMobile).find(Boolean)||'',fatherPhone=normalizedIndianMobile(student.fatherMobile),motherPhone=normalizedIndianMobile(student.motherMobile),messageButton=actionButton('wa-btn','WhatsApp','Open expiry reminder in WhatsApp','<svg viewBox="0 0 24 24"><path d="M20.1 11.6a8.1 8.1 0 0 1-11.9 7.1L4 20l1.3-4A8.1 8.1 0 1 1 20.1 11.6Z"/><path d="M9.1 8.1c-.3 0-.6.2-.8.5-.3.4-.6 1-.5 1.8.1 1 .8 2.2 1.9 3.3 1.2 1.2 2.6 2 3.9 2.2.8.1 1.5-.2 1.9-.6.3-.3.5-.7.5-1l-2.2-1.1-.9 1c-.2.2-.4.2-.7.1-.8-.3-1.6-.8-2.2-1.5-.5-.5-.9-1.1-1.1-1.7-.1-.2 0-.4.1-.6l.8-.8-.7-1.6Z"/></svg>'),sentButton=actionButton(`issued-btn message-sent-status${messageSent?' is-issued':''}`,messageSent?'Message sent ✓':'Message sent',messageSent?'Message sent status saved':'Mark only after you send the message','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>'),sms=actionButton('sms-btn','SMS','Prepare SMS expiry reminder','<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>'),callIcon='<svg viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.92Z"/></svg>',father=actionButton('call-btn','Father','Call father',callIcon),mother=actionButton('call-btn','Mother','Call mother',callIcon),message=reminderText(student);button.disabled=false;if(collected)button.dataset.saved='yes';sentButton.disabled=false;if(messageSent)sentButton.dataset.saved='yes';messageButton.disabled=!phone;sms.disabled=!phone;father.disabled=!fatherPhone;mother.disabled=!motherPhone;button.onclick=()=>savePermissionWorkIssued(student,button,'SLIP_COLLECTED');sentButton.onclick=()=>savePermissionWorkIssued(student,sentButton,'SLIP_MESSAGE');if(phone)messageButton.onclick=()=>window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener');if(phone)sms.onclick=()=>window.location.href=`sms:+${phone}?body=${encodeURIComponent(message)}`;if(fatherPhone)father.onclick=()=>window.location.href=`tel:+${fatherPhone}`;if(motherPhone)mother.onclick=()=>window.location.href=`tel:+${motherPhone}`;wrap.append(button,messageButton,sentButton,sms,father,mother);return wrap;}
  const workType=selectedStudentWorkType(student),workKey=workTaskKey(student,workType),isIssued=Boolean(workType&&((workKey&&workTaskSavedKey(student,workType)===workKey)||(workType==='CARD'&&cardAlreadyIssued(student)))),taskLabel=workType==='MESSAGE'||workType==='GIVEN_MESSAGE'?'Message sent':workType==='CARD'||workType==='PERMISSION'?'Issued':'Slip issued';
  const ledger=workType?actionButton(`issued-btn${isIssued?' is-issued':''}`,isIssued?`${taskLabel} ✓`:taskLabel,isIssued?`${taskLabel} already recorded`:(workType==='MESSAGE'||workType==='GIVEN_MESSAGE'?'Mark reminder message sent':workType==='CARD'?'Mark biometric card issued':'Mark permission slip issued'),'<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>'):actionButton('ledger-btn','Ledger','Open payment ledger','<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>');
  if(workType){ledger.disabled=false;if(isIssued)ledger.dataset.saved='yes';ledger.onclick=()=>savePermissionWorkIssued(student,ledger,workType);}else ledger.onclick=()=>openLedger(student);
  const wa=actionButton('wa-btn','WhatsApp','Prepare WhatsApp fee reminder','<svg viewBox="0 0 24 24"><path d="M20.1 11.6a8.1 8.1 0 0 1-11.9 7.1L4 20l1.3-4A8.1 8.1 0 1 1 20.1 11.6Z"/><path d="M9.1 8.1c-.3 0-.6.2-.8.5-.3.4-.6 1-.5 1.8.1 1 .8 2.2 1.9 3.3 1.2 1.2 2.6 2 3.9 2.2.8.1 1.5-.2 1.9-.6.3-.3.5-.7.5-1l-2.2-1.1-.9 1c-.2.2-.4.2-.7.1-.8-.3-1.6-.8-2.2-1.5-.5-.5-.9-1.1-1.1-1.7-.1-.2 0-.4.1-.6l.8-.8-.7-1.6Z"/></svg>');
  const sms=actionButton('sms-btn','SMS','Prepare SMS fee reminder','<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>');
  const permissionMessageSent=workType==='PERMISSION'&&Boolean(workKey)&&workTaskSavedKey(student,'PERMISSION_MESSAGE')===workKey,sentButton=workType==='PERMISSION'?actionButton(`issued-btn message-sent-status${permissionMessageSent?' is-issued':''}`,permissionMessageSent?'Message sent ✓':'Message sent',permissionMessageSent?'Message sent status saved':'Mark only after you send the message','<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>'):null;if(sentButton){sentButton.disabled=permissionMessageSent;if(!permissionMessageSent)sentButton.onclick=()=>savePermissionWorkIssued(student,sentButton,'PERMISSION_MESSAGE');}
  const father=normalizedIndianMobile(student.fatherMobile),mother=normalizedIndianMobile(student.motherMobile),messagePhone=[student.phone,student.fatherMobile,student.motherMobile].map(normalizedIndianMobile).find(Boolean)||'',hasBalance=pastDueTotal(student)>0;
  if(studentTier(student)==='ID_CARD'){wa.disabled=true;sms.disabled=true;wa.title='No fee reminder is needed; this student is ready for a biometric card.';sms.title=wa.title;}
  else if(!messagePhone||!hasBalance){wa.disabled=true;sms.disabled=true;const reason=!messagePhone?'No valid parent mobile number is available in SchoolKnot data':'No outstanding amount is available for a reminder';wa.title=reason;sms.title=reason;}
  else{const message=reminderText(student);wa.onclick=()=>window.open(`https://wa.me/${messagePhone}?text=${encodeURIComponent(message)}`,'_blank','noopener');sms.onclick=()=>window.location.href=`sms:+${messagePhone}?body=${encodeURIComponent(message)}`;}
  const callIcon='<svg viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.92Z"/></svg>';
  const callFather=actionButton('call-btn','Father','Call father',callIcon),callMother=actionButton('call-btn','Mother','Call mother',callIcon);
  callFather.disabled=!father;callMother.disabled=!mother;
  if(father)callFather.onclick=()=>window.location.href=`tel:+${father}`;else callFather.title='No father mobile number in SchoolKnot profile';
  if(mother)callMother.onclick=()=>window.location.href=`tel:+${mother}`;else callMother.title='No mother mobile number in SchoolKnot profile';
  wrap.append(ledger,wa);if(sentButton)wrap.append(sentButton);wrap.append(sms,callFather,callMother);
  return wrap;
}
function openLedger(student){
  const admission=safe(student?.admission||'');if(!admission)return;activeLedgerAdmission=admission;
  if(!student.ledgerLoaded){
    document.getElementById('ledgerTitle').textContent='Ledger - '+safe(student.name);
    document.getElementById('ledgerSub').textContent='Admission No. '+safe(/^KTS::/i.test(String(student.displayAdmission||student.admission||''))?(student.rollNo||'Not listed'):(student.displayAdmission||student.admission))+' | '+safe(student.className);
    const list=document.getElementById('ledgerList');list.replaceChildren();renderLedgerLoadingSummary(student,list);document.getElementById('ledgerModal').hidden=false;
    const cacheKey='student-ledger:'+admission;
    readDeviceCache(cacheKey).then(saved=>{if(activeLedgerAdmission!==admission||student.ledgerLoaded||!saved?.receipts)return;student.ledger=saved.receipts;student.feeTerms=saved.feeTerms||[];student.ledgerLoaded=true;openLedger(student);const note=document.createElement('div');note.className='analytics-refresh-status';note.textContent='Showing this device’s saved receipt ledger while checking for newer records.';document.getElementById('ledgerList').prepend(note);}).catch(()=>{});
    callApi('ledger',{admission}).then(result=>{if(activeLedgerAdmission!==admission)return;if(!result.ok)throw new Error(result.error||'Could not load this student’s payment ledger.');student.ledger=Array.isArray(result.data?.receipts)?result.data.receipts:[];student.feeTerms=Array.isArray(result.data?.feeTerms)?result.data.feeTerms:[];student.ledgerLoaded=true;writeDeviceCache({savedAt:new Date().toISOString(),receipts:student.ledger,feeTerms:student.feeTerms},cacheKey);openLedger(student);}).catch(error=>{if(activeLedgerAdmission!==admission)return;const currentList=document.getElementById('ledgerList');if(student.ledgerLoaded){const note=document.createElement('div');note.className='analytics-refresh-status is-warning';note.textContent=`Showing saved receipts. Could not refresh: ${safe(error.message||'Payment ledger unavailable.')}`;currentList.prepend(note);return;}const failed=document.createElement('div');failed.className='analytics-refresh-status is-warning';failed.textContent=`${safe(error.message||'Could not load the payment ledger.')} The saved dashboard figures above are still available.`;currentList.append(failed);});return;
  }
  document.getElementById('ledgerTitle').textContent='Ledger - '+safe(student.name);
  document.getElementById('ledgerSub').textContent='Admission No. '+safe(/^KTS::/i.test(String(student.displayAdmission||student.admission||''))?(student.rollNo||'Not listed'):(student.displayAdmission||student.admission))+' | '+safe(student.className);
  const list=document.getElementById('ledgerList');list.replaceChildren();
  const receipts=(student.ledger||[]).slice().sort((a,b)=>(parseDate(a.date)?.getTime()||0)-(parseDate(b.date)?.getTime()||0));
  const annualReceipts=receipts.filter(entry=>entry.currentAcademicYear!==false&&paymentCountsAsPaid(entry)),annualPaymentAmounts=new Map(annualReceipts.map(entry=>[entry,yearlyReceiptAmount(entry)])),annualPaidForDue=[...annualPaymentAmounts.values()].reduce((sum,item)=>sum+item.amount,0),annualDue=outstandingTotal(student)+annualPaidForDue,annualAllocationsExact=[...annualPaymentAmounts.values()].every(item=>item.exact);let runningYearBalance=annualDue;
  const tableWrap=document.createElement('div');tableWrap.className='ledger-table-wrap';
  const table=document.createElement('table');table.className='ledger-table';
  const thead=document.createElement('thead'),headRow=document.createElement('tr');
  ['Date of Payment','Fee Head','Amount','Balance After Paying'].forEach(label=>{const th=document.createElement('th');th.textContent=label;headRow.append(th);});thead.append(headRow);table.append(thead);
  const tbody=document.createElement('tbody');
  receipts.forEach(entry=>{
    const lines=(entry.allocations||[]).filter(line=>Number(line.amount)>0),feeSummary=lines.length?lines.map(line=>safe(line.fee_head)).filter(Boolean).join(', '):(entry.feeHead||'Fee allocation not supplied');
    const tr=document.createElement('tr'),dateTd=document.createElement('td'),feeTd=document.createElement('td'),amountTd=document.createElement('td'),balanceTd=document.createElement('td');
    dateTd.textContent=safe(entry.date)||'Date not supplied';feeTd.textContent=feeSummary;feeTd.title=feeSummary;amountTd.className='ledger-money';amountTd.textContent=(paymentCountsAsPaid(entry)?'':'Not counted · ')+money(entry.amount);
    const paymentAmount=annualPaymentAmounts.get(entry);
    if(entry.currentAcademicYear===false){balanceTd.textContent='Prior year';balanceTd.title='This payment is outside the current academic year.';}
    else if(paymentAmount){runningYearBalance-=paymentAmount.amount;balanceTd.textContent=(paymentAmount.exact?'':'≈ ')+money(runningYearBalance);balanceTd.title=paymentAmount.exact?'Running current-year balance after this reconciled payment, excluding late-fee allocations.':'Running balance uses the receipt total because its fee allocations are unavailable or unreconciled; the late-fee portion, if any, cannot be separated.';}
    else{balanceTd.textContent=(entry.currentAcademicYear===false?'Prior year':'Not counted');balanceTd.title='This receipt does not reduce the current-year balance.';}
    tr.append(dateTd,feeTd,amountTd,balanceTd);tbody.append(tr);
    if(entry.allocationStatus==='allocation_mismatch'){const tr=document.createElement('tr');tr.className='ledger-warning-row';const td=document.createElement('td');td.colSpan=4;const sum=lines.reduce((total,line)=>total+Number(line.amount||0),0);td.textContent=`Review allocation: SchoolKnot lines total ${money(sum)} but the official receipt is ${money(entry.amount)}. Receipt total is preserved.`;tr.append(td);tbody.append(tr);}
  });
  if(!receipts.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.className='empty';td.textContent='No SchoolKnot receipts were returned for this student.';tr.append(td);tbody.append(tr);}
  table.append(tbody);tableWrap.append(table);list.append(tableWrap);
  const stats=document.createElement('section');stats.className='ledger-stats';
  const latest=latestPayment(student),currentYearPaid=totalPaid(student);
  const validYearReceipts=receipts.filter(entry=>entry.currentAcademicYear!==false&&paymentCountsAsPaid(entry));
  let lateDaysTimesAmount=0,lateDaysAmount=0,lateDaysLinesMatched=0;
  const compact=value=>safe(value).toLowerCase().replace(/[^a-z0-9]/g,'');
  validYearReceipts.forEach(entry=>{
    const lines=(entry.allocations||[]).filter(line=>Number(line.amount)>0),lineCents=lines.reduce((sum,line)=>sum+Math.round(Number(line.amount)*100),0);
    if(!String(entry.allocationStatus||'').startsWith('reconciled')||lineCents!==Math.round(Number(entry.amount||0)*100))return;
    lines.forEach(line=>{
      const fee=safe(line.fee_head);if(isExcludedLateFee({feeHead:fee}))return;
      const cents=Math.round(Number(line.amount)*100);
      const label=compact(fee),term=(student.feeTerms||[]).find(item=>label.includes(compact(item.feeHead))&&label.includes(compact(item.termName))&&compact(item.feeHead)&&compact(item.termName));
      const component=(student.components||[]).find(item=>label.includes(compact(item.feeHead))&&label.includes(compact(item.installment||item.label))&&compact(item.feeHead));
      const due=parseDate(term?.dueDate||component?.dueDate),paid=parseDate(entry.date);
      if(!due||!paid)return;
      const days=Math.round((new Date(paid.getFullYear(),paid.getMonth(),paid.getDate())-new Date(due.getFullYear(),due.getMonth(),due.getDate()))/86400000);
      lateDaysTimesAmount+=days*cents;lateDaysAmount+=cents;lateDaysLinesMatched++;
    });
  });
  const yearlyDue=(annualAllocationsExact?'':'≈ ')+money(annualDue);
  const averageDays=lateDaysAmount?lateDaysTimesAmount/lateDaysAmount:null,averageLate=averageDays===null?'Due dates not matched':averageDays>0?`${Math.round(averageDays)} days late`:averageDays<0?`${Math.round(Math.abs(averageDays))} days early`:'Paid on due date on average';
  const statsItems=[
    ['Due Till Date',money(pastDueTotal(student)),'From SchoolKnot past-due report; late-fee heads excluded.'],
    ['Total Paid This Academic Year',money(currentYearPaid),'Verified, non-cancelled SchoolKnot receipts for the current academic year.'],
    ['Latest Payment',latest?`${money(latest.amount)} · ${safe(latest.date)}`:'No eligible receipt','Latest eligible SchoolKnot receipt.'],
    ['Total Yearly Due',yearlyDue,annualAllocationsExact?'Current outstanding plus reconciled current-year payments, excluding late-fee allocations.':'Current outstanding plus recorded current-year receipts. Values marked ≈ use receipt totals where SchoolKnot allocations could not be reconciled.']
  ];
  statsItems.forEach(([label,value,hint])=>{const card=document.createElement('article');card.className='ledger-stat';const title=document.createElement('span');title.textContent=label;const amount=document.createElement('strong');amount.textContent=value;const note=document.createElement('small');note.textContent=hint;card.append(title,amount,note);stats.append(card);});
  const permissionEvents=permissionRecords(student).map(item=>({issuedOn:parseDate(item.changedAt),issuedTill:item.date?parseDate(item.date):null})).filter(item=>item.issuedOn).sort((a,b)=>a.issuedOn-b.issuedOn);
  const permissionSection=document.createElement('section');permissionSection.className='permission-history';const permissionHeading=document.createElement('h3');permissionHeading.textContent='Permission History';permissionSection.append(permissionHeading);
  const permissionTable=document.createElement('table');permissionTable.className='permission-history-table';const permissionHead=document.createElement('thead'),permissionHeadRow=document.createElement('tr');['Issued on','Issued till'].forEach(label=>{const th=document.createElement('th');th.textContent=label;permissionHeadRow.append(th);});permissionHead.append(permissionHeadRow);permissionTable.append(permissionHead);
  const permissionBody=document.createElement('tbody');if(permissionEvents.length){permissionEvents.forEach(item=>{const row=document.createElement('tr'),on=document.createElement('td'),till=document.createElement('td');on.textContent=item.issuedOn.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});till.textContent=item.issuedTill?item.issuedTill.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'Cleared';row.append(on,till);permissionBody.append(row);});}else{const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=2;cell.className='empty';cell.textContent='No permission history recorded';row.append(cell);permissionBody.append(row);}permissionTable.append(permissionBody);permissionSection.append(permissionTable);
  const average=document.createElement('article');average.className='ledger-stat ledger-footnote';const averageTitle=document.createElement('span');averageTitle.textContent='Average early / late days';const averageValue=document.createElement('strong');averageValue.textContent=averageLate;const averageNote=document.createElement('small');averageNote.textContent=lateDaysAmount?`Compared payment date with the due date for ${lateDaysLinesMatched} matched fee-head payment(s); early payments count as negative days.`:'Due dates are matched by fee head and instalment; no estimate is shown where SchoolKnot has no matching term date.';average.append(averageTitle,averageValue,averageNote);stats.prepend(average);
  list.append(stats,permissionSection);
  document.getElementById('ledgerModal').hidden=false;
}
function renderLedgerLoadingSummary(student,list){const wrap=document.createElement('section');wrap.className='ledger-loading-summary';const title=document.createElement('strong');title.textContent='Saved student figures';wrap.append(title);const grid=document.createElement('div');grid.className='ledger-loading-grid';const latest=latestPayment(student),items=[['Last Paid',latest?`${money(latest.amount)} · ${safe(latest.date)}`:'No receipt recorded'],['Paid This Academic Year',money(totalPaid(student))],['Due Till Date',money(pastDueTotal(student))]];items.forEach(([label,value])=>{const card=document.createElement('div'),name=document.createElement('span'),amount=document.createElement('b');name.textContent=label;amount.textContent=value;card.append(name,amount);grid.append(card);});wrap.append(grid);const note=document.createElement('p');note.textContent='Loading the detailed receipt ledger in the background. These figures come from the last verified dashboard.';wrap.append(note);list.append(wrap);}
function closeLedger(){activeLedgerAdmission='';document.getElementById('ledgerModal').hidden=true;}
async function openLoginAudit(){
  const modal=document.getElementById('loginAuditModal'),body=document.getElementById('loginAuditBody'),button=document.getElementById('loginAuditButton');
  if(!sessionToken){status('Sign in required','Enter a passcode to view the login audit.',true);return;}
  button.disabled=true;body.replaceChildren();const loading=document.createElement('p');loading.className='audit-loading';loading.textContent='Loading login history…';body.append(loading);modal.hidden=false;
  try{
    const result=await callApi('loginAudit');if(!result.ok)throw new Error(result.error||'Could not load login history.');
    body.replaceChildren();const entries=Array.isArray(result.data)?result.data:[];
    const filter=document.createElement('label');filter.className='audit-group-filter';filter.append(document.createTextNode('School group '));const select=document.createElement('select');select.id='auditGroupSelect';select.setAttribute('aria-label','Filter login audit by group');[['All Groups','ALL'],...ALL_SCHOOL_GROUPS.map(group=>[group,group])].forEach(([label,value])=>select.add(new Option(label,value)));filter.append(select);body.append(filter);
    const table=document.createElement('table');table.className='audit-login-table';table.innerHTML='<thead><tr><th>Date</th><th>Login times</th></tr></thead>';const tbody=document.createElement('tbody');table.append(tbody);
    const dayKeys=[],todayParts=indiaDateKey(new Date()).split('-').map(Number),cursor=new Date(todayParts[0],todayParts[1]-1,todayParts[2],12);for(let offset=6;offset>=0;offset--){const date=new Date(cursor);date.setDate(date.getDate()-offset);dayKeys.push(toIsoDate(date));}
    const draw=()=>{tbody.replaceChildren();const chosen=select.value==='ALL'?null:select.value;dayKeys.forEach(day=>{const logs=entries.filter(entry=>entry.date===day&&(!chosen||displayGroup(entry.group)===chosen)).sort((a,b)=>safe(a.time).localeCompare(safe(b.time)));const row=document.createElement('tr'),dateCell=document.createElement('th'),timesCell=document.createElement('td');dateCell.scope='row';dateCell.textContent=day?new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(`${day}T12:00:00Z`)):'';timesCell.textContent=logs.length?logs.map(entry=>select.value==='ALL'?`${entry.time} (${displayGroup(entry.group)})`:entry.time).join(', '):'No login';row.append(dateCell,timesCell);tbody.append(row);});};select.onchange=draw;draw();body.append(table);
  }catch(error){const message=safe(error.message||'Login history could not be loaded.');if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}body.replaceChildren();const failure=document.createElement('p');failure.className='audit-error';failure.textContent=message;body.append(failure);}
  finally{button.disabled=!sessionToken;}
}
function closeLoginAudit(){document.getElementById('loginAuditModal').hidden=true;}
async function openPaymentAnalytics(){
  const modal=document.getElementById('paymentAnalyticsModal'),body=document.getElementById('paymentAnalyticsBody'),button=document.getElementById('paymentAnalyticsButton');
  if(!sessionToken){status('Sign in required','Enter a passcode to view payment analytics.',true);return;}
  const requestId=++paymentAnalyticsRequest;button.disabled=true;modal.hidden=false;
  const accessGroup=currentAccessGroup(),groupKey=accessGroup!=='All Groups'?accessGroup:paymentAnalyticsSelectedGroups.length?paymentAnalyticsSelectedGroups.slice().sort().join('|'):'ALL',monthKey=paymentAnalyticsSelectedMonths.length?paymentAnalyticsSelectedMonths.slice().sort().join('|'):'ALL',cacheKey=`edunidhi-payment-analytics-v20-${accessGroup.replace(/[^A-Za-z0-9_-]/g,'_')}-${groupKey}-${monthKey}`;
  let cached=null,serverLoaded=false;
  try{cached=JSON.parse(localStorage.getItem(cacheKey)||'null');}catch(e){}
  if(cached?.report){renderPaymentAnalytics(cached.report);prependAnalyticsStatus(body,'Refreshing the selected groups in the background…');}
  else{
    body.querySelectorAll('.analytics-refresh-status').forEach(node=>node.remove());
    body.querySelectorAll('.analytics-section,.analytics-note,.analytics-check').forEach(node=>{node.hidden=true;});
    prependAnalyticsStatus(body,body.querySelector('.analytics-section')?'Updating for the selected groups. Previous charts are hidden until these figures finish.':'No saved report is available for these groups yet. Preparing the verified report…');
  }
  readDeviceCache(cacheKey).then(saved=>{
    if(requestId!==paymentAnalyticsRequest||serverLoaded||!saved?.report)return;
    cached=saved;renderPaymentAnalytics(saved.report);prependAnalyticsStatus(body,`Showing the saved report from ${saved.savedAt?indiaDateTime(saved.savedAt):'this device'} while checking for newer verified receipt data.`);
  }).catch(()=>{});
  try{
    const result=await callApi('paymentAnalytics',{groups:groupKey,months:monthKey});if(!result.ok)throw new Error(result.error||'Payment analytics could not be loaded.');
    if(requestId!==paymentAnalyticsRequest)return;serverLoaded=true;
    const report=result.data||{},saved={savedAt:new Date().toISOString(),report};writeDeviceCache(saved,cacheKey);try{localStorage.setItem(cacheKey,JSON.stringify(saved));}catch(e){}renderPaymentAnalytics(report);
  }catch(error){const message=safe(error.message||'Payment analytics could not be loaded.');if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}if(requestId!==paymentAnalyticsRequest)return;if(cached?.report){renderPaymentAnalytics(cached.report);prependAnalyticsStatus(body,`Could not refresh the saved report: ${message}`,true);}else{body.replaceChildren();const failure=document.createElement('p');failure.className='analytics-error';failure.textContent=message;body.append(failure);}}
  finally{if(requestId===paymentAnalyticsRequest)button.disabled=!sessionToken;}
}
function prependAnalyticsStatus(body,message,warning=false){const note=document.createElement('p');note.className=`analytics-refresh-status${warning?' is-warning':''}`;note.textContent=message;body.prepend(note);}
let paymentAnalyticsRefreshTimer=null;
function changePaymentAnalyticsGroups(){if(currentAccessGroup()!=='All Groups')return;const checks=Array.from(document.querySelectorAll('[data-analytics-group]')),all=document.getElementById('analyticsAllGroups'),selected=checks.filter(input=>input.checked).map(input=>input.value);if(all?.checked||selected.length===ANALYTICS_GROUPS.length||selected.length===0){paymentAnalyticsSelectedGroups=[];if(!selected.length&&all)all.checked=true;}else paymentAnalyticsSelectedGroups=selected;if(paymentAnalyticsDraftMonths&&!paymentAnalyticsDraftMonths.includes('__NONE__'))paymentAnalyticsSelectedMonths=paymentAnalyticsDraftMonths.slice();clearTimeout(paymentAnalyticsRefreshTimer);paymentAnalyticsRefreshTimer=setTimeout(()=>openPaymentAnalytics(),120);}
function changePaymentAnalyticsMonths(){const checks=Array.from(document.querySelectorAll('[data-analytics-month]')),all=document.getElementById('analyticsAllMonths'),selected=checks.filter(input=>input.checked).map(input=>input.value);paymentAnalyticsDraftMonths=all?.checked?[]:selected.length?selected:['__NONE__'];const tooMany=selected.length>2,button=document.getElementById('applyAnalyticsMonths'),hint=document.getElementById('analyticsMonthHint');if(tooMany){paymentAnalyticsDraftMonths=selected.slice(0,2);checks.forEach(input=>input.checked=paymentAnalyticsDraftMonths.includes(input.value));if(hint)hint.textContent='Compare up to two months. Untick a selected month before choosing another.';}else if(hint)hint.textContent='Choose one month to compare it with all other due months, or choose two months to compare them.';if(all)all.checked=paymentAnalyticsDraftMonths.length===0;const next=paymentAnalyticsDraftMonths.includes('__NONE__')?[]:paymentAnalyticsDraftMonths;if(button){const count=next.length;button.textContent=count?`APPLY ${count} MONTH${count===1?'':'S'}`:paymentAnalyticsDraftMonths.includes('__NONE__')?'SELECT A MONTH':'APPLY ALL MONTHS';button.disabled=paymentAnalyticsDraftMonths.includes('__NONE__')||(count===paymentAnalyticsSelectedMonths.length&&next.every(value=>paymentAnalyticsSelectedMonths.includes(value)));}}
function applyPaymentAnalyticsMonths(){if(paymentAnalyticsDraftMonths?.includes('__NONE__'))return;const next=paymentAnalyticsDraftMonths||[];if(next.length===paymentAnalyticsSelectedMonths.length&&next.every(value=>paymentAnalyticsSelectedMonths.includes(value)))return;paymentAnalyticsSelectedMonths=next.slice();paymentAnalyticsDraftMonths=paymentAnalyticsSelectedMonths.slice();openPaymentAnalytics();}
function renderPaymentAnalytics(report){
  const body=document.getElementById('paymentAnalyticsBody');body.replaceChildren();try{report=report&&typeof report==='object'?report:{};const asList=value=>Array.isArray(value)?value:[];
  const groupBox=document.createElement('section');groupBox.className='analytics-group-filter';const groupTitle=document.createElement('strong');groupTitle.textContent='Groups included';groupBox.append(groupTitle);
  const choices=document.createElement('div');choices.className='analytics-group-choices';const accessGroup=currentAccessGroup(),restricted=accessGroup!=='All Groups';
  if(restricted){const label=document.createElement('label');label.textContent=accessGroup;choices.append(label);paymentAnalyticsSelectedGroups=currentAccessGroups()||[accessGroup];}
  else{const allLabel=document.createElement('label'),allInput=document.createElement('input');allInput.type='checkbox';allInput.id='analyticsAllGroups';allInput.checked=!paymentAnalyticsSelectedGroups.length;allLabel.append(allInput,document.createTextNode('All groups'));choices.append(allLabel);
  ANALYTICS_GROUPS.forEach(group=>{const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=group;input.dataset.analyticsGroup='true';input.checked=!paymentAnalyticsSelectedGroups.length||paymentAnalyticsSelectedGroups.includes(group);label.append(input,document.createTextNode(group));choices.append(label);});
  allInput.onchange=()=>{document.querySelectorAll('[data-analytics-group]').forEach(input=>input.checked=allInput.checked);changePaymentAnalyticsGroups();};choices.querySelectorAll('[data-analytics-group]').forEach(input=>input.onchange=()=>{const checked=choices.querySelectorAll('[data-analytics-group]:checked');allInput.checked=checked.length===ANALYTICS_GROUPS.length;changePaymentAnalyticsGroups();});}
  groupBox.append(choices);body.append(groupBox);
  const monthOrder=['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY','UNSCHEDULED'];
  const monthRows=asList(report.availableDueMonths).slice().sort((a,b)=>monthOrder.indexOf(String(a?.month||'').toUpperCase())-monthOrder.indexOf(String(b?.month||'').toUpperCase()));
  const monthBox=document.createElement('section');monthBox.className='analytics-group-filter analytics-month-filter';
  const monthTitle=document.createElement('strong');monthTitle.textContent='Filter by due month';
  const monthOptions=new Map();monthRows.forEach(item=>{if(item?.month&&item?.label)monthOptions.set(String(item.month),String(item.label));});
  if(paymentAnalyticsDraftMonths===null)paymentAnalyticsDraftMonths=paymentAnalyticsSelectedMonths.slice();
  const selectedMonth=paymentAnalyticsDraftMonths[0]||'',selectedIndex=selectedMonth?Math.max(0,monthRows.findIndex(item=>String(item.month)===selectedMonth)+1):0;
  const monthSlider=document.createElement('input');monthSlider.type='range';monthSlider.className='analytics-month-slider';monthSlider.id='analyticsMonthSlider';monthSlider.min='0';monthSlider.max=String(monthRows.length);monthSlider.step='1';monthSlider.value=String(selectedIndex);monthSlider.disabled=!monthRows.length;monthSlider.setAttribute('aria-label','Choose a due month for payment analytics');
  const monthSliderLabel=document.createElement('strong');monthSliderLabel.className='analytics-month-slider-label';monthSliderLabel.id='analyticsMonthSliderLabel';
  const labelForIndex=index=>monthRows.length?(index===0?'All due months':monthOptions.get(String(monthRows[index-1]?.month))||'All due months'):'No due months';
  monthSliderLabel.textContent=labelForIndex(selectedIndex);
  const ticks=document.createElement('div');ticks.className='analytics-month-slider-ticks';
  const tickLabels=monthRows.length?['ALL',...monthRows.map(item=>String(item.label||item.month).split(' ')[0].slice(0,3).toUpperCase())]:['No months'];
  ticks.replaceChildren(...tickLabels.map(text=>{const node=document.createElement('span');node.textContent=text;return node;}));
  monthSlider.oninput=()=>{monthSliderLabel.textContent=labelForIndex(Number(monthSlider.value));};
  monthSlider.onchange=()=>{const index=Number(monthSlider.value),next=index===0?[]:[String(monthRows[index-1]?.month||'')].filter(Boolean);if(next.length===paymentAnalyticsSelectedMonths.length&&next.every(value=>paymentAnalyticsSelectedMonths.includes(value)))return;paymentAnalyticsSelectedMonths=next;paymentAnalyticsDraftMonths=next.slice();openPaymentAnalytics();};
  monthBox.append(monthTitle,monthSlider,monthSliderLabel,ticks);body.append(monthBox);
  const note=document.createElement('p');note.className='analytics-note';const calculationTime=Number(report.computationMs)>0?` Report prepared in ${(Number(report.computationMs)/1000).toFixed(1)} seconds${report.servedFromCache?' (saved calculation)':''}.`:'';const selectedMonthText=paymentAnalyticsSelectedMonths.length?` Selected due months: ${paymentAnalyticsSelectedMonths.map(key=>monthOptions.get(key)||key).join(', ')}.`:' All due months are included.';const monthCounts=paymentAnalyticsSelectedMonths.map(key=>{const label=monthOptions.get(key);const row=asList(report.monthlyDues).find(item=>{const raw=String(item?.month||'');if(!label||!/^\d{4}-\d{2}$/.test(raw))return false;const month=Number(raw.slice(5)),name=['January','February','March','April','May','June','July','August','September','October','November','December'][month-1];return name&&`${name} ${raw.slice(0,4)}`===label;});return row?`${label}: ${Number(row.outstandingStudents||0).toLocaleString('en-IN')} students with an outstanding balance`:'';}).filter(Boolean);const monthCountText=monthCounts.length?` Outstanding students by selected month: ${monthCounts.join('; ')}.`:'';const receiptComparison=asList(report.comparisonSeries).map(item=>`${item.label}: ${Number(item.receiptCount||0).toLocaleString('en-IN')} receipts from ${Number(item.uniqueReceiptStudents||0).toLocaleString('en-IN')} students`).join('; ');const comparisonText=receiptComparison?` ${paymentAnalyticsSelectedMonths.length?'Month':'Group'} comparison: ${receiptComparison}.`:'';note.textContent=`Current academic year · latest verified update ${report.dataAsOf?indiaDateTime(report.dataAsOf):'date unavailable'}.${selectedMonthText}${monthCountText} This report covers ${Number(report.uniqueStudents||0).toLocaleString('en-IN')} unique students; ${Number(report.receiptCount||0).toLocaleString('en-IN')} eligible receipts from ${Number(report.uniqueReceiptStudents||0).toLocaleString('en-IN')} unique students with receipts.${comparisonText}${calculationTime} Cancelled and pending receipts are excluded.`;body.append(note);
  const check=document.createElement('p');check.className='analytics-check';check.textContent='✓ Receipt records reconcile with the SchoolKnot Fee Collection Report.';body.append(check);
  const section=(title)=>{const el=document.createElement('section');el.className='analytics-section';const heading=document.createElement('h3');heading.textContent=title;el.append(heading);body.append(el);return el;};
  {
    const panel=section('Due till date'),rows=asList(report.dueTillDateMilestones),table=document.createElement('table');table.className='analytics-due-date-table';
    const thead=document.createElement('thead'),headRow=document.createElement('tr');['Due date','Outstanding due'].forEach(label=>{const th=document.createElement('th');th.textContent=label;headRow.append(th);});thead.append(headRow);table.append(thead);
    const tbody=document.createElement('tbody');rows.forEach(item=>{const tr=document.createElement('tr'),dateCell=document.createElement('td'),amountCell=document.createElement('td');const date=new Date(`${item.date}T12:00:00`);dateCell.textContent=Number.isNaN(date.getTime())?safe(item.date):date.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'});amountCell.textContent=summaryMoney(item.dueAmount);tr.append(dateCell,amountCell);tbody.append(tr);});table.append(tbody);
    if(rows.length)panel.append(table);else{const empty=document.createElement('p');empty.className='analytics-empty';empty.textContent='No due-date figures are available.';panel.append(empty);}
  }
  const datedTotal=Number(report.datedReceiptCount||0),allTotal=Number(report.receiptCount||0);
  const timing=report.paymentTiming&&typeof report.paymentTiming==='object'?report.paymentTiming:{};
  const matched=Number(timing.matchedAllocations||0),early=Number(timing.early||0),onTime=Number(timing.onTime||0),late=Number(timing.late||0),share=(value,total)=>total?`${Math.round(100*value/total).toLocaleString('en-IN')}%`:'0%';
  const timingPanel=section('Payment timing against fee due dates');
  const timingNote=document.createElement('p');timingNote.className='analytics-note';
  if(matched){
    timingNote.textContent=`For academic year 2026–27, each SchoolKnot receipt fee-head allocation is matched to its official fee-term due date. The percentages use ${matched.toLocaleString('en-IN')} matched allocations: “paid by” means paid on or before the due date; “paid after” means later. Average delay is total days late divided by late allocations. This chart describes payment events only; students who have not paid are not in its denominator. ${Number(report.uniqueOutstandingThroughNovember||0).toLocaleString('en-IN')} unique students still have an outstanding balance on fee months through November, counted separately from the receipt chart. Partial payments count separately, and older or unmatched allocations are excluded.`;timingPanel.append(timingNote);
    const timingGrid=document.createElement('div');timingGrid.className='analytics-timing-grid';
    const timingComparisons=asList(report.comparisonSeries);
    if(timingComparisons.length)timingNote.textContent=timingNote.textContent.replace('The percentages use '+matched.toLocaleString('en-IN')+' matched allocations:','Comparison percentages use each group\'s own matched allocations; the combined selection has '+matched.toLocaleString('en-IN')+' matched allocations:');
    const comparisonTimingValue=(cohort,key)=>{const pt=cohort.paymentTiming||{},n=Number(pt.matchedAllocations||0),lateCount=Number(pt.late||0);if(key==='lateAverage')return lateCount?Math.round(Number(pt.lateDaysTotal||0)/lateCount).toLocaleString('en-IN')+' days':'No late payments';const count=key==='paidBy'?Number(pt.early||0)+Number(pt.onTime||0):lateCount;return n?Math.round(100*count/n).toLocaleString('en-IN')+'%':'No matched allocations';};
    const comparableCard=(key,overall)=>timingComparisons.length?timingComparisons.map(cohort=>cohort.label+': '+comparisonTimingValue(cohort,key)).join(' | '):overall;
    const timingCards=[
      ['Paid by the due date',comparableCard('paidBy',share(early+onTime,matched)),timingComparisons.length?timingComparisons.map(cohort=>cohort.label+': '+(Number((cohort.paymentTiming||{}).early||0)+Number((cohort.paymentTiming||{}).onTime||0))+' / '+Number((cohort.paymentTiming||{}).matchedAllocations||0)+' allocations').join(' | '):(early+onTime).toLocaleString('en-IN')+' payment events'],
      ['Paid after the due date',comparableCard('paidAfter',share(late,matched)),timingComparisons.length?timingComparisons.map(cohort=>cohort.label+': '+Number((cohort.paymentTiming||{}).late||0)+' / '+Number((cohort.paymentTiming||{}).matchedAllocations||0)+' allocations').join(' | '):late.toLocaleString('en-IN')+' payment events'],
      ['Average delay when paid late',comparableCard('lateAverage',late?Math.round(Number(timing.lateDaysTotal||0)/late).toLocaleString('en-IN')+' days':'No late payments in matched data'),timingComparisons.length?timingComparisons.map(cohort=>cohort.label+': '+Number((cohort.paymentTiming||{}).late||0)+' late allocations').join(' | '):late.toLocaleString('en-IN')+' late payment events']
    ];
    timingCards.forEach(([label,value,detail])=>{const card=document.createElement('article');card.className='analytics-timing-card';const title=document.createElement('span');title.textContent=label;const strong=document.createElement('strong');strong.textContent=value;const small=document.createElement('small');small.textContent=detail;card.append(title,strong,small);timingGrid.append(card);});timingPanel.append(timingGrid);
  }else{
    timingPanel.classList.add('analytics-timing-unavailable');timingNote.textContent='No verified fee-payment allocations are matched to due dates for this selection yet. Timing statistics are hidden instead of showing zero or guessed values.';timingPanel.append(timingNote);
  }
  const renderBars=(title,items,labelFor,options={})=>{
    const panel=section(title);try{if(options.topNote){const summary=document.createElement('p');summary.className='analytics-note';summary.textContent=options.topNote;panel.append(summary);}items=asList(items);if(!items.length){const empty=document.createElement('p');empty.className='analytics-empty';empty.textContent='No verified data available for this selection.';panel.append(empty);return;}
    const getValue=options.getValue||((item)=>Number(item.receipts||0)),denominator=Number(options.denominator??datedTotal),unit=options.unit||'receipts',formatter=options.formatter||((value)=>`${value.toLocaleString('en-IN')} ${unit}`),shareOf=options.shareOf||((value)=>100*value/(denominator||1));
    const values=items.map(item=>Number(getValue(item)||0)),shareScale=options.shareScale||false,barValues=values.map(value=>shareScale?value:Number(shareOf(value))),maxBar=barValues.reduce((max,value)=>Number.isFinite(value)?Math.max(max,value):max,0),list=document.createElement('div');list.className='analytics-bar-list';list.setAttribute('role','list');
    items.forEach((item,index)=>{
      const value=Number.isFinite(values[index])?values[index]:0,barValue=Number.isFinite(barValues[index])?Math.max(0,barValues[index]):0,share=Number(shareOf(value)),label=String(labelFor(item)),row=document.createElement('div');row.className='analytics-bar-row';row.setAttribute('role','listitem');
      const labelNode=document.createElement('strong');labelNode.className='analytics-bar-label';labelNode.textContent=label;
      const meter=document.createElement('div');meter.className='analytics-day-meter';meter.setAttribute('aria-label',`${label}: ${formatter(value)}`);
      const bar=document.createElement('i');bar.style.width=`${maxBar?Math.min(100,100*barValue/maxBar):0}%`;meter.append(bar);
      const valueNode=document.createElement('div');valueNode.className='analytics-bar-value';const valueText=document.createElement('strong');valueText.textContent=options.valueLabel?options.valueLabel(value,item):shareScale?`${Math.round(value).toLocaleString('en-IN')}%`:`${formatter(value)} · ${Math.round(share).toLocaleString('en-IN')}%`;valueNode.append(valueText);if(options.bottomLabel){const detail=document.createElement('small');detail.textContent=options.bottomLabel(value,item);valueNode.append(detail);}
      row.append(labelNode,meter,valueNode);list.append(row);
    });
    panel.append(list);
    }catch(error){console.error(`[Edunidhi ${APP_BUILD}] chart failed: ${title}`,error);const failure=document.createElement('p');failure.className='analytics-error';failure.textContent=`${title} could not be displayed. Reopen Payment analytics to try again.`;panel.append(failure);}
  };
  const comparisonCohorts=asList(report.comparisonSeries);
  const renderComparable=(title,categories,valueFor,denominatorFor,unitLabel,topNote,detailsFor=null)=>{if(!comparisonCohorts.length)return false;const panel=section(title);try{if(topNote){const note=document.createElement('p');note.className='analytics-note';note.textContent=topNote;panel.append(note);}const colors=['#008b62','#2876c7','#7b61a8','#cf8b21','#008d9d','#b95658','#60883a','#263d59'],legend=document.createElement('div');legend.className='analytics-comparison-legend';comparisonCohorts.forEach((cohort,index)=>{const key=document.createElement('span'),swatch=document.createElement('i');swatch.style.backgroundColor=colors[index%colors.length];key.append(swatch,document.createTextNode(cohort.label));legend.append(key);});panel.append(legend);const points=categories.map(category=>({category,series:comparisonCohorts.map((cohort,index)=>{const count=Number(valueFor(cohort,category)||0),denominator=Number(denominatorFor(cohort)||0);return {label:cohort.label,count,detail:detailsFor?detailsFor(cohort,category):'',percent:denominator?100*count/denominator:0,color:colors[index%colors.length]};})}));const maximum=Math.max(0,...points.flatMap(point=>point.series.map(series=>series.percent))),list=document.createElement('div');list.className='analytics-bar-list';points.forEach(point=>{const row=document.createElement('div');row.className='analytics-bar-row analytics-comparison-row';const label=document.createElement('strong');label.className='analytics-bar-label';label.textContent=point.category.label;const meter=document.createElement('div');meter.className='analytics-comparison-meter';meter.setAttribute('aria-label',point.category.label+' comparison');point.series.forEach(series=>{const track=document.createElement('div');track.className='analytics-comparison-track';const bar=document.createElement('i');bar.style.width=(maximum?Math.min(100,100*series.percent/maximum):0)+'%';bar.style.backgroundColor=series.color;track.append(bar);meter.append(track);});const values=document.createElement('div');values.className='analytics-comparison-values';point.series.forEach(series=>{const value=document.createElement('span');value.style.color=series.color;value.textContent=Math.round(series.percent).toLocaleString('en-IN')+'% ('+series.count.toLocaleString('en-IN')+(series.detail?' \u00b7 '+series.detail:'')+')';values.append(value);});row.append(label,meter,values);list.append(row);});panel.append(list);}catch(error){console.error(`[Edunidhi ${APP_BUILD}] comparison chart failed: ${title}`,error);const failure=document.createElement('p');failure.className='analytics-error';failure.textContent=title+' comparison could not be displayed.';panel.append(failure);}return true;};
  const dayRanges=Array.from({length:6},(_,index)=>{const start=index*5+1,end=index===5?31:start+4;return {label:start+'-'+end,receipts:asList(report.days).filter(item=>item&&Number(item.day)>=start&&Number(item.day)<=end).reduce((sum,item)=>sum+Number(item.receipts||0),0)};});
  const dayCategories=dayRanges.map(item=>({key:item.label,label:'Day '+item.label}));
  if(!renderComparable('Which day of the month do payments arrive?',dayCategories,(cohort,cat)=>{const bounds=cat.key.split('-').map(Number);return asList(cohort.days).filter(item=>Number(item.day)>=bounds[0]&&Number(item.day)<=bounds[1]).reduce((sum,item)=>sum+Number(item.receipts||0),0);},cohort=>cohort.datedReceiptCount,'receipts','Each group is shown as a percentage of its own dated receipts.'))renderBars('Which day of the month do payments arrive?',dayRanges,item=>'Day '+item.label);
  const monthLabel=month=>{const parts=String(month||'').split('-');return parts.length===2?new Date(Number(parts[0]),Number(parts[1])-1,1).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'}):safe(month);};
  const monthKeys=Array.from(new Set(comparisonCohorts.flatMap(cohort=>asList(cohort.months).map(item=>item.month)))).sort();
  if(!renderComparable('Which month receives most payments?',monthKeys.map(key=>({key:key,label:monthLabel(key)})),(cohort,cat)=>Number(asList(cohort.months).find(item=>item.month===cat.key)?.receipts||0),cohort=>cohort.datedReceiptCount,'receipts','Each group is shown as a percentage of its own dated receipts.'))renderBars('Which month receives most payments?',asList(report.months).filter(Boolean).map(item=>({...item,label:monthLabel(item.month)})),item=>item.label);
  const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map(day=>({key:day,label:day}));
  if(!renderComparable('Which weekday do payments arrive?',weekdays,(cohort,cat)=>Number(asList(cohort.weekdays).find(item=>item.day===cat.key)?.receipts||0),cohort=>cohort.datedReceiptCount,'receipts','Each group is shown as a percentage of its own dated receipts.'))renderBars('Which weekday do payments arrive?',asList(report.weekdays).filter(Boolean),item=>safe(item.day));
  const modes=Array.from(new Set(comparisonCohorts.flatMap(cohort=>asList(cohort.modes).map(item=>item.mode)))).sort().map(mode=>({key:mode,label:mode}));
  if(!renderComparable('Which payment methods are used?',modes,(cohort,cat)=>Number(asList(cohort.modes).find(item=>item.mode===cat.key)?.receipts||0),cohort=>cohort.receiptCount,'receipts','Each group is shown as a percentage of its own eligible receipts.'))renderBars('Which payment methods are used?',asList(report.modes).filter(Boolean),item=>safe(item.mode),{denominator:allTotal});
  if(matched){
    const timingBuckets=[{key:'on',label:'On or before due date'},{key:'1-30',label:'After due through 1 month'},{key:'31-60',label:'Over 1 through 2 months'},{key:'61+',label:'Over 2 months'}];
    const bucketCount=(pt,key)=>{pt=pt||{};if(key==='on')return Number(pt.early||0)+Number(pt.onTime||0);const hist=pt.lateDaysHistogram&&typeof pt.lateDaysHistogram==='object'?pt.lateDaysHistogram:{};return Object.entries(hist).map(([day,count])=>({day:Number(day),count:Number(count)})).filter(item=>key==='1-30'?item.day>=1&&item.day<=30:key==='31-60'?item.day>=31&&item.day<=60:item.day>60).reduce((sum,item)=>sum+item.count,0);};
    const cumulativeCategories=[{key:0,label:'On or before due date'},{key:1,label:'By 30 days after due date'},{key:2,label:'By 60 days after due date'},{key:3,label:'All matched payments'}];
    const cumulativeCount=(pt,index)=>index===3?Number(pt&&pt.matchedAllocations||0):timingBuckets.slice(0,index+1).reduce((sum,bucket)=>sum+bucketCount(pt,bucket.key),0);
    const timingNote='The bars are cumulative: each includes payments counted in the previous categories. Counts and rounded percentages use matched fee-payment allocations for each group.';
    if(!renderComparable('When were payments made relative to fee due dates?',cumulativeCategories,(cohort,category)=>cumulativeCount(cohort.paymentTiming,category.key),cohort=>Number(cohort.paymentTiming&&cohort.paymentTiming.matchedAllocations||0),'allocations',timingNote))renderBars('When were payments made relative to fee due dates?',cumulativeCategories.map(category=>({label:category.label,count:cumulativeCount(timing,category.key)})),item=>item.label,{getValue:item=>item.count,shareScale:true,unit:'%',formatter:value=>Math.round(100*value/matched).toLocaleString('en-IN')+'%',valueLabel:value=>Math.round(100*value/matched).toLocaleString('en-IN')+'%',bottomLabel:(value,item)=>item.count.toLocaleString('en-IN')+' allocations',topNote:timingNote});
  }
  const dueMonths=asList(report.uniqueOutstandingByFirstDueMonth).map(item=>({...item,label:item.month==='UNSCHEDULED'?'Undated dues':/^\d{4}-\d{2}$/.test(String(item.month||''))?monthLabel(item.month):String(item.month||'Undated dues'),students:Number(item.students||0),amount:Number(item.amount||0)}));
  const dueMonthKeys=Array.from(new Set([...dueMonths.map(item=>item.month),...comparisonCohorts.flatMap(cohort=>asList(cohort.outstandingByMonth).map(item=>item.month))])).sort((a,b)=>a==='UNSCHEDULED'?1:b==='UNSCHEDULED'?-1:String(a).localeCompare(String(b)));
  const uniqueDueStudentTotal=dueMonths.reduce((sum,item)=>sum+Number(item.students||0),0),uniqueDueNote=`${uniqueDueStudentTotal.toLocaleString('en-IN')} unique students have at least one outstanding fee. Each student is counted once, under their earliest month with a current outstanding balance.`;
  const dueMonthCategories=dueMonthKeys.map(key=>({key,label:key==='UNSCHEDULED'?'Undated dues':/^\d{4}-\d{2}$/.test(String(key))?monthLabel(key):String(key)}));
  const dueAmountFor=(cohort,category)=>money(Number(asList(cohort.outstandingByMonth).find(item=>item.month===category.key)?.amount||0));
  const uniqueDueComparable=renderComparable('Unique students by earliest outstanding due month',dueMonthCategories,(cohort,cat)=>Number(asList(cohort.outstandingByMonth).find(item=>item.month===cat.key)?.students||0),cohort=>asList(cohort.outstandingByMonth).reduce((sum,item)=>sum+Number(item.students||0),0),'students','Percentages use only students with an outstanding balance; each student is counted once under their earliest month with a current outstanding balance.',dueAmountFor);
  if(!uniqueDueComparable){
    renderBars('Unique students by earliest outstanding due month',dueMonths,item=>item.label,{getValue:item=>item.students,shareScale:true,unit:'students',formatter:value=>value.toLocaleString('en-IN')+' students',valueLabel:(value,item)=>`${value.toLocaleString('en-IN')} students \u00b7 ${money(item.amount||0)}`,bottomLabel:(value,item)=>`${value.toLocaleString('en-IN')} unique students`,topNote:uniqueDueNote});
}
  const chosenGroups=restricted?(currentAccessGroups()||[accessGroup]):paymentAnalyticsSelectedGroups.slice();
  {
    const officialStudents=allStudents().filter(student=>ANALYTICS_GROUPS.includes(displayGroup(student.group)));
    const currentOnFees=student=>['ID_CARD','CARD_ISSUED'].includes(studentTier(student));const summarizeGroup=(group,label=group)=>{const students=group==='Overall'?officialStudents:officialStudents.filter(student=>displayGroup(student.group)===group);return {group:label,students:students.length,currentStudents:students.filter(currentOnFees).length};};
    let comparisonRows=[];
    if(restricted)comparisonRows=chosenGroups.map(group=>summarizeGroup(group));
    else if(!chosenGroups.length){comparisonRows=ANALYTICS_GROUPS.map(group=>summarizeGroup(group));comparisonRows.push(summarizeGroup('Overall','Overall'));}
    else if(chosenGroups.length===1){
      const selected=chosenGroups[0],otherStudents=officialStudents.filter(student=>displayGroup(student.group)!==selected);
      comparisonRows=[summarizeGroup(selected),{group:'All other groups',students:otherStudents.length,currentStudents:otherStudents.filter(currentOnFees).length}];
    }else comparisonRows=chosenGroups.map(group=>summarizeGroup(group));
    const currentFeeNote=restricted?'Students have no dues or a small balance.':!chosenGroups.length?'Each bar shows students with no dues or a small balance, out of that group’s students.':chosenGroups.length===1?`${chosenGroups[0]} is compared with all other school groups combined. Students have no dues or a small balance.`:`${chosenGroups[0]} is compared with ${chosenGroups[1]}. Students have no dues or a small balance.`;
    renderBars('Students with no dues or a small balance',comparisonRows,item=>safe(item.group),{getValue:item=>item.students?100*Number(item.currentStudents||0)/Number(item.students||0):0,shareScale:true,unit:'students current',formatter:value=>`${Math.round(value).toLocaleString('en-IN')}% of students`,valueLabel:value=>`${Math.round(value).toLocaleString('en-IN')}%`,bottomLabel:(value,item)=>`${Number(item.currentStudents||0)} / ${Number(item.students||0)} students`,topNote:currentFeeNote});
  }
  if(Number(report.undatedReceipts||0)){const undated=document.createElement('p');undated.className='analytics-note';const undatedPercent=Math.round(100*Number(report.undatedReceipts)/(allTotal||1)).toLocaleString('en-IN');undated.textContent=`${Number(report.undatedReceipts).toLocaleString('en-IN')} receipts (${undatedPercent}% of all receipts) do not have a usable payment date. They are included in payment-method shares, but excluded from day, month, and weekday shares.`;body.append(undated);}
  }catch(error){console.error(`[Edunidhi ${APP_BUILD}] payment analytics rendering failed`,error);body.replaceChildren();const failure=document.createElement('p');failure.className='analytics-error';failure.textContent='The verified report loaded, but its charts could not be displayed. Close and reopen Payment analytics to try again.';body.append(failure);}
}
function percentOf(value,total){return total?`${Math.round(100*Number(value||0)/Number(total)).toLocaleString('en-IN')}%`:'0%';}
function closePaymentAnalytics(){document.getElementById('paymentAnalyticsModal').hidden=true;}
function actionImageBlob(rows,title){
  const width=1200,scale=2,margin=42,contentWidth=width-margin*2,canvas=document.createElement('canvas'),measure=canvas.getContext('2d');
  const actionOrder=['SEND','STOP','PERMISSION SLIPS','CARDS TO ISSUE','CARDS ISSUED'],grouped=new Map(actionOrder.map(action=>[action,new Map()]));
  rows.forEach(row=>{const action=grouped.has(row.action)?row.action:'STOP',months=grouped.get(action),month=row.dueSince||'Undated';if(!months.has(month))months.set(month,[]);months.get(month).push(row.name);});
  const monthRank=month=>{const key=MONTH_ORDER.findIndex(item=>item.toLowerCase()===month.toLowerCase());return key<0?MONTH_ORDER.length:key;},blocks=[];
  measure.font='17px Arial';
  for(const action of actionOrder){const months=grouped.get(action);if(!months.size)continue;blocks.push({type:'section',text:`${action} - ${[...months.values()].reduce((sum,names)=>sum+names.length,0)}`});for(const [month,names] of [...months.entries()].sort((a,b)=>monthRank(a[0])-monthRank(b[0]))){names.sort((a,b)=>a.localeCompare(b,'en',{sensitivity:'base'}));let line=`${month}: `,lines=[];for(const name of names){const candidate=line.endsWith(': ')?line+name:`${line}, ${name}`;if(measure.measureText(candidate).width<=contentWidth){line=candidate;}else{if(!line.endsWith(': '))lines.push(line+',');line=`   ${name}`;}}if(line.trim())lines.push(line);blocks.push({type:'names',lines});}}
  const headerHeight=100;let height=headerHeight+24;blocks.forEach(block=>{height+=block.type==='section'?42:block.lines.length*25+10;});height=Math.max(height,headerHeight+90);
  canvas.width=width*scale;canvas.height=height*scale;const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#0d2d4d';ctx.fillRect(0,0,width,headerHeight);ctx.fillStyle='#fff';ctx.font='bold 25px Arial';ctx.textBaseline='middle';ctx.fillText(title,margin,38);ctx.font='17px Arial';ctx.fillText(`${rows.length} students`,margin,72);
  let y=headerHeight+15;for(const block of blocks){if(block.type==='section'){ctx.fillStyle='#e8f0f7';ctx.fillRect(margin,y,contentWidth,32);ctx.fillStyle='#0d2d4d';ctx.font='bold 19px Arial';ctx.fillText(block.text,margin+10,y+17);y+=42;}else{ctx.fillStyle='#182b42';ctx.font='17px Arial';for(const line of block.lines){ctx.fillText(line,margin+8,y+12);y+=25;}y+=10;}}
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not create the action-list image.')),'image/png'));
}
async function openActionImage(){
  if(!data||!filteredStudents.length){status('No students to show','Change the filters to include students first.',true);return;}
  const button=document.getElementById('shareImageButton'),viewer=window.open('about:blank','_blank');button.disabled=true;button.textContent='PREPARING IMAGE...';let url='';
  try{
    const title=`FEE ACTION LIST - ${new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date()).toUpperCase()}`;
    const rows=filteredStudents.map(student=>{const tier=studentTier(student),action=tier==='SEND'?'SEND':tier==='STOP'?'STOP':tier==='PERMISSION_SLIP'?'PERMISSION SLIPS':tier==='CARD_ISSUED'?'CARDS ISSUED':'CARDS TO ISSUE';return {name:safe(student.name).trim(),dueSince:oldestDueMonth(student),action};}).filter(row=>row.name);
    if(!rows.length){status('No students in this list','Change the filters to include students first.');return;}
    const blob=await actionImageBlob(rows,title);url=URL.createObjectURL(blob);const fileName=`${title.replace(/[\\/:*?"<>|]/g,'-')}.png`;
    if(viewer&&!viewer.closed){viewer.document.open();viewer.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>*{box-sizing:border-box}html,body{margin:0;min-height:100%;font:14px Arial,sans-serif;color:#14243c;background:#eaf0f6}.bar{position:sticky;top:0;z-index:1;min-height:48px;padding:7px 10px;background:#0d2d4d;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px}.bar strong{font-size:12px;line-height:1.2}.bar a{padding:8px 11px;border-radius:6px;background:#fff;color:#0d2d4d;text-decoration:none;font-weight:bold;font-size:12px;white-space:nowrap}.preview{padding:12px;overflow:auto}img{display:block;width:100%;height:auto;max-width:1200px;margin:0 auto;background:#fff;box-shadow:0 2px 10px #102b4720}</style></head><body><header class="bar"><strong>${escapeHtml(title)} - ${rows.length} students</strong><a href="${url}" download="${escapeHtml(fileName)}">SAVE IMAGE</a></header><main class="preview"><img src="${url}" alt="Compact fee action list grouped by status and oldest due month"></main></body></html>`);viewer.document.close();viewer.opener=null;status('Image opened',`${rows.length} filtered students - grouped by action and due month.`);}
    else{const link=document.createElement('a');link.href=url;link.download=fileName;document.body.append(link);link.click();link.remove();status('Image downloaded','The compact action list was saved as a PNG image.');}
    window.setTimeout(()=>URL.revokeObjectURL(url),10*60*1000);
  }catch(error){if(viewer&&!viewer.closed)viewer.close();if(url)URL.revokeObjectURL(url);status('Could not open image',safe(error.message||'Try again after the list loads.'),true);}
  finally{button.textContent='OPEN IMAGE';button.disabled=!filteredStudents.length;}
}function escapeHtml(value){return safe(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}

function restorePaymentRefreshButton(){const button=document.getElementById('update');if(button){button.disabled=false;button.textContent='↻';}}
function reconcileTimedOutPaymentDeltaStart(error){return callApi('status').then(result=>{const state=result.data||{};if(result.ok&&state.paymentDelta&&['queued','running'].includes(state.status)){loginPaymentDeltaInFlight=true;loginPaymentDeltaWarning='';beginPolling();return true;}return false;}).catch(()=>false).then(started=>{if(started)return;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();loginPaymentDeltaWarning=`Recent payments could not be checked (${safe(error?.message||'connection issue')}). Saved balances remain visible.`;loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();});}
function startLoginPaymentDelta({manual=false}={}){if(dashboardVersionVerificationAfterPayment||!sessionToken||loginPaymentDeltaStarted||loginPaymentDeltaInFlight||pollTimer||loginRefreshInProgress)return;loginPaymentDeltaStarted=true;loginPaymentDeltaInFlight=true;if(manual)if(isInChargeLogin())refreshInchargeFreshnessNotice();else status('Checking recent payments','Checking payments since the last update.');callApi('paymentDelta').then(result=>{const state=result.data||{};if(!result.ok)throw new Error(result.error||'Recent payment check could not start.');if(state.accepted||(state.busy&&state.paymentDelta===true)){loginPaymentDeltaBusyRetries=0;beginPolling();return;}if(state.busy){loginPaymentDeltaInFlight=false;loginPaymentDeltaWarning='';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();status('Last updated',lastVerifiedDataLabel(data));if(loginPaymentDeltaBusyRetries<2){loginPaymentDeltaBusyRetries++;loginPaymentDeltaStarted=false;clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=setTimeout(()=>{loginPaymentDeltaTimer=null;startLoginPaymentDelta();},10000*loginPaymentDeltaBusyRetries);}else{loginPaymentDeltaStarted=false;restorePaymentRefreshButton();}return;}throw new Error(state.message||'Recent payment check could not start.');}).catch(error=>{if(String(error?.message||'').toLowerCase().includes('taking longer')){reconcileTimedOutPaymentDeltaStart(error);return;}loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();loginPaymentDeltaWarning='Could not check for new payments yet. Tap refresh to try again. Your saved figures are still available.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();});}

buildPinKeypad();acceptLogin();startApiWarmup();
