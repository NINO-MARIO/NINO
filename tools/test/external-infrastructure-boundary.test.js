'use strict';

// Prevent accidental reintroduction of an unapproved hosted dashboard route.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8');
const policy = read('docs/EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md');
const agents = read('AGENTS.md');
const entry = read('llms.txt');
const readme = read('README.md');
const operator = read('docs/NINO_OPERATOR_START_HERE.md');

for (const [label, content] of [['AGENTS.md', agents], ['llms.txt', entry], ['operator guide', operator]]) {
  assert.ok(content.includes('EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md'), label + ' must route agents to the canonical external-infrastructure policy');
}
for (const [label, content] of [['README.md', readme], ['llms.txt', entry]]) {
  assert.ok(!content.includes('nino-repository-intelligence-dashboard.onrender.com'), label + ' must not route users to the unapproved external dashboard host');
}
for (const phrase of ['GITHUB_REPOSITORY_ONLY', 'connected plugin', 'explicitly authorizes', 'Do not create', 'Render-specific rule']) {
  assert.ok(policy.includes(phrase), 'canonical policy missing required guard phrase: ' + phrase);
}
assert.ok(readme.includes('house/status-dashboard-viewer.html'), 'README must point to the in-repository dashboard viewer');
console.log('PASS external infrastructure boundary: repository-only default is discoverable and canonical dashboard entrypoints do not route to Render.');
console.log('LIMIT: this repository test cannot technically disable separately connected provider plugins; each AI client must obey the authorization gate before tool invocation.');
