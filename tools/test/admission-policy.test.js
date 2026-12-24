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


const {
  resolveDependencyGraph,
  evaluateConveyorConfidence,
  CONFIDENCE_DIMENSIONS,
} = require('../terminal-agent-loop-policy');

const parentMergeSha = '1'.repeat(40);
const verifiedMainSha = '2'.repeat(40);
const graphReady = resolveDependencyGraph([
  { id: 'parent', dependsOn: [], state: 'merged_and_verified', mergeSha: parentMergeSha, mainSha: verifiedMainSha, evidenceRef: 'github://pr/parent/merge' },
  { id: 'child', dependsOn: ['parent'], state: 'open', evidenceRef: 'github://pr/child/head' },
], 'child');
assert.strictEqual(graphReady.ok, true);
assert.deepStrictEqual(graphReady.order, ['parent', 'child']);
assert.strictEqual(graphReady.targetStatus, 'ready');

const dimensions = Object.fromEntries(
  Object.keys(CONFIDENCE_DIMENSIONS)
    .filter(name => name !== 'dependencies')
    .map(name => [name, { status: 'pass', evidenceRef: 'github://evidence/' + name }]),
);
const confidenceReady = evaluateConveyorConfidence(dimensions, graphReady);
assert.strictEqual(confidenceReady.decision, 'ready');
assert.strictEqual(confidenceReady.score, 100);
assert.strictEqual(confidenceReady.mergeEligible, true);
assert.strictEqual(confidenceReady.scoreMeaning.includes('not probability'), true);

const waitingGraph = resolveDependencyGraph([
  { id: 'parent', dependsOn: [], state: 'open', evidenceRef: 'github://pr/parent/head' },
  { id: 'child', dependsOn: ['parent'], state: 'open', evidenceRef: 'github://pr/child/head' },
], 'child');
assert.strictEqual(waitingGraph.targetStatus, 'waiting');
assert.strictEqual(evaluateConveyorConfidence(dimensions, waitingGraph).decision, 'waiting');

const missingGraph = resolveDependencyGraph([
  { id: 'child', dependsOn: ['missing-parent'], state: 'open', evidenceRef: 'github://pr/child/head' },
], 'child');
assert.strictEqual(missingGraph.ok, false);
assert.strictEqual(missingGraph.targetStatus, 'unknown');
assert.strictEqual(evaluateConveyorConfidence(dimensions, missingGraph).mergeEligible, false);

const cycleGraph = resolveDependencyGraph([
  { id: 'a', dependsOn: ['b'], state: 'open', evidenceRef: 'github://pr/a/head' },
  { id: 'b', dependsOn: ['a'], state: 'open', evidenceRef: 'github://pr/b/head' },
], 'a');
assert.strictEqual(cycleGraph.targetStatus, 'blocked');
assert.strictEqual(evaluateConveyorConfidence(dimensions, cycleGraph).decision, 'blocked');


const unrelatedFailureGraph = resolveDependencyGraph([
  { id: 'target', dependsOn: [], state: 'open', evidenceRef: 'github://pr/target/head' },
  { id: 'unrelated', dependsOn: ['missing-unrelated-parent'], state: 'open', evidenceRef: 'github://pr/unrelated/head' },
], 'target');
assert.strictEqual(unrelatedFailureGraph.graphIntegrityOk, false);
assert.strictEqual(unrelatedFailureGraph.targetOk, true);
assert.strictEqual(unrelatedFailureGraph.targetStatus, 'ready');
assert.strictEqual(evaluateConveyorConfidence(dimensions, unrelatedFailureGraph).mergeEligible, true);

const mergeOrderViolation = resolveDependencyGraph([
  { id: 'parent', dependsOn: [], state: 'open', evidenceRef: 'github://pr/parent/head' },
  { id: 'child', dependsOn: ['parent'], state: 'merged_and_verified', mergeSha: parentMergeSha, mainSha: verifiedMainSha, evidenceRef: 'github://pr/child/merge' },
], 'child');
assert.strictEqual(mergeOrderViolation.targetStatus, 'blocked');

const cycleWithDownstream = resolveDependencyGraph([
  { id: 'a', dependsOn: ['b'], state: 'open', evidenceRef: 'github://pr/a/head' },
  { id: 'b', dependsOn: ['a'], state: 'open', evidenceRef: 'github://pr/b/head' },
  { id: 'downstream', dependsOn: ['b'], state: 'open', evidenceRef: 'github://pr/downstream/head' },
], 'downstream');
assert.deepStrictEqual(cycleWithDownstream.cycleNodes, ['a', 'b']);
assert.strictEqual(cycleWithDownstream.targetStatus, 'blocked');

const unverifiedMergeGraph = resolveDependencyGraph([
  { id: 'parent', dependsOn: [], state: 'merged_unverified', evidenceRef: 'github://pr/parent/merge' },
  { id: 'child', dependsOn: ['parent'], state: 'open', evidenceRef: 'github://pr/child/head' },
], 'child');
assert.strictEqual(unverifiedMergeGraph.targetStatus, 'unknown');

const noRef = { ...dimensions, checks: { status: 'pass' } };
const noRefResult = evaluateConveyorConfidence(noRef, graphReady);
assert.strictEqual(noRefResult.decision, 'unknown');
assert.strictEqual(noRefResult.mergeEligible, false);
assert(noRefResult.problems.some(x => x.includes('pass claim has no evidence reference')));

const pendingChecks = { ...dimensions, checks: { status: 'pending', evidenceRef: 'github://checks/current-head' } };
assert.strictEqual(evaluateConveyorConfidence(pendingChecks, graphReady).decision, 'waiting');

const failedGuard = { ...dimensions, mergeGuard: { status: 'fail', evidenceRef: 'github://merge-guard/failure' } };
const failedGuardResult = evaluateConveyorConfidence(failedGuard, graphReady);
assert.strictEqual(failedGuardResult.decision, 'blocked');
assert.strictEqual(failedGuardResult.score, 88);
assert.strictEqual(failedGuardResult.mergeEligible, false);

const staleFreshness = { ...dimensions, freshness: { status: 'stale', evidenceRef: 'github://checks/old-head' } };
assert.strictEqual(evaluateConveyorConfidence(staleFreshness, graphReady).decision, 'blocked');
assert.throws(() => resolveDependencyGraph([
  { id: 'same', dependsOn: [], state: 'open', evidenceRef: 'one' },
  { id: 'same', dependsOn: [], state: 'open', evidenceRef: 'two' },
], 'same'), /duplicate dependency node/);

console.log('admission-policy + conveyor-confidence: dependency and evidence assertions passed');
