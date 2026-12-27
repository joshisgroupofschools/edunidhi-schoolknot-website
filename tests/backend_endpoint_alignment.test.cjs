'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const app = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const scriptUrl = app.match(/^const SCRIPT_URL='([^']+)'/m)?.[1];
const formUrl = html.match(/<form id="pinForm" action="([^"]+)"/i)?.[1];
assert.ok(scriptUrl, 'the app has one configured Apps Script backend');
assert.equal(formUrl, scriptUrl, 'PIN login and authenticated API requests target the same backend deployment');
assert.match(scriptUrl, /AKfycbxjAQ2YZaZrJljB7MZcYJfL6BqaqYak-Rqfc0JyxS3NM206nYJXmDeqw1BLBy3ojD3y6w\/exec$/, 'the frontend targets the management-provided version 311 deployment');
console.log('Frontend login and API endpoint alignment passed.');
