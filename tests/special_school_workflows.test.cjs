'use strict';
// SSC KG, EUROKIDS and Sri Gayatri give no cards: they use the same lists as
// everyone else, named NO DUE, PERMISSION GIVEN, NO PERMISSION and the messages.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8'), html = fs.readFileSync('index.html', 'utf8');
const fn = name => { const start = source.indexOf(`function ${name}(`), end = source.indexOf('\nfunction ', start + 10); assert.ok(start >= 0 && end > start, `${name} exists`); return source.slice(start, end); };
const titles = source.match(/const WORK_TITLES=[^\n]+/)[0];
let group = 'SSC KG', inCharge = false;
const context = vm.createContext({String, isInChargeLogin: () => inCharge, currentAccessGroup: () => group, document: {getElementById: () => ({value: group})}, cardAlreadyIssued: () => true});
vm.runInContext([fn('noSlipGroup'), 'function noSlipView(){return noSlipGroup(currentAccessGroup());}', fn('noCardWorkflowGroup'), fn('noCardView'), titles, fn('workTitle'), fn('workItemDone')].join('\n').replace(`${titles}\n${titles}`, titles).replace(/const WORK_TITLES=/g, 'var WORK_TITLES='), context);
for (inCharge of [false, true]) {
  for (group of ['SSC KG', 'EUROKIDS', 'Sri Gayatri School']) {
    assert.equal(context.workTitle('BIOMETRIC_TO_ISSUE'), 'NO DUE'); assert.equal(context.workTitle('PERMISSION_TO_ISSUE_PAID'), 'PERMISSION GIVEN'); assert.equal(context.workTitle('TODAY_ACTION_LIST'), 'NO PERMISSION');
    assert.equal(context.workItemDone({}, 'BIOMETRIC_TO_ISSUE'), false, 'there is no card to mark');
  }
  for (group of ['All', 'SSC 1-5', 'Kakatiya School']) {
    assert.equal(context.workTitle('BIOMETRIC_TO_ISSUE'), 'CARDS TO ISSUE'); assert.equal(context.workTitle('TODAY_ACTION_LIST'), 'ACTION LIST');
    assert.equal(context.workItemDone({}, 'BIOMETRIC_TO_ISSUE'), true);
  }
}
const cards = fn('renderPermissionActions');
assert.match(cards, /if\(key==='COLLECT_BACK_CARD'\)card\.hidden=special/, 'cards to collect back is hidden there');
assert.match(cards, /\.\.\.standardOptions,\.\.\.messageOptions/, 'every login keeps the message lists');
assert.doesNotMatch(source + html, /SPECIAL_|nonCardGroupWorkGrid/, 'one set of lists for every school');
assert.match(source, /noCard\?'NO DUE':cardIssued/, 'the list never says ISSUE CARD for them');
// The Next button must not touch the best and highest dues boxes.
// These groups only have NO PERMISSION: no STOP, SEND or one day anywhere.
{
  const source = fs.readFileSync('app.js', 'utf8'), fn = name => { const start = source.indexOf(`function ${name}(`); return source.slice(start, source.indexOf('\nfunction ', start + 10)); };
  assert.match(fn('actionDecision'), /^function actionDecision\(student\)\{if\(noCardWorkflowGroup\(student\.group\)\)return '';/);
  assert.doesNotMatch(source + html, /permissionStopButton|permissionSendButton/, 'STOP and SEND are only under Actions');
  assert.match(fn('buildWorkActions'), /if\(selected==='TODAY_ACTION_LIST'&&noCardWorkflowGroup\(student\.group\)\)\{add\('issued-btn','Give date'/);
  assert.match(fn('renderPermissionActions'), /inchargeActionShare:special\?'Ask for a payment date'/);
  // Fees and accounts of Sri Gayatri open inside this page.
  assert.match(html, /id="schoolTabs"[^>]*hidden>/); assert.match(source, /ACCOUNTS_PAGE='\.\.\/kts\/\?embed=1'/);
  // The switch is in the header, and the Edunidhi login opens the accounts.
  assert.ok(html.indexOf('id="schoolTabs"') < html.indexOf('</header>'), 'the switch is in the header');
  assert.match(fn('accountsSession'), /callApi\('schoolAccounts',\{schoolId:/); assert.match(source, /if\(sessionToken!==token\|\|accountsGroup!==group\|\|panel\.querySelector\('iframe'\)\)return;/);
  // One page: three actions in every list, and the forms open over the list.
  const actions = fn('buildSchoolActions');
  assert.deepEqual([...actions.matchAll(/add\('[a-z-]+','([A-Za-z ]+)'/g)].map(match => match[1]), ['Collect fees', 'Ledger', 'Settings']);
  assert.doesNotMatch(actions, /isInChargeLogin/, 'the principal collects fees and opens settings too');
  // Only the investor accounts and the all-schools tools stay with management.
  // Each school opens for management and for its own login; one school's student never opens in the other.
  let login = 'All Groups'; const schools = vm.createContext({String, currentAccessGroup: () => login, displayGroup: value => value});
  vm.runInContext(source.slice(source.indexOf('const ACCOUNT_SCHOOLS='), source.indexOf('let accountsGroup=')) + fn('accountSchool') + '\n' + fn('schoolPages') + '\n' + source.match(/function accountsStudentId[^\n]+/)[0] + '\nthis.id=accountsStudentId;this.schools=ACCOUNT_SCHOOLS;this.pages=group=>schoolPages(group).map(page=>page[1]).join()', schools);
  const kakatiya = {group: 'Kakatiya School', admission: 'KTS::KAKATIYA::a::1'}, gayatri = {group: 'Sri Gayatri School', admission: 'KTS::SRI_GAYATRI::b'};
  assert.deepEqual([schools.id(kakatiya), schools.id(gayatri), schools.id({...gayatri, group: 'Kakatiya School'}), schools.id({group: 'SSC 1-5', admission: '12'})], ['a::1', 'b', '', '']);
  assert.match(schools.pages('Kakatiya School'), /Reports/);
  login = 'Kakatiya School'; assert.deepEqual([schools.id(kakatiya), schools.id(gayatri)], ['a::1', ''], 'Kakatiya\u2019s own login collects its fees, and only its own');
  assert.equal(schools.pages('Kakatiya School'), 'Students,Receipts,Online payments,Cash expenses,Reports', 'its own login sees the reports too (owner, 30 Dec 2026)');
  login = 'SSC 1-5'; assert.equal(schools.id(kakatiya), '');
  login = 'Sri Gayatri School'; assert.equal(schools.id(gayatri), 'b'); assert.match(schools.pages('Sri Gayatri School'), /Reports/);
  assert.equal(new Set(Object.values(schools.schools).map(item => item.session)).size, 2, 'each school has its own sign-in');
  // Parent messages: WhatsApp, SMS, Message sent, Diary written.
  const order = (text, words) => words.map(word => text.indexOf(word)).every((at, index, all) => at >= 0 && (!index || at > all[index - 1]));
  const line = fn('schoolTaskLine'), work = fn('buildWorkActions');
  assert.ok(order(line.slice(line.indexOf("startsWith('PARENT_MESSAGES')")), ["add('WhatsApp'", "add('SMS'", "'Message sent'", "'Diary written'"]));
  assert.ok(order(work.slice(work.indexOf('const task=parentMessageTask')), ["'WhatsApp'", "'SMS'", "'Message sent'", "'Diary written'"]));
  const diary = vm.createContext({String, Boolean}); vm.runInContext(['diaryWritten', 'noSlipGroup', 'diaryNeeded'].map(fn).join('\n') + '\nthis.f=diaryWritten', diary);
  assert.deepEqual([diary.f({diaryWrittenKey: 'a'}, {key: 'a'}), diary.f({diaryWrittenKey: 'a'}, {key: 'b'}), diary.f({}, {key: ''}), diary.f({}, null)], [true, false, false, false]);
  assert.deepEqual(['SSC KG', 'EUROKIDS', 'Sri Gayatri School', 'Kakatiya School', 'SSC 1-5'].map(group => diary.f({group}, {key: 'a'})), [true, true, true, false, false], 'three groups write no diary');
  assert.match(source, /if\(diaryNeeded\(student\)\)addTick\(diaryWritten/, 'and have no diary button');
  assert.match(fn('buildActions'), /buildSchoolActions\(student\);if\(school\)return school;/);
  assert.match(source, /event\.data\.type==='closed'\)\{closeSchoolForm/);
  assert.doesNotMatch(html + source, /Fees and accounts<|schoolTabFollowUp/);
  // An exception date becomes the permission date on the page at once.
  assert.match(fn('storeCardException'), /student\.permissionDate=permission\.permissionDate/);
  assert.match(source, /event\.origin!==window\.location\.origin\|\|event\.source!==frame\.contentWindow/);
  assert.match(fn('lockWebsite'), /closeSchoolAccounts\(true\)/); assert.match(fn('closeSchoolAccounts'), /accountsSignIn=null;[^\n]*removeItem\(school\.session\)/);
}
console.log('Schools without cards passed.');
