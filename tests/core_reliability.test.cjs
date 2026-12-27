'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const appBuild = source.match(/const APP_BUILD='([^']+)'/)?.[1];
assert.ok(appBuild && html.includes(`app.js?v=${appBuild}`), 'the HTML cache-buster must match the deployed JavaScript build');

assert.match(source, /function lockWebsite\(message='?'?\)\s*\{[\s\S]*?callApi\('logout'\)/, 'logout must ask the server to revoke the active token');
assert.match(source, /dataRequestGeneration\+\+;activeLedgerAdmission='';data=null/, 'logout must invalidate in-flight loads and discard private roster state');
assert.match(source, /indexedDB\.deleteDatabase\(DATA_CACHE_DB\)/, 'logout must request deletion of the IndexedDB finance cache');
assert.match(source, /function closeLedger\(\)\{activeLedgerAdmission='';/, 'closing a ledger must invalidate its outstanding response');
assert.match(source, /if\(activeLedgerAdmission!==studentIdentity\)return;if\(!result\.ok\)/, 'late ledger responses must not reopen a closed or switched ledger');
assert.match(source, /backgroundRefreshFailures===3&&data/, 'version-check failures must only warn after repeated failures');
assert.match(source, /Could not check the latest payments\.',\{state:'failed',retry:true\}/, 'staff receive one simple freshness warning with a retry action');
assert.match(source, /if\(inchargeView\)\{if\(error\)setInchargeFreshnessNotice\('Could not complete that change\. Please try again\.'/,'backend error text is not passed to in-charge screens');
assert.match(source, /No payment receipt was found for this student\./,'receipt empty states use plain staff-facing wording');
assert.match(source, /No valid parent mobile number is on file/,'message controls explain missing contact details in plain language');
assert.match(source, /Could not check for newer receipts\./,'in-charge ledger errors avoid backend response details');
assert.match(source, /annualDue=outstandingTotal\(student\)[\s\S]*?amountPayable=annualDue\+verifiedAnnualPayments/, 'yearly due means the remaining annual balance and payable adds only verified annual payments');
assert.match(source, /\['Total Amount Payable',money\(amountPayable\)/, 'the ledger renders the requested amount-payable statistic');
assert.match(source, /function yearlyReceiptAmount\(entry\)\{[\s\S]*?if\(!reconciled\)return \{amount:0,exact:false\}/, 'unallocated receipts do not count as verified regular-fee payments');
const yearlyReceiptSource = source.match(/function yearlyReceiptAmount\(entry\)\{[^\n]+\}/)?.[0];
assert.ok(yearlyReceiptSource, 'the yearly receipt calculation exists');
const yearlyReceiptAmount = Function('isExcludedLateFee', `${yearlyReceiptSource}; return yearlyReceiptAmount`)(item => /late/i.test(item.feeHead));
assert.deepEqual(yearlyReceiptAmount({amount:75,allocationStatus:'allocation_unavailable',allocations:[]}), {amount:0,exact:false});
assert.deepEqual(yearlyReceiptAmount({amount:110,allocationStatus:'reconciled',allocations:[{amount:100,fee_head:'School fee installment 1'},{amount:10,fee_head:'Late Fee'}]}), {amount:100,exact:true});
assert.match(html, /@media\(max-width:800px\)[\s\S]*?\.ledger-table-wrap\{[^}]*overflow-x:auto[\s\S]*?\.ledger-table\{[^}]*min-width:/, 'the ledger remains scrollable instead of clipping its columns at 768px');
assert.doesNotMatch(source, /No eligible SchoolKnot receipt|SchoolKnot allocations could not be reconciled|private data service did not respond/,'staff-facing data and payment error copy avoids technical terminology');
assert.doesNotMatch(source, /Could not confirm newer figures|Showing saved students from/, 'technical freshness wording is not shown to staff');
const dashboardLoader = source.match(/function finishDashboardLoad\([\s\S]*?\n\}/)?.[0] || '';
assert.ok(dashboardLoader.includes('data=result.data||{}'), 'a stale verified roster must render immediately');
assert.doesNotMatch(dashboardLoader, /loadLoginPaymentInsights\s*\(/, 'dashboard success paths must not call the missing, undefined payment-insights loader and fall into stale-data recovery');
assert.ok(!dashboardLoader.includes("callApi('rebuildDashboard')"), 'login must not start a full Sheet rebuild for a stale dashboard');
assert.ok(dashboardLoader.includes('startLoginPaymentDelta()'), 'the incremental payment check must continue after rendering saved data');
assert.match(source, /function requireFreshStudentData\(\{strict=false\}=\{\}\)\{if\(data&&\(!data\.dashboardStale\|\|\(!strict&&data\.workflowWritable===true&&!data\.financialDataUnavailable\)\)\)return true;/, 'a stale roster accepts saves only when the server confirms it, and never balance-dependent card changes');
assert.match(source, /event\.key==='Tab'&&dialog\)[\s\S]*?first\.focus\(\)[\s\S]*?last\.focus\(\)|event\.key==='Tab'&&dialog\)[\s\S]*?last\.focus\(\)[\s\S]*?first\.focus\(\)/, 'keyboard focus stays inside open dialogs');
assert.match(source, /function lastVerifiedDataTimestamp\(dashboard=data\)[\s\S]*?return !dashboard\.dashboardStale[\s\S]*?dashboard\.lastPaymentCheck/, 'the last-updated time advances after a verified payment refresh, but stays on the last full update while stale');
const timestampSource = source.match(/function lastVerifiedDataTimestamp\(dashboard=data\)\{[^\n]+\}/)?.[0];
assert.ok(timestampSource, 'the verified timestamp helper exists');
const getVerifiedTimestamp = Function(`${timestampSource}; return lastVerifiedDataTimestamp`)();
assert.equal(getVerifiedTimestamp({lastSuccess:'2026-12-21T10:00:00Z',lastPaymentCheck:'2026-12-22T02:51:00Z',dashboardStale:false}), '2026-12-22T02:51:00Z', 'a completed payment refresh is shown as the latest verified update');
assert.equal(getVerifiedTimestamp({lastSuccess:'2026-12-21T10:00:00Z',lastPaymentCheck:'2026-12-22T02:51:00Z',dashboardStale:true}), '2026-12-21T10:00:00Z', 'a pending or stale dashboard does not advertise an unverified payment refresh as current');
assert.match(source, /if\(data\.dashboardStale\)scheduleStaleDashboardRetry\(\)/, 'a page automatically rechecks after a background cache rebuild is queued');
assert.match(source, /function scheduleStaleDashboardRetry\(\)[\s\S]*?staleDashboardRetryCount>=30[\s\S]*?Math\.min\(60000,12000\*Math\.pow\(1\.5,staleDashboardRetryCount\)\)/, 'stale dashboard checks retry with bounded backoff instead of polling continuously');
assert.match(source, /const recoveringStaleDashboard=staleDashboardRetryCount>0[\s\S]*?dashboardVersionVerificationAfterPayment\|\|recoveringStaleDashboard/, 'stale dashboard retries do not start a duplicate payment check');
assert.match(source, /recoverSavedData\(error\);if\(data\?\.dashboardStale\)scheduleStaleDashboardRetry\(\)/, 'a temporary dashboard read error does not stop the bounded stale-data retry');
assert.match(html, /PARENT MESSAGES TODAY/, 'the operational card names its real daily parent-message target');
const targetSource = source.match(/function todayMessageTarget\(total,pending,sent\)\{[^\n]+\}/)?.[0];
assert.ok(targetSource, 'the daily target calculation has a testable definition');
const getTodayMessageTarget = Function(`${targetSource}; return todayMessageTarget`)();
assert.deepEqual(getTodayMessageTarget(12, 5, 7), {target: 12, completed: 7, pending: 5, sent: 7, reconciled: true}, 'today target is derived from real message records and saved completions');
assert.deepEqual(getTodayMessageTarget(0, 0, 0), {target: 0, completed: 0, pending: 0, sent: 0, reconciled: true}, 'an empty daily target remains zero without manufacturing progress');
assert.deepEqual(getTodayMessageTarget(4, 9, 0), {target: 4, completed: -5, pending: 9, sent: 0, reconciled: false}, 'a queue mismatch remains visible instead of being clamped');
assert.match(source, /const schoolGroups=new Set\(ALL_SCHOOL_GROUPS\)/, 'management group insights use all seven named schools, including KTS and Sri Gayatri');
assert.match(source, /function currentAccessGroups\(\).*SSC 1-5.*SSC 6-10.*CBSE 1-10/, 'the combined school passcode maps to exactly SSC 1-5, SSC 6-10 and CBSE 1-10');
assert.match(source, /function noCardWorkflowGroup\(group\).*SSC KG.*EUROKIDS.*SRI GAYATRI SCHOOL/, 'SSC KG, EuroKids and Sri Gayatri use the three no-card work categories');
assert.doesNotMatch(source.match(/function noCardWorkflowGroup\(group\)\{[^\n]+/)?.[0]||'', /KAKATIYA SCHOOL/, 'Kakatiya stays in the standard card workflow');
assert.match(source, /managementGroup\.hidden=!authenticated\|\|inCharge/, 'the all-groups management account retains its separate school switch');
assert.match(html, /body\.management-mode #managementGroupSelect:not\(\[hidden\]\)\{display:block!important;grid-area:group/, 'the management school switch stays visible in the mobile header');
const factsStart = source.indexOf('function feeGroupPerformanceFacts(groups){');
const factsEnd = source.indexOf('\nfunction feeOperationalFacts(', factsStart);
const factsSource = factsStart >= 0 && factsEnd > factsStart ? source.slice(factsStart, factsEnd) : '';
assert.ok(factsSource, 'group facts are generated by a testable data-only helper');
const getGroupFacts = Function(`${factsSource}; return feeGroupPerformanceFacts`)();
const syntheticGroups = [
  {group:'SSC KG',students:140,current:55,due:85,percentage:39},
  {group:'SSC 1-5',students:280,current:95,due:185,percentage:34},
  {group:'SSC 6-10',students:400,current:96,due:304,percentage:24},
  {group:'EUROKIDS',students:110,current:52,due:58,percentage:47},
  {group:'CBSE 1-10',students:530,current:170,due:360,percentage:32},
  {group:'Kakatiya School',students:230,current:100,due:130,percentage:43},
  {group:'Sri Gayatri School',students:55,current:21,due:34,percentage:38}
];
const groupFacts = getGroupFacts(syntheticGroups);
assert.ok(groupFacts.length >= 9, 'seven group summaries provide a useful range of distinct data-derived facts without another API request');
assert.ok(groupFacts.some(item => item.includes('EUROKIDS has the highest share of students under the card limit')), 'group standings use the actual card-eligible population');
assert.ok(groupFacts.some(item => item.includes('589 of 1745 students are under the card limit')), 'overall card-eligible counts use combined student records');
assert.ok(groupFacts.every(item => !/STOP|message sent|improved by/.test(item)), 'group facts do not reward STOP actions or claim unsupported change');

console.log('Active Pages source reliability regression checks passed.');

