const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'app.js'), 'utf8');
const start = source.indexOf('function createCell(');
const end = source.indexOf('\nfunction reminderText(', start);
assert(start >= 0 && end > start, 'actual createCell function is present');

class Element {
  constructor(tag) { this.tagName = tag; this.dataset = {}; this.attributes = {}; this.children = []; this.classList = {add: value => { this.className = `${this.className || ''} ${value}`.trim(); }}; }
  append(...items) { this.children.push(...items); }
  setAttribute(name, value) { this.attributes[name] = value; }
}
const context = {document: {createElement: tag => new Element(tag)}, latestPayment: () => null,shownPayment: () => null, safe: value => String(value ?? ''), data: {financialDataUnavailable: false}};
vm.runInNewContext(source.slice(start, end), context);
const cell = context.createCell('permissionDate', {name: 'Test Student', permissionRecordConflict: true});
assert.match(cell.className, /permission-record-conflict/);
assert.equal(cell.children[0].textContent, 'CHECK RECORD');
assert.equal(cell.attributes.role, 'button', 'staff can resolve a conflicting date by saving the correct one');
assert.equal(typeof cell.onclick, 'function');
assert.match(cell.title, /No permission date was selected/);
const lastPaid = context.createCell('lastPaid', {name: 'Test Student', financialRecordConflict: true});
assert.equal(lastPaid.children.length, 0);
assert.equal(lastPaid.textContent, 'CHECK PAYMENT');
assert.match(lastPaid.title, /could not be safely assigned/);
context.data.financialDataUnavailable = true;
const unavailablePermission = context.createCell('permissionDate', {name: 'Test Student'});
assert.equal(unavailablePermission.textContent, 'PLEASE WAIT');
assert.equal(unavailablePermission.onclick, undefined);
const unavailablePaid = context.createCell('lastPaid', {name: 'Test Student', lastPaidUnavailable: true});
assert.equal(unavailablePaid.textContent, 'CHECK PAYMENT');
assert.match(unavailablePaid.title, /once the full list opens/);
console.log('permission conflict cell tests passed');
