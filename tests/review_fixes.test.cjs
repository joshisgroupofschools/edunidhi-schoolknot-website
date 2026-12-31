'use strict';
// Faults found by reading the whole page once.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const pick=name=>{const match=source.match(new RegExp(`function ${name}\\([^\\n]*`));assert.ok(match,name);return match[0];};
{
  // A bulk permission must never suggest or save a day that is over.
  const nodes={};const node=id=>nodes[id]||(nodes[id]={value:'',hidden:false});let previews=0;
  const context=vm.createContext({document:{getElementById:node},localIsoToday:()=>'2027-01-04',previewBulkPermission:()=>{previews++;}});
  vm.runInContext(`${pick('updateBulkPermissionDefaults')}\nthis.run=updateBulkPermissionDefaults;`,context);
  node('bulkPermissionCriteria').value='MONTH_ONLY';
  for(const [month,date,want] of [['NOVEMBER','2026-12-28',''],['DECEMBER','2026-12-31',''],['DECEMBER','2027-01-10','2027-01-10'],['JANUARY','','']]){node('bulkPermissionMonth').value=month;node('bulkPermissionDate').value=date;context.run();assert.equal(node('bulkPermissionDate').value,want,`${month} ${date}`);}
  assert.equal(node('bulkPermissionDate').min,'2027-01-04');assert.equal(previews,4);
  assert.match(source,/requestedDate<localIsoToday\(\)/);assert.doesNotMatch(html,/28 Dec|value="2026-12-31"/);
}
// A refused tolerance must not stop every other save on the page.
assert.doesNotMatch(source.slice(source.indexOf('function saveIdCardTolerance('),source.indexOf('function updateToleranceButton(')),/handleApiError/);
// Slips to collect asks for the new date first, as every other list does.
assert.match(source,/ask&&newDateNeeded\(student\)\?askNewDate\(student\):messageParent\(student,phone,sms\)/);
// A list of another login is opened again, not dropped without a word.
assert.match(source,/!dashboardMatchesAccessGroup\(data\)\)\{data=null;loadData\(\);return;\}/);
assert.doesNotMatch(source,/list \? \$\{|students \? \$\{/);
console.log('Review fixes hold: bulk dates, tolerance errors, message block and list reload.');
