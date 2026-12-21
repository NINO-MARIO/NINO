'use strict';

const assert = require('assert');
const { classifyChange, evaluateEvidence, COMMON, STANDARD, DEEP, isGateAuthorityPath } = require('../admission-policy');

assert.strictEqual(classifyChange(['README.md', 'docs/guide.md']).level, 'fast');
assert.strictEqual(classifyChange(['js/widget.js']).level, 'standard');
assert.strictEqual(classifyChange(['android/app/src/main/java/app/nino/MainActivity.kt']).level, 'deep');
assert.strictEqual(classifyChange(['.github/workflows/android.yml']).level, 'deep');
assert.strictEqual(classifyChange(['tools/file-roles.json']).level, 'standard');
assert.strictEqual(classifyChange(['tools/terminal-agent-workspace.sh']).level, 'deep');
assert.strictEqual(classifyChange(['unclassified.data']).level, 'deep');
assert.strictEqual(classifyChange(['tools/check.js']).reason, 'gate-authority');
assert.strictEqual(classifyChange(['tools/ci-gate.sh', 'js/widget.js']).level, 'deep');
assert.strictEqual(classifyChange(['android/core-tests/run.sh']).level, 'deep');
assert.strictEqual(classifyChange(['tools/test/admission-scheduler.test.js']).reason, 'gate-authority');
assert.strictEqual(classifyChange(['tools/admission-scheduler.js']).level, 'deep');
assert.strictEqual(isGateAuthorityPath('tools/check.js'), true);
assert.strictEqual(isGateAuthorityPath('./tools/ci-gate.sh'), true);
assert.strictEqual(isGateAuthorityPath('js/widget.js'), false);
assert.strictEqual(isGateAuthorityPath('tools/file-roles.json'), false);
assert.strictEqual(classifyChange(['android/app/build.gradle']).reason, 'gate-authority');
assert.strictEqual(classifyChange(['android/gradle.properties']).reason, 'gate-authority');
assert.strictEqual(classifyChange(['android/app/src/test/java/app/nino/FooTest.kt']).reason, 'gate-authority');
assert.strictEqual(isGateAuthorityPath('android/settings.gradle.kts'), true);
assert.strictEqual(isGateAuthorityPath('android/app/src/main/java/app/nino/MainActivity.kt'), false);
assert.throws(() => classifyChange([]), /non-empty/);
assert.throws(() => classifyChange(['../outside']), /invalid/);
assert.throws(() => classifyChange(['/absolute']), /invalid/);

const sha = 'a'.repeat(40);
const base = {
  baseSha: sha,
  expectedBaseSha: sha,
  headSha: 'b'.repeat(40),
  currentHeadSha: 'b'.repeat(40),
  diffDigest: 'c'.repeat(64),
  mainSha: sha,
  gates: Object.fromEntries(DEEP.map((gate) => [gate, 'pass'])),
};
assert.strictEqual(evaluateEvidence(base, COMMON).accepted, true);
assert.strictEqual(evaluateEvidence(base, STANDARD).accepted, true);
assert.strictEqual(evaluateEvidence(base, DEEP).accepted, true);

const missing = { ...base, gates: { ...base.gates, 'security-deep': 'skipped' } };
assert.strictEqual(evaluateEvidence(missing, DEEP).accepted, false);
assert(evaluateEvidence(missing, DEEP).problems.includes('gate not passed: security-deep'));

const staleHead = { ...base, currentHeadSha: 'd'.repeat(40) };
assert.strictEqual(evaluateEvidence(staleHead, DEEP).accepted, false);
const movedMain = { ...base, mainSha: 'e'.repeat(40) };
assert.strictEqual(evaluateEvidence(movedMain, DEEP).accepted, false);
const wrongBase = { ...base, baseSha: 'f'.repeat(40) };
assert.strictEqual(evaluateEvidence(wrongBase, DEEP).accepted, false);
assert.strictEqual(evaluateEvidence(null, DEEP).accepted, false);

console.log('admission-policy: 19 assertions passed');
