'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'github-agent.js'), 'utf8');
const start = source.indexOf('function workTarget(a,c){');
const end = source.indexOf('\nT.gh_commit=async function(a){', start);
assert(start >= 0 && end > start, 'workTarget must remain present before gh_commit');
const targetPolicy = source.slice(start, end);

assert.ok(targetPolicy.includes('if(!n)return{error:'), 'missing branch must fail closed');
assert.ok(targetPolicy.includes('if(n===c.branch)return{error:'), 'configured default branch must be rejected');
assert.ok(targetPolicy.includes('!/^nino\\/'), 'only nino/ feature branches may be targeted');
assert.ok(!targetPolicy.includes('return{name:c.branch}'), 'default branch must never be an implicit write target');
assert.match(source, /gh_commit \{message,paths\?,confirm\?,branch\}[^']*branch nino\/\*/, 'tool instructions must require an explicit nino/* branch');

const sandbox = {};
vm.runInNewContext(targetPolicy, sandbox);
assert.strictEqual(sandbox.workTarget({}, { branch: 'main' }).error !== undefined, true);
assert.strictEqual(sandbox.workTarget({ branch: 'main' }, { branch: 'main' }).error !== undefined, true);
assert.deepStrictEqual(JSON.parse(JSON.stringify(sandbox.workTarget({ branch: 'nino/security-review' }, { branch: 'main' }))), { name: 'nino/security-review' });
assert.strictEqual(sandbox.workTarget({ branch: 'feature/other' }, { branch: 'main' }).error !== undefined, true);
assert.strictEqual(sandbox.workTarget({ branch: 'nino/../main' }, { branch: 'main' }).error !== undefined, true);

console.log('github-agent-write-target: missing/default branches fail closed; safe nino/* feature branch required');
