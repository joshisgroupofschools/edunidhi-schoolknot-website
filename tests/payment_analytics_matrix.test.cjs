const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

assert.match(app, /paymentAnalyticsSelectedGroups=\[\];/, 'analytics keeps one fixed comparison instead of selectable school reports');
assert.match(app, /'Kakatiya School':'KTS'.*'Sri Gayatri School':'SG'.*'Overall':'ALL'/, 'all named groups and Overall get compact mobile labels');
assert.match(app, /cell\.title=`\$\{item\.cohort\.label\}:.*item\.count\.toLocaleString/, 'each percentage exposes its underlying count and exact group in a tooltip');
assert.match(app, /cell\.setAttribute\('aria-label',cell\.title\)/, 'percentage details are accessible to screen readers');
assert.match(app, /const cohorts=timingComparisons\.length\?timingComparisons/, 'late/on-time rates and average delays use the same group comparison cohorts');
assert.match(app, /analytics-timing-values/, 'due-date performance cards render compact per-group comparison cells');
assert.match(html, /\.analytics-matrix-values\{display:grid;grid-template-columns:repeat\(8,minmax\(0,1fr\)\)/, 'desktop comparison displays all eight cohorts in one matrix');
assert.match(html, /@media\(max-width:900px\).*?\.analytics-matrix-values\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/s, 'tablet and mobile comparisons keep all groups visible in a compact 4+4 grid');
assert.match(html, /\.analytics-matrix-overall-meter/, 'each category retains a thin Overall percentage meter');
assert.doesNotMatch(app, /section\('Due till date'\)/, 'the unrequested standalone due-date report is removed');
console.log('Payment analytics matrix checks passed: fixed cohorts, responsive all-group layout, accessible count details, and Overall meter.');
