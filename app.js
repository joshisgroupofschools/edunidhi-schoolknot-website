const SCRIPT_URL='https://script.google.com/macros/s/AKfycbxjAQ2YZaZrJljB7MZcYJfL6BqaqYak-Rqfc0JyxS3NM206nYJXmDeqw1BLBy3ojD3y6w/exec';
const APP_BUILD='2027-01-02-praise-waits',ACCOUNTS_LOGIN='Accounts Dept';
// Reuse Intl formatters across roster predicates. Constructing one formatter
// per student created multi-second main-thread tasks on full-school dashboards.
const INDIA_TODAY_PARTS_FORMATTER=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
const INDIA_DATE_KEY_FORMATTER=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
let indiaTodayCacheKey='',indiaTodayCacheUntil=0;
let inchargeStatsSavedAt=0;
let data=null,pollTimer=null,authTimer=null,sessionTimer=null,backgroundRefreshTimer=null,backgroundRefreshInFlight=false,backgroundRefreshFailures=0,warmConnectionTimer=null,warmConnectionInFlight=false,searchRenderTimer=null,sessionToken='',pinDigits='',authChallenge='',callbackNumber=0,pollInFlight=false,dataRequestGeneration=0,pendingLoginGroup='',filtersApplied=false,loginSubmitting=false,paymentAnalyticsRequest=0,selectedWorkMonth='',inchargeGroupProgress=null,inchargeProgressLoading=false,loginStatsPreviewActive=false,loginStatsDashboardReady=false,loginStatsLoaded=false,loginStatsPaymentCheckDone=false,loginStatsAwaitingDashboard=false,loginStatsStartedAt=0,loginStatsTimer=null,loginFactRotationTimer=null,loginFactRotationIndex=0,loginFactRotationActive=false,loginPaymentDeltaInFlight=false,loginPaymentDeltaStarted=false,dashboardVersionVerificationAfterPayment=false,loginPaymentDeltaWarning='',loginPaymentDeltaTimer=null,loginPaymentDeltaBusyRetries=0,loginRefreshInProgress=false,loginRefreshVerified=false,loginBootstrapRefreshAttempted=false,activeLedgerAdmission='';
let initialDashboardRetryCount=0,initialDashboardRetryTimer=null,staleDashboardRetryCount=0,staleDashboardRetryTimer=null;
let loginStatsFactsSkipped=false,currentWorkCounts=null,loginFactItemsCache=null;
let loginDashboardLoadsInFlight=0,paymentDashboardRefreshPending=false;
window.__edunidhiJsonp=window.__edunidhiJsonp||{};
const apiPostPending=new Map();

const DATA_CACHE_DB='edunidhi-device-cache',DATA_CACHE_STORE='snapshots',DATA_CACHE_KEY='latest-verified-dashboard';
const TABLE_COLUMNS=[['student','Student Details'],['lastPaid','Last Paid'],['dueTillDate','Due Till Date'],['permissionDate','Permission Till'],['actions','Actions']];
const COLUMN_KEYS=TABLE_COLUMNS.map(([key])=>key);
let sortState={key:'dueTillDate',descending:true},filteredStudents=[],monthGroupFilter='TILL',rowLimit=100,permissionActionStudent=null,filterCountPreview=null,filterDraftOriginal=null;
const studentComponentsCache=new WeakMap(),monthAmountsCache=new WeakMap(),pastDueMonthAmountsCache=new WeakMap(),studentSearchCache=new WeakMap(),studentWriteEpochs=new WeakMap();
const pastDueTotalCache=new WeakMap(),automaticPermissionDateCache=new WeakMap(),studentTierCache=new WeakMap(),studentDueStatusCache=new WeakMap(),permissionRecordsCache=new WeakMap();

const money=value=>{const amount=Number(value);return (money.shape||(money.shape=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}))).format(Number.isFinite(amount)?amount:0);};
const summaryMoney=value=>{const parsed=Number(value),amount=Number.isFinite(parsed)?parsed:0,absolute=Math.abs(amount);if(absolute>=10000000)return `₹${(amount/10000000).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')} Cr`;if(absolute>=10000)return `₹${(amount/100000).toFixed(2).replace(/0+$/,'').replace(/\.$/,'')}L`;return money(amount);};
const safe=value=>String(value==null?'':value);
function indiaDateTime(value){const date=new Date(value);return Number.isNaN(date.getTime())?'Not updated yet':date.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}
function indiaTimeSeconds(value){const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}
function lastVerifiedDataTimestamp(dashboard=data){if(!dashboard)return '';const full=Date.parse(dashboard.lastSuccess||''),payment=Date.parse(dashboard.lastPaymentCheck||'');return !dashboard.dashboardStale&&Number.isFinite(payment)&&(!Number.isFinite(full)||payment>full)?dashboard.lastPaymentCheck:dashboard.lastSuccess||dashboard.lastPaymentCheck||'';}
function shortDateTime(value){const time=Date.parse(value||'');return Number.isFinite(time)?new Date(time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'';}
// Kakatiya and Sri Gayatri fees come from another system with its own date. The
// SchoolKnot time must never be shown for them.
const KTS_SCHOOLS=['Kakatiya School','Sri Gayatri School'];
function oldFeeSchools(dashboard=data){const own=currentAccessGroup();return KTS_SCHOOLS.filter(group=>(!isInChargeLogin()||own===group)&&Array.isArray(dashboard?.groups?.[group])&&dashboard.groups[group].length&&dashboard.ktsFeesTill&&!(Date.now()-Date.parse(dashboard.ktsFeesTill[group]||'')<86400000)).map(group=>({group,till:shortDateTime(dashboard.ktsFeesTill[group])}));}
// Payments are complete up to the moment they were read from SchoolKnot, which
// is a few minutes before they finish saving.
function feesUpdatedTill(dashboard=data){if(isInChargeLogin()&&KTS_SCHOOLS.includes(currentAccessGroup()))return dashboard?.ktsFeesTill?.[currentAccessGroup()]||'';const full=Date.parse(dashboard?.lastSuccess||''),read=Date.parse(dashboard?.lastPaymentCheck||'');return Number.isFinite(read)&&Number.isFinite(full)&&full>=read&&full-read<30*60000?dashboard.lastPaymentCheck:lastVerifiedDataTimestamp(dashboard);}
function lastVerifiedDataLabel(dashboard=data){const stamp=lastVerifiedDataTimestamp(dashboard);return stamp?indiaDateTime(stamp):'Not updated yet';}
function setInchargeFreshnessNotice(message,{state='current',retry=false}={}){if(!isInChargeLogin())return;const notice=document.getElementById('inchargeSimpleNotice');if(!notice)return;notice.replaceChildren();notice.className=`incharge-freshness is-${state}`;const text=document.createElement('span');text.textContent=message;notice.append(text);if(retry){const button=document.createElement('button');button.type='button';button.className='incharge-freshness-retry';button.textContent='Retry';button.setAttribute('aria-label','Retry payment update');button.onclick=retryInchargePaymentUpdate;notice.append(button);}}
function refreshInchargeFreshnessNotice(){if(!isInChargeLogin())return;const till=data?shortDateTime(feesUpdatedTill(data)):'';setInchargeFreshnessNotice(till?`Updated till ${till}${loginPaymentDeltaInFlight?' · checking…':''}`:data?'Student list ready':'Opening student list…',{state:!data?'updating':oldFeeSchools().length?'failed':'current'});}
function retryInchargePaymentUpdate(){loginPaymentDeltaWarning='';loginPaymentDeltaStarted=false;if(data?.dashboardStale)loadData({refresh:true});else startLoginPaymentDelta({manual:true});}

// Staff see one of four plain messages about payments, whatever the server or
// the update service reports. Messages about their own saves are unchanged.
const CHECKING_STATUS=new Set(['Update queued','Checking latest payments','Checking recent payments','Saving student figures','Update in progress','Starting update','Update started','Update already running','Update still running','Still waiting for update','Showing saved data']);
const NOT_UPDATED_STATUS=new Set(['Update failed','Payments not updated','Refresh could not start','Update could not start','Saved balances available','Showing saved balances','Data service unavailable','Saved data unavailable']);
const READY_STATUS=new Set(['Saved figures ready','Saved balances ready','Update successful','Payments checked']);
function plainPaymentStatus(label){
  const kind=CHECKING_STATUS.has(label)?'checking':NOT_UPDATED_STATUS.has(label)?'waiting':READY_STATUS.has(label)?'ready':'';if(!kind)return null;
  if(!data)return kind==='waiting'?{label:'Could not open the student list',detail:'Check the internet, then tap the green refresh button.',tone:'warning'}:{label:'Opening student list',detail:'Please wait a moment.',tone:''};
  if(data.financialDataUnavailable)return {label:'Opening full student list',detail:'Please wait. This page will update by itself.',tone:'warning'};
  const stamp=feesUpdatedTill(data),till=shortDateTime(stamp),old=oldFeeSchools(),wait=data.workflowWritable!==true?'Please wait before saving changes.':old.map(item=>`${item.group}: ${item.till?`till ${item.till}`:'date not known'}`).join(' · ');
  if(!till)return {label:'Student list ready',detail:wait,tone:''};
  // Amber only when the fees are more than a day old.
  return {label:`Updated till ${till.startsWith(`${shortDayMonth(indiaTodayKey())}, `)?till.split(', ')[1]:till}${kind==='checking'?' · checking…':''}`,detail:wait,tone:Date.now()-Date.parse(stamp)>86400000?'warning':''};
}

let statusReturnTimer=null;
function status(label,detail,error=false){
  const inchargeView=isInChargeLogin();
  if(inchargeView){if(error)setInchargeFreshnessNotice('Could not complete that change. Please try again.',{state:'failed'});else refreshInchargeFreshnessNotice();label='Payment status';detail='';error=false;}
  if(inchargeView&&data?.workflowSyncWarning)setInchargeFreshnessNotice('A saved student change needs review. Retry the update or ask an administrator to check the student record.',{state:'failed',retry:true});
  const ktsStatus=data?.ktsFollowupStatus,ktsFailed=Array.isArray(ktsStatus?.failedSchools)?ktsStatus.failedSchools:[];
  if(ktsStatus?.status==='failure'&&ktsFailed.length){const schools=ktsFailed.map(id=>id==='KAKATIYA'?'Kakatiya School':id==='SRI_GAYATRI'?'Sri Gayatri School':id).join(' and ');label='School follow-up refresh failed';detail=`${schools} still show their last saved figures. Press the green refresh button to try again.`;error=true;}
  if(inchargeView&&ktsStatus?.status==='failure'&&ktsFailed.length)setInchargeFreshnessNotice('Some school payment updates are delayed. Retry shortly.',{state:'failed',retry:true});
  const plain=inchargeView||label==='School follow-up refresh failed'?null:plainPaymentStatus(label);if(plain)error=false;
  document.getElementById('statusText').textContent=plain?plain.label:label;
  const syncStamp=lastVerifiedDataTimestamp(data);const synced=syncStamp&&['Connected to Google Sheets','Saved balances ready','Payments checked','Last updated'].includes(label)?`Synced ${indiaTimeSeconds(syncStamp)}`:'';
  document.getElementById('statusDetail').textContent=inchargeView?'':plain?plain.detail:synced||detail||'';
  const staleWarning=plain?plain.tone==='warning':Boolean(data?.dashboardStale)&&label==='Showing saved balances';
  document.getElementById('statusPill').classList.toggle('error',error&&!staleWarning);
  document.getElementById('statusPill').classList.toggle('warning',staleWarning);
  document.getElementById('errorText').textContent=error?detail||'There was a problem.':'';
  // A finished save is shown for a few seconds, then the update time returns.
  clearTimeout(statusReturnTimer);if(!plain&&!inchargeView&&!error&&data&&!/ing\b|…|\.\.\./i.test(label))statusReturnTimer=setTimeout(()=>{if(data&&sessionToken)status('Saved balances ready','');},6000);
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
  if(pin&&!pin.hidden&&!modal&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.repeat){if(/^[0-9]$/.test(event.key)){event.preventDefault();pressPinKey(event.key);return;}if(event.key==='Backspace'){event.preventDefault();pressPinKey('Delete');return;}}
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
  if((event.key==='Enter'||event.key===' ')&&event.target.matches('th.sortable,.incharge-work-card')){event.preventDefault();event.target.click();}
});
window.addEventListener('resize',positionHeaderMenu);window.addEventListener('scroll',positionHeaderMenu,true);
function showStaleDataWarning(){if(data?.dashboardStale){if(isInChargeLogin()){refreshInchargeFreshnessNotice();return;}const stamp=data.lastSuccess?` Last full update ${indiaDateTime(data.lastSuccess)}.`:'';status('Showing saved balances',`${data.workflowWritable===true&&!data.financialDataUnavailable?`Balances may be out of date.${stamp} Dates, actions and slips can still be saved.`:`This student list may be out of date.${stamp} Press UPDATE NOW before changing records.`}`,true);}}
function showLoginPaymentDeltaWarning(){if(!loginPaymentDeltaWarning)return;if(!loginRefreshInProgress)finishUpdatePopup('Could not check now','Your saved list is safe. Please try again in a few minutes.');if(isInChargeLogin()){refreshInchargeFreshnessNotice();restorePaymentRefreshButton();return;}status('Payments not updated','Your saved student figures are still available. Press UPDATE NOW to check again.',true);}

function openDeviceCache(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window)){reject(new Error('Device cache unavailable'));return;}const request=indexedDB.open(DATA_CACHE_DB,1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(DATA_CACHE_STORE))request.result.createObjectStore(DATA_CACHE_STORE);};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Could not open device cache'));});}
function readDeviceCache(key=DATA_CACHE_KEY){return openDeviceCache().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction(DATA_CACHE_STORE,'readonly'),request=tx.objectStore(DATA_CACHE_STORE).get(key);request.onsuccess=()=>resolve(request.result?.data?.financialDataUnavailable?null:request.result||null);request.onerror=()=>reject(request.error||new Error('Could not read device cache'));tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||new Error('Could not read device cache'));};}));}
function writeDeviceCache(value,key=DATA_CACHE_KEY){openDeviceCache().then(db=>new Promise(resolve=>{const tx=db.transaction(DATA_CACHE_STORE,'readwrite');tx.objectStore(DATA_CACHE_STORE).put(value,key);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=tx.onabort=()=>{db.close();resolve();};})).catch(()=>{});}
function clearPrivateDeviceCache(){try{for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i)||'';if(key.startsWith('edunidhi_saved_data')||key.startsWith('edunidhi-group-progress-')||key.startsWith('edunidhi-payment-analytics-')||key.startsWith('edunidhi-payment-insights-'))localStorage.removeItem(key);}}catch(error){console.warn('Could not clear every saved finance item from this browser.',error);}try{indexedDB.deleteDatabase(DATA_CACHE_DB);}catch(error){console.warn('Could not request deletion of the saved finance database.',error);}}
function currentAccessGroup(){return safe(sessionStorage.getItem('edunidhi_login_group')||'All Groups');}
// One passcode, and one choice in the group list, covers three groups together.
const COMBINED_GROUP='SSC 1-5 + SSC 6-10 + CBSE 1-10';
function groupMembers(group){return group===COMBINED_GROUP?['SSC 1-5','SSC 6-10','CBSE 1-10']:[group];}
function groupTitle(group){return group===COMBINED_GROUP?'SSC&CBSE 1-10':group;}
function currentAccessGroups(){const group=currentAccessGroup();return group==='All Groups'?null:groupMembers(group);}
function accessGroupHas(group){const allowed=currentAccessGroups();return !allowed||allowed.includes(displayGroup(group));}
function studentMatchesAccessGroup(student,selected){if(!selected||selected==='All')return true;if(isInChargeLogin()&&selected===currentAccessGroup())return accessGroupHas(student.group);return groupMembers(selected).includes(displayGroup(student.group));}
function isInChargeLogin(){return Boolean(sessionStorage.getItem('edunidhi_session'))&&currentAccessGroup()!=='All Groups';}
// Sri Gayatri is run together with a partner, so both names come first there.
function setHeaderTitle(text){const title=document.getElementById('workHeaderTitle');if(!title)return;const partner=isInChargeLogin()&&currentAccessGroup()===ACCOUNTS_GROUP;title.classList.toggle('is-partner',partner);if(!partner){title.textContent=text;return;}const brand=document.createElement('strong'),school=document.createElement('small');brand.textContent='BMRS X JOSHI\u2019S GROUP OF SCHOOLS';school.textContent=text;title.replaceChildren(brand,school);}
function syncManagementGroupSelect(){const select=document.getElementById('managementGroupSelect'),source=document.getElementById('groupFilter');if(!select||!source)return;const value=source.value||'All';select.replaceChildren(...Array.from(source.options,option=>new Option(option.textContent,option.value)));if(!Array.from(select.options).some(option=>option.value===value))select.add(new Option(value==='All'?'All Groups':value,value));select.value=value;}
function updateActiveFilterSummary(){const target=document.getElementById('activeFilterSummary');if(target)target.textContent=[['groupFilter','All Groups'],['feeStatus','All Fee Statuses'],['monthFilter','All Months'],['paidFilter','All Paid Activity'],['permissionFilter','All Students']].map(([id,fallback])=>filterSummaryLabel(id,fallback)).filter((label,index)=>label!==['All Groups','All Fee Statuses','All Months','All Paid Activity','All Students'][index]).join(' · ')||'All students';}
function selectManagementGroup(value){if(isInChargeLogin())return;closeSchoolAccounts();const source=document.getElementById('groupFilter');if(!source||!Array.from(source.options).some(option=>option.value===value))return;reportList=null;resetInchargeMonth();source.value=value;sessionStorage.setItem('edunidhi_selected_group_filter',value);const visible=document.getElementById('groupFilterVisible');if(visible)visible.value=value;filtersApplied=true;pendingLoginGroup='';rowLimit=100;monthGroupFilter='TILL';sortState={key:'dueTillDate',descending:true};sortForWork(document.getElementById('permissionFilter').value);filteredStudents=[];showInchargeMotivation();updateToleranceButton();updateActiveFilterSummary();refreshFilterCounts();renderRows({refreshCounts:false});}
function prepareManagementLoginDefaults(){if(currentAccessGroup()!=='All Groups')return;sessionStorage.setItem('edunidhi_selected_group_filter','All');const group=document.getElementById('groupFilter');if(group)group.value='All';for(const [id,value] of [['feeStatus','ALL'],['monthFilter','All'],['dueFilter','ALL'],['paidFilter','ALL'],['permissionFilter','ALL']]){const field=document.getElementById(id);if(field)field.value=value;}filtersApplied=true;rowLimit=100;updateActiveFilterSummary();}
function applyAccessVisibility(){const authenticated=Boolean(sessionStorage.getItem('edunidhi_session')),inCharge=isInChargeLogin(),menuButton=document.getElementById('headerMenuToggle'),groupField=document.getElementById('groupFilterField'),group=currentAccessGroup(),managementGroup=document.getElementById('managementGroupSelect');document.body.classList.toggle('incharge-mode',inCharge);document.body.classList.toggle('management-mode',authenticated&&!inCharge);if(menuButton)menuButton.hidden=!authenticated||inCharge;if(groupField)groupField.hidden=authenticated;if(managementGroup)managementGroup.hidden=!authenticated||inCharge;['filterButton','howToButton','scheduleButton','myGroupDataButton'].forEach(id=>{const button=document.getElementById(id);if(button)button.hidden=inCharge;});['sendBoldButton','loginAuditButton','paymentAnalyticsButton','financeButton','moneyButton','readMeButton'].forEach(id=>{const button=document.getElementById(id);if(button)button.hidden=!authenticated||inCharge;});const update=document.getElementById('update'),logout=document.getElementById('logoutButton'),adminLogout=document.getElementById('adminLogoutButton'),work=document.getElementById('inchargeWork'),heading=document.getElementById('inchargeWorkHeading'),headerTitle=document.getElementById('workHeaderTitle');if(update){update.hidden=!authenticated;update.textContent='↻';update.setAttribute('aria-label',inCharge?'Update my school group data':'Update SchoolKnot data now');}if(logout)logout.hidden=!authenticated||!inCharge;const staffReadMe=document.getElementById('staffReadMe');if(staffReadMe)staffReadMe.hidden=!authenticated||!inCharge;if(adminLogout)adminLogout.hidden=!authenticated||inCharge;if(work)work.hidden=!authenticated;if(heading)heading.hidden=authenticated;if(headerTitle){headerTitle.hidden=!authenticated;setHeaderTitle(groupTitle(inCharge?group:document.getElementById('groupFilter')?.value==='All'?'All Groups':document.getElementById('groupFilter')?.value||'All Groups'));}if(inCharge){const source=document.getElementById('groupFilter'),visible=document.getElementById('groupFilterVisible');if(source)source.value=group;if(visible){if(!Array.from(visible.options).some(option=>option.value===group))visible.replaceChildren(new Option(groupTitle(group),group));visible.value=group;}}syncManagementGroupSelect();}
function scopedDashboardCacheKey(){return `${DATA_CACHE_KEY}:${currentAccessGroup()}`;}
function scopedDashboardStorageKey(){return `edunidhi_saved_data_v2_${currentAccessGroup().replace(/[^A-Za-z0-9_-]/g,'_')}`;}
function readLegacyDashboardCache(){const group=currentAccessGroup(),keys=[scopedDashboardStorageKey(),...(group==='All Groups'?['edunidhi_saved_data_v1','edunidhi_saved_data']:[])],candidates=keys.flatMap(key=>[localStorage.getItem(key),sessionStorage.getItem(key)]).map(value=>{try{return JSON.parse(value||'null');}catch(ignored){return null;}}).filter(value=>value?.data&&!value.data.financialDataUnavailable&&dashboardMatchesAccessGroup(value.data));return candidates.sort((a,b)=>Number(b.savedAt||0)-Number(a.savedAt||0))[0]||null;}
function dashboardMatchesAccessGroup(snapshot){const expected=currentAccessGroup(),allowed=currentAccessGroups();if(expected==='All Groups')return true;if(!snapshot||snapshot.accessGroup!==expected||!Array.isArray(snapshot.groupNames))return false;const names=Object.keys(snapshot.groups||{});return snapshot.groupNames.length===allowed.length&&allowed.every(name=>snapshot.groupNames.includes(name)&&names.includes(name))&&names.length===allowed.length;}
// A limited list must never replace the complete copy saved on this device.
function cacheCurrentData(){if(!data||data.financialDataUnavailable)return;writeDeviceCache({savedAt:Date.now(),data},scopedDashboardCacheKey());}

const revisionCheckedWorkflowWrites=new Set(['savePermission','reviewPartialPayment','saveTemporaryAuthorization','revokeTemporaryAuthorization','saveActionState','saveWorkIssue']);
function workflowWriteMatchesDashboard(action,payload,student){if(!student)return false;const normIdentity=value=>String(value??'').trim().toUpperCase().replace(/\s+/g,' ');if(!normIdentity(payload?.group)||normIdentity(payload.group)!==normIdentity(student.group)||String(payload?.admission??'').trim()!==String(student.admission??'').trim())return false;if(action==='savePermission')return String(student.permissionDate||'').slice(0,10)===String(payload.date||'');if(action==='reviewPartialPayment')return String(student.partialPaymentReviewDate||'').slice(0,10)===String(payload.date||'')&&!student.partialPaymentReviewPending;if(action==='saveTemporaryAuthorization'){const item=student.temporaryAuthorizations?.[payload.type];return Boolean(item&&!item.revokedAt&&String(item.expiresOn||'').slice(0,10)===String(payload.date||''));}if(action==='revokeTemporaryAuthorization'){const item=student.temporaryAuthorizations?.[payload.type];return Boolean(item?.revokedAt||student[payload.type==='MUST_HOLD_CARD'?'cardHoldAuthorization':'oneDayPermissionAuthorization']?.revokedAt);}if(action==='saveActionState')return payload.state==='CARD_ISSUED'?String(student.cardStatus||'').toUpperCase()==='ISSUED':payload.state==='CARD_COLLECTED'?String(student.cardStatus||'').toUpperCase()==='COLLECTED':String(student.manualActionState||'').toUpperCase()===String(payload.state||'').toUpperCase();if(action==='saveWorkIssue'){if(payload.paymentKey)return payload.workType==='CARD'?String(student.cardStatus||'').toUpperCase()==='ISSUED'||workTaskSavedKey(student,payload.workType)===String(payload.paymentKey):workTaskSavedKey(student,payload.workType)===String(payload.paymentKey);return !workTaskSavedKey(student,payload.workType);}return false;}
// Apps Script redirects an iframe POST through a nested googleusercontent
// response frame. Its trusted postMessage source is therefore not always the
// outer named iframe. Bind the response to the trusted Google origin and the
// per-request 128-bit ID instead of rejecting the valid nested-frame reply.
function receiveApiPostResult(event){let host='';try{host=new URL(event.origin).hostname.toLowerCase();}catch(e){return;}if(host!=='script.google.com'&&!/(?:^|[-.])script\.googleusercontent\.com$/.test(host))return;const message=event.data;if(!message||message.type!=='edunidhi-api-result'||typeof message.requestId!=='string')return;const pending=apiPostPending.get(message.requestId);if(pending&&message.result&&typeof message.result==='object')pending.finish(null,message.result);}
window.addEventListener('message',receiveApiPostResult);
function callApiPost(action,extraParams={},attempt=0){
  const bytes=crypto.getRandomValues(new Uint8Array(16)),requestId=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
  const frame=document.createElement('iframe'),form=document.createElement('form');frame.name=`edunidhi-api-${requestId}`;frame.title='Edunidhi secure response';frame.hidden=true;frame.referrerPolicy='no-referrer';form.method='POST';form.action=SCRIPT_URL;form.target=frame.name;form.hidden=true;
  const payload={api:action,token:sessionToken,...extraParams};
  [['action','websiteApi'],['requestId',requestId],['payload',JSON.stringify(payload)]].forEach(([name,value])=>{const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);form.append(input);});
  // The saved roster can require a cold Apps Script/Sheets read. A 12–15s
  // client timeout made a still-running dashboard request look like missing
  // saved data and immediately launched a duplicate plain-data request.
  const timeoutMs=action==='liveChanges'?12000:action==='messageCheck'?30000:action==='dashboardVersion'||action==='groupProgress'?8000:action==='status'?12000:action==='dashboard'||action==='data'?45000:action==='paymentDelta'?35000:action==='rebuildDashboard'?120000:90000;
  return new Promise((resolve,reject)=>{let settled=false;const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);apiPostPending.delete(requestId);form.remove();frame.remove();error?reject(error):resolve(value);};apiPostPending.set(requestId,{finish,frame});const timer=setTimeout(()=>{const error=new Error('The Google Sheet is taking longer than usual to respond.');error.code='API_RESPONSE_TIMEOUT';error.outcomeUnknown=true;error.retryable=true;finish(error);},timeoutMs);document.body.append(frame,form);try{form.submit();}catch(error){error.code=error.code||'API_POST_SUBMIT_FAILED';error.outcomeUnknown=true;error.retryable=true;finish(error);}}).catch(error=>{if(error.retryable&&(action==='data'||action==='status')&&attempt<(action==='data'?1:2))return new Promise(resolve=>setTimeout(resolve,700*(attempt+1))).then(()=>callApiPost(action,extraParams,attempt+1));throw error;});
}
// The page's own saves, by student. Another device's work on other students
// must stay visible as "not loaded yet", so the page-wide number only moves on
// when nothing was missed; the student just saved uses the number kept here.
const savedStudentRevisions=new Map(),studentWriteQueue=new Map();
function studentRevisionKey(item){return `${String(item?.group||'').trim().toUpperCase()}|${String(item?.admission||'').trim().toUpperCase()}`;}
function advanceWorkflowRevision(value){const revision=Number(value),current=Number(data?.workflowRevision);if(!data||!Number.isSafeInteger(revision))return;if(!Number.isSafeInteger(current)||revision===current+1)data.workflowRevision=revision;}
function noteStudentRevision(item,value){const revision=Number(value),key=studentRevisionKey(item);if(Number.isSafeInteger(revision))savedStudentRevisions.set(key,Math.max(revision,savedStudentRevisions.get(key)||0));}
function callApi(action,extraParams={},attempt=0){
  if(revisionCheckedWorkflowWrites.has(action)&&extraParams.expectedWorkflowRevision===undefined&&Number.isSafeInteger(Number(data?.workflowRevision))){
    // Two quick taps on one student go one after the other, so the second one
    // is not mistaken for somebody else's change.
    const key=studentRevisionKey(extraParams),send=()=>callApiPost(action,{...extraParams,expectedWorkflowRevision:String(Math.max(Number(data.workflowRevision),savedStudentRevisions.get(key)||0))},attempt).then(result=>{if(result?.ok)noteStudentRevision(extraParams,result.data?.workflowRevision);return result;}),waiting=studentWriteQueue.get(key),request=waiting?waiting.then(send,send):send();
    studentWriteQueue.set(key,request);const clear=()=>{if(studentWriteQueue.get(key)===request)studentWriteQueue.delete(key);};request.then(clear,clear);return request;
  }
  if(action!=='warm')return callApiPost(action,extraParams,attempt);
  return new Promise((resolve,reject)=>{
    const number=++callbackNumber,callbackName=`cb${number}`,callbackPath=`__edunidhiJsonp.${callbackName}`;
    const script=document.createElement('script');let settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);delete window.__edunidhiJsonp[callbackName];script.remove();error?reject(error):resolve(value);};
    window.__edunidhiJsonp[callbackName]=result=>finish(null,result);
    script.referrerPolicy='no-referrer';
    script.onerror=()=>{const error=new Error('Private data service did not respond.');error.retryable=true;finish(error);};
    const query=new URLSearchParams({api:action,callback:callbackPath,...extraParams,_:String(Date.now())});
    script.src=`${SCRIPT_URL}?${query.toString()}`;
    // A page read must fail promptly and leave the saved copy usable. The
    // 3-minute legacy timeout made a cold/unsupported browser look hung; cloud
    // extraction status keeps its longer window because a run can take time.
    const timeoutMs=action==='warm'?8000:action==='dashboardVersion'||action==='groupProgress'?8000:action==='status'?12000:action==='dashboard'||action==='data'?45000:action==='paymentDelta'?35000:action==='rebuildDashboard'?120000:90000;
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
  if(Boolean(version.dashboardStale)!==Boolean(data.dashboardStale)||Boolean(version.financialDataUnavailable)!==Boolean(data.financialDataUnavailable))return true;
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

// An older saved copy can be served after the server's base revision moved on.
// Start from the lower one so no saved staff change is skipped.
function dashboardWorkflowBase(result,dashboard){const known=[result?.workflowRevision,dashboard?.workflowRevision].filter(value=>value!==undefined&&value!==null&&Number.isFinite(Number(value))).map(Number);return known.length?Math.min(...known):0;}
async function reconcileDashboardWorkflowChanges(dashboard,baseRevision,targetRevision){
  let appliedRevision=Number(baseRevision||0);
  try{
    let target=Number(targetRevision);
    if(!Number.isFinite(target)){const latest=await callApi('dashboardVersion');if(!latest?.ok)return appliedRevision;target=Number(latest.data?.workflowRevision||0);}
    if(target<=appliedRevision)return appliedRevision;
    const delta=await callApi('workflowChanges',{since:String(appliedRevision)});
    if(delta?.ok&&delta.data&&!delta.data.reset){const applied=applyWorkflowChangesToDashboard(dashboard,delta.data.changes||[]);if(applied.unresolved){dashboard.workflowSyncWarning=`${applied.unresolved} recent staff change${applied.unresolved===1?'':'s'} could not be matched to this student list. The update is still waiting to sync; refresh the list or ask an administrator to resolve the student record.`;}else{delete dashboard.workflowSyncWarning;appliedRevision=Number(delta.data.to??target);}}
  }catch(error){console.warn(`[Edunidhi ${APP_BUILD}] could not sync saved staff changes yet`,error);}
  return appliedRevision;
}

async function fetchDashboardData({force=false,generation=dataRequestGeneration}={}){
  // A stale local copy must always re-read the server dashboard, even when its
  // lightweight revision matches. Otherwise a successful payment check with no
  // new receipts could leave this tab read-only forever.
  if(!force&&data?.dashboardRevision&&!data?.dashboardStale&&!data?.financialDataUnavailable){
    let version=null;try{version=await callApi('dashboardVersion');}catch(error){console.warn(`[Edunidhi ${APP_BUILD}] dashboard version check failed; trying the saved roster endpoint`,error);}if(generation!==dataRequestGeneration)return {ok:false,stale:true};
    if(version?.ok&&version.data?.revision){
      const targetWorkflowRevision=Number(version.data.workflowRevision||0),localWorkflowRevision=Number(data.workflowRevision||0);
      let appliedWorkflowChanges=false;
      if(targetWorkflowRevision>localWorkflowRevision){
        const delta=await callApi('workflowChanges',{since:String(localWorkflowRevision)});if(generation!==dataRequestGeneration)return {ok:false,stale:true};
        if(delta?.ok&&delta.data){
          if(delta.data.reset)return fetchDashboardData({force:true,generation});
          const changes=delta.data.changes||[],applied=applyWorkflowChangesToDashboard(data,changes);
          if(applied.unresolved){data.workflowSyncWarning=`${applied.unresolved} recent staff change${applied.unresolved===1?'':'s'} could not be matched to this student list. The update is still waiting to sync; refresh the list or ask an administrator to resolve the student record.`;}
          else{delete data.workflowSyncWarning;appliedWorkflowChanges=true;data.workflowRevision=Number(delta.data.to??targetWorkflowRevision);}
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
  const loadPlainDashboard=async()=>{const plain=await callApi('data');if(generation!==dataRequestGeneration)return {ok:false,stale:true};if(plain?.ok){if(!dashboardMatchesAccessGroup(plain.data))return {ok:false,error:'The saved dashboard does not match this passcode\'s school group. Sign in again.'};plain.data.workflowWritable=plain.workflowWritable===true;plain.data.ktsFeesTill=plain.ktsFeesTill||null;plain.data.permissionRequests=plain.permissionRequests||[];plain.workflowRevision=await reconcileDashboardWorkflowChanges(plain.data,dashboardWorkflowBase(plain,plain.data),plain.latestWorkflowRevision);if(generation!==dataRequestGeneration)return {ok:false,stale:true};}return plain;};
  let result;
  try{result=await callApi('dashboard');}catch(error){if(generation!==dataRequestGeneration)return {ok:false,stale:true};try{return await loadPlainDashboard();}catch(ignored){throw error;}}if(generation!==dataRequestGeneration)return {ok:false,stale:true};
  if(result?.ok&&result.encoding==='gzip-base64'&&typeof result.payload==='string'){
    try{
      if(typeof DecompressionStream==='undefined')return await loadPlainDashboard();
      const binary=atob(result.payload),bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const text=await new Response(stream).text();
      const dashboard=JSON.parse(text);
      if(!dashboardMatchesAccessGroup(dashboard))throw new Error('The saved dashboard does not match this passcode\'s school group. Sign in again.');
      dashboard.workflowWritable=result.workflowWritable===true;if(Date.parse(result.lastPaymentCheck||'')>(Date.parse(dashboard.lastPaymentCheck||'')||0))dashboard.lastPaymentCheck=result.lastPaymentCheck;dashboard.ktsFeesTill=result.ktsFeesTill||null;dashboard.permissionRequests=result.permissionRequests||[];const workflowRevision=await reconcileDashboardWorkflowChanges(dashboard,dashboardWorkflowBase(result,dashboard),result.latestWorkflowRevision);if(generation!==dataRequestGeneration)return {ok:false,stale:true};
      return {ok:true,data:dashboard,revision:result.revision||'',workflowRevision};
    }catch(error){if(String(error?.message||'').includes('does not match this passcode')||String(error?.message||'').toLowerCase().includes('session expired'))throw error;return await loadPlainDashboard();}
  }
  // A failed compressed response should not force staff to run a full update.
  if(!result?.ok){const message=String(result?.error||'').toLowerCase();if(message.includes('session expired')||message.includes('does not match this passcode'))return result;return await loadPlainDashboard();}
  return {ok:false,error:'The saved dashboard response was incomplete.'};
}

function applyWorkflowChangesToDashboard(dashboard,changes){
  let appliedCount=0,unresolved=0;const byIdentity=new Map(),byAdmission=new Map();Object.entries(dashboard?.groups||{}).forEach(([groupName,group])=>{if(!Array.isArray(group))return;group.forEach(student=>{if(!student||typeof student!=='object'||!String(student.admission||'').trim())return;const groupKey=String(student.group||groupName).trim().toUpperCase(),admission=String(student.admission).trim(),identity=`${groupKey}|${admission}`;byIdentity.set(identity,student);const matches=byAdmission.get(admission)||[];matches.push(student);byAdmission.set(admission,matches);});});
  (Array.isArray(changes)?changes:[]).forEach(change=>{
    if(!change||typeof change!=='object')return;
    if(change.type==='permissionRequest'){keepPermissionRequest(dashboard,change.request);appliedCount++;return;}
    if(change.type==='permissionBulk'){const items=(Array.isArray(change.items)?change.items:[]).filter(item=>item&&typeof item==='object').map(item=>({...item,type:'permission'}));if(items.length){const result=applyWorkflowChangesToDashboard(dashboard,items);appliedCount+=result.applied;unresolved+=result.unresolved;}return;}
    if(change.type==='actionBulk'){const items=(Array.isArray(change.items)?change.items:[]).map(item=>({type:'actionState',group:change.group,admission:item.admission,state:change.state,updatedAt:change.updatedAt}));if(items.length){const result=applyWorkflowChangesToDashboard(dashboard,items);appliedCount+=result.applied;unresolved+=result.unresolved;}return;}
    if(change.type==='oneDayBulk'){const items=(Array.isArray(change.items)?change.items:[]).map(item=>({type:'temporaryAuthorization',group:change.group,admission:item.admission,updatedAt:change.updatedAt,authorization:{type:'ONE_DAY_PERMISSION',expiresOn:change.date,originalAction:item.originalAction,eventKey:item.eventKey,createdAt:change.updatedAt,updatedAt:change.updatedAt,revokedAt:'',commitmentConfirmed:true}}));if(items.length){const result=applyWorkflowChangesToDashboard(dashboard,items);appliedCount+=result.applied;unresolved+=result.unresolved;}return;}
    const admission=String(change.admission||'').trim(),group=String(change.group||'').trim().toUpperCase(),matches=byAdmission.get(admission)||[],student=group?byIdentity.get(`${group}|${admission}`):matches.length===1?matches[0]:null;if(!student){unresolved++;return;}appliedCount++;
    if(change?.type==='actionState'){// A card change also carries the old STOP/SEND value; it is not a new choice.
      if(Object.hasOwn(change,'cardStatus')){student.cardStatus=change.cardStatus||'';student.cardStatusUpdatedAt=change.updatedAt||'';if(student.manualActionState==='CARD_ISSUED'&&student.cardStatus!=='ISSUED')student.manualActionState='STOP';}else{student.manualActionState=change.state;student.manualActionUpdatedAt=change.updatedAt||'';}invalidateStudentMetrics(student);return;}
    if(change?.type==='temporaryAuthorization'){student.temporaryAuthorizations=student.temporaryAuthorizations||{};student.temporaryAuthorizations[change.authorization?.type]=change.authorization;student.cardHoldAuthorization=student.temporaryAuthorizations.MUST_HOLD_CARD||null;student.oneDayPermissionAuthorization=student.temporaryAuthorizations.ONE_DAY_PERMISSION||null;if(change.authorization?.type==='ONE_DAY_PERMISSION'){student.messageTasks=Array.isArray(student.messageTasks)?student.messageTasks:[];if(!student.messageTasks.some(task=>task.eventKey===change.authorization.eventKey)){student.messageTasks.push({category:'PERMISSION_GIVEN_TODAY',eventKey:change.authorization.eventKey,status:'PENDING',createdAt:change.updatedAt,messageType:'ONE_DAY_COMMITMENT',commitmentDate:change.authorization.expiresOn});}}invalidateStudentMetrics(student);return;}
    if(change?.type==='temporaryAuthorizationRevoked'){student.temporaryAuthorizations=student.temporaryAuthorizations||{};const current=student.temporaryAuthorizations[change.authorizationType];if(current&&current.eventKey===change.eventKey)current.revokedAt=change.revokedAt||new Date().toISOString();student.cardHoldAuthorization=student.temporaryAuthorizations.MUST_HOLD_CARD||null;student.oneDayPermissionAuthorization=student.temporaryAuthorizations.ONE_DAY_PERMISSION||null;student.messageTasks=(student.messageTasks||[]).filter(task=>task.eventKey!==change.eventKey);invalidateStudentMetrics(student);return;}
    if(change?.type==='partialPaymentReviewed'){student.permissionDate=change.permissionDate||student.permissionDate;student.permissionDateSource='INDIVIDUAL';student.permissionDateUpdatedAt=change.updatedAt||student.permissionDateUpdatedAt;// A date given for an earlier payment does not answer a newer one.
      if(!change.paymentKey||!student.partialPaymentEventKey||change.paymentKey===student.partialPaymentEventKey){student.partialPaymentReviewDate=change.permissionDate||'';student.partialPaymentReviewPending=false;}invalidateStudentMetrics(student);return;}
    if(change?.type==='workIssued'){
      if(change.workType==='CARD'){student.cardWorkIssuedPaymentKey=change.paymentKey;student.cardStatus=change.cardStatus||'ISSUED';student.cardStatusUpdatedAt=change.issuedAt||'';}
      else if(change.workType==='MESSAGE'){student.expiringTomorrowMessageKey=change.paymentKey;student.expiringTomorrowMessageSentAt=change.issuedAt||'';}
      else if(change.workType==='GIVEN_MESSAGE'){student.permissionGivenTodayMessageKey=change.paymentKey;student.permissionGivenTodayMessageSentAt=change.issuedAt||'';}
      else if(change.workType==='SLIP_COLLECTED')student.slipCollectedKey=change.paymentKey;
      else if(change.workType==='DIARY_WRITTEN'){student.diaryWrittenKey=change.paymentKey;student.diaryWrittenAt=change.issuedAt||'';}
      else if(change.workType==='SLIP_MESSAGE'){student.slipCollectedMessageKey=change.paymentKey;student.slipCollectedMessageSentAt=change.issuedAt||'';}
      else if(change.workType==='PERMISSION_MESSAGE')student.permissionSlipMessageKey=change.paymentKey;
      else if(change.workType==='PARTIAL_PAYMENT_MESSAGE'){student.partialPaymentMessageKey=change.paymentKey;student.partialPaymentMessageSentAt=change.issuedAt||'';}
      if(['MESSAGE','GIVEN_MESSAGE','SLIP_MESSAGE','PARTIAL_PAYMENT_MESSAGE'].includes(change.workType)){const kind=change.workType==='PARTIAL_PAYMENT_MESSAGE'?'PARTIAL':change.workType==='GIVEN_MESSAGE'?'GIVEN':'EXPIRY',parts=String(change.paymentKey||'').split('|');student.messageTasks=(student.messageTasks||[]).map(task=>{const taskParts=String(task.eventKey||'').split('|'),keyMatches=task.eventKey===change.paymentKey||(kind==='EXPIRY'&&taskParts[1]===change.paymentKey)||(kind==='GIVEN'&&change.paymentKey===`GIVEN_MESSAGE|${taskParts[1]}|${taskParts.slice(2).join('|')}`);return keyMatches&&String(task.id||'').split('|').slice(2,3)[0]===kind?{...task,status:'SENT',sentAt:change.issuedAt||''}:task;});}
      else if(change.workType==='PERMISSION'){student.permissionWorkIssuedPaymentKey=change.paymentKey;student.permissionWorkIssuedAt=change.issuedAt||'';}invalidateStudentMetrics(student);return;
    }
    if(change?.type==='workCleared'){
      if(change.workType==='CARD'){student.cardWorkIssuedPaymentKey='';student.cardStatus='';student.cardStatusUpdatedAt=change.updatedAt||'';if(student.manualActionState==='CARD_ISSUED')student.manualActionState='STOP';}
      else if(change.workType==='MESSAGE'){student.expiringTomorrowMessageKey='';student.expiringTomorrowMessageSentAt='';}
      else if(change.workType==='GIVEN_MESSAGE'){student.permissionGivenTodayMessageKey='';student.permissionGivenTodayMessageSentAt='';}
      else if(change.workType==='SLIP_COLLECTED')student.slipCollectedKey='';
      else if(change.workType==='DIARY_WRITTEN'){student.diaryWrittenKey='';student.diaryWrittenAt='';}
      else if(change.workType==='SLIP_MESSAGE'){student.slipCollectedMessageKey='';student.slipCollectedMessageSentAt='';}
      else if(change.workType==='PERMISSION_MESSAGE')student.permissionSlipMessageKey='';
      else if(change.workType==='PARTIAL_PAYMENT_MESSAGE'){student.partialPaymentMessageKey='';student.partialPaymentMessageSentAt='';}
      else{student.permissionWorkIssuedPaymentKey='';student.permissionWorkIssuedAt='';}invalidateStudentMetrics(student);return;
    }
    if(change?.type!=='permission')return;
    const date=String(change.permissionDate||''),previousDate=String(change.previousDate||''),previousSource=String(student.permissionDateSource||'').toUpperCase(),source=String(change.source||'MANUAL').toUpperCase();
    student.permissionRecordConflict=false;student.permissionDate=date;
    student.permissionDateSource=source;
    student.permissionDateUpdatedAt=change.updatedAt||student.permissionDateUpdatedAt||'';
    if((previousDate!==date||['BULK','MANUAL_BULK'].includes(previousSource))&&!['BULK','MANUAL_BULK'].includes(source)){student.permissionHistory=Array.isArray(student.permissionHistory)?student.permissionHistory:[];if(!student.permissionHistory.some(item=>String(item.changedAt||'')===String(change.updatedAt||'')&&String(item.permissionDate||'')===date))student.permissionHistory.push({changedAt:change.updatedAt||'',previousDate,permissionDate:date,source});}
    delete student.permissionWorkNoPaymentKey;
    invalidateStudentMetrics(student);
  });
  return {applied:appliedCount,unresolved};
}

function renderPin(){
  const root=document.getElementById('pinDots');root.replaceChildren();
  for(let i=0;i<PIN_LENGTH;i++){const dot=document.createElement('span');dot.className='pin-dot'+(i<pinDigits.length?' filled':'')+(i===pinDigits.length?' active':'');root.append(dot);}
}

// The fourth digit signs in by itself, from the screen keys or the keyboard.
const PIN_LENGTH=4;
function pressPinKey(value){
  if(loginSubmitting)return;
  if(value==='Clear')pinDigits='';else if(value==='Delete')pinDigits=pinDigits.slice(0,-1);else if(pinDigits.length<PIN_LENGTH)pinDigits+=String(value);
  document.getElementById('pinError').textContent='';renderPin();
  if(pinDigits.length===PIN_LENGTH)unlockWebsite();
}
function buildPinKeypad(){
  const root=document.getElementById('pinKeypad');
  [1,2,3,4,5,6,7,8,9,'Clear',0,'Delete'].forEach(value=>{
    const button=document.createElement('button');button.type='button';button.textContent=String(value);
    if(value==='Clear'||value==='Delete')button.className='subtle';
    button.onclick=()=>pressPinKey(value);
    root.append(button);
  });renderPin();
}

function unlockWebsite(){
  if(pinDigits.length!==PIN_LENGTH||loginSubmitting)return;loginSubmitting=true;
  document.getElementById('pinError').textContent='Checking passcode securely...';
  authChallenge=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  document.getElementById('loginPin').value=pinDigits;document.getElementById('loginChallenge').value=authChallenge;document.getElementById('pinForm').submit();
  clearTimeout(authTimer);authTimer=setTimeout(()=>{if(authChallenge){authChallenge='';loginSubmitting=false;pinDigits='';renderPin();document.getElementById('pinError').textContent='Sign-in took too long. Enter the passcode again.';}},60000);
}

function receiveAuthResult(event){
  let host='';try{host=new URL(event.origin).hostname.toLowerCase();}catch(e){return;}
  // HtmlService uses generated hosts like n-<id>-script.googleusercontent.com.
  if(host!=='script.google.com'&&!/(?:^|[-.])script\.googleusercontent\.com$/.test(host))return;
  const result=event.data;
  if(!result||result.type!=='edunidhi-auth-result'||!authChallenge||result.challenge!==authChallenge)return;
  authChallenge='';clearTimeout(authTimer);loginSubmitting=false;document.getElementById('loginPin').value='';document.getElementById('loginChallenge').value='';
  if(!result.ok){pinDigits='';renderPin();document.getElementById('pinError').textContent=safe(result.error||'That passcode was not accepted.');return;}
  spentBreak=true;
  if(result.group===ACCOUNTS_LOGIN){openDesk(safe(result.token),Date.now()+Math.max(1,Math.min(Number(result.expiresIn)||43200,43200))*1000);return;}
  loginPaymentDeltaStarted=false;loginPaymentDeltaBusyRetries=0;clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;staleDashboardRetryCount=0;clearTimeout(staleDashboardRetryTimer);staleDashboardRetryTimer=null;
  sessionToken=safe(result.token);loginBootstrapRefreshAttempted=false;initialDashboardRetryCount=0;sessionStorage.setItem('edunidhi_session',sessionToken);
  const accessGroup=safe(result.group||'All Groups'),previousGroup=safe(data?.accessGroup||currentAccessGroup());
  if(previousGroup!==accessGroup){data=null;reportList=null;filteredStudents=[];filtersApplied=false;monthGroupFilter='TILL';document.getElementById('studentRows').replaceChildren();}
  sessionStorage.setItem('edunidhi_login_group',accessGroup);pendingLoginGroup=accessGroup;if(accessGroup!=='All Groups'){filtersApplied=false;rowLimit=100;}else prepareManagementLoginDefaults();applyAccessVisibility();
  const expiresIn=Math.max(1,Math.min(Number(result.expiresIn)||43200,43200));
  const expiresAt=Date.now()+expiresIn*1000;sessionStorage.setItem('edunidhi_session_expires_at',String(expiresAt));scheduleSessionLock(expiresAt);
  pinDigits='';renderPin();document.getElementById('pinError').textContent='';document.getElementById('pinOverlay').hidden=true;document.getElementById('loginAuditButton').disabled=false;document.getElementById('paymentAnalyticsButton').disabled=false;showLoginStatsPreview();loadData();
}
window.addEventListener('message',receiveAuthResult);

function lockWebsite(message=''){
  if(deskToken){closeDesk(message);return;}
  const tokenToRevoke=sessionToken||sessionStorage.getItem('edunidhi_session')||'';const spent=timeSpentToSend()[0];if(tokenToRevoke)callApi('logout',spent?.payload||{}).then(result=>{if(result?.spentSaved)spent.saved();}).catch(()=>{});document.getElementById('idleModal').hidden=true;
  clearTimeout(sessionTimer);sessionTimer=null;
  clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;paymentDashboardRefreshPending=false;dashboardVersionVerificationAfterPayment=false;loginStatsAwaitingDashboard=false;
  clearInterval(backgroundRefreshTimer);backgroundRefreshTimer=null;backgroundRefreshInFlight=false;
  sessionStorage.removeItem('edunidhi_session');sessionStorage.removeItem('edunidhi_session_expires_at');
  sessionStorage.removeItem('edunidhi_login_group');pendingLoginGroup='';
  dataRequestGeneration++;activeLedgerAdmission='';data=null;inchargeGroupProgress=null;factReport=null;factReportKey='';analyticsCohort='Overall';clearPrivateDeviceCache();
  closeHeaderMenu();applyAccessVisibility();
  // The server token is revoked above; private rows and browser caches are
  // discarded here so another school session cannot reuse this device's data.
  closeSchoolAccounts(true);
  sessionToken='';pinDigits='';renderPin();
  document.getElementById('studentRows').replaceChildren();
  document.getElementById('ledgerList').replaceChildren();document.querySelectorAll('.modal').forEach(modal=>{modal.hidden=true;});
  document.getElementById('loginAuditModal').hidden=true;
  document.getElementById('lastUpdated').textContent='Not available while locked';
  document.getElementById('pinOverlay').hidden=false;document.getElementById('pinError').textContent=message;document.getElementById('loginAuditButton').disabled=true;document.getElementById('paymentAnalyticsButton').disabled=true;financeReport=null;closeFinance();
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

function consumePendingPaymentDashboardRefresh(){if(loginDashboardLoadsInFlight!==0||!paymentDashboardRefreshPending)return false;paymentDashboardRefreshPending=false;if(!sessionToken)return false;dashboardVersionVerificationAfterPayment=true;loadData();return true;}
function finishDashboardLoad(generation,loadStartedAt,{force=false}={}){
  loginDashboardLoadsInFlight++;
  fetchDashboardData({force,generation}).then(result=>{
    if(generation!==dataRequestGeneration)return;
    if(!result.ok)throw new Error(result.error||'Could not read saved dues.');
    const recoveringStaleDashboard=staleDashboardRetryCount>0;
    // A stale response is still a usable last-verified roster. Render it now
    // and let the incremental payment check / one-minute cache worker continue
    // in the background. Starting a full dashboard rebuild from every login
    // made staff wait minutes and caused duplicate rebuilds across devices.
      if(result.unchanged&&data&&!dashboardMatchesAccessGroup(data)){data=null;loadData();return;}
      if(result.unchanged&&data){
      data.dashboardRevision=result.revision;data.workflowRevision=Number(result.workflowRevision??data.workflowRevision??0);data.dashboardStale=false;data.dashboardWarning='';if(result.lastSuccess)data.lastSuccess=result.lastSuccess;if(result.lastPaymentCheck)data.lastPaymentCheck=result.lastPaymentCheck;
      cacheCurrentData();renderData({deferCounts:true});if(!isInChargeLogin())renderUpdateMotivationStats();loginStatsLoaded=true;renderLoginPreviewStat();if(loginStatsAwaitingDashboard){loginStatsAwaitingDashboard=false;loginStatsPaymentCheckDone=true;}finishLoginRefreshIfVerified();refreshInchargeFreshnessNotice();hideInchargeUpdateOverlay();document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);status('Saved figures ready','No student-list reload was needed.');showStaleDataWarning();showLoginPaymentDeltaWarning();if(data.dashboardStale)refreshInchargeFreshnessNotice();const skipPaymentCheck=dashboardVersionVerificationAfterPayment;dashboardVersionVerificationAfterPayment=false;if(!skipPaymentCheck)startLoginPaymentDelta();return;
    }
    if(!dashboardMatchesAccessGroup(result.data))throw new Error("The saved dashboard does not match this passcode\'s school group. Sign in again.");
    if(result.data&&!result.data.dashboardStale){staleDashboardRetryCount=0;clearTimeout(staleDashboardRetryTimer);staleDashboardRetryTimer=null;}keepStudentsBeingSaved(result.data);data=result.data||{};data.dashboardRevision=result.revision||data.dashboardRevision||'';data.workflowRevision=Number(result.workflowRevision??data.workflowRevision??0);cacheCurrentData();renderData({deferCounts:true});if(!isInChargeLogin())renderUpdateMotivationStats();loginStatsLoaded=true;renderLoginPreviewStat();finishLoginRefreshIfVerified();if(data.dashboardStale)scheduleStaleDashboardRetry();const skipPaymentCheck=dashboardVersionVerificationAfterPayment||recoveringStaleDashboard;dashboardVersionVerificationAfterPayment=false;if(!skipPaymentCheck)startLoginPaymentDelta();
    const updated=data.lastSuccess?indiaDateTime(data.lastSuccess):'previously saved';
    status('Saved figures ready',`Last updated ${updated}.`);showStaleDataWarning();showLoginPaymentDeltaWarning();if(loginStatsAwaitingDashboard){loginStatsAwaitingDashboard=false;loginStatsPaymentCheckDone=true;}hideInchargeUpdateOverlay();refreshInchargeFreshnessNotice();document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);if(data.dashboardStale)refreshInchargeFreshnessNotice();
    document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';
  }).catch(error=>{if(generation!==dataRequestGeneration)return;dashboardVersionVerificationAfterPayment=false;const message=safe(error&&error.message||error).toLowerCase(),retryable=message.includes('taking longer')||message.includes('did not respond');if(isInChargeLogin()&&!data&&retryable&&initialDashboardRetryCount<1){initialDashboardRetryCount++;const notice=document.getElementById('inchargeSimpleNotice');if(notice)setInchargeFreshnessNotice('Loading students…',{state:'updating'});const rows=document.getElementById('studentRows');if(rows)rows.innerHTML='<tr><td colspan="5" class="empty">Loading students... Please wait.</td></tr>';initialDashboardRetryTimer=setTimeout(()=>{if(generation!==dataRequestGeneration)return;const nextGeneration=++dataRequestGeneration;finishDashboardLoad(nextGeneration,performance.now());},1200*initialDashboardRetryCount);return;}recoverSavedData(error);if(data?.dashboardStale)scheduleStaleDashboardRetry();}).finally(()=>{loginDashboardLoadsInFlight=Math.max(0,loginDashboardLoadsInFlight-1);consumePendingPaymentDashboardRefresh();});
}
function loadData({refresh=false}={}){
  const generation=++dataRequestGeneration,loadStartedAt=performance.now();
  clearTimeout(initialDashboardRetryTimer);initialDashboardRetryTimer=null;
  if(refresh&&!data)initialDashboardRetryCount=0;
  // In-charge staff must be able to trigger a fresh sync even if the first
  // saved-dashboard request is stalled or the device has no local snapshot.
  if(isInChargeLogin())document.getElementById('update').disabled=false;
  // Begin the receipt-only payment check as soon as the session is established; cached figures stay visible.
  if(!refresh)startLoginPaymentDelta();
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

function finishLoginRefreshIfVerified(){if(!loginRefreshVerified)return;loginRefreshVerified=false;loginRefreshInProgress=false;restorePaymentRefreshButton();finishUpdatePopup('Everything is up to date','Payments, concessions and new students are checked.');hideInchargeUpdateOverlay();}
// Ask the server to rebuild in the background, then reload. The server allows
// one rebuild at a time, so several open devices do not repeat the work.
function scheduleStaleDashboardRetry(){if(staleDashboardRetryTimer||staleDashboardRetryCount>=30||!data?.dashboardStale)return;const delay=staleDashboardRetryCount?Math.min(60000,12000*Math.pow(1.5,staleDashboardRetryCount)):3000;staleDashboardRetryCount++;staleDashboardRetryTimer=setTimeout(()=>{staleDashboardRetryTimer=null;if(!sessionToken||!data?.dashboardStale)return;const reload=()=>{if(sessionToken&&data?.dashboardStale)loadData({refresh:true});};callApi('rebuildDashboard').then(reload,reload);},delay);}
function recoverSavedData(error){if(loginRefreshVerified)finishLoginRefreshIfVerified();else if(loginRefreshInProgress){loginRefreshInProgress=false;loginRefreshVerified=false;}hideInchargeUpdateOverlay(!data);const button=document.getElementById('update');button.disabled=false;button.textContent='↻';const message=safe(error&&error.message||error||'');if(message.toLowerCase().includes('session expired')){lockWebsite('Your session expired. Enter the passcode again.');return;}startLoginPaymentDelta();if(data){data.dashboardStale=true;data.dashboardWarning='The latest saved figures could not be loaded. Showing this device’s saved copy.';cacheCurrentData();renderData();showStaleDataWarning();scheduleStaleDashboardRetry();return;}if(isInChargeLogin()){status(loginPaymentDeltaInFlight?'Checking recent payments':'Group data unavailable',loginPaymentDeltaInFlight?'Checking for payments since the last update. Your group list will reload when it finishes.':`Could not load ${currentAccessGroup()} right now.`,true);setInchargeFreshnessNotice(loginPaymentDeltaInFlight?'Updating latest payments…':'Could not load students.',{state:loginPaymentDeltaInFlight?'updating':'failed',retry:!loginPaymentDeltaInFlight});const rows=document.getElementById('studentRows');if(rows)rows.innerHTML='<tr><td colspan="5" class="empty">Could not load students. Tap refresh to try again.</td></tr>';['inchargeCardsCount','inchargeSlipsCount','inchargeActionCount','inchargeCollectCardsCount','inchargeCollectSlipsCount','inchargeGivenCount'].forEach(id=>{const el=document.getElementById(id);if(el&&el.textContent==='Loading...')el.textContent='Unavailable';});return;}status('Saved data unavailable','The latest saved figures could not be opened. The recent-payment check will continue; retry the dashboard shortly.',true);const rows=document.getElementById('studentRows');if(rows)rows.innerHTML='<tr><td colspan="5" class="empty">Saved figures could not be opened. Recent payments are still being checked.</td></tr>';}

// The last 7 days against the 7 days before. Weeks end on the last day the fee
// figures cover, so days that are not loaded yet never look like days without payments.
const factBars=new Map();
function paymentWeekFacts(cohort){
  const paying=cohort?.payingStudents,weeks=Array.isArray(paying?.weeks)?paying.weeks.map(value=>Number(value)||0):[],end=Date.parse(`${paying?.until}T00:00:00Z`);if(!Number.isFinite(end)||weeks.length<2)return[];
  const [last,before]=weeks,number=value=>value.toLocaleString('en-IN'),facts=[];
  if(last&&before){const text=last>before?`${number(last)} students paid in the last 7 days, ${number(last-before)} more than the week before.`:last===before?`${number(last)} students paid in the last 7 days, same as the week before.`:`${number(last)} ${last===1?'student':'students'} paid in the last 7 days. Week before: ${number(before)}.`;factBars.set(text,[['Week before',before],['Last 7 days',last]]);facts.push(text);}
  return facts;
}
// The saved payment report for the whole login, loaded quietly after the list.
let factReport=null,factReportKey='';
function factCohort(group='All'){if(!factReport)return null;const series=Array.isArray(factReport.comparisonSeries)?factReport.comparisonSeries:[];if(!series.length)return factReport;const found=series.find(item=>item.label===(group==='All'?'Overall':group))||(group==='All'?series.find(item=>item.label===currentAccessGroup()):null);return found?{...found,reconciliation:factReport.reconciliation}:group===COMBINED_GROUP?joinCohorts(series):null;}
// SSC&CBSE 1-10 is one group in every list, added up from its three groups.
function joinCohorts(series){
  const members=groupMembers(COMBINED_GROUP),list=members.map(name=>series.find(item=>item.label===name));if(list.some(item=>!item))return null;
  const sum=pick=>list.reduce((total,item)=>total+(Number(pick(item))||0),0),lines=(field,key,value)=>{const found=new Map();for(const item of list)for(const line of Array.isArray(item[field])?item[field]:[])if(line)found.set(line[key],(found.get(line[key])||0)+(Number(line[value])||0));return [...found].map(([name,total])=>({[key]:name,[value]:total}));},steps=field=>Array.from({length:Math.max(0,...list.map(item=>item.payingStudents?.[field]?.length||0))},(_,index)=>sum(item=>item.payingStudents?.[field]?.[index]));
  const students=sum(item=>item.feesClear?.students),clear=sum(item=>item.feesClear?.clear);
  return {label:COMBINED_GROUP,groups:members,students:sum(item=>item.students),feesClear:students?{students,clear,percentage:Math.round(clear*1000/students)/10}:null,days:lines('days','day','receipts'),weekdays:lines('weekdays','day','receipts'),modes:lines('modes','mode','receipts'),outstandingByMonth:lines('outstandingByMonth','month','students').sort((a,b)=>String(a.month).localeCompare(String(b.month))),
    timingReceipts:sum(item=>item.timingReceipts),paymentTiming:Object.fromEntries(['early','onTime','late','matchedAllocations','lateDaysTotal'].map(field=>[field,sum(item=>item.paymentTiming?.[field])])),payingStudents:{until:list[0].payingStudents?.until,weeks:steps('weeks'),days:steps('days')}};
}
function useFactReport(report){factReport=report;todayInsightFacts=null;loginFactItemsCache=null;renderTodayWorkInsight();renderPraise();}
function loadFactReport(){
  if(!data||data.financialDataUnavailable||!sessionToken)return;const group=currentAccessGroup(),key=`${group}|${data.lastSuccess||''}|${data.lastPaymentCheck||''}`;if(factReportKey===key)return;factReportKey=key;
  // Wait for the list and its first saves to settle; this is only extra detail.
  setTimeout(()=>{if(factReportKey!==key||!sessionToken||currentAccessGroup()!==group)return;const groups=group==='All Groups'?'ALL':group;callApi('paymentAnalytics',{groups,months:'ALL'}).then(result=>{if(!result?.ok||!result.data||factReportKey!==key||!sessionToken)return;const cacheKey=paymentAnalyticsCacheKey(group,groups,'ALL'),saved={savedAt:new Date().toISOString(),report:result.data};writeDeviceCache(saved,cacheKey);try{localStorage.setItem(cacheKey,JSON.stringify(saved));}catch(ignored){}useFactReport(result.data);}).catch(()=>{});},3000);
}
// Facts that cheer staff on: today's target, who owes only the newest months,
// and what follow-up has already brought in.
// Never any student names or amounts.
function classLabel(name){const text=safe(name).replace(/\s*\[[^\]]*\]/g,'').replace(/\s+/g,' ').trim();return /^\d/.test(text)?`Class ${text}`:text;}
// Today against a usual working day of the last four weeks.
// Fees are due on the 10th. The target spreads everyone who still owes over the
// working days left till then, without Sundays and Telangana public holidays.
// The dates that change every year are from the state's 2027 list; add the next year's here.
const YEARLY_HOLIDAYS=['01-26','08-15','10-02','12-25','12-26'];
const DATED_HOLIDAYS=['2027-01-14','2027-01-15','2027-03-06','2027-03-10','2027-03-11','2027-03-23','2027-03-26','2027-04-05','2027-04-07','2027-04-14','2027-04-15','2027-05-17','2027-06-16','2027-08-02','2027-08-26','2027-09-04','2027-10-07','2027-10-09','2027-10-29'];
function schoolHoliday(date){const iso=toIsoDate(date);return date.getDay()===0||YEARLY_HOLIDAYS.includes(iso.slice(5))||DATED_HOLIDAYS.includes(iso);}
function dailyTarget(students,today=indiaToday()){
  const last=new Date(today.getTime());if(today.getDate()>10)last.setMonth(last.getMonth()+1,10);else last.setDate(10);
  let days=0;for(const day=new Date(today.getTime());day.getTime()<=last.getTime();day.setDate(day.getDate()+1))if(!schoolHoliday(day))days++;
  // Whoever paid and became clear today was part of today's target.
  const iso=toIsoDate(today),paidOn=student=>toIsoDate(latestPayment(student)?.date),paidToday=student=>paidOn(student)===iso,owing=students.filter(student=>!feeClearanceEligible(student)).length,start=owing+students.filter(student=>feeClearanceEligible(student)&&paidOn(student)>=iso).length;
  return {owing,days,last:toIsoDate(last),target:days?Math.ceil(start/days):0,paid:students.filter(paidToday).length};
}
// Every second line: who paid on the last school day, who paid today, and how
// many must still pay today. The target counts working days till the 10th.
function lastSchoolDay(from=indiaToday()){const day=new Date(from.getTime());do day.setDate(day.getDate()-1);while(schoolHoliday(day));const iso=toIsoDate(day),before=new Date(from.getTime());before.setDate(before.getDate()-1);return {iso,title:iso===toIsoDate(before)?'Yesterday':['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day.getDay()]};}
// The report counts every payment of the last 28 days; the list knows only the
// last payment of each student, so the bigger of the two is the full number.
function dayCount(cohort,iso){const paying=cohort?.payingStudents,back=Math.round((Date.parse(`${paying?.until}T00:00:00Z`)-Date.parse(`${iso}T00:00:00Z`))/86400000),count=Array.isArray(paying?.days)?paying.days[back]:undefined;return back>=0&&Number.isFinite(Number(count))&&count!==undefined?Number(count):NaN;}
function paidOnDay(students,cohort,iso){const listed=students.filter(student=>toIsoDate(latestPayment(student)?.date)===iso).length,saved=dayCount(cohort,iso);return Number.isFinite(saved)?Math.max(listed,saved):listed;}
// The average of the working days before a day, from the report only.
function usualDay(cohort,iso,count=6){
  const values=[],day=parseDate(iso);if(!day)return NaN;for(let step=0;step<27&&values.length<count;step++){day.setDate(day.getDate()-1);if(schoolHoliday(day))continue;const value=dayCount(cohort,toIsoDate(day));if(!Number.isFinite(value))break;values.push(value);}
  return values.length>=4?values.reduce((sum,value)=>sum+value,0)/values.length:NaN;
}
function todayGoalFacts(students,cohort){
  if(schoolHoliday(indiaToday()))return[];const {owing,target,paid}=dailyTarget(students);if(!owing||!target)return[];
  const number=value=>value.toLocaleString('en-IN'),last=lastSchoolDay(),before=paidOnDay(students,cohort,last.iso),left=Math.max(0,target-paid);
  const text=`${last.title} ${number(before)} paid. Today ${number(paid)} paid. ${left?`${number(left)} more must pay today.`:'Today\u2019s target is done!'}`;
  factBars.set(text,Object.assign([[last.title,before],['Today',paid],['Must still pay',left]],{today:true}));return [text];
}
// What happened after parents were given time. Only permissions whose date is
// over count, and only the last one of each student in the last 60 days.
function afterPermission(student){
  const today=dayFromToday(0),since=dayFromToday(-60);let last=null;
  for(const item of Array.isArray(student.permissionHistory)?student.permissionHistory:[]){const till=toIsoDate(item.permissionDate),given=indiaDateKey(item.changedAt);if(till&&given&&till<today&&given>=since&&given<=till&&(!last||item.changedAt>last.at))last={at:item.changedAt,given};}
  if(!last)return '';if(feeClearanceEligible(student))return 'CLEAR';
  return toIsoDate(latestPayment(student)?.date)>last.given?'PART':'UNPAID';
}
function permissionResults(students){const result={CLEAR:0,PART:0,UNPAID:0,total:0};for(const student of students){const outcome=afterPermission(student);if(outcome){result[outcome]++;result.total++;}}return result;}
// Every group is measured against the best group, never the one just above.
function groupStandings(){
  const own=isInChargeLogin()?currentAccessGroup():'',saved=(inchargeGroupProgress||[]).filter(item=>Number(item.students)>0&&Number(item.progressVersion)>=5&&!String(item.group).includes('+')).map(item=>({group:displayGroup(item.group),percentage:Number(item.percentage)||0}));
  const loaded=(own?currentAccessGroups()||[own]:ALL_SCHOOL_GROUPS).filter(name=>Array.isArray(data?.groups?.[name])&&data.groups[name].length).map(name=>{const rows=data.groups[name];return {group:displayGroup(name),own:Boolean(own),percentage:Math.round(rows.filter(student=>countedClear(student)).length*100/rows.length)};});
  return [...(own?saved.filter(item=>!loaded.some(row=>row.group===item.group)):[]),...loaded].sort((a,b)=>b.percentage-a.percentage||a.group.localeCompare(b.group));
}
function bestGroupFacts(){
  const rows=groupStandings(),best=rows[0];if(rows.length<2||!best.percentage)return[];const facts=[];
  const add=text=>{factBars.set(text,Object.assign(rows.map(row=>[row.group,row.percentage]),{percent:true}));facts.push(text);};
  for(const item of rows.filter(row=>row.own&&row.percentage<best.percentage))add(`${best.group} is best: ${best.percentage}% are clear. ${item.group}: ${item.percentage}%.`);
  if(!facts.length){const tied=rows.filter(row=>row.percentage===best.percentage);add(`${tied.map(row=>row.group).join(' and ')} ${tied.length>1?'are':'is'} best: ${best.percentage}% are clear.`);}
  return facts;
}
// Of the permissions that are over, how many parents paid before the last date.
function paidWithinPermission(student){
  const today=dayFromToday(0),since=dayFromToday(-60);let last=null;
  for(const item of Array.isArray(student.permissionHistory)?student.permissionHistory:[]){const till=toIsoDate(item.permissionDate),given=indiaDateKey(item.changedAt);if(till&&given&&till<today&&given>=since&&given<=till&&(!last||item.changedAt>last.at))last={at:item.changedAt,given,till};}
  if(!last)return null;return [latestPayment(student),...studentPayments(student)].some(payment=>{const day=toIsoDate(payment?.date);return day>last.given&&day<=last.till;});
}
function promiseFacts(students){
  const results=students.map(paidWithinPermission).filter(result=>result!==null),paid=results.filter(Boolean).length;
  return results.length<5||!paid?[]:[`${Math.round(paid*100/results.length)}% of parents paid within the permission date.`];
}
// Everyone who owes, once each, by their oldest unpaid month. The newest dues
// matter as much as the old ones: left alone, they become the next old dues.
function owedSince(students,months){
  const counts=[0,0,0],last=months.length-1;
  for(const student of students){const oldest=firstPendingMonth(student);if(oldest<=last)counts[Math.min(2,last-oldest)]++;}
  return counts;
}
function pendingMonthFacts(students){
  const months=analyticsMonths();if(months.length<3)return[];
  const counts=owedSince(students,months),who=count=>`${count.toLocaleString('en-IN')} ${count===1?'student':'students'}`,facts=[],add=(count,text)=>{if(!count)return;factBars.set(text,[['1 month due',counts[0]],['2 months due',counts[1]],['3 or more',counts[2]]]);facts.push(text);};
  add(counts[0],`${who(counts[0])} ${counts[0]===1?'has':'have'} to pay only one month to be clear.`);
  add(counts[1],`${who(counts[1])} ${counts[1]===1?'owes':'owe'} 2 months. Call before it becomes 3.`);
  add(counts[2],`${who(counts[2])} ${counts[2]===1?'owes':'owe'} 3 months or more. Speak to the parents.`);
  return facts;
}
function easyWinFacts(students){
  const today=dayFromToday(0),weekStart=dayFromToday(-6),cleared=students.filter(student=>{const paid=toIsoDate(latestPayment(student)?.date);return feeClearanceEligible(student)&&paid>=weekStart&&paid<=today;}).length;
  return cleared?[`${cleared.toLocaleString('en-IN')} ${cleared===1?'student':'students'} paid all pending fees in the last 7 days.`]:[];
}
// Short lines that tell staff what to do next. Each is left out when it is zero.
function followUpFacts(students,cohort){
  const facts=[],number=value=>value.toLocaleString('en-IN'),who=count=>`${number(count)} ${count===1?'student':'students'}`,today=dayFromToday(0),owing=students.filter(student=>!feeClearanceEligible(student)),till=student=>effectivePermissionDate(student),paidOn=student=>toIsoDate(latestPayment(student)?.date),count=match=>owing.filter(match).length,add=(value,text,bars,percent=false)=>{if(!value)return;if(bars)factBars.set(text,Object.assign(bars,{percent}));facts.push(text);};
  const clear=students.length-owing.length,tens=Math.floor(clear*10/students.length);add(tens,`${tens} out of 10 students have paid till now.`,[['Paid',clear],['Not paid',owing.length]]);
  const tomorrow=count(student=>till(student)===dayFromToday(1));add(tomorrow,`${who(tomorrow)}: permission ends tomorrow. Remind them today.`);
  const over=count(student=>till(student)&&till(student)<today);add(over,`${who(over)} crossed the date they gave. Call them first.`);
  const last=lastSchoolDay(),usual=usualDay(cohort,last.iso),before=paidOnDay(students,cohort,last.iso);if(usual>=1)add(before,`On a usual day ${number(Math.round(usual))} pay. ${last.title==='Yesterday'?'Yesterday':`On ${last.title}`} ${number(before)} paid.`,[['Usual day',Math.round(usual)],[last.title,before]]);
  const families=new Set();for(const student of owing){const children=familyOf(student).filter(child=>!feeClearanceEligible(child));if(children.length>1)families.add(children.map(child=>`${child.group}|${child.admission}`).sort().join());}add(families.size,`${number(families.size)} ${families.size===1?'family has':'families have'} 2 or more children with dues. One call is enough.`);
  const target=dailyTarget(students);if(target.days>1&&target.target)add(owing.length,`If ${number(target.target)} pay each day, all are clear by ${shortDayMonth(target.last)}.`);
  const noDate=count(student=>!latestRecordedPermissionDate(student));add(noDate,`${who(noDate)} owe but gave no date. Ask for a date.`);
  const part=count(student=>paidOn(student)>=dayFromToday(-6)&&paidOn(student)<=today);add(part,`${who(part)} paid only a part this week. Ask for the rest.`);
  const month=today.slice(0,7),thisMonth=students.filter(student=>paidOn(student).slice(0,7)===month).length;add(thisMonth,`${who(thisMonth)} paid this month. ${who(students.length-thisMonth)} did not.`,[['Paid',thisMonth],['Did not pay',students.length-thisMonth]]);
  const never=count(student=>!latestPayment(student)&&!(Number(student.totalPaid)>0));add(never,`${who(never)} paid nothing this year. Meet the parents.`);
  const sent=students.filter(parentMessageSentToday).length,left=students.filter(parentMessageToday).length;add(sent+left,left?sent?`${number(sent)} of ${number(sent+left)} parent messages are done today.`:`${number(left)} parent messages to finish today.`:`All ${number(sent)} parent messages are done today!`,[['Done',sent],['Left',left]]);
  const classes=new Map();for(const student of students){const key=`${student.group}|${student.className}`;classes.set(key,(classes.get(key)??true)&&feeClearanceEligible(student));}const full=[...classes.values()].filter(Boolean).length;add(full,`${number(full)} ${full===1?'class has':'classes have'} no student with dues.`);
  const often=count(student=>permissionRecords(student).length>=3);add(often,`${who(often)} got time 3 times or more. Ask for a payment now.`);
  add(target.days,`${number(target.days)} working ${target.days===1?'day is':'days are'} left till ${shortDayMonth(target.last)}.`);
  const timing=cohort?.paymentTiming,lines=Number(timing?.matchedAllocations||0),late=lines?Math.round(Number(timing.lateDaysTotal||0)/lines):0;add(late>0&&late,`Fees come ${late} ${late===1?'day':'days'} late on average.`);
  const ending=count(student=>till(student)===today);add(ending,`${who(ending)}: permission ends today.`);
  const after=permissionResults(students);if(after.total>=5)add(after.CLEAR,`After permission, ${number(after.CLEAR)} of ${number(after.total)} paid fully.`,[['Paid fully',after.CLEAR],['Paid a part',after.PART],['Did not pay',after.UNPAID]]);
  return facts;
}
// Today's work of each group. Efficiency is what is done out of done and left.
function workFacts(students){
  const today=dayFromToday(0),on=value=>Boolean(value)&&indiaDateKey(value)===today,facts=[];
  for(const group of ALL_SCHOOL_GROUPS){
    const mine=students.filter(student=>displayGroup(student.group)===group),count=match=>mine.filter(match).length;if(!mine.length)continue;
    const cards=status=>count(student=>student.cardStatus===status&&on(student.cardStatusUpdatedAt)),task=match=>count(student=>{const item=parentMessageTask(student);return Boolean(item?.due&&match(student,item));});
    const messages=['Messages sent',messagesSentOn(mine,today),task((student,item)=>!item.sent)],work=noCardWorkflowGroup(group)?[messages]:[['Cards issued',cards('ISSUED'),count(student=>biometricCardWorkEligible(student)&&!cardAlreadyIssued(student))],['Cards collected',cards('COLLECTED'),count(cardToCollectBack)],['Slips issued',count(student=>student.permissionWorkIssuedPaymentKey&&on(student.permissionWorkIssuedAt)),count(permissionToIssueToday)],messages,['Diaries written',count(student=>student.diaryWrittenKey&&on(student.diaryWrittenAt)),task((student,item)=>!diaryWritten(student,item))]];
    const done=work.reduce((sum,item)=>sum+item[1],0),left=work.reduce((sum,item)=>sum+item[2],0);if(!done)continue;
    const share=`efficiency ${left?Math.min(99,Math.round(done*100/(done+left))):100}%.`,text=work.length>1?`Today so far, ${group}: ${share}`:`Today so far, ${group}: ${done.toLocaleString('en-IN')} ${done===1?'message':'messages'} sent, ${share}`;
    if(work.length>1)factBars.set(text,work.map(([label,value])=>[label,value]));facts.push(text);
  }
  return facts;
}
const FACT_START=Math.floor(Math.random()*24);
function motivationFacts(students,cohort=null){
  if(!students.length)return[];
  const goal=todayGoalFacts(students,cohort)[0],pools=[workFacts(students),followUpFacts(students,cohort),pendingMonthFacts(students),bestGroupFacts(),paymentWeekFacts(cohort),easyWinFacts(students),promiseFacts(students)],mixed=[];
  for(let index=0;pools.some(pool=>index<pool.length);index++)pools.forEach(pool=>{if(index<pool.length)mixed.push(pool[index]);});
  // Each opening starts at another line, so the same ones do not always come first.
  const facts=[...new Set(mixed)],start=facts.length?FACT_START%facts.length:0,turned=[...facts.slice(start),...facts.slice(0,start)];
  return goal?(turned.length?turned.flatMap(text=>[goal,text]):[goal]):turned;
}
// The last facts are kept on the device, so the next login shows them at once.
// Lines about today are left out: they would be wrong by then.
let loginFactsSavedAt=0;
function savedFactsKey(){return `edunidhi-motivation-v11:${currentAccessGroup()}`;}
function saveFacts(facts){try{localStorage.setItem(savedFactsKey(),JSON.stringify({savedAt:Date.now(),facts:facts.filter(text=>!/today|yesterday|tomorrow|usual day|working day/i.test(text)).slice(0,24).map(text=>({text,bars:factBars.get(text)||null,percent:Boolean(factBars.get(text)?.percent)}))}));}catch(ignored){}}
function savedFacts(){
  try{const saved=JSON.parse(localStorage.getItem(savedFactsKey())||'null');if(!Array.isArray(saved?.facts)||Date.now()-Number(saved.savedAt)>3*86400000)return[];loginFactsSavedAt=Number(saved.savedAt)||0;return saved.facts.map(item=>{if(item.bars)factBars.set(item.text,Object.assign(item.bars,{percent:Boolean(item.percent)}));return String(item.text);});}catch(ignored){return[];}
}
// One fact: numbers count up and a comparison is drawn as two growing bars.
function paintFact(host,text){
  host.replaceChildren();const line=document.createElement('span');line.className='fact-line';host.append(line);const still=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,numbers=[];
  // Only whole numbers stand out, not dates ("23 Dec") or names ("SSC 1-5").
  const words=String(text).split(' ');words.forEach((word,index)=>{const parts=word.match(/^(\(?)(\d+(?:,\d+)*%?)([).,]*)$/),gap=index?' ':'';if(!parts||/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(words[index+1]||'')||/^(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec|day)$/.test(words[index-1]||'')){line.append(gap+word);return;}const number=document.createElement('b');number.className='fact-number';number.textContent=parts[2];line.append(gap+parts[1],number,parts[3]);numbers.push([number,parts[2]]);});
  const bars=factBars.get(text);if(bars){const percent=Boolean(bars.percent),most=Math.max(1,...bars.map(bar=>bar[1])),chart=document.createElement('span');chart.className=`fact-bars${bars.length>2?' is-list':''}${bars.today?' is-today':''}`;bars.forEach(([label,value])=>{const row=document.createElement('span'),name=document.createElement('small'),track=document.createElement('i'),amount=document.createElement('b');row.className='fact-bar';amount.textContent=`${Number(value).toLocaleString('en-IN')}${percent?'%':''}`;name.textContent=label;track.style.setProperty('--share',`${Math.max(3,Math.round(value*100/most))}%`);row.append(name,track,amount);chart.append(row);});host.append(chart);}
  if(still||!numbers.length)return;const started=performance.now(),step=now=>{const share=Math.min(1,(now-started)/700),eased=1-Math.pow(1-share,3);numbers.forEach(([node,part])=>{const value=Number(part.replace(/[,%]/g,''));node.textContent=share===1?part:`${Math.round(value*eased).toLocaleString('en-IN')}${part.endsWith('%')?'%':''}`;});if(share<1&&host.isConnected)requestAnimationFrame(step);};requestAnimationFrame(step);
}
function feeInsightItems(){
  loginFactsSavedAt=0;const students=data&&!data.financialDataUnavailable?allStudents():[];
  if(students.length){const facts=motivationFacts(students,factCohort());if(facts.length)saveFacts(facts);return facts;}
  return savedFacts();
}
function renderFeeInsightPanel(grid,title){if(!grid)return;const items=loginFactItemsCache||(loginFactItemsCache=feeInsightItems());loginFactRotationIndex=items.length?loginFactRotationIndex%items.length:0;grid.replaceChildren();if(title)title.hidden=!items.length;if(!items.length)return;const card=document.createElement('div');card.className='fact-card';const headline=document.createElement('strong');paintFact(headline,items[loginFactRotationIndex]);card.append(headline);if(loginFactsSavedAt){const note=document.createElement('small');note.textContent=`Figures of ${shortDateTime(new Date(loginFactsSavedAt).toISOString())}`;card.append(note);}grid.append(card);}
function renderUpdateMotivationStats(){const grid=document.getElementById('inchargeUpdateStats'),title=document.querySelector('.incharge-update-stats-title');renderFeeInsightPanel(grid,title);}
function startInchargeFactRotation(){if(loginFactRotationTimer)return;loginFactRotationActive=true;renderUpdateMotivationStats();loginFactRotationTimer=setInterval(()=>{if(!loginFactRotationActive)return;const items=loginFactItemsCache||(loginFactItemsCache=feeInsightItems());if(items.length<2)return;loginFactRotationIndex=(loginFactRotationIndex+1)%items.length;if(loginStatsPreviewActive)renderLoginPreviewStat();else renderUpdateMotivationStats();},5000);}
function stopInchargeFactRotation(){loginFactRotationActive=false;clearInterval(loginFactRotationTimer);loginFactRotationTimer=null;}
function loadInchargeGroupProgress(force=false){if(!isInChargeLogin()||inchargeProgressLoading)return;const dashboardUpdatedAt=parseDate(data?.lastSuccess)?.getTime()||0;if(!force&&inchargeGroupProgress&&(!dashboardUpdatedAt||(inchargeStatsSavedAt&&inchargeStatsSavedAt>=dashboardUpdatedAt)))return;inchargeProgressLoading=true;callApi('groupProgress').then(result=>{if(result.ok&&Array.isArray(result.data)){const verifiedLocal=(inchargeGroupProgress||[]).filter(item=>Number(item.progressVersion)>=5),fresh=result.data.map(item=>Number(item.progressVersion)>=5?item:(verifiedLocal.find(saved=>saved.group===item.group)||item));inchargeGroupProgress=fresh;loginFactItemsCache=null;inchargeStatsSavedAt=Date.now();try{localStorage.setItem('edunidhi-group-progress-v6',JSON.stringify({savedAt:Date.now(),data:fresh}));}catch(ignored){}renderUpdateMotivationStats();showInchargeMotivation();}}).catch(()=>{}).finally(()=>{inchargeProgressLoading=false;if(loginStatsPreviewActive){loginStatsLoaded=Boolean(inchargeGroupProgress||data);renderLoginPreviewStat();finishLoginStatsPreviewIfReady();}});}
function loadManagementLoginStats(){if(isInChargeLogin())return;callApi('groupProgress').then(result=>{if(!result.ok||!Array.isArray(result.data))return;const schoolGroups=new Set(ALL_SCHOOL_GROUPS),saved=result.data.filter(item=>schoolGroups.has(item.group)&&Number(item.progressVersion)>=5&&Number(item.students)>0);if(saved.length){inchargeGroupProgress=saved;loginFactItemsCache=null;inchargeStatsSavedAt=Date.now();try{localStorage.setItem('edunidhi-group-progress-v6',JSON.stringify({savedAt:Date.now(),data:saved}));}catch(ignored){}renderUpdateMotivationStats();}}).catch(()=>{}).finally(()=>{if(loginStatsPreviewActive){loginStatsLoaded=Boolean(inchargeGroupProgress||data);renderLoginPreviewStat();finishLoginStatsPreviewIfReady();}});}
function finishLoginStatsPreviewIfReady(){if(!loginStatsPreviewActive||!loginStatsDashboardReady||!data)return;loginStatsPreviewActive=false;clearInterval(loginStatsTimer);loginStatsTimer=null;stopInchargeFactRotation();const overlay=document.getElementById('inchargeUpdateOverlay');if(overlay)overlay.hidden=true;}
function skipLoginFacts(){if(!loginStatsPreviewActive)return;loginStatsFactsSkipped=true;stopInchargeFactRotation();const title=document.querySelector('.incharge-update-stats-title'),grid=document.getElementById('inchargeUpdateStats');if(title)title.hidden=true;if(grid)grid.replaceChildren();if(data){loginStatsDashboardReady=true;finishLoginStatsPreviewIfReady();return;}document.getElementById('inchargeUpdateTitle').textContent='Opening student list';document.getElementById('inchargeUpdateMessage').textContent='Your saved student figures will appear as soon as they are ready.';}
function showLoginStatsPreview(){
  try{const cached=JSON.parse(localStorage.getItem('edunidhi-group-progress-v6')||'null');if(Array.isArray(cached?.data)&&Date.now()-Number(cached.savedAt)<7*24*60*60*1000){inchargeGroupProgress=cached.data;inchargeStatsSavedAt=Number(cached.savedAt)||0;}}catch(ignored){}
  // A short login shows only one or two facts, so start at a different one each time.
  loginFactRotationIndex=Math.floor(Math.random()*30);loginFactItemsCache=null;loginStatsPreviewActive=true;loginStatsFactsSkipped=false;loginStatsDashboardReady=false;loginStatsLoaded=Boolean(inchargeGroupProgress||data);loginStatsPaymentCheckDone=false;loginStatsAwaitingDashboard=false;loginStatsStartedAt=Date.now();inchargeProgressLoading=false;
  const overlay=document.getElementById('inchargeUpdateOverlay');if(!overlay)return;
  overlay.classList.remove('is-done');overlay.hidden=false;document.getElementById('inchargeUpdateButton').textContent='Skip';
  document.getElementById('inchargeUpdateTitle').textContent='Opening your student list';
  document.getElementById('inchargeUpdateMessage').textContent='Latest payments are being checked too.';
  const timer=document.getElementById('inchargeUpdateTimer'),tick=()=>{if(!loginStatsPreviewActive)return;const seconds=Math.floor((Date.now()-loginStatsStartedAt)/1000);if(timer)timer.textContent=seconds>=55?'Still opening. Please wait.':`${seconds} sec`;finishLoginStatsPreviewIfReady();};
  tick();clearInterval(loginStatsTimer);loginStatsTimer=setInterval(tick,1000);startInchargeFactRotation();primeInchargeStatsFromDeviceCache();if(isInChargeLogin())loadInchargeGroupProgress(true);renderLoginPreviewStat();if(!isInChargeLogin())loadManagementLoginStats();
}
function renderLoginPreviewStat(){if(!loginStatsPreviewActive)return;const grid=document.getElementById('inchargeUpdateStats'),title=document.querySelector('.incharge-update-stats-title');if(loginStatsFactsSkipped){if(title)title.hidden=true;if(grid)grid.replaceChildren();return;}renderFeeInsightPanel(grid,title);}

function primeInchargeStatsFromDeviceCache(){if(!isInChargeLogin())return;readDeviceCache(scopedDashboardCacheKey()).then(saved=>{if(!saved?.data)return;const group=currentAccessGroup(),allowed=currentAccessGroups()||[group],students=allowed.flatMap(name=>Array.isArray(saved.data.groups?.[name])?saved.data.groups[name]:[]);if(!students.length)return;const current=students.filter(student=>countedClear(student)).length,derived={group,progressVersion:5,students:students.length,current,dueStudents:students.length-current,percentage:students.length?Math.round(current*100/students.length):0,lastSuccess:saved.data.lastSuccess||''},rest=(inchargeGroupProgress||[]).filter(item=>item.group!==group&&Number(item.progressVersion)>=5);inchargeGroupProgress=[...rest,derived];loginFactItemsCache=null;inchargeStatsSavedAt=Number(saved.savedAt)||0;renderUpdateMotivationStats();renderLoginPreviewStat();}).catch(()=>{});}
// The collection, receipts, reports and accounts of Sri Gayatri are
// the school's own fee software, shown inside this page. Both work on the same
// records, so no receipt is copied or moved, and that software still opens alone. The Edunidhi login opens it: the
// server checks the login and returns a sign-in for the accounts.
const ACCOUNTS_GROUP='Sri Gayatri School',ACCOUNTS_PAGE='../kts/?embed=1';
// Students is this page's own list. Each school opens for management and
// for its own login. Both see the same pages.
const ACCOUNT_SCHOOLS={
  'Sri Gayatri School':{id:'SRI_GAYATRI',session:'kts_session_edunidhi',pages:[['','Students'],['RECEIPTS','Receipts'],['LINK_PAYMENTS','Online payments'],['ANALYTICS','Reports'],['SCHOOL_ACCOUNTS','Cash accounts']]},
  'Kakatiya School':{id:'KAKATIYA',session:'kts_session_edunidhi_kakatiya',pages:[['','Students'],['RECEIPTS','Receipts'],['LINK_PAYMENTS','Online payments'],['CASH_EXPENSES','Cash accounts'],['ANALYTICS','Reports']]}
};
let accountsGroup=ACCOUNTS_GROUP;
function accountSchool(group){const school=ACCOUNT_SCHOOLS[group];return school&&['All Groups',group].includes(currentAccessGroup())?school:null;}
function schoolPages(group){return ACCOUNT_SCHOOLS[group].pages;}
function shownSchoolGroup(){if(!data||!sessionToken)return '';const group=isInChargeLogin()?currentAccessGroup():document.getElementById('groupFilter')?.value;return accountSchool(group)?group:'';}
// accountsMode: '' = only this page's list, 'page' = an accounts page below the
// header, 'form' = one form over the list.
let accountsRequest=null,accountsLast=null,accountsMode='',accountsPage='',accountsReady=false,accountsShown=false,accountsSavedTimer=null,accountsSignIn=null,accountsSignedInAt=0,accountsPreloaded='';
function renderSchoolTabs(){
  const tabs=document.getElementById('schoolTabs');if(!tabs)return;const group=accountsMode==='page'?accountsGroup:shownSchoolGroup(),shown=Boolean(group);tabs.hidden=!shown;document.body.classList.toggle('school-accounts-group',shown);if(!shown){closeSchoolMore();preloadSchoolAccounts(ACCOUNTS_GROUP,4000);return;}
  const pages=schoolPages(group),shownFor=`${currentAccessGroup()}|${group}`;tabs.setAttribute('aria-label',`${group} pages`);
  if(tabs.dataset.shownFor!==shownFor){
    tabs.dataset.group=group;tabs.dataset.shownFor=shownFor;tabs.replaceChildren(...pages.map(([view,label])=>{const button=document.createElement('button');button.type='button';button.dataset.view=view;button.textContent=label;button.onclick=()=>view?openSchoolPage(view,group):closeSchoolAccounts();return button;}));
    {const more=document.createElement('button');more.type='button';more.id='schoolMoreButton';more.textContent='More \u25be';more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false');more.onclick=event=>{event.stopPropagation();toggleSchoolMore();};tabs.append(more);}
  }
  const open=accountsMode==='page'?accountsPage:'',known=pages.some(([view])=>view===open),lessOpen=(ACCOUNT_SCHOOLS[group].less||[]).find(([view])=>view===open),moreButton=document.getElementById('schoolMoreButton');if(moreButton)moreButton.textContent=`${lessOpen?lessOpen[1]:'More'} \u25be`;
  tabs.querySelectorAll('button').forEach(button=>{if(button.id==='schoolMoreButton'?!known:button.dataset.view===open)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
  preloadSchoolAccounts(group,300);
}
// Open the accounts quietly before anyone asks, so the first form comes up at once.
let accountsPreloadTimer=null;
function preloadSchoolAccounts(group,wait){
  const key=`${sessionToken}|${group}`,allowed=accountSchool(group)&&data&&sessionToken&&(!isInChargeLogin()||currentAccessGroup()===group);if(!allowed||accountsMode||accountsPreloaded===key)return;
  // Leaving a school keeps its accounts open; only another school replaces them.
  if(wait>1000&&document.querySelector('#schoolAccounts iframe'))return;
  // A phone or computer with little memory opens the accounts only when asked.
  if(Number(navigator.deviceMemory||8)<=4||Number(navigator.hardwareConcurrency||8)<=4||navigator.connection?.saveData)return;
  accountsPreloaded=key;clearTimeout(accountsPreloadTimer);accountsPreloadTimer=setTimeout(()=>{if(accountsPreloaded===key&&sessionToken&&!accountsMode){useAccountsOf(group);if(!accountsFrame())loadSchoolAccounts();}},wait);
}
function accountsFrame(){return document.querySelector('#schoolAccounts iframe');}
// One school's accounts are open at a time.
function useAccountsOf(group){if(accountsGroup===group)return;accountsGroup=group;accountsReady=false;accountsRequest=null;accountsPreloaded=`${sessionToken}|${group}`;accountsFrame()?.remove();}
function closeSchoolMore(){const menu=document.getElementById('schoolMore');if(!menu||menu.hidden)return;menu.hidden=true;['schoolMoreButton','toolsMoreButton'].forEach(id=>document.getElementById(id)?.setAttribute('aria-expanded','false'));}
function toggleSchoolMore(){
  const menu=document.getElementById('schoolMore'),button=document.getElementById('schoolMoreButton');if(!menu||!button)return;if(!menu.hidden){closeSchoolMore();return;}
  const group=document.getElementById('schoolTabs').dataset.group;if(accountsMode!=='page')useAccountsOf(group);
  const items=[...(ACCOUNT_SCHOOLS[group].less||[]).map(([view,label])=>[label,()=>openSchoolPage(view,group)]),['Add student',()=>openSchoolForm('ADD_STUDENT')],['Payment analytics',()=>openPaymentAnalytics()],...(group==='Kakatiya School'?[['Class fees',()=>openSchoolForm('CLASS_MASTER')]]:[]),['School settings',()=>openSchoolForm('SCHOOL_SETTINGS')]];
  // On a computer the header has one row, so the management tools are here too. A phone has them under MENU.
  if(!isInChargeLogin()&&window.innerWidth>760){items.splice(items.findIndex(item=>item[0]==='Payment analytics'),1);items.push(null,...toolItems(['financeButton','paymentAnalyticsButton','sendBoldButton','moneyButton','loginAuditButton','readMeButton']));}
  showMoreMenu(button,items);
}
function toolItems(ids){return ids.map(id=>{const tool=document.getElementById(id);return [tool.textContent,()=>tool.click(),tool.disabled];});}
// The tools that are set once and seldom changed.
const TOOLS_MOVED_TO_MORE=['moneyButton','loginAuditButton','readMeButton'];
function toggleToolsMore(button){const menu=document.getElementById('schoolMore');if(!menu.hidden){closeSchoolMore();return;}showMoreMenu(button,toolItems(TOOLS_MOVED_TO_MORE.filter(id=>document.getElementById(id).classList.contains('less-used'))));}
// Every tool stays in the header. Only what does not fit goes under More.
function fitHeaderTools(){
  const bar=document.querySelector('header .top'),more=document.getElementById('toolsMoreButton');if(!bar||!more||!document.body.classList.contains('management-mode')||window.innerWidth<761)return;
  const tools=TOOLS_MOVED_TO_MORE.map(id=>document.getElementById(id)),row=more.parentElement,pill=document.getElementById('statusPill');
  const crowded=()=>{const end=Math.max(...[...row.children].filter(item=>item.offsetWidth).map(item=>item.getBoundingClientRect().right));return bar.scrollWidth>bar.clientWidth+1||(pill.offsetWidth>0&&end>pill.getBoundingClientRect().left-10);};
  tools.forEach(tool=>tool.classList.remove('less-used'));more.classList.remove('is-needed');
  if(!crowded())return;more.classList.add('is-needed');for(const tool of [...tools].reverse()){tool.classList.add('less-used');if(!crowded())return;}
}
if(typeof ResizeObserver==='function'){let fitting=0;const watch=new ResizeObserver(()=>{cancelAnimationFrame(fitting);fitting=requestAnimationFrame(fitHeaderTools);});for(const item of [document.querySelector('header .top'),document.getElementById('statusPill')])if(item)watch.observe(item);}
function showMoreMenu(button,items){
  const menu=document.getElementById('schoolMore');
  menu.replaceChildren(...items.map(item=>{if(!item)return document.createElement('hr');const entry=document.createElement('button');entry.type='button';entry.setAttribute('role','menuitem');entry.textContent=item[0];entry.disabled=Boolean(item[2]);entry.onclick=()=>{closeSchoolMore();item[1]();};return entry;}));
  menu.hidden=false;const place=button.getBoundingClientRect();menu.style.top=`${Math.round(place.bottom+6+menu.offsetHeight>window.innerHeight&&place.top>menu.offsetHeight?place.top-menu.offsetHeight-6:place.bottom+6)}px`;menu.style.left=`${Math.round(Math.max(8,Math.min(place.left,window.innerWidth-menu.offsetWidth-8)))}px`;button.setAttribute('aria-expanded','true');
}
document.addEventListener('click',event=>{if(!event.target.closest?.('#schoolMore'))closeSchoolMore();});
document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;closeSchoolMore();if(accountsMode==='form'&&!accountsShown)closeSchoolForm();});
function fitSchoolAccounts(){const panel=document.getElementById('schoolAccounts');if(panel&&accountsMode==='page')panel.style.setProperty('--accounts-top',`${Math.max(0,Math.round(panel.getBoundingClientRect().top+window.scrollY))}px`);}
function accountsSession(){
  const token=sessionToken,group=accountsGroup;if(accountsSignIn?.token===token&&accountsSignIn.group===group&&Date.now()-accountsSignIn.at<12*3600000)return accountsSignIn.promise;
  const entry={token,group,at:Date.now()};entry.promise=callApi('schoolAccounts',{schoolId:ACCOUNT_SCHOOLS[group].id}).then(result=>{if(!result?.ok||!result.data?.token||result.data.schoolId!==ACCOUNT_SCHOOLS[group].id)throw new Error(result?.error||'The accounts did not open.');if(sessionToken!==token)throw new Error('Signed out.');return result.data;});
  entry.promise.catch(()=>{if(accountsSignIn===entry)accountsSignIn=null;});accountsSignIn=entry;return entry.promise;
}
function accountsMessage(text='',retry=false){
  const panel=document.getElementById('schoolAccounts');panel.querySelector('.accounts-message')?.remove();panel.classList.toggle('is-waiting',Boolean(text));if(!text)return;
  const box=document.createElement('div'),line=document.createElement('p'),buttons=document.createElement('div');box.className='accounts-message';box.setAttribute('role','status');line.textContent=text;box.append(line,buttons);
  const add=(label,onclick)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=onclick;buttons.append(button);};
  if(retry)add('Try again',()=>{accountsRequest={...accountsLast,retry:true};accountsMessage('Opening\u2026');if(panel.querySelector('iframe'))sendAccountsRequest();else loadSchoolAccounts();});
  if(accountsMode==='form')add('Close',closeSchoolForm);panel.prepend(box);
}
function loadSchoolAccounts(){
  const panel=document.getElementById('schoolAccounts'),token=sessionToken,group=accountsGroup,school=ACCOUNT_SCHOOLS[group];accountsReady=false;if(accountsMode)accountsMessage('Opening\u2026');
  accountsSession().then(session=>{
    if(sessionToken!==token||accountsGroup!==group||panel.querySelector('iframe'))return;accountsSignedInAt=Date.now();sessionStorage.setItem(school.session,JSON.stringify(session));
    const frame=document.createElement('iframe');frame.title=`${group} fees`;frame.src=`${ACCOUNTS_PAGE}&school=${school.id}`;panel.append(frame);fitSchoolAccounts();
  }).catch(()=>{if(sessionToken===token&&accountsGroup===group&&accountsMode&&!panel.querySelector('iframe'))accountsMessage('This did not open. Please check the internet and try again.',true);});
}
function sendAccountsRequest(){const frame=document.querySelector('#schoolAccounts iframe');if(!accountsReady||!accountsRequest||!frame)return;frame.contentWindow.postMessage({source:'edunidhi',...accountsRequest},window.location.origin);accountsRequest=null;if(accountsMode==='page')accountsMessage();}
function setAccountsMode(mode){
  accountsMode=mode;accountsShown=false;document.body.classList.remove('accounts-window');const panel=document.getElementById('schoolAccounts');panel.hidden=!mode;panel.classList.toggle('is-form',mode==='form');document.body.classList.toggle('accounts-open',mode==='page');document.body.classList.toggle('accounts-form',mode==='form');
}
function openAccounts(mode,request,group=accountsGroup){
  if(!sessionToken||!accountSchool(group))return;useAccountsOf(group);setAccountsMode(mode);accountsRequest=accountsLast=request;accountsMessage('Opening\u2026');
  if(document.querySelector('#schoolAccounts iframe'))sendAccountsRequest();else loadSchoolAccounts();
}
function openSchoolPage(view,group=accountsGroup){accountsPage=view;openAccounts('page',{view},group);renderSchoolTabs();window.scrollTo(0,0);fitSchoolAccounts();}
// A form opens over whatever is on the screen, and closing it leaves the list
// exactly where it was.
let accountsUnder='';
function openSchoolForm(form,studentId='',group=accountsGroup){accountsUnder=accountsMode==='page'?accountsPage:'';openAccounts('form',{form,...(studentId?{studentId}:{})},group);}
function closeSchoolForm(message=''){if(accountsMode!=='form')return;accountsRequest=null;const under=accountsUnder;accountsUnder='';if(under)openSchoolPage(under);else{setAccountsMode('');accountsMessage();renderSchoolTabs();}if(typeof message==='string'&&message)status('Not opened',message,true);}
// Going back to the students keeps the accounts loaded. Logging out removes
// them with their sign-in.
function closeSchoolAccounts(signOut=false){
  const panel=document.getElementById('schoolAccounts');if(!panel)return;setAccountsMode('');accountsRequest=null;accountsUnder='';accountsPage='';accountsMessage();
  if(signOut){clearTimeout(accountsSavedTimer);accountsReady=false;accountsSignIn=null;accountsPreloaded='';clearTimeout(accountsPreloadTimer);panel.replaceChildren();try{Object.values(ACCOUNT_SCHOOLS).forEach(school=>sessionStorage.removeItem(school.session));}catch(ignored){}}
  renderSchoolTabs();
}
window.addEventListener('resize',fitSchoolAccounts);
window.addEventListener('message',event=>{
  const frame=document.querySelector('#schoolAccounts iframe');if(!frame||event.origin!==window.location.origin||event.source!==frame.contentWindow||event.data?.source!=='kts')return;
  // The accounts sign-in ended: get a new one from the Edunidhi login. A second
  // refusal straight away means it is not working, so say that instead.
  if(event.data.type==='signin'){accountsSignIn=null;const again=Date.now()-accountsSignedInAt<30000;accountsReady=false;frame.remove();if(again){if(accountsMode)accountsMessage('This did not open. Please try again.',true);}else{accountsRequest=accountsRequest||(accountsMode?accountsLast:null);loadSchoolAccounts();}return;}
  if(event.data.type==='shown'&&accountsMode==='form'){accountsShown=true;accountsMessage();frame.focus();return;}
  if(event.data.type==='failed'&&accountsMode==='form'){accountsMessage(String(event.data.message||'This did not open. Please try again.'),true);return;}
  if(event.data.type==='closed'){closeSchoolForm(String(event.data.message||''));return;}
  if(event.data.type==='window'){document.body.classList.toggle('accounts-window',event.data.message==='open');return;}
  if(event.data.type==='ready'){accountsReady=true;sendAccountsRequest();}
  // The new payment reaches the follow-up list by itself. The server reads the
  // fee records at most once a minute, so look again after that minute.
  if(event.data.type==='saved'){refreshKtsFees({manual:true});clearTimeout(accountsSavedTimer);accountsSavedTimer=setTimeout(()=>refreshKtsFees({manual:true}),70000);}
});
function accountsStudentId(student){const school=accountSchool(displayGroup(student.group)),parts=String(student.admission||'').split('::');return school&&parts.length>2&&parts[0]==='KTS'&&parts[1]===school.id?parts.slice(2).join('::'):'';}
function openStudentForm(form,student){openSchoolForm(form,accountsStudentId(student),displayGroup(student.group));}
// Sri Gayatri has the same actions in every list. The school's own login
// is the principal, who can see the ledger but not change fees.
function buildSchoolActions(student){
  if(displayGroup(student.group)!==ACCOUNTS_GROUP||!accountsStudentId(student))return null;const wrap=document.createElement('div');wrap.className='actions work-actions school-actions';
  const add=(className,label,title,onclick,disabled=false)=>{const button=actionButton(`work-btn ${className}`,label,title);button.disabled=disabled;if(!disabled)button.onclick=onclick;wrap.append(button);};
  add('ledger-btn','Ledger','Open the fee ledger',()=>openLedger(student));
  if(outstandingTotal(student)>0)wrap.append(payLinkButton(student,'work-btn link-btn'));
  add('settings-btn','Settings','Change this student\u2019s details and fees',()=>openStudentForm('FEE_STRUCTURE',student));
  if(parentNumbers(student).some(item=>item[1]))wrap.append(parentContactRows(student,(document.getElementById('permissionFilter').value||'').startsWith('PARENT_MESSAGES')));
  return wrap;
}
// Kakatiya has its own buttons in each list, then Online link and Settings.
// Fees are collected by a tap on the row.
function addSettingsAction(student,wrap){
  if(!wrap||wrap.classList.contains('school-actions')||data?.financialDataUnavailable||!accountsStudentId(student))return wrap;
  const button=actionButton(wrap.classList.contains('work-actions')?'work-btn settings-btn':'settings-btn','Settings','Change this student\u2019s details and fees');
  button.onclick=()=>openStudentForm('FEE_STRUCTURE',student);const contacts=wrap.querySelector('.parent-contacts');if(outstandingTotal(student)>0)wrap.insertBefore(payLinkButton(student,'work-btn link-btn'),contacts||null);wrap.insertBefore(button,contacts||null);
  return wrap;
}
// A tap on any empty place of the row collects the fees. With nothing left to pay it opens the ledger.
function openOnTap(row,name,student){
  if(data?.financialDataUnavailable||!accountsStudentId(student))return;const owes=outstandingTotal(student)>0,open=()=>owes?openStudentForm('PAYMENT',student):openLedger(student);
  row.classList.add('tap-student');name.title=owes?'Collect fees':'Open the ledger';name.tabIndex=0;name.setAttribute('role','button');
  row.onclick=event=>{if(!event.target.closest('button,a,.permission-cell,.parent-contacts')&&!String(window.getSelection?.()||''))open();};
  name.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}};
}
// The work of the chosen list (slip given, message, call) is one small line
// under the name, so the actions stay the same everywhere.
function schoolTaskLine(student){
  const selected=document.getElementById('permissionFilter').value,line=document.createElement('div');line.className='school-task';if(!accountsStudentId(student)||data?.financialDataUnavailable)return null;
  const add=(label,title,onclick,done=false)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.title=title;button.setAttribute('aria-label',title);if(done){button.classList.add('is-done');button.dataset.saved='yes';}if(onclick)button.onclick=()=>onclick(button);else button.disabled=true;line.append(button);return button;};
  const phone=parentNumbers(student).some(item=>item[1]),contact=()=>{if(!phone)line.append('No phone number');};
  // Kakatiya keeps its card buttons under Actions.
  if(displayGroup(student.group)!==ACCOUNTS_GROUP)return null;
  if(selected==='TODAY_ACTION_LIST'||selected==='PERMISSION_TO_ISSUE_PAID')contact();
  else if(selected.startsWith('PARENT_MESSAGES')){const task=parentMessageTask(student);if(!task)return null;const reason=document.createElement('span');reason.textContent=task.label;line.append(reason);contact();add(task.sent?'\u2713 Message sent':'Message sent',task.sent?'Tap again to undo':'Mark the message as sent',button=>savePermissionWorkIssued(student,button,task.workType,task.key),task.sent);if(!diaryNeeded(student))return line;const diary=diaryWritten(student,task);add(diary?'\u2713 Diary written':'Diary written',diary?'Tap again to undo':'Mark the diary as written',button=>savePermissionWorkIssued(student,button,'DIARY_WRITTEN',task.key),diary);line.lastChild.classList.add('diary-mark');}
  else if(selected==='COLLECT_BACK_SLIP'){const done=workItemDone(student,selected)||String(student.slipCollectedKey||'')===effectivePermissionDate(student);add(done?'\u2713 Slip collected':'Mark slip collected',done?'Tap again to undo':'Mark the old slip as collected',button=>savePermissionWorkIssued(student,button,'SLIP_COLLECTED'),done);}
  return line.childNodes.length?line:null;
}
function showInchargeMotivation(){
  const group=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All');
  const el=document.getElementById('inchargeMotivation'),inline=document.getElementById('inchargeMotivationInline');
  const allowed=currentAccessGroups()||[group],students=allowed.flatMap(name=>Array.isArray(data?.groups?.[name])?data.groups[name]:[]);if(group==='All'||!students.length){if(el)el.textContent='';if(inline)inline.textContent='';return;}
  const cleared=students.filter(student=>countedClear(student)).length;
  const percentage=students.length?Math.round(cleared*100/students.length):0;
  let peers=[];
  if(isInChargeLogin())peers=(inchargeGroupProgress||[]).filter(item=>Number(item.students)>0&&Number(item.progressVersion)>=5).map(item=>({group:item.group,percentage:Number(item.percentage)||0}));
  else peers=ALL_SCHOOL_GROUPS.filter(name=>name!==group&&Array.isArray(data.groups?.[name])&&data.groups[name].length).map(name=>{const rows=data.groups[name],count=rows.filter(student=>countedClear(student)).length;return {group:name,percentage:Math.round(count*100/rows.length)};});
  const standings=[...peers.filter(item=>item.group!==group),{group,percentage}].sort((a,b)=>b.percentage-a.percentage);
  const best=standings[0],next=standings[1],tied=standings.filter(item=>item.percentage===percentage);
  const text=tied.length>1?`${tied.map(item=>item.group).join(' and ')} are tied: ${percentage}% of students are within the card limit.`:best?.group===group?(next?`${group} leads: ${percentage}% of students are within the card limit. Next is ${next.group} at ${next.percentage}%.`:`${group}: ${percentage}% of students are within the card limit.`):best?`${best.group} leads: ${best.percentage}% are within the card limit. ${group} has ${percentage}%.`:`${group}: ${percentage}% of students are within the card limit.`;
  if(el)el.textContent=text;if(inline)inline.textContent=text;
}
// The Update pop-up stays open with facts until the new figures are in. Staff
// can press "Keep working" at any time; the update carries on by itself.
let updatePopupStartedAt=0,updatePopupTimer=null,updatePopupEnding=null;
function setUpdatePopupText(title,message){document.getElementById('inchargeUpdateTitle').textContent=title;document.getElementById('inchargeUpdateMessage').textContent=message;}
function openUpdatePopup(title,message){
  const overlay=document.getElementById('inchargeUpdateOverlay');if(!overlay)return;
  clearTimeout(updatePopupEnding);updatePopupEnding=null;overlay.classList.remove('is-done');overlay.hidden=false;setUpdatePopupText(title,message);document.getElementById('inchargeUpdateButton').textContent='Keep working';
  if(!updatePopupTimer)updatePopupStartedAt=Date.now();
  const tick=()=>{const seconds=Math.floor((Date.now()-updatePopupStartedAt)/1000);document.getElementById('inchargeUpdateTimer').textContent=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;if(seconds>=900)closeUpdatePopup();};
  clearInterval(updatePopupTimer);updatePopupTimer=setInterval(tick,1000);tick();loginFactItemsCache=null;startInchargeFactRotation();
}
function closeUpdatePopup(){clearInterval(updatePopupTimer);updatePopupTimer=null;clearTimeout(updatePopupEnding);updatePopupEnding=null;stopInchargeFactRotation();const overlay=document.getElementById('inchargeUpdateOverlay');if(overlay){overlay.hidden=true;overlay.classList.remove('is-done');}}
function finishUpdatePopup(title,message){if(!updatePopupTimer)return;const old=/^(Everything|Payments)/.test(title)?oldFeeSchools():[];if(old.length){if(isInChargeLogin()){title=old[0].till?`Fees are till ${old[0].till}`:'New payments did not come';message='Please check with the office before telling a parent that fees are not paid.';}else message=`${message} Not included: ${old.map(item=>`${item.group}${item.till?` (till ${item.till})`:''}`).join(', ')}.`;}clearInterval(updatePopupTimer);updatePopupTimer=null;setUpdatePopupText(title,message);document.getElementById('inchargeUpdateTimer').textContent='';document.getElementById('inchargeUpdateButton').textContent='Close';document.getElementById('inchargeUpdateOverlay').classList.add('is-done');updatePopupEnding=setTimeout(closeUpdatePopup,4000);}
function dismissUpdatePopup(){if(loginStatsPreviewActive)skipLoginFacts();else closeUpdatePopup();}
function hideInchargeUpdateOverlay(force=false){
  if(loginRefreshInProgress&&!force)return;
  if(loginStatsPreviewActive&&!force){loginStatsDashboardReady=true;finishLoginStatsPreviewIfReady();return;}
  if(updatePopupTimer||updatePopupEnding){if(!sessionToken)closeUpdatePopup();else if(force)finishUpdatePopup('Could not update now','Your saved list is safe. Please try again in a few minutes.');return;}
  if(force){loginStatsPreviewActive=false;clearInterval(loginStatsTimer);loginStatsTimer=null;stopInchargeFactRotation();}
  const overlay=document.getElementById('inchargeUpdateOverlay');if(overlay)overlay.hidden=true;
}
// Update looks for new payments, which takes about a minute, for every login.
// The full read of all fees takes five and runs by itself at 00:00 and 12:00.
function startUpdate(){
  if(!sessionToken){lockWebsite();return;}
  const updateButton=document.getElementById('update'),selectedGroup=document.getElementById('groupFilter')?.value||'All';
  loginPaymentDeltaWarning='';openUpdatePopup('Checking new payments','Your list stays open. New payments will show by themselves.');
  if(!isInChargeLogin()&&KTS_SCHOOLS.includes(selectedGroup)){updateButton.disabled=true;updateButton.textContent='◌';refreshKtsFees({manual:true,popup:true});return;}
  // A check may already be running since login; show its progress instead.
  if(loginPaymentDeltaInFlight||pollTimer)return;
  updateButton.disabled=true;updateButton.textContent='◌';refreshInchargeFreshnessNotice();loginPaymentDeltaStarted=false;startLoginPaymentDelta({manual:true});
  if(!loginPaymentDeltaInFlight){restorePaymentRefreshButton();finishUpdatePopup('Opening the new figures','New payments were found a moment ago.');}
}

// A payment check normally takes about a minute. The time is counted from the
// start of this check, not from the login.
function beginPolling(){
  if(pollTimer)return;
  if(loginPaymentDeltaInFlight){clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=setTimeout(()=>{if(!loginPaymentDeltaInFlight)return;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;clearInterval(pollTimer);pollTimer=null;restorePaymentRefreshButton();loginStatsPaymentCheckDone=true;finishUpdatePopup('Still checking','New payments will show by themselves. You can keep working.');loginPaymentDeltaWarning='New payments are still being checked. Your saved student list remains available.';showLoginPaymentDeltaWarning();finishLoginStatsPreviewIfReady();},240000);}
  pollStatus();pollTimer=setInterval(pollStatus,4000);
}

// Another login can start a new check the moment this one ends. Then this page's
// own check is finished; it must not follow the next one and never say so.
let paymentCheckRequest='',paymentCheckAskedAt=0;
function followOwnCheck(result){
  const state=result.data||{};if(!result.ok||!loginPaymentDeltaInFlight||!state.requestId)return result;
  if(!paymentCheckRequest||state.requestId===paymentCheckRequest){paymentCheckRequest=state.requestId;return result;}
  return callApi('dashboardVersion').then(version=>{
    const saved=version.data||{},age=Date.parse(saved.serverTime)-Date.parse(saved.lastPaymentCheck);
    if(version.ok&&age<=performance.now()-paymentCheckAskedAt+30000)return {ok:true,data:{status:'success',paymentDelta:true,lastPaymentCheck:saved.lastPaymentCheck,changedReceipts:String(saved.revision||'')===String(data?.dashboardRevision||'')?0:1}};
    paymentCheckRequest=state.requestId;return result;
  });
}
function pollStatus(){
  if(pollInFlight)return;pollInFlight=true;
  callApi('status').then(followOwnCheck).then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not check update status.');
    const state=result.data||{};if(state.status==='failed')paymentCheckFailedAt=Date.now();else if(state.status==='success')paymentCheckFailedAt=0;if(state.lastPaymentCheck&&data)data.lastPaymentCheck=state.lastPaymentCheck;const labels={queued:'Update queued',running:'Checking latest payments',updating_sheet:'Saving student figures',success:'Update successful',failed:'Update failed',idle:'Saved figures ready'};
    if(loginPaymentDeltaInFlight&&state.paymentDelta===false){loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();}
    if(loginPaymentDeltaInFlight){if(['success','failed','idle'].includes(state.status)){clearInterval(pollTimer);pollTimer=null;clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=null;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();if(state.status==='success'){loginPaymentDeltaWarning='';const newReceipts=Number(state.newReceipts||0),changedReceipts=Number(state.changedReceipts||0),checkedAt=state.lastPaymentCheck||'';if(data&&checkedAt){data.lastPaymentCheck=checkedAt;cacheCurrentData();}if(!loginRefreshInProgress)finishUpdatePopup('Payments are up to date',newReceipts?`${newReceipts} new ${newReceipts===1?'payment':'payments'} found.`:changedReceipts?'The new figures are opening.':'No new payments since the last check.');status('Payments checked',`${newReceipts} new \u00b7 ${changedReceipts} changed${checkedAt?` \u00b7 Checked ${indiaTimeSeconds(checkedAt)}`:''}.`);loginStatsAwaitingDashboard=changedReceipts>0||newReceipts>0;if(loginStatsAwaitingDashboard){dashboardVersionVerificationAfterPayment=true;if(loginDashboardLoadsInFlight>0)paymentDashboardRefreshPending=true;else loadData();}else{dashboardVersionVerificationAfterPayment=false;loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();}}else{loginPaymentDeltaWarning=state.status==='failed'?'Recent payments could not be checked. Saved figures remain available.':'A full update is running, so the recent-payment check has not run yet.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();if(!data||data.dashboardStale)loadData({refresh:true});}return;}if(isInChargeLogin())refreshInchargeFreshnessNotice();else status('Checking recent payments','Your saved student list remains available while new receipts are checked.');return;}
    const currentLabel=labels[state.status]||'Update in progress';if(updatePopupTimer&&state.status==='updating_sheet')setUpdatePopupText('Almost done','Saving the new figures.');if(isInChargeLogin()){if(state.status!=='success'&&state.status!=='failed')refreshInchargeFreshnessNotice();}else status(currentLabel,publicUpdateMessage(state.message));
    if(state.lastPaymentCheck||state.lastSuccess){if(data){data.lastPaymentCheck=state.lastPaymentCheck||data.lastPaymentCheck;data.lastSuccess=state.lastSuccess||data.lastSuccess;}document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);}
    if(['success','failed','idle'].includes(state.status)){
      clearInterval(pollTimer);pollTimer=null;
      if(state.status==='success'){loginRefreshVerified=true;if(isInChargeLogin())refreshInchargeFreshnessNotice();loadData({refresh:true});}
      if(state.status==='failed'||state.status==='idle'){loginRefreshInProgress=false;document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';hideInchargeUpdateOverlay(true);if(state.status==='failed'){if(isInChargeLogin())setInchargeFreshnessNotice('Could not update payments.',{state:'failed',retry:true});else status('Update failed',publicUpdateMessage(state.message),true);}/* The complete list may be ready even though the payment check failed. */if(data&&(data.dashboardStale||data.financialDataUnavailable)){staleDashboardRetryCount=0;dashboardVersionVerificationAfterPayment=true;loadData({refresh:true});}}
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
  const message=safe(error&&error.message||'The school data service did not respond.');
  if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}
  clearInterval(pollTimer);pollTimer=null;document.getElementById('update').disabled=false;document.getElementById('update').textContent='↻';
  const detail=publicUpdateMessage(message),incharge=isInChargeLogin();status(data?'Saved balances available':'Data service unavailable',data?`Saved records are available. ${detail}`:incharge?'The group data service did not respond. Your saved figures will be checked again.':'School data is not available right now. Please retry UPDATE NOW.',true);
  if(data){data.dashboardStale=true;data.workflowWritable=false;renderData();}else{if(incharge)setInchargeFreshnessNotice('Could not load students.',{state:'failed',retry:true});document.getElementById('studentRows').innerHTML='<tr><td colspan="5" class="empty">Could not load students. Tap refresh to try again.</td></tr>'; }
}
function publicUpdateMessage(value){const text=safe(value),lower=text.toLowerCase();if(lower.includes('saved finance tabs')||lower.includes('last verified copy')||lower.includes('could not refresh the saved sheet data'))return 'Edunidhi is rebuilding the saved student list. Please try UPDATE NOW again if this continues.';return text||'The school data service did not respond.';}

function acceptLogin(){
  // Never accept session tokens from URL fragments. Older login links used
  // that handoff and could leave a bearer session visible in the address bar.
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  if(resumeDesk())return;
  sessionToken=sessionStorage.getItem('edunidhi_session')||'';
  pendingLoginGroup=sessionStorage.getItem('edunidhi_login_group')||'';
  const expiresAt=Number(sessionStorage.getItem('edunidhi_session_expires_at')||0);
  if(sessionToken&&Date.now()-savedActiveAt()>=IDLE_END){lockWebsite(IDLE_MESSAGE);}
  else if(sessionToken&&expiresAt>Date.now()){lastActiveAt=savedActiveAt();loginBootstrapRefreshAttempted=false;initialDashboardRetryCount=0;prepareManagementLoginDefaults();applyAccessVisibility();document.getElementById('pinOverlay').hidden=true;document.getElementById('loginAuditButton').disabled=false;document.getElementById('paymentAnalyticsButton').disabled=false;scheduleSessionLock(expiresAt);showLoginStatsPreview();loadData();}
  else if(sessionToken){lockWebsite('Your session expired. Enter the passcode again.');}
  else{status('Passcode required','Enter the passcode to open the finance data.');}
}

const MONTH_ORDER=['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'];
function defaultWorkMonth(){const month=indiaToday().getMonth();return MONTH_ORDER[(month+7)%12];}
function initInchargeMonthControl(){const slider=document.getElementById('inchargeMonthSlider');if(!slider)return;if(!selectedWorkMonth)selectedWorkMonth=defaultWorkMonth();const index=Math.max(0,MONTH_ORDER.indexOf(selectedWorkMonth));slider.value=String(index);showInchargeMonth();document.getElementById('inchargeMonthLabels').replaceChildren(...MONTH_ORDER.map(key=>{const label=document.createElement('span');label.textContent=key.slice(0,3);return label;}));}
// Every student is listed until someone moves the month slider.
let monthPicked=false,monthScope='ONLY';
function showInchargeMonth(){
  const label=document.getElementById('inchargeMonthCurrent'),scope=document.getElementById('monthScope');if(label)label.textContent=monthPicked?monthYear(selectedWorkMonth):(document.getElementById('permissionFilter')?.value||'ALL')==='ALL'?'All students':'This list only';if(!scope)return;
  const work=document.getElementById('permissionFilter')?.value||'ALL',listed=!data||data.financialDataUnavailable?null:work==='ALL'?allStudents().filter(student=>studentMatchesAccessGroup(student,document.getElementById('groupFilter')?.value||'All')):inchargeWorkStudents(work),short=selectedWorkMonth[0]+selectedWorkMonth.slice(1,3).toLowerCase();
  scope.replaceChildren(...[['ONLY',`Only ${short}`],['BEFORE',`${short} & before`]].map(([key,text])=>{
    const choice=document.createElement('button'),chosen=monthPicked&&monthScope===key;choice.type='button';choice.textContent=`${text}${listed?` (${listed.filter(student=>monthScopeMatches(student,key)).length.toLocaleString('en-IN')})`:''}`;choice.setAttribute('aria-pressed',String(chosen));
    // Tapping the chosen button again brings everyone back.
    choice.onclick=()=>{closeReportList();rowLimit=100;if(chosen)resetInchargeMonth();else{monthPicked=true;monthScope=key;monthGroupFilter='TILL';}showInchargeMonth();renderRows({refreshCounts:false});};return choice;
  }));
}
function resetInchargeMonth(){if(!monthPicked)return;monthPicked=false;monthScope='ONLY';selectedWorkMonth='';initInchargeMonthControl();}
function changeInchargeMonth(value){closeReportList();monthPicked=true;const index=Math.max(0,Math.min(11,Number(value)||0));selectedWorkMonth=MONTH_ORDER[index];showInchargeMonth();rowLimit=100;monthGroupFilter='TILL';renderRows({refreshCounts:false});}
const UNSCHEDULED_MONTH='UNSCHEDULED';
const MONTH_LABELS={JUN:'JUNE',JUL:'JULY',AUG:'AUGUST',SEP:'SEPTEMBER',SEPT:'SEPTEMBER',OCT:'OCTOBER',NOV:'NOVEMBER',DEC:'DECEMBER',JAN:'JANUARY',FEB:'FEBRUARY',MAR:'MARCH',APR:'APRIL'};
function componentMonth(label){const value=safe(label).trim().toUpperCase();if(MONTH_ORDER.includes(value))return value;return MONTH_LABELS[value]||'';}
function parseDate(value){if(value instanceof Date)return Number.isNaN(value.getTime())?null:new Date(value.getTime());const text=safe(value).trim();if(!text)return null;const known=parseDate.known||(parseDate.known=new Map()),time=known.get(text);if(time!==undefined)return time===null?null:new Date(time);const read=()=>{const strictDate=(year,month,day)=>{const date=new Date(year,month-1,day,12);return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day?date:null;};let match=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);if(match)return strictDate(Number(match[1]),Number(match[2]),Number(match[3]));match=text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);if(match)return strictDate(Number(match[3]),Number(match[2]),Number(match[1]));const parsed=new Date(text);return Number.isNaN(parsed.getTime())?null:parsed;},date=read();if(known.size>20000)known.clear();known.set(text,date?date.getTime():null);return date;}
function monthFromDate(value){const date=parseDate(value);return date?['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][date.getMonth()]:componentMonth(value);}
function dueMonth(item){const scheduled=monthFromDate(item.dueDate||item.due_date||item.dueMonth||item.due_month);if(scheduled)return scheduled;const text=safe(item.label||item.installment).toUpperCase(),matches=text.match(/\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T(?:EMBER)?)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\b/g);return matches?.length?componentMonth(matches[matches.length-1]):componentMonth(text)||UNSCHEDULED_MONTH;}
function displayGroup(value){const name=safe(value).replace(/[\u2013\u2014]/g,'-').trim();return name.toUpperCase().startsWith('CBSE')?'CBSE 1-10':name;}
const SCHOOL_GROUPS=['SSC KG','SSC 1-5','SSC 6-10','EUROKIDS','CBSE 1-10'];
const FOLLOWUP_GROUPS=['Kakatiya School','Sri Gayatri School'];
const ALL_SCHOOL_GROUPS=[...SCHOOL_GROUPS,...FOLLOWUP_GROUPS];
function liveRosterStudent(student){if(!student||typeof student!=='object')return false;const active=student.isActive??student.active;if(active===false||active===0||['false','0','no'].includes(safe(active).trim().toLowerCase()))return false;const state=safe(student.studentStatus||student.enrollmentStatus||student.status).trim().toUpperCase().replace(/[\s-]+/g,'_');return !['INACTIVE','CANCELLED','CANCELED','WITHDRAWN','DELETED'].includes(state);}
function allStudents(){const dashboard=data;if(!dashboard)return[];const names=Array.isArray(dashboard.groupNames)?dashboard.groupNames:[],seen=new Set(),students=[];for(const group of names){for(const student of Array.isArray(dashboard.groups?.[group])?dashboard.groups[group]:[]){if(!liveRosterStudent(student))continue;const groupKey=String(student.group||group).trim().toUpperCase(),admission=String(student.admission||'').trim().toUpperCase(),identity=`${groupKey}|${admission||String(student.name||'').trim().toUpperCase()}`;if(identity&&seen.has(identity))continue;if(identity)seen.add(identity);students.push(student);}}if(!isInChargeLogin())return students;return students.filter(student=>accessGroupHas(student.group));}
// The same father, however his name is spelt: "M. TEST RAJU" is "MODEL TESTRAJU".
const COMMON_NAMES=new Set('MOHAMMED MOHAMMAD MOHAMED SYED SYEDA SHAIK SHEIK KUMAR REDDY RAO GOUD SINGH KHAN SRI SAI NAIK NAYAK CHARY CHARI YADAV PRASAD LATE NULL'.split(' '));
function nameDistance(a,b){let row=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];}
function fatherWords(student){return safe(student.fatherName).toUpperCase().replace(/[^A-Z]+/g,' ').trim().split(' ').filter(word=>word&&!['LATE','NULL'].includes(word));}
function sameFather(a,b){
  const one=fatherWords(a),two=fatherWords(b);if(!one.length||!two.length)return true;
  const own=words=>words.filter(word=>word.length>2&&!COMMON_NAMES.has(word)),alike=(x,y)=>{const short=Math.min(x.length,y.length);return x===y||(short>=5&&nameDistance(x,y)<=(short>=8?2:1));};
  // One word in common is not enough when the other words differ: "T. DEMO KIRAN" is not "SAMPLE KIRAN".
  const left=own(one).filter(x=>!own(two).some(y=>alike(x,y))),right=own(two).filter(y=>!own(one).some(x=>alike(x,y)));
  if(left.length<own(one).length&&(!left.length||!right.length))return true;
  const joined=words=>words.filter(word=>word.length>2).join(''),x=joined(one),y=joined(two);
  if(x&&y&&(x===y||(Math.min(x.length,y.length)>=5&&(x.includes(y)||y.includes(x)))))return true;
  const start=words=>own(words).join('').slice(0,4);if(start(one).length===4&&start(one)===start(two))return true;
  // One father number and the same initial, such as "T. DEMOTH" and "T. DEMRU".
  const phone=normalizedIndianMobile(a.fatherMobile);return Boolean(phone)&&phone===normalizedIndianMobile(b.fatherMobile)&&one[0][0]===two[0][0];
}
// Children with a father or mother number in common are one family when their
// father is the same. Relatives also share numbers, so a number alone is not
// enough. One saved for more than five students is a school or office number.
let familyIndex=null;
function familyOf(student){
  const students=allStudents();if(!familyIndex||familyIndex.data!==data||familyIndex.size!==students.length){
    const byPhone=new Map(),group=new Map(),top=item=>{while(group.get(item)!==item)item=group.get(item);return item;};
    for(const item of students){group.set(item,item);for(const phone of new Set([item.fatherMobile,item.motherMobile,item.phone].map(normalizedIndianMobile).filter(Boolean)))byPhone.set(phone,[...(byPhone.get(phone)||[]),item]);}
    for(const list of byPhone.values())if(list.length>1&&list.length<6)list.forEach((item,index)=>{for(const other of list.slice(0,index))if(sameFather(item,other))group.set(top(item),top(other));});
    const families=new Map();for(const item of students){const key=top(item);families.set(key,[...(families.get(key)||[]),item]);}
    familyIndex={data,size:students.length,of:new Map(students.map(item=>[item,families.get(top(item))]))};
  }
  return familyIndex.of.get(student)||[student];
}
function usesTransport(student){return student.transport===true||(student.components||[]).some(item=>/transport|\bbus\b/i.test(`${item.feeHead||''} ${item.label||''}`));}
function lastYearDue(student){return studentComponents(student).some(item=>Number(item.amount||0)>0&&/\bold\b|carry ?over|previous year|last year|arrear/i.test(`${item.feeHead||''} ${item.label||''}`));}
// Joshi's schools do not mark families of two.
function studentMarks(student){
  if(data?.financialDataUnavailable)return[];const marks=[],children=familyOf(student).length;
  if(usesTransport(student))marks.push(['\u{1F68C}','Uses school transport']);if(lastYearDue(student))marks.push(['\u231B','Last year\u2019s fees are pending']);
  if(children>2)marks.push(['\u{1F9D2}'.repeat(Math.min(5,children)),`${children} children in this family`]);return marks;
}
function isExcludedLateFee(item){const head=safe(item.feeHead||item.fee_head).toLowerCase().replace(/[^a-z0-9]/g,'');return head.includes('schoolfeessclatefee')||head.includes('schoolfeelatefee');}
function paymentCountsAsPaid(entry){return safe(entry.status).trim()==='2'&&Number(entry.amount)>0;}
function yearlyReceiptAmount(entry){const lines=(entry.allocations||[]).filter(line=>Number(line.amount)>0),lineCents=lines.reduce((sum,line)=>sum+Math.round(Number(line.amount)*100),0),receiptCents=Math.round(Number(entry.amount||0)*100),reconciled=lines.length>0&&String(entry.allocationStatus||'').startsWith('reconciled')&&lineCents===receiptCents;if(!reconciled)return {amount:0,exact:false};return {amount:lines.filter(line=>!isExcludedLateFee({feeHead:line.fee_head})).reduce((sum,line)=>sum+Number(line.amount||0),0),exact:true};}
function studentPayments(student){return (student.ledger||[]).filter(paymentCountsAsPaid);}
function currentAcademicYearPayments(student){return studentPayments(student).filter(item=>item.currentAcademicYear!==false);}
// A SchoolKnot receipt that names no fee is not shown as the last payment. One of
// the last two days still counts while its details have not been read.
function lastPaidCounts(student,entry){const status=String(entry.allocationStatus||'');return KTS_SCHOOLS.includes(safe(student.group))||(status!=='allocation_unavailable'&&(status!=='allocation_not_loaded'||(Number(entry.paymentTimestampMs)||parseDate(entry.date)?.getTime()||0)>Date.now()-2*86400000));}
function latestPayment(student){const ledgerLatest=currentAcademicYearPayments(student).slice().sort((a,b)=>(Number(b.paymentTimestampMs)||parseDate(b.date)?.getTime()||0)-(Number(a.paymentTimestampMs)||parseDate(a.date)?.getTime()||0))[0]||null,saved=student.latestPayment;if(!saved)return ledgerLatest;if(!ledgerLatest)return saved;return (Number(ledgerLatest.paymentTimestampMs)||parseDate(ledgerLatest.date)?.getTime()||0)>(Number(saved.paymentTimestampMs)||parseDate(saved.date)?.getTime()||0)?ledgerLatest:saved;}
// Only for the Last paid column and the ledger card. All counts use latestPayment, so nobody who paid is missed.
function shownPayment(student){
  const latest=latestPayment(student);if(!latest||lastPaidCounts(student,latest))return latest;
  const time=entry=>Number(entry?.paymentTimestampMs)||parseDate(entry?.date)?.getTime()||0;
  return [student.shownPayment,...currentAcademicYearPayments(student).filter(entry=>lastPaidCounts(student,entry))].filter(Boolean).sort((a,b)=>time(b)-time(a))[0]||null;
}
function lastPaidLabel(payment){const date=parseDate(payment?.date),dateText=date?`${String(date.getDate()).padStart(2,'0')} ${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][date.getMonth()]}`:safe(payment?.date),monthMatch=safe(payment?.feeMonth).match(/^(\d{4})-(\d{2})$/),month=monthMatch?['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][Number(monthMatch[2])-1]:'';return dateText+(month?` - ${month}`:'');}
function totalPaid(student){return Number.isFinite(Number(student.totalPaid))?Number(student.totalPaid):currentAcademicYearPayments(student).reduce((sum,item)=>sum+Number(item.amount||0),0);}
function paidInCurrentAcademicYear(student){return totalPaid(student);}
function studentComponents(student){let value=studentComponentsCache.get(student);if(!value){value=(student.components||[]).filter(item=>!isExcludedLateFee(item));studentComponentsCache.set(student,value);}return value;}
// Three short words open a whole list: bus, old and third.
function studentSearchMatches(student,query){if(query==='bus'||query==='transport')return usesTransport(student);if(query==='old')return lastYearDue(student);if(query==='third')return familyOf(student).length>2;return studentSearchText(student).includes(query);}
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
// A small balance within the fee limit: the student gets a card, and the
// permission runs by itself till the 5th of the month after the unpaid month.
function smallDue(student){return studentDueStatus(student)==='WITHIN_TOLERANCE';}
function smallDueTill(student){
  const today=indiaToday(),amounts=pastDueMonthAmounts(student),unpaid=MONTH_ORDER.filter(month=>Number(amounts[month]||0)>0).pop(),fifth=(year,month)=>new Date(year,month,5,12);
  let till=fifth(today.getFullYear(),today.getMonth()+(today.getDate()>5?1:0));
  if(unpaid){const month=(MONTH_ORDER.indexOf(unpaid)+5)%12,next=fifth(today.getFullYear()-(month>today.getMonth()?1:0),month+1);if(next>till)till=next;}
  const saved=latestRecordedPermissionDate(student),automatic=toIsoDate(till);return saved>automatic?saved:automatic;
}
function effectivePermissionDate(student){
  if(smallDue(student))return smallDueTill(student);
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
function temporaryAuthorizationActive(student,type){const item=student?.temporaryAuthorizations?.[type]||student?.[type==='MUST_HOLD_CARD'?'cardHoldAuthorization':'oneDayPermissionAuthorization'],today=typeof toIsoDate==='function'&&typeof indiaToday==='function'?toIsoDate(indiaToday()):new Date().toISOString().slice(0,10);return Boolean((item?.eventKey||item?.saving)&&!item?.revokedAt&&String(item.expiresOn||'').slice(0,10)>=today);}
// One day counts only when no later date is running.
function oneDayPermissionActive(student){return (typeof temporaryAuthorizationActive==='function'&&temporaryAuthorizationActive(student,'ONE_DAY_PERMISSION'))&&student?.oneDayPermissionAuthorization?.commitmentConfirmed!==false&&pastDueTotal(student)>studentToleranceFor(student)&&!(effectivePermissionDate(student)>toIsoDate(indiaToday()));}
function studentTier(student){let value=studentTierCache.get(student);if(value!==undefined)return value;const sendAfterExpiry=sendStands(student);if(pastDueTotal(student)<=studentToleranceFor(student))value=cardAlreadyIssued(student)?'CARD_ISSUED':'ID_CARD';else if(typeof oneDayPermissionActive==='function'&&oneDayPermissionActive(student))value=student.oneDayPermissionAuthorization?.originalAction==='SEND'?'SEND':'STOP';else if(permissionSlipEligible(student)||permissionIsActive(student))value='PERMISSION_SLIP';else value=sendAfterExpiry?'SEND':'STOP';studentTierCache.set(student,value);return value;}
// Every percentage of clear students is counted like the first card: within the
// tolerance, or allowed by the office to keep the card.
function countedClear(student){return biometricCardWorkEligible(student);}
function feeClearanceEligible(student){return pastDueTotal(student)<=studentToleranceFor(student);}
function studentDueStatus(student){let value=studentDueStatusCache.get(student);if(value!==undefined)return value;const dueCents=Math.round(pastDueTotal(student)*100),toleranceCents=Math.round(studentToleranceFor(student)*100);value=dueCents===0?'NO_DUE':dueCents<=toleranceCents?'WITHIN_TOLERANCE':'DUE';studentDueStatusCache.set(student,value);return value;}
function invalidateStudentMetrics(student){if(!student)return;pastDueTotalCache.delete(student);automaticPermissionDateCache.delete(student);studentTierCache.delete(student);studentDueStatusCache.delete(student);permissionRecordsCache.delete(student);}
function indiaTodayKey(){const now=Date.now();if(indiaTodayCacheKey&&now<indiaTodayCacheUntil)return indiaTodayCacheKey;const parts=INDIA_TODAY_PARTS_FORMATTER.formatToParts(new Date(now)),get=type=>Number(parts.find(part=>part.type===type)?.value||0),year=get('year'),month=get('month'),day=get('day');if(!year||!month||!day)return '';indiaTodayCacheKey=`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;indiaTodayCacheUntil=Date.UTC(year,month-1,day+1)-330*60*1000;return indiaTodayCacheKey;}
function indiaToday(){const key=indiaTodayKey().split('-').map(Number);return key.length===3?new Date(key[0],key[1]-1,key[2],12):new Date();}
function dayFromToday(days){const date=indiaToday();date.setDate(date.getDate()+days);return toIsoDate(date);}
function indiaDateKey(value){const known=indiaDateKey.known||(indiaDateKey.known=new Map()),at=value instanceof Date?value.getTime():value,saved=known.get(at);if(saved!==undefined)return saved;const date=parseDate(value),key=date?INDIA_DATE_KEY_FORMATTER.format(date):'';if(known.size>20000)known.clear();known.set(at,key);return key;}
function bulkPermissionEvent(student){const source=String(student.permissionDateSource||'').toUpperCase(),date=toIsoDate(student.permissionDate),changedAt=String(student.permissionDateUpdatedAt||'');if(!['BULK','MANUAL_BULK'].includes(source)||!date||indiaDateKey(changedAt)!==indiaDateKey(indiaToday())||pastDueTotal(student)<=studentToleranceFor(student))return null;return {permissionDate:date,changedAt,source:'BULK'};}
// A bulk permission changes the deadline; it does not mean staff physically
// handed out a slip. Keep the bulk work key stable after the day it was saved
// so an old payment-issued marker can never make that bulk slip look issued.
function bulkPermissionSlipKey(student){const source=String(student.permissionDateSource||'').toUpperCase(),permissionDate=toIsoDate(student.permissionDate),changedAt=String(student.permissionDateUpdatedAt||'');if(!['BULK','MANUAL_BULK'].includes(source)||!permissionDate||!changedAt||pastDueTotal(student)<=studentToleranceFor(student))return '';return `BULK_PERMISSION|${permissionDate}|${changedAt}`;}
function permissionGivenTodayEvent(student){const today=indiaDateKey(indiaToday()),history=(student.permissionHistory||[]).filter(item=>Boolean(item.permissionDate)&&indiaDateKey(item.changedAt)===today&&!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase()));if(!['BULK','MANUAL_BULK'].includes(String(student.permissionDateSource||'').toUpperCase())&&student.permissionDate&&indiaDateKey(student.permissionDateUpdatedAt)===today)history.push({permissionDate:student.permissionDate,changedAt:student.permissionDateUpdatedAt,source:'MANUAL'});const bulk=bulkPermissionEvent(student);if(bulk)history.push(bulk);history.sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0));return history[history.length-1]||null;}
function permissionGivenToday(student){return pastDueTotal(student)>studentToleranceFor(student)&&Boolean(permissionGivenTodayEvent(student));}
function permissionExpiresTomorrow(student){if(pastDueTotal(student)<=studentToleranceFor(student))return false;const expiry=effectivePermissionDate(student);if(!expiry)return false;const tomorrow=indiaToday();tomorrow.setDate(tomorrow.getDate()+1);return expiry===toIsoDate(tomorrow);}
function permissionRecords(student){let cached=permissionRecordsCache.get(student);if(cached)return cached;const allHistory=(student.permissionHistory||[]),history=allHistory.filter(item=>!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase())).slice().sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0)),seen=new Set(),records=[];history.forEach(item=>{const date=toIsoDate(item.permissionDate);if(date&&!seen.has(date)){seen.add(date);records.push({date,changedAt:item.changedAt||''});}});const saved=toIsoDate(student.permissionDate),savedEvent=allHistory.slice().reverse().find(item=>toIsoDate(item.permissionDate)===saved),savedSource=String(student.permissionDateSource||savedEvent?.source||'').toUpperCase(),isBulkDate=['BULK','MANUAL_BULK'].includes(savedSource);if(saved&&!isBulkDate&&!seen.has(saved)){seen.add(saved);records.push({date:saved,changedAt:''});}permissionRecordsCache.set(student,records);return records;}
function permissionExpiredYesterday(student){if(pastDueTotal(student)<=studentToleranceFor(student)||!noPaymentSincePermission(student))return false;const yesterday=indiaToday();yesterday.setDate(yesterday.getDate()-1);return effectivePermissionDate(student)===toIsoDate(yesterday);}
function expiredPermissions(student){if(pastDueTotal(student)<=studentToleranceFor(student)||!noPaymentSincePermission(student))return false;const expiry=effectivePermissionDate(student),yesterday=indiaToday();yesterday.setDate(yesterday.getDate()-1);return Boolean(expiry)&&expiry<toIsoDate(yesterday);}
function paymentReceivedInWorkWindow(student){return Number(student.work7DayPaymentCount||0)>0;}
function currentYearPaymentWorkKey(student){const partial=String(student.partialPaymentEventKey||'');if(partial)return partial;const recent=String(student.work7DayPaymentKey||'');if(recent)return recent;const payment=latestPayment(student);if(!payment||totalPaid(student)<=0)return '';const paymentTime=Number(payment.paymentTimestampMs)||paymentTimestamp(student),cents=Math.round(Number(payment.amount||0)*100),receipt=String(payment.receiptNumber||`${payment.date||''}|${payment.paymentMode||''}`);return paymentTime&&receipt?`${receipt}|${paymentTime}|${cents}`:'';}
function biometricCardToIssue(student){return biometricCardWorkEligible(student)&&!cardAlreadyIssued(student);}
function biometricCardWorkEligible(student){return (typeof temporaryAuthorizationActive==='function'&&temporaryAuthorizationActive(student,'MUST_HOLD_CARD'))||pastDueTotal(student)<=studentToleranceFor(student);}
// After a part payment, a date that ended the very day it was saved gave the
// parent no time (an empty phone calendar offers today). It counts as not given
// for a week after the payment, so the student is asked a new date, not stopped.
function paymentDateGaveNoTime(student){
  const till=latestRecordedPermissionDate(student);if(!till||!student.partialPaymentEventKey||!paymentReceivedInWorkWindow(student)||toIsoDate(student.partialPaymentReviewDate)!==till||till>=toIsoDate(indiaToday()))return false;
  const saved=[{permissionDate:student.permissionDate,changedAt:student.permissionDateUpdatedAt},...(student.permissionHistory||[])].filter(item=>toIsoDate(item.permissionDate)===till&&item.changedAt).map(item=>indiaDateKey(item.changedAt)).sort().pop();
  return Boolean(saved)&&till<=saved;
}
// A date given after the part payment, to one student or to many together, is
// the new date. A date given before the payment is still asked again once it ends.
function dateGivenAfterPart(student){return Boolean(student.partialPaymentEventKey&&toIsoDate(student.permissionDate))&&Date.parse(student.permissionDateUpdatedAt||'')>paymentTimestamp(student);}
function partDateNeeded(student){return Boolean(student.partialPaymentReviewPending)&&!dateGivenAfterPart(student);}
// A part payment needs a new slip: until the new date is saved, or for a week
// after a payment made since the last permission.
function paidPermissionWorkEligible(student){const partialKey=String(student.partialPaymentEventKey||'');if((typeof temporaryAuthorizationActive==='function'&&temporaryAuthorizationActive(student,'MUST_HOLD_CARD'))||(typeof oneDayPermissionActive==='function'&&oneDayPermissionActive(student))||pastDueTotal(student)<=studentToleranceFor(student)||permissionGivenToday(student))return false;if(partialKey)return !(student.partialPaymentReviewDate||dateGivenAfterPart(student))||paymentDateGaveNoTime(student);return totalPaid(student)>0&&paymentReceivedInWorkWindow(student)&&Boolean(effectivePermissionDate(student))&&!noPaymentSincePermission(student);}
function permissionSlipEligible(student){if((typeof temporaryAuthorizationActive==='function'&&temporaryAuthorizationActive(student,'MUST_HOLD_CARD'))||(typeof oneDayPermissionActive==='function'&&oneDayPermissionActive(student)))return false;return Boolean(bulkPermissionSlipKey(student)&&hasValidCurrentPermission(student))||paidPermissionWorkEligible(student);}
// Establish the permission/slip population independently first. A valid
// current permission always protects a student from Action List, including
// when an older history entry or derived deadline says it expired.
function permissionSlipPopulationEligible(student){return cardToCollectBackEligible(student)&&!(typeof oneDayPermissionActive==='function'&&oneDayPermissionActive(student))&&(permissionIsActive(student)||permissionSlipEligible(student));}
// One slip per permission date or payment. The key must not change by itself
// from one day to the next, or an issued slip would come back as pending.
function permissionSlipKey(student){const expiry=effectivePermissionDate(student),partialKey=String(student.partialPaymentEventKey||''),reviewed=toIsoDate(student.partialPaymentReviewDate);if(partialKey&&reviewed===expiry)return partialKey;if(partialKey&&!reviewed&&!dateGivenAfterPart(student))return expiry?`SLIP|${expiry}|${partialKey}`:partialKey;const bulkKey=bulkPermissionSlipKey(student);if(bulkKey)return bulkKey;const given=(student.permissionHistory||[]).filter(item=>!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase())&&toIsoDate(item.permissionDate)===expiry&&item.changedAt).sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0)).pop(),unpaid=noPaymentSincePermission(student);if(given&&expiry&&unpaid)return `NO_PAYMENT|${expiry}|${indiaDateKey(given.changedAt)}`;return (!partialKey&&!unpaid&&currentYearPaymentWorkKey(student))||(expiry?`SLIP|${expiry}`:'');}
// These schools keep no slip record, so nothing waits for staff there.
function noSlipGroup(group){return ['SSC KG','EUROKIDS','SRI GAYATRI SCHOOL'].includes(String(group||'').toUpperCase());}
function slipWorkEligible(student){return !noSlipGroup(student.group)&&permissionSlipPopulationEligible(student);}
// There the same card shows who has a date running, so the cards add up to everyone.
function noSlipView(){return noSlipGroup(isInChargeLogin()?currentAccessGroup():document.getElementById('groupFilter')?.value||'All');}
function permissionToIssueToday(student){return !noSlipGroup(student.group)&&permissionSlipPopulationEligible(student)&&String(student.permissionWorkIssuedPaymentKey||'')!==permissionSlipKey(student);}
function permissionGivenTodayMessageKey(student){const event=permissionGivenTodayEvent(student);return event?`GIVEN_MESSAGE|${toIsoDate(event.permissionDate)}|${event.changedAt}`:'';}
function permissionGivenTodayToMessage(student){const key=permissionGivenTodayMessageKey(student);return permissionGivenToday(student)&&Boolean(key)&&String(student.permissionGivenTodayMessageKey||'')!==key;}
function permissionExpiringTomorrowWorkKey(student){return permissionExpiresTomorrow(student)?effectivePermissionDate(student):'';}
function permissionExpiringTomorrowToMessage(student){const key=permissionExpiringTomorrowWorkKey(student);return Boolean(key)&&String(student.expiringTomorrowMessageKey||'')!==key;}
// Staff began to mark messages as sent on this day; older ones are not known.
const MESSAGES_STAY_FROM='2026-12-28';
// Waiting messages and diaries stay for the last seven days only.
function messagesWaitFrom(){const date=indiaToday();date.setDate(date.getDate()-7);const day=toIsoDate(date);return day>MESSAGES_STAY_FROM?day:MESSAGES_STAY_FROM;}
// The reasons to message a parent, most important first. A student who owes
// nothing (within the fee limit) is never messaged.
function parentMessageReasons(student){
  if(pastDueTotal(student)<=studentToleranceFor(student))return [];
  const reasons=[],add=(category,workType,key,savedKey,sentAt,messageType,label)=>{if(!key)return;const saved=String(savedKey||''),parts=saved.split('|'),receipt=String(key).split('|')[0],sent=saved===key||(workType==='PARTIAL_PAYMENT_MESSAGE'?Boolean(receipt)&&parts[0]===receipt:parts[0]==='PERMISSION'&&parts[1]===key);reasons.push({category,workType,key,sent,sentAt:sent?String(sentAt||''):'',messageType,label});};
  const expiry=effectivePermissionDate(student),dayFromToday=days=>{const date=indiaToday();date.setDate(date.getDate()+days);return toIsoDate(date);};
  if(oneDayPermissionActive(student)){add('PERMISSION_GIVEN_TODAY','GIVEN_MESSAGE',String((student.oneDayPermissionAuthorization||student.temporaryAuthorizations?.ONE_DAY_PERMISSION)?.eventKey||''),student.permissionGivenTodayMessageKey,student.permissionGivenTodayMessageSentAt,'ONE_DAY_COMMITMENT','One day permission');}
  if(paymentReceivedInWorkWindow(student))add('PARTIAL_PAYMENT_RECEIVED','PARTIAL_PAYMENT_MESSAGE',String(student.partialPaymentEventKey||student.work7DayPaymentKey||''),student.partialPaymentMessageKey,student.partialPaymentMessageSentAt,'PARTIAL_PAYMENT','Paid in last 7 days');
  if(!oneDayPermissionActive(student)){
    if(permissionGivenToday(student))add('PERMISSION_GIVEN_TODAY','GIVEN_MESSAGE',permissionGivenTodayMessageKey(student),student.permissionGivenTodayMessageKey,student.permissionGivenTodayMessageSentAt,'PERMISSION_CONFIRMATION','Permission given today');
    if(expiry&&expiry===dayFromToday(1))add('PERMISSION_EXPIRING_TOMORROW','MESSAGE',expiry,student.expiringTomorrowMessageKey,student.expiringTomorrowMessageSentAt,'PERMISSION_EXPIRY','Permission ends tomorrow');
    if(expiry&&expiry===dayFromToday(-1))add('PERMISSION_EXPIRED','SLIP_MESSAGE',expiry,student.slipCollectedMessageKey,student.slipCollectedMessageSentAt,'PERMISSION_EXPIRED','Permission ended yesterday');
    else{const oneDay=oneDayAuthorization(student);if(oneDay?.eventKey&&!oneDay.revokedAt&&oneDay.commitmentConfirmed!==false&&toIsoDate(oneDay.expiresOn)===dayFromToday(-1)&&!(expiry>=dayFromToday(0)))add('PERMISSION_EXPIRED','SLIP_MESSAGE',`ONE_DAY_EXPIRED|${oneDay.eventKey}`,student.slipCollectedMessageKey,student.slipCollectedMessageSentAt,'ONE_DAY_FOLLOW_UP','One day permission ended yesterday');}
    // A message nobody sent does not disappear at midnight. It waits until it is
    // sent, the fees are paid, a new date replaces it, a later message went, or seven days pass.
    const lastSent=Math.max(0,...['permissionGivenTodayMessage','expiringTomorrowMessage','slipCollectedMessage','partialPaymentMessage'].map(field=>student[`${field}Key`]&&Date.parse(student[`${field}SentAt`]||'')||0));
    const waitFrom=messagesWaitFrom(),wait=(category,since,workType,key,savedKey,sentAt,messageType,label)=>{const at=Date.parse(since);if(Number.isFinite(at)&&(lastSent<at||String(savedKey||'')===key))add(category,workType,key,savedKey,sentAt,messageType,label);},from=day=>`${day}T00:00:00+05:30`,older=day=>Boolean(day)&&day>=waitFrom&&day<dayFromToday(-1);
    const oneDay=oneDayAuthorization(student),oneDayEnd=oneDay?.eventKey&&!oneDay.revokedAt&&oneDay.commitmentConfirmed!==false?toIsoDate(oneDay.expiresOn):'',givenAt=String(student.permissionDateUpdatedAt||''),givenDay=givenAt?indiaDateKey(givenAt):'';
    if(older(expiry)&&!(oneDayEnd>expiry))wait('PERMISSION_EXPIRED',from(expiry),'SLIP_MESSAGE',expiry,student.slipCollectedMessageKey,student.slipCollectedMessageSentAt,'PERMISSION_EXPIRED',`Permission ended ${shortDayMonth(expiry)}`);
    else if(older(oneDayEnd)&&!(expiry>=oneDayEnd))wait('PERMISSION_EXPIRED',from(oneDayEnd),'SLIP_MESSAGE',`ONE_DAY_EXPIRED|${oneDay.eventKey}`,student.slipCollectedMessageKey,student.slipCollectedMessageSentAt,'ONE_DAY_FOLLOW_UP',`One day permission ended ${shortDayMonth(oneDayEnd)}`);
    if(expiry&&expiry===dayFromToday(0)&&!permissionGivenToday(student))wait('PERMISSION_ENDING_TODAY',from(dayFromToday(-1)),'MESSAGE',expiry,student.expiringTomorrowMessageKey,student.expiringTomorrowMessageSentAt,'PERMISSION_EXPIRY','Permission ends today');
    else if(expiry>dayFromToday(1)&&toIsoDate(student.permissionDate)===expiry&&givenDay>=waitFrom&&givenDay<dayFromToday(0))wait('PERMISSION_GIVEN_TODAY',givenAt,'GIVEN_MESSAGE',`GIVEN_MESSAGE|${expiry}|${givenAt}`,student.permissionGivenTodayMessageKey,student.permissionGivenTodayMessageSentAt,'PERMISSION_CONFIRMATION',`Permission given ${shortDayMonth(givenDay)}`);
  }
  return reasons;
}
// One message per parent per day: the first reason not already sent before today.
function parentMessageTask(student){const today=indiaDateKey(indiaToday());for(const reason of parentMessageReasons(student)){if(!reason.sent||(reason.sentAt&&indiaDateKey(reason.sentAt)===today))return {...reason,due:true};}return diaryLeftTask(student);}
// The last message was sent but its diary is not written: the student stays till
// it is, and stays that day as finished. A newer message replaces an older one.
function diaryLeftTask(student){
  if(pastDueTotal(student)<=studentToleranceFor(student))return null;
  const last=[['GIVEN_MESSAGE','permissionGivenTodayMessage','PERMISSION_CONFIRMATION'],['MESSAGE','expiringTomorrowMessage','PERMISSION_EXPIRY'],['SLIP_MESSAGE','slipCollectedMessage','PERMISSION_EXPIRED'],['PARTIAL_PAYMENT_MESSAGE','partialPaymentMessage','PARTIAL_PAYMENT']]
    .map(([workType,field,messageType])=>({workType,key:String(student[`${field}Key`]||''),sentAt:String(student[`${field}SentAt`]||''),messageType})).filter(item=>item.key&&Date.parse(item.sentAt)&&indiaDateKey(item.sentAt)>=messagesWaitFrom()).sort((a,b)=>Date.parse(a.sentAt)-Date.parse(b.sentAt)).pop();
  if(!last||(diaryWritten(student,last)&&indiaDateKey(student.diaryWrittenAt)!==indiaDateKey(indiaToday())))return null;
  if(last.key.startsWith('ONE_DAY_PERMISSION|'))last.messageType='ONE_DAY_COMMITMENT';else if(last.key.startsWith('ONE_DAY_EXPIRED|'))last.messageType='ONE_DAY_FOLLOW_UP';
  const today=toIsoDate(indiaToday()),category={GIVEN_MESSAGE:'PERMISSION_GIVEN_TODAY',SLIP_MESSAGE:'PERMISSION_EXPIRED',PARTIAL_PAYMENT_MESSAGE:'PARTIAL_PAYMENT_RECEIVED'}[last.workType]||(last.key<today?'PERMISSION_EXPIRED':last.key===today?'PERMISSION_ENDING_TODAY':'PERMISSION_EXPIRING_TOMORROW');
  return {...last,category,sent:true,label:`Message sent ${shortDayMonth(indiaDateKey(last.sentAt))}`,due:true};
}
// The date a one day message is about. The student's older date is a different permission.
function messageTillDate(student){const task=parentMessageTask(student);return ['ONE_DAY_FOLLOW_UP','ONE_DAY_COMMITMENT'].includes(task?.messageType)?toIsoDate(oneDayAuthorization(student)?.expiresOn):'';}
// Tied to today's message, so the mark never carries over to another day's one.
// SSC KG, EUROKIDS and Sri Gayatri write no diaries (owner, 30 Dec 2026): the message alone finishes the work.
function diaryNeeded(student){return !noSlipGroup(student?.group);}
function diaryWritten(student,task){if(!diaryNeeded(student))return true;const written=String(student?.diaryWrittenKey||''),key=String(task?.key||'');return Boolean(key&&(written===key||(task.workType==='PARTIAL_PAYMENT_MESSAGE'&&written.split('|')[0]===key.split('|')[0])));}
// A student stays in the list until the message is sent and the diary is written.
function parentMessageToday(student){const task=parentMessageTask(student);return Boolean(task?.due&&!(task.sent&&diaryWritten(student,task)));}
function parentMessageSentToday(student){const task=parentMessageTask(student);return Boolean(task?.due&&task.sent&&diaryWritten(student,task));}
// Everyone who owes fees is either in Slips to Issue or in the Action List.
function inchargeActionNeeded(student){return cardToCollectBackEligible(student)&&!permissionSlipPopulationEligible(student);}
// No permission means STOP. SEND stays every day until staff change it, or until
// a new date is given and that date is also over. SEND marks from before this
// rule (28 Dec 2026) were only for their own day.
const SEND_STAYS_FROM='2026-12-28';
function sendStands(student){const day=indiaDateKey(student.manualActionUpdatedAt),expiry=effectivePermissionDate(student);return String(student.manualActionState||'').toUpperCase()==='SEND'&&Boolean(day)&&day>=SEND_STAYS_FROM&&(!expiry||day>expiry);}
function actionDecision(student){if(noCardWorkflowGroup(student.group))return '';if(oneDayPermissionActive(student))return 'ONE_DAY';return inchargeActionNeeded(student)?(sendStands(student)?'SEND':'STOP'):'';}
// A permission that ended in the last two school days is STOP TILL PRAYER, later
// it is STOP. Sundays and holidays are not counted, so Monday still has Friday's.
// Only the page says so: the saved choice stays STOP.
const PRAYER_DAYS=2;
let prayerFromDay='',prayerFromIso='';
function prayerFrom(){const today=toIsoDate(indiaToday());if(prayerFromDay!==today){let day=indiaToday();for(let i=0;i<PRAYER_DAYS;i++)day=parseDate(lastSchoolDay(day).iso);prayerFromIso=toIsoDate(day);prayerFromDay=today;}return prayerFromIso;}
function stopTillPrayer(student){if(!inchargeActionNeeded(student)||['SEND','ONE_DAY'].includes(actionDecision(student)))return false;const till=effectivePermissionDate(student);return Boolean(till)&&till>=prayerFrom()&&till<toIsoDate(indiaToday());}
function actionGroup(student){return stopTillPrayer(student)?'PRAYER':actionDecision(student);}
let renderedDay='';
function refreshForNewDay(){const day=indiaTodayKey(),changed=Boolean(renderedDay)&&day!==renderedDay;renderedDay=day;if(!changed||!data)return;allStudents().forEach(invalidateStudentMetrics);renderRows({refreshCounts:true});renderPermissionActions();}
setInterval(refreshForNewDay,15000);
function todayWorkCategory(student){if(biometricCardToIssue(student))return 'BIOMETRIC_TO_ISSUE';if((typeof oneDayPermissionActive==='function'&&oneDayPermissionActive(student))||permissionGivenToday(student))return 'GIVEN_TODAY';if(paidPermissionWorkEligible(student))return 'PERMISSION_TO_ISSUE_PAID';if(permissionExpiredYesterday(student))return 'EXPIRED_YESTERDAY';if(expiredPermissions(student))return 'EXPIRED_PERMISSIONS';if(permissionExpiresTomorrow(student))return 'EXPIRING_TOMORROW';return '';}
function cardToCollectBackEligible(student){return !(typeof temporaryAuthorizationActive==='function'&&temporaryAuthorizationActive(student,'MUST_HOLD_CARD'))&&pastDueTotal(student)>studentToleranceFor(student);}
// Many cards were handed out before issue records existed, so everyone who
// owes fees stays here until staff mark the card as collected back.
function cardToCollectBack(student){return cardToCollectBackEligible(student)&&String(student.cardStatus||'').toUpperCase()!=='COLLECTED';}
function slipExpiredToCollectEligible(student){if(noSlipGroup(student.group))return false;const expiry=effectivePermissionDate(student),tier=studentTier(student);return pastDueTotal(student)>studentToleranceFor(student)&&Boolean(expiry)&&expiry<toIsoDate(indiaToday())&&(tier==='STOP'||tier==='SEND');}
function slipExpiredToCollect(student){const expiry=effectivePermissionDate(student);return slipExpiredToCollectEligible(student)&&String(student.slipCollectedKey||'')!==expiry;}
// Only Nov = November is pending and nothing before it. Nov & before = anything pending up to November.
function inchargeMonthMatches(student){return !monthPicked||monthScopeMatches(student,monthScope);}
function monthScopeMatches(student,scope){const chosen=MONTH_ORDER.indexOf(selectedWorkMonth);if(chosen<0)return true;const first=firstPendingMonth(student);return scope==='BEFORE'?first<=chosen:first===chosen;}
// The oldest unpaid month, for the month buttons and "Did you know?" alike, so
// the two never disagree. -1 = dues without a month, Infinity = nothing pending.
// A balance within the tolerance is no due, so only later fees count then.
function firstPendingMonth(student){
  const amounts=monthAmounts(student),past=feeClearanceEligible(student)?pastDueMonthAmounts(student):{},owes=month=>Number(amounts[month]||0)-Number(past[month]||0)>0.001;
  if(owes(UNSCHEDULED_MONTH))return -1;const first=MONTH_ORDER.findIndex(owes);return first<0?Infinity:first;
}
function noCardWorkflowGroup(group){return ['SSC KG','EUROKIDS','SRI GAYATRI SCHOOL'].includes(String(group||'').toUpperCase());}
// These schools give no cards, so the same lists carry plain names there.
function noCardView(){return noCardWorkflowGroup(isInChargeLogin()?currentAccessGroup():document.getElementById('groupFilter')?.value||'All');}
const WORK_TITLES={BIOMETRIC_TO_ISSUE:'CARDS TO ISSUE',COLLECT_BACK_CARD:'CARDS TO COLLECT BACK',PERMISSION_TO_ISSUE_PAID:'SLIPS TO ISSUE',TODAY_ACTION_LIST:'ACTION LIST',COLLECT_BACK_SLIP:'SLIPS TO COLLECT BACK'};
function workTitle(category){if(category==='PERMISSION_TO_ISSUE_PAID'&&noSlipView())return 'PERMISSION GIVEN';return (noCardView()&&{BIOMETRIC_TO_ISSUE:'NO DUE',TODAY_ACTION_LIST:'NO PERMISSION'}[category])||WORK_TITLES[category]||'STUDENT LIST';}
function workQueueEligible(student,category){if(category==='BIOMETRIC_TO_ISSUE')return biometricCardWorkEligible(student);if(category==='PERMISSION_TO_ISSUE_PAID')return noSlipView()?permissionSlipPopulationEligible(student):slipWorkEligible(student);if(category==='TODAY_ACTION_LIST')return inchargeActionNeeded(student);if(category==='COLLECT_BACK_CARD')return cardToCollectBackEligible(student);if(category==='COLLECT_BACK_SLIP')return slipExpiredToCollect(student);if(category==='PARENT_MESSAGES_TODAY')return parentMessageToday(student);if(category==='PARENT_MESSAGES_SENT_TODAY')return parentMessageSentToday(student);if(category==='PERMISSION_GIVEN_TODAY')return permissionGivenToday(student)||oneDayPermissionActive(student);return todayWorkCategory(student)===category;}
// A list shows everyone counted on its card; finished students are marked done.
function workItemDone(student,category){if(category==='BIOMETRIC_TO_ISSUE')return !noCardView()&&cardAlreadyIssued(student);if(category==='COLLECT_BACK_CARD')return !cardToCollectBack(student);if(category==='PERMISSION_TO_ISSUE_PAID')return !permissionToIssueToday(student);return false;}
function inchargeWorkStudents(category,source=allStudents()){const group=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All');return source.filter(student=>studentMatchesAccessGroup(student,group)&&matchesTodayWork(student,category));}
// Messages finished today stay at the bottom of the list; the card counts only the ones left.
function matchesTodayWork(student,selected){return selected==='ALL'||workQueueEligible(student,selected)||(selected==='PARENT_MESSAGES_TODAY'&&workQueueEligible(student,'PARENT_MESSAGES_SENT_TODAY'));}
function noPaymentSincePermission(student){const expiry=effectivePermissionDate(student),events=(student.permissionHistory||[]).filter(item=>!['BULK','MANUAL_BULK'].includes(String(item.source||'').toUpperCase())&&toIsoDate(item.permissionDate)===expiry&&item.changedAt).sort((a,b)=>(parseDate(a.changedAt)?.getTime()||0)-(parseDate(b.changedAt)?.getTime()||0)),issuedAt=events.length?indiaDateKey(events[events.length-1].changedAt):automaticPermissionDueDate(student);if(!issuedAt)return totalPaid(student)<=0;const last=latestPayment(student);if(!last)return true;const lastPaidDay=indiaDateKey(last.date);return !lastPaidDay||lastPaidDay<issuedAt;}
function paymentDay(student){const paid=parseDate(latestPayment(student)?.date);return paid?new Date(paid.getFullYear(),paid.getMonth(),paid.getDate(),12):null;}
function paymentTimestamp(student){const timestamp=Number(latestPayment(student)?.paymentTimestampMs);if(Number.isFinite(timestamp)&&timestamp>0)return timestamp;return paymentDay(student)?.getTime()||0;}
function paymentPeriod(student){const day=paymentDay(student);if(!day)return '';const today=indiaToday(),days=Math.round((today-day)/86400000);return days===0?'TODAY':days===1?'YESTERDAY':'';}
function studentPaidInPeriod(student,period){const exact=paymentPeriod(student);if(period==='TODAY'||period==='YESTERDAY')return exact===period;if(period==='LAST_7_DAYS')return paymentReceivedInWorkWindow(student);const timestamp=paymentTimestamp(student);if(!timestamp)return false;const now=Date.now(),days=period==='LAST_30_DAYS'?30:0;if(!days)return false;return timestamp>=now-days*86400000&&timestamp<=now;}
function monthAmounts(student){let result=monthAmountsCache.get(student);if(!result){result={};studentComponents(student).forEach(item=>{const key=dueMonth(item);if(key)result[key]=(result[key]||0)+Number(item.amount||0);});monthAmountsCache.set(student,result);}return result;}
function pastDueMonthAmounts(student){let result=pastDueMonthAmountsCache.get(student);if(!result){result={};studentComponents(student).forEach(item=>{const amount=Number(item.dueTillDateAmount||0);if(amount<=0)return;const key=dueMonth(item);if(key)result[key]=(result[key]||0)+amount;});pastDueMonthAmountsCache.set(student,result);}return result;}
function oldestDueMonth(student){const amounts=pastDueMonthAmounts(student),month=MONTH_ORDER.find(item=>Number(amounts[item]||0)>0);return month?month[0]+month.slice(1).toLowerCase():(Number(amounts[UNSCHEDULED_MONTH]||0)>0?'Undated':'-');}
function pendingMonthRange(student){const amounts=pastDueMonthAmounts(student),months=MONTH_ORDER.filter(month=>Number(amounts[month]||0)>0).map(month=>month[0]+month.slice(1).toLowerCase()),hasUndated=Number(amounts[UNSCHEDULED_MONTH]||0)>0;let label='';if(months.length===1)label=months[0];else if(months.length===2)label=`${months[0]} and ${months[1]}`;else if(months.length>2)label=`${months.slice(0,-1).join(', ')} and ${months[months.length-1]}`;if(hasUndated)label=label?`${label}, plus undated dues`:'undated dues';return label||'the due date';}
function academicYearStart(students=allStudents()){return Number(String(students.find(student=>student.academicYear)?.academicYear||'').match(/\d{4}/)?.[0]||indiaToday().getFullYear()-(indiaToday().getMonth()<5?1:0));}
function monthYear(key,students=allStudents()){if(key===UNSCHEDULED_MONTH)return 'Undated dues';const index=MONTH_ORDER.indexOf(key),year=academicYearStart(students)+(index>=7?1:0);return `${key[0]+key.slice(1).toLowerCase()} ${year}`;}
function hasEarlierDue(student,key){const index=MONTH_ORDER.indexOf(key),amounts=monthAmounts(student);if(MONTH_ORDER.slice(0,index).some(month=>Number(amounts[month]||0)>0))return true;return studentComponents(student).some(item=>Number(item.amount)>0&&dueMonth(item)===UNSCHEDULED_MONTH);}
function monthExclusive(student,key){return Number(monthAmounts(student)[key]||0)>0&&!hasEarlierDue(student,key);}
function hasKnownDueBeforeMonth(student,key){const index=MONTH_ORDER.indexOf(key),amounts=monthAmounts(student);return index>0&&MONTH_ORDER.slice(0,index).some(month=>Number(amounts[month]||0)>0);}
function dueThroughMonth(student,key){const end=MONTH_ORDER.indexOf(key);if(end<0)return 0;const amounts=monthAmounts(student);return MONTH_ORDER.slice(0,end+1).reduce((sum,month)=>sum+Math.max(0,Number(amounts[month]||0)),0);}
function hasDueThroughMonth(student,key){return hasKnownDueBeforeMonth(student,key)||monthExclusive(student,key);}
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
function todayMessageTarget(total,pending,sent){const target=Number(total),left=Number(pending),done=Number(sent),valid=Number.isSafeInteger(target)&&Number.isSafeInteger(left)&&Number.isSafeInteger(done)&&target>=0&&left>=0&&done>=0&&target===left+done;return {target,completed:target-left,pending:left,sent:done,reconciled:valid};}
function reconcileSlipQueueCounts(pending,total){const left=Number(pending),population=Number(total),valid=Number.isSafeInteger(left)&&Number.isSafeInteger(population)&&left>=0&&population>=0&&left<=population;return {pending:left,total:population,reconciled:valid};}
function workQueueReconciliationIssue(category,counts=currentWorkCounts){if(category==='PERMISSION_TO_ISSUE_PAID'&&counts?.slipCountsReconciled===false)return 'Slip counts need a refresh. Please retry before issuing.';if(['PARENT_MESSAGES_TODAY','PARENT_MESSAGES_SENT_TODAY'].includes(category)&&counts?.messageCountsReconciled===false)return 'Parent message counts need a refresh. Please retry before continuing.';return '';}
let todayWorkInsightIndex=0,todayInsightFacts=null,todayInsightTimer=null;
function inchargeMotivationFacts(){const selected=document.getElementById('groupFilter')?.value||'All',inCharge=isInChargeLogin(),students=allStudents().filter(student=>studentMatchesAccessGroup(student,selected));return motivationFacts(students,factCohort(inCharge?'All':selected));}
function renderTodayWorkInsight(){const details=document.getElementById('todayWorkInsight'),text=document.getElementById('todayWorkInsightText');if(!details||!text||!data)return;const facts=todayInsightFacts||(todayInsightFacts=inchargeMotivationFacts());details.hidden=!facts.length;if(!facts.length){text.textContent='';return;}todayWorkInsightIndex%=facts.length;const fact=facts[todayWorkInsightIndex];if(text.dataset.fact!==fact){text.dataset.fact=fact;paintFact(text,fact);text.classList.remove('fact-in');void text.offsetWidth;text.classList.add('fact-in');}if(!todayInsightTimer)restartTodayInsightTimer();}
function restartTodayInsightTimer(){clearInterval(todayInsightTimer);todayInsightTimer=setInterval(()=>{const details=document.getElementById('todayWorkInsight');if(!data||document.hidden||!details||details.hidden||loginStatsPreviewActive)return;todayWorkInsightIndex++;renderTodayWorkInsight();},5000);}
function renderPermissionActions(){
  if(!data)return;renderApprovalBar();
  initInchargeMonthControl();
  const select=document.getElementById('permissionFilter'),old=select.value;
  if(data.financialDataUnavailable){
    replaceOptions(select,[['All students','ALL']],'ALL');
    currentWorkCounts={studentCount:allStudents().length,queuesAvailable:false};
    ['inchargeCardsCount','inchargeCardsShare','inchargeSlipsCount','inchargeSlipsShare','inchargeGivenCount','inchargeGivenShare','inchargeActionCount','inchargeActionShare','inchargeCollectCardsCount','inchargeCollectSlipsCount'].forEach(id=>{const target=document.getElementById(id);if(target)target.textContent='Loading… please wait';});
    document.querySelectorAll('[data-work-card]').forEach(card=>{card.disabled=true;card.classList.remove('is-pending','is-complete','active');});
    loginFactItemsCache=null;return;
  }
  const all=allStudents(),selectedGroup=document.getElementById('groupFilter')?.value||'All',students=all.filter(student=>isInChargeLogin()||studentMatchesAccessGroup(student,selectedGroup));
  renderSchoolTabs();const special=noCardView(),noSlips=noSlipGroup(isInChargeLogin()?currentAccessGroup():selectedGroup),standardGrid=document.getElementById('standardWorkGrid');
  if(standardGrid){standardGrid.classList.toggle('no-card-group',special);standardGrid.classList.toggle('no-slip-group',noSlips);standardGrid.querySelectorAll('[data-work-card]').forEach(card=>{const key=card.dataset.workCard;if(key==='COLLECT_BACK_CARD')card.hidden=special;if(key!=='PARENT_MESSAGES_TODAY')card.querySelector('strong').textContent=workTitle(key);});}
  const expiryCounts={EXPIRED_YESTERDAY:0,GIVEN_TODAY:0,EXPIRING_TOMORROW:0};
   let cardTotal=0,cardPending=0,slipTotal=0,slipPending=0,givenTotal=0,givenPending=0,messageTotal=0,messagePending=0,messageSent=0,messagesLeft=0,diariesLeft=0,diaryTotal=0,stopCount=0,prayerCount=0,sendCount=0,oneDayCount=0,actionCount=0,collectCardTotal=0,collectCardPending=0,collectSlipTotal=0,collectSlipPending=0;
  let paidToday=0,endingToday=0;const todayIso=toIsoDate(indiaToday());
  const messageParts={PERMISSION_EXPIRED:0,PERMISSION_GIVEN_TODAY:0,PERMISSION_EXPIRING_TOMORROW:0,PARTIAL_PAYMENT_RECEIVED:0,PERMISSION_ENDING_TODAY:0};
   for(const student of students){if(toIsoDate(latestPayment(student)?.date)===todayIso)paidToday++;if(permissionEndsToday(student))endingToday++;const category=todayWorkCategory(student),messageTask=parentMessageTask(student);if(Object.prototype.hasOwnProperty.call(expiryCounts,category))expiryCounts[category]++;if(biometricCardWorkEligible(student))cardTotal++;if(noSlips?permissionSlipPopulationEligible(student):slipWorkEligible(student))slipTotal++;if(cardToCollectBackEligible(student))collectCardTotal++;if(inchargeActionNeeded(student)){actionCount++;const decision=actionDecision(student);if(decision==='SEND')sendCount++;else if(stopTillPrayer(student))prayerCount++;else if(decision==='STOP')stopCount++;else if(decision==='ONE_DAY')oneDayCount++;else stopCount++;}if(biometricCardToIssue(student))cardPending++;if(permissionToIssueToday(student))slipPending++;if(permissionGivenToday(student)||oneDayPermissionActive(student)){givenTotal++;if(permissionGivenTodayToMessage(student))givenPending++;}if(messageTask?.due){messageTotal++;const written=diaryWritten(student,messageTask);if(!messageTask.sent)messagesLeft++;if(diaryNeeded(student))diaryTotal++;if(!written)diariesLeft++;if(messageTask.sent&&written)messageSent++;else{messagePending++;messageParts[messageTask.category]++;}}if(cardToCollectBack(student))collectCardPending++;if(slipExpiredToCollectEligible(student)){collectSlipTotal++;if(slipExpiredToCollect(student))collectSlipPending++;}}
  // Keep the raw counts. A pending slip should be inside this same roster and
  // population; surface any violation instead of hiding it or leaving stale UI.
  const slipQueue=reconcileSlipQueueCounts(slipPending,slipTotal),slipCountsReconciled=slipQueue.reconciled;
  // Every card needs its option here for every login. A missing option makes
  // the chosen list close by itself as soon as something is saved.
  const standardOptions=[[`${special?'No due':'Cards to issue'} (${cardTotal})`,'BIOMETRIC_TO_ISSUE'],...(special?[]:[[`Cards to collect back (${collectCardTotal})`,'COLLECT_BACK_CARD']]),[`${noSlips?'Permission given':'Slips to issue'} (${slipTotal})`,'PERMISSION_TO_ISSUE_PAID'],[`${special?'No permission':'Action list'} (${actionCount})`,'TODAY_ACTION_LIST'],...(noSlips?[]:[[`Slips to collect (${collectSlipPending})`,'COLLECT_BACK_SLIP']])],messageOptions=[[`Parent messages today (${messagePending})`,'PARENT_MESSAGES_TODAY'],[`${noSlips?'Message sent':'Message sent and diary written'} (${messageSent})`,'PARENT_MESSAGES_SENT_TODAY']],managementOptions=isInChargeLogin()?[]:[[`Permission expired yesterday (${expiryCounts.EXPIRED_YESTERDAY})`,'EXPIRED_YESTERDAY'],[`Permission given today (${givenTotal})`,'PERMISSION_GIVEN_TODAY'],[`Permission expiring tomorrow (${expiryCounts.EXPIRING_TOMORROW})`,'EXPIRING_TOMORROW']];
  replaceOptions(select,[[`All Students (${students.length})`,'ALL'],...standardOptions,...messageOptions,...managementOptions],old);
   const messageTarget=todayMessageTarget(messageTotal,messagePending,messageSent);currentWorkCounts={studentCount:students.length,cardPending,cardTotal,collectCardPending,collectCardTotal,slipPending,slipTotal,slipCountsReconciled,actionCount,messagesPending:messageTarget.pending,messagesSent:messageSent,messageCountsReconciled:messageTarget.reconciled,sendCount,stopCount};if(isInChargeLogin()&&(!slipCountsReconciled||!messageTarget.reconciled)){const issue=slipCountsReconciled?'parent message counts':'slip queue counts';setInchargeFreshnessNotice(`The ${issue} need a refresh. Please retry before continuing.`,{state:'failed',retry:true});}loginFactItemsCache=null;
   const count=value=>Number(value).toLocaleString('en-IN'),labels={inchargeCardsCount:count(cardTotal),inchargeCardsShare:special?'Fees clear till now':[[cardPending,'left','BIOMETRIC_TO_ISSUE'],[cardTotal-cardPending,'issued','BIOMETRIC_TO_ISSUE']],inchargeCollectCardsCount:count(collectCardTotal),inchargeCollectCardsShare:[[collectCardPending,'left','COLLECT_BACK_CARD'],[collectCardTotal-collectCardPending,'collected','COLLECT_BACK_CARD']],inchargeSlipsCount:count(slipTotal),inchargeSlipsShare:noSlips?'Payment date is running':slipCountsReconciled?[[slipPending,'left','PERMISSION_TO_ISSUE_PAID'],[slipTotal-slipPending,'issued','PERMISSION_TO_ISSUE_PAID']]:'Refresh before issuing',inchargeActionCount:count(actionCount),inchargeActionShare:special?'Ask for a payment date':[[stopCount,'STOP','TODAY_ACTION_LIST'],[prayerCount,'STOP TILL PRAYER','TODAY_ACTION_LIST'],[sendCount,'SEND','TODAY_ACTION_LIST'],...(oneDayCount?[[oneDayCount,'One day','TODAY_ACTION_LIST']]:[])],inchargeGivenCount:count(messageTarget.pending),inchargeGivenShare:messageTotal?`${count(messagesLeft)}/${count(messageTotal)} messages yet to send${diaryTotal?`\n${count(diariesLeft)}/${count(diaryTotal)} diaries yet to write`:''}`:'No messages today'};Object.entries(labels).forEach(([id,value])=>{const target=document.getElementById(id);if(!target)return;if(Array.isArray(value)){target.classList.add('card-parts');target.replaceChildren(...value.map(([number,text,category])=>cardPart(count(number),text,category,text)));return;}target.classList.remove('card-parts');if(id==='inchargeGivenShare')target.replaceChildren(...value.split('\n').map((text,index)=>messageTotal?cardPart(text.split(' ')[0],text.slice(text.indexOf(' ')+1),'PARENT_MESSAGES_TODAY',index?'to write':'to send'):Object.assign(document.createElement('i'),{textContent:text})));else target.textContent=value;});
   for(const [id,value] of [['inchargeCardsCount',cardTotal],['inchargeCollectCardsCount',collectCardTotal],['inchargeSlipsCount',slipTotal],['inchargeActionCount',actionCount]]){const target=document.getElementById(id);if(!target||!students.length)continue;const share=document.createElement('em');share.className='work-percent';share.textContent=`${Math.round(value/students.length*100)}%`;share.title=`Out of ${count(students.length)} students`;target.append(' ',share);}
   const breakup=document.getElementById('messageBreakup');if(breakup)breakup.replaceChildren(...[['Ended recently','PERMISSION_EXPIRED'],['Ending today','ENDING_TODAY'],['Ending tomorrow','PERMISSION_EXPIRING_TOMORROW'],['Given recently','PERMISSION_GIVEN_TODAY'],['Paid today','PAID_TODAY']].map(([label,key])=>{return key==='PAID_TODAY'?cardPart(count(paidToday),label,'',key,openPaidToday):key==='ENDING_TODAY'?cardPart(count(endingToday),label,'',key,openEndingToday):cardPart(count(messageParts[key]),label,'PARENT_MESSAGES_TODAY',key);}));
   const insight=document.getElementById('todayWorkInsight');if(insight){insight.hidden=!Boolean(data);todayInsightFacts=null;if(data&&typeof renderTodayWorkInsight==='function')renderTodayWorkInsight();}
  const groupLabel=groupTitle(isInChargeLogin()?currentAccessGroup():(selectedGroup==='All'?'All Groups':selectedGroup)),workHeading=`${groupLabel} \u00b7 ${students.length} students`,heading=document.getElementById('inchargeWorkHeading'),headerTitle=document.getElementById('workHeaderTitle');if(heading)heading.textContent=workHeading;setHeaderTitle(workHeading);showInchargeMotivation();showMessageListSwitch();
   const pendingByCard={BIOMETRIC_TO_ISSUE:special?0:cardPending,PERMISSION_TO_ISSUE_PAID:slipPending,COLLECT_BACK_CARD:collectCardPending,TODAY_ACTION_LIST:actionCount,COLLECT_BACK_SLIP:collectSlipPending,PARENT_MESSAGES_TODAY:messagePending};document.querySelectorAll('[data-work-card]').forEach(card=>{card.classList.toggle('active',card.dataset.workCard===select.value);const pending=pendingByCard[card.dataset.workCard];if(pending!==undefined){card.classList.toggle('is-pending',pending>0);card.classList.toggle('is-complete',pending===0);}});
}function refreshFilterCounts(){
  // Work cards are the first thing staff need after login. Render them before
  // filter menus, whose full-roster calculations can be substantially slower.
  try{renderPermissionActions();}catch(error){console.error(`[Edunidhi ${APP_BUILD}] work-card counts failed`,error);}
  for(const render of [renderStats,renderMonths,renderFeeTiers,renderDueFilter,renderPaidFilter,syncFilterOptions]){
    try{render();}catch(error){console.error(`[Edunidhi ${APP_BUILD}] filter count refresh failed`,error);}
  }
}
function renderHeaders(){const head=document.querySelector('#tableHeaders tr');if(!head)return;head.replaceChildren();TABLE_COLUMNS.forEach(([key,label])=>{const th=document.createElement('th');th.className='sortable';th.dataset.key=key;th.tabIndex=0;th.setAttribute('role','button');th.setAttribute('aria-label',`Sort by ${label}`);th.textContent=label;if(sortState.key===key)th.textContent+=sortState.descending?' ↓':' ↑';th.onclick=()=>sortBy(key);head.append(th);});}
function sortBy(key){openedList='';if(sortState.key===key)sortState.descending=!sortState.descending;else{sortState.key=key;sortState.descending=true;}const pendingSearch=searchRenderTimer!==null;clearTimeout(searchRenderTimer);searchRenderTimer=null;renderRows({refreshCounts:false,reuseFiltered:!pendingSearch,sortFiltered:true});}
function payableTillDate(student){return pastDueTotal(student)+paidInCurrentAcademicYear(student);}
// One colour for the whole row, the same in every list: green is
// running, yellow ends today or tomorrow, orange is one day, then red gets
// stronger: STOP TILL PRAYER, STOP, SEND.
function permissionTone(student){
  if(pastDueTotal(student)<=studentToleranceFor(student))return '';if(oneDayPermissionActive(student))return 'tone-one-day';
  const decision=actionDecision(student);if(decision==='SEND')return 'tone-send';
  const till=effectivePermissionDate(student),day=days=>{const date=indiaToday();date.setDate(date.getDate()+days);return toIsoDate(date);};
  if(till>day(1))return 'tone-running';if(till&&till>=day(0))return 'tone-ending';if(till===day(-1)||stopTillPrayer(student))return 'tone-ended';return till||decision==='STOP'?'tone-stop':'';
}
// The Permission till box in every list: what to do, till when, and when it was given.
function permissionSummary(student){
  const till=effectivePermissionDate(student),today=toIsoDate(indiaToday()),decision=actionDecision(student),oneDay=oneDayPermissionActive(student),running=Boolean(till)&&till>=today;
  const what=oneDay?'ONE DAY':decision==='SEND'?'SEND':decision==='STOP'?(stopTillPrayer(student)?'STOP TILL PRAYER':'STOP'):running?'PERMISSION':'NO PERMISSION';
  const when=oneDay?'Today only':!till?'No date given':`${running?'Till':'Ended'} ${formatPermissionDisplayDate(till)}`;
  const given=permissionEvents(student).find(item=>item.type!=='REMOVED'&&!item.removedAt&&(oneDay?item.type==='ONE_DAY':item.type!=='ONE_DAY'&&toIsoDate(item.permissionDate)===till));
  return [what,when,...(given?[`Given ${shortDayMonth(indiaDateKey(given.changedAt))}`]:[])];
}
// The Action list opens with the most urgent first.
function actionRank(student){const decision=actionDecision(student);return decision==='SEND'?4:decision==='ONE_DAY'?1:stopTillPrayer(student)?2:3;}
// Inside SEND, STOP, STOP TILL PRAYER and One day: the permission that ended first is on
// top, students without any date come last.
function actionOrder(student){const till=parseDate(effectivePermissionDate(student))?.getTime();return actionRank(student)*1e6-(till?Math.round(till/86400000):9e5);}
function sortForWork(next,before){if(next==='TODAY_ACTION_LIST')sortState={key:'permissionDate',descending:true};else if(before==='TODAY_ACTION_LIST'&&sortState.key==='permissionDate')sortState={key:'dueTillDate',descending:true};}
function sortableValue(student,key){const last=shownPayment(student);const available={student:student.name,lastPaid:last?parseDate(last.date)?.getTime()||0:0,dueTillDate:pastDueTotal(student),permissionDate:document.getElementById('permissionFilter')?.value==='TODAY_ACTION_LIST'?actionOrder(student):parseDate(effectivePermissionDate(student))?.getTime()||0,actions:''};return available[key]??'';}
// Finished students go to the bottom when a list is opened. While it stays open
// they keep their place: otherwise the next student slides under the same spot
// and the mark looks undone.
// Parent messages: message and diary left, then only the message, then only the
// diary, then both done. In the other lists only finished ones go down.
function workLeftOrder(student,work){
  if(!String(work||'').startsWith('PARENT_MESSAGES'))return workItemDone(student,work)?3:0;
  const task=parentMessageTask(student);if(!task)return 3;const diaryLeft=!diaryWritten(student,task);
  return task.sent?(diaryLeft?2:3):diaryLeft?0:1;
}
let openedList='',doneWhenOpened=new Map();
function finishedWhenOpened(student,work){
  const list=`${work}|${document.getElementById('groupFilter')?.value||''}`,key=studentRevisionKey(student);if(openedList!==list){openedList=list;doneWhenOpened=new Map();}
  if(!doneWhenOpened.has(key))doneWhenOpened.set(key,workLeftOrder(student,work));return doneWhenOpened.get(key);
}
function sortStudentList(students){const direction=sortState.descending?-1:1,work=document.getElementById('permissionFilter')?.value,byChoice=work==='TODAY_ACTION_LIST'&&sortState.key==='permissionDate',prepared=students.map((student,index)=>({student,index,done:byChoice?0:finishedWhenOpened(student,work),value:sortableValue(student,sortState.key)}));prepared.sort((a,b)=>{if(a.done!==b.done)return a.done-b.done;const comparison=typeof a.value==='number'&&typeof b.value==='number'?a.value-b.value:String(a.value).localeCompare(String(b.value),'en',{numeric:true});return comparison?direction*comparison:work==='TODAY_ACTION_LIST'?pastDueTotal(b.student)-pastDueTotal(a.student)||a.index-b.index:a.index-b.index;});return prepared.map(item=>item.student);}
// After a tap, keep the student in the same place so staff can see the change.
function renderRowsInPlace(){renderRows({refreshCounts:false,reuseFiltered:['TODAY_ACTION_LIST','COLLECT_BACK_CARD','BIOMETRIC_TO_ISSUE','PERMISSION_TO_ISSUE_PAID'].includes(document.getElementById('permissionFilter').value)});}
// A saved mark such as 2026-12-16 could come back as a long date text, and then
// looked not done on every other device.
// Older lists wrote the payment time twice; both forms name one payment.
function paymentWorkKey(value){return String(value||'').replace(/\|(\d{10,})\|\1\|(\d+)$/,'|$1|$2');}
function readSavedMarks(dashboard){for(const list of Object.values(dashboard?.groups||{}))if(Array.isArray(list))for(const student of list){for(const key of ['work7DayPaymentKey','permissionWorkIssuedPaymentKey','partialPaymentMessageKey','diaryWrittenKey','permissionSlipMessageKey'])if(student?.[key])student[key]=paymentWorkKey(student[key]);for(const key of ['slipCollectedKey','slipCollectedMessageKey','expiringTomorrowMessageKey','diaryWrittenKey']){const value=student?.[key];if(value&&/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{2} \d{4} /.test(value))student[key]=indiaDateKey(value);}}}
function renderData({deferCounts=false}={}){readSavedMarks(data);
  updateToleranceButton();updateScheduleButton();loadFactReport();
  document.getElementById('filterButton').disabled=false;
  if(currentAccessGroup()!=='All Groups')document.getElementById('groupFilter').value=currentAccessGroup();
  else{const select=document.getElementById('groupFilter'),allowed=['All',COMBINED_GROUP,...ALL_SCHOOL_GROUPS],saved=sessionStorage.getItem('edunidhi_selected_group_filter')||'';if(allowed.includes(saved)){if(!Array.from(select.options).some(option=>option.value===saved))select.add(new Option(groupTitle(saved),saved));select.value=saved;pendingLoginGroup='';}else if(pendingLoginGroup){document.getElementById('groupFilter').value=allowed.includes(pendingLoginGroup)?pendingLoginGroup:'All';pendingLoginGroup='';}}
  applyAccessVisibility();
  const notice=document.getElementById('notice'),unmappedStudents=data.groups?.Unmapped||[],unmapped=unmappedStudents.length;
  const demoOnly=unmapped===1&&safe(unmappedStudents[0].className).trim().toUpperCase()==='DEMO';
  const permissionConflicts=Number(data.permissionWorkflowConflictCount||0),unscopedReceipts=Number(data.unscopedReceiptCount||0),warningParts=[];
  if(data.financialDataUnavailable)warningParts.push('Opening the full student list. Please wait a minute; this page will update by itself.');
  if(permissionConflicts)warningParts.push(`${permissionConflicts} student${permissionConflicts===1?' has':'s have'} two different saved permission dates. Open CHECK RECORD and save the correct date.`);
  if(unscopedReceipts)warningParts.push(`${unscopedReceipts} receipt${unscopedReceipts===1?'':'s'} could not be matched to a student. Those students show CHECK PAYMENT.`);
  notice.textContent=warningParts.join(' ' )||(demoOnly?'One SchoolKnot record is classed Demo. It remains visible in All Groups and is not counted in a school group.':unmapped?`${unmapped} SchoolKnot records could not be matched to a school group. They remain visible in All Groups and under Unmapped.`:'');
  notice.hidden=!unmapped&&!permissionConflicts&&!unscopedReceipts&&!data.financialDataUnavailable;
  document.getElementById('paymentAnalyticsButton').disabled=Boolean(data.financialDataUnavailable);
  if(isInChargeLogin()&&!filtersApplied){document.getElementById('feeStatus').value='ALL';document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';document.getElementById('permissionFilter').value=currentAccessGroup()===COMBINED_GROUP?'ALL':'BIOMETRIC_TO_ISSUE';filtersApplied=true;rowLimit=100;}
  if(deferCounts){try{renderPermissionActions();}catch(error){console.error(`[Edunidhi ${APP_BUILD}] initial work-card render failed`,error);}}renderRows({refreshCounts:!deferCounts});if(deferCounts)queueFilterCountRefresh();document.getElementById('update').disabled=false;
  startBackgroundRefreshMonitor();
  if(!filtersApplied&&!isInChargeLogin())openFilters();
}
function renderStats(){
  if(!data)return;const select=document.getElementById('groupFilter'),old=select.value,students=allStudents();
  if(currentAccessGroup()!=='All Groups'){const group=currentAccessGroup(),count=students.length;replaceOptions(select,[[`${groupTitle(group)} (${count})`,group]],group);syncManagementGroupSelect();return;}
  const options=[[`All Groups (${students.length})`,'All']];ALL_SCHOOL_GROUPS.forEach(name=>{const count=students.filter(student=>displayGroup(student.group)===name).length;options.push([`${name} (${count})`,name]);});options.push([`${groupTitle(COMBINED_GROUP)} (${students.filter(student=>studentMatchesAccessGroup(student,COMBINED_GROUP)).length})`,COMBINED_GROUP]);const unmappedCount=students.filter(student=>displayGroup(student.group)==='Unmapped').length;if(unmappedCount)options.push([`Unmapped (${unmappedCount})`,'Unmapped']);const saved=sessionStorage.getItem('edunidhi_selected_group_filter')||'';replaceOptions(select,options,filterCountPreview?old:(options.some(([,value])=>value===saved)?saved:old));syncManagementGroupSelect();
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
  const selected=document.getElementById('monthFilter').value,students=allStudents().filter(student=>filterMatch(student,{month:false})),pills=[document.getElementById('tillMonthPill'),document.getElementById('onlyMonthPill'),document.getElementById('allMonthPill')].filter(Boolean),hidePills=()=>pills.forEach(pill=>pill.hidden=true),setActive=()=>{document.getElementById('tillMonthPill')?.classList.toggle('selected',monthGroupFilter==='TILL');document.getElementById('onlyMonthPill')?.classList.toggle('selected',monthGroupFilter==='ONLY');document.getElementById('allMonthPill')?.classList.toggle('selected',monthGroupFilter==='ALL');};
  document.getElementById('monthBanner').classList.toggle('summary-compact',selected==='All');
  const imageButton=document.getElementById('shareImageButton');if(imageButton){imageButton.textContent='OPEN IMAGE';imageButton.title='Open a compact image grouped by action and oldest due month.';imageButton.disabled=!filteredStudents.length;}
  if(selected==='All'){
    document.getElementById('monthBadge').textContent='OUTSTANDING DUES';
    const withDuesTillDate=filteredStudents.filter(student=>pastDueTotal(student)>0),dueTillDate=withDuesTillDate.reduce((sum,student)=>sum+pastDueTotal(student),0);
    document.getElementById('summaryText').textContent=`Showing ${filteredStudents.length} students in the current list \u00b7 ${withDuesTillDate.length} with dues till date (Total: ${summaryMoney(dueTillDate)})`;
    hidePills();return;
  }
  if(selected===UNSCHEDULED_MONTH){
    const cohort=students.filter(student=>Number(monthAmounts(student)[selected]||0)>0),visibleSet=new Set(filteredStudents),visible=cohort.filter(student=>visibleSet.has(student)),total=visible.reduce((sum,student)=>sum+Number(monthAmounts(student)[selected]||0),0);
    document.getElementById('monthBadge').textContent='UNDATED DUES';
    document.getElementById('summaryText').textContent=`Showing ${visible.length} of ${cohort.length} students with outstanding items that have no due date in SchoolKnot (Total: ${summaryMoney(total)})`;
    hidePills();return;
  }
  const label=monthYear(selected,students),till=students.filter(student=>hasKnownDueBeforeMonth(student,selected)),only=students.filter(student=>monthExclusive(student,selected)),combined=[...new Set([...till,...only])],amount=student=>dueThroughMonth(student,selected),onlyAmount=student=>Number(monthAmounts(student)[selected]||0),tillTotal=till.reduce((sum,student)=>sum+amount(student),0),onlyTotal=only.reduce((sum,student)=>sum+onlyAmount(student),0),combinedTotal=tillTotal+onlyTotal,visibleSet=new Set(filteredStudents),chosen=monthGroupFilter==='ONLY'?only:monthGroupFilter==='ALL'?combined:till,visible=chosen.filter(student=>visibleSet.has(student));
  document.getElementById('monthBadge').textContent=`${selected} DUE SUMMARY`;
  document.getElementById('summaryText').textContent=`Showing ${visible.length} of ${chosen.length} students \u00b7 ${label}`;
  document.getElementById('tillMonthCount').textContent=`TILL ${label.toUpperCase()}: ${till.length} students`;
  document.getElementById('tillMonthTotal').textContent=summaryMoney(tillTotal);
  document.getElementById('onlyMonthCount').textContent=`ONLY ${label.toUpperCase()}: ${only.length} students`;
  document.getElementById('onlyMonthTotal').textContent=summaryMoney(onlyTotal);
  document.getElementById('allMonthCount').textContent=`${label.toUpperCase()} TOTAL: ${combined.length} students`;
  document.getElementById('allMonthTotal').textContent=summaryMoney(combinedTotal);
  if(document.getElementById('permissionFilter').value!=='ALL'){hidePills();return;}
  pills.forEach(pill=>pill.hidden=false);setActive();
}
function showQueueReconciliationIssue(message){if(isInChargeLogin())setInchargeFreshnessNotice(message,{state:'failed',retry:true});else status('Queue needs a refresh',message,true);}
// Every number on a card is a button for just those students. They stay in the
// list after a mark, so nobody disappears under the finger.
const CARD_PARTS={
  left:(student,category)=>!workItemDone(student,category),issued:(student,category)=>workItemDone(student,category),collected:(student,category)=>workItemDone(student,category),
  STOP:student=>!['SEND','ONE_DAY','PRAYER'].includes(actionGroup(student)),'STOP TILL PRAYER':student=>stopTillPrayer(student),SEND:student=>actionDecision(student)==='SEND','One day':student=>actionDecision(student)==='ONE_DAY',
  'to send':student=>!parentMessageTask(student)?.sent,'to write':student=>!diaryWritten(student,parentMessageTask(student))
};
function cardPart(number,text,category,part,open){
  const button=document.createElement('button'),figure=document.createElement('b');button.type='button';button.className='card-part';button.dataset.part=part;button.disabled=number==='0';
  const chosen=Boolean(reportList?.part)&&reportList.part===part&&reportList.category===category;button.classList.toggle('is-open',chosen);button.setAttribute('aria-pressed',String(chosen));button.title=number==='0'?'No students':'Show these students';
  figure.textContent=number;button.append(figure,` ${text}`);button.onkeydown=event=>event.stopPropagation();button.onclick=event=>{event.stopPropagation();if(open)open();else openCardPart(category,part,text);};return button;
}
function openCardPart(category,part,text){
  const same=reportList?.part===part&&reportList.category===category;if(document.getElementById('permissionFilter').value!==category||reportList)selectTodayWork(category,true);
  if(document.getElementById('permissionFilter').value!==category)return;
  if(!same){
    const fits=CARD_PARTS[part]||(student=>{const task=parentMessageTask(student);return Boolean(task?.due)&&task.category===part;}),opened=new Set(inchargeWorkStudents(category).filter(student=>workQueueEligible(student,category)&&fits(student,category)).map(studentRevisionKey)),title=document.querySelector(`[data-work-card="${category}"] strong`)?.textContent||'';
    reportList={title:`${title} \u00b7 ${text}`,category,part,match:student=>opened.has(studentRevisionKey(student))?matchesTodayWork(student,category):workQueueEligible(student,category)&&fits(student,category)};
    renderRows({refreshCounts:false});
  }
  renderPermissionActions();
}
function selectTodayWork(category,keepOpen=false){openedList='';const current=document.getElementById('permissionFilter').value,next=category===current&&!keepOpen&&!reportList?.part?'ALL':category,issue=workQueueReconciliationIssue(next);if(issue){showQueueReconciliationIssue(issue);return;}reportList=null;resetInchargeMonth();document.getElementById('permissionFilter').value=next;document.getElementById('feeStatus').value='ALL';document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';filtersApplied=true;rowLimit=100;monthGroupFilter='TILL';document.getElementById('search').value='';document.getElementById('activeFilterSummary').textContent=next==='ALL'?`${currentAccessGroup()} · All students`:document.querySelector(`[data-work-card="${next}"] strong`)?.textContent||'Today’s work';if(next==='ALL'){sortState={key:'dueTillDate',descending:true};renderRows({refreshCounts:false});}else{if(next!==current)sortForWork(next,current);filteredStudents=inchargeWorkStudents(next);renderRows({refreshCounts:false,reuseFiltered:true,sortFiltered:true});}document.querySelectorAll('[data-work-card]').forEach(card=>card.classList.toggle('active',card.dataset.workCard===next));}
// Only students still left are shared: a list with the finished ones too is too long for WhatsApp.
function shareTodayWork(category){
  if(!sessionStorage.getItem('edunidhi_session'))return;const issue=workQueueReconciliationIssue(category);if(issue){showQueueReconciliationIssue(issue);return;}
  checkPaymentsFirst({title:'Checking payments first',ready:'The list is up to date.',button:'Share on WhatsApp',go:()=>shareCheckedWork(category)});
}
function shareCheckedWork(category){
  const students=inchargeWorkStudents(category).filter(student=>!paidNotInList.has(studentRevisionKey(student))),whole=category==='TODAY_ACTION_LIST'||category==='COLLECT_BACK_SLIP'||(category==='PERMISSION_TO_ISSUE_PAID'&&noSlipView());
  sendWorkList(category,whole?students:students.filter(student=>!workItemDone(student,category)));
}
// Stop to send action: management chooses a month and a percentage. Everyone in
// STOP with at least that part of the month's fee unpaid moves to SEND in one press.
let stopToSendMoved=null;
function monthUnpaidPercent(student,month){const left=Number(pastDueMonthAmounts(student)[month]||0),fee=Math.max(left,Number(student.monthBilled?.[month]||0));return left>0?left*100/fee:0;}
function stopToSendStudents(month,percent,group='All Groups',withPrayer=false){return allStudents().filter(student=>(group==='All Groups'||student.group===group)&&actionDecision(student)==='STOP'&&(withPrayer||!stopTillPrayer(student))&&monthUnpaidPercent(student,month)>=Math.max(percent,0.01)-0.001).sort((a,b)=>monthUnpaidPercent(b,month)-monthUnpaidPercent(a,month)||pastDueTotal(b)-pastDueTotal(a));}
function stopToSendChoice(){const value=id=>document.getElementById(id).value,text=value('stopToSendPercent').trim(),percent=Number(text),month=value('stopToSendMonth');return {month,percent,label:month[0]+month.slice(1).toLowerCase(),valid:text!==''&&percent>=1&&percent<=100,students:text!==''&&percent>=1&&percent<=100?stopToSendStudents(month,percent,value('stopToSendGroup'),document.getElementById('stopToSendPrayer').checked):[]};}
function openStopToSend(){
  const month=document.getElementById('stopToSendMonth');if(!month.options.length){month.replaceChildren(...MONTH_ORDER.map(key=>new Option(key[0]+key.slice(1).toLowerCase(),key)));month.value='OCTOBER';}
  setStopToSendNote('');previewStopToSend();document.getElementById('stopToSendModal').hidden=false;
}
function setStopToSendNote(text,failed=false){const note=document.getElementById('stopToSendNote');note.textContent=text;note.hidden=!text;note.classList.toggle('is-error',failed);if(!text)stopToSendMoved=null;document.getElementById('stopToSendBack').hidden=!stopToSendMoved;}
function previewStopToSend(){
  const {month,percent,label,valid,students}=stopToSendChoice(),button=document.getElementById('stopToSendButton'),list=document.getElementById('stopToSendList');
  document.getElementById('stopToSendPreview').textContent=valid?`${students.length.toLocaleString('en-IN')} ${students.length===1?'student':'students'} in STOP${document.getElementById('stopToSendPrayer').checked?' and STOP TILL PRAYER':''} with ${percent}% or more of ${label} due.`:'Enter a number from 1 to 100.';
  list.replaceChildren(...students.map(student=>{const row=analyticsNode('li');row.append(analyticsNode('span','',`${safe(student.name).trim()} \u00b7 ${safe(student.className)}`),analyticsNode('b','',`${money(pastDueMonthAmounts(student)[month])} \u00b7 ${Math.floor(monthUnpaidPercent(student,month)+0.001)}%`));return row;}));list.hidden=!students.length;
  button.disabled=!students.length;button.textContent=students.length?`Move ${students.length.toLocaleString('en-IN')} to SEND`:'Move to SEND';
}
function saveStopToSend(event){
  event.preventDefault();const {students,percent,label}=stopToSendChoice();if(document.getElementById('stopToSendButton').disabled||!students.length||!requireFreshStudentData())return;
  if(!window.confirm(`Move ${students.length} students to SEND? They have ${percent}% or more of ${label} due.`))return;
  sendStopToSend(students.map(student=>[safe(student.group),safe(student.admission)]),'SEND');
}
function putBackStopToSend(){if(stopToSendMoved)sendStopToSend(stopToSendMoved.students,'STOP',stopToSendMoved.at);}
function sendStopToSend(students,state,at=''){
  const button=document.getElementById('stopToSendButton'),back=document.getElementById('stopToSendBack');button.disabled=back.disabled=true;button.textContent='Saving\u2026';
  callApi('bulkActionState',{students:JSON.stringify(students),state,at}).then(result=>{
    if(!result.ok)throw new Error(result.error||'The students could not be moved.');
    const saved=result.data||{},changes=saved.changes||[];applyWorkflowChangesToDashboard(data,changes);changes.forEach(change=>change.items.forEach(item=>noteStudentRevision({group:change.group,admission:item.admission},saved.workflowRevision)));if(saved.workflowRevision)advanceWorkflowRevision(saved.workflowRevision);
    cacheCurrentData();renderRows();stopToSendMoved=state==='SEND'&&saved.moved?{at:saved.updatedAt,students:changes.flatMap(change=>change.items.map(item=>[change.group,item.admission]))}:null;
    setStopToSendNote(`\u2713 ${Number(saved.moved||0).toLocaleString('en-IN')} moved to ${state}.${saved.skipped?` ${Number(saved.skipped).toLocaleString('en-IN')} were left as they are.`:''}`);
  }).catch(error=>setStopToSendNote(`Not moved. ${publicActionError(error)}`,true)).finally(()=>{back.disabled=false;previewStopToSend();});
}
function workListText(category,students){
  const title=workTitle(category),lines=[`*${title}*`],grouped=(items,keyFn)=>{const map=new Map();items.forEach(student=>{const key=keyFn(student)||'Class not listed';if(!map.has(key))map.set(key,[]);map.get(key).push(student);});return map;},shortDate=value=>{const date=parseDate(value);return date?`${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')}`:'--/--';},shortGrade=student=>safe(student.className).trim().replace(/^(?:class|eurokids)[\s-]+(?=\S)/i,'').match(/^([A-Z0-9-]+)/i)?.[1]||'No class';
  if(category!=='TODAY_ACTION_LIST'||noCardView())lines.push(`${students.length} ${students.length===1?'student':'students'}${noCardView()?'':' left'}`);
  if(category==='TODAY_ACTION_LIST')students=[...students].sort((a,b)=>pastDueTotal(b)-pastDueTotal(a)||safe(a.name).localeCompare(safe(b.name),'en'));
  if(category==='TODAY_ACTION_LIST'&&!noCardView()){for(const [state,label] of [['SEND','SEND'],['STOP','STOP'],['PRAYER','STOP TILL PRAYER'],['ONE_DAY','ONE DAY PERMISSION']]){const group=students.filter(student=>(actionGroup(student)||'STOP')===state);if(!group.length)continue;lines.push('',`*${label}:*`);group.filter(student=>safe(student.name).trim()).forEach(student=>{const month=MONTH_ORDER.find(item=>Number(pastDueMonthAmounts(student)[item]||0)>0),line=`${safe(student.name).trim()} [${shortGrade(student)}]${month?` [${month.slice(0,3)}]`:''}`;lines.push(line);});}}
  else if(category==='PERMISSION_TO_ISSUE_PAID'){for(const expiry of [...new Set(students.map(student=>effectivePermissionDate(student)))].sort()){lines.push('',`*TILL ${shortDate(expiry)}:*`);for(const [className,list] of grouped(students.filter(student=>effectivePermissionDate(student)===expiry),student=>student.className))lines.push(`*${className}:* ${list.map(student=>safe(student.name)).join(', ')}`);}}
  else for(const [className,list] of grouped(students,student=>student.className))lines.push('',`*${className}:*`,list.map(student=>`${safe(student.name)}${category==='COLLECT_BACK_SLIP'?` (${shortDate(effectivePermissionDate(student))})`:''}`).join(', '));
  return lines.join('\n');
}
// WhatsApp refuses a very long message, so a long list is divided into parts.
// A part ends between two classes and the next one repeats the heading.
const WHATSAPP_PART_SIZE=6000;
function workListParts(text,limit=WHATSAPP_PART_SIZE){
  const size=lines=>encodeURIComponent(lines.join('\n')).length,isHeading=line=>/^\*.*:\*$/.test(line),[title,...lines]=text.split('\n');
  if(size([title,...lines])<=limit)return [text];
  const parts=[];let part=[],heading='';
  for(const line of lines){
    if(part.length&&size([title,...part,line])>limit-60){while(part.length&&(!part[part.length-1]||isHeading(part[part.length-1])))part.pop();if(part.length)parts.push(part);part=heading&&!isHeading(line)?['',heading]:[];}
    if(isHeading(line))heading=line;part.push(line);
  }
  if(part.some(line=>line&&!isHeading(line)))parts.push(part);
  return parts.map((items,index)=>[title.replace(/\*$/,` (${index+1} of ${parts.length})*`),...items].join('\n'));
}
function sendWorkList(category,students){
  const parts=workListParts(workListText(category,students)),open=text=>window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,'_blank','noopener');
  if(parts.length===1){open(parts[0]);return;}
  document.getElementById('sharePartsTitle').textContent=`Share: ${workTitle(category)}`;document.getElementById('sharePartsNote').textContent=`Long list, so it is in ${parts.length} messages. Send them one by one.`;
  document.getElementById('shareParts').replaceChildren(...parts.map((text,index)=>{const button=document.createElement('button'),label=document.createElement('strong'),note=document.createElement('span');button.type='button';label.textContent=`Message ${index+1}`;note.textContent='Open WhatsApp';button.append(label,note);button.onclick=()=>{open(text);button.classList.add('is-opened');note.textContent='Opened';};return button;}));
  document.getElementById('sharePartsModal').hidden=false;
}
function showMyGroupData(){if(!isInChargeLogin())return;reportList=null;resetInchargeMonth();document.getElementById('permissionFilter').value='ALL';document.getElementById('feeStatus').value='ALL';document.getElementById('monthFilter').value='All';document.getElementById('dueFilter').value='ALL';document.getElementById('paidFilter').value='ALL';filtersApplied=true;rowLimit=100;monthGroupFilter='TILL';sortState={key:'dueTillDate',descending:true};document.getElementById('activeFilterSummary').textContent=`${currentAccessGroup()} · My group data`;document.querySelectorAll('[data-work-card]').forEach(button=>button.classList.remove('active'));renderRows({refreshCounts:false});}
// Opens the student list behind a line of the report. The list stays until the
// person searches, changes a filter or presses "Show all".
let reportList=null;
function openAnalyticsList(title,group,match){
  closePaymentAnalytics();if(!isInChargeLogin())selectManagementGroup(group==='Overall'?'All':group);
  for(const [id,value] of [['feeStatus','ALL'],['permissionFilter','ALL'],['paidFilter','ALL'],['dueFilter','ALL'],['monthFilter','All'],['search','']])document.getElementById(id).value=value;
  reportList={title,match};filtersApplied=true;rowLimit=100;monthGroupFilter='TILL';sortState={key:'dueTillDate',descending:true};
  renderRows({refreshCounts:false});document.querySelectorAll('[data-work-card]').forEach(card=>card.classList.remove('active'));
  document.getElementById('activeFilterSummary').scrollIntoView({block:'center'});
}
// Everyone whose time to pay ends today and who still owes. Tomorrow these are
// the ones under "Ended yesterday", unless they pay or get a new date.
function permissionEndsToday(student){return pastDueTotal(student)>studentToleranceFor(student)&&(oneDayPermissionActive(student)||effectivePermissionDate(student)===dayFromToday(0));}
function openEndingToday(){openAnalyticsList('Permission ends today, still owe',isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All'),permissionEndsToday);}
// Paid today counts everyone; the message list has only those who still owe.
function openPaidToday(){
  const day=toIsoDate(indiaToday()),group=isInChargeLogin()?currentAccessGroup():(document.getElementById('groupFilter')?.value||'All'),match=student=>toIsoDate(latestPayment(student)?.date)===day,paid=allStudents().filter(student=>(isInChargeLogin()||studentMatchesAccessGroup(student,group))&&match(student)),clear=paid.filter(student=>pastDueTotal(student)<=studentToleranceFor(student)).length;
  openAnalyticsList(`Paid today \u00b7 ${paid.length-clear} still owe, ${clear} have no due`,group,match);
}
function closeReportList(){if(!reportList)return false;reportList=null;updateActiveFilterSummary();return true;}
// Finished students leave the message list, so this opens them again.
function showMessageListSwitch(){
  const selected=document.getElementById('permissionFilter')?.value||'',target=document.getElementById('activeFilterSummary');if(reportList||!target||!selected.startsWith('PARENT_MESSAGES'))return;
  const finished=selected==='PARENT_MESSAGES_SENT_TODAY',sent=Number(currentWorkCounts?.messagesSent||0),title=finished?'Finished today':'PARENT MESSAGES TODAY';
  if(!finished&&!sent){target.textContent=title;return;}
  const button=document.createElement('button');button.type='button';button.className='report-list-close';button.textContent=finished?'Back to messages':`Show ${sent} finished`;button.onclick=()=>selectTodayWork(finished?'PARENT_MESSAGES_TODAY':'PARENT_MESSAGES_SENT_TODAY');target.replaceChildren(`${title} `,button);
}
function showReportListTitle(){const target=document.getElementById('activeFilterSummary'),button=document.createElement('button');button.type='button';button.className='report-list-close';button.textContent='Show all';button.onclick=()=>{closeReportList();resetInchargeMonth();renderRows({refreshCounts:false});renderPermissionActions();};target.replaceChildren(`${reportList.title}: ${filteredStudents.length.toLocaleString('en-IN')} students`,button);}
function filterChanged(){closeReportList();rowLimit=100;monthGroupFilter='TILL';clearTimeout(searchRenderTimer);searchRenderTimer=setTimeout(()=>{searchRenderTimer=null;renderRows({refreshCounts:false});},120);}
function toggleBifurcationGroup(group){rowLimit=100;monthGroupFilter=group;renderRows();}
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
  const reconciliationIssue=workQueueReconciliationIssue(document.getElementById('permissionFilterVisible')?.value||'ALL');if(reconciliationIssue){showQueueReconciliationIssue(reconciliationIssue);return;}
  if(currentAccessGroup()!=='All Groups')document.getElementById('groupFilter').value=currentAccessGroup();
  pendingLoginGroup='';if(currentAccessGroup()==='All Groups')sessionStorage.setItem('edunidhi_selected_group_filter',document.getElementById('groupFilter').value);
  const workBefore=document.getElementById('permissionFilter').value;
  [['feeStatusVisible','feeStatus'],['monthFilterVisible','monthFilter'],['paidFilterVisible','paidFilter'],['permissionFilterVisible','permissionFilter']].forEach(([from,to])=>{document.getElementById(to).value=document.getElementById(from).value;});
  filtersApplied=true;filterCountPreview=null;filterDraftOriginal=null;closeFilters(true);reportList=null;rowLimit=100;monthGroupFilter='TILL';if(document.getElementById('permissionFilter').value==='ALL')sortState={key:'dueTillDate',descending:true};else if(document.getElementById('permissionFilter').value!==workBefore)sortForWork(document.getElementById('permissionFilter').value,workBefore);
  updateActiveFilterSummary();
  const applyButton=document.querySelector('#filterModal .filter-form-actions .primary-button');if(applyButton){applyButton.disabled=true;applyButton.textContent='Applying…';}
  // Counts were previewed as each filter changed. Refresh once against the
  // committed selections so every menu and the displayed rows agree.
  renderRows({refreshCounts:true});
  if(applyButton){applyButton.disabled=true;applyButton.textContent='No changes';}syncManagementGroupSelect();
}
function toIsoDate(value){const date=parseDate(value);if(!date)return '';return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function formatPermissionDisplayDate(value){const date=parseDate(value);return date?(formatPermissionDisplayDate.shape||(formatPermissionDisplayDate.shape=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}))).format(date):'Set date';}
function formatPermissionShortDate(value){const date=parseDate(value);return date?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'2-digit'}).format(date):safe(value);}
// Tapping Permission till opens the calendar, and the chosen day is saved.
// STOP, SEND and One day permission are only under Actions.
function openPermissionActions(student){
  permissionActionStudent=student;if(pickPermissionDate(student))return;
  // Only for an old browser that cannot open the calendar by itself.
  document.getElementById('permissionActionTitle').textContent=safe(student.name)+' - '+safe(student.className);
  const input=document.getElementById('permissionActionDate'),save=document.getElementById('savePermissionDateButton');input.value=partDateNeeded(student)?latestRecordedPermissionDate(student):effectivePermissionDate(student);input.disabled=false;save.disabled=false;document.getElementById('permissionActionModal').hidden=false;
}
function pickPermissionDate(student){
  if(typeof HTMLInputElement==='undefined'||!('showPicker'in HTMLInputElement.prototype))return false;
  // Taking away a box that is still in use fires its own blur, so that is switched off first.
  const old=document.getElementById('permissionDatePicker');if(old){old.onblur=null;old.remove();}
  const row=[...document.querySelectorAll('#studentRows tr')].find(item=>item.dataset.admission===safe(student.admission)&&item.dataset.group===safe(student.group)),place=(row?.querySelector('td[data-key="permissionDate"]')||document.activeElement||document.body).getBoundingClientRect(),input=document.createElement('input');
  // A new date must be chosen after a part payment, so nothing is chosen yet.
  input.type='date';input.id='permissionDatePicker';input.setAttribute('aria-label',`Permission till for ${safe(student.name)}`);const askNew=partDateNeeded(student)||paymentDateGaveNoTime(student);input.value=askNew?'':effectivePermissionDate(student);if(askNew)input.min=dayFromToday(1);
  input.style.left=`${Math.round(Math.max(8,Math.min(place.left,window.innerWidth-180)))}px`;input.style.top=`${Math.round(Math.max(8,Math.min(place.bottom-34,window.innerHeight-40)))}px`;
  const before=input.value,isApple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);let finished=false;
  const finish=()=>{if(finished)return;const date=input.value;if(date===before){return;}if(date&&!/^20\d\d-/.test(date))return;finished=true;input.remove();savePermissionDate(student,input);};
  // An iPhone reports every turn of its wheel, so there the day is saved when the calendar closes.
  // A date typed with the keys is saved with Enter or on leaving the box, not at its first number.
  let typed=false;if(!isApple)input.onchange=()=>{if(!typed)finish();};input.onblur=()=>{if(isApple||typed)finish();if(!finished)input.remove();};input.onkeydown=event=>{if(event.key==='Escape'){finished=true;input.remove();}else if(event.key==='Enter')finish();else if(/^(\d|Arrow|Backspace|Delete)/.test(event.key))typed=true;};
  document.body.append(input);
  try{input.focus({preventScroll:true});input.showPicker();return true;}catch(error){finished=true;input.remove();return false;}
}
function closePermissionActions(){document.getElementById('permissionActionModal').hidden=true;permissionActionStudent=null;}
function localIsoToday(){return toIsoDate(indiaToday());}
function setOneDayPermission(student,item){student.temporaryAuthorizations={...student.temporaryAuthorizations,ONE_DAY_PERMISSION:item};student.oneDayPermissionAuthorization=item;}
function showOneDayPermission(student){invalidateStudentMetrics(student);cacheCurrentData();renderRowsInPlace();renderPermissionActions();}
// The tap shows at once. A save that fails puts back what was there before.
function saveOneDayPermission(student,button,action,payload,item,saved,done,failed){
  const before=['temporaryAuthorizations','oneDayPermissionAuthorization','messageTasks'].map(field=>[field,student[field]]),epoch=nextStudentWriteEpoch(student,'oneDay');
  if(button)button.disabled=true;setOneDayPermission(student,item);
  const request=saveStudentWork(action,{admission:safe(student.admission),group:safe(student.group),type:'ONE_DAY_PERMISSION',...payload});showOneDayPermission(student);
  request.then(result=>{if(!result.ok)throw new Error(result.error||'Please try again.');advanceWorkflowRevision(result.data?.workflowRevision);if(!isCurrentStudentWriteEpoch(student,'oneDay',epoch))return;saved(result.data||{});showOneDayPermission(student);status(...done);})
    .catch(error=>{if(button)button.disabled=false;if(!isCurrentStudentWriteEpoch(student,'oneDay',epoch))return;before.forEach(([field,value])=>{student[field]=value;});showOneDayPermission(student);status(failed,`${safe(student.name||student.admission)}: ${publicActionError(error)}`,true);});
}
function grantOneDayPermission(student=permissionActionStudent,button=null){
  if(!student||!oneDayPermissionActiveOrDue(student)||button?.disabled||!requireFreshStudentData())return;const today=localIsoToday(),at=new Date().toISOString();
  // No event key yet, so the parent message waits for the server's answer.
  saveOneDayPermission(student,button,'saveTemporaryAuthorization',{date:today,commitmentConfirmed:'true'},{type:'ONE_DAY_PERMISSION',expiresOn:today,eventKey:'',saving:true,createdAt:at,updatedAt:at,revokedAt:'',commitmentConfirmed:true},auth=>{
    setOneDayPermission(student,auth);student.messageTasks=(student.messageTasks||[]).filter(task=>task.eventKey!==auth.eventKey).concat([{id:`${student.group}|${student.admission}|GIVEN|${auth.eventKey}`,category:'PERMISSION_GIVEN_TODAY',eventKey:auth.eventKey,status:'PENDING',createdAt:auth.updatedAt,messageType:'ONE_DAY_COMMITMENT',commitmentDate:auth.expiresOn}]);
  },['One day permission saved',`${safe(student.name)} \u00b7 today only`],'Could not save permission');closePermissionActions();
}
function undoOneDayPermission(student,button){
  const item=student?.temporaryAuthorizations?.ONE_DAY_PERMISSION||student?.oneDayPermissionAuthorization;if(!item||button?.disabled||!requireFreshStudentData())return;const removed={...item,revokedAt:new Date().toISOString()};
  saveOneDayPermission(student,button,'revokeTemporaryAuthorization',{},removed,reply=>{setOneDayPermission(student,{...removed,revokedAt:reply.revokedAt||removed.revokedAt});student.messageTasks=(student.messageTasks||[]).filter(task=>!item.eventKey||task.eventKey!==item.eventKey);},['One day permission removed',safe(student.name)],'Could not remove permission');
}
function oneDayPermissionActiveOrDue(student){return Boolean(student&&inchargeActionNeeded(student));}
let cardHoldStudent=null;
function cardExceptionTill(student){return temporaryAuthorizationActive(student,'MUST_HOLD_CARD')?toIsoDate((student.temporaryAuthorizations?.MUST_HOLD_CARD||student.cardHoldAuthorization).expiresOn):'';}
function openCardHoldDialog(student){cardHoldStudent=student;const till=cardExceptionTill(student),input=document.getElementById('cardHoldDate');document.getElementById('cardHoldStudent').textContent=`${safe(student.name)} · ${safe(student.className)}`;input.min=localIsoToday();input.value=till;document.getElementById('revokeCardHoldButton').hidden=!till;setCardHoldNote('');document.getElementById('cardHoldModal').hidden=false;input.focus();try{input.showPicker?.();}catch(error){/* The date box still works by tapping it. */}}
function closeCardHoldDialog(){document.getElementById('cardHoldModal').hidden=true;cardHoldStudent=null;}
function setCardHoldNote(text){const note=document.getElementById('cardHoldNote');note.textContent=text;note.hidden=!text;}
// The exception date is also saved as the permission date, so every list and
// message shows the date that was given last. The list changes at once and the
// save runs behind it; only a failed save puts the old values back.
function setCardException(student,item){student.temporaryAuthorizations={...student.temporaryAuthorizations,MUST_HOLD_CARD:item};student.cardHoldAuthorization=item;}
function setExceptionPermission(student,date,at){student.permissionHistory=(student.permissionHistory||[]).concat([{changedAt:at,previousDate:String(student.permissionDate||''),permissionDate:date,source:'MANUAL'}]);student.permissionDate=date;student.permissionDateSource='INDIVIDUAL';student.permissionDateUpdatedAt=at;student.permissionRecordConflict=false;delete student.permissionWorkNoPaymentKey;}
function showCardException(student){invalidateStudentMetrics(student);renderRows({refreshCounts:true});queueStudentCacheWrite();}
function sendCardException(student,action,payload,saved,done,failed){
  const before=EXCEPTION_FIELDS.map(field=>[field,Object.hasOwn(student,field),student[field]]),epoch=nextStudentWriteEpoch(student,'permission');
  return ()=>saveStudentWork(action,{admission:safe(student.admission),group:safe(student.group),type:'MUST_HOLD_CARD',...payload}).then(result=>{
    if(result.data?.authorizationRevision)advanceWorkflowRevision(result.data.authorizationRevision);advanceWorkflowRevision(result.data?.workflowRevision);
    if(!isCurrentStudentWriteEpoch(student,'permission',epoch))return;saved(result.data||{});invalidateStudentMetrics(student);queueStudentCacheWrite();queueWorkSummaryRefresh();status(...done);
  }).catch(error=>{
    if(!isCurrentStudentWriteEpoch(student,'permission',epoch))return;before.forEach(([field,had,value])=>{if(had)student[field]=value;else delete student[field];});showCardException(student);
    status(failed,`${safe(student.name||student.admission)}: ${publicActionError(error)}`,true);
  });
}
function saveCardHoldAuthorization(){
  const student=cardHoldStudent,date=document.getElementById('cardHoldDate').value;if(!student||!requireFreshStudentData())return;if(!date||date<localIsoToday()){setCardHoldNote('Choose today or a later date.');return;}
  if(needsManagement(student,date)){askManagement(student,'saveTemporaryAuthorization',{type:'MUST_HOLD_CARD'},date,closeCardHoldDialog);return;}
  const at=new Date().toISOString(),send=sendCardException(student,'saveTemporaryAuthorization',{date},reply=>{
    const {permission,...item}=reply;setCardException(student,item);if(!permission?.permissionDate)return;const entry=(student.permissionHistory||[]).find(line=>line.changedAt===at);if(entry)entry.changedAt=permission.updatedAt;student.permissionDate=permission.permissionDate;student.permissionDateSource=permission.permissionDateSource||'INDIVIDUAL';student.permissionDateUpdatedAt=permission.updatedAt;
  },['Exception saved',`${safe(student.name)} can have the card till ${formatPermissionDisplayDate(date)}. Permission till is the same date.`],'Exception not saved');
  setCardException(student,{type:'MUST_HOLD_CARD',expiresOn:date,eventKey:`SAVING|${at}`,createdAt:at,updatedAt:at,revokedAt:''});if(toIsoDate(student.permissionDate)!==date)setExceptionPermission(student,date,at);
  closeCardHoldDialog();showCardException(student);status('Saving exception',safe(student.name));return send();
}
function revokeCardHoldAuthorization(){
  const student=cardHoldStudent,item=student?.temporaryAuthorizations?.MUST_HOLD_CARD||student?.cardHoldAuthorization;if(!student||!item||!requireFreshStudentData())return;
  const send=sendCardException(student,'revokeTemporaryAuthorization',{},reply=>setCardException(student,{...item,revokedAt:reply.revokedAt||new Date().toISOString()}),['Exception removed',`${safe(student.name)} is back to the normal fee rule.`],'Exception not removed');
  setCardException(student,{...item,revokedAt:new Date().toISOString()});closeCardHoldDialog();showCardException(student);return send();
}
function savePermissionActionDate(){if(!permissionActionStudent)return;savePermissionDate(permissionActionStudent,document.getElementById('permissionActionDate'));}
// Dates, SEND/STOP, slips and messages can be saved against the last verified
// list when the server says so. Cards depend on the latest balance (strict).
function requireFreshStudentData({strict=false}={}){if(data&&(!data.dashboardStale||(!strict&&data.workflowWritable===true&&!data.financialDataUnavailable)))return true;if(data?.dashboardStale)status('Student list is updating','Wait for the latest student list before saving this action.',true);else status('Student list unavailable','Wait for your saved student list to load before marking actions.',true);return false;}
function queueStudentCacheWrite(){window.setTimeout(()=>{try{cacheCurrentData();}catch(error){console.warn('Could not save the latest action to this device cache.',error);}},0);}
function queueWorkSummaryRefresh(){const refresh=()=>{try{renderStats();renderPermissionActions();}catch(error){console.warn('Could not refresh action counts.',error);}};if('requestIdleCallback'in window)window.requestIdleCallback(refresh,{timeout:1200});else window.setTimeout(refresh,100);}
function nextStudentWriteEpoch(student,channel){let epochs=studentWriteEpochs.get(student);if(!epochs){epochs=new Map();studentWriteEpochs.set(student,epochs);}const next=Number(epochs.get(channel)||0)+1;epochs.set(channel,next);return next;}
function isCurrentStudentWriteEpoch(student,channel,epoch){return Number(studentWriteEpochs.get(student)?.get(channel)||0)===epoch;}
function savePermissionDate(student,input){
  if(!requireFreshStudentData()||!student||!input||input.disabled)return;
  input.disabled=true;
  const date=input.value,partialReview=Boolean(student.partialPaymentEventKey&&partDateNeeded(student)),writeEpoch=nextStudentWriteEpoch(student,'permission'),previousDate=String(student.permissionDate||''),previousSource=student.permissionDateSource,previousUpdatedAt=student.permissionDateUpdatedAt,previousHistory=(student.permissionHistory||[]).slice(),previousReviewDate=student.partialPaymentReviewDate,previousReviewPending=student.partialPaymentReviewPending,optimisticAt=new Date().toISOString();
  if(partialReview&&!date){input.disabled=false;status('Choose a permission date','Select the date requested by the parent, then save the review.',true);return;}
  if((partialReview||paymentDateGaveNoTime(student))&&date&&date<=localIsoToday()){input.disabled=false;status('Choose a later date','This parent has just paid. Give a date after today.',true);return;}
  if(needsManagement(student,date)){askManagement(student,partialReview?'reviewPartialPayment':'savePermission',partialReview?{paymentKey:student.partialPaymentEventKey}:{},date,closePermissionActions);input.disabled=false;return;}
  const previousConflict=student.permissionRecordConflict;student.permissionRecordConflict=false;student.permissionDate=date;student.permissionDateSource='INDIVIDUAL';student.permissionDateUpdatedAt=optimisticAt;if(partialReview){student.partialPaymentReviewDate=date;student.partialPaymentReviewPending=false;}
  if(date&&(date!==previousDate||String(previousSource||'').toUpperCase()==='BULK'))student.permissionHistory=previousHistory.concat([{changedAt:optimisticAt,previousDate,permissionDate:date,source:'MANUAL'}]);
  delete student.permissionWorkNoPaymentKey;invalidateStudentMetrics(student);closePermissionActions();renderRows({refreshCounts:true});
  saveStudentWork(partialReview?'reviewPartialPayment':'savePermission',{admission:safe(student.admission),group:safe(student.group),date,...(partialReview?{paymentKey:student.partialPaymentEventKey}:{})}).then(result=>{
    if(!isCurrentStudentWriteEpoch(student,'permission',writeEpoch)){input.disabled=false;return;}
    student.permissionDateSource=result.data?.permissionDateSource||'INDIVIDUAL';student.permissionDateUpdatedAt=result.data?.updatedAt||student.permissionDateUpdatedAt;if(partialReview){student.partialPaymentReviewDate=date;student.partialPaymentReviewPending=false;}
    if(result.data?.updatedAt){const item=student.permissionHistory?.find(entry=>entry.changedAt===optimisticAt);if(item)item.changedAt=result.data.updatedAt;}
    advanceWorkflowRevision(result.data?.workflowRevision);queueStudentCacheWrite();queueWorkSummaryRefresh();input.disabled=false;
  }).catch(error=>{
    if(!isCurrentStudentWriteEpoch(student,'permission',writeEpoch)){input.disabled=false;return;}
    student.permissionRecordConflict=previousConflict;student.permissionDate=previousDate;student.permissionDateSource=previousSource;student.permissionDateUpdatedAt=previousUpdatedAt;student.permissionHistory=previousHistory;student.partialPaymentReviewDate=previousReviewDate;student.partialPaymentReviewPending=previousReviewPending;delete student.permissionWorkNoPaymentKey;invalidateStudentMetrics(student);renderRows({refreshCounts:true});queueStudentCacheWrite();
    const failure=`${safe(student.name||student.admission)}: Could not save the permission date. ${safe(error.message||'Please try again.')}`;status('Permission save failed',failure,true);const notice=document.getElementById('inchargeSimpleNotice');if(isInChargeLogin()&&notice){notice.textContent=failure;notice.classList.remove('is-stale');notice.classList.add('is-error');}
    input.disabled=false;
  });
}
function saveCardCollected(student,button){if(button.dataset?.saved==='yes'){savePermissionWorkIssued(student,button,'CARD');return;}if(!requireFreshStudentData()||!student||button.disabled)return;const writeEpoch=nextStudentWriteEpoch(student,'workflowState'),oldStatus=student.cardStatus,oldAction=student.manualActionState;student.cardStatus='COLLECTED';if(oldAction==='CARD_ISSUED')student.manualActionState='STOP';invalidateStudentMetrics(student);button.disabled=true;button.textContent='Saving...';cacheCurrentData();renderRowsInPlace();renderPermissionActions();saveStudentWork('saveActionState',{admission:safe(student.admission),group:safe(student.group),state:'CARD_COLLECTED'}).then(result=>{if(!isCurrentStudentWriteEpoch(student,'workflowState',writeEpoch)){button.disabled=false;return;}if(!result.ok)throw new Error(result.error||'Could not save card collection.');student.cardStatus=result.data.cardStatus||'COLLECTED';student.cardStatusUpdatedAt=result.data.updatedAt||new Date().toISOString();advanceWorkflowRevision(result.data.workflowRevision);cacheCurrentData();renderRowsInPlace();renderPermissionActions();}).catch(error=>{if(!isCurrentStudentWriteEpoch(student,'workflowState',writeEpoch)){button.disabled=false;return;}student.cardStatus=oldStatus;student.manualActionState=oldAction;invalidateStudentMetrics(student);button.disabled=false;cacheCurrentData();renderRowsInPlace();renderPermissionActions();status('Card not marked collected',safe(error.message||'Please retry.'),true);});}
function saveManualActionState(student,state,button){
  if(!requireFreshStudentData()||!student||button?.disabled)return;
  const writeEpoch=nextStudentWriteEpoch(student,'workflowState'),oldState=student.manualActionState,oldAt=student.manualActionUpdatedAt,now=new Date().toISOString();
  student.manualActionState=state;student.manualActionUpdatedAt=now;invalidateStudentMetrics(student);cacheCurrentData();renderRowsInPlace();renderFeeTiers();renderPermissionActions();closePermissionActions();status('Saving student action',`${safe(student.name)} \u00b7 ${state}`);
  if(button)button.disabled=true;
  saveStudentWork('saveActionState',{admission:safe(student.admission),group:safe(student.group),state}).then(result=>{
    if(!isCurrentStudentWriteEpoch(student,'workflowState',writeEpoch)){if(button)button.disabled=false;return;}
    if(!result.ok)throw new Error(result.error||'Could not save the student action.');
    student.manualActionState=result.data.state;student.manualActionUpdatedAt=result.data.updatedAt;advanceWorkflowRevision(result.data.workflowRevision);if(result.revision)data.dashboardRevision=result.revision;cacheCurrentData();status('Action saved',`${safe(student.name)} moved to ${state}.`);
  }).catch(error=>{
    if(!isCurrentStudentWriteEpoch(student,'workflowState',writeEpoch)){if(button)button.disabled=false;return;}
    student.manualActionState=oldState;student.manualActionUpdatedAt=oldAt;invalidateStudentMetrics(student);cacheCurrentData();renderRowsInPlace();renderFeeTiers();renderPermissionActions();status('Action save failed',safe(error.message||'The change was rolled back. Try again.'),true);
  }).finally(()=>{if(button)button.disabled=false;});
}
function publicActionError(error){const message=safe(error?.message||error).toLowerCase();if(/out of date|refresh the verified|student list changed|payment has changed/.test(message))return 'The student list changed while you were saving. It has been refreshed; please check this student and try again.';if(/another change|still saving|another device|lock|try again in a moment/.test(message))return 'Another staff change is being saved. Please try again in a moment.';if(/timed out|did not respond|network|connection/.test(message))return 'The save did not get a reply. Check the student status before trying again.';return safe(error?.message||'Please try again.');}
async function refreshDashboardForWorkflowRetry(payload){const scrollY=window.scrollY,selected=document.getElementById('permissionFilter')?.value,search=document.getElementById('search')?.value||'',matchesPayload=student=>String(student.admission)===String(payload.admission)&&(!payload.group||String(student.group)===String(payload.group)),existing=allStudents().find(matchesPayload),fresh=await fetchDashboardData({force:true});if(!fresh?.ok||!fresh.data||(fresh.data.dashboardStale&&fresh.data.workflowWritable!==true))return null;keepStudentsBeingSaved(fresh.data,studentRevisionKey(payload));data=fresh.data;data.dashboardRevision=fresh.revision||data.dashboardRevision||'';data.workflowRevision=Number(fresh.workflowRevision??data.workflowRevision??0);let refreshed=allStudents().find(matchesPayload);if(existing&&refreshed&&existing!==refreshed){Object.assign(existing,refreshed);for(const group of Object.values(data.groups||{})){const index=group.indexOf(refreshed);if(index>=0)group[index]=existing;}refreshed=existing;}cacheCurrentData();renderData({deferCounts:true});document.getElementById('permissionFilter').value=selected||'ALL';document.getElementById('search').value=search;renderRows({refreshCounts:false});window.scrollTo(0,scrollY);return refreshed?{student:refreshed,workflowRevision:data.workflowRevision}:null;}
function isUncertainWriteTransportError(error){return error?.outcomeUnknown===true||error?.code==='API_RESPONSE_TIMEOUT'||error?.code==='API_POST_SUBMIT_FAILED';}
// While a mark is being saved, a fresh student list can arrive that does not
// have it yet. Keep the same student row, with what staff just tapped.
const EXCEPTION_FIELDS=['temporaryAuthorizations','cardHoldAuthorization','oneDayPermissionAuthorization','permissionDate','permissionDateSource','permissionDateUpdatedAt','permissionHistory','permissionRecordConflict','permissionWorkNoPaymentKey'];
const CARD_FIELDS=['cardStatus','cardStatusUpdatedAt','cardWorkIssuedPaymentKey','manualActionState','manualActionUpdatedAt'],PERMISSION_FIELDS=['permissionDate','permissionDateSource','permissionDateUpdatedAt','permissionHistory','permissionRecordConflict','partialPaymentReviewDate','partialPaymentReviewPending'],MARK_FIELDS=['permissionWorkIssuedPaymentKey','permissionWorkIssuedAt','expiringTomorrowMessageKey','expiringTomorrowMessageSentAt','permissionGivenTodayMessageKey','permissionGivenTodayMessageSentAt','diaryWrittenKey','diaryWrittenAt','slipCollectedKey','slipCollectedMessageKey','slipCollectedMessageSentAt','permissionSlipMessageKey','partialPaymentMessageKey','partialPaymentMessageSentAt'];
const savingStudents=new Map(),SAVED_FIELDS={saveActionState:CARD_FIELDS,savePermission:PERMISSION_FIELDS,reviewPartialPayment:PERMISSION_FIELDS,saveWorkIssue:[...MARK_FIELDS,...CARD_FIELDS],saveTemporaryAuthorization:EXCEPTION_FIELDS,revokeTemporaryAuthorization:EXCEPTION_FIELDS};
function keepStudentsBeingSaved(dashboard,exceptKey=''){
  for(const [key,entry] of savingStudents){
    if(key===exceptKey||!entry.student)continue;const list=dashboard?.groups?.[entry.student.group],index=Array.isArray(list)?list.findIndex(item=>studentRevisionKey(item)===key):-1;if(index<0||list[index]===entry.student)continue;
    const mine={};for(const field of entry.fields)if(Object.hasOwn(entry.student,field))mine[field]=entry.student[field];
    list[index]=Object.assign(entry.student,list[index],mine);if(typeof invalidateStudentMetrics==='function')invalidateStudentMetrics(entry.student);
  }
}
function saveStudentWork(action,payload){
  const key=studentRevisionKey(payload),entry=savingStudents.get(key)||{count:0,fields:new Set(),student:allStudents().find(item=>studentRevisionKey(item)===key)};entry.count++;(SAVED_FIELDS[action]||[]).forEach(field=>entry.fields.add(field));savingStudents.set(key,entry);
  const done=()=>{if(--entry.count<=0&&savingStudents.get(key)===entry)savingStudents.delete(key);},request=saveWorkActionWithRetry(action,payload);
  // Later than the caller's own reply handling, which updates this same row.
  request.then(()=>setTimeout(done,0),()=>setTimeout(done,0));return request;
}
function saveWorkActionWithRetry(action,payload,attempt=0){return callApi(action,payload).then(result=>{if(result?.ok)return result;throw new Error(result?.error||'The save did not complete.');}).catch(async error=>{const message=safe(error?.message||error).toLowerCase(),stale=/out of date|refresh the verified|student list changed/.test(message),conflict=/another staff member changed/.test(message),uncertain=isUncertainWriteTransportError(error);if(stale||conflict||uncertain){const verified=await refreshDashboardForWorkflowRetry(payload).catch(()=>null);if(verified&&workflowWriteMatchesDashboard(action,payload,verified.student)){const student=verified.student,authorization=student.temporaryAuthorizations?.[payload.type]||student[payload.type==='MUST_HOLD_CARD'?'cardHoldAuthorization':'oneDayPermissionAuthorization']||{};return {ok:true,data:{state:student.manualActionState,cardStatus:student.cardStatus,permissionDate:student.permissionDate,permissionDateSource:student.permissionDateSource,updatedAt:student.permissionDateUpdatedAt||student.manualActionUpdatedAt||student.cardStatusUpdatedAt||authorization.updatedAt||'',reviewComplete:action==='reviewPartialPayment',cleared:action==='saveWorkIssue'&&!payload.paymentKey,issuedAt:student.workIssueUpdatedAt||student.cardStatusUpdatedAt||student.manualActionUpdatedAt||'',type:payload.type,expiresOn:authorization.expiresOn||'',originalAction:authorization.originalAction||'',eventKey:authorization.eventKey||'',createdAt:authorization.createdAt||'',revokedAt:authorization.revokedAt||'',commitmentConfirmed:authorization.commitmentConfirmed,workflowRevision:verified.workflowRevision},workflowRevision:verified.workflowRevision,verifiedAfterUncertainWrite:true};}if(uncertain&&!verified)throw new Error('The save outcome could not be verified. Refresh the student list before trying again.');if(conflict)throw new Error(publicActionError(error));if(stale&&attempt<2)return saveWorkActionWithRetry(action,payload,attempt+1);}const retryable=uncertain||/another change|still saving|update is running|timed out|did not respond|network|try again in a moment|retry the card action|save did not complete/.test(message);if(!retryable||attempt>=8)throw new Error(publicActionError(error));return new Promise(resolve=>setTimeout(resolve,Math.min(6000,400*Math.pow(1.7,attempt)))).then(()=>saveWorkActionWithRetry(action,payload,attempt+1));});}
function savePermissionWorkIssued(student,button,workType='PERMISSION',explicitKey=''){
  if(!requireFreshStudentData()||!student)return;
  const undoing=button.dataset.saved==='yes';if(button.disabled&&!undoing)return;
  const messageStatusOnly=workType==='SLIP_MESSAGE'||workType==='PERMISSION_MESSAGE';
  const field=workType==='CARD'?'cardWorkIssuedPaymentKey':workType==='MESSAGE'?'expiringTomorrowMessageKey':workType==='GIVEN_MESSAGE'?'permissionGivenTodayMessageKey':workType==='DIARY_WRITTEN'?'diaryWrittenKey':workType==='SLIP_COLLECTED'?'slipCollectedKey':workType==='SLIP_MESSAGE'?'slipCollectedMessageKey':workType==='PERMISSION_MESSAGE'?'permissionSlipMessageKey':workType==='PARTIAL_PAYMENT_MESSAGE'?'partialPaymentMessageKey':'permissionWorkIssuedPaymentKey';
  const sentAtField=workType==='MESSAGE'?'expiringTomorrowMessageSentAt':workType==='GIVEN_MESSAGE'?'permissionGivenTodayMessageSentAt':workType==='SLIP_MESSAGE'?'slipCollectedMessageSentAt':workType==='PARTIAL_PAYMENT_MESSAGE'?'partialPaymentMessageSentAt':workType==='DIARY_WRITTEN'?'diaryWrittenAt':workType==='PERMISSION'?'permissionWorkIssuedAt':'',oldSentAt=sentAtField?String(student[sentAtField]||''):'';
  const oldKey=String(student[field]||''),oldCardStatus=student.cardStatus,oldCardStatusUpdatedAt=student.cardStatusUpdatedAt,oldManualActionState=student.manualActionState;
  const key=undoing?oldKey:(explicitKey||(workType==='CARD'?'CARD_ELIGIBLE':workType==='PERMISSION'?permissionSlipKey(student):workType==='PERMISSION_MESSAGE'?(bulkPermissionSlipKey(student)||currentYearPaymentWorkKey(student)):workType==='PARTIAL_PAYMENT_MESSAGE'?String(student.partialPaymentEventKey||''):workType==='MESSAGE'?permissionExpiringTomorrowWorkKey(student):workType==='GIVEN_MESSAGE'?permissionGivenTodayMessageKey(student):workType==='SLIP_COLLECTED'||workType==='SLIP_MESSAGE'?effectivePermissionDate(student):''));
  if(!undoing&&!key){status('Cannot save this task','This item is no longer in the current list. Refresh and try again.',true);return;}
  const writeChannel=workType==='CARD'?'workflowState':`work:${field}`,writeEpoch=nextStudentWriteEpoch(student,writeChannel);
  if(undoing){
    student[field]='';if(sentAtField)student[sentAtField]='';if(workType==='CARD'){student.cardStatus='';if(oldManualActionState==='CARD_ISSUED')student.manualActionState='';student.cardStatusUpdatedAt='';invalidateStudentMetrics(student);}
    button.dataset.label=button.querySelector('span')?.textContent||'';button.dataset.saved='';button.disabled=true;button.classList.remove('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent='Saving...';
    const req=saveStudentWork('saveWorkIssue',{admission:safe(student.admission),group:safe(student.group),workType,paymentKey:''});
    cacheCurrentData();renderRowsInPlace();renderPermissionActions();
    req.then(result=>{if(!isCurrentStudentWriteEpoch(student,writeChannel,writeEpoch)){button.disabled=false;return;}if(!result.ok)throw new Error(result.error||'Could not undo this action.');if(workType==='CARD'){student.cardStatus=result.data.cardStatus||'';student.cardStatusUpdatedAt=result.data.updatedAt||'';}advanceWorkflowRevision(result.data.workflowRevision);queueStudentCacheWrite();renderRows({refreshCounts:false});renderPermissionActions();})
      .catch(error=>{if(!isCurrentStudentWriteEpoch(student,writeChannel,writeEpoch)){button.disabled=false;return;}student[field]=oldKey;if(sentAtField)student[sentAtField]=oldSentAt;student.cardStatus=oldCardStatus;student.manualActionState=oldManualActionState;student.cardStatusUpdatedAt=oldCardStatusUpdatedAt;invalidateStudentMetrics(student);button.disabled=false;button.dataset.saved='yes';button.classList.add('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent=button.dataset.label||'Message sent';cacheCurrentData();renderRows({refreshCounts:false});renderPermissionActions();status('Undo failed',safe(error.message||'Please retry.'),true);});
    return;
  }
  const keyToSave=explicitKey||(workType==='CARD'?'CARD_ELIGIBLE':workType==='PERMISSION'?permissionSlipKey(student):workType==='PERMISSION_MESSAGE'?(bulkPermissionSlipKey(student)||currentYearPaymentWorkKey(student)):workType==='PARTIAL_PAYMENT_MESSAGE'?String(student.partialPaymentEventKey||''):workType==='MESSAGE'?permissionExpiringTomorrowWorkKey(student):workType==='GIVEN_MESSAGE'?permissionGivenTodayMessageKey(student):workType==='SLIP_COLLECTED'||workType==='SLIP_MESSAGE'?effectivePermissionDate(student):'');
  if(!keyToSave){status('Cannot save this task','This item is no longer in the current list. Refresh and try again.',true);return;}
  const originalLabel=button.querySelector('span')?.textContent||'';student[field]=keyToSave;if(sentAtField)student[sentAtField]=new Date().toISOString();
  if(workType==='CARD'){student.cardStatus='ISSUED';student.manualActionState='CARD_ISSUED';student.cardStatusUpdatedAt=new Date().toISOString();invalidateStudentMetrics(student);}if(workType==='SLIP_COLLECTED')invalidateStudentMetrics(student);
  const savedLabel=workType==='CARD'?'Card issued':workType==='SLIP_COLLECTED'?'Collected':workType==='PERMISSION'?'Issued':workType==='DIARY_WRITTEN'?'Diary written':'Message sent';
  button.disabled=true;button.dataset.saved='';button.classList.add('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent=savedLabel;button.setAttribute('aria-label',savedLabel);if(!String(document.getElementById('permissionFilter')?.value||'').startsWith('PARENT_MESSAGES')||parentMessageSentToday(student))button.closest('tr')?.classList.add('work-issued');
  const saveRequest=workType==='CARD'?saveStudentWork('saveActionState',{admission:safe(student.admission),group:safe(student.group),state:'CARD_ISSUED'}):saveStudentWork('saveWorkIssue',{admission:safe(student.admission),group:safe(student.group),workType,paymentKey:keyToSave});
  saveRequest.then(result=>{if(!isCurrentStudentWriteEpoch(student,writeChannel,writeEpoch)){button.disabled=false;return;}if(!result.ok)throw new Error(result.error||'Could not save this task status.');if(workType==='CARD'){student.cardStatus=result.data.cardStatus||'ISSUED';student.manualActionState=result.data.state||'CARD_ISSUED';student.cardStatusUpdatedAt=result.data.updatedAt||result.data.issuedAt||student.cardStatusUpdatedAt;invalidateStudentMetrics(student);}else student[field]=result.data.paymentKey;if(['MESSAGE','GIVEN_MESSAGE','SLIP_MESSAGE','PARTIAL_PAYMENT_MESSAGE'].includes(workType))student.messageTasks=(student.messageTasks||[]).map(task=>task.eventKey===keyToSave?{...task,status:'SENT',sentAt:result.data.issuedAt||new Date().toISOString()}:task);if(sentAtField)student[sentAtField]=result.data.issuedAt||student[sentAtField];advanceWorkflowRevision(result.data.workflowRevision);queueStudentCacheWrite();button.dataset.saved='yes';button.disabled=false;if(button.querySelector('span'))button.querySelector('span').textContent=savedLabel;button.setAttribute('aria-label',`${savedLabel}. Tap to undo.`);button.classList.add('is-issued');if(isInChargeLogin()&&data&&!loginPaymentDeltaWarning)refreshInchargeFreshnessNotice();queueWorkSummaryRefresh();})
    .catch(error=>{if(!isCurrentStudentWriteEpoch(student,writeChannel,writeEpoch)){button.disabled=false;return;}student[field]=oldKey;if(sentAtField)student[sentAtField]=oldSentAt;if(workType==='CARD'){student.cardStatus=oldCardStatus;student.manualActionState=oldManualActionState;student.cardStatusUpdatedAt=oldCardStatusUpdatedAt;invalidateStudentMetrics(student);}if(workType==='SLIP_COLLECTED')invalidateStudentMetrics(student);button.closest('tr')?.classList.remove('work-issued');button.disabled=false;button.dataset.saved='';button.classList.remove('is-issued');if(button.querySelector('span'))button.querySelector('span').textContent=originalLabel;button.setAttribute('aria-label',button.title);cacheCurrentData();if(!messageStatusOnly){renderRows({refreshCounts:false});renderPermissionActions();}const failure=`${safe(student.name||student.admission)}: Could not save this action. ${safe(error.message||'Please try again.')}`;status('Task status not saved',failure,true);const notice=document.getElementById('inchargeSimpleNotice');if(isInChargeLogin()&&notice){notice.textContent=failure;notice.classList.remove('is-stale');notice.classList.add('is-error');}});
}
function setIdCardTolerance(){const selectedGroup=document.getElementById('groupFilter')?.value||'All',groupSelect=document.getElementById('toleranceGroup');if(groupSelect)groupSelect.value=selectedGroup==='All'?'All Groups':groupMembers(selectedGroup)[0];loadToleranceForSelectedGroup();setToleranceResult('');renderToleranceList();document.getElementById('toleranceModal').hidden=false;}
function toleranceText(settings){return settings.type==='monthPercentage'?`${Number(settings.percent||0)}% of ${safe(settings.month||defaultWorkMonth()).slice(0,1)}${safe(settings.month||defaultWorkMonth()).slice(1).toLowerCase()} fee due`:settings.type==='percentage'?`${Number(settings.percent||0)}% of fee till today`:money(Number(settings.cents||0)/100);}
function setToleranceResult(text,failed=false){const note=document.getElementById('toleranceResult');note.textContent=text;note.hidden=!text;note.classList.toggle('is-error',failed);}
// What is saved now for every group, so staff can see that a change was kept.
function renderToleranceList(savedGroup=''){const list=document.getElementById('toleranceList');list.replaceChildren();Array.from(document.getElementById('toleranceGroup').options,option=>option.value).filter(group=>group!=='All Groups').forEach(group=>{const students=allStudents().filter(student=>displayGroup(student.group)===group);if(!students.length)return;const row=document.createElement('li'),name=document.createElement('strong'),value=document.createElement('span'),cards=document.createElement('small');name.textContent=group;value.textContent=toleranceText(toleranceSettingsFor(group));cards.textContent=`${students.filter(biometricCardWorkEligible).length} ${noCardWorkflowGroup(group)?'no due':'cards to issue'}`;row.classList.toggle('just-saved',group===savedGroup);row.append(name,value,cards);list.append(row);});}
function loadToleranceForSelectedGroup(){setToleranceResult('');const group=document.getElementById('toleranceGroup')?.value||'All Groups',settings=group==='All Groups'?{type:data?.idCardToleranceType||'amount',percent:Number(data?.idCardTolerancePercent||0),month:data?.idCardToleranceMonth||defaultWorkMonth(),cents:Number(data?.idCardToleranceCents||0)}:toleranceSettingsFor(group);const type=document.getElementById('toleranceType'),value=document.getElementById('toleranceValue'),month=document.getElementById('toleranceMonth');type.value=['percentage','monthPercentage'].includes(settings.type)?settings.type:'amount';type.dataset.previous=type.value;value.value=type.value==='percentage'||type.value==='monthPercentage'?String(settings.percent||0):String(Number(settings.cents||0)/100);if(month)month.value=MONTH_ORDER.includes(settings.month)?settings.month:defaultWorkMonth();toggleToleranceUnit();}
function changeToleranceType(){const type=document.getElementById('toleranceType'),value=document.getElementById('toleranceValue');if(type.value==='monthPercentage'&&type.dataset.previous!=='monthPercentage')value.value='100';type.dataset.previous=type.value;toggleToleranceUnit();}
function toggleToleranceUnit(){const type=document.getElementById('toleranceType').value,input=document.getElementById('toleranceValue'),unit=document.getElementById('toleranceUnit'),hint=document.getElementById('toleranceHint'),monthField=document.getElementById('toleranceMonthField'),valueLabel=document.getElementById('toleranceValueLabel'),percent=type==='percentage'||type==='monthPercentage';if(monthField)monthField.hidden=type!=='monthPercentage';input.max=percent?'100':'1000000';input.step='0.01';unit.textContent=percent?'%':'₹';if(valueLabel)valueLabel.textContent=percent?'Allowed percentage':'Allowed amount';hint.textContent=type==='monthPercentage'?'Student gets a card if the fee due is not more than this percentage of that month’s unpaid fee.':type==='percentage'?'Student gets a card if the fee due is not more than this percentage of the fee till today.':'Student gets a card if the fee due is not more than this amount.';}
function closeTolerance(){document.getElementById('toleranceModal').hidden=true;}
function saveIdCardTolerance(event){event.preventDefault();const type=document.getElementById('toleranceType').value,value=Number(document.getElementById('toleranceValue').value),month=document.getElementById('toleranceMonth')?.value||defaultWorkMonth(),group=document.getElementById('toleranceGroup')?.value||'All Groups';if(!Number.isFinite(value)||value<0||(['percentage','monthPercentage'].includes(type)&&value>100)||(type==='amount'&&value>1000000)){window.alert(['percentage','monthPercentage'].includes(type)?'Enter a percentage from 0 to 100.':'Enter an amount from ₹0 to ₹10,00,000.');return;}const button=document.getElementById('saveTolerance');dataRequestGeneration++;button.disabled=true;button.textContent='Saving...';setToleranceResult('');callApi('saveTolerance',{type,value:String(value),month,group}).then(result=>{if(!result.ok)throw new Error(result.error||'Could not save the tolerance.');const saved=result.data||{},settings=type==='percentage'||type==='monthPercentage'?{type,percent:Number(saved.percent??value),month:type==='monthPercentage'?(saved.month||month):'',cents:0}:{type,cents:Number(saved.idCardToleranceCents??Math.round(value*100)),percent:0,month:''};if(group==='All Groups'){data.idCardToleranceType=type;if(type==='percentage'||type==='monthPercentage')data.idCardTolerancePercent=settings.percent;if(type==='monthPercentage')data.idCardToleranceMonth=settings.month;if(type==='amount')data.idCardToleranceCents=settings.cents;}else{data.idCardToleranceByGroup=data.idCardToleranceByGroup||{};data.idCardToleranceByGroup[group]=settings;}allStudents().forEach(invalidateStudentMetrics);cacheCurrentData();renderRows();renderPermissionActions();renderUpdateMotivationStats();updateToleranceButton();const text=`${group==='All Groups'?'Groups without their own tolerance':group}: ${toleranceText(settings)}`;setToleranceResult(`✓ Saved. ${text}`);renderToleranceList(group);status('Tolerance saved',text);}).catch(error=>{const message=publicActionError(error);if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}setToleranceResult(`Not saved. ${message}`,true);status('Tolerance not saved',message,true);}).finally(()=>{button.disabled=false;button.textContent='Save tolerance';});}
function updateToleranceButton(){const bold=document.getElementById('sendBoldButton');if(bold)bold.disabled=!data||currentAccessGroup()!=='All Groups'||Boolean(data.financialDataUnavailable);}
function bulkPermissionCandidates(){if(!data)return [];const criteria=document.getElementById('bulkPermissionCriteria').value,month=document.getElementById('bulkPermissionMonth').value,group=document.getElementById('bulkPermissionGroup')?.value||'All Groups',max=Number(document.getElementById('bulkPermissionMaxDue').value||0);return allStudents().filter(student=>{if(group!=='All Groups'&&!studentMatchesAccessGroup(student,group))return false;const components=studentComponents(student).filter(item=>Number(item.amount||0)>0),total=components.reduce((sum,item)=>sum+Number(item.amount||0),0);if(!components.length)return false;if(criteria==='MAX_DUE')return max>0&&total<=max;
  if(criteria==='ACTION_LIST')return inchargeActionNeeded(student);
  // Use the exact same definition as the month bifurcation report: the
  // selected month has an outstanding balance and there are no earlier or
  // unclassified outstanding components. Later due months do not disqualify.
  return monthExclusive(student,month);
});}
function updateBulkPermissionDefaults(){const criteria=document.getElementById('bulkPermissionCriteria').value,month=document.getElementById('bulkPermissionMonth').value,date=document.getElementById('bulkPermissionDate'),monthSelect=document.getElementById('bulkPermissionMonth'),help=document.getElementById('bulkPermissionHelp');document.getElementById('bulkPermissionMonthField').hidden=criteria!=='MONTH_ONLY';document.getElementById('bulkPermissionMaxDueField').hidden=criteria!=='MAX_DUE';monthSelect.disabled=criteria!=='MONTH_ONLY';date.min=localIsoToday();if(date.value&&date.value<date.min)date.value='';help.textContent=criteria==='MONTH_ONLY'?'Students who owe for this month and have no earlier dues.':'Students whose total balance is this amount or less.';previewBulkPermission();}
// The same students who can be given one day by themselves: no date is running.
// One day is for students with no date running, so it starts with the Action list.
function changeBulkKind(){const oneDay=bulkOneDayChosen(),criteria=document.getElementById('bulkPermissionCriteria'),option=criteria.querySelector('option[value="ACTION_LIST"]');option.hidden=!oneDay;option.disabled=!oneDay;criteria.value=oneDay?'ACTION_LIST':'MONTH_ONLY';updateBulkPermissionDefaults();}
function bulkOneDayChosen(){return document.getElementById('bulkPermissionKind')?.value==='ONE_DAY';}
function bulkOneDayStudents(candidates){return candidates.filter(student=>!noCardWorkflowGroup(student.group)&&!oneDayPermissionActive(student)&&oneDayPermissionActiveOrDue(student));}
function previewBulkPermission(){const criteria=document.getElementById('bulkPermissionCriteria')?.value;if(!criteria)return;const oneDayBulk=bulkOneDayChosen();document.getElementById('bulkPermissionDateField').hidden=oneDayBulk;document.getElementById('bulkPermissionHelp').hidden=oneDayBulk;if(oneDayBulk){const all=bulkPermissionCandidates(),count=bulkOneDayStudents(all).length;document.getElementById('bulkPermissionPreview').textContent=`${count.toLocaleString('en-IN')} students get one day, today only. ${all.length>count?`${(all.length-count).toLocaleString('en-IN')} others already have a date or cannot get one day. `:''}Parents get a message. No slip.`;return;}const candidates=bulkPermissionCandidates(),count=candidates.length,group=document.getElementById('bulkPermissionGroup')?.value||'All Groups',requested=toIsoDate(document.getElementById('bulkPermissionDate')?.value||''),preserved=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return Boolean(existing&&requested&&existing>requested);}).length,sameDate=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return Boolean(existing&&requested&&existing===requested);}).length,el=document.getElementById('bulkPermissionPreview');el.textContent=`${count.toLocaleString('en-IN')} students in ${group} match this rule. ${preserved} later deadlines will stay; ${sameDate} already have this date. Preview only; nothing is saved.`;}
function openBulkPermission(){if(!data||currentAccessGroup()!=='All Groups'){status('Bulk permission unavailable','Sign in with the universal passcode to use this control.',true);return;}const groupSelect=document.getElementById('bulkPermissionGroup');if(groupSelect){const chosen=document.getElementById('groupFilter')?.value;groupSelect.value=chosen===COMBINED_GROUP?chosen:'All Groups';}document.getElementById('bulkPermissionKind').value='DATE';changeBulkKind();document.getElementById('bulkPermissionModal').hidden=false;}
function applyBulkOneDay(){
  const button=document.getElementById('applyBulkPermissionButton'),chosen=bulkOneDayStudents(bulkPermissionCandidates());
  if(!chosen.length){status('No students to give one day','Change the group, rule or month.',true);return;}
  if(!window.confirm(`Give one day permission, today only, to ${chosen.length} students? Their parents move to Parent messages. No slip is needed.`))return;
  button.disabled=true;button.textContent='Saving\u2026';status('Saving one day permission',`${chosen.length.toLocaleString('en-IN')} students`);
  callApi('bulkOneDay',{students:JSON.stringify(chosen.map(student=>[safe(student.group),safe(student.admission)]))}).then(result=>{
    if(!result.ok)throw new Error(result.error||'One day permission could not be saved.');
    const saved=result.data||{};applyWorkflowChangesToDashboard(data,saved.changes||[]);(saved.changes||[]).forEach(change=>change.items.forEach(item=>noteStudentRevision({group:change.group,admission:item.admission},saved.workflowRevision)));if(saved.workflowRevision)advanceWorkflowRevision(saved.workflowRevision);
    cacheCurrentData();renderRows();document.getElementById('bulkPermissionModal').hidden=true;status('One day permission saved',`${Number(saved.given||0).toLocaleString('en-IN')} students, today only.${saved.skipped?` ${Number(saved.skipped).toLocaleString('en-IN')} were left as they are.`:''} Send the messages from Parent messages.`);
  }).catch(error=>{status('One day permission not saved',publicActionError(error),true);}).finally(()=>{button.disabled=false;button.textContent='Save permissions';});
}
function applyBulkPermission(){
  if(bulkOneDayChosen()){applyBulkOneDay();return;}
  const button=document.getElementById('applyBulkPermissionButton'),criteria=document.getElementById('bulkPermissionCriteria').value,month=document.getElementById('bulkPermissionMonth').value,group=document.getElementById('bulkPermissionGroup')?.value||'All Groups',date=document.getElementById('bulkPermissionDate').value,maxDue=document.getElementById('bulkPermissionMaxDue').value,candidates=bulkPermissionCandidates(),requestedDate=toIsoDate(date);
  if(!candidates.length){status('No matching students','Change the group, rule or month and preview again.',true);return;}
  if(!requestedDate||requestedDate<localIsoToday()){status('Choose a valid date','Choose today or a later date before saving.',true);return;}
  const toUpdate=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return !existing||existing<requestedDate;}),preserved=candidates.filter(student=>{const existing=toIsoDate(student.permissionDate);return Boolean(existing&&existing>requestedDate);}).length,sameDate=candidates.length-toUpdate.length-preserved;
  if(!window.confirm(`Update ${toUpdate.length} permissions in ${group} through ${formatPermissionDisplayDate(requestedDate)}? Keep ${preserved} later deadlines and ${sameDate} matching dates unchanged?`))return;
  const previous=toUpdate.map(student=>({student,date:student.permissionDate,source:student.permissionDateSource,updatedAt:student.permissionDateUpdatedAt,history:student.permissionHistory,noPaymentKey:student.permissionWorkNoPaymentKey}));
  previous.forEach(({student})=>{student.permissionDate=requestedDate;student.permissionDateSource='BULK';delete student.permissionWorkNoPaymentKey;invalidateStudentMetrics(student);});
  cacheCurrentData();renderRows();status('Saving bulk permissions',`Updating ${toUpdate.length.toLocaleString('en-IN')} students in ${group}; keeping ${preserved} later deadlines.`);button.disabled=true;button.textContent='Saving…';
  callApi('bulkPermission',{criteria,month,maxDue,date:requestedDate,group,includeToday:'true',previewCount:String(candidates.length)}).then(result=>{
    if(!result.ok)throw new Error(result.error||'Bulk permissions could not be saved.');
    const saved=result.data||{},changed=Array.isArray(saved.changes)?saved.changes:[];applyWorkflowChangesToDashboard(data,changed.map(item=>({...item,type:'permission'})));
    const byIdentity=new Map(allStudents().map(student=>[`${String(student.group||'').trim().toUpperCase()}|${String(student.admission||'').trim()}`,student]));
    (saved.unchangedStates||[]).forEach(item=>{const identity=`${String(item.group||group).trim().toUpperCase()}|${String(item.admission||'').trim()}`,student=byIdentity.get(identity);if(student){student.permissionDate=toIsoDate(item.permissionDate)||student.permissionDate;student.permissionDateSource=item.permissionDateSource||student.permissionDateSource||'';student.permissionDateUpdatedAt=item.permissionDateUpdatedAt||student.permissionDateUpdatedAt||'';invalidateStudentMetrics(student);}});
    changed.forEach(item=>noteStudentRevision(item,saved.workflowRevision));advanceWorkflowRevision(saved.workflowRevision);cacheCurrentData();renderRows();document.getElementById('bulkPermissionModal').hidden=true;
    status('Bulk permissions saved',`${Number(saved.updated||0).toLocaleString('en-IN')} updated; ${Number(saved.retained||0).toLocaleString('en-IN')} later deadlines kept; ${Number(saved.sameDate||0).toLocaleString('en-IN')} already had this date.`);
  }).catch(error=>{
    previous.forEach(({student,date:oldDate,source,updatedAt,history,noPaymentKey})=>{student.permissionDate=oldDate;student.permissionDateSource=source;student.permissionDateUpdatedAt=updatedAt;student.permissionHistory=history;student.permissionWorkNoPaymentKey=noPaymentKey;invalidateStudentMetrics(student);});
    cacheCurrentData();renderRows();status('Bulk permission failed',safe(error.message||'No permissions were saved. Retry after refreshing verified data.'),true);
  }).finally(()=>{button.disabled=false;button.textContent='Save permissions';});
}
function updateScheduleButton(){const button=document.getElementById('scheduleButton');if(!button)return;button.textContent='FULL REVIEW · 00:00 + 12:00';button.title='SchoolKnot is fully reviewed twice daily in India time.';button.classList.remove('schedule-error');}
// New payments come in by themselves while a page is open. The server lets only
// one of all the open pages start a check, and nothing on the page waits for it.
let quietPaymentAskedAt=0;
function askForNewPayments(){
  if(!data||document.visibilityState!=='visible'||KTS_SCHOOLS.includes(currentAccessGroup())||loginPaymentDeltaInFlight||Date.now()-paymentCheckFailedAt<600000)return;
  const checked=Date.parse(data.lastPaymentCheck||'')||0;const soon=sendingMessages();if(Date.now()-checked<(soon?40000:60000)||Date.now()-quietPaymentAskedAt<50000)return;
  quietPaymentAskedAt=Date.now();callApi('paymentDelta',soon?{quiet:'yes',soon:'yes'}:{quiet:'yes'}).catch(()=>{});
}
// A check that found nothing new still moves the time in the header.
function showPaymentCheckTime(stamp){
  if(!data||!stamp||!(Date.parse(stamp)>(Date.parse(data.lastPaymentCheck||'')||0)))return;data.lastPaymentCheck=stamp;queueStudentCacheWrite();
  document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);
  if(isInChargeLogin()){if(!loginPaymentDeltaWarning)refreshInchargeFreshnessNotice();}else if(/^Updated till/.test(document.getElementById('statusText').textContent))status('Saved balances ready','');
}
function startBackgroundRefreshMonitor(){
  if(backgroundRefreshTimer||!sessionToken)return;
  backgroundRefreshTimer=setInterval(()=>{
    if(!sessionToken||pollTimer||backgroundRefreshInFlight)return;
    if(data&&document.visibilityState==='visible'&&Date.now()-ktsSyncStartedAt>600000)refreshKtsFees();
    askForNewPayments();
    backgroundRefreshInFlight=true;
    // Stale data already has a bounded retry path. Do not launch another full
    // roster request every timer tick while Sheets or Apps Script is slow.
    callApi('dashboardVersion').then(result=>{
      if(result?.ok)backgroundRefreshFailures=0;
      if(!sessionToken||!result?.ok)return;
      const revision=String(result.data?.revision||'');
      if((revision&&revision!==String(data?.dashboardRevision||''))||dashboardSnapshotChanged(result.data)||Number(result.data?.workflowRevision||0)>Number(data?.workflowRevision||0))loadData();
      else{showPaymentCheckTime(result.data?.lastPaymentCheck);rememberPaymentsKnown(result.data||{});}
    }).catch(()=>{backgroundRefreshFailures=Math.min(3,backgroundRefreshFailures+1);if(backgroundRefreshFailures===3&&data){if(isInChargeLogin())setInchargeFreshnessNotice('Could not check the latest payments.',{state:'failed',retry:true});else status('Saved balances available','Could not confirm whether newer figures are available. Tap refresh to check.',true);}}).finally(()=>{backgroundRefreshInFlight=false;});
  },60000);
  startLiveChanges();
}
// What staff save on one device shows on every other open page in a few seconds.
let liveTimer=null,liveBusy=false,liveFailures=0,liveNextAt=0,liveUnmatchedTo=0,liveRenderTimer=null;
function startLiveChanges(){if(!liveTimer)liveTimer=setInterval(checkLiveChanges,1000);}
function checkLiveChanges(){
  // The page's own save goes first; its reply already carries the new number.
  if(liveBusy||Date.now()<liveNextAt||document.hidden||!sessionToken||!data||loginSubmitting||data.financialDataUnavailable||studentWriteQueue.size)return;
  const since=Number(data.workflowRevision),from=data,token=sessionToken;if(!Number.isSafeInteger(since))return;
  // A check lost by a weak signal or a sleeping phone must not stop the next one.
  liveBusy=true;const check=++liveCheck,askedAt=Date.now();
  callApi('liveChanges',{since:String(since)}).then(result=>{
    if(!result?.ok||!result.data)throw new Error('No reply');
    liveFailures=0;
    if(check!==liveCheck||token!==sessionToken||from!==data||Number(data.workflowRevision)!==since||studentWriteQueue.size)return;
    const live=result.data,to=Number(live.to);listConfirmedAt=live.revision&&live.revision===String(data.dashboardRevision||'')?askedAt:0;
    if(live.reset){if(!pollTimer)loadData();return;}
    if(live.changes?.length&&to!==liveUnmatchedTo){
      const applied=applyWorkflowChangesToDashboard(data,live.changes);
      // Keep the old number when a student was not found, so a later save is checked again.
      if(applied.unresolved)liveUnmatchedTo=to;else data.workflowRevision=to;
      showLiveChanges();
    }else if(!live.changes?.length&&to>since)data.workflowRevision=to;
    if(!pollTimer&&live.revision&&live.revision!==String(data.dashboardRevision||''))loadData();
  }).catch(()=>{if(check===liveCheck)liveFailures=Math.min(2,liveFailures+1);}).finally(()=>{if(check!==liveCheck)return;liveBusy=false;liveNextAt=Date.now()+4000*Math.pow(2,liveFailures);});
}
// Wait until the finger or mouse is still, so a list never moves under a tap.
function showLiveChanges(){
  clearTimeout(liveRenderTimer);
  if(Date.now()-lastTouchAt<900){liveRenderTimer=setTimeout(showLiveChanges,500);return;}
  if(!data||!sessionToken)return;
  const top=window.scrollY;renderRows({refreshCounts:true});if(window.scrollY!==top)window.scrollTo(0,top);queueStudentCacheWrite();queueWorkSummaryRefresh();
}
let liveCheck=0;
function checkLiveNow(){if(document.hidden)return;liveCheck++;liveBusy=false;liveFailures=0;liveNextAt=0;checkLiveChanges();}
document.addEventListener('visibilitychange',checkLiveNow);window.addEventListener('online',checkLiveNow);window.addEventListener('pageshow',checkLiveNow);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(!sessionToken){warmApiConnection();return;}if(!backgroundRefreshInFlight){backgroundRefreshInFlight=true;callApi('dashboardVersion').then(result=>{if(result?.ok)backgroundRefreshFailures=0;const revision=String(result?.data?.revision||'');if(result?.ok&&((revision&&revision!==String(data?.dashboardRevision||''))||dashboardSnapshotChanged(result.data)||Number(result.data?.workflowRevision||0)>Number(data?.workflowRevision||0)))loadData();}).catch(()=>{backgroundRefreshFailures=Math.min(3,backgroundRefreshFailures+1);if(backgroundRefreshFailures===3&&data){if(isInChargeLogin())setInchargeFreshnessNotice('Could not check the latest payments.',{state:'failed',retry:true});else status('Saved balances available','Could not confirm whether newer figures are available. Tap refresh to check.',true);}}).finally(()=>{backgroundRefreshInFlight=false;});}});
// Staff keep this page open for days. Open the new version by itself, but only
// when nobody is in the middle of something.
let lastTouchAt=Date.now(),newBuildReady='';
for(const kind of ['pointerdown','keydown','wheel','touchstart'])document.addEventListener(kind,()=>{lastTouchAt=Date.now();},{passive:true});
// A page nobody touches for 30 minutes signs off. Two minutes before that, a
// page that is on the screen asks first.
const IDLE_END=30*60000,IDLE_ASK=28*60000,IN_USE_FOR=5*60000,IDLE_MESSAGE='Signed off after 30 minutes without use. Enter the passcode again.';
let lastActiveAt=Date.now(),activeSavedAt=0,idleClock=null,spentBreak=false,spentSentAt=Date.now(),spentMemory=null;
function savedActiveAt(){const saved=Number(sessionStorage.getItem('edunidhi_active_at')||0);return saved>0?saved:Date.now();}
function idleAsking(){return !document.getElementById('idleModal').hidden;}
function keepSignedIn(){lastActiveAt=Date.now();activeSavedAt=lastActiveAt;sessionStorage.setItem('edunidhi_active_at',String(lastActiveAt));clearInterval(idleClock);idleClock=null;document.getElementById('idleModal').hidden=true;}
// The Accounts Dept has its own sign-in, apart from the student pages.
let deskToken='';
function signedToken(){return sessionToken||deskToken;}
function signedGroup(){return deskToken?ACCOUNTS_LOGIN:currentAccessGroup();}
function staffActive(){
  // Waking a sleeping phone or computer is not use: look at the clock first.
  if(signedToken()&&Date.now()-lastActiveAt>=IDLE_END){checkIdle();return;}
  if(idleAsking())return;lastActiveAt=Date.now();if(lastActiveAt-activeSavedAt>10000){activeSavedAt=lastActiveAt;sessionStorage.setItem('edunidhi_active_at',String(lastActiveAt));}
}
function checkIdle(){
  if(!signedToken())return;const idle=Date.now()-lastActiveAt;
  if(idle>=IDLE_END){if(studentWriteQueue.size)return;clearInterval(idleClock);idleClock=null;lockWebsite(IDLE_MESSAGE);return;}
  if(idle<IDLE_ASK||document.hidden)return;
  const left=Math.ceil((IDLE_END-idle)/1000);document.getElementById('idleLeft').textContent=`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;
  if(idleAsking())return;document.getElementById('idleModal').hidden=false;document.getElementById('idleStay').focus();clearInterval(idleClock);idleClock=setInterval(checkIdle,1000);
}
let pointerAt='';
function watchStaff(target){
  for(const kind of ['pointerdown','keydown','wheel','touchstart','touchmove'])target.addEventListener(kind,staffActive,{passive:true,capture:true});
  // The browser also reports a still mouse when the page under it changes.
  target.addEventListener('pointermove',event=>{const at=`${event.screenX},${event.screenY}`;if(at===pointerAt)return;pointerAt=at;staffActive();},{passive:true});
}
watchStaff(document);
// The fees pages open in a frame of their own; work there counts too.
const watchedFrames=new WeakSet();
function watchAccountsFrame(){try{const page=document.querySelector('#schoolAccounts iframe')?.contentDocument;if(page&&!watchedFrames.has(page)){watchedFrames.add(page);watchStaff(page);}}catch{}}
// Time spent: from one touch to the next. A break longer than 30 minutes is left
// out, like the sign off. Each device keeps its own total for the day and sends
// the total, so a lost or repeated message never counts twice.
function spentBook(){let book=spentMemory;try{book=JSON.parse(localStorage.getItem('edunidhi_time_spent')||'null')||book;}catch{}if(!book?.device||!book.days)book={device:Array.from(crypto.getRandomValues(new Uint8Array(6)),value=>(value%36).toString(36)).join(''),days:{}};return book;}
function saveSpentBook(book){spentMemory=book;try{localStorage.setItem('edunidhi_time_spent',JSON.stringify(book));}catch{}}
function countTimeSpent(){
  if(!signedToken())return;const at=lastActiveAt,book=spentBook(),day=indiaTodayKey(),key=`${day}|${signedGroup()}`,oldest=new Date(Date.now()-2*86400000).toISOString().slice(0,10);
  for(const old of Object.keys(book.days))if(old.slice(0,10)<oldest)delete book.days[old];
  if(at<Date.parse(`${day}T00:00:00+05:30`))return;
  const entry=book.days[key]||(book.days[key]={ms:0,first:at,last:at,sent:0}),gap=at-Number(entry.last||at);if(!spentBreak&&gap>0&&gap<=IDLE_END)entry.ms+=gap;spentBreak=false;if(gap>0||!entry.last)entry.last=at;saveSpentBook(book);
}
function timeSpentToSend(){
  if(!signedToken())return [];const book=spentBook(),group=signedGroup();
  return Object.entries(book.days).filter(([key,entry])=>key.slice(11)===group&&Math.floor(entry.ms/1000)>entry.sent).sort(([a],[b])=>b.localeCompare(a)).map(([key,entry])=>{const seconds=Math.floor(entry.ms/1000);
    return {payload:{day:key.slice(0,10),seconds:String(seconds),first:String(entry.first),last:String(entry.last||''),device:book.device,kind:/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)?'PHONE':'COMPUTER'},saved(){const latest=spentBook();if(latest.days[key]){latest.days[key].sent=Math.max(latest.days[key].sent,seconds);saveSpentBook(latest);}}};});
}
// This device knows its own time best; the table need not wait for the sending.
function withOwnTime(spent){const book=spentBook(),group=signedGroup(),rows=spent.slice();for(const [key,entry] of Object.entries(book.days)){const day=key.slice(0,10),seconds=Math.floor(entry.ms/1000);if(key.slice(11)!==group||seconds<1)continue;const at=rows.findIndex(item=>item.day===day&&item.device===book.device&&item.group===group),own=at<0?null:rows[at];if(own&&own.seconds>=seconds)continue;const row={day,device:book.device,group,kind:own?.kind||(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)?'PHONE':'COMPUTER'),seconds,first:own?.first||entry.first,last:entry.last||own?.last||entry.first+entry.ms};if(own)rows[at]=row;else rows.push(row);}return rows;}
function sendTimeSpent(){spentSentAt=Date.now();for(const item of timeSpentToSend())callApi('timeSpent',{...item.payload,token:signedToken()}).then(result=>{if(result?.ok)item.saved();}).catch(()=>{});}
setInterval(()=>{watchAccountsFrame();checkIdle();countTimeSpent();if(Date.now()-spentSentAt>180000&&!document.hidden)sendTimeSpent();},15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){countTimeSpent();sendTimeSpent();return;}checkIdle();});window.addEventListener('pageshow',()=>checkIdle());
function pageIsBusy(){return Boolean(moneyWork.busy||moneyWork.ticked.size||pinDigits||loginSubmitting||loginRefreshInProgress||pollTimer||accountsMode||studentWriteQueue.size||document.querySelector('.modal:not([hidden])')||(!document.hidden&&Date.now()-lastTouchAt<120000));}
function openNewBuild(){
  if(!newBuildReady||pageIsBusy())return;
  // Once for each version, so an old copy from the network can never cause a loop.
  try{if(sessionStorage.getItem('edunidhi_opened_build')===newBuildReady)return;sessionStorage.setItem('edunidhi_opened_build',newBuildReady);}catch{return;}
  location.reload();
}
function checkNewBuild(){fetch(`index.html?check=${Date.now()}`,{cache:'no-store'}).then(response=>response.ok?response.text():'').then(page=>{const build=page.match(/app\.js\?v=([\w-]+)/)?.[1]||'';newBuildReady=build&&build!==APP_BUILD?build:'';openNewBuild();}).catch(()=>{});}
setInterval(checkNewBuild,600000);setInterval(openNewBuild,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkNewBuild();else openNewBuild();});
function loadMoreStudents(){const pendingSearch=searchRenderTimer!==null;clearTimeout(searchRenderTimer);searchRenderTimer=null;rowLimit+=100;renderRows({refreshCounts:false,reuseFiltered:!pendingSearch});}
function lakhMoney(value){return `\u20b9${(Number(value||0)/100000).toFixed(2)}L`;}
// A fee that was due last April or May (admission) is already due, though April stands at the end of the school year.
function dueBeforeJune(student){const due=pastDueMonthAmounts(student),now=MONTH_ORDER.indexOf(defaultWorkMonth());return MONTH_ORDER.reduce((sum,month,index)=>sum+(index>now?Number(due[month])||0:0),0);}
function updateInchargeSelectedBalance(){const el=document.getElementById('inchargeSelectedBalance');if(!el)return;el.hidden=!sessionStorage.getItem('edunidhi_session');if(el.hidden)return;const group=document.getElementById('groupFilter')?.value||'All',selected=document.getElementById('permissionFilter')?.value||'ALL',groupRoster=allStudents().filter(student=>studentMatchesAccessGroup(student,group)),searching=Boolean(document.getElementById('search')?.value.trim())&&!reportList,roster=searching?filteredStudents:(selected==='ALL'?groupRoster:inchargeWorkStudents(selected,groupRoster)).filter(student=>reportList?.part?reportList.match(student):inchargeMonthMatches(student)),monthKey=MONTH_ORDER.includes(selectedWorkMonth)?selectedWorkMonth:'';if(!monthKey){const total=roster.reduce((sum,student)=>sum+pastDueTotal(student),0);el.textContent=`Total due: ${lakhMoney(total)}`;return;}const monthIndex=MONTH_ORDER.indexOf(monthKey),amountFor=(student,month)=>{const value=Number(monthAmounts(student)?.[month]);return Number.isFinite(value)?value:0;},monthTotal=roster.reduce((sum,student)=>sum+amountFor(student,monthKey),0),throughTotal=roster.reduce((sum,student)=>sum+MONTH_ORDER.slice(0,monthIndex+1).reduce((part,month)=>part+amountFor(student,month),0)+amountFor(student,UNSCHEDULED_MONTH)+dueBeforeJune(student),0),earlierTotal=Math.max(0,throughTotal-monthTotal),monthName=monthKey[0]+monthKey.slice(1).toLowerCase(),before=monthIndex?MONTH_ORDER[monthIndex-1]:'';el.textContent=monthPicked&&monthScope==='ONLY'?`Only ${monthName}: ${lakhMoney(monthTotal)}`:before?`Till ${before[0]+before.slice(1).toLowerCase()}: ${lakhMoney(earlierTotal)} + ${monthName}: ${lakhMoney(monthTotal)} = ${lakhMoney(throughTotal)}`:`${monthName}: ${lakhMoney(throughTotal)}`;}
function showSearchCount(query){const target=document.getElementById('searchCount');if(target)target.textContent=query?`${filteredStudents.length.toLocaleString('en-IN')} ${filteredStudents.length===1?'student':'students'}`:'';}
// Only the rows on the screen are drawn at once; the others follow in small
// steps, so a slow phone answers a tap without waiting for the whole list.
let rowDrawing=0;
function rowsOnScreen(body){rowDrawing++;const rows=body.children;let count=0;while(count<rows.length&&rows[count].getBoundingClientRect().top<innerHeight+200)count++;return Math.max(12,count+2);}
function drawRowsLater(body,students,drawRow){const drawing=rowDrawing;let next=0;const draw=()=>{if(drawing!==rowDrawing)return;const until=performance.now()+12,rows=[];do rows.push(drawRow(students[next++]));while(next<students.length&&performance.now()<until);body.append(...rows);if(next<students.length)setTimeout(step,16);},step=typeof asOneDrawing==='function'?asOneDrawing(draw):draw;setTimeout(step,30);}
function renderRows({refreshCounts=true,reuseFiltered=false,sortFiltered=false}={}){showInchargeMonth();
  if(!data)return;if(pendingLoginGroup){const allowed=['All',COMBINED_GROUP,...ALL_SCHOOL_GROUPS];document.getElementById('groupFilter').value=allowed.includes(pendingLoginGroup)?pendingLoginGroup:'All';pendingLoginGroup='';refreshCounts=true;}if(refreshCounts){renderStats();renderMonths();renderFeeTiers();renderDueFilter();renderPaidFilter();renderPermissionActions();syncFilterOptions();}const body=document.getElementById('studentRows'),firstRows=typeof rowsOnScreen==='function'?rowsOnScreen(body):rowLimit;body.replaceChildren();renderHeaders();
  updateInchargeSelectedBalance();if(data?.dashboardStale&&!isInChargeLogin()){document.getElementById('activeFilterSummary').textContent=data.workflowWritable===true&&!data.financialDataUnavailable?'You can keep working. New payments will be added automatically.':'Opening the full student list. Please wait a minute.';document.getElementById('summaryText').textContent='';}else if(filtersApplied&&/^(You can keep working|Opening the full)/.test(document.getElementById('activeFilterSummary').textContent))updateActiveFilterSummary();if(!filtersApplied){document.getElementById('activeFilterSummary').textContent='Choose your filters, then tap Apply filters to view students.';document.getElementById('summaryText').textContent='Choose filters to view student dues.';document.getElementById('tillMonthPill').hidden=true;document.getElementById('onlyMonthPill').hidden=true;document.getElementById('allMonthPill').hidden=true;return;}
  const query=document.getElementById('search').value.trim().toLocaleLowerCase(),group=document.getElementById('groupFilter').value,feeStatus=document.getElementById('feeStatus').value,month=document.getElementById('monthFilter').value;
  const selectedWork=document.getElementById('permissionFilter').value;
  if(!reuseFiltered)filteredStudents=allStudents().filter(student=>{
    if(!studentMatchesAccessGroup(student,group))return false;
    if(reportList)return reportList.match(student);
    if(!query&&sessionStorage.getItem('edunidhi_session')&&!inchargeMonthMatches(student))return false;
    if(selectedWork!=='ALL'&&!matchesTodayWork(student,selectedWork))return false;
    if(!studentMatchesFeeStatus(student,feeStatus))return false;
    const dueStatus=document.getElementById('dueFilter').value;if(dueStatus!=='ALL'&&studentDueStatus(student)!==dueStatus)return false;
    const paidStatus=document.getElementById('paidFilter').value;if(paidStatus!=='ALL'&&!studentPaidInPeriod(student,paidStatus))return false;
    if(!query&&month!=='All'&&selectedWork!=='ALL'&&month!==UNSCHEDULED_MONTH&&!Number(monthAmounts(student)[month]||0))return false;
    if(!query&&month!=='All'&&selectedWork==='ALL'){
      if(month===UNSCHEDULED_MONTH){if(!Number(monthAmounts(student)[month]||0))return false;}
      else if(monthGroupFilter==='TILL'&&!hasKnownDueBeforeMonth(student,month))return false;
      else if(monthGroupFilter==='ONLY'&&!monthExclusive(student,month))return false;
      else if(monthGroupFilter==='ALL'&&!hasDueThroughMonth(student,month))return false;
    }
    return !query||studentSearchMatches(student,query);
  });
  if(!reuseFiltered||sortFiltered)filteredStudents=sortStudentList(filteredStudents);
  renderSummary();if(reportList)showReportListTitle();else showMessageListSwitch();showSearchCount(query);
  updateInchargeSelectedBalance();
  const moreButton=document.getElementById('loadMoreStudents');moreButton.hidden=filteredStudents.length<=rowLimit;moreButton.textContent=`Load next ${Math.min(100,filteredStudents.length-rowLimit)} students (${Math.min(rowLimit,filteredStudents.length)} of ${filteredStudents.length} shown)`;
  if(!filteredStudents.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=COLUMN_KEYS.length;td.className='empty';td.textContent=query?'No students match your search.':'No students match these filters.';tr.append(td);body.append(tr);return;}
  const drawRow=student=>{const tr=document.createElement('tr'),workClass=sessionStorage.getItem('edunidhi_session')?inchargeWorkRowClass(student):'';tr.dataset.admission=safe(student.admission);tr.dataset.group=safe(student.group);if(workClass)tr.classList.add(...workClass.split(' '));const tone=permissionTone(student);if(tone)tr.classList.add(tone);COLUMN_KEYS.forEach(key=>tr.append(createCell(key,student)));openOnTap(tr,tr.querySelector('.student-name'),student);return tr;},shown=filteredStudents.slice(0,rowLimit);body.append(...shown.slice(0,firstRows).map(drawRow));if(shown.length>firstRows)drawRowsLater(body,shown.slice(firstRows),drawRow);
}
function createCell(key,student){
  const td=document.createElement('td'),last=shownPayment(student);td.dataset.key=key;
  if(key==='student'){const name=document.createElement('div'),meta=document.createElement('div'),dues=document.createElement('div');name.className='student-name';name.textContent=`${safe(student.name)} — ${safe(student.className)||'Class not listed'}`;const marks=studentMarks(student);if(marks.length){const box=document.createElement('span');box.className='family-marks';box.textContent=marks.map(item=>item[0]).join(' ');box.title=marks.map(item=>item[1]).join(', ');box.setAttribute('role','img');box.setAttribute('aria-label',box.title);name.append(box);}meta.className='student-meta';const shownAdmission=String(student.displayAdmission||student.admission||'');meta.textContent='Adm. '+safe(/^KTS::/i.test(shownAdmission)?(student.rollNo||'Not listed'):shownAdmission);dues.className='dues-line';const amounts=pastDueMonthAmounts(student),parts=MONTH_ORDER.filter(month=>amounts[month]>0).map(month=>[month[0]+month.slice(1,3).toLowerCase(),amounts[month]]);if(Number(amounts[UNSCHEDULED_MONTH]||0)>0)parts.push(['No date',amounts[UNSCHEDULED_MONTH]]);if(parts.length)parts.forEach(([month,amount])=>{const part=document.createElement('span'),label=document.createElement('small');part.className='due-part';label.textContent=month;part.append(label,` ${money(amount)}`);dues.append(part,' ');});else{dues.classList.add('no-dues');dues.textContent='No dues';}td.append(name,meta);if(document.getElementById('permissionFilter').value!=='BIOMETRIC_TO_ISSUE')td.append(dues);const task=schoolTaskLine(student);if(task)td.append(task);}
  else if(key==='lastPaid'&&(student.lastPaidUnavailable||student.financialRecordConflict)){td.className='last-paid financial-record-conflict';td.textContent='CHECK PAYMENT';td.title=student.financialRecordConflict?'A receipt could not be safely assigned to one group-scoped student identity. No receipt was added to this student total.':'The last payment will show here once the full list opens.';}
  else if(key==='lastPaid'){td.className='last-paid';if(last){const amount=document.createElement('strong'),date=document.createElement('small');amount.textContent=money(last.amount);date.textContent=lastPaidLabel(last);td.append(amount,date);td.title=last.feeMonth?'Latest recorded payment; the month shown is the latest fee month covered by this receipt.':'Latest recorded payment; no fee month is available for this receipt.';}else{td.textContent='No receipt';td.title='No payment receipt was found for this student.';}}
   else if(key==='dueTillDate'){td.className='due-amount';td.textContent=money(pastDueTotal(student));td.title='Past-due fees through the selected date. Late fees are not included.';}
   else if(key==='permissionDate'&&data?.financialDataUnavailable){td.className='permission-cell permission-record-conflict';td.textContent='PLEASE WAIT';td.title='Please wait for the full list to open before changing this.';}
   else if(key==='permissionDate'&&student.permissionRecordConflict){td.className='permission-cell permission-record-conflict';const value=document.createElement('span');value.className='permission-date-text';value.textContent='CHECK RECORD';td.title='Two different permission dates are saved. No permission date was selected. Tap to save the correct date; the old dates stay in the history.';td.setAttribute('role','button');td.tabIndex=0;td.setAttribute('aria-label',`Permission dates need checking for ${safe(student.name)}. Tap to save the correct date.`);td.onclick=()=>openPermissionActions(student);td.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openPermissionActions(student);}};td.append(value);}
   else if(key==='permissionDate'){const tone=permissionTone(student),iso=effectivePermissionDate(student),explicitDate=toIsoDate(student.permissionDate),isAuto=!explicitDate&&Boolean(iso),eligibleForCard=pastDueTotal(student)<=studentToleranceFor(student),noCard=noCardWorkflowGroup(student.group),cardIssued=!noCard&&(student.cardStatus==='ISSUED'||student.manualActionState==='CARD_ISSUED'),decided=actionDecision(student),actionLabel=decided==='STOP'&&stopTillPrayer(student)?'STOP TILL PRAYER':decided==='SEND'||decided==='STOP'?decided:'',today=toIsoDate(indiaToday());td.className='permission-cell permission-cell-button';td.classList.add(tone||(eligibleForCard?(cardIssued?'card-issued-cell':'card-issue-cell'):'permission-none'));const value=document.createElement('span');value.className='permission-date-text';const workFilter=document.getElementById('permissionFilter').value;if(workFilter==='TODAY_ACTION_LIST'){const decision=decided,action=document.createElement('strong'),date=document.createElement('small');value.classList.add('permission-action-label');action.textContent=decision==='ONE_DAY'?'ONE DAY PERMISSION':stopTillPrayer(student)?'STOP TILL PRAYER':decision||'STOP';date.textContent=decision==='ONE_DAY'?'Today only':iso?`${iso<today?'Ended ':''}${formatPermissionDisplayDate(iso)}`:'No permission given';value.replaceChildren(action,date);}else if(newDateNeeded(student)){const ask=document.createElement('strong'),old=document.createElement('small');ask.textContent='Give new date';old.textContent=iso?`Ended ${formatPermissionDisplayDate(iso)}`:'';value.classList.add('permission-action-label');value.replaceChildren(ask,old);}else if(workFilter.startsWith('PARENT_MESSAGES')&&(iso||messageTillDate(student))){value.textContent=formatPermissionDisplayDate(messageTillDate(student)||iso);}else if(eligibleForCard)value.textContent=noCard?'NO DUE':cardIssued?'CARD ISSUED':'ISSUE CARD';else{value.classList.add('permission-action-label');value.replaceChildren(...permissionSummary(student).map((text,index)=>analyticsNode(index?'small':'strong','',text)));}td.setAttribute('role','button');td.tabIndex=0;td.setAttribute('aria-label',eligibleForCard?`${noCard?'No due':cardIssued?'Card issued':'Issue card'} for ${safe(student.name)}`:actionLabel?`${actionLabel} for ${safe(student.name)}. Click to change.`:`Change permission date for ${safe(student.name)}`);td.title=eligibleForCard?(noCard?'No due, or the due is within tolerance.':cardIssued?'Biometric card marked as issued. Click to review or undo.':'No due or due is within tolerance. Click to mark the biometric card as issued.'):(actionLabel?`Current action: ${actionLabel}. Click to change the permission date.`:noCard?'Click to give or change the permission date.':isAuto?'Automatic default: 10 days after the latest effective SchoolKnot due date. Click to give another date.':'Click to set the permission date');td.onclick=()=>openPermissionActions(student);td.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openPermissionActions(student);}};td.append(value);const asked=permissionRequestNote(student);if(asked){const note=document.createElement('small');note.className='small-due-note asked-note';note.textContent=asked;td.append(note);}if(smallDue(student)){const note=document.createElement('small');note.className='small-due-note';note.textContent=`Small due · till ${shortDayMonth(iso)}`;td.append(note);}if(workFilter.startsWith('PARENT_MESSAGES')){const task=parentMessageTask(student),reason=document.createElement('small');reason.className='work-reason';reason.textContent=`${(task?.label||'').replace(/^Permission ([a-z])/,(all,letter)=>letter.toUpperCase())}${[student.phone,student.fatherMobile,student.motherMobile].some(normalizedIndianMobile)?'':' · No phone number'}`;if(task)td.append(reason);}if(workFilter==='EXPIRED_YESTERDAY'){const records=permissionRecords(student),uniqueDates=[...new Map(records.map(item=>[formatPermissionShortDate(item.date),item])).values()],summary=document.createElement('small');summary.className='permission-history-summary';summary.textContent=`${uniqueDates.length} permission${uniqueDates.length===1?'':'s'} \u00b7 ${uniqueDates.map(item=>formatPermissionShortDate(item.date)).join(', ')}`;summary.title=uniqueDates.map(item=>formatPermissionDisplayDate(item.date)).join(', ');td.append(summary);}}
  else if(key==='actions'){td.className='actions-cell';td.append(addSettingsAction(student,buildActions(student)));}
  return td;
}
// Every permission that was really saved for this student, newest first. The
// permanent record from the server comes first; saves made on this device a
// moment ago are added until the server has them.
function permissionEvents(student){
  const events=(student.permissionProof?.events||[]).map(item=>({...item})),time=value=>Date.parse(value||'')||0,typeOf=source=>['BULK','MANUAL_BULK'].includes(String(source||'').toUpperCase())?'BULK':'PERMISSION';
  const add=(changedAt,permissionDate,type,onlyNewDate=false)=>{const date=toIsoDate(permissionDate);if(!date||!time(changedAt)||events.some(item=>toIsoDate(item.permissionDate)===date&&(onlyNewDate||Math.abs(time(item.changedAt)-time(changedAt))<120000)))return;events.push({changedAt,permissionDate:date,type,givenBy:'',due:null,months:''});};
  for(const item of student.permissionHistory||[])add(item.changedAt,item.permissionDate,typeOf(item.source));
  for(const item of student.extraPermissions||[])add(item.changedAt,item.permissionDate,item.source==='ONE_DAY'?'ONE_DAY':'BULK');
  const oneDay=oneDayAuthorization(student);if(oneDay?.eventKey&&!oneDay.revokedAt&&oneDay.commitmentConfirmed!==false)add(oneDay.createdAt||oneDay.updatedAt,oneDay.expiresOn,'ONE_DAY');
  if(oneDay?.revokedAt)events.filter(item=>item.type==='ONE_DAY'&&!item.removedAt&&toIsoDate(item.permissionDate)===toIsoDate(oneDay.expiresOn)&&time(item.changedAt)<=time(oneDay.revokedAt)).forEach(item=>{item.removedAt=oneDay.revokedAt;});
  add(student.permissionDateUpdatedAt,student.permissionDate,typeOf(student.permissionDateSource),true);
  return events.sort((a,b)=>time(b.changedAt)-time(a.changedAt));
}
// The same date saved again on the same day is one permission. The line kept is
// the latest one, with whatever the other saves recorded about it.
function permissionLines(student){
  const lines=new Map(),filled=value=>value!==null&&value!==undefined&&value!=='';
  for(const event of permissionEvents(student)){
    const key=`${indiaDateKey(event.changedAt)}|${event.type==='REMOVED'?'REMOVED':toIsoDate(event.permissionDate)}`,kept=lines.get(key);if(!kept){lines.set(key,{...event});continue;}
    if(!kept.givenBy&&event.givenBy)kept.givenBy=event.givenBy;if(!filled(kept.due)&&filled(event.due)){kept.due=event.due;kept.months=event.months;}
    if(kept.removedAt&&!event.removedAt&&Date.parse(event.changedAt)>Date.parse(kept.removedAt))delete kept.removedAt;
  }
  return [...lines.values()];
}
function oneDayAuthorization(student){return student?.temporaryAuthorizations?.ONE_DAY_PERMISSION||student?.oneDayPermissionAuthorization||null;}
// The days on which permission was given this school year, oldest first. A date
// corrected on the same day is one permission, and a removed one is not counted.
function permissionGivenDays(student){
  const today=indiaToday(),yearStart=`${today.getFullYear()-(today.getMonth()<5?1:0)}-06-01`,days=new Map(),cleared=(student.permissionHistory||[]).filter(item=>!item.permissionDate).map(item=>item.changedAt);if(!student.permissionDate&&student.permissionDateUpdatedAt)cleared.push(student.permissionDateUpdatedAt);
  for(const item of permissionEvents(student)){const day=indiaDateKey(item.changedAt);if(item.type==='REMOVED'||item.removedAt||!day||day<yearStart||cleared.some(at=>indiaDateKey(at)===day&&Date.parse(at)>Date.parse(item.changedAt)))continue;const bulk=item.type==='BULK';days.set(day,{day,bulk:bulk&&(days.get(day)?.bulk??true)});}
  return [...days.values()].sort((a,b)=>a.day.localeCompare(b.day));
}
// Messages for parents. Only real saved records are used: the amount, the
// unpaid months and the days on which permission was given.
function listInWords(items){return items.length<2?items.join(''):`${items.slice(0,-1).join(', ')} and ${items[items.length-1]}`;}
// "7, 8 and 28 Dec": the month is written once, so the message stays short.
function permissionDaysText(days){
  const months=[];for(const {day} of days){const [number,month]=shortDayMonth(day).split(' '),last=months[months.length-1];if(last&&last.month===month)last.days.push(number);else months.push({month,days:[number]});}
  return months.length===1?`${listInWords(months[0].days)} ${months[0].month}`:listInWords(months.map(item=>`${item.days.join(', ')} ${item.month}`));
}
function shortDayMonth(value){const date=parseDate(value);return date?`${date.getDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][date.getMonth()]}`:'';}
function permissionWasRequested(student){
  if(oneDayPermissionActive(student))return true;const saved=latestRecordedPermissionDate(student);if(!saved)return false;
  const source=toIsoDate(student.permissionDate)===saved&&student.permissionDateSource?student.permissionDateSource:(student.permissionHistory||[]).filter(item=>toIsoDate(item.permissionDate)===saved).pop()?.source;return !['BULK','MANUAL_BULK'].includes(String(source||'').toUpperCase());
}
// Each unpaid fee on its own line: "• School Fee - Installment 6 [October]".
function dueFeeLines(student){
  const title=value=>safe(value).replace(/\b(SSC|CBSE)\b/gi,'').replace(/\s*\/\s*/g,'/').replace(/\s+/g,' ').trim().toLowerCase().replace(/(^|[\s/(-])([a-z])/g,(all,before,letter)=>before+letter.toUpperCase());
  const items=studentComponents(student).filter(item=>Number(item.dueTillDateAmount||0)>0).map((item,index)=>({item,index,at:parseDate(item.dueDate)?.getTime()||0})).sort((a,b)=>a.at-b.at||a.index-b.index);
  return [...new Set(items.map(({item})=>{
    const label=safe(item.label||item.installment).toUpperCase(),number=label.match(/INSTALL?MENT\s*-?\s*(\d+(?:\/\d+)?)/)?.[1],range=label.match(/^([A-Z]{3})[A-Z]*\s*(\d{1,2})\s*-\s*([A-Z]{3})[A-Z]*\s*(\d{1,2})$/),month=dueMonth(item),short=text=>text[0]+text.slice(1).toLowerCase();
    const head=title(item.feeHead||label)||'Fee',when=range?`${range[2]} ${short(range[1])} to ${range[4]} ${short(range[3])}`:MONTH_ORDER.includes(month)?short(month):'';
    return `\u2022 ${head}${number&&number!=='1/1'&&!/INSTALL?MENT/i.test(head)?` - Installment ${number}`:''}${when?` [${when}]`:''}`;
  }))];
}
function reminderText(student){
  const due=pastDueTotal(student);if(due<=0)return '';
  const name=safe(student.name).trim(),classNumber=safe(student.className).match(/(?:class\s*)?(\d{1,2})/i),className=classNumber?`Class ${classNumber[1]}`:classLabel(student.className),who=className?`*${name} (${className})*`:`*${name}*`,amount=`*${money(due)}*`;
  const shownDate=value=>{const date=parseDate(value);return date?`*${String(date.getDate()).padStart(2,'0')}/${String(date.getMonth()+1).padStart(2,'0')}/${date.getFullYear()}*`:'';};
  const fees=dueFeeLines(student).join('\n');
  const lines=(...items)=>items.filter(Boolean).join('\n');
  if(smallDue(student))return lines(`Dear Parent, only ${amount} is left for ${who}.`,fees,`Please clear it by ${shownDate(smallDueTill(student))} at your convenience.`);
  const days=permissionGivenDays(student),onlyBulk=days.length===1&&days[0].bulk,given=!days.length||onlyBulk?'':days.length===1?`on ${shortDayMonth(days[0].day)}`:`*${days.length} times*: ${permissionDaysText(days)}`;
  const today=toIsoDate(indiaToday()),near=offset=>{const date=indiaToday();date.setDate(date.getDate()+offset);return toIsoDate(date);};
  const task=parentMessageTask(student),requested=permissionWasRequested(student),expiry=effectivePermissionDate(student);
  if(task?.category==='PARTIAL_PAYMENT_RECEIVED'||task?.messageType==='PARTIAL_PAYMENT'){
    const received=Number(student.work7DayPaidAmount||latestPayment(student)?.amount||0);
    return lines(`Dear Parent, we received ${received>0?money(received):'your payment'} for ${who}.`,`Balance: ${amount}`,fees,expiry>=today?`Please clear it by ${shownDate(expiry)}.`:'Kindly clear it at the earliest.');
  }
  const oneDayOver=String(task?.key||'').startsWith('ONE_DAY_EXPIRED|'),ended=oneDayOver?toIsoDate(oneDayAuthorization(student)?.expiresOn)||near(-1):!oneDayPermissionActive(student)&&expiry&&expiry<today?expiry:'';
  if(ended){
    const paidSince=toIsoDate(latestPayment(student)?.date)>=(days[days.length-1]?.day||'9999'),when=ended===near(-1)?'*yesterday*':shownDate(ended);
    const opening=requested||oneDayOver?`Dear Parent, you requested time till ${when} to clear ${amount} for *${name}*, but it is still not ${paidSince?'fully ':''}paid.`:`Dear Parent, the last date to clear ${amount} for *${name}* was ${when}, but it is still not ${paidSince?'fully ':''}paid.`;
    return lines(opening,fees&&`Pending fees:\n${fees}`,given?`We have already co-operated ${given}.`:'','Kindly clear your dues immediately to avoid any inconvenience.');
  }
  if(!oneDayPermissionActive(student)&&expiry===near(1))return lines(requested?`Dear Parent, you requested to clear *${name}'s* dues of ${amount} by *tomorrow*.`:`Dear Parent, the last date to clear *${name}'s* dues of ${amount} is *tomorrow*.`,fees&&`Pending fees:\n${fees}`,`${given?`We have already given permission ${given}. `:''}Kindly clear it.`);
  const opening=[`Dear Parent, ${who} has ${amount} pending${fees?':':'.'}`,fees].filter(Boolean).join('\n'),cooperated=given?`We have co-operated by giving permission ${given}.`:'';
  if(oneDayPermissionActive(student))return lines(opening,cooperated,'On your request, you can clear it by *today*.');
  if(expiry)return lines(opening,cooperated,requested?`On your request, you can clear it by ${shownDate(expiry)}.`:`Kindly clear it by ${shownDate(expiry)}.`);
  return lines(opening,cooperated,'Kindly clear it immediately to avoid any inconvenience.');
}
function normalizedIndianMobile(value){
  let digits=safe(value).replace(/\D/g,'');
  if(digits.length===11&&digits.startsWith('0'))digits=digits.slice(1);
  if(digits.length===10&&/^[6-9]/.test(digits))return '91'+digits;
  if(digits.length===12&&digits.startsWith('91')&&/^[6-9]/.test(digits.slice(2)))return digits;
  return '';
}
// Every row button has a small sign beside its word. The sign follows the button's kind.
const WORK_ICONS={link:'<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0L5 13.3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',stop:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',send:'<svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',tick:'<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>',ledger:'<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>',clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',whatsapp:'<svg viewBox="0 0 24 24"><path d="M12 2a9.900 9.900 0 0 0-8.500 15L2 22l5.100-1.400A9.900 9.900 0 1 0 12 2Zm0 1.800a8.100 8.100 0 1 1-4.300 15l-.3-.2-2.800.8.800-2.800-.2-.3A8.100 8.100 0 0 1 12 3.800Zm-3.400 4c-.2 0-.5.1-.7.300-.6.600-.9 1.300-.9 2.100 0 1 .5 2 1.300 3 1.300 1.800 3 3.100 5 3.700 1.700.5 3 .1 3.600-1.100.2-.5.2-.9.100-1.100-.2-.3-1.900-1.100-2.300-1.200-.2-.1-.4 0-.6.200l-.8 1c-.1.200-.3.200-.5.100-1.500-.6-2.600-1.600-3.400-3-.1-.2-.1-.4.100-.5l.6-.7c.1-.2.200-.4.100-.6l-.8-1.800c-.1-.3-.4-.4-.8-.4Z"/></svg>',sms:'<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>',diary:'<svg viewBox="0 0 24 24"><path d="M7 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M9 3v18M12.5 8H16M12.5 12H16M3 8h3M3 12h3M3 16h3"/></svg>',plane:'<svg viewBox="0 0 24 24"><path d="M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/></svg>',back:'<svg viewBox="0 0 24 24"><path d="M9 5 4 10l5 5"/><path d="M4 10h10a6 6 0 0 1 0 12h-3" transform="translate(0 -2)"/></svg>',card:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="8.500" cy="11" r="1.800"/><path d="M6 15.500h5M14 10h4M14 14h4"/></svg>',slip:'<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>'};
Object.assign(WORK_ICONS,{call:'<svg viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.92Z"/></svg>',rupee:'<svg viewBox="0 0 24 24"><path d="M6 4h12M6 9h12M6 4h4a5 5 0 0 1 0 10H6l8 7"/></svg>',settings:'<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>'});
function buttonIcon(className,label){if(label==='Give date')return WORK_ICONS.clock;const has=name=>className.split(' ').includes(name),kind=[['collect-btn','rupee'],['ledger-btn','ledger'],['settings-btn','settings'],['link-btn','link'],['wa-btn','whatsapp'],['sms-btn','sms'],['call-btn','call'],['stop-btn','stop'],['send-btn','send']].find(([name])=>has(name));if(kind)return WORK_ICONS[kind[1]];if(has('one-day-btn'))return has('is-issued')?WORK_ICONS.tick:WORK_ICONS.clock;if(!has('issued-btn'))return WORK_ICONS.tick;const sign=has('diary-btn')?'diary':/sent/i.test(label)?'plane':/collect/i.test(label)?'back':/card/i.test(label)?'card':'slip';return WORK_ICONS[sign].replace('<svg','<svg class="when-left"')+WORK_ICONS.tick.replace('<svg','<svg class="when-done"');}
function actionButton(className,label,title){const button=document.createElement('button');button.type='button';button.className=className;button.setAttribute('aria-label',title);button.title=title;button.innerHTML=buttonIcon(className,label);const text=document.createElement('span');text.textContent=label;button.append(text);return button;}
function selectedStudentWorkType(student){const selected=document.getElementById('permissionFilter').value;if(selected==='BIOMETRIC_TO_ISSUE')return noCardView()?'':'CARD';if(selected==='PERMISSION_TO_ISSUE_PAID')return 'PERMISSION';if(selected==='PARENT_MESSAGES_TODAY')return parentMessageTask(student)?.workType||'';if(selected==='PERMISSION_GIVEN_TODAY')return 'GIVEN_MESSAGE';if(selected==='EXPIRING_TOMORROW')return 'MESSAGE';if(selected==='COLLECT_BACK_SLIP')return 'SLIP_COLLECTED';return '';}
// Someone who paid a part and has no date running gets no message until staff
// save the new date, because the message has to say that date.
function newDateNeeded(student){return paymentReceivedInWorkWindow(student)&&pastDueTotal(student)>studentToleranceFor(student)&&!permissionIsActive(student)&&!oneDayPermissionActive(student);}
// The date is given in the Permission till box. A tap on WhatsApp or SMS opens the same box.
function askNewDate(student){openPermissionActions(student);status('Choose the new date first','WhatsApp and SMS open after the date is saved.');}
// ---- No message with old figures ----
// Before a parent message opens, the server is asked until when payments are
// known and whether this student has paid. Older than two minutes: SchoolKnot is
// read again first. The message is then written from the new figures.
const PAYMENT_KNOWN_FOR=120000,PAYMENT_KNOWN_ON_PAGE=60000,PAYMENT_KNOWN_IN_FULL_UPDATE=480000;
let listConfirmedAt=0,messageCheckRun=0,lastMessageAt=0,paymentsKnown={at:0,revision:''},paidNotInList=new Set();
// The server said that this page's list holds every SchoolKnot payment until then,
// and the live link said seconds ago that no newer list exists.
function rememberPaymentsKnown(check){const age=Date.parse(check.serverTime)-Date.parse(check.checkedTill||check.lastPaymentCheck);if(age>=0&&!check.stale&&!check.dashboardStale&&String(check.revision||'')===String(data?.dashboardRevision||''))paymentsKnown={at:Date.now()-age,revision:String(check.revision)};}
function pageHasNewestPayments(student){return Boolean(student)&&!KTS_SCHOOLS.includes(safe(student.group))&&Boolean(paymentsKnown.revision)&&paymentsKnown.revision===String(data?.dashboardRevision||'')&&!data?.dashboardStale&&Math.abs(Date.now()-paymentsKnown.at)<=PAYMENT_KNOWN_ON_PAGE&&Math.abs(Date.now()-listConfirmedAt)<=9000;}
function sendingMessages(){return Date.now()-lastMessageAt<600000||(document.getElementById('permissionFilter')?.value||'').startsWith('PARENT_MESSAGES')&&Date.now()-lastActiveAt<IN_USE_FOR;}
function closeMessageCheck(){messageCheckRun++;document.getElementById('messageCheckModal').hidden=true;}
function showMessageCheck(title,note,button='',action=null){
  document.getElementById('messageCheckTitle').textContent=title;document.getElementById('messageCheckNote').textContent=note;
  document.getElementById('messageCheckBusy').hidden=Boolean(button);const go=document.getElementById('messageCheckGo');go.hidden=!button;go.textContent=button;go.onclick=()=>{closeMessageCheck();action?.();};
  const modal=document.getElementById('messageCheckModal'),opening=modal.hidden;modal.hidden=false;if(button&&(opening||document.activeElement===document.body||modal.contains(document.activeElement)))go.focus();
}
function messageCheckPause(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
// Returns {ok} when the page shows the newest payments, {paid} when this student
// paid and the balance is not ready yet, {failed} when SchoolKnot could not be read.
async function newestPayments(student,isOpen){
  const started=Date.now(),group=student?safe(student.group):'',admission=student?safe(student.admission):'',school=KTS_SCHOOLS.includes(group||currentAccessGroup());let askedAt=0,faults=0,loadedFor='',failedAsks=0;
  while(isOpen()){
    if(Date.now()-started>420000)return {failed:true};
    let check=null;try{const reply=await callApi('messageCheck',{group:group||(KTS_SCHOOLS.includes(currentAccessGroup())?currentAccessGroup():''),admission});if(reply?.ok)check=reply.data;else if(/session expired/i.test(reply?.error||'')){closeMessageCheck();lockWebsite(reply.error);return {};}}catch{}
    if(!isOpen())return {};
    if(!check){if(++faults>=3)return {failed:true};await messageCheckPause(1500);continue;}faults=0;
    const age=Date.parse(check.serverTime)-Date.parse(check.checkedTill),full=check.busy==='FULL';
    if(!(age<=(full?PAYMENT_KNOWN_IN_FULL_UPDATE:PAYMENT_KNOWN_FOR))){
      if(school){if(++failedAsks>=4)return {failed:true};await messageCheckPause(5000);continue;}
      if(check.failed&&askedAt&&!check.busy&&Date.now()-askedAt>8000)return {failed:true};
      if(!check.busy&&Date.now()-askedAt>20000){if(askedAt&&++failedAsks>=4)return {failed:true};askedAt=Date.now();callApi('paymentDelta').catch(()=>{});}
      showMessageCheck(full?'Full update is running':'Checking payments first',full?'It takes up to 5 minutes. This message waits for it.':'Reading the newest payments from SchoolKnot. About 1 minute.');
      await messageCheckPause(3000);continue;
    }
    // Paid while a full update runs: known, but not in anybody's list yet.
    const unsaved=check.unsaved||[];paidNotInList=new Set(unsaved.map(studentRevisionKey));if(!school&&!unsaved.length)rememberPaymentsKnown(check);
    const behind=check.stale||check.revision!==String(data?.dashboardRevision||''),known=student&&latestPayment(findStudentAgain(student)||student);
    if(check.paid?.unsaved&&String(known?.receiptNumber||'')!==check.paid.receipt)return {paid:check.paid};
    if(check.paid&&behind&&String(known?.receiptNumber||'')!==check.paid.receipt&&check.stale)return {paid:check.paid};
    if(!behind||check.stale)return {ok:true};
    // A newer list is ready: open it before writing the message.
    if(loadedFor!==check.revision){loadedFor=check.revision;loadData();}
    for(let i=0;i<40&&isOpen()&&String(data?.dashboardRevision||'')!==check.revision;i++)await messageCheckPause(250);
  }
  return {};
}
function findStudentAgain(student){const key=studentRevisionKey(student);return allStudents().find(item=>studentRevisionKey(item)===key)||null;}
function checkPaymentsFirst({student=null,title='Checking payments first',ready,button,go,decide=null}){
  const run=++messageCheckRun,isOpen=()=>run===messageCheckRun&&Boolean(sessionToken),tapped=Date.now();lastMessageAt=tapped;
  const again=()=>checkPaymentsFirst({student,title,ready,button,go,decide});
  if(pageHasNewestPayments(student)){if(!decide?.())go();return Promise.resolve();}
  const early=setTimeout(()=>{if(isOpen()&&document.getElementById('messageCheckModal').hidden)showMessageCheck(title,'One moment.');},350);
  return newestPayments(student,isOpen).catch(()=>({failed:true})).then(result=>{
    clearTimeout(early);if(!isOpen())return;
    if(result.paid){showMessageCheck(`${money(result.paid.amount)} received`,`Receipt of ${formatPermissionDisplayDate(result.paid.date)||'today'}. The new balance comes in a few minutes. Do not send the old message.`,'OK');return;}
    if(!result.ok){showMessageCheck('Could not check payments','So the message was not opened: this parent may have paid. Please try again.','Try again',again);return;}
    if(decide?.())return;
    // Browsers open WhatsApp only right after a tap; after a wait a button is needed.
    if(navigator.userActivation?.isActive){closeMessageCheck();go();}else showMessageCheck('Payments checked',ready,button,go);
  });
}
function messageParent(student,phone,sms=false){
  const before=pastDueTotal(student),paidBefore=String(latestPayment(student)?.receiptNumber||'');let now=student;
  const go=()=>{const message=reminderText(now);if(message)(sms?openSms:openWhatsApp)(phone,message);},open=sms?'Open SMS':'Open WhatsApp';
  return checkPaymentsFirst({student,ready:'No new payment from this parent.',button:open,go,decide(){
    now=findStudentAgain(student);if(!now){showMessageCheck('Student not in the list now','No message was opened.','OK');return true;}
    const due=pastDueTotal(now),last=latestPayment(now),paid=String(last?.receiptNumber||'')!==paidBefore&&last?`${money(last.amount)} received. `:'';
    if(due<=0||(feeClearanceEligible(now)&&!smallDue(now))){showMessageCheck(paid?`${money(last.amount)} received`:'Fee is paid','No message is needed for this parent.','OK');return true;}
    if(newDateNeeded(now)&&(paid||due!==before)){showMessageCheck(paid?`${money(last.amount)} received`:'The balance has changed',`Balance now ${money(due)}. Give the new date first.`,'Give date',()=>askNewDate(now));return true;}
    if(paid||due!==before){showMessageCheck(paid?`${money(last.amount)} received`:'The balance has changed',`Balance now ${money(due)}. The message has the new balance.`,open,go);return true;}
    return false;
  }});
}
function openWhatsApp(phone,message){window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener');}
// An SMS has no bold text, and the rupee sign makes the phone company count one
// message as many, so an SMS says Rs. instead.
function smsText(message){return String(message).replace(/\*/g,'').replace(/\u20b9\s*/g,'Rs.').replace(/\u2022/g,'-').trim();}
function openSms(phone,message){window.location.href=`sms:+${phone}?body=${encodeURIComponent(smsText(message))}`;}
// Why a fee message is not open for this student now, or nothing.
function messageStop(student){return newDateNeeded(student)?'Give the new date first':!(pastDueTotal(student)>0)||(feeClearanceEligible(student)&&!smallDue(student))?'No fee message is needed':'';}
function parentNumbers(student){
  const numbers=[['Father',normalizedIndianMobile(student.fatherMobile)],['Mother',normalizedIndianMobile(student.motherMobile)]],saved=normalizedIndianMobile(student.phone);
  return !numbers[0][1]&&!numbers[1][1]&&saved?[['Parent',saved]]:numbers;
}
// Father: Call, SMS, WhatsApp. Mother: the same. Every list uses these two boxes.
// In the message lists a missing date is asked for when the button is pressed.
function parentContactRows(student,ask=false){
  const rows=document.createElement('div'),stop=ask?'':messageStop(student),send=(phone,sms)=>ask&&newDateNeeded(student)?askNewDate(student):messageParent(student,phone,sms);rows.className='parent-contacts';
  parentNumbers(student).forEach(([who,phone])=>{
    const row=document.createElement('div'),label=document.createElement('b');label.textContent=who;row.append(label);
    if(!phone){const none=document.createElement('small');none.textContent='No number';row.append(none);}
    else [['call-btn','Call',()=>{window.location.href=`tel:+${phone}`;}],['sms-btn','SMS',()=>send(phone,true)],['wa-btn','WhatsApp',()=>send(phone,false)]].forEach(([className,text,onclick])=>{const button=actionButton(`contact-btn ${className}`,text,`${text} ${who.toLowerCase()}`);if(className!=='call-btn'&&stop){button.disabled=true;button.title=stop;}else button.onclick=onclick;row.append(button);});
    rows.append(row);
  });
  return rows;
}
// ---- The page where parents pay online (Kakatiya and Sri Gayatri) ----
const PAY_PAGE='https://joshisgroupofschools.github.io/edunidhi-schoolknot-website/pay/';
function payLink(student){return PAY_PAGE+(displayGroup(student.group)===ACCOUNTS_GROUP?'?school=gayatri':'');}
// No amount is written: the page itself shows the parent what is left to pay.
function payLinkText(student,phone){
  const name=safe(student.name).trim(),className=classLabel(student.className);
  return [`Dear Parent, you can pay the school fees of *${name}${className?` (${className})`:''}* online.`,payLink(student),`Open the link and enter this mobile number: *${String(phone).slice(-10)}*`,'Pay by UPI, card or net banking. Please pay only once.'].join('\n');
}
function sendPayLink(student,phone,sms=false){
  const go=()=>(sms?openSms:openWhatsApp)(phone,payLinkText(student,phone));
  return checkPaymentsFirst({student,ready:'No new payment from this parent.',button:sms?'Open SMS':'Open WhatsApp',go,decide(){
    const now=findStudentAgain(student);if(now&&outstandingTotal(now)>0)return false;
    showMessageCheck(now?'Fee is paid':'Student not in the list now','The link was not sent.','OK');return true;
  }});
}
function openPayLink(button,student){
  const numbers=parentNumbers(student).filter(item=>item[1]);
  if(!numbers.length){showMessageCheck('Save the mobile number first','The parent opens the link with this number. Save it in Settings, then send the link.','Open Settings',()=>openStudentForm('FEE_STRUCTURE',student));return;}
  showMoreMenu(button,[...numbers.flatMap(([who,phone])=>[[`${who}: WhatsApp`,()=>sendPayLink(student,phone)],[`${who}: SMS`,()=>sendPayLink(student,phone,true)]]),null,['Copy the link',()=>copyPayLink(student)]]);
  button.removeAttribute('aria-expanded');
}
function copyPayLink(student){const link=payLink(student);return Promise.resolve().then(()=>navigator.clipboard.writeText(link)).then(()=>status('Link copied','Paste it where you want to send it.')).catch(()=>window.prompt('Copy this link',link));}
function payLinkButton(student,className){const button=actionButton(className,'Online link','Send the link to pay online');button.setAttribute('aria-haspopup','menu');button.onclick=event=>{event.stopPropagation();openPayLink(button,student);};return button;}
// Two quick taps on one button are one tap: the second must not undo the first.
const lastTaps=new WeakMap();
function secondTap(student,label){const now=Date.now(),last=lastTaps.get(student);lastTaps.set(student,{label,at:now});return Boolean(last&&last.label===label&&now-last.at<900);}
// The only buttons shown inside each work list, in plain words.
function buildWorkActions(student,selected){
  const wrap=document.createElement('div');wrap.className='actions work-actions';
  const add=(className,label,title,onclick,disabled=false)=>{const button=actionButton(`work-btn ${className}`,label,title);button.disabled=disabled;if(!disabled)button.onclick=()=>onclick(button);wrap.append(button);return button;};
  const addTick=(done,label,doneLabel,tapped,extra='')=>{const onclick=button=>{if(secondTap(student,label))return;tapped(button);};const button=add(`issued-btn mark-btn${extra?` ${extra}`:''}${done?' is-issued':''}`,done?doneLabel:label,done?`${doneLabel}: done. Tap again to take it back.`:label===doneLabel?`Tap when done: ${label}`:label,onclick);if(done)button.dataset.saved='yes';button.style?.setProperty?.('--steady',`${Math.ceil(Math.max(label.length,doneLabel.length)*6.7+40)}px`);};
  const addLedger=()=>{return add('ledger-btn','Ledger','Open the fee ledger',()=>openLedger(student));};
  const done=workItemDone(student,selected);
  if(selected==='BIOMETRIC_TO_ISSUE'){if(!noCardView())addTick(done,'Mark card issued','Card issued',button=>savePermissionWorkIssued(student,button,'CARD'));const till=cardExceptionTill(student);if(till&&!noCardView())add('one-day-btn',`Exception till ${formatPermissionDisplayDate(till)}`,'Change or remove this exception',()=>openCardHoldDialog(student));addLedger();if(smallDue(student))wrap.append(parentContactRows(student));return wrap;}
  if(selected==='COLLECT_BACK_CARD'){addTick(done,'Mark collected','Collected back',button=>saveCardCollected(student,button));add('one-day-btn','Exception','Choose the date till which this student can have the card',()=>openCardHoldDialog(student));addLedger();wrap.append(parentContactRows(student));return wrap;}
  if(selected==='PERMISSION_TO_ISSUE_PAID'&&noSlipGroup(student.group)){addLedger();wrap.append(parentContactRows(student));return wrap;}
  if(selected==='PERMISSION_TO_ISSUE_PAID'){
    // A slip carries a date, so ask for the new date first when there is none.
    addTick(done,'Mark issued','Issued',button=>{if(button.dataset.saved!=='yes'&&!permissionIsActive(student)){openPermissionActions(student);status('Choose the new date first','Save the permission date, then tap Mark issued.');return;}savePermissionWorkIssued(student,button,'PERMISSION');});addLedger();return wrap;
  }
  if(selected==='TODAY_ACTION_LIST'&&noCardWorkflowGroup(student.group)){add('issued-btn','Give date','Choose the date till which the parent has time',()=>openPermissionActions(student));addLedger();wrap.append(parentContactRows(student));return wrap;}
  if(selected==='TODAY_ACTION_LIST'){
    const decision=actionDecision(student),oneDay=decision==='ONE_DAY';
    for(const state of ['STOP','SEND']){const chosen=decision===state,name=state==='STOP'&&stopTillPrayer(student)?'TILL PRAYER':state;add(`${state.toLowerCase()}-btn${chosen?' is-issued':''}`,name,chosen?`${name} is chosen`:`Choose ${state}`,button=>saveManualActionState(student,state,button),chosen);}
    add(`one-day-btn${oneDay?' is-issued':''}`,'One day',oneDay?'Given for today. Tap again to undo.':'Give permission for today only',button=>oneDay?undoOneDayPermission(student,button):grantOneDayPermission(student,button));addLedger();return wrap;
  }
  const task=parentMessageTask(student);if(!task)return null;
  addTick(task.sent,'Message sent','Message sent',button=>savePermissionWorkIssued(student,button,task.workType,task.key));
  if(diaryNeeded(student))addTick(diaryWritten(student,task),'Diary written','Diary written',button=>savePermissionWorkIssued(student,button,'DIARY_WRITTEN',task.key),'diary-btn');
  wrap.append(parentContactRows(student,true));return wrap;
}
function workTaskKey(student,type,explicitKey=''){if(explicitKey)return String(explicitKey);if(type==='CARD')return 'CARD_ELIGIBLE';if(type==='PERMISSION')return permissionSlipKey(student);if(type==='SLIP_COLLECTED')return effectivePermissionDate(student);if(['MESSAGE','GIVEN_MESSAGE','SLIP_MESSAGE','PARTIAL_PAYMENT_MESSAGE'].includes(type))return parentMessageReasons(student).find(reason=>reason.workType===type)?.key||'';if(type==='PERMISSION_MESSAGE')return bulkPermissionSlipKey(student)||currentYearPaymentWorkKey(student);return '';}
function workTaskSavedKey(student,type){return String((type==='CARD'?student.cardWorkIssuedPaymentKey:type==='MESSAGE'?student.expiringTomorrowMessageKey:type==='GIVEN_MESSAGE'?student.permissionGivenTodayMessageKey:type==='DIARY_WRITTEN'?student.diaryWrittenKey:type==='SLIP_COLLECTED'?student.slipCollectedKey:type==='SLIP_MESSAGE'?student.slipCollectedMessageKey:type==='PERMISSION_MESSAGE'?student.permissionSlipMessageKey:type==='PARTIAL_PAYMENT_MESSAGE'?student.partialPaymentMessageKey:student.permissionWorkIssuedPaymentKey)||'');}
function inchargeWorkRowClass(student){const selected=document.getElementById('permissionFilter').value;if(selected==='TODAY_ACTION_LIST'){if(noCardWorkflowGroup(student.group))return '';const decision=actionDecision(student);return decision==='SEND'?'work-send':decision==='STOP'?'work-stop':decision==='ONE_DAY'?'work-one-day':'work-pending';}if(selected==='BIOMETRIC_TO_ISSUE'&&noCardView())return '';if(['BIOMETRIC_TO_ISSUE','COLLECT_BACK_CARD','PERMISSION_TO_ISSUE_PAID'].includes(selected))return workItemDone(student,selected)?'work-issued':'work-pending';if(selected.startsWith('PARENT_MESSAGES'))return parentMessageSentToday(student)?'work-issued':'work-pending';const type=selectedStudentWorkType(student);if(!type)return '';const key=workTaskKey(student,type);return key&&workTaskSavedKey(student,type)===key?'work-issued':'work-pending';}
function buildActions(student){
  const school=data?.financialDataUnavailable?null:buildSchoolActions(student);if(school)return school;
  const wrap=document.createElement('div');wrap.className='actions';
  if(data?.financialDataUnavailable){const ledger=actionButton('ledger-btn','Ledger','Open the student ledger');ledger.onclick=()=>openLedger(student);const note=document.createElement('small');note.textContent='Please wait';wrap.append(ledger,note);return wrap;}
  const selectedWork=document.getElementById('permissionFilter').value;
  if(['BIOMETRIC_TO_ISSUE','COLLECT_BACK_CARD','PERMISSION_TO_ISSUE_PAID','TODAY_ACTION_LIST','PARENT_MESSAGES_TODAY','PARENT_MESSAGES_SENT_TODAY'].includes(selectedWork)){const work=buildWorkActions(student,selectedWork);if(work)return work;}
  // Everywhere else: the ledger and the two parents.
  wrap.classList.add('work-actions');
  if(selectedWork==='COLLECT_BACK_SLIP'){const expiry=effectivePermissionDate(student),mark=(done,label,doneLabel,type)=>{const button=actionButton(`work-btn issued-btn mark-btn${done?' is-issued':''}`,done?doneLabel:label,done?`${doneLabel}. Tap again to undo.`:label);if(done)button.dataset.saved='yes';button.onclick=()=>savePermissionWorkIssued(student,button,type);wrap.append(button);};mark(String(student.slipCollectedKey||'')===expiry,'Mark collected','Collected','SLIP_COLLECTED');mark(String(student.slipCollectedMessageKey||'')===expiry,'Message sent','Message sent','SLIP_MESSAGE');}
  else{const ledger=actionButton('work-btn ledger-btn','Ledger','Open payment ledger');ledger.onclick=()=>openLedger(student);wrap.append(ledger);}
  wrap.append(parentContactRows(student,selectedWork==='COLLECT_BACK_SLIP'));return wrap;
}
function openLedger(student){
  const admission=safe(student?.admission||''),identity=`${safe(student?.group||'')}|${admission}`;if(!admission)return;activeLedgerAdmission=identity;
  const shown=()=>activeLedgerAdmission===identity,cacheKey='student-ledger:'+encodeURIComponent(identity),use=saved=>{student.ledger=Array.isArray(saved?.receipts)?saved.receipts:[];student.feeTerms=Array.isArray(saved?.feeTerms)?saved.feeTerms:[];student.permissionProof=saved?.permissionProof||student.permissionProof||null;student.ledgerFees=Array.isArray(saved?.fees)?saved.fees:student.ledgerFees||null;student.ledgerLoaded=true;};
  document.getElementById('ledgerTitle').textContent=safe(student.name);
  document.getElementById('ledgerSub').textContent=[safe(student.className),displayGroup(student.group),'Admission No. '+safe(/^KTS::/i.test(String(student.displayAdmission||student.admission||''))?(student.rollNo||'Not listed'):(student.displayAdmission||student.admission))].filter(Boolean).join(' · ');
  showLedgerFamily(student);document.getElementById('ledgerModal').hidden=false;const receipts=document.getElementById('ledgerReceipts'),accountsId=accountsStudentId(student);receipts.hidden=!accountsId;receipts.onclick=()=>{closeLedger();openStudentForm('LEDGER',student);};
  if(student.ledgerLoaded)renderLedger(student,'Checking for newer records…');
  else{const list=document.getElementById('ledgerList');list.replaceChildren(ledgerSummary(student),analyticsNode('p','ledger-note','Opening payments and permissions…'));readDeviceCache(cacheKey).then(saved=>{if(!shown()||student.ledgerLoaded||!saved?.receipts)return;use(saved);renderLedger(student,'Checking for newer records…');}).catch(()=>{});}
  // Always ask again, so a permission saved a moment ago is on the record.
  callApi('ledger',{admission,group:safe(student.group)}).then(result=>{if(!result.ok)throw new Error(result.error||'');use(result.data);writeDeviceCache({savedAt:new Date().toISOString(),receipts:student.ledger,feeTerms:student.feeTerms,permissionProof:student.permissionProof,fees:student.ledgerFees},cacheKey);if(shown())renderLedger(student,result.data?.permissionProof?'':'The full permission record could not be opened. Please open this again in a minute.');}).catch(()=>{if(!shown())return;const note='Newer records could not be opened. Please open this again in a minute.';if(student.ledgerLoaded)renderLedger(student,note);else document.getElementById('ledgerList').lastChild.textContent=note;});
}
// Brothers and sisters: one line each and the family total. A tap opens that child.
function showLedgerFamily(student){
  const box=document.getElementById('ledgerFamily'),children=familyOf(student);box.hidden=children.length<2;if(children.length<2){box.replaceChildren();return;}
  const sums=[0,0,0],line=(name,small,values,className)=>{const row=analyticsNode(className==='is-total'?'div':'button',`family-row ${className}`),who=analyticsNode('span','family-name',name);if(small)who.append(analyticsNode('small','',small));row.append(who,...values.map((value,index)=>analyticsNode('span',`family-money${index===0&&typeof value==='number'&&value>0?' is-due':''}`,typeof value==='number'?money(value):value)));return row;};
  const rows=children.map(child=>{const values=[pastDueTotal(child),totalPaid(child),outstandingTotal(child)],row=line(safe(child.name),safe(child.className),values,child===student?'is-open':'');values.forEach((value,index)=>{sums[index]+=value;});row.type='button';row.setAttribute('aria-pressed',String(child===student));row.onclick=()=>{if(child!==student)openLedger(child);};return row;});
  const head=analyticsNode('div','family-row is-head');head.append(...[`${children.length} children`,'Due till today','Paid','Total due'].map(text=>analyticsNode('span','',text)));
  box.replaceChildren(head,...rows,line('Family total','',sums,'is-total'));
}
function closeLedger(){activeLedgerAdmission='';document.getElementById('ledgerModal').hidden=true;}
function printLedger(){
  const title=document.title,done=()=>{document.title=title;document.body.classList.remove('print-ledger');window.removeEventListener('afterprint',done);};
  document.title=`Fee record - ${document.getElementById('ledgerTitle').textContent}`;document.getElementById('ledgerPrinted').textContent=`Fee and permission record · Printed on ${ledgerDate(new Date())}, ${new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}`;document.body.classList.add('print-ledger');window.addEventListener('afterprint',done);window.print();
}
function ledgerDate(value){const date=parseDate(value);return date?date.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'';}
function ledgerSummary(student){
  const latest=shownPayment(student),given=permissionGivenDays(student).length,extended=permissionExtendedDays(student),box=analyticsNode('section','ledger-facts'),allDue=outstandingTotal(student);
  [['Due till today',money(pastDueTotal(student)),pastDueTotal(student)>0?pendingMonthRange(student):'Nothing pending','is-due'],['Permission given',given?`${given} ${given===1?'time':'times'}${extended?`, ${extended}+ days`:''}`:'Not given',extended?'this school year, after the oldest due date':'this school year'],['Paid this year',money(totalPaid(student)),latest?`Last: ${money(latest.amount)} on ${ledgerDate(latest.date)||safe(latest.date)}`:'No payment yet'],['Total due',money(allDue),'including coming months']]
    .forEach(([label,value,note,className=''])=>{const card=analyticsNode('div',className);card.append(analyticsNode('span','',label),analyticsNode('strong','',value),analyticsNode('small','',note));box.append(card);});
  return box;
}
// Days from the oldest unpaid due date to the last date that was given.
function permissionExtendedDays(student){
  const today=toIsoDate(indiaToday()),due=studentComponents(student).filter(item=>Number(item.dueTillDateAmount||0)>0).map(item=>toIsoDate(item.dueDate)).filter(day=>day&&day<=today).sort()[0];
  const till=permissionEvents(student).filter(item=>item.type!=='REMOVED'&&!item.removedAt).map(item=>toIsoDate(item.permissionDate)).filter(Boolean).sort().pop();
  return due&&till&&till>due?Math.round((parseDate(till)-parseDate(due))/86400000):0;
}
// One row for each fee of the year: what it was, what is paid and what is left.
function feeRowName(head,installment,dueDate){
  const text=`${safe(head)} ${safe(installment)}`,month=monthFromDate(dueDate),monthText=month?`${month[0]}${month.slice(1).toLowerCase()}`:'',kind=/\bold\b|carry ?over|previous year|last year|arrear/i.test(text)?'Old fees':/transport|\bbus\b/i.test(text)?'Transport':/annual/i.test(text)?'':/tuition/i.test(head)&&!/school/i.test(head)?'Tuition fees':/school|tuition/i.test(head)?'School fees':'';
  if(/annual/i.test(text))return 'Annual Day';return kind?`${kind}${monthText?` \u2013 ${monthText}`:''}`:safe(head)||'Fee';
}
function ledgerFeeRows(student){
  if(Array.isArray(student.ledgerFees))return {rows:student.ledgerFees.map(([head,installment,due,fee,paid])=>({name:feeRowName(head,installment,due),due,paid:Number(paid)||0,left:Math.max(0,(Number(fee)||0)-(Number(paid)||0))})),unsplit:0};
  // SchoolKnot gives what is left; the receipts say what was paid for each fee.
  const plain=value=>safe(value).toLowerCase().replace(/[^a-z0-9]/g,''),rows=new Map(),add=(key,head,installment,due)=>{if(!rows.has(key))rows.set(key,{name:feeRowName(head,installment,due),due:toIsoDate(due),paid:0,left:0});return rows.get(key);};let unsplit=0;
  for(const item of studentComponents(student))add(plain(`${item.feeHead||''}${item.installment||''}`),item.feeHead||item.label,item.installment,item.dueDate).left+=Number(item.amount||0);
  const terms=new Map((student.feeTerms||[]).map(term=>[plain(`${term.feeHead||''}${term.termName||''}`),term]));
  for(const entry of currentAcademicYearPayments(student)){
    const lines=(entry.allocations||[]).filter(line=>Number(line.amount)>0);if(!lines.length||!String(entry.allocationStatus||'').startsWith('reconciled')){unsplit+=Number(entry.amount||0);continue;}
    for(const line of lines){if(isExcludedLateFee({feeHead:line.fee_head}))continue;const key=plain(line.fee_head),term=terms.get(key);(rows.get(key)||add(key,term?.feeHead||line.fee_head,term?.termName||'',term?.dueDate||'')).paid+=Number(line.amount);}
  }
  return {rows:[...rows.values()].sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')||a.name.localeCompare(b.name)),unsplit};
}
function ledgerFeeSection(student){
  const {rows,unsplit}=ledgerFeeRows(student),today=toIsoDate(indiaToday()),shown=rows.filter(row=>row.paid+row.left>0.004);if(!shown.length)return null;
  const part=(className,text)=>analyticsNode('span',className,text);
  return ledgerSection('Fees by month',unsplit?`${money(unsplit)} was also paid, but its receipt does not say for which month.`:'',ledgerTable('ledger-fees',['Fee','Due date','Fee amount','Paid','Left'],shown.map(row=>[row.name,ledgerDate(row.due)||'\u2013',money(row.paid+row.left),part('fee-paid',row.paid?money(row.paid):'\u2013'),row.left>0.004?part(row.due&&row.due<=today?'fee-due':'',money(row.left)):part('fee-paid','Paid')]),''));
}
// What happened after a permission: judged only from the recorded payments.
function permissionOutcome(event,payments,today=toIsoDate(indiaToday())){
  if(event.type==='REMOVED'||event.removedAt)return {text:event.removedAt?`Removed on ${ledgerDate(event.removedAt)}`:'Removed',tone:'plain'};
  const given=indiaDateKey(event.changedAt),till=toIsoDate(event.permissionDate),inTime=payments.filter(item=>item.day>=given&&item.day<=till),late=payments.filter(item=>item.day>till).sort((a,b)=>a.day.localeCompare(b.day))[0];
  if(inTime.length){const sum=inTime.reduce((total,item)=>total+item.amount,0),part=Number(event.due)>0&&sum<Number(event.due),sameDay=inTime.every(item=>item.day===given);return {text:`${part?'Paid only':'Paid'} ${money(sum)} ${sameDay?'on the same day':`by ${ledgerDate(till)}`}`,tone:part?'part':'good'};}
  if(till>=today)return {text:'Not paid yet. Date still running',tone:'plain'};
  return late?{text:`Not paid by the date. Paid ${money(late.amount)} late, on ${ledgerDate(late.day)}`,tone:'bad'}:{text:'Not paid',tone:'bad'};
}
function ledgerTable(className,labels,rows,emptyText){
  const table=analyticsNode('table',className),head=analyticsNode('thead'),headRow=analyticsNode('tr'),body=analyticsNode('tbody');labels.forEach(label=>{const cell=analyticsNode('th','',label);cell.scope='col';headRow.append(cell);});head.append(headRow);
  rows.forEach(cells=>{const row=analyticsNode('tr');cells.forEach((value,index)=>{const cell=analyticsNode('td');cell.dataset.label=labels[index];if(value instanceof Node)cell.append(value);else cell.textContent=value;row.append(cell);});body.append(row);});
  if(!rows.length){const row=analyticsNode('tr'),cell=analyticsNode('td','empty',emptyText);cell.colSpan=labels.length;row.append(cell);body.append(row);}
  table.append(head,body);return table;
}
function ledgerSection(title,note,...content){const section=analyticsNode('section','ledger-section'),head=analyticsNode('div','ledger-section-head');head.append(analyticsNode('h3','',title));if(note)head.append(analyticsNode('p','',note));section.append(head,...content);return section;}
function renderLedger(student,note=''){
  const list=document.getElementById('ledgerList'),printed=analyticsNode('p','ledger-printed');printed.id='ledgerPrinted';
  const receipts=(student.ledger||[]).slice().sort((a,b)=>(parseDate(a.date)?.getTime()||0)-(parseDate(b.date)?.getTime()||0)),payments=receipts.filter(paymentCountsAsPaid).map(entry=>({day:toIsoDate(entry.date),amount:Number(entry.amount)||0})).filter(item=>item.day);
  const two=(first,second)=>{const cell=analyticsNode('span','ledger-two',first);if(second)cell.append(analyticsNode('small','',second));return cell;},time=value=>new Date(value).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const events=permissionLines(student).map(event=>{
    const outcome=permissionOutcome(event,payments),result=analyticsNode('span',`ledger-result is-${outcome.tone}`,outcome.text);
    return [two(ledgerDate(event.changedAt),time(event.changedAt)),ledgerDate(event.permissionDate)||'Not recorded',result];
  });
  const count=permissionGivenDays(student).length,permissionBlock=ledgerSection('Permission record',count?`Given on ${count} ${count===1?'day':'days'} this school year. Newest first.`:'',ledgerTable('ledger-proof',['Given on','Valid till','What happened'],events,'No permission has been given.'));
  const reasons={PERMISSION_CONFIRMATION:'Permission given',ONE_DAY_COMMITMENT:'One day permission',PERMISSION_EXPIRY:'Last date is tomorrow',PERMISSION_EXPIRED:'Last date is over',ONE_DAY_FOLLOW_UP:'Last date is over',PARTIAL_PAYMENT:'Payment received'},messages=(student.permissionProof?.messages||[]).filter(item=>Date.parse(item.sentAt||'')).map(item=>[two(ledgerDate(item.sentAt),time(item.sentAt)),reasons[item.type]||'Fee reminder']);
  let balance=outstandingTotal(student)+receipts.filter(entry=>entry.currentAcademicYear!==false&&paymentCountsAsPaid(entry)).reduce((sum,entry)=>sum+yearlyReceiptAmount(entry).amount,0);
  const paymentRows=receipts.map(entry=>{
    const lines=(entry.allocations||[]).filter(line=>Number(line.amount)>0),counted=paymentCountsAsPaid(entry),yearly=counted&&entry.currentAcademicYear!==false?yearlyReceiptAmount(entry):null;if(yearly)balance-=yearly.amount;
    const heads=(lines.length?lines.map(line=>safe(line.fee_head)).filter(Boolean).join(', '):safe(entry.feeHead))||'School fee',noSplit=!lines.length&&!safe(entry.feeHead)?'No fee split in the records':'',split=entry.allocationStatus==='allocation_mismatch'?`Fee details add up to ${money(lines.reduce((sum,line)=>sum+Number(line.amount||0),0))}. Please check the receipt.`:'';
    return [ledgerDate(entry.date)||safe(entry.date)||'No date',two(heads,split||noSplit),two(money(entry.amount),counted?'':'Not counted'),yearly?yearly.exact?money(balance):'–':entry.currentAcademicYear===false?'Last year':'–'];
  }).reverse();
  const content=[printed,ledgerSummary(student),permissionBlock,ledgerFeeSection(student)].filter(Boolean);if(note)content.splice(1,0,analyticsNode('p','ledger-note',note));
  if(messages.length)content.push(ledgerSection('Messages to parents','Marked as sent by staff.',ledgerTable('ledger-messages',['Sent on','About'],messages,'')));
  content.push(ledgerSection('Payments','Newest first. Late fees are not part of the balance.',ledgerTable('ledger-payments',['Paid on','For','Amount','Balance after'],paymentRows,'No payment has been made.')));
  list.replaceChildren(...content);
}
// One table: a row for each login, a column for today and one for yesterday.
function spentText(seconds){const minutes=Math.round(seconds/60);return minutes<1?'Under 1 m':minutes<60?`${minutes} m`:`${Math.floor(minutes/60)} h ${minutes%60} m`;}
function spentClock(value){return new Date(Number(value)).toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});}
// Time in use for one login on one day, then each phone or computer.
function spentParts(items,ownDevice=''){
  if(!items.length)return [];const lines=items.slice().sort((a,b)=>b.seconds-a.seconds).map(item=>analyticsNode('small','spent-device',`${item.device===ownDevice?'This ':''}${item.kind==='PHONE'?(item.device===ownDevice?'phone':'Phone'):(item.device===ownDevice?'computer':'Computer')} \u00b7 ${spentText(item.seconds)} \u00b7 ${spentClock(item.first)} to ${spentClock(item.last)}`)),first=Math.min(...items.map(item=>Number(item.first)||Infinity)),last=Math.max(...items.map(item=>Number(item.last)||0)),total=analyticsNode('strong','spent-total',spentText(Math.min(items.reduce((sum,item)=>sum+item.seconds,0),Math.max(60,(last-first)/1000))));
  if(lines.length===1)return [total,lines[0]];const fold=analyticsNode('details','audit-times spent-devices');fold.append(analyticsNode('summary','',`${lines.length} devices`),...lines);return [total,analyticsNode('small','spent-device',`${spentClock(first)} to ${spentClock(last)}`),fold];
}
function loginAuditTable(entries,today=indiaTodayKey(),spent=null,ownDevice=''){
  const allowed=isInChargeLogin()?new Set([currentAccessGroup()]):null,named=entries.map(entry=>({...entry,group:entry.group==='All'||!entry.group?'All Groups':entry.group}));
  const known=['All Groups',...ALL_SCHOOL_GROUPS,COMBINED_GROUP].filter(group=>!allowed||allowed.has(group)),rows=[...known,...[...new Set(named.map(entry=>entry.group))].filter(group=>!known.includes(group)&&(!allowed||allowed.has(group)))];
  const table=analyticsNode('table','audit-login-table'),head=analyticsNode('thead'),headRow=analyticsNode('tr'),body=analyticsNode('tbody'),corner=analyticsNode('th','','School');corner.scope='col';headRow.append(corner);
  const days=['Today','Yesterday'].map((text,offset)=>{const date=new Date(parseDate(today));date.setDate(date.getDate()-offset);const day=toIsoDate(date),cell=analyticsNode('th','',text);cell.scope='col';cell.append(analyticsNode('small','',shortDayMonth(day)));headRow.append(cell);return day;});if(spent){const cell=analyticsNode('th','','Last 7 days');cell.scope='col';cell.append(analyticsNode('small','','Time spent'));headRow.append(cell);}head.append(headRow);
  rows.forEach(group=>{const row=analyticsNode('tr'),label=analyticsNode('th','',group==='All Groups'?'Management':group===ACCOUNTS_LOGIN?'Accounts Dept':groupTitle(group));label.scope='row';row.append(label);
    days.forEach(day=>{const cell=analyticsNode('td'),used=(spent||[]).filter(item=>item.day===day&&item.group===group),times=named.filter(entry=>entry.date===day&&entry.group===group).map(entry=>safe(entry.time)).sort();cell.append(...(used.length?spentParts(used,ownDevice):[]));if(!times.length&&!used.length)cell.append(analyticsNode('i','','\u2013'));const list=times.map(time=>{const [hour,minute]=time.split(':').map(Number);return analyticsNode('span','',`${String(hour).padStart(2,'0')}:${String(minute||0).padStart(2,'0')}`);});
      // Many times in one day: show how many, and the times on a tap.
      if(times.length>5){const fold=analyticsNode('details','audit-times');fold.append(analyticsNode('summary','',`${times.length} times`),...list);cell.append(fold);}else cell.append(...list);row.append(cell);});
    if(spent){const week=spent.filter(item=>item.group===group),cell=analyticsNode('td');cell.append(week.length?analyticsNode('strong','spent-total',spentText(week.reduce((sum,item)=>sum+item.seconds,0))):analyticsNode('i','','\u2013'));row.append(cell);}
    body.append(row);});
  table.append(head,body);return table;
}
async function openLoginAudit(){
  const modal=document.getElementById('loginAuditModal'),body=document.getElementById('loginAuditBody'),button=document.getElementById('loginAuditButton');
  if(!sessionToken){status('Sign in required','Enter a passcode to view the login audit.',true);return;}
  button.disabled=true;body.replaceChildren(analyticsNode('p','audit-loading','Opening login times…'));modal.hidden=false;countTimeSpent();sendTimeSpent();
  try{
    const result=await callApi('loginAudit');if(!result.ok)throw new Error(result.error||'Login times could not be opened.');
    const wrap=analyticsNode('div','audit-wrap');const spent=Array.isArray(result.spent)?withOwnTime(result.spent):null;wrap.append(loginAuditTable(Array.isArray(result.data)?result.data:[],indiaTodayKey(),spent,spentBook().device));body.replaceChildren(wrap);if(spent)body.append(analyticsNode('p','spent-note','Bold is the time spent, then from when to when, then the sign in times. A break of more than 30 minutes is left out. Counted this way from the evening of 31 December 2026; before that only minutes with a touch were counted, so older times are too small. People who share a passcode are together; open \u201cdevices\u201d to see each phone or computer.'));
  }catch(error){const message=safe(error.message||'Login times could not be opened.');if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}body.replaceChildren(analyticsNode('p','audit-error',message));}
  finally{button.disabled=!sessionToken;}
}
function closeLoginAudit(){document.getElementById('loginAuditModal').hidden=true;}
function paymentAnalyticsCacheKey(accessGroup,groupKey,monthKey){return `edunidhi-payment-analytics-v23-${accessGroup.replace(/[^A-Za-z0-9_-]/g,'_')}-${groupKey}-${monthKey}`;}
async function openPaymentAnalytics(){
  const modal=document.getElementById('paymentAnalyticsModal'),body=document.getElementById('paymentAnalyticsBody'),button=document.getElementById('paymentAnalyticsButton');
  if(!sessionToken){status('Sign in required','Enter a passcode to view payment analytics.',true);return;}
  const requestId=++paymentAnalyticsRequest;button.disabled=true;modal.hidden=false;analyticsTab='OVER';
  const accessGroup=currentAccessGroup(),groupKey=accessGroup!=='All Groups'?accessGroup:'ALL',monthKey='ALL',cacheKey=paymentAnalyticsCacheKey(accessGroup,groupKey,monthKey);
  let cached=null,serverLoaded=false;
  try{cached=JSON.parse(localStorage.getItem(cacheKey)||'null');}catch(e){}
  if(cached?.report)renderPaymentAnalytics(cached.report);
  else body.replaceChildren(analyticsNode('p','an-loading','Opening payment figures…'));
  readDeviceCache(cacheKey).then(saved=>{
    if(requestId!==paymentAnalyticsRequest||serverLoaded||!saved?.report)return;
    cached=saved;renderPaymentAnalytics(saved.report);
  }).catch(()=>{});
  try{
    const result=await callApi('paymentAnalytics',{groups:groupKey,months:monthKey});if(!result.ok)throw new Error(result.error||'Payment analytics could not be loaded.');
    if(requestId!==paymentAnalyticsRequest)return;serverLoaded=true;
    const report=result.data||{},saved={savedAt:new Date().toISOString(),report};writeDeviceCache(saved,cacheKey);try{localStorage.setItem(cacheKey,JSON.stringify(saved));}catch(e){}renderPaymentAnalytics(report);
  }catch(error){const message=safe(error.message||'Payment analytics could not be loaded.');if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}if(requestId!==paymentAnalyticsRequest)return;if(cached?.report){renderPaymentAnalytics(cached.report);prependAnalyticsStatus(body,'Newer figures could not be opened. These are the last saved figures.',true);}else{body.replaceChildren();const failure=document.createElement('p');failure.className='analytics-error';failure.textContent=message;body.append(failure);}}
  finally{if(requestId===paymentAnalyticsRequest)button.disabled=!sessionToken;}
}
function prependAnalyticsStatus(body,message,warning=false){const note=document.createElement('p');note.className=`analytics-refresh-status${warning?' is-warning':''}`;note.textContent=message;body.prepend(note);}
// Payment analytics: groups, months and classes side by side. Everyone sees
// percentages only, never amounts or counts.
let analyticsCohort='Overall',analyticsTab='OVER';
function analyticsNode(tag,className='',text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function analyticsPercent(value){return Number.isFinite(value)?value>0&&value<1?'<1%':value<100&&value>99?'99%':`${Math.round(value)}%`:'–';}
function analyticsCard(title,note,className=''){const card=analyticsNode('section',`an-card ${className}`.trim());card.append(analyticsNode('h3','',title));if(note)card.append(analyticsNode('p','an-sub',note));return card;}
// The school-year months that are already due, from June till this month.
function analyticsMonths(){const today=indiaToday(),count=(today.getMonth()+7)%12+1,year=today.getFullYear()-(today.getMonth()<5?1:0);return MONTH_ORDER.slice(0,count).map((name,index)=>{const month=(index+5)%12;return {name,key:`${year+(index>=7?1:0)}-${String(month+1).padStart(2,'0')}`,label:name[0]+name.slice(1,3).toLowerCase()};});}
// Share of students who owe nothing up to and including each month.
function clearByMonth(students,months){
  const owing=months.map(()=>0);
  for(const student of students){if(countedClear(student))continue;const amounts=pastDueMonthAmounts(student),first=months.findIndex(month=>Number(amounts[month.name]||0)>0);for(let index=first<0?months.length-1:first;index<months.length;index++)owing[index]++;}
  return owing.map(count=>students.length?(students.length-count)*100/students.length:NaN);
}
function clearByMonthSaved(cohort,months){
  const total=Number(cohort.feesClear?.students||0),known=(Array.isArray(cohort.outstandingByMonth)?cohort.outstandingByMonth:[]).filter(item=>item&&/^\d{4}-\d{2}$/.test(String(item.month)));
  return months.map(month=>total?Math.max(0,total-known.filter(item=>item.month<=month.key).reduce((sum,item)=>sum+Number(item.students||0),0))*100/total:NaN);
}
// One line for each group: live figures from the student list where this login
// has them, and the saved report for the other groups.
function analyticsRows(report,months){
  const series=(Array.isArray(report?.comparisonSeries)?report.comparisonSeries:[]).filter(item=>item&&typeof item==='object'),students=allStudents().filter(student=>ALL_SCHOOL_GROUPS.includes(displayGroup(student.group))),own=currentAccessGroup();
  const joined=isInChargeLogin()?null:joinCohorts(series);if(joined)series.push(joined);
  return series.map(cohort=>{
    const mine=cohort.label===COMBINED_GROUP&&joined?students.filter(student=>studentMatchesAccessGroup(student,COMBINED_GROUP)):cohort.label==='Overall'||cohort.label===own?students:cohort.label==='Other groups'?[]:students.filter(student=>displayGroup(student.group)===cohort.label),total=mine.length||Number(cohort.feesClear?.students||0),weeks=Array.isArray(cohort.payingStudents?.weeks)?cohort.payingStudents.weeks:[],byMonth=mine.length?clearByMonth(mine,months):clearByMonthSaved(cohort,months);
    return {cohort,label:cohort.label,name:cohort.label==='Overall'?'All groups':groupTitle(cohort.label),students:mine,total,clear:mine.length?mine.filter(countedClear).length*100/mine.length:Number(cohort.feesClear?.percentage??NaN),week:total&&weeks.length?weeks[0]*100/total:NaN,before:total&&weeks.length>1?weeks[1]*100/total:NaN,old:months.length>1?100-byMonth[months.length-2]:0,byMonth};
  }).filter(row=>row.total>0);
}
function analyticsTable(labels,rows,className=''){
  const wrap=analyticsNode('div','an-table'),table=analyticsNode('table',className),head=analyticsNode('thead'),headRow=analyticsNode('tr'),body=analyticsNode('tbody');labels.forEach(label=>{const cell=analyticsNode('th','',label);cell.scope='col';headRow.append(cell);});head.append(headRow);
  rows.forEach(({name,cells,on,total,open})=>{const row=analyticsNode('tr',`${on?'is-on':''}${total?' is-total':''}`.trim()),first=analyticsNode('th','',open?undefined:name);first.scope='row';if(open){const button=analyticsNode('button','',name);button.type='button';button.onclick=()=>openAnalyticsList(...open);first.append(button);}if(/\d-\d/.test(name)&&name.length<14)first.style.whiteSpace='nowrap';row.append(first);cells.forEach(value=>{if(value instanceof Node&&value.tagName==='TD'){row.append(value);return;}const cell=analyticsNode('td');cell.append(value);row.append(cell);});body.append(row);});
  table.append(head,body);wrap.append(table);return wrap;
}
function analyticsHeat(value){const cell=analyticsNode('td','an-heat',analyticsPercent(value));cell.style.background=Number.isFinite(value)?`rgba(0,155,104,${(0.05+Math.min(100,Math.max(0,value))*0.0055).toFixed(3)})`:'';return cell;}
// Two bars for each line: this group in green, everyone else in grey.
function analyticsPairs(items,mine,others){
  const share=(source,item)=>{const total=source.reduce((sum,entry)=>sum+entry,0);return total?source[item]*100/total:NaN;},values=items.map((label,index)=>({label,mine:share(mine,index),others:others?share(others,index):NaN})),most=Math.max(1,...values.flatMap(item=>[item.mine||0,item.others||0])),list=analyticsNode('div','an-pairs');
  if(!mine.some(Boolean))return analyticsNode('p','an-empty','Nothing to show here yet.');
  values.forEach(item=>{const row=analyticsNode('div','an-pair');row.append(analyticsNode('span','',item.label));for(const [value,className] of [[item.mine,'is-mine'],...(others?[[item.others,'is-other']]:[])]){const line=analyticsNode('div',className),bar=analyticsNode('i');bar.style.width=`${(value||0)*82/most}%`;line.append(bar,analyticsNode('b','',analyticsPercent(value)));row.append(line);}list.append(row);});
  return list;
}
function analyticsLegend(mine,others){const legend=analyticsNode('p','an-key');for(const [name,className] of [[mine,'is-mine'],[others,'is-other']]){const item=analyticsNode('span',className);item.append(analyticsNode('i'),document.createTextNode(name));legend.append(item);}return legend;}
// The oldest month a student still owes, as a place in the list of months.
const SMALL_BALANCE=3000;
function firstOwedMonth(student,months){if(countedClear(student))return -1;const amounts=pastDueMonthAmounts(student),first=months.findIndex(month=>Number(amounts[month.name]||0)>0);return first<0?months.length-1:first;}
// Ten people, in whole numbers, for each kind of student. A line opens its students.
function analyticsPeople(shares,kinds){
  const counts=analyticsTens(shares),box=analyticsNode('div','an-ten'),row=analyticsNode('div','an-people'),key=analyticsNode('div','an-ten-key'),named=kinds.map(([tone,text,list],index)=>[tone,counts[index],text,list]).filter(([,count])=>count);
  row.setAttribute('role','img');row.setAttribute('aria-label',named.map(([,count,text])=>`${count} ${text}`).join(', '));
  for(const [tone,count,text,list] of named){for(let index=0;index<count;index++)row.append(analyticsNode('i',tone));const part=analyticsNode(list?'button':'span',tone);part.append(analyticsNode('b','',String(count)),analyticsNode('em','',text));if(list){part.type='button';part.append(analyticsNode('small','','See names'));part.onclick=()=>openAnalyticsList(...list);}key.append(part);}
  box.append(row,key);return box;
}
// Everything about one school or group on one screen: where students stand,
// this week, which group is ahead, and what a permission brings.
function analyticsOverview(row,groups,months,group,choose){
  const grid=analyticsNode('div','an-over'),add=(title,say,className='')=>{const card=analyticsCard(title,'',className);if(say)analyticsSay(card,say);grid.append(card);return card;},month=months[months.length-1].name,monthName=month[0]+month.slice(1).toLowerCase(),last=months.length-1,shares=analyticsShares(row),live=row.students.length>0;
  if(shares){
    const full=live?Math.min(shares[0],row.students.filter(student=>outstandingTotal(student)<=0).length*100/row.students.length):0,tens=analyticsTens([full,shares[0]-full,shares[1],shares[2]]);
    add('Out of every 10 students',`${tens[0]+tens[1]} out of 10 have paid till ${monthName}.`).append(analyticsPeople([full,shares[0]-full,shares[1],shares[2]],[['is-full','paid the full year'],['is-green',`paid till ${monthName}`],['is-amber',`only ${monthName} pending`,live&&[`Only ${monthName} due`,group,student=>firstOwedMonth(student,months)===last]],['is-red','older months pending',live&&['Older months due',group,student=>{const first=firstOwedMonth(student,months);return first>=0&&first<last;}]]]));
  }
  const weeks=(Array.isArray(row.cohort.payingStudents?.weeks)?row.cohort.payingStudents.weeks:[]).slice(0,6).map(count=>row.total?Number(count)*100/row.total:0).reverse();
  if(weeks.length>1&&weeks.some(Boolean)){
    const speed=analyticsSpeed(row),card=add(`Last ${weeks.length} weeks`,`${speed.tone==='is-green'?'Faster':speed.tone==='is-orange'?'Slower':'Same'} this week: ${analyticsPercent(row.week)}. Last week: ${analyticsPercent(row.before)}.`),chart=analyticsNode('div','an-weeks'),most=Math.max(...weeks);
    weeks.forEach((value,index)=>{const back=weeks.length-1-index,column=analyticsNode('div',back===0?'is-now':'');const bar=analyticsNode('i');bar.style.height=`${Math.max(2,value*100/most)}%`;const holder=analyticsNode('span');holder.append(analyticsNode('b','',analyticsPercent(value)),bar);column.append(holder,analyticsNode('small','',back===0?'This week':back===1?'Last week':`${back} weeks ago`));chart.append(column);});
    card.append(chart,analyticsNode('p','an-sub','Students who paid in that week.'));
  }
  if(groups.length>1){
    const place=groups.indexOf(row),card=add('Which group is ahead?',place>0?`${row.name} is number ${place+1}. ${groups[0].name} is first.`:`${groups[0].name} is first.`),list=analyticsNode('ol','an-race');
    groups.forEach((item,index)=>{const line=analyticsNode('li',item===row?'is-on':''),inside=analyticsNode(choose?'button':'div'),track=analyticsNode('span','an-track'),bar=analyticsNode('i');bar.style.width=`${item.clear}%`;track.append(bar);inside.append(analyticsNode('em','',String(index+1)),analyticsNode('strong','',item.name),track,analyticsNode('b','',analyticsPercent(item.clear)));if(choose){inside.type='button';inside.onclick=()=>choose(item.label);}line.append(inside);list.append(line);});card.append(list);
  }
  const result=permissionResults(row.students),timing=row.cohort.paymentTiming,lines=Number(timing?.matchedAllocations||0),days=lines&&Number(row.cohort.timingReceipts||0)>=10?Math.round(Number(timing?.lateDaysTotal||0)/lines):null;
  if(result.total>=5){
    const share=value=>value*100/result.total,tens=analyticsTens([share(result.CLEAR),share(result.PART),share(result.UNPAID)]),card=add('After permission, out of 10',`${tens[0]} paid fully. ${tens[2]} did not pay.`);
    card.append(analyticsPeople([share(result.CLEAR),share(result.PART),share(result.UNPAID)],[['is-green','paid fully'],['is-amber','paid a part'],['is-red','did not pay',['Permission over, not paid',group,student=>afterPermission(student)==='UNPAID']]]));
    if(days!==null)card.append(analyticsNode('p','an-late',days>0?`Fees come ${days} ${days===1?'day':'days'} late on average.`:'Fees come on time on average.'));
  }
  return grid;
}
// Everyone is in one of three places: clear, owes only this month, owes older months.
function analyticsShares(row){if(!Number.isFinite(row.clear)||!Number.isFinite(row.old))return null;const clear=Math.max(0,Math.min(100,row.clear)),old=Math.max(0,Math.min(100-clear,row.old));return [clear,100-clear-old,old];}
// The three shares as ten people, always adding to ten.
function analyticsTens(shares){const counts=shares.map(value=>Math.floor(value/10)),order=shares.map((value,index)=>[value/10-counts[index],index]).sort((a,b)=>b[0]-a[0]);for(let left=10-counts.reduce((sum,value)=>sum+value,0),index=0;left>0;left--,index++)counts[order[index][1]]++;return counts;}
function analyticsSpeed(row){const change=row.week-row.before;return !Number.isFinite(change)?{text:'–',tone:''}:Math.abs(change)<.5?{text:'Same as last week',tone:'is-blue'}:change>0?{text:'▲ Faster',tone:'is-green'}:{text:'▼ Slower',tone:'is-orange'};}
// One bar for each group, always 100% wide.
function analyticsStacks(rows,mine,monthName){
  const wrap=analyticsNode('div','an-stacks'),names=[`Paid till ${monthName}`,`Owe only ${monthName}`,'Owe older months'],tones=['is-green','is-amber','is-red'],key=analyticsNode('p','an-key');
  names.forEach((name,index)=>{const part=analyticsNode('span',tones[index]);part.append(analyticsNode('i'),name);key.append(part);});wrap.append(key);
  rows.forEach(row=>{const shares=analyticsShares(row);if(!shares)return;const line=analyticsNode('div',`an-stack${row===mine?' is-on':''}${row.label==='Overall'?' is-total':''}`),bar=analyticsNode('div','an-stack-bar'),speed=analyticsSpeed(row);bar.setAttribute('role','img');bar.setAttribute('aria-label',names.map((name,index)=>`${name} ${analyticsPercent(shares[index])}`).join(', '));
    shares.forEach((share,index)=>{if(share<=0)return;const part=analyticsNode('i',tones[index],share>=9?analyticsPercent(share):'');part.style.flexGrow=share;part.title=`${names[index]}: ${analyticsPercent(share)}`;bar.append(part);});
    line.append(analyticsNode('b','',row.name),bar,analyticsNode('small',speed.tone,speed.text==='Same as last week'?'Same speed':speed.text));wrap.append(line);});
  return wrap;
}
function analyticsActions(chosen,months){
  const actions=[],today=dayFromToday(0),students=chosen.students,name=index=>months[index].name[0]+months[index].name.slice(1).toLowerCase(),group=chosen.label,last=months.length-1,owes=student=>!countedClear(student),till=student=>latestRecordedPermissionDate(student),paidOn=student=>toIsoDate(latestPayment(student)?.date),since=student=>firstOwedMonth(student,months);
  const pick=(match,text,todo,title,tone='')=>{const count=students.filter(match).length;if(count)actions.push({count,text,todo,tone,list:[title,group,match]});};
  // The newest dues come first: they are the easiest to finish and the next backlog.
  if(students.length&&last>=0){
    pick(student=>since(student)===last,`only ${name(last)} pending`,'Easiest to finish. Message them first.',`Only ${name(last)} due`,'is-amber');
    if(last>0)pick(student=>since(student)===last-1,`pending from ${name(last-1)}`,'Finish before it becomes 3 months.',`Dues from ${name(last-1)}`,'is-amber');
  }
  if(last>1)pick(student=>since(student)>=0&&since(student)<last-1,`pending from ${name(last-2)} or before`,'The principal or in-charge should speak to them.',`Dues from ${name(last-2)} or before`,'is-red');
  pick(student=>owes(student)&&till(student)&&till(student)<today,'date is over, still pending','Call today.','Permission over, still owe','is-red');
  pick(student=>owes(student)&&till(student)>=today&&till(student)<=dayFromToday(1),'date ends today or tomorrow','Remind them now.','Permission ends today or tomorrow','is-amber');
  pick(student=>owes(student)&&pastDueTotal(student)<=SMALL_BALANCE,`${money(SMALL_BALANCE)} or less pending`,'One call can close each one.',`Owe ${money(SMALL_BALANCE)} or less`);
  pick(student=>owes(student)&&paidOn(student)>=dayFromToday(-6)&&paidOn(student)<=today,'paid a part in 7 days','Ask when the rest will come.','Paid a part in 7 days');
  pick(student=>owes(student)&&!till(student),'gave no payment date','Ask for a date.','Owe, no payment date');
  pick(student=>owes(student)&&permissionRecords(student).length>=3,'got time 3 times or more','No new date without a payment.','Given time 3 times or more','is-red');
  pick(student=>owes(student)&&![student.phone,student.fatherMobile,student.motherMobile].some(value=>normalizedIndianMobile(value)),'have no phone number','Get it from the class teacher.','Owe, no phone number');
  return actions;
}
function analyticsTodo(actions){
  const grid=analyticsNode('div','an-todo');
  actions.forEach(action=>{const card=analyticsNode('button',action.tone);card.type='button';card.append(analyticsNode('b','',action.count.toLocaleString('en-IN')),analyticsNode('strong','',action.text),analyticsNode('span','',action.todo),analyticsNode('small','','See names'));card.onclick=()=>openAnalyticsList(...action.list);grid.append(card);});return grid;
}
// The best five classes and the five that need help, before the full table.
function analyticsClassBars(title,say,rows,tone){
  const card=analyticsSay(analyticsCard(title,''),say),list=analyticsNode('ol','an-race');rows.forEach(item=>{const line=analyticsNode('li'),inside=analyticsNode('button',tone),track=analyticsNode('span','an-track'),bar=analyticsNode('i');inside.type='button';bar.style.width=`${item.clear}%`;track.append(bar);inside.append(analyticsNode('strong','',item.name),track,analyticsNode('b','',analyticsPercent(item.clear)));inside.onclick=()=>openAnalyticsList(...item.list);line.append(inside);list.append(line);});card.append(list);return card;
}
// One plain sentence above each picture, so nobody has to read the table first.
function analyticsSay(card,text){if(text)card.querySelector('h3').after(analyticsNode('p','an-say',text));return card;}
function renderPaymentAnalytics(report){
  const body=document.getElementById('paymentAnalyticsBody');
  try{
    const months=analyticsMonths(),rows=analyticsRows(report,months),overall=rows.find(row=>row.label==='Overall'),inCharge=isInChargeLogin(),own=currentAccessGroup(),joined=inCharge?null:rows.find(row=>row.label===COMBINED_GROUP),members=groupMembers(COMBINED_GROUP),groups=rows.filter(row=>row!==overall&&(joined&&analyticsCohort===COMBINED_GROUP?!members.includes(row.label):row!==joined)).sort((a,b)=>b.clear-a.clear);
    if(!groups.length){body.replaceChildren(analyticsNode('p','an-empty','The figures are getting ready. Please open this again in a minute.'));return;}
    const chosen=inCharge?groups.find(row=>row.label===own)||groups[0]:rows.find(row=>row.label===analyticsCohort)||overall||groups[0],ordered=[...groups,...(overall&&groups.length>1?[overall]:[])],dash=analyticsNode('div','an-dash');
    const monthTitle=month=>month?month.name[0]+month.name.slice(1).toLowerCase():'',classes=new Map();for(const student of chosen.students){const name=classLabel(student.className)||'No class',key=`${student.group}|${name}`;if(!classes.has(key))classes.set(key,{name,group:displayGroup(student.group),students:[]});classes.get(key).students.push(student);}
    const classRows=[...classes.values()].map(raw=>{const school=chosen===joined&&joined?/^[A-Z]+/.exec(raw.group)?.[0]:/Kakatiya|Gayatri/i.exec(raw.group)?.[0],item=(chosen===overall||chosen===joined)&&school?{...raw,name:`${raw.name} ${school}`}:raw;const values=clearByMonth(item.students,months);const members=new Set(item.students.map(student=>`${student.group}|${student.admission}`));return {...item,values,clear:values[values.length-1],list:[`${item.name} · fees not clear`,inCharge?own:item.group,student=>members.has(`${student.group}|${student.admission}`)&&!countedClear(student)]};}).sort((a,b)=>b.clear-a.clear||a.name.localeCompare(b.name,'en',{numeric:true}));
    const monthName=monthTitle(months[months.length-1]),again=()=>{renderPaymentAnalytics(report);body.scrollTop=0;},choose=label=>{analyticsCohort=label;again();},actions=analyticsActions(chosen,months),tabs=[['OVER','Overview'],...(actions.length?[['TODO','What to do']]:[]),['GROUPS',inCharge?'My group and others':'Groups'],...(classRows.length?[['CLASSES','Classes']]:[]),['PAY','Days and payment mode']],tab=tabs.some(([key])=>key===analyticsTab)?analyticsTab:'OVER';
    const bar=analyticsNode('div','an-bar'),menu=analyticsNode('div','an-tabs');menu.setAttribute('role','tablist');tabs.forEach(([key,label])=>{const button=analyticsNode('button','',label);button.type='button';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(key===tab));button.onclick=()=>{analyticsTab=key;again();};menu.append(button);});bar.append(menu);
    if(!inCharge&&overall){const pick=analyticsNode('select','an-pick');pick.setAttribute('aria-label','Choose school group');[overall,...ALL_SCHOOL_GROUPS.map(name=>rows.find(row=>row.label===name)),joined].filter(Boolean).forEach(row=>{const option=analyticsNode('option','',row.name);option.value=row.label;pick.append(option);});pick.value=chosen.label;pick.onchange=()=>choose(pick.value);bar.append(pick);}
    dash.append(bar);const finish=()=>{body.replaceChildren(dash);const on=menu.querySelector('[aria-selected=true]');if(on)menu.scrollLeft=Math.max(0,on.offsetLeft-60);};
    if(tab==='OVER'){dash.append(analyticsOverview(chosen,groups,months,inCharge?own:chosen.label,inCharge?null:choose));return finish();}
    if(tab==='TODO'){dash.append(analyticsTodo(actions));return finish();}
    if(tab==='GROUPS'){
      const compare=analyticsCard(inCharge?'My group and others':'All groups','More green is better.');compare.append(analyticsStacks(ordered,inCharge?chosen:null,monthName));if(groups.length>1)analyticsSay(compare,`${groups[0].name} is first. ${groups[groups.length-1].name} is last.`);dash.append(compare);
      const byMonth=analyticsCard('Month by month','Students who paid up to each month.'),done=months.filter((month,index)=>chosen.byMonth[index]>=90).pop();if(done)analyticsSay(byMonth,`Up to ${monthTitle(done)}, almost all have paid.`);
      byMonth.append(analyticsTable([inCharge?'':'Group',...months.map(month=>month.label)],ordered.map(row=>({name:row.name,on:inCharge&&row===chosen,total:row===overall,cells:row.byMonth.map(analyticsHeat)})),'an-months'));dash.append(byMonth);return finish();
    }
    if(tab==='CLASSES'){
      const big=classRows.filter(row=>row.students.length>=8);if(big.length>5){const two=analyticsNode('div','an-two');two.append(analyticsClassBars('Doing best',`${big[0].name} is first.`,big.slice(0,5),''),analyticsClassBars('Need help first',`${big[big.length-1].name} is last. Tap to see who owes.`,big.slice(-5).reverse(),'is-red'));dash.append(two);}
      const card=analyticsCard(`All classes${inCharge?'':` · ${chosen.name}`}`,'Students who paid up to each month. Tap a class to see who owes.');card.append(analyticsTable(['Class',...months.map(month=>month.label)],classRows.map(row=>({name:row.name,open:row.list,cells:row.values.map(analyticsHeat)})),'an-months'));dash.append(card);return finish();
    }
    // When and how parents pay: the chosen group against everyone else.
    const rest=inCharge?groups.filter(row=>row!==chosen):chosen===overall?[]:groups.filter(row=>row!==chosen),list=value=>Array.isArray(value)?value.filter(Boolean):[],counts=(source,labels,match)=>labels.map((label,index)=>source.reduce((sum,row)=>sum+match(row.cohort,label,index),0));
    const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],bands=[[1,5],[6,10],[11,15],[16,20],[21,25],[26,31]],plainMode=mode=>{const text=String(mode||'');return /link payment/i.test(text)?'Link':/upi|qr/i.test(text)?'UPI / QR':/online/i.test(text)?'Online':/cash/i.test(text)?'Cash':/challan/i.test(text)?'Challan':'Others';},modes=['Online','Cash','UPI / QR','Link','Challan','Others'];
    const byDay=(cohort,day)=>list(cohort.weekdays).filter(item=>item.day===day).reduce((sum,item)=>sum+Number(item.receipts||0),0),byBand=(cohort,[from,to])=>list(cohort.days).filter(item=>item.day>=from&&item.day<=to).reduce((sum,item)=>sum+Number(item.receipts||0),0),byMode=(cohort,mode)=>list(cohort.modes).filter(item=>plainMode(item.mode)===mode).reduce((sum,item)=>sum+Number(item.receipts||0),0);
    const grid=analyticsNode('div','an-grid');for(const [title,labels,names,match] of [['Which day do they pay?',days,days.map(day=>day.slice(0,3)),byDay],['Which dates?',bands,bands.map(([from,to])=>`${from}–${to}`),byBand],['Payment mode',modes,modes,byMode]]){const mine=counts([chosen],labels,match),top=mine.indexOf(Math.max(...mine)),card=analyticsSay(analyticsCard(title,'All payments this year'),mine[top]?title.startsWith('Which day')?`Most pay on ${days[top]}.`:title.startsWith('Which dates')?`Most pay between ${names[top].replace('–',' and ')}.`:`Most pay ${{Online:'online',Cash:'in cash','UPI / QR':'by UPI / QR',Link:'by payment link',Challan:'by challan'}[modes[top]]||'in other ways'}.`:'');card.append(analyticsPairs(names,mine,rest.length?counts(rest,labels,match):null));grid.append(card);}
    if(rest.length)dash.append(analyticsLegend(chosen.name,'Other groups'));dash.append(grid,analyticsNode('p','an-foot','Cancelled payments are not counted.'));
    finish();
  }catch(error){console.error(`[Edunidhi ${APP_BUILD}] payment analytics rendering failed`,error);body.replaceChildren(analyticsNode('p','analytics-error','The charts could not open. Close this and open Payment analytics again.'));}
}
function closePaymentAnalytics(){document.getElementById('paymentAnalyticsModal').hidden=true;}
// Management appreciation: one true good point for each group, to share on
// WhatsApp. Nothing is made up: a group without a good point stays empty.
let praiseBasis='LAST',praiseShown=new Map(),praiseTicked=new Map();
function ordinal(value){return `${value}${value%100>10&&value%100<14?'th':['th','st','nd','rd'][value%10]||'th'}`;}
function praiseDay(){const today=dayFromToday(0);if(praiseBasis==='TODAY')return {iso:today,word:'today'};const last=lastSchoolDay();return {iso:last.iso,word:last.title==='Yesterday'?'yesterday':`on ${last.title}`};}
// A reason to message that was already there on that day and was not done by then.
function messageWasLeft(student,iso){
  const today=dayFromToday(0);return parentMessageReasons(student).some(reason=>{
    if(reason.sent&&indiaDateKey(reason.sentAt)<=iso)return false;
    const fresh=/^(Permission ends tomorrow|Permission ended yesterday|One day permission ended yesterday|Permission given today|One day permission)$/.test(reason.label)||(reason.category==='PARTIAL_PAYMENT_RECEIVED'&&toIsoDate(latestPayment(student)?.date)===today);
    return !fresh;
  });
}
function messagesSentOn(students,iso){return students.filter(student=>['permissionGivenTodayMessage','expiringTomorrowMessage','slipCollectedMessage','partialPaymentMessage'].some(field=>student[`${field}Key`]&&indiaDateKey(student[`${field}SentAt`])===iso)).length;}
function messagesDoneOn(students,iso){
  const sent=messagesSentOn(students,iso);
  const left=iso===dayFromToday(0)?students.some(parentMessageToday):students.some(student=>messageWasLeft(student,iso));return left?0:sent;
}
// How a group gets to the next place, always in payments a day: usually X pay,
// but Y must pay. Without a usual day the students who must clear are said.
function reachWords(place,need,days,last,usual){
  const number=value=>value.toLocaleString('en-IN'),normal=Math.round(usual),must=normal+Math.ceil(need/days),till=shortDayMonth(last);
  if(!Number.isFinite(usual))return `${number(need)} more ${need===1?'student':'students'} must clear the fees by ${till} to get to ${place} place.`;
  return `Usually ${normal?number(normal):'0 or 1'} ${normal<=1?'pays':'pay'} in a day, but ${number(must)} must pay each day till ${till} to get to ${place} place.`;
}
function praiseGroups(){
  const {iso,word}=praiseDay(),today=dayFromToday(0),number=value=>value.toLocaleString('en-IN');
  const groups=ALL_SCHOOL_GROUPS.map(name=>{
    const students=allStudents().filter(student=>displayGroup(student.group)===name),since=student=>toIsoDate(latestPayment(student)?.date)>=iso,clear=students.filter(countedClear).length,joined=students.filter(student=>countedClear(student)&&since(student)).length;
    return {name,students,clear,before:clear-joined,cohort:factCohort(name)};
  }).filter(group=>group.students.length);
  // When a new instalment fell due in between, yesterday cannot be worked out from today.
  const newDue=groups.some(group=>group.students.some(student=>studentComponents(student).some(item=>{const due=toIsoDate(item.dueDate);return due>=iso&&due<=today;}))),place=(group,field)=>1+groups.filter(other=>other[field]/other.students.length>group[field]/group.students.length+1e-9).length;
  return groups.map(group=>{
    const {name,students,cohort,clear}=group,points=[],add=(kind,score,text)=>points.push({kind,score,text}),paid=paidOnDay(students,cohort,iso),usual=usualDay(cohort,iso),goal=dailyTarget(students,parseDate(iso));
    if(!newDue&&goal.target&&paid>=goal.target)add('TARGET',100,`${name} crossed its target: ${number(paid)} paid ${word}, target was ${number(goal.target)}.`);
    const now=place(group,'clear'),old=place(group,'before'),above=groups.filter(other=>place(other,'clear')<now).sort((a,b)=>a.clear/a.students.length-b.clear/b.students.length)[0],{days,last}=dailyTarget(students);
    let next='',near='';if(above&&days){const need=Math.floor(above.clear*students.length/above.students.length)+1-clear,daily=Math.ceil(need/days);if(need>0&&need<=students.length-clear){next=reachWords(ordinal(place(above,'clear')),need,days,last,usual);near=now<=3||(now<=5&&daily<=2)?`${name} is ${ordinal(now)} now. ${next}`:'';}}
    if(!newDue&&now<old)add('PLACE',95,`${name} was ${ordinal(old)} of ${groups.length}, now ${ordinal(now)}!${next?` ${next}`:''}`);
    else if(now===1)add('FIRST',84,`${name} is 1st of ${groups.length}: ${analyticsPercent(clear*100/students.length)} are clear.`);
    const sent=messagesDoneOn(students,iso);if(sent>=2)add('MESSAGES',90,`${name} finished all its messages ${word}: ${number(sent)} sent.`);
    if(usual>=1&&paid-usual>=2&&paid>=usual*1.2)add('BETTER',88,`${name} improved: ${number(paid)} paid ${word}. Usually ${number(Math.round(usual))} pay.`);
    const [week,weekBefore]=cohort?.payingStudents?.weeks||[];if(week>weekBefore)add('WEEK',62,`${name}: ${number(week)} paid in 7 days, ${number(weekBefore)} the week before.`);
    const cleared=students.filter(student=>countedClear(student)&&toIsoDate(latestPayment(student)?.date)>=dayFromToday(-6)).length;if(cleared>1)add('CLEARED',50,`${name}: ${number(cleared)} students cleared all fees in 7 days.`);
    if(near)add('NEXT',46,near);
    const classes=new Map();for(const student of students)classes.set(student.className,(classes.get(student.className)??true)&&countedClear(student));const full=[...classes.values()].filter(Boolean).length;if(full)add('CLASSES',44,`${name}: ${number(full)} ${full===1?'class has':'classes have'} no student with dues.`);
    if(paid>1)add('PAID',30,`${name}: ${number(paid)} students paid ${word}.`);
    return {name,points:points.sort((a,b)=>b.score-a.score)};
  });
}
// The strongest point of each group first, without the same kind for everyone.
function choosePraise(groups){
  const used=new Map(),left=[...groups],chosen=new Map(),worth=point=>point.score-18*(used.get(point.kind)||0);
  while(left.length){let best=null;for(const group of left)for(const point of group.points)if(!best||worth(point)>worth(best.point))best={group,point};if(!best)break;chosen.set(best.group.name,best.point);used.set(best.point.kind,(used.get(best.point.kind)||0)+1);left.splice(left.indexOf(best.group),1);}
  return chosen;
}
function praiseLines(){
  const groups=praiseGroups(),chosen=choosePraise(groups),top=[...chosen].sort((a,b)=>b[1].score-a[1].score).slice(0,5).map(([name])=>name);
  return groups.map(({name,points})=>{const first=Math.max(0,points.indexOf(chosen.get(name))),index=points.length?(first+(praiseShown.get(name)||0))%points.length:-1;return {name,count:points.length,text:points[index]?.text||'',ticked:Boolean(points.length)&&(praiseTicked.has(name)?praiseTicked.get(name):top.includes(name))};});
}
function praiseText(lines=praiseLines()){return [`*Good work \u2013 ${shortDayMonth(praiseDay().iso)}* \u{1F44F}`,'',...lines.filter(line=>line.ticked).map((line,index)=>`${index+1}. ${line.text}`)].join('\n');}
// The usual number comes with the payment report. Until it is here the window
// waits, so a target is never first shown in another form.
let praiseWaitTill=0;
function openPraise(){if(isInChargeLogin()||!data||data.financialDataUnavailable)return;praiseBasis='LAST';praiseShown=new Map();praiseTicked=new Map();praiseWaitTill=Date.now()+30000;loadFactReport();if(!factReport)setTimeout(renderPraise,30100);document.getElementById('praiseModal').hidden=false;renderPraise();}
function renderPraise(){
  const modal=document.getElementById('praiseModal'),body=document.getElementById('praiseBody');if(!modal||modal.hidden||!data)return;
  if(!factReport&&Date.now()<praiseWaitTill){body.replaceChildren(analyticsNode('p','an-loading','Getting the figures. This can take up to 30 seconds…'));return;}
  const lines=praiseLines(),last=lastSchoolDay();
  const days=analyticsNode('div','an-tabs praise-days');for(const [key,label] of [['LAST',last.title],['TODAY','Today']]){const button=analyticsNode('button','',label);button.type='button';button.setAttribute('aria-selected',String(praiseBasis===key));button.setAttribute('role','tab');button.onclick=()=>{praiseBasis=key;praiseShown=new Map();praiseTicked=new Map();renderPraise();};days.append(button);}days.setAttribute('role','tablist');
  const list=analyticsNode('div','praise-list');for(const line of lines){
    const row=analyticsNode('div',`praise-line${line.ticked?' is-on':''}`),label=analyticsNode('label'),tick=analyticsNode('input'),words=analyticsNode('span','',line.text||`${line.name}: no good point for this day.`);tick.type='checkbox';tick.checked=line.ticked;tick.disabled=!line.count;tick.onchange=()=>{praiseTicked.set(line.name,tick.checked);renderPraise();};label.append(tick,words);row.append(label);
    if(line.count>1){const other=analyticsNode('button','','Change');other.type='button';other.setAttribute('aria-label',`Another point for ${line.name}`);other.onclick=()=>{praiseShown.set(line.name,(praiseShown.get(line.name)||0)+1);renderPraise();};row.append(other);}list.append(row);
  }
  const count=lines.filter(line=>line.ticked).length,share=analyticsNode('button','primary-button praise-share',count?`Share ${count} ${count===1?'point':'points'} on WhatsApp`:'Choose a point');share.type='button';share.disabled=!count;share.onclick=()=>window.open(`https://wa.me/?text=${encodeURIComponent(praiseText(praiseLines()))}`,'_blank','noopener');
  body.replaceChildren(days,list,share);
}
// A login of one school gives up to 30 days. A later date goes to management.
const PERMISSION_LIMIT_DAYS=30;
function needsManagement(student,date){return isInChargeLogin()&&Boolean(date)&&date>dayFromToday(PERMISSION_LIMIT_DAYS)&&date!==toIsoDate(student.permissionDate);}
function keepPermissionRequest(dashboard,request){
  if(!dashboard||!request?.id)return;const same=item=>String(item.admission)===String(request.admission)&&item.group===request.group;
  dashboard.permissionRequests=(dashboard.permissionRequests||[]).filter(item=>item.id!==request.id&&!(request.status==='WAITING'&&same(item)));if(['WAITING','REFUSED'].includes(request.status))dashboard.permissionRequests.push(request);
}
// The open request of a student who still owes, or the refused one till a new date is given.
function permissionRequestOf(student){
  const list=data?.permissionRequests;if(!list?.length||feeClearanceEligible(student))return null;const today=dayFromToday(0),group=safe(student.group).trim().toUpperCase();
  return list.find(item=>String(item.admission).trim()===String(student.admission).trim()&&safe(item.group).trim().toUpperCase()===group&&(item.status==='WAITING'?item.date>=today&&item.date>toIsoDate(student.permissionDate):indiaDateKey(item.decidedAt)>=dayFromToday(-7)&&!(Date.parse(student.permissionDateUpdatedAt)>Date.parse(item.decidedAt))))||null;
}
function permissionRequestNote(student){const request=permissionRequestOf(student);return request?request.status==='WAITING'?`Asked till ${shortDayMonth(request.date)}, waiting`:`${shortDayMonth(request.date)} not approved`:'';}
function studentsWithRequest(status){return data?.permissionRequests?.length?allStudents().filter(student=>permissionRequestOf(student)?.status===status):[];}
function askManagement(student,action,payload,date,close){
  if(!window.confirm(`${formatPermissionDisplayDate(date)} is more than ${PERMISSION_LIMIT_DAYS} days away. Send it to management for approval?`))return;
  close();status('Sending to management',safe(student.name));
  saveStudentWork(action,{admission:safe(student.admission),group:safe(student.group),date,...payload}).then(result=>{
    if(!result.data?.pendingApproval){loadData({refresh:true});return;}advanceWorkflowRevision(result.data.workflowRevision);keepPermissionRequest(data,result.data.request);queueStudentCacheWrite();renderRows({refreshCounts:true});renderApprovalBar();
    status('Sent to management',`${safe(student.name)}: till ${formatPermissionDisplayDate(date)}. The old date stays till they approve.`);
  }).catch(error=>status('Not sent to management',`${safe(student.name||student.admission)}: ${publicActionError(error)}`,true));
}
function renderApprovalBar(){
  const bar=document.getElementById('approvalBar'),words=document.getElementById('approvalText');if(!bar||!words)return;const waiting=data&&!data.financialDataUnavailable?studentsWithRequest('WAITING').length:0,refused=isInChargeLogin()&&data?studentsWithRequest('REFUSED').length:0,dates=count=>`${count} long ${count===1?'permission':'permissions'}`;
  bar.hidden=!waiting&&!refused;words.textContent=isInChargeLogin()?[waiting?`${dates(waiting)} waiting for management.`:'',refused?`${dates(refused)} not approved. Give a date within ${PERMISSION_LIMIT_DAYS} days.`:''].filter(Boolean).join(' '):`${dates(waiting)} ${waiting===1?'waits':'wait'} for your approval.`;
  if(!document.getElementById('approvalModal').hidden)renderApprovals();
}
function openApprovals(){if(isInChargeLogin()){openAnalyticsList('Long permissions',currentAccessGroup(),student=>Boolean(permissionRequestOf(student)));return;}document.getElementById('approvalModal').hidden=false;renderApprovals();}
function renderApprovals(){
  const body=document.getElementById('approvalBody'),students=studentsWithRequest('WAITING').sort((a,b)=>permissionRequestOf(a).askedAt.localeCompare(permissionRequestOf(b).askedAt));if(!students.length){body.replaceChildren(analyticsNode('p','an-empty','Nothing is waiting.'));return;}
  body.replaceChildren(...students.map(student=>{
    const request=permissionRequestOf(student),card=analyticsNode('section','approval-card'),text=analyticsNode('div'),buttons=analyticsNode('div','approval-buttons'),days=Math.round((Date.parse(request.date)-Date.parse(dayFromToday(0)))/86400000),old=effectivePermissionDate(student);
    text.append(analyticsNode('strong','',safe(student.name)),analyticsNode('span','',`${classLabel(student.className)} \u00b7 ${displayGroup(student.group)}`),analyticsNode('b','',`Asked till ${formatPermissionDisplayDate(request.date)} (${days} days)`),analyticsNode('span','',`${old?`${old<dayFromToday(0)?'Old date ended':'Date now'} ${formatPermissionDisplayDate(old)}`:'No date now'} \u00b7 Due ${money(pastDueTotal(student))}`),analyticsNode('small','',`Asked by the ${groupTitle(request.askedBy)} login, ${shortDateTime(request.askedAt)}`));
    for(const [decision,label,className] of [['APPROVE','Approve','primary-button'],['REFUSE','Do not approve','']]){const button=analyticsNode('button',className,label);button.type='button';button.onclick=()=>answerRequest(request,decision,student,buttons);buttons.append(button);}
    card.append(text,buttons);return card;}));
}
function answerRequest(request,decision,student,buttons){
  [...buttons.children].forEach(button=>{button.disabled=true;});
  callApi('decidePermissionRequest',{id:request.id,decision}).then(result=>{
    if(!result?.ok)throw new Error(result?.error||'Please try again.');keepPermissionRequest(data,{...request,status:'DONE'});queueStudentCacheWrite();renderApprovalBar();renderRows({refreshCounts:false});
    status(decision==='APPROVE'?'Approved':'Not approved',decision==='APPROVE'?`${safe(student.name)}: permission till ${formatPermissionDisplayDate(request.date)}.`:`${safe(student.name)}: the old date stays. Staff will see this.`);checkLiveNow();
  }).catch(error=>{[...buttons.children].forEach(button=>{button.disabled=false;});status('Not saved',publicActionError(error),true);checkLiveNow();});
}
// Finance: this year's fee income for management. The server sends totals only,
// added up from the same receipts and dues as the student list.
const FEE_TYPES={SCHOOL:'School fee',TUITION:'Tuition',TRANSPORT:'Transport',ANNUAL:'Annual / Sports day',ADMISSION:'Admission',BOOKS:'Books and dress',CRECHE:'Creche',EXAM:'Exam fee',OLD:'Old dues',LATE:'Late fee',OTHER:'Other fees'},PAY_MODES={CASH:'Cash',UPI:'UPI',ONLINE:'Online',BANK:'Bank',OTHER:'Others'},FINANCE_NO_CLASS='Left students';
let financeReport=null,financeStudents='ACTIVE',financeReports={},financeGroup='ALL',financeTab='OVER',financeType='SCHOOL',financeMonth='',financeCalendar='',financeRequest=0,concessionAsked=0;
function financeMoney(value){return Math.abs(value)>=100000?`${value<0?'-':''}₹${(Math.abs(value)/100000).toFixed(2)}L`:money(Math.round(value));}
function financeBig(value){return Math.abs(value)>=10000000?`₹${(value/10000000).toFixed(2)} Cr`:financeMoney(value);}
function financeAmount(value){const node=analyticsNode('span','',value?financeMoney(value):'–');node.title=money(value);return node;}
// Adds up any number of groups. Groups never share a student, so counts add too.
function financeSum(groups){
  const total={students:0,received:0,now:0,later:0,left:0,leftReceived:0,split:0,modes:{},paidMonths:{},days:{},types:{},feeMonths:{},payers:{},receipts:{},owing:0,concession:{full:0,concession:0,students:0}},add=(to,from)=>{for(const [key,value] of Object.entries(from||{})){if(typeof value==='number')to[key]=(to[key]||0)+value;else if(value&&typeof value==='object')add(to[key]||(to[key]={}),value);}};
  for(const item of groups)add(total,{...item,classes:null,others:null});return total;
}
// The groups, with the three SSC and CBSE groups together as one more line. That
// line is only to look at: it is never added to a total again.
function financeGroupLines(groups){
  const members=groupMembers(COMBINED_GROUP),mine=groups.filter(item=>members.includes(item.group));if(mine.length!==members.length||mine.length===groups.length)return groups;
  const at=Math.max(...mine.map(item=>groups.indexOf(item)))+1;return [...groups.slice(0,at),{...financeSum(mine),group:groupTitle(COMBINED_GROUP),pick:COMBINED_GROUP},...groups.slice(at)];
}
function financeGroupNote(groups){return financeGroupLines(groups).length>groups.length?[analyticsNode('p','an-foot',`${groupTitle(COMBINED_GROUP)} is SSC 1-5, SSC 6-10 and CBSE 1-10 together. It is not added again in the total.`)]:[];}
function financeRow(item){return {students:item.students,fees:item.received+item.now+item.later,received:item.received,now:item.now,later:item.later};}
function financePaid(row){const share=row.fees?row.received*100/row.fees:0,cell=analyticsNode('td','fin-paid'),bar=analyticsNode('i'),fill=analyticsNode('u');fill.style.width=`${Math.min(100,share)}%`;bar.append(fill);cell.append(bar,analyticsNode('b','',row.fees?analyticsPercent(share):'–'));return cell;}
function financeCells(row){return [row.students?row.students.toLocaleString('en-IN'):'–',financeAmount(row.fees),financeAmount(row.received),financeAmount(row.now),financeAmount(row.later),financePaid(row)];}
function financeTiles(items){const list=analyticsNode('div','fin-tiles');for(const [label,value,note,tone] of items){const tile=analyticsNode('div',tone?`is-${tone}`:''),figure=analyticsNode('b','',typeof value==='number'?financeBig(value):value);if(typeof value==='number')figure.title=money(value);tile.append(analyticsNode('span','',label),figure,analyticsNode('small','',note||''));list.append(tile);}return list;}
function financeTable(labels,rows,className=''){return analyticsTable(labels,rows,`fin-table ${className}`.trim());}
const FINANCE_COLUMNS=['Students','Fees','Received','Pending now','Due later','Paid'];
// Amounts for small places: 1.2L, 45K.
function financeShort(value){return value>=1e7?`${(value/1e7).toFixed(1)}Cr`:value>=1e5?`${(value/1e5).toFixed(1)}L`:value>=1000?`${Math.round(value/1000)}K`:value?String(Math.round(value)):'0';}
// One soft green, light to a little darker. Letters always stay dark.
function financeShade(node,depth){node.style.background=`rgba(111,196,152,${(.12+depth*.68).toFixed(2)})`;}
// The same four soft colours mean the same thing on every Finance tab.
const FINANCE_PAID=[['early','Paid in an earlier month'],['same','Paid in the same month'],['late','Paid in a later month'],['left','Not paid yet']];
function financeWhen(fee,when){return when<fee?'early':when===fee?'same':'late';}
function financeKey(items){const legend=analyticsNode('p','fin-key');for(const [key,label] of items){const item=analyticsNode('span',`is-${key}`);item.append(analyticsNode('i'),document.createTextNode(label));legend.append(item);}return legend;}
function financeStart(today){return `${Number(today.slice(0,4))-(Number(today.slice(5,7))<6?1:0)}-06`;}
function financeBack(today,days){const date=new Date(`${today}T12:00:00Z`);date.setUTCDate(date.getUTCDate()-days);return date.toISOString().slice(0,10);}
// The same date in another month; its last day when that month is shorter.
function financeLastDay(key,day){const [year,month]=key.split('-').map(Number);return `${key}-${String(Math.min(day,new Date(Date.UTC(year,month,0)).getUTCDate())).padStart(2,'0')}`;}
function financeWeekday(day){return (new Date(`${day}T12:00:00Z`).getUTCDay()+6)%7;}
const FINANCE_DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function financeDayName(day){return `${shortDayMonth(day)}, ${FINANCE_DAYS[financeWeekday(day)]}`;}
// How long after its due date the money came, and how much came by the due date.
function financeTiming(types){const sum={linked:0,onTime:0,dayRupees:0};for(const type of types)for(const [month,item] of Object.entries(type?.months||{}))if(month)for(const key of Object.keys(sum))sum[key]+=item[key]||0;return {linked:sum.linked,late:sum.linked?sum.dayRupees/sum.linked:NaN,onTime:sum.linked?sum.onTime*100/sum.linked:NaN};}
// Money of each day since June, and what it says.
function financeHabits(total,today){
  const start=financeStart(today),days=Object.entries(total.days).filter(([day,value])=>day>=start&&day<=today&&value>0),months={},week=FINANCE_DAYS.map(()=>({sum:0,days:0}));let sum=0;
  for(const [day,value] of days){sum+=value;months[day.slice(0,7)]=(months[day.slice(0,7)]||0)+value;const item=week[financeWeekday(day)];item.sum+=value;item.days++;}
  const best=list=>list.reduce((top,item)=>!top||item[1]>top[1]?item:top,null),full=Object.entries(months).filter(([month])=>month<today.slice(0,7));
  return {sum,days:days.length,perDay:days.length?sum/days.length:0,perMonth:full.length?full.reduce((all,[,value])=>all+value,0)/full.length:0,fullMonths:full.length,bestDay:best(days),bestMonth:best(Object.entries(months)),week:week.map(item=>item.days?item.sum/item.days:0)};
}
function financeFacts(title,items){const card=analyticsCard(title),list=analyticsNode('div','fin-facts');for(const [icon,label,value,note] of items){const item=analyticsNode('div'),mark=analyticsNode('i','',icon),text=analyticsNode('div');mark.setAttribute('aria-hidden','true');text.append(analyticsNode('span','',label),analyticsNode('b','',value),analyticsNode('small','',note||''));item.append(mark,text);list.append(item);}card.append(list);return card;}
function financeAverages(total,groups,all,today){
  const habits=financeHabits(total,today),timing=financeTiming(Object.values(total.types)),receipts=Object.values(total.receipts).reduce((sum,value)=>sum+value,0),row=financeRow(total),each=value=>financeMoney(Math.round(value)),busy=habits.week.indexOf(Math.max(...habits.week)),parts=[];
  const averages=[];
  if(habits.perMonth)averages.push(['📅','Received in a month',each(habits.perMonth),`Average of ${habits.fullMonths} full month${habits.fullMonths===1?'':'s'} since June`]);
  if(habits.perDay)averages.push(['☀️','Received in a day',each(habits.perDay),`Average of ${habits.days} days with money`]);
  if(receipts)averages.push(['🧾','One receipt',each(total.received/receipts),`Average of ${receipts.toLocaleString('en-IN')} receipts`]);
  if(total.students)averages.push(['🎒','Fee of one student',each((row.fees-total.leftReceived)/total.students),`${each((total.received-total.leftReceived)/total.students)} received till now`]);
  if(total.owing)averages.push(['⏳','Pending with one parent',each(total.now/total.owing),`Average of ${total.owing.toLocaleString('en-IN')} students who owe now`]);
  if(Number.isFinite(timing.late))averages.push(['🐢','Parents pay after due date',`${Math.round(timing.late)} days`,'On average. Paid on time counts as 0.']);
  if(averages.length)parts.push(financeFacts('Averages',averages));
  const facts=[];
  if(Number.isFinite(timing.onTime))facts.push(['✅','Came on time',analyticsPercent(timing.onTime),'Share of the money paid by its due date']);
  if(total.students)facts.push(['👏','Nothing pending now',`${Math.max(0,total.students-total.owing).toLocaleString('en-IN')} students`,`${analyticsPercent(Math.max(0,total.students-total.owing)*100/total.students)} of ${total.students.toLocaleString('en-IN')}`]);
  if(habits.bestDay)facts.push(['🏆','Best day',financeMoney(habits.bestDay[1]),financeDayName(habits.bestDay[0])]);
  if(habits.bestMonth)facts.push(['🚀','Best month',financeMoney(habits.bestMonth[1]),financeMonthName(habits.bestMonth[0])]);
  if(habits.week[busy])facts.push(['💰','Most money comes on',FINANCE_DAYS[busy],`${each(habits.week[busy])} on average`]);
  // Of the fees asked till now, so a group with later instalments is not behind.
  const share=item=>item.received*100/((item.received+item.now)||1),ranked=groups.filter(item=>item.received+item.now>0).map(item=>[item.group,share(item)]).sort((a,b)=>b[1]-a[1]);
  if(all&&ranked.length>1)facts.push(['🥇','Pays best',ranked[0][0],`${analyticsPercent(ranked[0][1])} paid. Lowest: ${ranked[ranked.length-1][0]}, ${analyticsPercent(ranked[ranked.length-1][1])}`]);
  if(facts.length)parts.push(financeFacts('Good to know',facts));
  return parts;
}
function financeOverview(total,groups,all,today){
  const row=financeRow(total),share=value=>row.fees?`${analyticsPercent(value*100/row.fees)} of the fees`:'',parts=[financeTiles([['Fees this year',row.fees,`${total.students.toLocaleString('en-IN')} students`],['Received',row.received,share(row.received),'green'],['Pending now',row.now,share(row.now),'red'],['Due later',row.later,share(row.later)]])],card=analyticsCard(all?'By group':'By class');
  let rows;
  if(all)rows=financeGroupLines(groups).map(item=>({name:item.group,on:Boolean(item.pick),open:()=>{financeGroup=item.pick||item.group;renderFinance();},...financeRow(item)}));
  else{
    rows=groups[0].classes.map(item=>({name:classLabel(item.name),...financeRow(item)})).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
    if(total.leftReceived)rows.push({name:`Left the school (${total.left})`,students:0,fees:total.leftReceived,received:total.leftReceived,now:0,later:0});
  }
  const table=financeTable([all?'Group':'Class',...FINANCE_COLUMNS],[...rows.map(item=>({name:item.name,on:item.on,cells:financeCells(item)})),{name:'Total',total:true,cells:financeCells(row)}]);
  if(all)[...table.querySelectorAll('tbody tr')].forEach((line,index)=>{if(!rows[index])return;const button=analyticsNode('button','',rows[index].name);button.type='button';button.onclick=rows[index].open;line.firstChild.replaceChildren(button);});
  card.append(table);if(all)card.append(...financeGroupNote(groups));if(today)parts.push(...financeAverages(total,groups,all,today));parts.push(card);return parts;
}
function financeTypes(total){return Object.keys(FEE_TYPES).filter(type=>{const item=total.types[type];return item&&item.received+item.now+item.later>0;});}
function financeFeeTypes(total){
  const card=analyticsCard('By fee type'),unknown=total.received-total.split,rows=financeTypes(total).map(type=>({name:FEE_TYPES[type],cells:financeCells(financeRow(total.types[type]))}));
  if(Math.round(unknown))rows.push({name:'Fee type not written',cells:financeCells({students:0,fees:unknown,received:unknown,now:0,later:0})});
  card.append(financeTable(['Fee type',...FINANCE_COLUMNS],[...rows,{name:'Total',total:true,cells:financeCells(financeRow(total))}]));return [card];
}
function financeMonthName(key){const [year,month]=key.split('-').map(Number);return `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][month-1]}\u00a0${year}`;}
// The due date most of the money of this month has.
function financeDueDay(groups,types,month){const days={};for(const group of groups)for(const type of types){const item=group.types[type]?.months?.[month];if(item?.dueDay)days[item.dueDay]=(days[item.dueDay]||0)+item.received+item.now+item.later;}return Object.keys(days).sort((x,y)=>days[y]-days[x])[0]||'';}
function financeShortMonth(key,start){const name=financeMonthName(key).split('\u00a0')[0];return key.slice(0,4)===start.slice(0,4)?name:`${name} ${key.slice(2,4)}`;}
function financeChips(items,chosen,pick,label){const chips=analyticsNode('div','fin-chips');chips.setAttribute('role','group');chips.setAttribute('aria-label',label);for(const [key,text,note] of items){const button=analyticsNode('button','',text);button.type='button';if(note)button.append(analyticsNode('small','',note));button.setAttribute('aria-pressed',String(key===chosen));button.onclick=()=>pick(key);chips.append(button);}return chips;}
function financeMonths(total,groups,today,again){
  const start=financeStart(today),types=financeTypes(total).filter(type=>Object.keys(total.types[type].months).filter(Boolean).length>1),chosen=financeType==='ALL'||types.includes(financeType)?financeType:types[0]||'ALL',list=chosen==='ALL'?financeTypes(total):[chosen],months={},flow={};
  for(const type of list){
    for(const [month,item] of Object.entries(total.types[type]?.months||{})){const row=months[month]||(months[month]={students:0,owing:0,received:0,now:0,later:0,linked:0,onTime:0,dayRupees:0});for(const key of Object.keys(row))row[key]+=item[key]||0;}
    for(const [month,paid] of Object.entries(total.types[type]?.flow||{}))for(const [when,value] of Object.entries(paid)){const row=flow[month]||(flow[month]={});row[when]=(row[when]||0)+value;}
  }
  // One student can have many fee types and is still one student.
  if(chosen==='ALL')for(const [month,row] of Object.entries(months)){row.students=total.feeMonths[month]?.students||0;row.owing=total.feeMonths[month]?.owing||0;}
  const name=chosen==='ALL'?'All fees':FEE_TYPES[chosen],keys=Object.keys(months).filter(key=>key&&months[key].received+months[key].now+months[key].later>0).sort(),past=keys.filter(key=>key<=today.slice(0,7)),month=keys.includes(financeMonth)?financeMonth:past[past.length-1]||keys[0]||'';
  const parts=[financeChips([...types.map(type=>[type,FEE_TYPES[type]]),['ALL','All fees']],chosen,key=>{financeType=key;again();},'Fee type')];
  if(month){
    const item=months[month],asked=item.received+item.now+item.later,due=financeDueDay(groups,list,month),came=Object.entries(flow[month]||{}).sort((x,y)=>x[0].localeCompare(y[0])),paidUp=Math.max(0,item.students-item.owing),label=financeMonthName(month),timing=financeTiming([{months:{[month]:item}}]);
    parts.push(financeChips(keys.map(key=>[key,financeShortMonth(key,start),analyticsPercent(months[key].received*100/(months[key].received+months[key].now+months[key].later))]),month,key=>{financeMonth=key;again();},'Instalment'));
    parts.push(financeTiles([[`${label} fee`,asked,due?`Due ${shortDayMonth(due)}`:''],['Received',item.received,`${analyticsPercent(item.received*100/asked)} of this fee`,'green'],['Not paid yet',item.now+item.later,item.now?`${financeMoney(item.now)} is already late`:item.later?'Not due yet':'All received','red'],['Students paid fully',paidUp.toLocaleString('en-IN'),`of ${item.students.toLocaleString('en-IN')}. ${item.owing.toLocaleString('en-IN')} still owe`]]));
    const card=analyticsCard(`When did the ${label.replace('\u00a0',' ')} fee come?`),linked=came.reduce((sum,[,value])=>sum+value,0);
    if(linked){
      const highest=Math.max(...came.map(([,value])=>value)),most=Math.max(highest,item.now+item.later),bars=analyticsNode('div','fin-bars'),top=came.find(([,value])=>value===highest);
      card.append(analyticsNode('p','fin-say',`Most of it came in ${financeMonthName(top[0]).replace('\u00a0',' ')}: ${financeMoney(top[1])}.${timing.late>=1?` Parents paid ${Math.round(timing.late)} day${Math.round(timing.late)===1?'':'s'} after the due date on average.`:''}`),financeKey(FINANCE_PAID));
      for(const [when,value] of came){const kind=financeWhen(month,when),line=analyticsNode('div',`is-${kind}`),bar=analyticsNode('i'),track=analyticsNode('span','fin-track');line.title=money(value);bar.style.width=`${Math.max(.6,value*100/most)}%`;track.append(bar);line.append(analyticsNode('span','',financeMonthName(when)),track,analyticsNode('b','',financeMoney(value)),analyticsNode('small','',`${analyticsPercent(value*100/asked)} of the fee`));bars.append(line);}
      if(item.now+item.later>0){const line=analyticsNode('div','is-left'),track=analyticsNode('span','fin-track'),bar=analyticsNode('i');bar.style.width=`${(item.now+item.later)*100/most}%`;track.append(bar);line.append(analyticsNode('span','','Not paid yet'),track,analyticsNode('b','',financeMoney(item.now+item.later)),analyticsNode('small','',`${analyticsPercent((item.now+item.later)*100/asked)} of the fee`));bars.append(line);}
      card.append(bars);if(item.received-linked>=1)card.append(analyticsNode('p','an-foot',`${financeMoney(item.received-linked)} more is marked paid, but the software does not show when.`));
    }else card.append(analyticsNode('p','an-empty','No money for this fee yet.'));
    parts.push(card);
  }
  // Every instalment against every month in which money came.
  const whens=[...new Set(Object.values(flow).flatMap(row=>Object.keys(row)))].sort(),early=whens.filter(when=>when<start),later=whens.filter(when=>when>=start),columns=[...(early.length?[['Before Jun',early]]:[]),...later.map(when=>[financeShortMonth(when,start),[when]])];
  if(keys.length&&columns.length){
    // One full bar for each month's fee: how it was paid, out of 100.
    const glance=analyticsCard(`${name}: how was each month's fee paid?`,'Each bar is the full fee of that month.'),full=analyticsNode('div','fin-bars is-stack');
    for(const key of keys){
      const row=months[key],asked=row.received+row.now+row.later,parts={early:0,same:0,late:0,left:row.now+row.later},line=analyticsNode('div'),track=analyticsNode('span','fin-track');for(const [when,amount] of Object.entries(flow[key]||{}))parts[financeWhen(key,when)]+=amount;
      const rest=asked-parts.early-parts.same-parts.late-parts.left,list=[...FINANCE_PAID.map(([kind,label])=>[kind,label,parts[kind]]),['rest','Paid, day not known',rest]];
      for(const [kind,label,amount] of list){if(amount<1)continue;const share=amount*100/asked,bar=analyticsNode('i',`is-${kind}`,share>=(window.innerWidth<760?14:5)?analyticsPercent(share):'');bar.style.width=`${share}%`;bar.title=`${label}: ${money(amount)}`;track.append(bar);}
      line.append(analyticsNode('span','',financeMonthName(key)),track,analyticsNode('b','',financeMoney(asked)),analyticsNode('small','',parts.left>=1?`${financeMoney(parts.left)} not paid`:'All paid'));full.append(line);
    }
    glance.append(financeKey(FINANCE_PAID),full);parts.push(glance);
    const grid=analyticsCard(`${name}: which month's fee came in which month?`,`Read across. Example: the ${financeMonthName(keys[0]).split('\u00a0')[0]} line shows in which months the ${financeMonthName(keys[0]).split('\u00a0')[0]} fee was paid.`),value=(key,set)=>set.reduce((sum,when)=>sum+(flow[key]?.[when]||0),0);
    grid.append(financeKey(FINANCE_PAID.slice(0,3)));
    const cell=(amount,kind)=>{const node=analyticsNode('td',`fin-heat${amount?` is-${kind}`:''}`,amount?financeShort(amount):'');if(amount)node.title=money(amount);return node;};
    const rows=keys.map(key=>({name:`${financeShortMonth(key,start)} fee`,cells:[...columns.map(([,set])=>cell(value(key,set),financeWhen(key,set.includes(key)?key:set[set.length-1]))),financeAmount(months[key].received),financeAmount(months[key].now+months[key].later)]}));
    const sum=field=>keys.reduce((all,key)=>all+months[key][field],0);rows.push({name:'Total',total:true,cells:[...columns.map(([,set])=>{const amount=keys.reduce((all,key)=>all+value(key,set),0),node=analyticsNode('span','',financeShort(amount));node.title=money(amount);return node;}),financeAmount(sum('received')),financeAmount(sum('now')+sum('later'))]});
    grid.append(financeTable(['Fee of',...columns.map(([label])=>label==='Before Jun'?label:`In ${label}`),'Received','Not paid yet'],rows,'is-grid'));parts.push(grid);
  }
  const card=analyticsCard(`${name}, month by month`,'The month in which the fee is due.'),all={students:chosen==='ALL'?0:total.types[chosen]?.students||0,received:0,now:0,later:0};
  const rows=Object.keys(months).sort((x,y)=>!x-!y||x.localeCompare(y)).map(key=>{const item=months[key];for(const field of ['received','now','later'])all[field]+=item[field];return {name:key?financeMonthName(key):'No month',cells:financeCells(financeRow(item))};});
  card.append(financeTable(['Month',...FINANCE_COLUMNS],[...rows,{name:'Total',total:true,cells:financeCells(financeRow(all))}]));parts.push(card);return parts;
}
// What the money of each month was for: older fees, that month's own fee, or later fees.
function financePurpose(total){
  const months={};for(const type of Object.values(total.types))for(const [fee,paid] of Object.entries(type.flow||{}))for(const [when,value] of Object.entries(paid)){const row=months[when]||(months[when]={old:0,same:0,ahead:0});row[fee<when?'old':fee===when?'same':'ahead']+=value;}
  return months;
}
const FINANCE_PURPOSE=[['ahead','Later months’ fees (advance)'],['same','That month’s own fee'],['old','Old dues']];
function financeCollections(total,report,again){
  const today=report.today,start=financeStart(today),now=today.slice(0,7),since=(from,to)=>Object.entries(total.days).filter(([day])=>day>=from&&day<=to).reduce((sum,[,value])=>sum+value,0),habits=financeHabits(total,today);
  const before=(()=>{const [year,month]=now.split('-').map(Number);return month===1?`${year-1}-12`:`${year}-${String(month-1).padStart(2,'0')}`;})(),mine=since(`${now}-01`,today),same=since(`${before}-01`,financeLastDay(before,Number(today.slice(8)))),change=same?Math.round((mine-same)*100/same):NaN,day=since(today,today);
  const parts=[financeTiles([['Today',day,habits.perDay?`A usual day is ${financeMoney(Math.round(habits.perDay))}`:''],['Yesterday',since(financeBack(today,1),financeBack(today,1)),financeDayName(financeBack(today,1))],['Last 7 days',since(financeBack(today,6),today),`${financeMoney(since(financeBack(today,13),financeBack(today,7)))} in the 7 days before`],['This month',mine,Number.isFinite(change)?`${change>=0?'▲':'▼'} ${Math.abs(change)}% against 1–${shortDayMonth(financeLastDay(before,Number(today.slice(8))))}`:financeMonthName(now),change<0?'red':'green']])];
  // Each month as one bar in three parts.
  const purpose=financePurpose(total),received=key=>Object.values(total.paidMonths[key]||{}).reduce((sum,value)=>sum+value,0),keys=Object.keys(total.paidMonths).filter(key=>key>=start&&key<=now).sort(),most=Math.max(1,...keys.map(received));
  if(keys.length){
    const card=analyticsCard('Each month: what was the money for?'),legend=financeKey(FINANCE_PURPOSE),bars=analyticsNode('div','fin-bars is-stack');
    for(const key of keys){
      const row=purpose[key]||{old:0,same:0,ahead:0},sum=received(key),line=analyticsNode('div'),track=analyticsNode('span','fin-track');
      for(const [part,label] of FINANCE_PURPOSE){if(row[part]<=0)continue;const bar=analyticsNode('i',`is-${part}`,row[part]*100/most>=(window.innerWidth<760?18:7)?financeShort(row[part]):'');bar.style.width=`${row[part]*100/most}%`;bar.title=`${label}: ${money(row[part])}`;track.append(bar);}
      const rest=sum-row.old-row.same-row.ahead;if(rest>=1){const bar=analyticsNode('i','is-rest');bar.style.width=`${rest*100/most}%`;bar.title=`Late fee or fee month not written: ${money(rest)}`;track.append(bar);}
      const share=sum?row.old*100/sum:0;line.append(analyticsNode('span','',financeMonthName(key)),track,analyticsNode('b','',financeMoney(sum)),analyticsNode('small','',`${analyticsPercent(share)} old dues`));bars.append(line);
    }
    card.append(legend,bars);parts.push(card);
  }
  // A calendar of one month: the darker the day, the more money came.
  const shown=keys.includes(financeCalendar)?financeCalendar:keys[keys.length-1]||now,calendar=analyticsCard('Day by day'),[year,month]=shown.split('-').map(Number),count=new Date(Date.UTC(year,month,0)).getUTCDate(),grid=analyticsNode('div','fin-calendar'),values=Array.from({length:count},(_,index)=>total.days[`${shown}-${String(index+1).padStart(2,'0')}`]||0),top=Math.max(1,...values);
  calendar.append(financeChips(keys.map(key=>[key,financeShortMonth(key,start)]),shown,key=>{financeCalendar=key;again();},'Month'));
  for(const name of FINANCE_DAYS)grid.append(analyticsNode('b','',name.slice(0,3)));for(let blank=financeWeekday(`${shown}-01`);blank>0;blank--)grid.append(analyticsNode('i'));
  values.forEach((value,index)=>{const key=`${shown}-${String(index+1).padStart(2,'0')}`,box=analyticsNode('div',key===today?'is-today':key>today?'is-ahead':''),depth=Math.sqrt(value/top);box.title=`${financeDayName(key)}: ${money(value)}`;box.append(analyticsNode('small','',String(index+1)),analyticsNode('span','',value?financeShort(value):key>today?'':'–'));if(value){financeShade(box,depth);}grid.append(box);});
  const highest=values.indexOf(Math.max(...values));calendar.append(grid);if(values[highest])calendar.append(analyticsNode('p','an-foot',`Best day: ${shortDayMonth(`${shown}-${String(highest+1).padStart(2,'0')}`)}, ${financeMoney(values[highest])}. ${values.filter(Boolean).length} days with money.`));
  const week=analyticsCard('Which day brings most money?'),chart=analyticsNode('div','an-weeks'),high=Math.max(1,...habits.week);
  habits.week.forEach((value,index)=>{const box=analyticsNode('div',value===high?'is-now':''),column=analyticsNode('span'),bar=analyticsNode('i');bar.style.height=`${Math.round(value*78/high)}%`;column.title=money(Math.round(value));column.append(analyticsNode('b','',financeShort(value)),bar);box.append(column,analyticsNode('small','',FINANCE_DAYS[index].slice(0,3)));chart.append(box);});week.append(chart,analyticsNode('p','an-foot','Average of each day since June.'));
  // Parts of the month show when to expect money.
  const halves=analyticsCard('Which part of the month?'),pieces=[[1,5],[6,10],[11,15],[16,20],[21,25],[26,31]],amounts=pieces.map(([from,to])=>Object.entries(total.days).filter(([day])=>day>=start&&Number(day.slice(8))>=from&&Number(day.slice(8))<=to).reduce((sum,[,value])=>sum+value,0)),peak=Math.max(1,...amounts),second=analyticsNode('div','an-weeks');
  amounts.forEach((value,index)=>{const box=analyticsNode('div',value===peak?'is-now':''),column=analyticsNode('span'),bar=analyticsNode('i');bar.style.height=`${Math.round(value*78/peak)}%`;column.title=money(value);column.append(analyticsNode('b','',analyticsPercent(value*100/(habits.sum||1))),bar);box.append(column,analyticsNode('small','',pieces[index].join('–')));second.append(box);});halves.append(second,analyticsNode('p','an-foot','Share of all money since June, by date.'));
  const pair=analyticsNode('div','fin-pair'),side=analyticsNode('div');side.append(week,halves);pair.append(calendar,side);parts.push(pair);
  const months={},nameFor=key=>!key||key<`${Number(start.slice(0,4))}-01`?'~':key<start?'!':key,count2={};for(const [key,modes] of Object.entries(total.paidMonths)){const row=months[nameFor(key)]||(months[nameFor(key)]={});for(const [mode,value] of Object.entries(modes))row[mode]=(row[mode]||0)+value;}
  for(const [key,value] of Object.entries(total.receipts))count2[nameFor(key)]=(count2[nameFor(key)]||0)+value;
  const modes=Object.keys(PAY_MODES).filter(mode=>total.modes[mode]),cells=(row,receipts)=>{const sum=modes.reduce((all,mode)=>all+(row[mode]||0),0);return [financeAmount(sum),receipts?receipts.toLocaleString('en-IN'):'–',financeAmount(receipts?sum/receipts:0),...modes.map(mode=>financeAmount(row[mode]||0))];},card=analyticsCard('Money received each month'),used=modes.map(mode=>[PAY_MODES[mode],total.modes[mode]*100/(total.received||1)]).sort((x,y)=>y[1]-x[1]);
  if(used.length)card.append(analyticsNode('p','fin-say',used.map(([label,share])=>`${label} ${analyticsPercent(share)}`).join(' · ')));
  card.append(financeTable(['Month','Total','Receipts','One receipt',...modes.map(mode=>PAY_MODES[mode])],[...Object.keys(months).sort().map(key=>({name:key==='~'?'Date not clear':key==='!'?'Before June':financeMonthName(key),cells:cells(months[key],count2[key])})),{name:'Total',total:true,cells:cells(total.modes,Object.values(count2).reduce((sum,value)=>sum+value,0))}],'is-money'));parts.push(card);
  return parts;
}
// Parents who paid 90% or more of the year's School fee on one day.
function financeAtOnce(groups){
  const total=financeSum(groups),all=total.atOnce;if(!all?.students)return [];
  const share=item=>item.full?`${(item.concession*100/item.full).toFixed(1)}%`:'–',card=analyticsCard('Paid the full School fee at once'),count=value=>value?value.toLocaleString('en-IN'):'–';
  card.append(analyticsNode('p','fin-say',`${all.students.toLocaleString('en-IN')} students paid 90% or more of the year’s School fee in one payment. ${all.five.toLocaleString('en-IN')} of them got about 5% concession.`));
  card.append(financeTiles([['Students',all.students.toLocaleString('en-IN'),`${analyticsPercent(all.students*100/total.students)} of all students`],['They paid',all.paid,'School fee, in one payment','green'],['Concession they got',all.concession,`${share(all)} of their School fee`,'red'],['Got about 5%',all.five.toLocaleString('en-IN'),`${all.none.toLocaleString('en-IN')} got no concession`]]));
  const line=item=>[count(item.students),financeAmount(item.paid),financeAmount(item.concession),share(item),count(item.five),count(Math.max(0,item.known-item.five-item.none)),count(item.none)],labels=['Students','They paid','Concession','Concession %','About 5%','Other %','None'],one=groups.length===1;
  const rows=one?Object.entries(all.classes).map(([name,value])=>({name:classLabel(name),cells:[count(value)]})).sort((x,y)=>x.name.localeCompare(y.name,'en',{numeric:true})):financeGroupLines(groups).filter(item=>item.atOnce?.students).map(item=>({name:item.group,on:Boolean(item.pick),cells:line(item.atOnce)}));
  card.append(financeTable([one?'Class':'Group',...(one?['Students']:labels)],[...rows,{name:'Total',total:true,cells:one?[count(all.students)]:line(all)}],one?'':'is-money'));
  const months=Object.entries(all.months).sort((x,y)=>x[0].localeCompare(y[0])),most=Math.max(...months.map(item=>item[1])),bars=analyticsNode('div','fin-bars');
  for(const [month,value] of months){const row=analyticsNode('div','is-same'),track=analyticsNode('span','fin-track'),bar=analyticsNode('i');bar.style.width=`${value*100/most}%`;track.append(bar);row.append(analyticsNode('span','',financeMonthName(month)),track,analyticsNode('b','',value.toLocaleString('en-IN')),analyticsNode('small','',value===1?'student':'students'));bars.append(row);}
  const when=analyticsCard('When did they pay at once?');when.append(bars);return [card,when];
}
function financeConcession(groups){
  const known=groups.filter(item=>item.concession?.full),missing=groups.filter(item=>!item.concession?.full).map(item=>item.group),parts=[];
  if(known.length){
    const sum=financeSum(known),total=sum.concession,one=known.length===1,labels=['Students','Full fees','Concession','After concession','Concession %','Average each'],cells=item=>[item.students?item.students.toLocaleString('en-IN'):'–',financeAmount(item.full),financeAmount(item.concession),financeAmount(item.full-item.concession),item.full&&item.concession?analyticsPercent(item.concession*100/item.full):'–',financeAmount(item.students?item.concession/item.students:0)];
    parts.push(financeTiles([['Full fees',total.full,'Before concession'],['Concession',total.concession,`${analyticsPercent(total.concession*100/total.full)} of full fees`,'red'],['After concession',total.full-total.concession,'What parents have to pay'],['Students with concession',total.students.toLocaleString('en-IN'),`${analyticsPercent(total.students*100/sum.students)} of students${total.students?`, ${financeMoney(Math.round(total.concession/total.students))} each`:''}`]]));
    const table=(title,first,rows)=>{const card=analyticsCard(title);card.append(financeTable([first,...labels],[...rows.map(item=>({name:item.name,on:item.on,cells:cells(item)})),{name:'Total',total:true,cells:cells(total)}],'is-money'));return card;};
    if(one)parts.push(table(`${known[0].group}, by class`,'Class',known[0].classes.filter(item=>item.full).map(item=>({...item,name:classLabel(item.name),students:item.withConcession||0})).sort((x,y)=>x.name.localeCompare(y.name,'en',{numeric:true}))));
    else{const card=table('By group','Group',financeGroupLines(known).map(item=>({name:item.group,on:Boolean(item.pick),...item.concession})));card.append(...financeGroupNote(known));parts.push(card);}
    parts.push(table('By fee type','Fee type',Object.keys(FEE_TYPES).filter(type=>total.types?.[type]?.full).map(type=>({name:FEE_TYPES[type],...total.types[type]}))));
    const none=known.filter(item=>!item.concession.concession).map(item=>item.group);if(none.length)parts.push(analyticsNode('p','an-foot',`${none.join(', ')}: no concession is written in the software.`));
  }
  parts.push(...financeAtOnce(groups));
  if(missing.length)parts.push(analyticsNode('p',known.length?'an-foot':'an-empty',`${missing.join(', ')}: the concession is being read from SchoolKnot. It shows here in about a minute.`));
  return parts;
}
function renderFinance(){
  const body=document.getElementById('financeBody'),report=financeReport;if(!body||!report)return;
  const again=()=>{const top=body.scrollTop;renderFinance();body.scrollTop=top;},known=report.groups.filter(item=>item.group!==FINANCE_NO_CLASS),noClass=report.groups.find(item=>item.group===FINANCE_NO_CLASS),one=known.find(item=>item.group===financeGroup),joined=financeGroup===COMBINED_GROUP?known.filter(item=>groupMembers(COMBINED_GROUP).includes(item.group)):[],groups=one?[one]:joined.length?joined:known,total=financeSum(groups),dash=analyticsNode('div','an-dash'),bar=analyticsNode('div','an-bar'),menu=analyticsNode('div','an-tabs'),pick=analyticsNode('select','an-pick');
  menu.setAttribute('role','tablist');for(const [key,label] of [['OVER','Overview'],['MONTHS','Instalments'],['MONEY','Money received'],['TYPES','Fee types'],['LESS','Concession']]){const button=analyticsNode('button','',label);button.type='button';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(key===financeTab));button.onclick=()=>{financeTab=key;renderFinance();body.scrollTop=0;};menu.append(button);}
  pick.setAttribute('aria-label','Choose school group');for(const [value,label] of [['ALL','All groups'],...known.map(item=>[item.group,item.group]),[COMBINED_GROUP,groupTitle(COMBINED_GROUP)]]){const option=analyticsNode('option','',label);option.value=value;pick.append(option);}pick.value=one?one.group:joined.length?COMBINED_GROUP:'ALL';pick.onchange=()=>{financeGroup=pick.value;renderFinance();body.scrollTop=0;};
  const who=analyticsNode('div','an-tabs fin-who'),side=analyticsNode('div','fin-side');who.setAttribute('role','group');who.setAttribute('aria-label','Which students');for(const [key,label] of [['ACTIVE','Active'],['ALL','All']]){const button=analyticsNode('button','',label);button.type='button';button.title=key==='ACTIVE'?'Students who study here now':'Also students who left this year';button.setAttribute('aria-pressed',String(key===financeStudents));button.onclick=()=>{if(financeStudents===key)return;financeStudents=key;financeReport=financeReports[key]||null;openFinance();};who.append(button);}side.append(who,pick);bar.append(menu,side);
  dash.append(bar,...(financeTab==='TYPES'?financeFeeTypes(total):financeTab==='MONTHS'?financeMonths(total,groups,report.today,again):financeTab==='MONEY'?financeCollections(total,report,again):financeTab==='LESS'?financeConcession(groups):financeOverview(total,groups,groups.length>1,report.today)));
  const leftOut=groups.reduce((sum,item)=>sum+Number(item.leftOut?.received||0),0),leftCount=groups.reduce((sum,item)=>sum+Number(item.leftOut?.students||0),0);if(leftOut)dash.append(analyticsNode('p','an-foot',`Only students who study here now. ${financeMoney(leftOut)} from ${leftCount.toLocaleString('en-IN')} students who left is not added. Press All to add it.`));
  if(!one&&!joined.length&&noClass?.received&&['OVER','MONEY'].includes(financeTab))dash.append(analyticsNode('p','fin-note',`Not added above: ${financeMoney(noClass.received)} entered in SchoolKnot without a class or fee type.`));
  if(report.missing?.length)dash.append(analyticsNode('p','fin-note',`Not added: ${report.missing.join(', ')} could not be read now.`));
  if(report.asOf)dash.append(analyticsNode('p','an-foot',`Figures of ${shortDateTime(report.asOf)}. 1L = ₹1,00,000.`));
  body.replaceChildren(dash);const on=menu.querySelector('[aria-selected=true]');if(on)menu.scrollLeft=Math.max(0,on.offsetLeft-60);
}
async function openFinance(){
  if(!sessionToken||isInChargeLogin())return;const modal=document.getElementById('financeModal'),body=document.getElementById('financeBody'),request=++financeRequest;
  modal.hidden=false;if(financeReport)renderFinance();else body.replaceChildren(analyticsNode('p','an-loading','Adding up the fees…'));const who=financeStudents;
  try{const result=await callApi('finance',{students:who});if(request!==financeRequest||!sessionToken)return;if(!result.ok)throw new Error(result.error||'The figures could not be opened.');financeReport=financeReports[who]=result.data;renderFinance();refreshConcessions(request);}
  catch(error){const message=safe(error.message||'The figures could not be opened.');if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}if(request!==financeRequest)return;if(financeReport)body.prepend(analyticsNode('p','analytics-refresh-status is-warning','Newer figures could not be opened. These are the last figures.'));else body.replaceChildren(analyticsNode('p','analytics-error',`${message} Close this and open Finance again.`));}
}
// Concessions are read again from SchoolKnot twice a day, after the page is open.
async function refreshConcessions(request){
  if(Date.now()-Date.parse(financeReport?.concessionsAt||0)<432e5||Date.now()-concessionAsked<6e5)return;concessionAsked=Date.now();
  try{const read=await callApi('financeConcessions');if(!read.ok||!read.data?.refreshed||!sessionToken)return;const who=financeStudents,result=await callApi('finance',{students:who});if(result.ok&&request===financeRequest&&sessionToken){const body=document.getElementById('financeBody'),top=body.scrollTop;financeReports={};financeReport=financeReports[who]=result.data;renderFinance();body.scrollTop=top;}}catch(ignored){/* The last concession figures stay. */}
}
function closeFinance(){financeRequest++;document.getElementById('financeModal').hidden=true;}
function actionImageBlob(rows,title){
  const width=1200,scale=2,margin=42,contentWidth=width-margin*2,canvas=document.createElement('canvas'),measure=canvas.getContext('2d');
  const actionOrder=['SEND','STOP','STOP TILL PRAYER','NO PERMISSION','PERMISSION SLIPS','CARDS TO ISSUE','CARDS ISSUED','NO DUE'],grouped=new Map(actionOrder.map(action=>[action,new Map()]));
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
    const title=`FEE ACTION LIST - ${new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).toUpperCase()}`;
    const rows=filteredStudents.map(student=>{const tier=studentTier(student),noCard=noCardWorkflowGroup(student.group),action=noCard&&['SEND','STOP'].includes(tier)?'NO PERMISSION':noCard&&tier!=='PERMISSION_SLIP'?'NO DUE':tier==='SEND'?'SEND':tier==='STOP'?(stopTillPrayer(student)?'STOP TILL PRAYER':'STOP'):tier==='PERMISSION_SLIP'?'PERMISSION SLIPS':tier==='CARD_ISSUED'?'CARDS ISSUED':'CARDS TO ISSUE';return {name:safe(student.name).trim(),dueSince:oldestDueMonth(student),action};}).filter(row=>row.name);
    if(!rows.length){status('No students in this list','Change the filters to include students first.');return;}
    const blob=await actionImageBlob(rows,title);url=URL.createObjectURL(blob);const fileName=`${title.replace(/[\\/:*?"<>|]/g,'-')}.png`;
    if(viewer&&!viewer.closed){viewer.document.open();viewer.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>*{box-sizing:border-box}html,body{margin:0;min-height:100%;font:14px Arial,sans-serif;color:#14243c;background:#eaf0f6}.bar{position:sticky;top:0;z-index:1;min-height:48px;padding:7px 10px;background:#0d2d4d;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px}.bar strong{font-size:12px;line-height:1.2}.bar a{padding:8px 11px;border-radius:6px;background:#fff;color:#0d2d4d;text-decoration:none;font-weight:bold;font-size:12px;white-space:nowrap}.preview{padding:12px;overflow:auto}img{display:block;width:100%;height:auto;max-width:1200px;margin:0 auto;background:#fff;box-shadow:0 2px 10px #102b4720}</style></head><body><header class="bar"><strong>${escapeHtml(title)} - ${rows.length} students</strong><a href="${url}" download="${escapeHtml(fileName)}">SAVE IMAGE</a></header><main class="preview"><img src="${url}" alt="Compact fee action list grouped by status and oldest due month"></main></body></html>`);viewer.document.close();viewer.opener=null;status('Image opened',`${rows.length} filtered students - grouped by action and due month.`);}
    else{const link=document.createElement('a');link.href=url;link.download=fileName;document.body.append(link);link.click();link.remove();status('Image downloaded','The compact action list was saved as a PNG image.');}
    window.setTimeout(()=>URL.revokeObjectURL(url),10*60*1000);
  }catch(error){if(viewer&&!viewer.closed)viewer.close();if(url)URL.revokeObjectURL(url);status('Could not open image',safe(error.message||'Try again after the list loads.'),true);}
  finally{button.textContent='OPEN IMAGE';button.disabled=!filteredStudents.length;}
}function escapeHtml(value){return safe(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}

function restorePaymentRefreshButton(){const button=document.getElementById('update');if(button){button.disabled=false;button.textContent='↻';}}
function reconcileTimedOutPaymentDeltaStart(error){return callApi('status').then(result=>{const state=result.data||{};if(result.ok&&state.paymentDelta&&['queued','running'].includes(state.status)){loginPaymentDeltaInFlight=true;loginPaymentDeltaWarning='';beginPolling();return true;}return false;}).catch(()=>false).then(started=>{if(started)return;loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();loginPaymentDeltaWarning='Could not check for recent payments. Your saved figures remain available. Tap refresh to try again.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();});}
// After a failed payment check, wait before trying again automatically. The
// refresh button still works at once. This prevents a failed check, a reload and
// another check from repeating forever.
let paymentCheckFailedAt=0;
// Kakatiya and Sri Gayatri payments come straight from the KTS software. The
// server reads it at most once a minute, however many people sign in.
let ktsSyncInFlight=false,ktsSyncStartedAt=0;
function refreshKtsFees({manual=false,popup=false}={}){
  const group=currentAccessGroup(),own=KTS_SCHOOLS.includes(group);
  if(!sessionToken||(!own&&group!=='All Groups'))return false;
  if(ktsSyncInFlight||(!manual&&Date.now()-ktsSyncStartedAt<60000))return own;
  const token=sessionToken;ktsSyncInFlight=true;ktsSyncStartedAt=Date.now();if(own)loginPaymentDeltaInFlight=true;
  callApi('ktsSync').then(result=>{
    if(!result?.ok)throw new Error(result?.error||'The school fees could not be checked.');
    if(token!==sessionToken)return;
    const state=result.data||{},failed=Array.isArray(state.failed)&&state.failed.length>0;
    if(data){data.ktsFeesTill={...data.ktsFeesTill,...state.ktsFeesTill};cacheCurrentData();document.getElementById('lastUpdated').textContent=lastVerifiedDataLabel(data);}
    if(own)loginPaymentDeltaInFlight=false;
    if(failed)throw new Error('The school fees could not be checked.');
    loginPaymentDeltaWarning='';refreshInchargeFreshnessNotice();
    if(own||popup){restorePaymentRefreshButton();finishUpdatePopup('Payments are up to date',state.changed?'The new figures are opening.':'No new payments since the last check.');}
    if(state.changed){if(own)loginStatsAwaitingDashboard=true;dashboardVersionVerificationAfterPayment=true;if(loginDashboardLoadsInFlight>0)paymentDashboardRefreshPending=true;else loadData();}
    else if(own){loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();}
  }).catch(error=>{
    console.warn(`[Edunidhi ${APP_BUILD}] school fee check failed`,error);if(token!==sessionToken)return;
    if(own){loginPaymentDeltaInFlight=false;restorePaymentRefreshButton();loginPaymentDeltaWarning='Could not check for new payments yet. Tap refresh to try again. Your saved figures are still available.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();}
    else if(popup){restorePaymentRefreshButton();finishUpdatePopup('Could not check now','Your saved list is safe. Please try again in a few minutes.');}
  }).finally(()=>{ktsSyncInFlight=false;});
  return own;
}
function startLoginPaymentDelta({manual=false}={}){if(!manual&&Date.now()-paymentCheckFailedAt<10*60*1000)return;if(refreshKtsFees({manual}))return;if((dashboardVersionVerificationAfterPayment&&!manual)||!sessionToken||loginPaymentDeltaStarted||loginPaymentDeltaInFlight||pollTimer||loginRefreshInProgress)return;loginPaymentDeltaStarted=true;loginPaymentDeltaInFlight=true;if(manual)if(isInChargeLogin())refreshInchargeFreshnessNotice();else status('Checking recent payments','Checking payments since the last update.');callApi('paymentDelta').then(result=>{const state=result.data||{};if(!result.ok)throw new Error(result.error||'Recent payment check could not start.');if(state.accepted||(state.busy&&state.paymentDelta===true)){loginPaymentDeltaBusyRetries=0;paymentCheckRequest=state.requestId||'';paymentCheckAskedAt=performance.now();beginPolling();return;}if(state.busy){loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;if(state.requestId){/* The full read is running and brings the new payments too: follow it to its end. */loginPaymentDeltaBusyRetries=0;if(updatePopupTimer)setUpdatePopupText('Full update is running','It takes about 5 minutes. New payments will show by themselves.');beginPolling();return;}if(loginPaymentDeltaBusyRetries<6){loginPaymentDeltaBusyRetries++;clearTimeout(loginPaymentDeltaTimer);loginPaymentDeltaTimer=setTimeout(()=>{loginPaymentDeltaTimer=null;startLoginPaymentDelta({manual});},Math.min(30000,4000*loginPaymentDeltaBusyRetries));return;}restorePaymentRefreshButton();loginPaymentDeltaWarning='Payments are still being updated. Tap refresh again shortly.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();return;}throw new Error(state.message||'Recent payment check could not start.');}).catch(error=>{if(String(error?.message||'').toLowerCase().includes('taking longer')){reconcileTimedOutPaymentDeltaStart();return;}loginPaymentDeltaInFlight=false;loginPaymentDeltaStarted=false;restorePaymentRefreshButton();loginPaymentDeltaWarning='Could not check for new payments yet. Tap refresh to try again. Your saved figures are still available.';loginStatsPaymentCheckDone=true;finishLoginStatsPreviewIfReady();showLoginPaymentDeltaWarning();});}

// While the page draws, each answer about a student is worked out once and
// reused. Nothing is kept after the drawing ends, so a save is never hidden.
let drawDepth=0,drawAnswers=new Map();
function oncePerDrawing(work){return function(student){if(!drawDepth||arguments.length!==1||!student||typeof student!=='object')return work.apply(this,arguments);let answers=drawAnswers.get(work);if(!answers)drawAnswers.set(work,answers=new Map());if(answers.has(student))return answers.get(student);const answer=work(student);answers.set(student,answer);return answer;};}
function asOneDrawing(work){return function(){drawDepth++;try{return work.apply(this,arguments);}finally{if(!--drawDepth)drawAnswers=new Map();}};}
function listOncePerDrawing(work){return function(){if(!drawDepth)return work();if(!drawAnswers.has(work))drawAnswers.set(work,work());return drawAnswers.get(work).slice();};}
// Action rules: bulk permission, tolerance and the stop to send action are
// three pages of one window.
const RULE_PAGES=[['BULK','Bulk permission','bulkPermissionModal'],['TOLERANCE','Tolerance','toleranceModal'],['SEND','Stop to send action','stopToSendModal']];
function openActionRules(page='BULK'){
  if(!data||currentAccessGroup()!=='All Groups')return;for(const item of RULE_PAGES)document.getElementById(item[2]).hidden=true;
  if(page==='TOLERANCE')setIdCardTolerance();else if(page==='SEND')openStopToSend();else openBulkPermission();
}
function buildRuleTabs(){
  for(const [page,,modal] of RULE_PAGES){const tabs=analyticsNode('div','an-tabs rule-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Action rules');
    for(const [key,label] of RULE_PAGES){const button=analyticsNode('button','',label);button.type='button';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(key===page));button.onclick=()=>{if(key!==page)openActionRules(key);};tabs.append(button);}
    document.querySelector(`#${modal} .dialog-head`).after(tabs);}
}

// Read me: what each thing is for, in the words of the person who signed in.
const READ_COMMON={
  refresh:['↻ button','Brings the newest payments and the marks of other staff. The page also does this by itself.'],
  issue:['Cards to issue','Students whose fees are fine. Give the ID card and mark it issued.'],
  collect:['Cards to collect back','Students whose dues are more than the allowed amount. Take the card back and mark it.'],
  slips:['Slips to issue','Students who have a date to pay. Give the slip so that they can come to school.'],
  action:['Action list','Students who have dues and no date. For each, choose STOP, SEND or One day. STOP TILL PRAYER: the date ended in the last two school days. A new date takes the student out.'],
  messages:['Parent messages today','Parents to message today: the date ended, ends today, ends tomorrow, or was just given. After the message, write the diary.'],
  messagesOnly:['Parent messages today','Parents to message today: the date ended, ends today, ends tomorrow, or was just given.'],
  simple:['No due, Permission given, No permission','Every student is in one of these three. No permission is the list to call first.'],
  numbers:['Small numbers on the cards','Press a number to see only those students.'],
  date:['Permission Till','Press it to give the parent a date to pay. More than 30 days goes to management first.'],
  month:['Month slider','Shows only the students who owe for that month.'],
  search:['Search','Finds a student by name, roll number, phone or bus.'],
  ledger:['Ledger','All fees and payments of one student. Use it when a parent asks about the dues.'],
  whatsapp:['Father and Mother','Three buttons for each parent: Call, SMS and WhatsApp. The message is ready to send. A parent who has paid is never asked.'],
  share:['Share sign on a card','Sends the list of names to your staff group.'],
  facts:['Did you know?','How many paid yesterday, how many today, and how many must still pay today.'],
  analytics:['Payment analytics','How your group is paying, week by week, beside the other groups.'],
  idle:['Sign off','The page closes by itself after 30 minutes without use. Your marks are safe.']
};
const READ_SCHOOL={
  students:['Students','The work of the day: whom to call, whom to message, who has a date.'],
  receipts:['Receipts','Every receipt made. Print one again, or find one.'],
  collect:['Collect fee','Press any empty place in the row of the student. The receipt is made at once.'],
  payLink:['Online link','Sends the parent the link to pay from home. The parent needs the mobile number saved with us.'],
  online:['Online payments','Money parents paid online. Check it in Easebuzz, then press Make receipt.'],
  reports:['Reports','Collection by day, class and way of payment.'],
  cash:['Cash accounts','All cash except fees: money given to Mr. Joshi, spending, and other money that came. Choose the type and fill in one form. Count the cash every evening.'],
  cashGayatri:['Cash accounts','Money received that is not fees, and money spent. Press New entry, choose the type, and save.'],
  handover:['Online money','The Accounts Dept looks at the bank and confirms it. The handover to Mr. Joshi is then written by itself.'],
  link:['Link money','The Accounts Dept looks at the bank and confirms it.']
};
function readMeItems(group){
  const c=READ_COMMON,s=READ_SCHOOL;
  if(group===ACCOUNTS_LOGIN)return ['You say which money has reached the bank.',[
    ['Kakatiya online fees','Fees paid by UPI, card or bank. Find each one in the bank account, tick it, and press Money received.'],
    ['Kakatiya link fees','Fees paid through the online link. Same work.'],
    ['Sri Gayatri link fees','Same work. No handover is written for this school.'],
    ['Money received','For Kakatiya this also writes the handover to Mr. Joshi, dated today. Nobody has to write it again.'],
    ['Not received','Press it when the money is not in the bank, and write why. It stays in the list till the money comes.'],
    ['Confirmed','Everything you confirmed. If you made a mistake, press Put back and confirm it again.'],
    ['Check these','A receipt was changed after you confirmed it. Tell management.'],
    ['↻ button','Brings the newest receipts.'],c.idle]];
  if(group==='All Groups')return ['You see all schools, and only you can change the rules.',[
    ['Group box at the top','Choose one group, or all.'],
    ['Finance','How much came, how much is still to come, and concessions. Active students only, unless you choose All.'],
    c.analytics.map((text,at)=>at?'Which days, weeks and groups pay well, and which are slow.':text),
    ['Action rules','Three pages. Bulk permission: one date for many students. Tolerance: the small due that is allowed. Stop to send action: move many students from STOP to SEND.'],
    ['Accounts Dept','What the Accounts Dept has confirmed and what is still waiting. You can look; only they confirm.'],
    ['Audit log','Who signed in, when, and how long each login worked.'],
    ['Long permissions','Staff may give 30 days. More than that waits for your yes or no in the yellow line at the top.'],
    ['Appreciation','One good point about each group every day. Tick and share with staff.'],
    c.issue,c.collect,c.slips,c.action,c.messages,c.numbers,c.ledger,c.whatsapp,
    ['Kakatiya and Sri Gayatri','Choose the school at the top. Its receipts, online payments, cash accounts and reports open here.'],c.refresh,c.idle]];
  if(group==='Kakatiya School')return ['You follow up fees, collect them, and keep the cash accounts.',[s.students,c.issue,c.collect,c.slips,c.action,c.messages,c.numbers,c.date,s.collect,s.payLink,s.receipts,s.online,s.cash,s.handover,s.reports,c.ledger,c.whatsapp,c.facts,c.refresh,c.idle]];
  if(group==='Sri Gayatri School')return ['You follow up fees, collect them, and keep the cash accounts.',[s.students,c.simple,c.messagesOnly,c.numbers,c.date,s.collect,s.payLink,s.receipts,s.online,s.cashGayatri,s.link,s.reports,c.ledger,c.whatsapp,c.facts,c.refresh,c.idle]];
  if(noCardWorkflowGroup(group))return ['You call and message parents till the fees are paid.',[c.simple,c.messagesOnly,c.numbers,c.date,c.month,c.search,c.ledger,c.whatsapp,c.share,c.facts,c.analytics,c.refresh,c.idle]];
  return ['You follow up fees: cards, slips, calls and messages.',[c.action,c.messages,c.collect,c.slips,c.issue,c.numbers,c.date,c.month,c.search,c.ledger,c.whatsapp,c.share,c.facts,c.analytics,c.refresh,c.idle]];
}
function openReadMe(){
  const group=signedGroup(),[start,items]=readMeItems(group),list=analyticsNode('dl','read-list');
  document.getElementById('readMeFor').textContent=group==='All Groups'?'Management':group===ACCOUNTS_LOGIN?'Accounts Dept':groupTitle(group);
  for(const [name,text] of items){const line=analyticsNode('div');line.append(analyticsNode('dt','',name),analyticsNode('dd','',text));list.append(line);}
  document.getElementById('readMeBody').replaceChildren(analyticsNode('p','read-start',start),list);document.getElementById('readMeModal').hidden=false;
}

// Accounts Dept: says which money has reached the bank. For Kakatiya the server
// writes the handover to Mr. Joshi in the same step. Management sees the same
// list without the buttons.
const MONEY_PARTS=[
  ['K_ONLINE','Kakatiya online fees',0,item=>item.kind!=='LINK'],
  ['K_LINK','Kakatiya link fees',0,item=>item.kind==='LINK'],
  ['G_LINK','Sri Gayatri link fees',1,()=>true],
  ['DONE','Confirmed',-1,()=>false]
];
let moneyWork={lists:null,part:'K_ONLINE',ticked:new Set(),busy:false,said:'',bad:false,press:'',pressFor:'',shown:10,ask:null};
function openDesk(token,expiresAt){
  deskToken=token;sessionStorage.setItem('edunidhi_desk',JSON.stringify({token,expiresAt}));scheduleSessionLock(expiresAt);keepSignedIn();
  pinDigits='';renderPin();document.getElementById('pinError').textContent='';document.getElementById('pinOverlay').hidden=true;
  document.body.classList.add('desk-open');document.getElementById('moneyDesk').hidden=false;moneyWork={...moneyWork,lists:null,part:'K_ONLINE',ticked:new Set(),said:'',shown:10};loadMoney();
}
function resumeDesk(){
  let saved=null;try{saved=JSON.parse(sessionStorage.getItem('edunidhi_desk')||'null');}catch{}if(!saved?.token)return false;
  const at=savedActiveAt();if(!(saved.expiresAt>Date.now())||Date.now()-at>=IDLE_END){deskToken=saved.token;closeDesk(IDLE_MESSAGE);return true;}
  openDesk(saved.token,saved.expiresAt);return true;
}
function closeDesk(message=''){
  countTimeSpent();const token=deskToken,spent=timeSpentToSend()[0];callApi('logout',{...(spent?.payload||{}),token}).then(result=>{if(result?.spentSaved)spent?.saved();}).catch(()=>{});
  deskToken='';sessionStorage.removeItem('edunidhi_desk');clearTimeout(sessionTimer);sessionTimer=null;clearInterval(idleClock);idleClock=null;
  document.querySelectorAll('.modal').forEach(modal=>{modal.hidden=true;});document.getElementById('moneyDesk').hidden=true;document.body.classList.remove('desk-open');
  moneyWork={...moneyWork,lists:null,ticked:new Set(),busy:false,said:'',ask:null};document.getElementById('moneyDeskBody').replaceChildren();document.getElementById('moneyBody').replaceChildren();
  loginSubmitting=false;pinDigits='';renderPin();document.getElementById('pinError').textContent=message;document.getElementById('pinOverlay').hidden=false;
}
function openMoney(){moneyWork={...moneyWork,lists:null,part:'K_ONLINE',ticked:new Set(),said:'',shown:10};document.getElementById('moneyModal').hidden=false;loadMoney();}
function moneyCall(action,params={}){return callApi(action,{token:signedToken(),...params}).then(result=>{if(!result?.ok)throw new Error(result?.error||'The school accounts did not answer. Please try again.');return result.data;});}
function moneySay(text='',bad=false){moneyWork.said=text;moneyWork.bad=bad;}
function loadMoney(){
  if(moneyWork.busy)return;const token=signedToken();moneyWork.busy=true;moneySay('');renderMoney();
  moneyCall('moneyList').then(lists=>{if(token!==signedToken())return;moneyWork.lists=lists;keepTicks();},error=>{if(token===signedToken())moneySay(error.message,true);}).finally(()=>{if(token!==signedToken())return;moneyWork.busy=false;renderMoney();});
}
function moneyItems(part=moneyWork.part){const item=MONEY_PARTS.find(row=>row[0]===part),list=moneyWork.lists?.[item[2]];return list?list.open.filter(item[3]):[];}
// Money that waits for a tick. A changed receipt is shown apart; it cannot be ticked.
function moneyWaiting(part){return moneyItems(part).filter(item=>item.state!=='CHANGED');}
function moneyTotal(items){return Math.round(items.reduce((sum,item)=>sum+Number(item.amount||0),0)*100)/100;}
function keepTicks(){const here=new Set(moneyWork.part==='DONE'?[]:moneyWaiting().map(item=>item.id));moneyWork.ticked=new Set([...moneyWork.ticked].filter(id=>here.has(id)));}
function moneyCount(count){return `${count} ${count===1?'fee':'fees'}`;}
function moneyDay(value){const day=String(value||'').slice(0,10);return day===indiaTodayKey()?'Today':shortDayMonth(day);}
function moneyWhen(value){const date=new Date(value);return Number.isFinite(date.getTime())?`${shortDayMonth(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(date))}, ${spentClock(date.getTime())}`:'';}
function moneyTicksChanged(){moneySay('');renderMoney();}
function moneyRow(item,canAct){
  const row=analyticsNode('div',`money-row${moneyWork.ticked.has(item.id)?' is-on':''}${item.state==='MISSING'?' is-missing':''}`),label=analyticsNode('label'),who=analyticsNode('span','money-who'),amount=analyticsNode('b','money-amount',money(item.amount));
  who.append(analyticsNode('strong','',`${safe(item.name)}${item.cls?` · ${safe(item.cls)}`:''}`),analyticsNode('small','',[item.kind==='OTHER'?`Not a fee · ${safe(item.receiptNo)}`:`Receipt ${safe(item.receiptNo)}`,item.ref?`Ref. ${safe(item.ref)}`:''].filter(Boolean).join(' · ')));
  if(item.state==='MISSING')who.append(analyticsNode('em','',`Not received${item.said?`: ${safe(item.said)}`:''}`));
  if(canAct){const tick=document.createElement('input');tick.type='checkbox';tick.checked=moneyWork.ticked.has(item.id);tick.disabled=moneyWork.busy;tick.onchange=()=>{if(tick.checked)moneyWork.ticked.add(item.id);else moneyWork.ticked.delete(item.id);moneyTicksChanged();};label.append(tick);}
  label.append(who,amount);row.append(label);
  if(canAct){const button=analyticsNode('button','',item.state==='MISSING'?'Remove note':'Not received');button.type='button';button.disabled=moneyWork.busy;button.onclick=()=>item.state==='MISSING'?saveMissing(item,'',true):askMissing(item);row.append(button);}
  return row;
}
function renderMoney(){
  const root=document.getElementById(deskToken?'moneyDeskBody':'moneyBody'),canAct=Boolean(deskToken),lists=moneyWork.lists,top=root.scrollTop,parts=[];
  document.getElementById('moneyRefresh').disabled=moneyWork.busy;
  if(!lists){root.replaceChildren(analyticsNode('p',`money-said${moneyWork.bad?' is-bad':''}`,moneyWork.said||'Opening the list…'));if(moneyWork.bad){const again=analyticsNode('button','primary-button','Try again');again.type='button';again.onclick=loadMoney;root.append(again);}return;}
  const cards=analyticsNode('div','money-cards');
  for(const [key,title,at] of MONEY_PARTS){const card=analyticsNode('button',`money-card is-${key.toLowerCase()}`),items=at<0?[]:moneyWaiting(key),count=at<0?lists.reduce((sum,list)=>sum+list.doneCount,0):items.length,amount=at<0?lists.reduce((sum,list)=>sum+list.doneAmount,0):moneyTotal(items);
    card.type='button';card.setAttribute('aria-pressed',String(key===moneyWork.part));card.append(analyticsNode('span','',title),analyticsNode('b','',money(amount)),analyticsNode('small','',at<0?moneyCount(count):count?`${moneyCount(count)} to check`:'All checked'));
    card.onclick=()=>{if(moneyWork.busy)return;moneyWork.part=key;moneyWork.ticked=new Set();moneyWork.shown=10;moneySay('');renderMoney();};cards.append(card);}
  parts.push(cards);if(moneyWork.said)parts.push(analyticsNode('p',`money-said${moneyWork.bad?' is-bad':''}`,moneyWork.said));
  const changed=lists.flatMap(list=>list.open.filter(item=>item.state==='CHANGED'));
  if(changed.length){const box=analyticsNode('section','money-check');box.append(analyticsNode('h3','','Check these'),analyticsNode('p','','These receipts were changed after the money was confirmed. Tell management.'));for(const item of changed)box.append(analyticsNode('p','',`${safe(item.name)} · Receipt ${safe(item.receiptNo)}: confirmed ${money(item.confirmed)}, now ${item.off?'cancelled':money(item.amount)}`));parts.push(box);}
  if(moneyWork.part==='DONE')parts.push(...doneMoney(lists,canAct));else parts.push(...openMoneyDays(lists,canAct));
  root.replaceChildren(...parts);root.scrollTop=top;
}
function openMoneyDays(lists,canAct){
  const at=MONEY_PARTS.find(row=>row[0]===moneyWork.part)[2],items=moneyWaiting(),list=lists[at],act=canAct&&list.firstOk,parts=[];
  if(!list.firstOk)parts.push(analyticsNode('p','money-said is-bad','The old receipts of this school were changed. Management must look at them first; nothing can be confirmed till then.'));
  if(!items.length){parts.push(analyticsNode('p','money-empty','Nothing is waiting. All money here is confirmed.'));return parts;}
  // Money marked Not received is ticked one by one only, never with the whole list.
  const easy=items.filter(item=>item.state!=='MISSING'),allOn=easy.length>0&&easy.every(item=>moneyWork.ticked.has(item.id));
  if(act){const line=analyticsNode('div','money-how'),all=analyticsNode('button','',allOn?'Clear all':'Choose all');all.type='button';all.disabled=moneyWork.busy||!easy.length;all.onclick=()=>{moneyWork.ticked=allOn?new Set():new Set(easy.map(item=>item.id));moneyTicksChanged();};line.append(analyticsNode('p','','Look in the bank account. Tick what has come.'),all);parts.push(line);}
  const days=new Map();for(const item of items){const day=String(item.date).slice(0,10);if(!days.has(day))days.set(day,[]);days.get(day).push(item);}
  for(const [day,rows] of days){const box=analyticsNode('section','money-day'),free=rows.filter(item=>item.state!=='MISSING'),head=analyticsNode(act&&free.length?'label':'div','money-day-head'),on=rows.filter(item=>moneyWork.ticked.has(item.id)).length;
    if(act&&free.length){const tick=document.createElement('input'),full=free.every(item=>moneyWork.ticked.has(item.id));tick.type='checkbox';tick.checked=full;tick.indeterminate=on>0&&!full;tick.disabled=moneyWork.busy;tick.onchange=()=>{for(const item of free)if(tick.checked)moneyWork.ticked.add(item.id);else moneyWork.ticked.delete(item.id);moneyTicksChanged();};head.append(tick);}
    head.append(analyticsNode('strong','',moneyDay(day)),analyticsNode('span','',`${moneyCount(rows.length)} · ${money(moneyTotal(rows))}`));box.append(head,...rows.map(item=>moneyRow(item,act)));parts.push(box);}
  if(act){const chosen=items.filter(item=>moneyWork.ticked.has(item.id)),foot=analyticsNode('div','money-foot'),button=analyticsNode('button','primary-button',moneyWork.busy?'Please wait…':chosen.length?`Money received: ${moneyCount(chosen.length)}, ${money(moneyTotal(chosen))}`:'Tick the money that has come');button.type='button';button.disabled=moneyWork.busy||!chosen.length;button.onclick=()=>askReceived(chosen);foot.append(button);parts.push(foot);}
  return parts;
}
function doneMoney(lists,canAct){
  const batches=new Map();lists.forEach((list,at)=>{for(const item of list.done){const key=`${at}|${item.batch}`;if(!batches.has(key))batches.set(key,{at,batch:item.batch,when:item.at,voucherNo:item.voucherNo,items:[]});batches.get(key).items.push(item);}});
  const all=[...batches.values()].sort((a,b)=>String(b.when).localeCompare(String(a.when)));if(!all.length)return [analyticsNode('p','money-empty','Nothing is confirmed yet.')];
  const parts=all.slice(0,moneyWork.shown).map(batch=>{const box=document.createElement('details'),head=document.createElement('summary'),old=/^HND-/.test(batch.batch);box.className='money-batch';
    head.append(analyticsNode('strong','',`${batch.at?'Sri Gayatri':'Kakatiya'} · ${money(moneyTotal(batch.items))}`),analyticsNode('small','',[moneyCount(batch.items.length),moneyWhen(batch.when),batch.voucherNo?`Handover to Mr. Joshi ${safe(batch.voucherNo)}`:''].filter(Boolean).join(' · ')));box.append(head,...batch.items.map(item=>moneyRow(item,false)));
    if(canAct&&!old){const button=analyticsNode('button','money-back','Put back');button.type='button';button.disabled=moneyWork.busy;button.onclick=()=>askPutBack(batch);box.append(button);}return box;});
  if(all.length>moneyWork.shown){const more=analyticsNode('button','money-more',`Show ${Math.min(10,all.length-moneyWork.shown)} more`);more.type='button';more.onclick=()=>{moneyWork.shown+=10;renderMoney();};parts.push(more);}
  return parts;
}
function moneyAsk(title,text,yes,action,withNote=false){
  moneyWork.ask=action;document.getElementById('moneyAskTitle').textContent=title;document.getElementById('moneyAskText').textContent=text;const note=document.getElementById('moneyAskNote'),button=document.getElementById('moneyAskYes');note.value='';note.parentElement.hidden=!withNote;button.textContent=yes;
  document.getElementById('moneyAskModal').hidden=false;(withNote?note:button).focus();
}
function closeMoneyAsk(){moneyWork.ask=null;document.getElementById('moneyAskModal').hidden=true;}
function answerMoneyAsk(event){event.preventDefault();const action=moneyWork.ask,note=document.getElementById('moneyAskNote').value.trim();closeMoneyAsk();action?.(note);}
function saveMoney(at,action,params,done){
  if(moneyWork.busy||!deskToken)return;const token=deskToken;moneyWork.busy=true;moneySay('Saving…');renderMoney();
  moneyCall(action,{schoolId:at?'SRI_GAYATRI':'KAKATIYA',...params}).then(answer=>{if(token!==deskToken)return;moneyWork.lists[at]=answer.list;keepTicks();moneySay(done(answer));},error=>{if(token!==deskToken)return;moneySay(error.message,true);
    // The answer may be lost though the money is saved: look before anyone presses again.
    const said=error.message;return moneyCall('moneyList').then(lists=>{if(token!==deskToken)return;moneyWork.lists=lists;const saved=action==='moneyConfirm'&&lists[at].done.some(item=>item.batch===params.press);keepTicks();moneySay(saved?done({}):said,!saved);},()=>{});
  }).finally(()=>{if(token!==deskToken)return;moneyWork.busy=false;renderMoney();});
}
function askReceived(items){
  const at=MONEY_PARTS.find(row=>row[0]===moneyWork.part)[2],total=moneyTotal(items),ids=items.map(item=>item.id);
  moneyAsk(`${money(total)} is in the bank?`,at?`${moneyCount(items.length)}.`:`${moneyCount(items.length)}. It will also be written as handed over to Mr. Joshi.`,'Yes, received',()=>{
    // The same choice pressed again keeps its number, so the server saves it once.
    const pressFor=ids.slice().sort().join('|');if(moneyWork.pressFor!==pressFor){moneyWork.pressFor=pressFor;moneyWork.press=crypto.randomUUID();}
    saveMoney(at,'moneyConfirm',{ids:JSON.stringify(ids),total:String(total),press:moneyWork.press},answer=>{moneyWork.pressFor='';return `Saved: ${money(total)} received.${answer.voucherNo?` Handover to Mr. Joshi ${safe(answer.voucherNo)} is written.`:''}`;});
  });
}
function askMissing(item){moneyAsk('Money is not in the bank?',`${safe(item.name)}, ${money(item.amount)}. It stays in this list till the money comes.`,'Save',note=>saveMissing(item,note,false),true);}
function saveMissing(item,note,clear){const at=MONEY_PARTS.find(row=>row[0]===moneyWork.part)[2];moneyWork.ticked.delete(item.id);saveMoney(at,'moneyMissing',{id:item.id,note,...(clear?{clear:'yes'}:{})},()=>clear?'The note is removed.':'Saved as not received.');}
function askPutBack(batch){moneyAsk('Put this money back?',`${money(moneyTotal(batch.items))} goes back to the list to check.${batch.voucherNo?` Handover ${safe(batch.voucherNo)} is cancelled.`:''}`,'Put back',()=>saveMoney(batch.at,'moneyPutBack',{batch:batch.batch},()=>'It is back in the list.'));}

allStudents=listOncePerDrawing(allStudents);
latestRecordedPermissionDate=oncePerDrawing(latestRecordedPermissionDate);effectivePermissionDate=oncePerDrawing(effectivePermissionDate);permissionGivenTodayEvent=oncePerDrawing(permissionGivenTodayEvent);permissionGivenToday=oncePerDrawing(permissionGivenToday);oneDayPermissionActive=oncePerDrawing(oneDayPermissionActive);cardToCollectBackEligible=oncePerDrawing(cardToCollectBackEligible);permissionSlipPopulationEligible=oncePerDrawing(permissionSlipPopulationEligible);inchargeActionNeeded=oncePerDrawing(inchargeActionNeeded);actionDecision=oncePerDrawing(actionDecision);parentMessageTask=oncePerDrawing(parentMessageTask);todayWorkCategory=oncePerDrawing(todayWorkCategory);latestPayment=oncePerDrawing(latestPayment);studentToleranceFor=oncePerDrawing(studentToleranceFor);
renderRows=asOneDrawing(renderRows);renderPermissionActions=asOneDrawing(renderPermissionActions);refreshFilterCounts=asOneDrawing(refreshFilterCounts);renderData=asOneDrawing(renderData);selectTodayWork=asOneDrawing(selectTodayWork);selectManagementGroup=asOneDrawing(selectManagementGroup);

buildPinKeypad();buildRuleTabs();acceptLogin();startApiWarmup();
