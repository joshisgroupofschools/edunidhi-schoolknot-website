'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8');
const names = ['groupMembers', 'currentAccessGroup', 'currentAccessGroups', 'accessGroupHas', 'isInChargeLogin', 'dashboardMatchesAccessGroup', 'liveRosterStudent', 'allStudents'];
const functions = names.map(name => {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf('\nfunction ', start + 10);
  assert.ok(start >= 0 && end > start, `production function ${name} exists`);
  return source.slice(start, end);
}).join('\n');

const values = new Map();
const context = vm.createContext({
  sessionStorage: {getItem: key => values.get(key) || null},
  safe: value => String(value ?? ''),
  displayGroup: value => String(value || '').replace(/[\u2013\u2014]/g, '-').trim().toUpperCase().startsWith('CBSE') ? 'CBSE 1-10' : String(value || '').replace(/[\u2013\u2014]/g, '-').trim(),
  data: {
    groupNames: ['SSC 1-5', 'SSC 6-10', 'CBSE 1-10', 'Kakatiya School'],
    groups: {
      'SSC 1-5': [{admission:'915',group:'SSC 1-5',name:'SSC student',status:'ACTIVE'}],
      'SSC 6-10': [{admission:'915',group:'SSC 6-10',name:'SSC student duplicate number',status:'ACTIVE'}],
      'CBSE 1-10': [{admission:'C-1',group:'CBSE 1-10',name:'CBSE student',status:'ACTIVE'}],
      'Kakatiya School': [{admission:'915',group:'Kakatiya School',name:'Kakatiya student',status:'ACTIVE'}],
    },
  },
});
vm.runInContext(`${functions}\nthis.api={currentAccessGroup,currentAccessGroups,accessGroupHas,isInChargeLogin,dashboardMatchesAccessGroup,allStudents}`, context);

values.set('edunidhi_login_group', 'SSC 1-5 + SSC 6-10 + CBSE 1-10');
values.set('edunidhi_session', 'synthetic-session');
assert.deepEqual(Array.from(context.api.currentAccessGroups()), ['SSC 1-5', 'SSC 6-10', 'CBSE 1-10']);
assert.equal(context.api.isInChargeLogin(), true);
assert.deepEqual(Array.from(context.api.allStudents(), student => student.group), ['SSC 1-5', 'SSC 6-10', 'CBSE 1-10'], 'the combined in-charge gets only the three assigned groups');
assert.equal(context.api.allStudents().filter(student => student.admission === '915').length, 2, 'same admission number in two assigned groups remains two distinct students');
assert.equal(context.api.accessGroupHas('Kakatiya School'), false, 'a group outside the combined role is not authorized');
assert.equal(context.api.dashboardMatchesAccessGroup({accessGroup:'SSC 1-5 + SSC 6-10 + CBSE 1-10',groupNames:['SSC 1-5','SSC 6-10','CBSE 1-10'],groups:{'SSC 1-5':[],'SSC 6-10':[],'CBSE 1-10':[]}}), true, 'the exact authorized dashboard population is accepted');
assert.equal(context.api.dashboardMatchesAccessGroup({accessGroup:'SSC 1-5 + SSC 6-10 + CBSE 1-10',groupNames:['SSC 1-5','SSC 6-10','CBSE 1-10','Kakatiya School'],groups:{'SSC 1-5':[],'SSC 6-10':[],'CBSE 1-10':[],'Kakatiya School':[]}}), false, 'a dashboard with an unauthorized extra school is rejected');

values.set('edunidhi_login_group', 'CBSE 1-10');
assert.deepEqual(Array.from(context.api.allStudents(), student => student.group), ['CBSE 1-10'], 'a single-school in-charge sees only the assigned school');
values.set('edunidhi_login_group', 'All Groups');
assert.equal(context.api.isInChargeLogin(), false, 'management remains a separate role');
assert.deepEqual(Array.from(context.api.allStudents(), student => student.group), ['SSC 1-5', 'SSC 6-10', 'CBSE 1-10', 'Kakatiya School'], 'management can inspect the full Edunidhi roster');

console.log('Management and in-charge access scoping passed: combined and single-school roles, cross-group admission reuse, and rejection of over-broad dashboard populations.');
