'use strict';

const assert = require('assert');
const {
  planRepositoryTopology,
  evaluateBaseMigration,
  reconcileMovingAncestralBase,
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
assert.throws(() => planRepositoryTopology([{ id: '549', paths: ['src/pr.js'], dependsOn: [] }]), /not a PR number or URL/);
assert.deepStrictEqual(plan.order, ['core', 'docs', 'readme', 'runtime-tests', 'same-feature-a', 'same-feature-b']);
assert.strictEqual(plan.placements.find(x => x.id === 'runtime-tests').strategy, 'dependency_wait');
assert.strictEqual(plan.placements.find(x => x.id === 'runtime-tests').base, 'main');
assert(plan.placements.every(x => x.base === 'main'), 'all planned PRs retain the moving main base');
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
const dependencyPlan = planRepositoryTopology([
  { id: 'parent', paths: ['src/parent.js'], dependsOn: [] },
  { id: 'child', paths: ['src/child.js'], dependsOn: ['parent'] },
]);
assert.strictEqual(dependencyPlan.placements.find(x => x.id === 'child').strategy, 'dependency_wait');
assert.strictEqual(dependencyPlan.placements.find(x => x.id === 'child').base, 'main');
const waitingForParent = scheduleIndependentLanes([
  { id: 'parent', state: 'ready' }, { id: 'child', state: 'ready' },
], dependencyPlan);
assert.deepStrictEqual(waitingForParent.runnable, ['parent']);
assert.strictEqual(waitingForParent.waiting[0].id, 'child');
const parentUnverified = scheduleIndependentLanes([
  { id: 'parent', state: 'merged' }, { id: 'child', state: 'ready' },
], dependencyPlan, { currentMainSha: 'f'.repeat(40) });
assert.deepStrictEqual(parentUnverified.runnable, []);
assert.strictEqual(parentUnverified.waiting.find(x => x.id === 'child').id, 'child');
const parentStaleMain = scheduleIndependentLanes([
  { id: 'parent', state: 'merged_and_verified', mergeSha: '1'.repeat(40), mainSha: 'e'.repeat(40), evidenceRef: 'https://github.com/example/merge' },
  { id: 'child', state: 'ready' },
], dependencyPlan, { currentMainSha: 'f'.repeat(40) });
assert.deepStrictEqual(parentStaleMain.runnable, []);
const parentVerified = scheduleIndependentLanes([
  { id: 'parent', state: 'merged_and_verified', mergeSha: '1'.repeat(40), mainSha: 'f'.repeat(40), evidenceRef: 'https://github.com/example/merge' },
  { id: 'child', state: 'ready' },
], dependencyPlan, { currentMainSha: 'f'.repeat(40) });
assert.deepStrictEqual(parentVerified.runnable, ['child']);


const missing = planRepositoryTopology([
  { id: 'child', paths: ['src/child.js'], dependsOn: ['missing-parent'] },
]);
assert.strictEqual(missing.ok, false);
assert.deepStrictEqual(missing.blockedItems, ['child']);
assert.strictEqual(missing.placements.find(x => x.id === 'child').strategy, 'blocked');

const cycle = planRepositoryTopology([
  { id: 'a', paths: ['src/a.js'], dependsOn: ['b'] },
  { id: 'b', paths: ['src/b.js'], dependsOn: ['a'] },
]);
assert.strictEqual(cycle.ok, false);
assert.deepStrictEqual(cycle.cycleNodes, ['a', 'b']);
assert.strictEqual(cycle.placements.length, 2);
assert(cycle.placements.every(x => x.strategy === 'blocked'));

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
assert.strictEqual(cycleWithDescendant.placements.length, 3);
assert(cycleWithDescendant.placements.every(x => x.strategy === 'blocked'));


const shaA = 'a'.repeat(40), shaB = 'b'.repeat(40), shaC = 'c'.repeat(40);
const move = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaA,
  targetBaseSha: shaB,
  mergeBaseSha: shaB,
  currentBaseTargetMergeBaseSha: shaA,
  dependencySatisfied: true,
  pathConflicts: [],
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
  currentBaseTargetMergeBaseSha: shaA,
  dependencySatisfied: false,
  pathConflicts: ['src/shared.js'],
});
assert.strictEqual(unsafeMove.decision, 'blocked');
assert.strictEqual(unsafeMove.safeToRetarget, false);

const backwardMove = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaB,
  targetBaseSha: shaA,
  currentBaseTargetMergeBaseSha: shaA,
  mergeBaseSha: shaA,
  dependencySatisfied: true,
  pathConflicts: [],
});
assert.strictEqual(backwardMove.decision, 'blocked');
assert(backwardMove.blockers.includes('current base is not proven as an ancestor of the target base'));

const unchanged = evaluateBaseMigration({
  sourceHeadSha: shaC,
  currentBaseSha: shaA,
  targetBaseSha: shaA,
});
assert.strictEqual(unchanged.decision, 'keep_base');


const movingMain = 'd'.repeat(40), priorMain = 'a'.repeat(40), liveHead = 'e'.repeat(40);
const movedBase = reconcileMovingAncestralBase({
  previousMainSha: priorMain,
  currentMainSha: movingMain,
  pullRequests: [
    { workId: 'task-runtime-a', pullRequestNumber: 549, baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 },
    { workId: 'task-runtime-b', pullRequestNumber: 888, baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: priorMain, compareBaseSha: movingMain, compareStatus: 'behind', behindBy: 2 },
  ],
});
assert.strictEqual(movedBase.mainMoved, true);
assert.strictEqual(movedBase.invalidateAllPriorEvidence, true);
assert.strictEqual(movedBase.pullRequests[0].state, 'current_ancestry');
assert.strictEqual(movedBase.pullRequests[0].requiresEvidenceRefresh, true);
assert.strictEqual(movedBase.pullRequests[0].mergeEligibleFromAncestry, false);
assert.strictEqual(movedBase.pullRequests[1].state, 'ancestry_stale');
assert.strictEqual(movedBase.pullRequests[1].action, 'integrate_current_main_then_rerun_evidence');
assert.strictEqual(movedBase.mutationAllowed, false);

const stableBase = reconcileMovingAncestralBase({
  currentMainSha: movingMain,
  pullRequests: [
    { workId: 'task-docs', pullRequestNumber: 549, baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 },
  ],
});
assert.strictEqual(stableBase.ok, true);
assert.strictEqual(stableBase.pullRequests[0].mergeEligibleFromAncestry, true);
assert.strictEqual(stableBase.pullRequests[0].workId, 'task-docs');
assert.strictEqual(stableBase.pullRequests[0].pullRequestNumber, 549);

const historicalBase = reconcileMovingAncestralBase({
  currentMainSha: movingMain,
  pullRequests: [
    { workId: 'task-legacy-parent', pullRequestNumber: 463, baseRef: 'legacy-feature', baseSha: priorMain, headSha: liveHead, mergeBaseSha: priorMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 },
  ],
});
assert.strictEqual(historicalBase.ok, false);
assert.strictEqual(historicalBase.pullRequests[0].state, 'base_mismatch');
assert.strictEqual(historicalBase.pullRequests[0].action, 'plan_retarget_to_live_main');
const staleCompareBase = reconcileMovingAncestralBase({
  currentMainSha: movingMain,
  pullRequests: [
    { workId: 'task-stale-compare', pullRequestNumber: 463, baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: priorMain, compareStatus: 'ahead', behindBy: 0 },
  ],
});
assert.strictEqual(staleCompareBase.pullRequests[0].state, 'compare_base_stale');
assert.strictEqual(staleCompareBase.ok, false);


assert.throws(() => reconcileMovingAncestralBase({ currentMainSha: 'short', pullRequests: [] }), /full 40-character/);
assert.throws(() => reconcileMovingAncestralBase({ currentMainSha: movingMain, pullRequests: [{ id: '549', baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 }] }), /stable workId/);
assert.throws(() => reconcileMovingAncestralBase({ currentMainSha: movingMain, pullRequests: [{ workId: 'task-invalid-pr-locator', pullRequestNumber: 0, baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 }] }), /positive integer/);
assert.throws(() => reconcileMovingAncestralBase({ currentMainSha: movingMain, pullRequests: [
  { workId: 'duplicate-work', baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 },
  { workId: 'duplicate-work', baseRef: 'main', baseSha: movingMain, headSha: liveHead, mergeBaseSha: movingMain, compareBaseSha: movingMain, compareStatus: 'ahead', behindBy: 0 },
]}), /duplicate workId/);

console.log('repo-conveyor-topology: topology, migration, collision and lane assertions passed');
