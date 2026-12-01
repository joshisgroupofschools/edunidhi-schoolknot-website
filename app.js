const SCRIPT_URL='https://script.google.com/macros/s/AKfycbytmZKUeMePttDJ6LogyJX4e64w2BQWkV2QMkiGbDpSBkLqFdoo6e0_21OCeLfzXa57TQ/exec';
let data=null,pollTimer=null,requestTimer=null,sessionToken='',pinDigits='',callbackNumber=0,pollInFlight=false;
window.__edunidhiJsonp=window.__edunidhiJsonp||{};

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

function renderData(){
  const select=document.getElementById('groupFilter'),old=select.value;select.replaceChildren(new Option('SCHOOL GROUP:  All Groups','All'));
  (data.groupNames||[]).forEach(name=>select.add(new Option(name,name)));select.value=(data.groupNames||[]).includes(old)?old:'All';
  renderStats();renderRows();document.getElementById('summaryText').textContent=`${data.totalStudents||0} students with current SchoolKnot dues`;
  const notices=[];if((data.groupCounts||{}).Unmapped)notices.push(`${data.groupCounts.Unmapped} class labels need grouping`);
  document.getElementById('notice').hidden=!notices.length;document.getElementById('notice').textContent=notices.join(' · ');
}

function renderStats(){
  if(!data)return;const root=document.getElementById('stats');root.replaceChildren();
  (data.groupNames||[]).forEach(name=>{const card=document.createElement('button');card.type='button';card.className='stat'+(document.getElementById('groupFilter').value===name?' active':'');const title=document.createElement('div');title.className='stat-name';title.textContent=name;const count=document.createElement('div');count.className='stat-line';count.textContent=`${data.groupCounts[name]||0} students`;const total=document.createElement('div');total.className='stat-total';total.textContent=money(data.groupTotals[name]||0);card.append(title,count,total);card.onclick=()=>{document.getElementById('groupFilter').value=name;renderStats();renderRows();};root.append(card);});
}

function renderRows(){
  if(!data)return;const body=document.getElementById('studentRows');body.replaceChildren();
  const query=document.getElementById('search').value.trim().toLocaleLowerCase(),group=document.getElementById('groupFilter').value;
  const students=(group==='All'?(data.groupNames||[]).flatMap(name=>data.groups[name]||[]):(data.groups[group]||[])).filter(student=>`${student.name} ${student.admission} ${student.className} ${student.group} ${student.phone||''}`.toLocaleLowerCase().includes(query));
  renderStats();
  if(!students.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=8;td.className='empty';td.textContent=query?'No students match your search.':'No outstanding students in this group.';tr.append(td);body.append(tr);return;}
  students.forEach(student=>{
    const tr=document.createElement('tr'),detail=document.createElement('td'),name=document.createElement('div'),meta=document.createElement('div'),dues=document.createElement('div');
    name.className='student-name';name.textContent=safe(student.name);meta.className='student-meta';meta.textContent=`#${safe(student.admission)} · ${safe(student.group)}${student.phone?' · '+safe(student.phone):''}`;dues.className='dues-line';dues.textContent='Dues: '+(student.components||[]).map(item=>`${item.label}: ${money(item.amount)}`).join(' · ');detail.append(name,meta,dues);
    const klass=document.createElement('td');klass.className='class-name';klass.textContent=safe(student.className);
    const payments=(student.ledger||[]).filter(entry=>{
      const status=safe(entry.status).toLowerCase(),cheque=safe(entry.chequeStatus).toLowerCase();
      return (!student.academicYear||!entry.academicYear||entry.academicYear===student.academicYear) && Number(entry.amount)>0 && !entry.cancellation && !/(cancel|void|revers|reject)/.test(status) && !/(bounce|return|reject)/.test(cheque);
    });
    const paid=payments.reduce((sum,entry)=>sum+Number(entry.amount||0),0);
    const lastPaid=payments.slice().sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime())[0];
    const paidCell=document.createElement('td');paidCell.className='money-cell';paidCell.textContent=money(paid);
    const lastPaidCell=document.createElement('td');lastPaidCell.className='last-paid';
    if(lastPaid){const amount=document.createElement('strong'),date=document.createElement('small');amount.textContent=money(lastPaid.amount);date.textContent=safe(lastPaid.date);lastPaidCell.append(amount,date);}else lastPaidCell.textContent='—';
    const payable=document.createElement('td');payable.className='money-cell';payable.textContent='—';payable.title='The connected SchoolKnot due report does not provide a verified payable-to-date schedule.';
    const due=document.createElement('td');due.className='due-amount';due.textContent=money(student.total);
    const permission=document.createElement('td');permission.className='permission-cell';
    if(Number(student.total)>0){const label=document.createElement('strong'),value=document.createElement('span');label.textContent='Action';value.textContent='Not recorded';permission.title='Permission dates are not part of the connected SchoolKnot finance data.';permission.append(label,value);}else permission.textContent='—';
    const actions=document.createElement('td'),wrap=document.createElement('div');wrap.className='actions';
    const ledger=document.createElement('button');ledger.className='ledger-btn';ledger.setAttribute('aria-label','Open payment ledger');ledger.title='Payment ledger';ledger.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg>';ledger.onclick=()=>openLedger(student);
    const wa=document.createElement('button');wa.className='wa-btn';wa.setAttribute('aria-label','Open WhatsApp');wa.title='WhatsApp';wa.innerHTML='<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M9 9c.5 2 2 3.5 4.5 4.5l1-1 2 1c-.5 2-2 2.5-4 2-3-.8-5-3-5.5-5.5-.3-1.5.5-2.5 2-3l1 2z"/></svg>';const sms=document.createElement('button');sms.className='sms-btn';sms.setAttribute('aria-label','Send SMS');sms.title='SMS';sms.innerHTML='<svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>';
    const digits=safe(student.phone).replace(/\D/g,'');
    if(digits.length<10){wa.disabled=true;sms.disabled=true;wa.title='No verified mobile number is available in SchoolKnot data';sms.title=wa.title;}
    else{const phone=digits.length===10?'91'+digits:digits;wa.onclick=()=>window.open(`https://wa.me/${phone}`,'_blank','noopener');sms.onclick=()=>window.location.href=`sms:+${phone}`;}
    wrap.append(ledger,wa,sms);actions.append(wrap);tr.append(detail,klass,paidCell,lastPaidCell,payable,due,permission,actions);body.append(tr);
  });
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
