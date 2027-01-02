'use strict';

// Pure policy/state-machine layer for scoped Terminal Agent candidate work.
// It performs no Git, shell, network, GitHub, merge, or filesystem operation.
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
  return {
    taskId: input.taskId,
    objective: input.objective.trim(),
    acceptanceCriteria: [...input.acceptanceCriteria],
    allowedPaths: [...input.allowedPaths],
    requiredGates: [...input.requiredGates],
    targetBranch: 'main',
    baseSha: input.baseSha,
    riskTier: input.riskTier,
    repairAttempts: 0,
    repairInProgress: false,
    failureSignatures: [],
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
      next.repairInProgress = task.state === 'repairing';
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
      if (task.repairInProgress === true) {
        if (!task.lastFailure || evidence.headSha === task.lastFailure.headSha ||
            evidence.diffDigest === task.lastFailure.candidateDiffDigest) {
          fail('repair must produce a new candidate SHA and a changed diff');
        }
        requireText(evidence.repairNote, 'repairNote', 16);
        if (evidence.repairNote.length > 1000) fail('repairNote exceeds 1000 characters');
        next.lastRepair = {
          fromHeadSha: task.lastFailure.headSha,
          toHeadSha: evidence.headSha,
          fromDiffDigest: task.lastFailure.candidateDiffDigest,
          toDiffDigest: evidence.diffDigest,
          note: evidence.repairNote.trim(),
        };
      }
      next.headSha = evidence.headSha;
      next.diffDigest = evidence.diffDigest;
      next.changedPaths = [...new Set(evidence.changedPaths)].sort();
      next.repairInProgress = false;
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
      requireDigest(evidence.failureDigest, 'failureDigest');
      requireList(evidence.failedGates, 'failedGates');
      if (evidence.headSha !== task.headSha) fail('failure evidence is for a different head SHA');
      if (!Number.isSafeInteger(task.repairAttempts) || task.repairAttempts < 0 ||
          task.repairAttempts >= Number.MAX_SAFE_INTEGER) {
        fail('repair attempt counter is invalid or exhausted its safe integer range');
      }
      const normalizedFailedGates = [...new Set(evidence.failedGates.map(gate => gate.trim()))].sort();
      const failureSignature = JSON.stringify({
        failureDigest: evidence.failureDigest.toLowerCase(),
        failedGates: normalizedFailedGates,
      });
      const priorFailureSignatures = Array.isArray(task.failureSignatures) ? task.failureSignatures : [];
      const repeatedFailure = priorFailureSignatures.includes(failureSignature);
      next.failureSignatures = [...priorFailureSignatures, failureSignature];
      next.repairAttempts += 1;
      next.lastFailure = {
        ...evidence,
        failureDigest: evidence.failureDigest.toLowerCase(),
        failedGates: normalizedFailedGates,
        candidateDiffDigest: task.diffDigest,
      };
      next.prNumber = null;
      next.repairInProgress = false;
      if (repeatedFailure) {
        next.state = 'blocked';
        next.blockReason = 'identical failure evidence recurred after a new candidate; inspect the root cause before retrying';
      } else {
        next.state = 'repairing';
        delete next.blockReason;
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

  const detail = { state: next.state, repairAttempts: next.repairAttempts };
  if (event === 'candidate_ready' && next.lastRepair) {
    detail.repair = { ...next.lastRepair };
  }
  if (event === 'checks_failed' && next.lastFailure) {
    detail.failure = {
      headSha: next.lastFailure.headSha,
      diffDigest: next.lastFailure.candidateDiffDigest,
      failureDigest: next.lastFailure.failureDigest,
      failedGates: [...next.lastFailure.failedGates],
    };
  }
  return append(next, event, detail);
}


const CONFIDENCE_DIMENSIONS = Object.freeze({
  identity: 12,
  freshness: 15,
  checks: 18,
  trustedAdmission: 12,
  mergeGuard: 12,
  reviews: 8,
  dependencies: 8,
  branchPolicy: 8,
  diffReview: 4,
  pathScope: 3,
});
const DEPENDENCY_STATES = new Set([
  'open', 'draft', 'merged_and_verified', 'merged_unverified', 'blocked', 'unknown', 'closed',
]);
const EVIDENCE_STATES = new Set(['pass', 'fail', 'pending', 'stale', 'unknown']);
const FULL_SHA = /^[a-f0-9]{40}$/i;

function resolveDependencyGraph(nodes, targetId) {
  if (!Array.isArray(nodes) || nodes.length === 0) fail('dependency nodes must be a non-empty array');
  const byId = new Map();
  for (const node of nodes) {
    if (!node || typeof node.id !== 'string' || !node.id.trim()) fail('dependency node id is required');
    if (byId.has(node.id)) fail('duplicate dependency node: ' + node.id);
    if (!Array.isArray(node.dependsOn) || node.dependsOn.some(x => typeof x !== 'string' || !x.trim())) {
      fail('dependsOn must be an array of non-empty node IDs');
    }
    if (!DEPENDENCY_STATES.has(node.state)) fail('invalid dependency state for ' + node.id);
    if (typeof node.evidenceRef !== 'string' || !node.evidenceRef.trim()) {
      fail('dependency node requires a live evidenceRef: ' + node.id);
    }
    if (node.state === 'merged_and_verified') {
      if (!FULL_SHA.test(node.mergeSha || '') || !FULL_SHA.test(node.mainSha || '')) {
        fail('merged_and_verified dependency requires mergeSha and mainSha: ' + node.id);
      }
    }
    byId.set(node.id, { ...node, dependsOn: [...new Set(node.dependsOn)] });
  }
  if (typeof targetId !== 'string' || !byId.has(targetId)) fail('target dependency node is missing');

  const indegree = new Map();
  const dependents = new Map();
  const missing = [];
  for (const [id, node] of byId) {
    let degree = 0;
    for (const depId of node.dependsOn) {
      if (!byId.has(depId)) {
        missing.push({ nodeId: id, dependencyId: depId });
        continue;
      }
      degree += 1;
      if (!dependents.has(depId)) dependents.set(depId, []);
      dependents.get(depId).push(id);
    }
    indegree.set(id, degree);
  }

  // Kahn ordering gives a deterministic parent-first execution order.
  const queue = [...byId.keys()].filter(id => indegree.get(id) === 0).sort();
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const child of dependents.get(id) || []) {
      indegree.set(child, indegree.get(child) - 1);
      if (indegree.get(child) === 0) {
        queue.push(child);
        queue.sort();
      }
    }
  }

  // Find actual cycle members; nodes merely downstream from a cycle are not mislabeled as cycle members.
  const color = new Map();
  const stack = [];
  const cycleSet = new Set();
  function visit(id) {
    color.set(id, 1);
    stack.push(id);
    for (const depId of byId.get(id).dependsOn) {
      if (!byId.has(depId)) continue;
      const state = color.get(depId) || 0;
      if (state === 0) visit(depId);
      else if (state === 1) {
        const cycleStart = stack.lastIndexOf(depId);
        for (const member of stack.slice(cycleStart)) cycleSet.add(member);
      }
    }
    stack.pop();
    color.set(id, 2);
  }
  for (const id of byId.keys()) if (!color.has(id)) visit(id);
  const cycleNodes = [...cycleSet].sort();

  const statusById = new Map();
  const blockers = [];
  for (const id of cycleNodes) {
    statusById.set(id, 'blocked');
    blockers.push({ nodeId: id, state: 'blocked', reason: 'dependency cycle detected' });
  }

  function classifyNode(id) {
    const node = byId.get(id);
    const depStates = node.dependsOn.map(depId => byId.has(depId) ? statusById.get(depId) || 'unknown' : 'unknown');
    const hasMissing = node.dependsOn.some(depId => !byId.has(depId));
    const allParentsVerified = node.dependsOn.every(depId => byId.has(depId) && statusById.get(depId) === 'merged_and_verified');

    if (node.state === 'blocked' || node.state === 'closed') return { status: 'blocked', reason: 'PR is blocked or closed' };
    if (node.state === 'unknown' || node.state === 'merged_unverified') return { status: 'unknown', reason: 'PR state or merge ancestry is unverified' };
    if (node.state === 'draft') return { status: 'waiting', reason: 'PR is still Draft' };

    if (node.state === 'merged_and_verified') {
      if (allParentsVerified) return { status: 'merged_and_verified', reason: null };
      if (hasMissing || depStates.includes('unknown')) return { status: 'unknown', reason: 'merged PR has an unverified or missing prerequisite' };
      if (depStates.includes('blocked')) return { status: 'blocked', reason: 'merged PR dependency chain contains a blocked prerequisite' };
      return { status: 'blocked', reason: 'merge order violation: PR was merged before its prerequisites were verified' };
    }

    if (allParentsVerified) return { status: 'ready', reason: null };
    if (depStates.includes('blocked')) return { status: 'blocked', reason: 'a prerequisite is blocked' };
    if (hasMissing || depStates.includes('unknown')) return { status: 'unknown', reason: 'a prerequisite is missing or unverified' };
    return { status: 'waiting', reason: 'a prerequisite is not yet merged and verified' };
  }

  // First classify the acyclic portion in topological order.
  for (const id of order) {
    if (statusById.has(id)) continue;
    const result = classifyNode(id);
    statusById.set(id, result.status);
    if (result.reason) blockers.push({ nodeId: id, state: result.status, reason: result.reason });
  }

  // Resolve descendants of cycles after their parents have been marked blocked.
  const unresolved = [...byId.keys()].filter(id => !statusById.has(id));
  let remaining = unresolved.length;
  while (remaining > 0) {
    let progressed = false;
    for (const id of unresolved) {
      if (statusById.has(id)) continue;
      const node = byId.get(id);
      if (node.dependsOn.some(depId => byId.has(depId) && !statusById.has(depId))) continue;
      const result = classifyNode(id);
      statusById.set(id, result.status);
      if (result.reason) blockers.push({ nodeId: id, state: result.status, reason: result.reason });
      progressed = true;
      remaining -= 1;
    }
    if (!progressed) {
      for (const id of unresolved) {
        if (statusById.has(id)) continue;
        statusById.set(id, 'unknown');
        blockers.push({ nodeId: id, state: 'unknown', reason: 'dependency status could not be resolved' });
        remaining -= 1;
      }
    }
  }

  // Only the target and its ancestors determine whether this lane can advance.
  // A broken, unrelated lane must not freeze independent work.
  const closure = new Set();
  function collectAncestors(id) {
    if (closure.has(id)) return;
    closure.add(id);
    for (const depId of byId.get(id).dependsOn) if (byId.has(depId)) collectAncestors(depId);
  }
  collectAncestors(targetId);
  const targetHasMissing = missing.some(item => closure.has(item.nodeId));
  const targetHasCycle = cycleNodes.some(id => closure.has(id));
  const targetStatus = statusById.get(targetId) || 'unknown';
  const targetOk = !targetHasMissing && !targetHasCycle &&
    (targetStatus === 'ready' || targetStatus === 'waiting' || targetStatus === 'merged_and_verified');

  return {
    ok: targetOk,
    targetOk,
    graphIntegrityOk: missing.length === 0 && cycleNodes.length === 0,
    order,
    cycleNodes,
    missingDependencies: missing,
    targetId,
    targetStatus,
    targetEvidenceRef: byId.get(targetId).evidenceRef,
    blockers,
  };
}

function evaluateConveyorConfidence(evidence, dependencyResolution) {
  const problems = [];
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) {
    return { decision: 'unknown', score: 0, scoreMeaning: 'weighted evidence completeness, not probability', problems: ['evidence object is missing'] };
  }
  const weights = CONFIDENCE_DIMENSIONS;
  let score = 0;
  const dimensions = {};
  for (const [name, weight] of Object.entries(weights)) {
    let status;
    let evidenceRef;
    if (name === 'dependencies') {
      evidenceRef = dependencyResolution && dependencyResolution.targetEvidenceRef;
      if (dependencyResolution && dependencyResolution.ok === true && dependencyResolution.targetStatus === 'ready' &&
          typeof evidenceRef === 'string' && evidenceRef.trim()) status = 'pass';
      else if (dependencyResolution && dependencyResolution.targetStatus === 'waiting') status = 'pending';
      else if (dependencyResolution && dependencyResolution.targetStatus === 'blocked') status = 'fail';
      else status = 'unknown';
    } else {
      const item = evidence[name];
      status = item && EVIDENCE_STATES.has(item.status) ? item.status : 'unknown';
      evidenceRef = item && item.evidenceRef;
      if (status === 'pass' && (typeof evidenceRef !== 'string' || !evidenceRef.trim())) {
        status = 'unknown';
        problems.push(name + ': pass claim has no evidence reference');
      }
    }
    dimensions[name] = { status, weight, evidenceRef: typeof evidenceRef === 'string' ? evidenceRef : null };
    if (status === 'pass') score += weight;
    else problems.push(name + ': ' + status);
  }

  const states = Object.values(dimensions).map(x => x.status);
  let decision = 'ready';
  if (states.some(s => s === 'fail' || s === 'stale')) decision = 'blocked';
  else if (states.includes('pending')) decision = 'waiting';
  else if (states.includes('unknown')) decision = 'unknown';

  return {
    decision,
    score,
    maxScore: 100,
    scoreMeaning: 'weighted evidence completeness, not probability; a high partial score never overrides a failed or missing hard gate',
    mergeEligible: decision === 'ready' && score === 100,
    dimensions,
    problems,
  };
}

module.exports = { STATES, createTask, evaluatePromotion, resolveDependencyGraph, evaluateConveyorConfidence, CONFIDENCE_DIMENSIONS, transition };
