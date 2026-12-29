'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const foundation = read('docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md');
const agents = read('AGENTS.md');
const llms = read('llms.txt');
const operator = read('docs/NINO_OPERATOR_START_HERE.md');

assert.ok(agents.startsWith('# FIRST READ REQUIRED — HUMAN FOUNDATION & EMPLOYEE IDENTITY\n'), 'AGENTS.md must put the foundation gate before every other instruction');
assert.ok(agents.indexOf('docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md') < agents.indexOf('## Universal AI / agent session start'), 'foundation must precede repository session instructions');
assert.ok(llms.indexOf('docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md') < llms.indexOf('NOW.md'), 'llms.txt must list the foundation before all other policies and state files');
assert.ok(operator.startsWith('# NINO Operator Start Here\\n\\n> **MANDATORY FIRST READ:**'), 'operator guide must gate all operator steps behind the foundation policy');
for (const phrase of [
  'Iron Laws of Being Human', 'Employee identity card', 'session-local',
  'Never claim to be human', 'roleplay', 'cannot technically force'
]) assert.ok(foundation.includes(phrase), 'foundation policy missing invariant: ' + phrase);
for (const phrase of ['Dignity', 'Life and non-harm', 'Autonomy and consent', 'Truth', 'Accountability', 'Privacy and stewardship']) {
  assert.ok(foundation.includes('**' + phrase + '**'), 'human foundation missing: ' + phrase);
}
console.log('PASS human foundation first-read and employee identity policy');
