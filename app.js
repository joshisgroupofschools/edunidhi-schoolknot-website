const SCRIPT_URL='https://script.google.com/macros/s/AKfycbwzt8V5g_oJgalUD0Ol7bvWeBhU_j-1IbsbZvefoyrP56IeL_kIk-nqhJRdjCzn4i8CMg/exec';
let data=null,pollTimer=null,requestTimer=null,sessionToken='',pinDigits='',callbackNumber=0,pollInFlight=false;
window.__edunidhiJsonp=window.__edunidhiJsonp||{};

const COLUMN_DEFS=[
  ['sno','S.NO'],['student','Student Details'],['className','Class'],['actualSchoolFees','Actual School Fees'],['discount','Discount'],
  ['committedSchoolFees','Committed School Fees'],['oldFees','Old Fees'],['transportFees','Transport Fees'],['netPayable','Net Payable'],
  ['totalPaid','Total Paid'],['lastPaid','Last Paid'],['totalDue','Total Due'],['payableTillDate','Payable till date'],['dueTillDate','Due till date'],
  ['permissionDate','Permission To Be Given Till Date'],['feeHealth','Fee Health & Action'],['actions','Actions']
];
const DEFAULT_COLUMNS=['student','className','totalPaid','lastPaid','payableTillDate','dueTillDate','permissionDate','actions'];
const COLUMN_STORAGE_KEY='edunidhi_visible_columns_v2';
let visibleColumns=loadVisibleColumns(),sortState={key:'dueTillDate',descending:true},filteredStudents=[],monthGroupFilter='ALL';
function loadVisibleColumns(){try{const saved=JSON.parse(localStorage.getItem(COLUMN_STORAGE_KEY)||'null');return Array.isArray(saved)?saved.filter(key=>COLUMN_DEFS.some(col=>col[0]===key)):DEFAULT_COLUMNS.slice();}catch(e){return DEFAULT_COLUMNS.slice();}}

const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(value||0));
const safe=value=>String(value==null?'':value);

function status(label,detail,error=false){
  document.getElementById('statusText').textContent=label;
  document.getElementById('statusDetail').textContent=detail||'';
  document.getElementById('statusPill').classList.toggle('error',error);
  document.getElementById('errorText').textContent=error?detail||'There was a problem.':'';
}

function callApi(action){
  return new Promise((resolve,reject)=>{
    const number=++callbackNumber,callbackName=`cb${number}`,callbackPath=`__edunidhiJsonp.${callbackName}`;
    const script=document.createElement('script');let settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);delete window.__edunidhiJsonp[callbackName];script.remove();error?reject(error):resolve(value);};
    window.__edunidhiJsonp[callbackName]=result=>finish(null,result);
    script.referrerPolicy='no-referrer';
    script.onerror=()=>finish(new Error('Private data service did not respond.'));
    const query=new URLSearchParams({api:action,callback:callbackPath,token:sessionToken,_:String(Date.now())});
    script.src=`${SCRIPT_URL}?${query.toString()}`;
    const timer=setTimeout(()=>finish(new Error('Private data service timed out.')),30000);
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
  document.getElementById('loginPin').value=pinDigits;
  document.getElementById('pinForm').submit();
}

function lockWebsite(message=''){
  sessionStorage.removeItem('edunidhi_session');sessionToken='';data=null;pinDigits='';renderPin();
  document.getElementById('pinOverlay').hidden=false;document.getElementById('pinError').textContent=message;
  document.getElementById('unlock').disabled=false;document.getElementById('update').disabled=true;
  clearInterval(pollTimer);pollTimer=null;
}

function loadData(){
  status('Loading dues','Reading the latest saved SchoolKnot data…');
  callApi('data').then(result=>{
    if(!result.ok)throw new Error(result.error||'Could not read saved dues.');
    data=result.data;renderData();
    status('Connected to Google Sheets','Private student data loaded.');
    document.getElementById('lastUpdated').textContent=data.lastSuccess?new Date(data.lastSuccess).toLocaleString():'Not updated yet';
    document.getElementById('statusDetail').textContent=data.lastSuccess?`Synced ${new Date(data.lastSuccess).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}`:'Not synced yet';
    document.getElementById('update').disabled=false;
  }).catch(handleApiError);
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
  status('Could not complete request',message,true);
  document.getElementById('studentRows').innerHTML='<tr><td colspan="8" class="empty">'+escapeHtml(message)+'</td></tr>';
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

const MONTH_ORDER=['JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER','JANUARY','FEBRUARY','MARCH','APRIL'];
const MONTH_LABELS={JUN:'JUNE',JUL:'JULY',AUG:'AUGUST',SEP:'SEPTEMBER',SEPT:'SEPTEMBER',OCT:'OCTOBER',NOV:'NOVEMBER',DEC:'DECEMBER',JAN:'JANUARY',FEB:'FEBRUARY',MAR:'MARCH',APR:'APRIL'};
function componentMonth(label){const value=safe(label).trim().toUpperCase();if(MONTH_ORDER.includes(value))return value;return MONTH_LABELS[value]||'';}
function displayGroup(value){const name=safe(value).replace(/\u00e2\u20ac\u201c/g,'-');return name.toUpperCase().startsWith('CBSE')?'CBSE':name;}
function allStudents(){return (data.groupNames||[]).flatMap(name=>data.groups[name]||[]);}
function studentPayments(student){return (student.ledger||[]).filter(entry=>{const status=safe(entry.status).toLowerCase(),cheque=safe(entry.chequeStatus).toLowerCase();return (!student.academicYear||!entry.academicYear||entry.academicYear===student.academicYear)&&Number(entry.amount)>0&&!entry.cancellation&&!/(cancel|void|revers|reject)/.test(status)&&!/(bounce|return|reject)/.test(cheque);});}
function monthAmounts(student){const result={};(student.components||[]).forEach(item=>{const key=componentMonth(item.label);if(key)result[key]=(result[key]||0)+Number(item.amount||0);});return result;}
function academicYearStart(students=allStudents()){return Number(String(students.find(student=>student.academicYear)?.academicYear||'').match(/\d{4}/)?.[0]||new Date().getFullYear());}
function monthYear(key,students=allStudents()){const index=MONTH_ORDER.indexOf(key),year=academicYearStart(students)+(index>=7?1:0);return `${key[0]+key.slice(1).toLowerCase()} ${year}`;}
function hasEarlierDue(student,key){const index=MONTH_ORDER.indexOf(key),amounts=monthAmounts(student);if(MONTH_ORDER.slice(0,index).some(month=>Number(amounts[month]||0)>0))return true;return (student.components||[]).some(item=>Number(item.amount)>0&&!componentMonth(item.label));}
function monthExclusive(student,key){return Number(monthAmounts(student)[key]||0)>0&&!hasEarlierDue(student,key);}
function renderFeeTiers(){const select=document.getElementById('feeStatus'),old=select.value,students=allStudents(),actionCount=students.filter(student=>Number(student.total)>0).length;select.replaceChildren(new Option(`All Tiers (${students.length})`,'ALL'));const idCard=new Option('ID Card (not connected)','ID_CARD'),permission=new Option('Permission Slip (not connected)','PERMISSION_SLIP');idCard.disabled=true;permission.disabled=true;select.add(idCard);select.add(permission);select.add(new Option(`Action Required (${actionCount})`,'ACTION_REQUIRED'));select.value=[...select.options].some(option=>option.value===old)?old:'ALL';}
function renderColumnMenu(){const menu=document.getElementById('columnMenu');if(!menu)return;menu.replaceChildren();const head=document.createElement('div');head.className='column-menu-head';head.innerHTML='<span>Column Visibility</span><span><button type="button" onclick="selectAllColumns()">All</button> | <button type="button" onclick="resetColumns()">Reset</button></span>';menu.append(head);COLUMN_DEFS.forEach(([key,label])=>{const row=document.createElement('label');row.className='column-option';const name=document.createElement('span');name.textContent=label;const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=visibleColumns.includes(key);checkbox.onchange=()=>toggleColumn(key);row.append(name,checkbox);menu.append(row);});}
function renderHeaders(){const head=document.querySelector('#tableHeaders tr');if(!head)return;head.replaceChildren();COLUMN_DEFS.filter(([key])=>visibleColumns.includes(key)).forEach(([key,label])=>{const th=document.createElement('th');th.className='sortable';th.dataset.key=key;th.textContent=label;if(sortState.key===key)th.textContent+=sortState.descending?' ↓':' ↑';th.onclick=()=>sortBy(key);head.append(th);});}
function toggleColumnMenu(){const menu=document.getElementById('columnMenu'),button=document.getElementById('columnMenuButton');menu.hidden=!menu.hidden;button.setAttribute('aria-expanded',String(!menu.hidden));}
function saveVisibleColumns(){try{localStorage.setItem(COLUMN_STORAGE_KEY,JSON.stringify(visibleColumns));}catch(e){}}
function toggleColumn(key){visibleColumns=visibleColumns.includes(key)?visibleColumns.filter(item=>item!==key):[...visibleColumns,key];saveVisibleColumns();renderColumnMenu();renderHeaders();renderRows();}
function selectAllColumns(){visibleColumns=COLUMN_DEFS.map(([key])=>key);saveVisibleColumns();renderColumnMenu();renderHeaders();renderRows();}
function resetColumns(){visibleColumns=DEFAULT_COLUMNS.slice();saveVisibleColumns();renderColumnMenu();renderHeaders();renderRows();}
function sortBy(key){if(sortState.key===key)sortState.descending=!sortState.descending;else{sortState.key=key;sortState.descending=true;}renderHeaders();renderRows();}
function sortableValue(student,key){const payments=studentPayments(student),last=payments.slice().sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime())[0];const available={sno:student.rollNo||student.admission,student:student.name,className:student.className,totalPaid:payments.reduce((sum,item)=>sum+Number(item.amount||0),0),lastPaid:last?new Date(last.date).getTime():0,totalDue:Number(student.total||0),dueTillDate:Number(student.total||0),feeHealth:Number(student.total||0)>0?'Action Required':'ID Card'};return available[key]??'';}
function exportVisibleCsv(){const rows=[visibleColumns.map(key=>COLUMN_DEFS.find(item=>item[0]===key)?.[1]||key)];filteredStudents.forEach((student,index)=>rows.push(visibleColumns.map(key=>csvValue(student,key,index+1))));const csv='\ufeff'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`Edunidhi_Student_Ledger_${new Date().toISOString().slice(0,10)}.csv`;link.click();URL.revokeObjectURL(url);}
function csvValue(student,key,index){const payments=studentPayments(student),last=payments.slice().sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime())[0];const values={sno:index,student:`${student.name} (#${student.admission})${student.rollNo?` Roll ${student.rollNo}`:''}`,className:student.className,totalPaid:payments.reduce((sum,item)=>sum+Number(item.amount||0),0),lastPaid:last?`${last.amount} (${last.date})`:'',totalDue:student.total,dueTillDate:student.total,feeHealth:Number(student.total)>0?'Action Required':'ID Card',actions:''};return values[key]??'';}
function renderData(){
  const oldGroup=document.getElementById('groupFilter').value,oldMonth=document.getElementById('monthFilter').value;
  renderStats();renderMonths();renderFeeTiers();renderColumnMenu();renderHeaders();
  const group=document.getElementById('groupFilter');group.value=(data.groupNames||[]).includes(oldGroup)?oldGroup:'All';
  const month=document.getElementById('monthFilter');if(oldMonth!=='All'&&[...month.options].some(option=>option.value===oldMonth))month.value=oldMonth;
  const notices=[];if((data.groupCounts||{}).Unmapped)notices.push(`${data.groupCounts.Unmapped} class labels need grouping`);
  const unknownMonthComponents=allStudents().flatMap(student=>student.components||[]).filter(item=>Number(item.amount)>0&&!componentMonth(item.label)).length;if(unknownMonthComponents)notices.push(`${unknownMonthComponents} outstanding fee components have no explicit month in the SchoolKnot report; they are not assigned to a month.`);
  document.getElementById('notice').hidden=!notices.length;document.getElementById('notice').textContent=notices.join(' | ');
  renderRows();document.getElementById('update').disabled=false;
}
function renderStats(){
  if(!data)return;const select=document.getElementById('groupFilter'),old=select.value;select.replaceChildren(new Option(`All Stats (${data.totalStudents||0})`,'All'));
  const groupOrder=['SSC KG','EUROKIDS','CBSE 1-10','SSC 1-5','SSC 6-10'];
  (data.groupNames||[]).filter(name=>name!=='Unmapped').slice().sort((a,b)=>{const rank=name=>{const shown=displayGroup(name);return groupOrder.indexOf(shown==='CBSE'?'CBSE 1-10':shown);};return rank(a)-rank(b);}).forEach(name=>select.add(new Option(`${displayGroup(name)} (${data.groupCounts[name]||0})  ${money(data.groupTotals[name]||0)}`,name)));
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
function clearFilters(){document.getElementById('search').value='';document.getElementById('feeStatus').value='ALL';document.getElementById('groupFilter').value='All';document.getElementById('monthFilter').value='All';monthGroupFilter='ALL';renderRows();}
function renderRows(){
  if(!data)return;const body=document.getElementById('studentRows');body.replaceChildren();renderHeaders();
  const query=document.getElementById('search').value.trim().toLocaleLowerCase(),group=document.getElementById('groupFilter').value,feeStatus=document.getElementById('feeStatus').value,month=document.getElementById('monthFilter').value;
  filteredStudents=allStudents().filter(student=>{
    if(group!=='All'&&student.group!==group)return false;
    const due=Number(student.total||0);
    if(feeStatus==='ID_CARD'||feeStatus==='PERMISSION_SLIP')return false;
    if(feeStatus==='ACTION_REQUIRED'&&due<=0)return false;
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
  const td=document.createElement('td'),payments=studentPayments(student),paid=payments.reduce((sum,entry)=>sum+Number(entry.amount||0),0),last=payments.slice().sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime())[0],dash='\u2014';
  if(key==='sno'){td.className='serial-cell';td.textContent=String(serial);}
  else if(key==='student'){const name=document.createElement('div'),meta=document.createElement('div'),dues=document.createElement('div');name.className='student-name';name.textContent=safe(student.name);meta.className='student-meta';meta.innerHTML=`#${escapeHtml(safe(student.admission))}${student.rollNo?` &nbsp;(${escapeHtml(safe(student.rollNo))})`:''} &nbsp;&middot;&nbsp; ${escapeHtml(displayGroup(student.group))}${student.phone?` &nbsp;&middot;&nbsp; <span class="contact">${escapeHtml(safe(student.phone))}</span>`:''}`;dues.className='dues-line';dues.textContent='Dues: '+(student.components||[]).map(item=>`${item.label}: ${money(item.amount)}`).join(' \u00b7 ');td.append(name,meta,dues);}
  else if(key==='className'){td.className='class-name';td.textContent=safe(student.className);}
  else if(['actualSchoolFees','discount','committedSchoolFees','oldFees','transportFees','netPayable'].includes(key)){td.className='money-cell unavailable-cell';td.textContent=dash;td.title='This value is not included in the connected SchoolKnot due report.';}
  else if(key==='totalPaid'){td.className='money-cell';td.textContent=money(paid);}
  else if(key==='lastPaid'){td.className='last-paid';if(last){const amount=document.createElement('strong'),date=document.createElement('small');amount.textContent=money(last.amount);date.textContent=safe(last.date);td.append(amount,date);}else td.textContent=dash;}
  else if(key==='totalDue'){td.className='due-amount';td.textContent=money(student.total);}
  else if(key==='payableTillDate'){td.className='payable-cell';td.textContent=dash;td.title='The connected SchoolKnot due report does not provide a verified payable-to-date schedule.';}
  else if(key==='dueTillDate'){td.className='due-amount';td.textContent=money(student.total);}
  else if(key==='permissionDate'){td.className='permission-cell';if(Number(student.total)>0){const state=document.createElement('strong'),date=document.createElement('span');state.textContent='Action Required';date.textContent='No permission date saved';td.title='Permission dates are not part of the connected SchoolKnot finance data.';td.append(state,date);}else td.textContent=dash;}
  else if(key==='feeHealth'){td.className='fee-health';td.textContent=Number(student.total)>0?'Action Required':'Cleared';td.dataset.state=Number(student.total)>0?'action':'clear';}
  else if(key==='actions'){td.className='actions-cell';td.append(buildActions(student));}
  return td;
}
function buildActions(student){
  const wrap=document.createElement('div');wrap.className='actions';
  const ledger=document.createElement('button');ledger.className='ledger-btn';ledger.setAttribute('aria-label','Open payment ledger');ledger.title='Payment ledger';ledger.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>';ledger.onclick=()=>openLedger(student);
  const wa=document.createElement('button');wa.className='wa-btn';wa.setAttribute('aria-label','Open WhatsApp');wa.title='WhatsApp';wa.innerHTML='<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M9 9c.5 2 2 3.5 4.5 4.5l-1 1 2 1c-.5 2-2 2.5-4 2-3-.8-5-3-5.5-5.5-.3-1.5.5-2.5 2-3l1 2z"/></svg>';
  const sms=document.createElement('button');sms.className='sms-btn';sms.setAttribute('aria-label','Send SMS');sms.title='SMS';sms.innerHTML='<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>';
  const digits=safe(student.phone).replace(/\D/g,'');if(digits.length<10){wa.disabled=true;sms.disabled=true;wa.title='No verified mobile number is available in SchoolKnot data';sms.title=wa.title;}else{const phone=digits.length===10?'91'+digits:digits;wa.onclick=()=>window.open(`https://wa.me/${phone}`,'_blank','noopener');sms.onclick=()=>window.location.href=`sms:+${phone}`;}
  wrap.append(ledger,wa,sms);return wrap;
}
function openLedger(student){
  document.getElementById('ledgerTitle').textContent=`Payment ledger · ${safe(student.name)}`;document.getElementById('ledgerSub').textContent=`Admission No. ${safe(student.admission)} · ${safe(student.className)}`;
  const list=document.getElementById('ledgerList');list.replaceChildren();
  if(!(student.ledger||[]).length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No receipt was returned for this student in SchoolKnot receipt history.';list.append(empty);}
  (student.ledger||[]).forEach(entry=>{const card=document.createElement('article');card.className='ledger-entry';const top=document.createElement('div');top.className='ledger-top';const date=document.createElement('span');date.className='ledger-date';date.textContent=safe(entry.date)||'Date not supplied';const amount=document.createElement('span');amount.className='ledger-amount';amount.textContent=`Paid ${money(entry.amount)}`;top.append(date,amount);card.append(top);const meta=document.createElement('div');meta.className='ledger-meta';meta.textContent=[entry.paymentMode,entry.receiptNumber?`Receipt ${entry.receiptNumber}`:'',entry.status?`SchoolKnot status ${entry.status}`:''].filter(Boolean).join(' · ');card.append(meta);if(entry.cancellation){const cancel=document.createElement('div');cancel.className='allocation-warning';cancel.textContent=`SchoolKnot note: ${entry.cancellation}`;card.append(cancel);}if((entry.allocations||[]).length){entry.allocations.forEach(line=>{const row=document.createElement('div');row.className='allocation';row.textContent=`${safe(line.fee_head)} — ${money(line.amount)}`;card.append(row);});}else{const warning=document.createElement('div');warning.className='allocation-warning';warning.textContent='SchoolKnot did not provide a fee breakdown for this receipt. No instalment split is guessed.';card.append(warning);}list.append(card);});
  document.getElementById('ledgerModal').hidden=false;
}

function closeLedger(){document.getElementById('ledgerModal').hidden=true;}
function escapeHtml(value){return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}

buildPinKeypad();acceptLogin();
