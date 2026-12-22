'use strict';

// Pure policy/state-machine layer for bounded Terminal Agent candidate work.
// It performs no Git, shell, network, GitHub, merge, or filesystem operation.
const MAX_REPAIR_ATTEMPTS = 3;
const STATES = Object.freeze([
  'planned', 'workspace_ready', 'implementing', 'verifying',
  'repairing', 'candidate_admitted', 'pr_verifying',
  'merge_ready', 'merged', 'blocked', 'cancelled',
]);
const RISK_TIERS = new Set(['tier0', 'tier1', 'tier2', 'tier3']);
const STANDARD_REQUIRED_GATES = Object.freeze([
  'provenance', 'necessity', 'static', 'file-roles', 'regression-scope',
  'evidence-integrity', 'architecture', 'capability', 'targeted-tests', 'security-scope',
]);
const DEEP_REQUIRED_GATES = Object.freeze([
  'provenance', 'necessity', 'static', 'file-roles', 'regression-scope',
  'evidence-integrity', 'architecture', 'capability', 'targeted-tests',
  'security-scope', 'security-deep', 'runtime-compatibility',
]);
const SHA = /^[a-f0-9]{40}$/i;

function fail(message) { throw new TypeError(message); }
function requireSha(value, label) {
  if (typeof value !== 'string' || !SHA.test(value)) fail(label + ' must be a full 40-character SHA-1');
}
function requireDigest(value, label) {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value)) {
    fail(label + ' must be a full SHA-1 or SHA-256 digest');
  }
}
function requireText(value, label, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min) fail(label + ' is missing or too short');
}
function requireList(value, label) {
  if (!Array.isArray(value) || value.length === 0 || value.some(x => typeof x !== 'string' || !x.trim())) {
    fail(label + ' must be a non-empty string array');
  }
}
function safePath(value) {
  return typeof value === 'string' && value.length > 0 && !value.startsWith('/') &&
    !value.includes('\\') && !value.split('/').includes('..');
}
function allGatesPass(gates, required) {
  if (!gates || typeof gates !== 'object' || Array.isArray(gates)) return false;
  return required.every(name => gates[name] === 'success');
}
function pathAllowed(candidatePath, allowedPaths) {
  return allowedPaths.some(scope => scope.endsWith('/') ? candidatePath.startsWith(scope) : candidatePath === scope);
}
function append(task, event, detail = {}) {
  return {
    ...task,
    history: [...task.history, { event, at: new Date().toISOString(), detail }],
  };
}

function createTask(input) {
  if (!input || typeof input !== 'object') fail('task input is required');
  requireText(input.taskId, 'taskId');
  requireText(input.objective, 'objective', 12);
  requireList(input.acceptanceCriteria, 'acceptanceCriteria');
  requireList(input.allowedPaths, 'allowedPaths');
  requireList(input.requiredGates, 'requiredGates');
  requireSha(input.baseSha, 'baseSha');
  if (input.targetBranch !== 'main') fail('targetBranch must be main');
  if (!RISK_TIERS.has(input.riskTier)) fail('riskTier must be tier0, tier1, tier2, or tier3');
  if (input.riskTier !== 'tier0' &&
      STANDARD_REQUIRED_GATES.some(name => !input.requiredGates.includes(name))) {
    fail('Tier 1+ requires the complete standard admission gate set');
  }
  if ((input.riskTier === 'tier2' || input.riskTier === 'tier3') &&
      DEEP_REQUIRED_GATES.some(name => !input.requiredGates.includes(name))) {
    fail('Tier 2/3 requires the complete deep admission gate set');
  }
  if (!input.allowedPaths.every(safePath)) fail('allowedPaths contains an unsafe repository path');
  const maxRepairAttempts = input.maxRepairAttempts === undefined ? MAX_REPAIR_ATTEMPTS : input.maxRepairAttempts;
  if (!Number.isInteger(maxRepairAttempts) || maxRepairAttempts < 1 || maxRepairAttempts > MAX_REPAIR_ATTEMPTS) {
    fail('maxRepairAttempts must be between 1 and ' + MAX_REPAIR_ATTEMPTS);
  }
  return {
    taskId: input.taskId,
    objective: input.objective.trim(),
    acceptanceCriteria: [...input.acceptanceCriteria],
    allowedPaths: [...input.allowedPaths],
    requiredGates: [...input.requiredGates],
    targetBranch: 'main',
    baseSha: input.baseSha,
    riskTier: input.riskTier,
    maxRepairAttempts,
    repairAttempts: 0,
    candidateBranch: null,
    headSha: null,
    diffDigest: null,
    prNumber: null,
    state: 'planned',
    history: [{ event: 'task_created', at: new Date().toISOString(), detail: {} }],
  };
}

function evaluatePromotion(task, evidence, now = Date.now()) {
  const problems = [];
  if (!evidence || typeof evidence !== 'object') return { accepted: false, problems: ['promotion evidence missing'] };
  try { requireSha(evidence.headSha, 'headSha'); } catch (e) { problems.push(e.message); }
  try { requireSha(evidence.baseSha, 'baseSha'); } catch (e) { problems.push(e.message); }
  try { requireSha(evidence.mainSha, 'mainSha'); } catch (e) { problems.push(e.message); }
  try { requireSha(evidence.rollbackPlanSha, 'rollbackPlanSha'); } catch (e) { problems.push(e.message); }
  try { requireDigest(evidence.diffReviewDigest, 'diffReviewDigest'); } catch (e) { problems.push(e.message); }
  if (evidence.rollbackPlanSha !== task.rollbackPlanSha) problems.push('rollback plan evidence does not match the admitted candidate');
  if (evidence.diffReviewDigest !== task.diffReviewDigest) problems.push('diff review evidence does not match the admitted candidate');
  if (task.riskTier === 'tier0') problems.push('Tier 0 is read-only and cannot be promoted as a code change');
  if (evidence.headSha !== task.headSha) problems.push('PR checks do not match the current candidate head');
  if (evidence.diffDigest !== task.diffDigest) problems.push('PR evidence diff digest does not match the admitted candidate');
  if (evidence.baseSha !== task.baseSha || evidence.mainSha !== task.baseSha) problems.push('main/base moved; rebuild or rebase and rerun evidence');
  if (evidence.behindBy !== 0) problems.push('PR is not up to date with main');
  if (evidence.mergeGuardPass !== true) problems.push('Merge Guard did not pass');
  if (!allGatesPass(evidence.gates, task.requiredGates)) problems.push('one or more required PR gates are missing, skipped, stale, or not successful');

  const protection = evidence.mainProtection || {};
  for (const key of ['rulesetActive', 'requirePullRequest', 'requiredChecksEnforced', 'strictUpToDate', 'blockForcePush', 'blockDeletion']) {
    if (protection[key] !== true) problems.push('main protection missing: ' + key);
  }
  if (protection.bypassActorCount !== 0) problems.push('main ruleset must not contain bypass actors');

  if (task.riskTier === 'tier1' && evidence.diffReviewed !== true) problems.push('Tier 1 requires a reviewed diff');
  if (task.riskTier === 'tier2' || task.riskTier === 'tier3') {
    try { requireDigest(evidence.testMatrixDigest, 'testMatrixDigest'); } catch (e) { problems.push(e.message); }
    try { requireDigest(evidence.auditRecordDigest, 'auditRecordDigest'); } catch (e) { problems.push(e.message); }
    if (evidence.testMatrixDigest !== task.testMatrixDigest) problems.push('test matrix evidence does not match the admitted candidate');
    if (evidence.auditRecordDigest !== task.auditRecordDigest) problems.push('audit evidence does not match the admitted candidate');
  }
  if (task.riskTier === 'tier3') {
    const auth = evidence.ownerAuthorization || {};
    if (auth.taskId !== task.taskId || auth.headSha !== task.headSha || auth.action !== 'merge') {
      problems.push('Tier 3 requires owner authorization scoped to this task, head SHA, and merge action');
    } else {
      const expiry = Date.parse(auth.expiresAt || '');
      if (!Number.isFinite(expiry) || expiry <= now) problems.push('Tier 3 owner authorization is expired or invalid');
    }
  }
  return { accepted: problems.length === 0, problems };
}

function transition(task, event, evidence = {}, options = {}) {
  if (!task || !STATES.includes(task.state)) fail('invalid task state');
  if (typeof event !== 'string') fail('event is required');
  const next = { ...task, history: [...task.history] };

  switch (event) {
    case 'workspace_created': {
      if (task.riskTier === 'tier0') fail('Tier 0 is read-only and cannot create a candidate workspace');
      if (task.state !== 'planned') fail('workspace_created is only valid from planned');
      requireText(evidence.candidateBranch, 'candidateBranch');
      if (!/^candidate\/[A-Za-z0-9._/-]+$/.test(evidence.candidateBranch) ||
          evidence.candidateBranch.includes('..') || evidence.candidateBranch.includes('//') ||
          evidence.candidateBranch.endsWith('/')) {
        fail('candidate branch must use a safe candidate/ namespace');
      }
      requireSha(evidence.baseSha, 'baseSha');
      if (evidence.baseSha !== task.baseSha) fail('workspace base must equal the task base SHA');
      next.candidateBranch = evidence.candidateBranch;
      next.state = 'workspace_ready';
      break;
    }
    case 'implementation_started': {
      if (task.state !== 'workspace_ready' && task.state !== 'repairing') fail('implementation_started requires workspace_ready or repairing');
      next.state = 'implementing';
      break;
    }
    case 'candidate_ready': {
      if (task.state !== 'implementing') fail('candidate_ready requires implementing');
      requireSha(evidence.headSha, 'headSha');
      requireDigest(evidence.diffDigest, 'diffDigest');
      requireList(evidence.changedPaths, 'changedPaths');
      if (evidence.changedPaths.some(p => !safePath(p) || !pathAllowed(p, task.allowedPaths))) {
        fail('candidate changed a path outside the task allowedPaths');
      }
      next.headSha = evidence.headSha;
      next.diffDigest = evidence.diffDigest;
      next.changedPaths = [...new Set(evidence.changedPaths)].sort();
      next.state = 'verifying';
      break;
    }
    case 'candidate_checks_passed': {
      if (task.state !== 'verifying') fail('candidate_checks_passed requires verifying');
      requireSha(evidence.headSha, 'headSha');
      requireSha(evidence.baseSha, 'baseSha');
      requireSha(evidence.currentMainSha, 'currentMainSha');
      requireDigest(evidence.diffDigest, 'diffDigest');
      if (evidence.headSha !== task.headSha) fail('candidate evidence is for a different head SHA');
      if (evidence.diffDigest !== task.diffDigest) fail('candidate evidence diff digest is stale');
      if (evidence.baseSha !== task.baseSha || evidence.currentMainSha !== task.baseSha) fail('candidate evidence base is stale');
      if (!allGatesPass(evidence.gates, task.requiredGates)) fail('every required candidate gate must be success; skipped is not pass');
      if (task.riskTier !== 'tier0') {
        requireSha(evidence.rollbackPlanSha, 'rollbackPlanSha');
        requireDigest(evidence.diffReviewDigest, 'diffReviewDigest');
        next.rollbackPlanSha = evidence.rollbackPlanSha;
        next.diffReviewDigest = evidence.diffReviewDigest;
      }
      if (task.riskTier === 'tier2' || task.riskTier === 'tier3') {
        requireDigest(evidence.testMatrixDigest, 'testMatrixDigest');
        requireDigest(evidence.auditRecordDigest, 'auditRecordDigest');
        next.testMatrixDigest = evidence.testMatrixDigest;
        next.auditRecordDigest = evidence.auditRecordDigest;
      }
      next.state = 'candidate_admitted';
      next.candidateEvidence = { ...evidence };
      break;
    }
    case 'checks_failed': {
      if (task.state !== 'verifying' && task.state !== 'pr_verifying') fail('checks_failed requires a verification state');
      requireSha(evidence.headSha, 'headSha');
      requireText(evidence.failureDigest, 'failureDigest', 16);
      requireList(evidence.failedGates, 'failedGates');
      if (evidence.headSha !== task.headSha) fail('failure evidence is for a different head SHA');
      next.repairAttempts += 1;
      next.lastFailure = { ...evidence };
      next.prNumber = null;
      if (next.repairAttempts >= task.maxRepairAttempts) {
        next.state = 'blocked';
        next.blockReason = 'repair attempt limit reached; preserve failure evidence and stop';
      } else {
        next.state = 'repairing';
      }
      break;
    }
    case 'pr_opened': {
      if (task.state !== 'candidate_admitted') fail('pr_opened requires candidate_admitted');
      if (!Number.isInteger(evidence.prNumber) || evidence.prNumber < 1) fail('valid prNumber is required');
      if (evidence.state !== 'open' || evidence.draft !== false || evidence.base !== 'main') fail('PR must be open, non-draft, and target main');
      requireSha(evidence.headSha, 'headSha');
      if (evidence.headSha !== task.headSha) fail('PR head must equal the admitted candidate head');
      next.prNumber = evidence.prNumber;
      next.state = 'pr_verifying';
      break;
    }
    case 'pr_checks_passed': {
      if (task.state !== 'pr_verifying') fail('pr_checks_passed requires pr_verifying');
      const decision = evaluatePromotion(task, evidence, options.now === undefined ? Date.now() : options.now);
      if (!decision.accepted) {
        // Governance/evidence blockers remain re-evaluable; only the bounded
        // repair ceiling creates a terminal blocked task.
        next.state = 'pr_verifying';
        next.promotionBlockers = decision.problems;
        next.promotionEvidence = null;
        break;
      }
      next.state = 'merge_ready';
      next.promotionEvidence = { ...evidence };
      break;
    }
    case 'merge_confirmed': {
      if (task.state !== 'merge_ready') fail('merge_confirmed requires merge_ready');
      if (evidence.merged !== true || evidence.mainContainsMerge !== true) fail('GitHub merge and target-main ancestry must both be verified');
      requireSha(evidence.mergeCommitSha, 'mergeCommitSha');
      requireSha(evidence.mainShaAfter, 'mainShaAfter');
      next.mergeCommitSha = evidence.mergeCommitSha;
      next.mainShaAfter = evidence.mainShaAfter;
      next.state = 'merged';
      break;
    }
    case 'cancel': {
      if (task.state === 'merged' || task.state === 'blocked' || task.state === 'cancelled') fail('terminal task cannot be cancelled');
      next.state = 'cancelled';
      break;
    }
    default:
      fail('unknown event: ' + event);
  }

  return append(next, event, { state: next.state, repairAttempts: next.repairAttempts });
}

module.exports = { MAX_REPAIR_ATTEMPTS, STATES, createTask, evaluatePromotion, transition };
