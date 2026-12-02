const SCRIPT_URL='https://script.google.com/macros/s/AKfycbwzt8V5g_oJgalUD0Ol7bvWeBhU_j-1IbsbZvefoyrP56IeL_kIk-nqhJRdjCzn4i8CMg/exec';
let data=null,pollTimer=null,requestTimer=null,authTimer=null,sessionToken='',pinDigits='',authChallenge='',callbackNumber=0,pollInFlight=false;
window.__edunidhiJsonp=window.__edunidhiJsonp||{};

const COLUMN_DEFS=[
  ['sno','S.NO'],['student','Student Details'],['className','Class'],['actualSchoolFees','Actual School Fees'],['discount','Discount'],
  ['committedSchoolFees','Committed School Fees'],['oldFees','Old Fees'],['transportFees','Transport Fees'],['netPayable','Net Payable'],
  ['totalPaid','Total Paid'],['lastPaid','Last Paid'],['totalDue','Total Due'],['payableTillDate','Payable till date'],['dueTillDate','Due till date'],
  ['permissionDate','Permission To Be Given Till Date'],['feeHealth','Fee Health & Action'],['actions','Actions']
];
const DEFAULT_COLUMNS=['student','className','totalPaid','lastPaid','payableTillDate','dueTillDate','permissionDate','actions'];
const COLUMN_STORAGE_KEY='edunidhi_visible_columns_v2';
let visibleColumns=DEFAULT_COLUMNS.slice(),sortState={key:'dueTillDate',descending:true},filteredStudents=[],monthGroupFilter='ALL';
function loadVisibleColumns(){try{const saved=JSON.parse(localStorage.getItem(COLUMN_STORAGE_KEY)||'null');return Array.isArray(saved)?saved.filter(key=>COLUMN_DEFS.some(col=>col[0]===key)):DEFAULT_COLUMNS.slice();}catch(e){return DEFAULT_COLUMNS.slice();}}

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(value||0));
const safe=value=>String(value==null?'':value);

function status(label,detail,error=false){
  document.getElementById('statusText').textContent=label;
  document.getElementById('statusDetail').textContent=detail||'';
  document.getElementById('statusPill').classList.toggle('error',error);
  document.getElementById('errorText').textContent=error?detail||'There was a problem.':'';
}

function callApi(action,extraParams={}){
  return new Promise((resolve,reject)=>{
    const number=++callbackNumber,callbackName=`cb${number}`,callbackPath=`__edunidhiJsonp.${callbackName}`;
    const script=document.createElement('script');let settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);delete window.__edunidhiJsonp[callbackName];script.remove();error?reject(error):resolve(value);};
    window.__edunidhiJsonp[callbackName]=result=>finish(null,result);
    script.referrerPolicy='no-referrer';
    script.onerror=()=>finish(new Error('Private data service did not respond.'));
    const query=new URLSearchParams({api:action,callback:callbackPath,token:sessionToken,...extraParams,_:String(Date.now())});
    script.src=`${SCRIPT_URL}?${query.toString()}`;
    const timer=setTimeout(()=>finish(new Error('The Google Sheet is taking longer than usual to respond.')),90000);
    document.head.append(script);
  });
}

function renderPin(){
  const root=document.getElementById('pinDots');root.replaceChildren();
  for(let i=0;i<4;i++){const dot=document.createElement('span');dot.className='pin-dot'+(i===pinDigits.length?' active':'');dot.textContent=i<pinDigits.length?'●':'';root.append(dot);}
}

function buildPinKeypad(){
  const root=document.getElementById('pinKeypad');
  [1,2,3,4,5,6,7,8,9,'Clear',0,'⌫'].forEach(value=>{
    const button=document.createElement('button');button.type='button';button.textContent=String(value);
    if(value==='Clear'||value==='⌫')button.className='subtle';
    button.onclick=()=>{if(value==='Clear')pinDigits='';else if(value==='⌫')pinDigits=pinDigits.slice(0,-1);else if(pinDigits.length<4)pinDigits+=String(value);renderPin();};
    root.append(button);
  });
  renderPin();
}

function unlockWebsite(){
  if(pinDigits.length!==4){document.getElementById('pinError').textContent='Enter all four digits.';return;}
  document.getElementById('unlock').disabled=true;
  document.getElementById('pinError').textContent='Checking passcode securely…';
  authChallenge=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  document.getElementById('loginPin').value=pinDigits;
  document.getElementById('loginChallenge').value=authChallenge;
  document.getElementById('pinForm').submit();
  clearTimeout(authTimer);authTimer=setTimeout(()=>{if(authChallenge){authChallenge='';document.getElementById('unlock').disabled=false;document.getElementById('pinError').textContent='Sign-in took too long. Please try again.';}},20000);
}

function receiveAuthResult(event){
  let host='';try{host=new URL(event.origin).hostname.toLowerCase();}catch(e){return;}
  if(host!=='script.google.com'&&host!=='script.googleusercontent.com'&&!host.endsWith('.script.googleusercontent.com'))return;
  const result=event.data;
  if(!result||result.type!=='edunidhi-auth-result'||!authChallenge||result.challenge!==authChallenge)return;
  authChallenge='';clearTimeout(authTimer);document.getElementById('loginPin').value='';document.getElementById('loginChallenge').value='';
  if(!result.ok){pinDigits='';renderPin();document.getElementById('pinError').textContent=safe(result.error||'That passcode was not accepted.');document.getElementById('unlock').disabled=false;return;}
  sessionToken=safe(result.token);sessionStorage.setItem('edunidhi_session',sessionToken);pinDigits='';renderPin();document.getElementById('pinError').textContent='';document.getElementById('pinOverlay').hidden=true;loadData();
}
window.addEventListener('message',receiveAuthResult);

function lockWebsite(message=''){
  sessionStorage.removeItem('edunidhi_session');sessionStorage.removeItem('edunidhi_saved_data');sessionToken='';data=null;pinDigits='';renderPin();
  document.getElementById('pinOverlay').hidden=false;document.getElementById('pinError').textContent=message;
  document.getElementById('unlock').disabled=false;document.getElementById('update').disabled=true;
  clearInterval(pollTimer);pollTimer=null;
}

function loadData(){
  if(!data){
    try{
      const cached=JSON.parse(sessionStorage.getItem('edunidhi_saved_data')||'null');
      if(cached&&cached.data){data=cached.data;renderData();document.getElementById('lastUpdated').textContent=data.lastSuccess?new Date(data.lastSuccess).toLocaleString():'Not updated yet';status('Showing saved data','Checking Google Sheets for the latest saved balances.');}
    }catch(e){sessionStorage.removeItem('edunidhi_saved_data');}
  }
  status(data?'Refreshing saved balances':'Loading saved balances','Reading the latest Google Sheet data…');
  callApi('data').then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not read saved dues.');
    data=result.data;try{sessionStorage.setItem('edunidhi_saved_data',JSON.stringify({savedAt:Date.now(),data}));}catch(e){}renderData();
    status('Connected to Google Sheets','Private student data loaded.');
    document.getElementById('lastUpdated').textContent=data.lastSuccess?new Date(data.lastSuccess).toLocaleString():'Not updated yet';
    document.getElementById('statusDetail').textContent=data.lastSuccess?`Synced ${new Date(data.lastSuccess).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}`:'Not synced yet';
    document.getElementById('update').disabled=false;
  }).catch(error=>{
    if(data){document.getElementById('update').disabled=false;status('Showing saved data','Could not refresh the saved Sheet data: '+safe(error.message),true);return;}
    handleApiError(error);
  });
}

function startUpdate(){
  if(!sessionToken){lockWebsite();return;}
  document.getElementById('update').disabled=true;status('Starting update','SchoolKnot will be read once and checked before saving.');
  callApi('update').then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not start the update.');
    const state=result.data||{};
    if(state.accepted){status('Update started','Reading SchoolKnot and checking the totals.');beginPolling();}
    else if(state.busy){status('Update already running',safe(state.message));beginPolling();}
    else{document.getElementById('update').disabled=false;status('Update could not start',safe(state.message),true);}
  }).catch(handleApiError);
}

function beginPolling(){
  if(pollTimer)return;
  pollStatus();pollTimer=setInterval(pollStatus,4000);
}

function pollStatus(){
  if(pollInFlight)return;pollInFlight=true;
  callApi('status').then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not check update status.');
    const state=result.data||{};const labels={queued:'Update queued',running:'Reading SchoolKnot',updating_sheet:'Updating Google Sheet',success:'Update successful',failed:'Update failed',idle:'Connected'};
    status(labels[state.status]||'Update in progress',safe(state.message));
    if(state.lastSuccess)document.getElementById('lastUpdated').textContent=new Date(state.lastSuccess).toLocaleString();
    if(['success','failed','idle'].includes(state.status)){
      clearInterval(pollTimer);pollTimer=null;document.getElementById('update').disabled=false;
      if(state.status==='success')loadData();
      if(state.status==='failed')status('Update failed',safe(state.message),true);
    }
  }).catch(handleApiError).finally(()=>{pollInFlight=false;});
}

function handleApiError(error){
  const message=safe(error&&error.message||'The private data service did not respond.');
  if(message.toLowerCase().includes('session expired')){lockWebsite(message);return;}
  clearInterval(pollTimer);pollTimer=null;document.getElementById('update').disabled=false;
  status(data?'Showing saved data':'Could not load saved data',data?`The last saved balances remain visible. ${message}`:message,true);
  if(!data)document.getElementById('studentRows').innerHTML='<tr><td colspan="8" class="empty">'+escapeHtml(message)+'</td></tr>';
}

function acceptLogin(){
  const fragment=new URLSearchParams(location.hash.slice(1));
  const returnedToken=fragment.get('session');
  const authError=fragment.get('auth_error');
  if(returnedToken){sessionStorage.setItem('edunidhi_session',returnedToken);history.replaceState(null,'',location.pathname+location.search);}
  if(authError){history.replaceState(null,'',location.pathname+location.search);document.getElementById('pinError').textContent=authError;}
  sessionToken=sessionStorage.getItem('edunidhi_session')||'';
  if(sessionToken){document.getElementById('pinOverlay').hidden=true;loadData();}
  else{status('Passcode required','Enter the passcode to open the finance data.');}
}

const MONTH_ORDER=['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL','MAY'];
const MONTH_LABELS={JUN:'JUNE',JUL:'JULY',AUG:'AUGUST',SEP:'SEPTEMBER',SEPT:'SEPTEMBER',OCT:'OCTOBER',NOV:'NOVEMBER',DEC:'DECEMBER',JAN:'JANUARY',FEB:'FEBRUARY',MAR:'MARCH',APR:'APRIL'};
function componentMonth(label){const value=safe(label).trim().toUpperCase();if(MONTH_ORDER.includes(value))return value;return MONTH_LABELS[value]||'';}
function parseDate(value){const text=safe(value).trim();if(!text)return null;let match=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);if(match)return new Date(Number(match[1]),Number(match[2])-1,Number(match[3]),12);match=text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);if(match)return new Date(Number(match[3]),Number(match[2])-1,Number(match[1]),12);const parsed=new Date(text);return Number.isNaN(parsed.getTime())?null:parsed;}
function monthFromDate(value){const date=parseDate(value);return date?['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][date.getMonth()]:componentMonth(value);}
function dueMonth(item){const scheduled=monthFromDate(item.dueDate||item.due_date||item.dueMonth||item.due_month);if(scheduled)return scheduled;const text=safe(item.label||item.installment).toUpperCase(),matches=text.match(/\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T(?:EMBER)?)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\b/g);return matches?.length?componentMonth(matches[matches.length-1]):componentMonth(text);}
function displayGroup(value){const name=safe(value).replace(/[\u2013\u2014]/g,'-').trim();return name.toUpperCase().startsWith('CBSE')?'CBSE 1-10':name;}
const SCHOOL_GROUPS=['SSC KG','SSC 1-5','SSC 6-10','CBSE 1-10','EUROKIDS'];
function allStudents(){return (data.groupNames||[]).flatMap(name=>data.groups[name]||[]);}
function paymentCountsAsPaid(entry){const status=safe(entry.status).toLowerCase(),cheque=safe(entry.chequeStatus).toLowerCase();return Number(entry.amount)>0&&!entry.cancellation&&!/(cancel|void|revers|reject|refund)/.test(status)&&!/(bounce|return|reject)/.test(cheque);}
function studentPayments(student){return (student.ledger||[]).filter(paymentCountsAsPaid);}
function latestPayment(student){return studentPayments(student).slice().sort((a,b)=>(parseDate(b.date)?.getTime()||0)-(parseDate(a.date)?.getTime()||0))[0]||null;}
function totalPaid(student){return studentPayments(student).reduce((sum,item)=>sum+Number(item.amount||0),0);}
function studentTolerance(){return Number(data?.idCardToleranceCents||0)/100;}
function permissionIsActive(student){const expiry=parseDate(student.permissionDate);if(!expiry)return false;const today=new Date();today.setHours(0,0,0,0);expiry.setHours(0,0,0,0);return expiry>=today;}
// ID Card eligibility is based on the student's full remaining SchoolKnot
// balance, including future installments. The separate Due till date column
// continues to show only SchoolKnot's Past Due report amount.
function studentTier(student){if(Number(student.total||0)<=studentTolerance())return 'ID_CARD';if(permissionIsActive(student))return 'PERMISSION_SLIP';return 'ACTION_REQUIRED';}
function monthAmounts(student){const result={};(student.components||[]).forEach(item=>{const key=dueMonth(item);if(key)result[key]=(result[key]||0)+Number(item.amount||0);});return result;}
function installmentAmounts(student){const result={};(student.components||[]).forEach(item=>{const label=safe(item.installment||item.label),match=label.match(/\binst(?:allment|alment)?\s*[-#:]?\s*(\d+)\b/i);if(match){const key=`INSTALLMENT ${Number(match[1])}`;result[key]=(result[key]||0)+Number(item.amount||0);}});return result;}
function academicYearStart(students=allStudents()){return Number(String(students.find(student=>student.academicYear)?.academicYear||'').match(/\d{4}/)?.[0]||new Date().getFullYear());}
function monthYear(key,students=allStudents()){const index=MONTH_ORDER.indexOf(key),year=academicYearStart(students)+(index>=7?1:0);return `${key[0]+key.slice(1).toLowerCase()} ${year}`;}
function hasEarlierDue(student,key){const index=MONTH_ORDER.indexOf(key),amounts=monthAmounts(student);if(MONTH_ORDER.slice(0,index).some(month=>Number(amounts[month]||0)>0))return true;return (student.components||[]).some(item=>Number(item.amount)>0&&!dueMonth(item));}
function monthExclusive(student,key){return Number(monthAmounts(student)[key]||0)>0&&!hasEarlierDue(student,key);}
function renderFeeTiers(){const select=document.getElementById('feeStatus'),old=select.value,students=allStudents(),count=tier=>students.filter(student=>studentTier(student)===tier).length;select.replaceChildren(new Option(`All Tiers (${students.length})`,'ALL'));select.add(new Option(`ID Card (${count('ID_CARD')})`,'ID_CARD'));select.add(new Option(`Permission Slip (${count('PERMISSION_SLIP')})`,'PERMISSION_SLIP'));select.add(new Option(`Action Required (${count('ACTION_REQUIRED')})`,'ACTION_REQUIRED'));select.value=[...select.options].some(option=>option.value===old)?old:'ALL';}
function renderColumnMenu(){const menu=document.getElementById('columnMenu');if(!menu)return;menu.replaceChildren();const head=document.createElement('div');head.className='column-menu-head';head.innerHTML='<span>Column Visibility</span><span><button type="button" onclick="selectAllColumns()">All</button> | <button type="button" onclick="resetColumns()">Reset</button></span>';menu.append(head);COLUMN_DEFS.forEach(([key,label])=>{const row=document.createElement('label');row.className='column-option';const name=document.createElement('span');name.textContent=label;const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=visibleColumns.includes(key);checkbox.onchange=()=>toggleColumn(key);row.append(name,checkbox);menu.append(row);});}
function renderHeaders(){const head=document.querySelector('#tableHeaders tr');if(!head)return;head.replaceChildren();COLUMN_DEFS.filter(([key])=>visibleColumns.includes(key)).forEach(([key,label])=>{const th=document.createElement('th');th.className='sortable';th.dataset.key=key;th.textContent=label;if(sortState.key===key)th.textContent+=sortState.descending?' ↓':' ↑';th.onclick=()=>sortBy(key);head.append(th);});}
function toggleColumnMenu(){const menu=document.getElementById('columnMenu'),button=document.getElementById('columnMenuButton');menu.hidden=!menu.hidden;button.setAttribute('aria-expanded',String(!menu.hidden));}
function saveVisibleColumns(){try{localStorage.setItem(COLUMN_STORAGE_KEY,JSON.stringify(visibleColumns));}catch(e){}}
function toggleColumn(key){visibleColumns=visibleColumns.includes(key)?visibleColumns.filter(item=>item!==key):[...visibleColumns,key];saveVisibleColumns();renderColumnMenu();renderHeaders();renderRows();}
function selectAllColumns(){visibleColumns=COLUMN_DEFS.map(([key])=>key);saveVisibleColumns();renderColumnMenu();renderHeaders();renderRows();}
function resetColumns(){visibleColumns=DEFAULT_COLUMNS.slice();saveVisibleColumns();renderColumnMenu();renderHeaders();renderRows();}
function sortBy(key){if(sortState.key===key)sortState.descending=!sortState.descending;else{sortState.key=key;sortState.descending=true;}renderHeaders();renderRows();}
function payableTillDate(student){return Number(student.dueTillDate||0)+totalPaid(student);}
function sortableValue(student,key){const last=latestPayment(student);const available={sno:student.rollNo||student.admission,student:student.name,className:student.className,totalPaid:totalPaid(student),lastPaid:last?parseDate(last.date)?.getTime()||0:0,totalDue:Number(student.total||0),payableTillDate:payableTillDate(student),dueTillDate:Number(student.dueTillDate||0),permissionDate:parseDate(student.permissionDate)?.getTime()||0,feeHealth:studentTier(student)};return available[key]??'';}
function exportVisibleCsv(){const rows=[visibleColumns.map(key=>COLUMN_DEFS.find(item=>item[0]===key)?.[1]||key)];filteredStudents.forEach((student,index)=>rows.push(visibleColumns.map(key=>csvValue(student,key,index+1))));const csv='\ufeff'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`Edunidhi_Student_Ledger_${new Date().toISOString().slice(0,10)}.csv`;link.click();URL.revokeObjectURL(url);}
function csvValue(student,key,index){const last=latestPayment(student);const values={sno:index,student:`${student.name} (#${student.admission})${student.rollNo?` Roll ${student.rollNo}`:''}`,className:student.className,totalPaid:totalPaid(student),lastPaid:last?`${last.amount} (${last.date})`:'',totalDue:student.total,payableTillDate:payableTillDate(student),dueTillDate:student.dueTillDate,permissionDate:student.permissionDate||'',feeHealth:studentTier(student),actions:''};return values[key]??'';}
function renderData(){
  const oldMonth=document.getElementById('monthFilter').value;
  renderStats();renderMonths();renderFeeTiers();renderColumnMenu();renderHeaders();updateToleranceButton();
  const month=document.getElementById('monthFilter');if(oldMonth!=='All'&&[...month.options].some(option=>option.value===oldMonth))month.value=oldMonth;
  const notices=[];if((data.groupCounts||{}).Unmapped)notices.push(`${data.groupCounts.Unmapped} class labels need grouping`);
  const unknownMonthComponents=allStudents().flatMap(student=>student.components||[]).filter(item=>Number(item.amount)>0&&!dueMonth(item)).length;if(unknownMonthComponents)notices.push(`${unknownMonthComponents} outstanding fee components have no due date or month in SchoolKnot data. Their amounts remain visible as undated dues and are not assigned to a guessed month.`);
  document.getElementById('notice').hidden=!notices.length;document.getElementById('notice').textContent=notices.join(' | ');
  renderRows();document.getElementById('update').disabled=false;
}
function renderStats(){
  if(!data)return;const select=document.getElementById('groupFilter'),old=select.value,students=allStudents();select.replaceChildren(new Option(`All Groups (${data.totalStudents||students.length})`,'All'));
  SCHOOL_GROUPS.forEach(name=>{const count=students.filter(student=>displayGroup(student.group)===name).length;select.add(new Option(`${name} (${count})`,name));});
  select.value=[...select.options].some(option=>option.value===old)?old:'All';
}
function renderMonths(){
  if(!data)return;const select=document.getElementById('monthFilter'),old=select.value,students=allStudents();
  select.replaceChildren(new Option(`All Months (${students.length})`,'All'));
  MONTH_ORDER.forEach(key=>{const total=students.filter(student=>Number(monthAmounts(student)[key]||0)>0).length,exclusive=students.filter(student=>monthExclusive(student,key)).length;select.add(new Option(`${monthYear(key,students)} (${exclusive}/${total})`,key));});
  if(old!=='All'&&[...select.options].some(option=>option.value===old))select.value=old;
  else{const available=MONTH_ORDER.filter(key=>students.some(student=>Number(monthAmounts(student)[key]||0)>0));select.value=available.length?available[available.length-1]:'All';}
}
function renderSummary(){
  const students=allStudents(),selected=document.getElementById('monthFilter').value;
  document.getElementById('showAll').textContent=`Show All Students (${data.totalStudents||students.length})`;
  if(selected==='All'){
    document.getElementById('monthBadge').textContent='OUTSTANDING DUES';
    document.getElementById('summaryText').textContent=`Showing ${students.length} students with outstanding SchoolKnot dues (Total Dues: ${money(students.reduce((sum,student)=>sum+Number(student.total||0),0))})`;
    document.getElementById('onlyMonthPill').hidden=true;document.getElementById('otherMonthPill').hidden=true;return;
  }
  const cohort=students.filter(student=>Number(monthAmounts(student)[selected]||0)>0),only=cohort.filter(student=>monthExclusive(student,selected)),other=cohort.filter(student=>!only.includes(student));
  const amount=student=>Number(monthAmounts(student)[selected]||0),onlyTotal=only.reduce((sum,student)=>sum+amount(student),0),otherTotal=other.reduce((sum,student)=>sum+amount(student),0),allTotal=cohort.reduce((sum,student)=>sum+amount(student),0),label=monthYear(selected,students);
  document.getElementById('monthBadge').textContent=`${selected} BIFURCATION`;
  document.getElementById('summaryText').textContent=`Showing ${filteredStudents.length} of ${cohort.length} student names in ${label} (Total Dues: ${money(allTotal)})`;
  document.getElementById('onlyMonthCount').textContent=`${only.length} students of only ${label}:`;document.getElementById('onlyMonthTotal').textContent=money(onlyTotal);
  document.getElementById('otherMonthCount').textContent=`${other.length} from previous / unclassified dues + ${label}:`;document.getElementById('otherMonthTotal').textContent=money(otherTotal);
  document.getElementById('onlyMonthPill').classList.toggle('selected',monthGroupFilter==='ONLY');document.getElementById('otherMonthPill').classList.toggle('selected',monthGroupFilter==='OTHER');
  document.getElementById('onlyMonthPill').hidden=false;document.getElementById('otherMonthPill').hidden=false;
}
function monthChanged(){monthGroupFilter='ALL';renderRows();}
function toggleBifurcationGroup(group){monthGroupFilter=monthGroupFilter===group?'ALL':group;renderRows();}
function toIsoDate(value){const date=parseDate(value);if(!date)return '';return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function savePermissionDate(student,input){const date=input.value;input.disabled=true;status('Saving permission date',safe(student.name));callApi('savePermission',{admission:safe(student.admission),date}).then(result=>{if(!result.ok)throw new Error(result.error||'Could not save the permission date.');student.permissionDate=result.data.permissionDate;status('Permission date saved',date?`Valid through ${date}.`:'Permission date cleared.');renderFeeTiers();renderRows();}).catch(error=>{input.disabled=false;handleApiError(error);});}
function setIdCardTolerance(){const current=studentTolerance(),answer=window.prompt('ID Card tolerance in rupees. A student qualifies only when the full remaining fee balance is at or below this amount. Enter 0 to require a zero balance.',String(current));if(answer===null)return;const value=Number(answer.trim());if(!Number.isFinite(value)||value<0||value>1000000){window.alert('Enter a valid amount from ₹0 to ₹10,00,000.');return;}const cents=Math.round(value*100);callApi('saveTolerance',{cents:String(cents)}).then(result=>{if(!result.ok)throw new Error(result.error||'Could not save the tolerance.');data.idCardToleranceCents=cents;renderFeeTiers();renderRows();updateToleranceButton();status('Tolerance saved',`ID Card eligibility is full balance at or below ₹${value.toLocaleString('en-IN')}.`);}).catch(handleApiError);}
function updateToleranceButton(){const button=document.getElementById('toleranceButton');if(button)button.textContent=`Tolerance ${money(studentTolerance())}`;}
function clearFilters(){document.getElementById('search').value='';document.getElementById('feeStatus').value='ALL';document.getElementById('groupFilter').value='All';document.getElementById('monthFilter').value='All';monthGroupFilter='ALL';renderRows();}
function renderRows(){
  if(!data)return;const body=document.getElementById('studentRows');body.replaceChildren();renderHeaders();
  const query=document.getElementById('search').value.trim().toLocaleLowerCase(),group=document.getElementById('groupFilter').value,feeStatus=document.getElementById('feeStatus').value,month=document.getElementById('monthFilter').value;
  filteredStudents=allStudents().filter(student=>{
    if(group!=='All'&&displayGroup(student.group)!==group)return false;
    const due=Number(student.dueTillDate||0);
    if(feeStatus!=='ALL'&&studentTier(student)!==feeStatus)return false;
    if(month!=='All'&&!Number(monthAmounts(student)[month]||0))return false;
    if(monthGroupFilter==='ONLY'&&!monthExclusive(student,month))return false;
    if(monthGroupFilter==='OTHER'&&(!Number(monthAmounts(student)[month]||0)||monthExclusive(student,month)))return false;
    const payments=studentPayments(student);
    return !query||`${student.name} ${student.admission} ${student.rollNo||''} ${student.className} ${displayGroup(student.group)} ${student.phone||''}`.toLocaleLowerCase().includes(query);
  });
  filteredStudents.sort((a,b)=>{const av=sortableValue(a,sortState.key),bv=sortableValue(b,sortState.key);let comparison=typeof av==='number'&&typeof bv==='number'?av-bv:String(av).localeCompare(String(bv),'en',{numeric:true});return sortState.descending?-comparison:comparison;});
  renderSummary();
  if(!filteredStudents.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=visibleColumns.length||1;td.className='empty';td.textContent=query?'No students match your search.':'No students match these filters.';tr.append(td);body.append(tr);return;}
  filteredStudents.forEach((student,index)=>{const tr=document.createElement('tr');visibleColumns.forEach(key=>tr.append(createCell(key,student,index+1)));body.append(tr);});
}
function createCell(key,student,serial){
  const td=document.createElement('td'),paid=totalPaid(student),last=latestPayment(student),dash='\u2014';td.dataset.key=key;
  if(key==='sno'){td.className='serial-cell';td.textContent=String(serial);}
  else if(key==='student'){const name=document.createElement('div'),meta=document.createElement('div'),dues=document.createElement('div');name.className='student-name';name.textContent=safe(student.name);meta.className='student-meta';meta.innerHTML='#'+escapeHtml(safe(student.admission))+(student.rollNo?' &nbsp;('+escapeHtml(safe(student.rollNo))+')':'')+' &nbsp;&middot;&nbsp; '+escapeHtml(displayGroup(student.group))+(student.phone?' &nbsp;&middot;&nbsp; <span class="contact">'+escapeHtml(safe(student.phone))+'</span>':'');dues.className='dues-line';const amounts=monthAmounts(student),instalments=installmentAmounts(student),parts=[...Object.entries(instalments).map(([label,amount])=>label+': '+money(amount)),...MONTH_ORDER.filter(month=>amounts[month]).map(month=>month.toUpperCase()+': '+money(amounts[month]))],undated=(student.components||[]).filter(item=>Number(item.amount)>0&&!dueMonth(item)).reduce((sum,item)=>sum+Number(item.amount||0),0);if(undated)parts.push('UNDATED SCHOOLKNOT DUES: '+money(undated));dues.textContent='Dues: '+(parts.length?parts.join(' · '):'None');td.append(name,meta,dues);}
  else if(key==='className'){td.className='class-name';td.textContent=safe(student.className);}
  else if(['actualSchoolFees','discount','committedSchoolFees','oldFees','transportFees','netPayable'].includes(key)){td.className='money-cell unavailable-cell';td.textContent=dash;td.title='This value is not included in the connected SchoolKnot due report.';}
  else if(key==='totalPaid'){td.className='money-cell';td.textContent=money(paid);}
  else if(key==='lastPaid'){td.className='last-paid';if(last){const amount=document.createElement('strong'),date=document.createElement('small');amount.textContent=money(last.amount);date.textContent=safe(last.date);td.append(amount,date);}else td.textContent=dash;}
  else if(key==='totalDue'){td.className='due-amount';td.textContent=money(student.total);}
  else if(key==='payableTillDate'){td.className='payable-cell';td.textContent=money(payableTillDate(student));td.title='Calculated as current outstanding SchoolKnot dues plus verified, non-cancelled payments in the current academic year.';}
  else if(key==='dueTillDate'){td.className='due-amount';td.textContent=money(student.dueTillDate);td.title='Taken directly from SchoolKnot’s Past Due report.';}
  else if(key==='permissionDate'){td.className='permission-cell';const state=document.createElement('strong'),input=document.createElement('input'),tier=studentTier(student);state.textContent=tier==='ID_CARD'?'ID Card Eligible':tier==='PERMISSION_SLIP'?'Permission Slip':'Action';state.dataset.state=tier==='ACTION_REQUIRED'?'action':'clear';input.type='date';input.className='permission-date-input';input.value=toIsoDate(student.permissionDate);input.setAttribute('aria-label',`Permission valid through for ${safe(student.name)}`);input.title='Set or remove the accountant-approved permission expiry date';input.onchange=()=>savePermissionDate(student,input);td.append(state,input);}
  else if(key==='feeHealth'){td.className='fee-health';const tier=studentTier(student);td.textContent=tier==='ID_CARD'?'ID Card Eligible':tier==='PERMISSION_SLIP'?'Permission Slip':'Action Required';td.dataset.state=tier==='ACTION_REQUIRED'?'action':'clear';}
  else if(key==='actions'){td.className='actions-cell';td.append(buildActions(student));}
  return td;
}
function reminderText(student){
  const matured=(student.components||[]).filter(item=>Number(item.dueTillDateAmount||0)>0),byMonth={};
  matured.forEach(item=>{const month=dueMonth(item);if(month)byMonth[month]=(byMonth[month]||0)+Number(item.dueTillDateAmount||0);});
  const dated=MONTH_ORDER.filter(month=>Number(byMonth[month]||0)>0).map(month=>`${month[0]+month.slice(1).toLowerCase()}: ${money(byMonth[month])}`);
  const undated=matured.filter(item=>!dueMonth(item)).reduce((sum,item)=>sum+Number(item.dueTillDateAmount||0),0);
  if(undated)dated.push(`Past-due fee with no confirmed month: ${money(undated)}`);
  const detail=dated.length?dated.map(item=>`- ${item}`).join('\n'):'No outstanding balance is shown.';
  return `Dear Parent, SchoolKnot currently shows ${money(student.dueTillDate)} due through today for ${safe(student.name)} (${safe(student.className)}).\n\n${detail}\n\nPlease contact the school office for payment assistance. Thank you.`;
}
function buildActions(student){
  const wrap=document.createElement('div');wrap.className='actions';
  const ledger=document.createElement('button');ledger.className='ledger-btn';ledger.setAttribute('aria-label','Open payment ledger');ledger.title='Payment ledger';ledger.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>';ledger.onclick=()=>openLedger(student);
  const wa=document.createElement('button');wa.className='wa-btn';wa.setAttribute('aria-label','Prepare WhatsApp reminder');wa.title='Prepare WhatsApp reminder';wa.innerHTML='<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M9 9c.5 2 2 3.5 4.5 4.5l-1 1 2 1c-.5 2-2 2.5-4 2-3-.8-5-3-5.5-5.5-.3-1.5.5-2.5 2-3l1 2z"/></svg>';
  const sms=document.createElement('button');sms.className='sms-btn';sms.setAttribute('aria-label','Prepare SMS reminder');sms.title='Prepare SMS reminder';sms.innerHTML='<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>';
  const digits=safe(student.phone).replace(/\D/g,'');
  if(digits.length<10||Number(student.dueTillDate||0)<=0){wa.disabled=true;sms.disabled=true;const reason=digits.length<10?'No verified mobile number is available in SchoolKnot data':'No balance is due yet';wa.title=reason;sms.title=reason;}
  else{const phone=digits.length===10?'91'+digits:digits,message=reminderText(student);wa.onclick=()=>window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener');sms.onclick=()=>window.location.href=`sms:+${phone}?body=${encodeURIComponent(message)}`;}
  wrap.append(ledger,wa,sms);return wrap;
}
function openLedger(student){
  document.getElementById('ledgerTitle').textContent='Ledger - '+safe(student.name);
  document.getElementById('ledgerSub').textContent='Admission No. '+safe(student.admission)+' | '+safe(student.className);
  const list=document.getElementById('ledgerList');list.replaceChildren();
  const events=[...(student.ledger||[]).map(entry=>({kind:'payment',date:entry.date||'',entry})),...(student.permissionHistory||[]).map(entry=>({kind:'permission',date:entry.changedAt||'',entry}))].sort((a,b)=>(parseDate(b.date)?.getTime()||0)-(parseDate(a.date)?.getTime()||0));
  if(!events.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No payment receipts or permission changes were returned for this student.';list.append(empty);}
  events.forEach(event=>{
    const card=document.createElement('article');card.className='ledger-entry';
    const top=document.createElement('div');top.className='ledger-top';
    const date=document.createElement('span');date.className='ledger-date';date.textContent=event.kind==='permission'?(parseDate(event.date)?.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'})||safe(event.date)):(safe(event.date)||'Date not supplied');
    const amount=document.createElement('span');
    if(event.kind==='permission'){
      amount.className='ledger-date';amount.textContent=event.entry.permissionDate?'Given permission till '+new Date(event.entry.permissionDate+'T12:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'}):'Permission removed'+(event.entry.previousDate?' (was till '+event.entry.previousDate+')':'');
    }else{
      const entry=event.entry;amount.className=paymentCountsAsPaid(entry)?'ledger-amount':'ledger-date';amount.textContent=(paymentCountsAsPaid(entry)?'Paid':'Not counted as paid')+' '+money(entry.amount);
    }
    top.append(date,amount);card.append(top);
    if(event.kind==='permission'){
      const meta=document.createElement('div');meta.className='ledger-meta';meta.textContent='Accountant permission record';card.append(meta);
    }else{
      const entry=event.entry,meta=document.createElement('div');meta.className='ledger-meta';meta.textContent=[entry.paymentMode,entry.receiptNumber?'Receipt '+entry.receiptNumber:'',entry.status?'SchoolKnot status '+entry.status:'',entry.cancellation?'Cancellation: '+entry.cancellation:''].filter(Boolean).join(' | ');card.append(meta);
      if((entry.allocations||[]).length){entry.allocations.forEach(line=>{const row=document.createElement('div');row.className='allocation';row.textContent=safe(line.fee_head)+' - '+money(line.amount);card.append(row);});}
      else{const warning=document.createElement('div');warning.className='allocation-warning';warning.textContent='SchoolKnot did not provide an instalment allocation for this payment. No split is guessed.';card.append(warning);}
    }
    list.append(card);
  });
  document.getElementById('ledgerModal').hidden=false;
}
function closeLedger(){document.getElementById('ledgerModal').hidden=true;}
function escapeHtml(value){return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}

buildPinKeypad();acceptLogin();
