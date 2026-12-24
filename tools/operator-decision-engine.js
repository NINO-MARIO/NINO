'use strict';

// Deterministic decision support for the repository operator.
// It selects the next safe conveyor action; it never mutates GitHub state.
const SHA = /^[a-f0-9]{40}$/i;
const DEFAULT_POLICY = Object.freeze({
  maxOperatorOwnedOpenPrs: 10,
  maxStackCommits: 20,
  maxBaseDriftCommits: 20,
});

function fail(message) { throw new TypeError(message); }
function text(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' must be a non-empty string');
  return value.trim();
}
function paths(value, label) {
  if (!Array.isArray(value) || !value.length) fail(label + ' must be a non-empty array');
  return [...new Set(value.map(item => {
    const p = text(item, label).replace(/\\/g, '/').replace(/^\.\/+/, '');
    if (p.startsWith('/') || p.split('/').some(part => part === '..')) fail(label + ' contains an unsafe path');
    return p.replace(/\/$/, '');
  }))].sort();
}
function overlaps(a, b) {
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}
function sameScope(left, right) {
  return left.some(a => right.some(b => overlaps(a, b)));
}
function requireSha(value, label) {
  if (typeof value !== 'string' || !SHA.test(value)) fail(label + ' must be a full 40-character SHA');
}
function make(decision, reason, extra = {}) {
  return {
    schemaVersion: 1,
    decision,
    reason,
    mutationPerformed: false,
    evidence: extra.evidence || [],
    ...extra,
  };
}


const PROTOCOL_REQUIRED_PHASES = Object.freeze([
  'inspect_existing', 'map_capabilities', 'implement', 'integrate',
  'test', 'document', 'verify_exact_head',
]);
const PROTOCOL_REQUIRED_CAPABILITY_GROUPS = Object.freeze([
  'terminal_agent', 'agent_read', 'agent_write',
]);
const PROTOCOL_DISPOSITIONS = new Set(['adopt', 'adapt', 'retain', 'defer']);

function evaluateProtocolRound(round) {
  const problems = [];
  if (!round || typeof round !== 'object' || Array.isArray(round)) {
    return { complete: false, problems: ['protocolRound evidence is missing'] };
  }
  if (round.inventoryReviewed !== true) problems.push('existing protocol and capability inventory was not reviewed');
  const phases = round.phases || {};
  for (const phase of PROTOCOL_REQUIRED_PHASES) {
    if (phases[phase] !== true) problems.push('protocol round phase incomplete: ' + phase);
  }
  if (!Array.isArray(round.capabilities)) {
    problems.push('capabilities must be an inventory array');
  } else {
    const seen = new Set();
    for (const item of round.capabilities) {
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
          typeof item.group !== 'string' || !item.group.trim()) {
        problems.push('capability inventory contains an invalid record');
        continue;
      }
      if (seen.has(item.group)) problems.push('duplicate capability group: ' + item.group);
      seen.add(item.group);
      if (!PROTOCOL_DISPOSITIONS.has(item.disposition)) problems.push('capability disposition is invalid: ' + item.group);
      if (typeof item.rationale !== 'string' || !item.rationale.trim()) problems.push('capability rationale is missing: ' + item.group);
      if (typeof item.evidence !== 'string' || !item.evidence.trim()) problems.push('capability evidence is missing: ' + item.group);
      if (!Array.isArray(item.sourcePaths) || item.sourcePaths.length === 0 || item.sourcePaths.some(path => typeof path !== 'string' || !path.trim() || path.startsWith('/') || path.split('/').includes('..'))) problems.push('capability sourcePaths must identify safe repository files: ' + item.group);
      if ((item.disposition === 'adopt' || item.disposition === 'adapt') &&
          (typeof item.verification !== 'string' || !item.verification.trim())) {
        problems.push('adopted/adapted capability needs verification evidence: ' + item.group);
      }
    }
    for (const group of PROTOCOL_REQUIRED_CAPABILITY_GROUPS) {
      if (!seen.has(group)) problems.push('required capability group not reviewed: ' + group);
      if (group === 'terminal_agent') {
        const terminal = round.capabilities.find(item => item && item.group === group);
        if (terminal && terminal.disposition === 'defer') problems.push('Terminal Agent is mandatory and cannot be deferred');
      }
    }
  }
  return { complete: problems.length === 0, problems };
}

function decideNextActionCore(input, policy = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('input is required');
  const task = input.task;
  const snapshot = input.snapshot;
  if (!task || !snapshot) fail('task and snapshot are required');
  const taskId = text(task.taskId, 'task.taskId');
  const objectiveKey = text(task.objectiveKey, 'task.objectiveKey');
  const desiredPaths = paths(task.paths, 'task.paths');
  const targetBranch = text(task.targetBranch || 'main', 'task.targetBranch');
  if (targetBranch !== 'main') fail('targetBranch must be main');
  requireSha(snapshot.mainSha, 'snapshot.mainSha');

  const limits = { ...DEFAULT_POLICY, ...policy };
  for (const key of Object.keys(DEFAULT_POLICY)) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 0) fail('invalid policy limit: ' + key);
  }
  const prs = Array.isArray(snapshot.pullRequests) ? snapshot.pullRequests : [];
  const open = prs.filter(pr => pr && pr.state === 'open' && !pr.merged);
  const ownedOpen = open.filter(pr => pr.operatorOwned === true);
  const matching = open.filter(pr => pr.objectiveKey === objectiveKey || pr.taskId === taskId)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || Number(a.number) - Number(b.number));

  if (matching.length > 1) {
    const primary = matching.find(pr => pr.baseBranch === targetBranch) || matching[0];
    const duplicates = matching.filter(pr => pr !== primary);
    const unsafe = duplicates.some(pr => pr.operatorOwned !== true || pr.headBranch !== primary.headBranch);
    return make(unsafe ? 'hold_duplicate_review' : 'consolidate_same_task_prs',
      unsafe
        ? 'Multiple PRs match this task, but ownership or branch identity is not proven; do not close or rewrite them.'
        : 'Reuse one canonical PR and fold only verified same-task operator-owned work; do not create another PR.',
      { taskId, primaryPr: primary.number, duplicatePrs: duplicates.map(pr => pr.number), evidence: ['objectiveKey', 'taskId', 'operatorOwned', 'headBranch'] });
  }

  if (matching.length === 1) {
    const pr = matching[0];
    const number = Number(pr.number);
    if (!Number.isSafeInteger(number) || number < 1) fail('matching PR number is invalid');
    if (!pr.headSha || !SHA.test(pr.headSha)) return make('refresh_repository_evidence', 'The PR head SHA is missing or malformed; fetch live PR state before deciding.', { pr: number });
    if (pr.evidenceHeadSha !== pr.headSha || pr.checksHeadSha !== pr.headSha) {
      return make('refresh_exact_head_evidence', 'PR evidence does not match the current exact head SHA; refresh diff, checks, and review before promotion.', { pr: number, headSha: pr.headSha, evidenceHeadSha: pr.evidenceHeadSha || null, checksHeadSha: pr.checksHeadSha || null });
    }
    const dependencies = Array.isArray(pr.dependencies) ? pr.dependencies : [];
    const pending = dependencies.filter(dep => !dep || dep.state !== 'merged_and_verified');
    if (pending.length) return make('wait_for_dependency', 'A parent PR is not merged and verified; preserve the stack and advance only independent work.', { pr: number, pendingDependencies: pending.map(dep => dep && dep.number || null) });
    if (pr.conflict === true || pr.mergeable === false) {
      return make('repair_existing_branch', 'The existing task PR has a conflict or is not mergeable; repair its current branch before considering another PR.', { pr: number });
    }
    if (pr.baseBranch !== targetBranch) {
      const ahead = Number.isSafeInteger(pr.commitCountAhead) ? pr.commitCountAhead : null;
      const behind = Number.isSafeInteger(pr.commitCountBehind) ? pr.commitCountBehind : null;
      if (pr.operatorOwned !== true) return make('hold_non_owned_branch', 'The branch is not proven operator-owned; never retarget or rewrite another contributor branch.', { pr: number });
      if (input.baseMigrationAuthorized !== true) return make('needs_base_migration_authority', 'Base migration requires an explicit owner-authorized task contract; no ref has been changed.', { pr: number });
      if (ahead === null || behind === null) return make('refresh_stack_topology', 'Commit counts are missing; fetch exact base/head ancestry before moving the PR base.', { pr: number });
      if (ahead > limits.maxStackCommits || behind > limits.maxBaseDriftCommits) {
        return make('rebuild_operator_branch_on_main', 'The owned stack exceeds the bounded commit/drift threshold; prepare a clean candidate on current main and preserve the original branch until verified.', { pr: number, commitCountAhead: ahead, commitCountBehind: behind });
      }
      return make('retarget_existing_pr_to_main', 'The existing owned PR is dependency-clear, conflict-free, and within drift limits; move its base instead of opening another PR.', { pr: number, currentBase: pr.baseBranch, targetBase: targetBranch });
    }
    return make('reuse_existing_pr', 'Continue the existing task PR; do not create another branch or PR for the same objective.', { pr: number, headSha: pr.headSha });
  }

  const collisions = open.filter(pr => Array.isArray(pr.changedPaths) &&
    sameScope(desiredPaths, paths(pr.changedPaths, 'PR changedPaths')));
  if (collisions.length) {
    return make('serialize_on_existing_work', 'Another open PR touches the same path scope; inspect its ownership and dependencies before writing.', { conflictingPrs: collisions.map(pr => pr.number) });
  }
  if (ownedOpen.length >= limits.maxOperatorOwnedOpenPrs) {
    return make('create_one_feature_branch', 'The soft open-PR target is exceeded; consolidation is recommended, but independent non-overlapping work may continue.', { taskId, targetBranch, paths: desiredPaths, consolidationRecommended: true, operatorOwnedOpenPrs: ownedOpen.length, softLimit: limits.maxOperatorOwnedOpenPrs });
  }
  return make('create_one_feature_branch', 'No matching task PR or path collision exists and the operator-owned PR budget has capacity.', { taskId, targetBranch, paths: desiredPaths });
}


function decideNextAction(input, policy = {}) {
  if (input && input.task && input.task.protocolChange === true) {
    const protocol = evaluateProtocolRound(input.protocolRound);
    if (!protocol.complete) {
      return make('finish_protocol_round',
        'Gideon-protocol work must finish inspection, capability mapping, implementation, integration, tests, documentation, and exact-head verification before consolidation or base migration.',
        { taskId: input.task.taskId || null, protocolProblems: protocol.problems });
    }
    const decision = decideNextActionCore(input, policy);
    return { ...decision, protocolRound: { complete: true,
      requiredPhases: PROTOCOL_REQUIRED_PHASES.slice(),
      requiredCapabilityGroups: PROTOCOL_REQUIRED_CAPABILITY_GROUPS.slice() } };
  }
  return decideNextActionCore(input, policy);
}

module.exports = { DEFAULT_POLICY, PROTOCOL_REQUIRED_PHASES, PROTOCOL_REQUIRED_CAPABILITY_GROUPS, evaluateProtocolRound, decideNextAction };
