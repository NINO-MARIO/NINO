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

const ciGateLoop = ciGate.split('\n').find((line) => line.startsWith('for t in '));
assert.ok(
  ciGateLoop && ciGateLoop.includes('lib-health'),
  'PR464 trusted baseline: ci-gate retains lib-health in its non-browser regression suite'
);
assert.ok(
  verifyAll.includes('step "static gate (strict)" node tools/check.js --strict') &&
    verifyAll.includes('step "web tests" node tools/test/web.test.js'),
  'PR464 trusted baseline: verify-all retains strict static and web test entrypoints'
);

const versionHeader = version.split('\n').find((line) => line.startsWith("self.NINO_VERSION="));
const newestChange = version.split('\n').find((line) => line.startsWith("{v:'"));
const headerVersion = versionHeader && versionHeader.split("'")[1];
const changelogVersion = newestChange && newestChange.split("'")[1];
assert.ok(headerVersion && changelogVersion, 'version.js must declare a version and a changelog entry');
assert.equal(
  headerVersion,
  changelogVersion,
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
