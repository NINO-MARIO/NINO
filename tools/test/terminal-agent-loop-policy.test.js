'use strict';

const assert = require('assert');
const { createTask, evaluatePromotion, transition, MAX_REPAIR_ATTEMPTS } = require('../terminal-agent-loop-policy');

const BASE = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const DIFF = 'c'.repeat(64);
const ROLLBACK = 'd'.repeat(40);
const MERGE = 'e'.repeat(40);
const MAIN_AFTER = 'f'.repeat(40);
const required = ['static', 'unit', 'security'];

function task(riskTier = 'tier1') {
  return createTask({
    taskId: 'NINO-LOOP-001',
    objective: 'Implement a bounded candidate repair cycle',
    acceptanceCriteria: ['Exact-head evidence is required', 'Promotion fails closed'],
    allowedPaths: ['tools/', 'docs/'],
    requiredGates: required,
    baseSha: BASE,
    targetBranch: 'main',
    riskTier,
  });
}
function candidateReady(t, head = HEAD) {
  let next = transition(t, 'workspace_created', { candidateBranch: 'candidate/terminal-agent/loop-001', baseSha: BASE });
  next = transition(next, 'implementation_started');
  return transition(next, 'candidate_ready', { headSha: head, diffDigest: DIFF });
}
function passedCandidate(t) {
  let next = candidateReady(t);
  return transition(next, 'candidate_checks_passed', {
    headSha: HEAD, baseSha: BASE, currentMainSha: BASE,
    gates: { static: 'success', unit: 'success', security: 'success' },
  });
}
function protection() {
  return {
    rulesetActive: true, requirePullRequest: true, requiredChecksEnforced: true,
    strictUpToDate: true, blockForcePush: true, blockDeletion: true, bypassActorCount: 0,
  };
}
function promotion(t, overrides = {}) {
  return {
    headSha: HEAD, baseSha: BASE, mainSha: BASE, behindBy: 0,
    mergeGuardPass: true, gates: { static: 'success', unit: 'success', security: 'success' },
    mainProtection: protection(), rollbackPlanSha: ROLLBACK, diffReviewed: true,
    ...overrides,
  };
}
function readyForPR(riskTier = 'tier1') {
  let next = passedCandidate(task(riskTier));
  return transition(next, 'pr_opened', { prNumber: 42, state: 'open', draft: false, base: 'main', headSha: HEAD });
}

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok ' + name);
}

check('candidate work must branch from the exact main SHA', () => {
  const t = task();
  assert.throws(() => transition(t, 'workspace_created', { candidateBranch: 'candidate/x', baseSha: '9'.repeat(40) }), /base/);
  assert.throws(() => transition(t, 'workspace_created', { candidateBranch: 'main', baseSha: BASE }), /candidate/);
});

check('candidate checks require exact head/base and every required gate', () => {
  const t = candidateReady(task());
  assert.throws(() => transition(t, 'candidate_checks_passed', {
    headSha: '9'.repeat(40), baseSha: BASE, currentMainSha: BASE,
    gates: { static: 'success', unit: 'success', security: 'success' },
  }), /different head/);
  assert.throws(() => transition(t, 'candidate_checks_passed', {
    headSha: HEAD, baseSha: BASE, currentMainSha: BASE,
    gates: { static: 'success', unit: 'skipped', security: 'success' },
  }), /skipped is not pass/);
});

check('PR must be open, non-draft, main-targeted, and exact-head', () => {
  const t = passedCandidate(task());
  assert.throws(() => transition(t, 'pr_opened', { prNumber: 42, state: 'open', draft: true, base: 'main', headSha: HEAD }), /non-draft/);
  assert.throws(() => transition(t, 'pr_opened', { prNumber: 42, state: 'open', draft: false, base: 'other', headSha: HEAD }), /target main/);
  assert.throws(() => transition(t, 'pr_opened', { prNumber: 42, state: 'open', draft: false, base: 'main', headSha: '9'.repeat(40) }), /admitted candidate/);
});

check('promotion is blocked when main branch protection is absent', () => {
  const t = readyForPR();
  const decision = evaluatePromotion(t, promotion(t, { mainProtection: {} }));
  assert.strictEqual(decision.accepted, false);
  assert(decision.problems.some(x => x.includes('main protection missing')));
  const blocked = transition(t, 'pr_checks_passed', promotion(t, { mainProtection: {} }));
  assert.strictEqual(blocked.state, 'pr_verifying');
  assert(blocked.promotionBlockers.some(x => x.includes('main protection missing')));
  const resumed = transition(blocked, 'pr_checks_passed', promotion(t));
  assert.strictEqual(resumed.state, 'merge_ready');
});

check('promotion requires exact SHA, up-to-date base, Merge Guard, rollback and successful gates', () => {
  const t = readyForPR();
  assert.strictEqual(evaluatePromotion(t, promotion(t)).accepted, true);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { behindBy: 1 })).accepted, false);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { mergeGuardPass: false })).accepted, false);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { headSha: '9'.repeat(40) })).accepted, false);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { rollbackPlanSha: null })).accepted, false);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { gates: { static: 'success', unit: 'success', security: 'skipped' } })).accepted, false);
});

check('Tier 2 requires recorded independent review', () => {
  const t = readyForPR('tier2');
  assert.strictEqual(evaluatePromotion(t, promotion(t)).accepted, false);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { independentReviewApproved: true })).accepted, true);
});

check('Tier 3 requires unexpired owner authorization scoped to task and head', () => {
  const t = readyForPR('tier3');
  const auth = { taskId: t.taskId, headSha: HEAD, action: 'merge', expiresAt: new Date(2000).toISOString() };
  assert.strictEqual(evaluatePromotion(t, promotion(t, { ownerAuthorization: auth }), 1000).accepted, true);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { ownerAuthorization: { ...auth, headSha: '9'.repeat(40) } }), 1000).accepted, false);
  assert.strictEqual(evaluatePromotion(t, promotion(t, { ownerAuthorization: { ...auth, expiresAt: new Date(500).toISOString() } }), 1000).accepted, false);
});

check('failed repair cycles are bounded and stop after three attempts', () => {
  let t = candidateReady(task());
  for (let i = 0; i < MAX_REPAIR_ATTEMPTS - 1; i += 1) {
    t = transition(t, 'checks_failed', { headSha: t.headSha, failedGates: ['unit'], failureDigest: 'failure evidence digest ' + i });
    assert.strictEqual(t.state, 'repairing');
    t = transition(t, 'repair_started');
    t = transition(t, 'candidate_ready', { headSha: String(i + 1).repeat(40), diffDigest: DIFF });
  }
  t = transition(t, 'checks_failed', { headSha: t.headSha, failedGates: ['unit'], failureDigest: 'final failure evidence digest' });
  assert.strictEqual(t.state, 'blocked');
  assert.strictEqual(t.repairAttempts, MAX_REPAIR_ATTEMPTS);
  assert.throws(() => transition(t, 'repair_started'), /repairing/);
});

check('merge completion requires GitHub merge and main ancestry evidence', () => {
  let t = readyForPR();
  t = transition(t, 'pr_checks_passed', promotion(t));
  assert.strictEqual(t.state, 'merge_ready');
  assert.throws(() => transition(t, 'merge_confirmed', { merged: true, mainContainsMerge: false, mergeCommitSha: MERGE, mainShaAfter: MAIN_AFTER }), /ancestry/);
  t = transition(t, 'merge_confirmed', { merged: true, mainContainsMerge: true, mergeCommitSha: MERGE, mainShaAfter: MAIN_AFTER });
  assert.strictEqual(t.state, 'merged');
});

check('candidate policy is pure and exposes no execution or GitHub mutation API', () => {
  const api = require('../terminal-agent-loop-policy');
  assert.deepStrictEqual(Object.keys(api).sort(), ['MAX_REPAIR_ATTEMPTS', 'STATES', 'createTask', 'evaluatePromotion', 'transition'].sort());
  assert.strictEqual(api.STATES.includes('merged'), true);
  assert.strictEqual(api.STATES.includes('blocked'), true);
});

console.log('PASS ' + passed + ' terminal-agent-loop-policy test groups');
