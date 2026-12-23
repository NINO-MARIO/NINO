'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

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

console.log('github-agent-write-target: missing/default branches fail closed; nino/* feature branch required');
