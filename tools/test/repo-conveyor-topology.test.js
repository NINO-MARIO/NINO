'use strict';

const assert = require('assert');
const {
  planRepositoryTopology,
  evaluateBaseMigration,
  scheduleIndependentLanes,
  cleanPath,
  overlaps,
} = require('../repo-conveyor-topology');

const plan = planRepositoryTopology([
  { id: 'core', paths: ['src/core/'], dependsOn: [], concernKey: 'runtime', foldable: true },
  { id: 'runtime-tests', paths: ['tests/runtime.test.js'], dependsOn: ['core'], concernKey: 'runtime' },
  { id: 'docs', paths: ['docs/guide.md'], dependsOn: [], concernKey: 'docs' },
  { id: 'readme', paths: ['docs/guide.md'], dependsOn: [], concernKey: 'docs' },
  { id: 'same-feature-a', paths: ['src/a.js'], dependsOn: [], concernKey: 'feature-x', foldable: true },
  { id: 'same-feature-b', paths: ['src/b.js'], dependsOn: [], concernKey: 'feature-x', foldable: true },
]);
assert.strictEqual(plan.ok, true);
assert.deepStrictEqual(plan.order, ['core', 'docs', 'readme', 'runtime-tests', 'same-feature-a', 'same-feature-b']);
assert.strictEqual(plan.placements.find(x => x.id === 'runtime-tests').strategy, 'stack');
assert.strictEqual(plan.placements.find(x => x.id === 'readme').strategy, 'serialize');
assert.strictEqual(plan.placements.find(x => x.id === 'same-feature-a').strategy, 'fold_candidate');
assert.strictEqual(plan.collisions.length, 1);

const independent = planRepositoryTopology([
  { id: 'a', paths: ['src/a.js'], dependsOn: [] },
  { id: 'b', paths: ['src/b.js'], dependsOn: [] },
]);
const schedule = scheduleIndependentLanes([
  { id: 'a', state: 'ready' }, { id: 'b', state: 'ready' },
], independent);
assert.deepStrictEqual(schedule.runnable, ['a', 'b']);

const missing = planRepositoryTopology([
  { id: 'child', paths: ['src/child.js'], dependsOn: ['missing-parent'] },
]);
assert.strictEqual(missing.ok, false);
assert.deepStrictEqual(missing.blockedItems, ['child']);

const cycle = planRepositoryTopology([
  { id: 'a', paths: ['src/a.js'], dependsOn: ['b'] },
  { id: 'b', paths: ['src/b.js'], dependsOn: ['a'] },
]);
assert.strictEqual(cycle.ok, false);
assert.deepStrictEqual(cycle.cycleNodes, ['a', 'b']);

assert.strictEqual(cleanPath('./src//a.js'), 'src/a.js');
assert.strictEqual(overlaps('src/core', 'src/core/index.js'), true);
assert.throws(() => cleanPath('../secret'), /unsafe repository path/);
assert.throws(() => cleanPath('./'), /empty repository path/);

const cycleWithDescendant = planRepositoryTopology([
  { id: 'cycle-a', paths: ['src/a.js'], dependsOn: ['cycle-b'] },
  { id: 'cycle-b', paths: ['src/b.js'], dependsOn: ['cycle-a'] },
  { id: 'downstream', paths: ['src/downstream.js'], dependsOn: ['cycle-b'] },
]);
assert.deepStrictEqual(cycleWithDescendant.cycleNodes, ['cycle-a', 'cycle-b']);
assert.deepStrictEqual(cycleWithDescendant.blockedItems, ['cycle-a', 'cycle-b', 'downstream']);


const shaA = 'a'.repeat(40), shaB = 'b'.repeat(40), shaC = 'c'.repeat(40);
const move = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaA,
  targetBaseSha: shaB,
  mergeBaseSha: shaB,
  currentTargetMergeBaseSha: shaA,
  dependencySatisfied: true,
  dependencyEvidenceRef: 'github:parent-pr:verified-head',
  pathConflicts: [],
  pathEvidenceRef: 'github:compare:target-to-source',
});
assert.strictEqual(move.decision, 'retarget_candidate');
assert.strictEqual(move.safeToRetarget, true);
assert.strictEqual(move.invalidatesEvidence, true);
assert(move.requiredAfterMove.includes('re-run Merge Guard and all required status checks'));

const unsafeMove = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaA,
  targetBaseSha: shaB,
  mergeBaseSha: shaA,
  currentTargetMergeBaseSha: shaA,
  dependencySatisfied: false,
  dependencyEvidenceRef: 'github:parent-pr:unverified',
  pathConflicts: ['src/shared.js'],
  pathEvidenceRef: 'github:compare:conflicting-paths',
});
assert.strictEqual(unsafeMove.decision, 'blocked');
assert.strictEqual(unsafeMove.safeToRetarget, false);


const backwardsMove = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaB,
  targetBaseSha: shaA,
  mergeBaseSha: shaA,
  currentTargetMergeBaseSha: shaA,
  dependencySatisfied: true,
  dependencyEvidenceRef: 'github:parent-pr:verified-head',
  pathConflicts: [],
  pathEvidenceRef: 'github:compare:target-to-source',
});
assert.strictEqual(backwardsMove.decision, 'blocked');
assert(backwardsMove.blockers.includes('current base is not proven as an ancestor of the target base'));

const missingEvidenceMove = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaA,
  targetBaseSha: shaB,
  mergeBaseSha: shaB,
  currentTargetMergeBaseSha: shaA,
  dependencySatisfied: true,
  pathConflicts: [],
});
assert.strictEqual(missingEvidenceMove.decision, 'blocked');
assert(missingEvidenceMove.blockers.some(x => x.includes('evidence reference is missing')));

const unchanged = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaA,
  targetBaseSha: shaA,
});
assert.strictEqual(unchanged.decision, 'keep_base');

console.log('repo-conveyor-topology: topology, migration, collision and lane assertions passed');
