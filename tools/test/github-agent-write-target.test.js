'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'github-agent.js'), 'utf8');
const start = source.indexOf('function validWorkingBranch(name,defaultBranch){');
const end = source.indexOf('\nT.gh_commit=async function(a){', start);
assert(start >= 0 && end > start, 'safe working-branch policy must remain before gh_commit');
const targetPolicy = source.slice(start, end);

assert.ok(targetPolicy.includes('if(!n)return{error:'), 'missing branch must fail closed');
assert.ok(targetPolicy.includes('validWorkingBranch(n,c.branch)'), 'commit target must use shared safe-branch validation');
assert.ok(!targetPolicy.includes('nino\\/'), 'a specific branch prefix must not be mandatory');
assert.ok(!targetPolicy.includes('return{name:c.branch}'), 'default branch must never be an implicit write target');
assert.match(source, /gh_commit \{message,paths\?,confirm\?,branch\}[^']*safe non-default working branch/, 'tool instructions must describe safe non-default branches');

const sandbox = {};
vm.runInNewContext(targetPolicy, sandbox);
assert.strictEqual(sandbox.workTarget({}, { branch: 'main' }).error !== undefined, true);
assert.strictEqual(sandbox.workTarget({ branch: 'main' }, { branch: 'main' }).error !== undefined, true);
for (const branch of ['nino/security-review','feature/other','integration/command-runner','fix/agent']) {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sandbox.workTarget({ branch }, { branch: 'main' }))), { name: branch });
}
for (const branch of ['nino/../main','feature//bad','feature/','feature/.hidden','feature/name.','feature/name.lock','feature/name.LOCK','bad name','-bad']) {
  assert.strictEqual(sandbox.workTarget({ branch }, { branch: 'main' }).error !== undefined, true, branch);
}

console.log('github-agent-write-target: default and unsafe branches fail closed; safe non-default branch names are accepted');
