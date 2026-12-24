'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

const ciGate = read('tools/ci-gate.sh');
const verifyAll = read('tools/verify-all.sh');
const version = read('version.js');

assert.match(
  ciGate,
  /for t in [^\\n]*\\blib-health\\b[^\\n]*; do/,
  'PR464 trusted baseline: ci-gate retains lib-health in its non-browser regression suite'
);
assert.ok(
  verifyAll.includes('step "static gate (strict)" node tools/check.js --strict') &&
    verifyAll.includes('step "web tests" node tools/test/web.test.js'),
  'PR464 trusted baseline: verify-all retains strict static and web test entrypoints'
);

const versionMatch = version.match(/NINO_VERSION='([^']+)'/);
const newestChangeMatch = version.match(/\\{v:'([^']+)'/);
assert.ok(versionMatch && newestChangeMatch, 'version.js must declare a version and a changelog entry');
assert.equal(
  versionMatch[1],
  newestChangeMatch[1],
  'PR464 trusted baseline: version header matches the newest changelog entry'
);

function run(relative) {
  cp.execFileSync(process.execPath, [path.join(root, relative)], {
    cwd: root,
    stdio: 'inherit'
  });
}
run('tools/test/lib-health.test.js');
run('tools/test/manifest-freshness.test.js');

console.log('PR464 trusted script-admission baseline: PASS');
