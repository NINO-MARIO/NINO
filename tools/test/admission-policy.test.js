'use strict';

const assert = require('assert');
const { classifyChange, evaluateEvidence, COMMON, STANDARD, DEEP } = require('../admission-policy');

assert.strictEqual(classifyChange(['README.md', 'docs/guide.md']).level, 'fast');
assert.strictEqual(classifyChange(['js/widget.js']).level, 'standard');
assert.strictEqual(classifyChange(['android/app/src/main/java/app/nino/MainActivity.kt']).level, 'deep');
assert.strictEqual(classifyChange(['.github/workflows/android.yml']).level, 'deep');
assert.strictEqual(classifyChange(['tools/file-roles.json']).level, 'standard');
assert.strictEqual(classifyChange(['tools/terminal-agent-workspace.sh']).level, 'deep');
assert.strictEqual(classifyChange(['unclassified.data']).level, 'deep');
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
assert.strictEqual(DEEP.includes('independent-review'), false);
assert.deepStrictEqual(DEEP.slice(-2), ['security-deep', 'runtime-compatibility']);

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
