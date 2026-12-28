'use strict';

// Five cooperating autonomy primitives. Policy decisions are pure; mutations require
// injected, permission-checked adapters and a durable ledger.
const SHA = /^[a-f0-9]{40}$/i;
const ACTIONS = new Set(['pr.merge', 'pr.retarget', 'pr.consolidate', 'branch.organize']);
const RISK = new Set(['routine', 'controlled', 'protected']);

function fail(message) { throw new TypeError(message); }
function str(v, label) { if (typeof v !== 'string' || !v.trim()) fail(label + ' must be a non-empty string'); return v.trim(); }
function sha(v, label) { if (typeof v !== 'string' || !SHA.test(v)) fail(label + ' must be a full SHA'); }
function list(v, label) { if (!Array.isArray(v)) fail(label + ' must be an array'); return v; }

// 1. Resolve owner-approved policy into a narrowly scoped, auditable capability.
function resolveDecisionAuthority(policy, request, now, authorityVerifier) {
  if (!policy || !request) fail('policy and request are required');
  str(policy.policyId, 'policyId'); str(policy.owner, 'owner'); str(policy.repository, 'repository');
  str(policy.approvalRef, 'approvalRef'); str(policy.version, 'version');
  if (!Number.isSafeInteger(policy.expiresAt) || !Number.isSafeInteger(now)) fail('policy expiry and current time must be safe integers');
  const action = str(request.action, 'request.action');
  if (!ACTIONS.has(action)) return { allowed: false, tier: 'protected', reason: 'action is not in the delegated action registry' };
  const tier = request.tier;
  if (!RISK.has(tier)) fail('request tier is invalid');
  const reasons = [];
  let provenanceVerified = false;
  try {
    provenanceVerified = Boolean(authorityVerifier && typeof authorityVerifier.verify === 'function' && authorityVerifier.verify(policy) === true);
  } catch (_) { provenanceVerified = false; }
  if (!provenanceVerified) reasons.push('delegation provenance is not verified by a trusted authority source');
  if (policy.revokedAt != null) reasons.push('delegation is revoked');
  if (policy.expiresAt <= now) reasons.push('delegation is expired');
  if (policy.repository !== request.repository) reasons.push('repository is outside delegation scope');
  if (!Array.isArray(policy.actions) || !policy.actions.includes(action)) reasons.push('action is outside delegation scope');
  if (!Array.isArray(policy.branches) || !policy.branches.includes(request.baseBranch)) reasons.push('base branch is outside delegation scope');
  if (tier !== 'routine') reasons.push('controlled/protected action needs operation-specific authorization');
  if (request.ownerVerified !== true) reasons.push('PR/branch ownership is not verified');
  if (request.evidenceFresh !== true) reasons.push('live evidence is not fresh');
  return {
    allowed: reasons.length === 0, tier, action, reasons,
    authority: reasons.length ? null : {
      policyId: policy.policyId, owner: policy.owner, repository: policy.repository,
      version: policy.version, approvalRef: policy.approvalRef, expiresAt: policy.expiresAt,
      action, baseBranch: request.baseBranch,
    },
  };
}

// 2. Executor uses explicit adapters. It refuses to mutate without durable idempotency
// and an adapter that can enforce the expected head at mutation time.
async function executeBaseMigration(input, adapters) {
  if (!input || !adapters) fail('input and adapters are required');
  const authority = resolveDecisionAuthority(input.policy, {
    action: 'pr.retarget', tier: input.tier || 'routine', repository: input.repository,
    baseBranch: input.targetBase, ownerVerified: input.ownerVerified,
    evidenceFresh: input.evidenceFresh,
  }, input.now, input.authorityVerifier);
  if (!authority.allowed) return { state: 'blocked', stage: 'authority', reasons: authority.reasons };
  if (!adapters.ledger || !['claim', 'complete', 'fail', 'get', 'enqueueRecheck'].every(k => typeof adapters.ledger[k] === 'function')) {
    return { state: 'blocked', stage: 'ledger', reason: 'durable ledger adapter is unavailable' };
  }
  if (!adapters.github || typeof adapters.github.getPullRequest !== 'function' ||
      typeof adapters.github.updateBase !== 'function' || adapters.github.updateBase.supportsExpectedHeadSha !== true) {
    return { state: 'blocked', stage: 'executor', reason: 'GitHub adapter lacks an expected-head atomic base-update contract' };
  }
  const prNumber = Number(input.prNumber);
  if (!Number.isSafeInteger(prNumber) || prNumber < 1) fail('prNumber is invalid');
  sha(input.expectedHeadSha, 'expectedHeadSha');
  sha(input.expectedBaseSha, 'expectedBaseSha');
  str(input.operationKey, 'operationKey'); str(input.requestFingerprint, 'requestFingerprint');
  const claim = await adapters.ledger.claim({
    operationKey: input.operationKey, requestFingerprint: input.requestFingerprint,
    authority: authority.authority, prNumber, expectedHeadSha: input.expectedHeadSha,
    expectedBaseSha: input.expectedBaseSha, targetBase: input.targetBase,
  });
  if (!claim || claim.state !== 'claimed') return { state: claim && claim.state || 'unknown', stage: 'ledger', claim };
  const ledgerRevision = Number(claim.revision || (claim.record && claim.record.revision));
  if (!Number.isSafeInteger(ledgerRevision) || ledgerRevision < 1) return { state: 'blocked', stage: 'ledger', reason: 'ledger claim omitted a valid revision' };
  try {
    const live = await adapters.github.getPullRequest(prNumber);
    if (!live || live.state !== 'open' || live.draft || live.headSha !== input.expectedHeadSha ||
        live.baseSha !== input.expectedBaseSha || live.baseBranch === input.targetBase) {
      const result = { state: 'stale', reason: 'live PR state differs from the approved migration snapshot', live };
      await adapters.ledger.fail(input.operationKey, result, false, ledgerRevision);
      return result;
    }
    const moved = await adapters.github.updateBase(prNumber, {
      targetBase: input.targetBase, expectedHeadSha: input.expectedHeadSha,
      expectedBaseSha: input.expectedBaseSha, force: false,
    });
    const verified = await verifyPostAction({
      prNumber, expected: { baseBranch: input.targetBase, headSha: input.expectedHeadSha },
      github: adapters.github, queueAdapter: adapters.ledger,
      operationKey: input.operationKey,
    });
    const result = { state: verified.state === 'verified' ? 'succeeded' : 'needs_recovery', moved, verification: verified };
    if (result.state === 'succeeded') await adapters.ledger.complete(input.operationKey, result, ledgerRevision);
    else await adapters.ledger.fail(input.operationKey, result, true, ledgerRevision);
    return result;
  } catch (error) {
    const result = { state: 'error', message: String(error && error.message || error) };
    await adapters.ledger.fail(input.operationKey, result, true, ledgerRevision);
    return result;
  }
}

// Exact-head merge executor. Unlike base retarget, GitHub's merge endpoint accepts
// the expected PR head SHA as an atomic precondition.
async function executePrMerge(input, adapters) {
  if (!input || !adapters) fail('input and adapters are required');
  const authority = resolveDecisionAuthority(input.policy, {
    action: 'pr.merge', tier: input.tier || 'routine', repository: input.repository,
    baseBranch: input.baseBranch, ownerVerified: input.ownerVerified,
    evidenceFresh: input.evidenceFresh,
  }, input.now, input.authorityVerifier);
  if (!authority.allowed) return { state: 'blocked', stage: 'authority', reasons: authority.reasons };
  if (!adapters.ledger || !['claim', 'complete', 'fail', 'get', 'enqueueRecheck'].every(k => typeof adapters.ledger[k] === 'function')) {
    return { state: 'blocked', stage: 'ledger', reason: 'durable ledger and recheck queue adapter are required' };
  }
  if (!adapters.github || typeof adapters.github.getPullRequest !== 'function' ||
      typeof adapters.github.mergePullRequest !== 'function' ||
      adapters.github.mergePullRequest.supportsExpectedHeadSha !== true) {
    return { state: 'blocked', stage: 'executor', reason: 'GitHub merge adapter lacks expected-head protection' };
  }
  const prNumber = Number(input.prNumber);
  if (!Number.isSafeInteger(prNumber) || prNumber < 1) fail('prNumber is invalid');
  sha(input.expectedHeadSha, 'expectedHeadSha');
  str(input.operationKey, 'operationKey'); str(input.requestFingerprint, 'requestFingerprint');
  const claim = await adapters.ledger.claim({
    operationKey: input.operationKey, requestFingerprint: input.requestFingerprint,
    authority: authority.authority, prNumber, expectedHeadSha: input.expectedHeadSha,
    baseBranch: input.baseBranch, action: 'pr.merge',
  });
  if (!claim || claim.state !== 'claimed') return { state: claim && claim.state || 'unknown', stage: 'ledger', claim };
  const revision = Number(claim.revision || (claim.record && claim.record.revision));
  if (!Number.isSafeInteger(revision) || revision < 1) return { state: 'blocked', stage: 'ledger', reason: 'ledger claim omitted a valid revision' };
  try {
    const live = await adapters.github.getPullRequest(prNumber);
    const checks = live && Array.isArray(live.checks) ? live.checks : [];
    const checksPass = live && live.checksHeadSha === input.expectedHeadSha && checks.length > 0 && checks.every(check =>
      (check.status === 'completed' && check.conclusion === 'success') || check.state === 'success');
    const blockers = [];
    if (!live || live.state !== 'open') blockers.push('PR is not open');
    if (live && live.draft) blockers.push('PR is Draft');
    if (live && live.headSha !== input.expectedHeadSha) blockers.push('PR head SHA changed');
    if (live && live.baseBranch !== input.baseBranch) blockers.push('PR base branch changed');
    if (!live || live.mergeable !== true) blockers.push('GitHub has not confirmed the PR is mergeable');
    if (!checksPass) blockers.push('required exact-head checks are not all successful');
    // The GitHub merge endpoint enforces the active target-branch ruleset and
    // classic branch protection. Do not invent a mandatory reviewer queue here:
    // repositories with zero required approvals must remain mergeable, while a
    // server-side review requirement still rejects the actual merge mutation.
    if (input.dependenciesVerified !== true || input.dependenciesEvidenceHeadSha !== input.expectedHeadSha) blockers.push('dependencies are not verified against the exact head SHA');
    if (blockers.length) {
      const result = { state: 'blocked', stage: 'pre_merge', blockers, live };
      await adapters.ledger.enqueueRecheck({
        kind: 'pre_merge_evidence_refresh', prNumber, operationKey: input.operationKey,
        dedupeKey: [input.operationKey, 'pre_merge_evidence_refresh', live && live.headSha || 'unknown'].join(':'),
        blockers,
      });
      await adapters.ledger.fail(input.operationKey, result, true, revision);
      return result;
    }
    const merged = await adapters.github.mergePullRequest(prNumber, {
      expectedHeadSha: input.expectedHeadSha, mergeMethod: input.mergeMethod || 'squash',
    });
    if (!merged || merged.merged !== true || !merged.sha) {
      const result = { state: 'merge_unconfirmed', merged: merged || null };
      await adapters.ledger.fail(input.operationKey, result, true, revision);
      return result;
    }
    const verification = await verifyPostAction({
      prNumber, operationKey: input.operationKey,
      expected: { merged: true, mergeSha: merged.sha },
      github: adapters.github, queueAdapter: adapters.ledger, requireChecks: false,
    });
    if (verification.state !== 'verified') {
      const result = { state: 'needs_recovery', merged, verification };
      await adapters.ledger.fail(input.operationKey, result, true, revision);
      return result;
    }
    const result = { state: 'succeeded', merged, verification };
    const completion = await adapters.ledger.complete(input.operationKey, result, revision);
    if (!completion || completion.state !== 'succeeded') return { state: 'ledger_completion_unconfirmed', result, completion };
    return result;
  } catch (error) {
    const result = { state: 'error', message: String(error && error.message || error) };
    await adapters.ledger.fail(input.operationKey, result, true, revision);
    return result;
  }
}

// 3. Conflict recovery chooses a bounded route; it never resolves code conflicts itself.
function planConflictRecovery(input) {
  if (!input || typeof input !== 'object') fail('conflict input is required');
  const paths = list(input.conflictedPaths || [], 'conflictedPaths');
  if (!paths.length && input.mergeable !== false) return { decision: 'continue', reason: 'no conflict evidence' };
  if (input.securitySensitive === true || input.protectedPath === true) {
    return { decision: 'hold_for_protected_review', lane: 'blocked', reason: 'security/protected path conflict' };
  }
  if (input.ownerVerified !== true || input.evidenceFresh !== true) {
    return { decision: 'refresh_evidence', lane: 'waiting', reason: 'ownership or conflict evidence is unknown/stale' };
  }
  if (input.sameOwner === true && input.sameObjective === true && input.foldable === true && input.pathOwnershipClear === true) {
    return { decision: 'build_integration_candidate', lane: 'controlled', reason: 'same-owner coherent work can be reviewed as one candidate; preserve source branches' };
  }
  if (input.sourceHeadReachable === true && input.targetBaseVerified === true && input.pathOwnershipClear === true) {
    return { decision: 'repair_existing_branch', lane: 'routine', reason: 'repair is bounded to an owned branch with verified ancestry and path ownership' };
  }
  if (input.rebuildBaseVerified === true && input.recoverySnapshotAvailable === true) {
    return { decision: 'create_replacement_candidate', lane: 'controlled', reason: 'existing topology is unsafe; preserve source refs and build a separately verifiable candidate' };
  }
  return { decision: 'hold_and_escalate', lane: 'waiting', reason: 'no safe repair, fold, or rebuild route is proven' };
}

// 4. Durable ledger contract helpers. The storage adapter must provide atomic claim/CAS;
// this module deliberately does not pretend process memory is durable.
function validateLedgerRecord(record) {
  if (!record || typeof record !== 'object') return { valid: false, reason: 'record missing' };
  if (!record.operationKey || !record.requestFingerprint || !record.state) return { valid: false, reason: 'required ledger fields missing' };
  if (!['claimed', 'running', 'succeeded', 'failed'].includes(record.state)) return { valid: false, reason: 'unknown ledger state' };
  if (!Number.isSafeInteger(record.revision) || record.revision < 1) return { valid: false, reason: 'revision must be positive' };
  return { valid: true };
}
function decideLedgerReplay(existing, requestFingerprint) {
  if (!existing) return { decision: 'claim_new' };
  const valid = validateLedgerRecord(existing);
  if (!valid.valid) return { decision: 'quarantine', reason: valid.reason };
  if (existing.requestFingerprint !== requestFingerprint) return { decision: 'idempotency_conflict' };
  if (existing.state === 'succeeded') return { decision: 'reuse_result', result: existing.result };
  if (existing.state === 'claimed' || existing.state === 'running') return { decision: 'reconcile_inflight' };
  if (existing.state === 'failed' && existing.retryable === true) return { decision: 'retry_after_live_reconciliation' };
  return { decision: 'blocked', reason: 'failed operation is not retryable' };
}

// 5. Verify actual GitHub state after action and request a fresh evidence queue item.
async function verifyPostAction(input) {
  if (!input || !input.github || typeof input.github.getPullRequest !== 'function') fail('GitHub read adapter is required');
  const actual = await input.github.getPullRequest(input.prNumber);
  const expected = input.expected || {};
  const mismatches = [];
  if (!actual) mismatches.push('PR could not be fetched');
  else {
    if (expected.baseBranch && actual.baseBranch !== expected.baseBranch) mismatches.push('base branch mismatch');
    if (expected.headSha && actual.headSha !== expected.headSha) mismatches.push('head SHA mismatch');
    if (expected.merged === true && actual.merged !== true) mismatches.push('merge state not confirmed');
    if (expected.mergeSha && actual.mergeSha !== expected.mergeSha) mismatches.push('merge SHA mismatch');
  }
  const checks = actual && Array.isArray(actual.checks) ? actual.checks : null;
  const pending = checks ? checks.filter(c => c.status !== 'completed' && c.conclusion !== 'success' && c.state !== 'success') : [];
  const failed = checks ? checks.filter(c => (c.status === 'completed' || c.state === 'completed') && c.conclusion !== 'success' && c.state !== 'success') : [];
  const state = mismatches.length ? 'mismatch'
    : input.requireChecks === false ? 'verified'
      : failed.length ? 'checks_failed'
      : !checks || checks.length === 0 ? 'state_verified_checks_unknown'
        : pending.length ? 'checks_pending' : 'verified';
  const queue = state === 'verified' ? null : {
    kind: 'post_action_reconcile', prNumber: input.prNumber, reason: state,
    operationKey: input.operationKey || null,
    dedupeKey: [input.operationKey || 'unscoped', input.prNumber, state, actual && actual.headSha || 'unknown'].join(':'),
  };
  if (queue && input.queueAdapter && typeof input.queueAdapter.enqueueRecheck === 'function') {
    const queued = await input.queueAdapter.enqueueRecheck(queue);
    if (!queued || (queued.queued !== true && queued.deduplicated !== true)) {
      return { state: 'recheck_queue_failed', actual, queue, queueError: queued || null, recheckRequired: true };
    }
  }
  return { state, actual, mismatches, recheckRequired: state !== 'verified', queue };
}

module.exports = {
  resolveDecisionAuthority, executeBaseMigration, executePrMerge, planConflictRecovery,
  validateLedgerRecord, decideLedgerReplay, verifyPostAction,
};
