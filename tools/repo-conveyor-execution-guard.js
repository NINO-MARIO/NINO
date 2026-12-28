'use strict';

// Pure execution guards. Persistence and GitHub mutations belong to an external,
// permission-checked adapter; these functions only validate proposed transitions.
const SHA = /^[a-f0-9]{40}$/i;

function fail(message) { throw new TypeError(message); }
function requiredString(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' must be a non-empty string');
}
function fullSha(value, label) {
  if (typeof value !== 'string' || !SHA.test(value)) fail(label + ' must be a full 40-character SHA-1');
}
function normalizePath(value) {
  requiredString(value, 'path');
  const path = value.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/\/+/g, '/').replace(/\/$/, '');
  if (!path || path.startsWith('/') || path.split('/').some(part => part === '..')) fail('unsafe or empty repository path: ' + value);
  return path;
}
function pathOverlap(a, b) {
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}

function evaluateExecutionFence(input) {
  if (!input || typeof input !== 'object') fail('execution fence input is required');
  const shaFields = ['expectedBaseSha', 'observedBaseSha', 'expectedHeadSha', 'observedHeadSha', 'evidenceBaseSha', 'evidenceHeadSha'];
  for (const key of shaFields) fullSha(input[key], key);
  requiredString(input.expectedPlanFingerprint, 'expectedPlanFingerprint');
  requiredString(input.observedPlanFingerprint, 'observedPlanFingerprint');

  const drift = [];
  if (input.expectedBaseSha !== input.observedBaseSha) drift.push('base SHA changed after planning');
  if (input.expectedHeadSha !== input.observedHeadSha) drift.push('head SHA changed after planning');
  if (input.expectedPlanFingerprint !== input.observedPlanFingerprint) drift.push('plan fingerprint changed after planning');
  if (input.evidenceBaseSha !== input.observedBaseSha) drift.push('evidence does not match the observed base SHA');
  if (input.evidenceHeadSha !== input.observedHeadSha) drift.push('evidence does not match the observed head SHA');
  if (input.dependenciesVerified !== true) drift.push('dependencies are not verified');
  if (input.pathClaimsVerified !== true) drift.push('path claims are not reserved and verified');
  if (input.hardGatesPassed !== true) drift.push('one or more hard gates have not passed');

  return {
    decision: drift.length ? 'stale_or_blocked' : 'proceed_to_authorized_action',
    allowed: drift.length === 0,
    drift,
    mutationPerformed: false,
    note: 'This is an optimistic-concurrency fence, not authorization to mutate GitHub state.',
  };
}

function acquirePathLeases(claims, existingLeases, now) {
  if (!Array.isArray(claims) || !Array.isArray(existingLeases)) fail('claims and existingLeases must be arrays');
  if (!Number.isSafeInteger(now) || now < 0) fail('now must be a non-negative safe integer');
  const active = existingLeases.filter(lease => lease && Number.isSafeInteger(lease.expiresAt) && lease.expiresAt > now);
  const sorted = claims.map(claim => {
    if (!claim || typeof claim !== 'object') fail('each path claim must be an object');
    requiredString(claim.taskId, 'taskId');
    requiredString(claim.ownerId, 'ownerId');
    requiredString(claim.planFingerprint, 'planFingerprint');
    if (!Number.isSafeInteger(claim.ttlMs) || claim.ttlMs <= 0) fail('ttlMs must be a positive safe integer');
    return { ...claim, path: normalizePath(claim.path) };
  }).sort((a, b) => a.path.localeCompare(b.path) || a.taskId.localeCompare(b.taskId));

  const grants = [];
  const denied = [];
  for (const claim of sorted) {
    const held = active.find(lease =>
      pathOverlap(claim.path, normalizePath(lease.path)) &&
      !(lease.ownerId === claim.ownerId && lease.taskId === claim.taskId &&
        lease.planFingerprint === claim.planFingerprint)
    );
    const sameBatch = grants.find(grant =>
      pathOverlap(claim.path, grant.path) &&
      !(grant.ownerId === claim.ownerId && grant.taskId === claim.taskId &&
        grant.planFingerprint === claim.planFingerprint)
    );
    if (held || sameBatch) {
      denied.push({
        taskId: claim.taskId,
        path: claim.path,
        reason: 'path is held by another active claim',
        conflictingTaskId: held ? held.taskId : sameBatch.taskId,
      });
      continue;
    }
    grants.push({
      leaseId: claim.taskId + ':' + claim.path + ':' + claim.planFingerprint,
      taskId: claim.taskId,
      ownerId: claim.ownerId,
      path: claim.path,
      planFingerprint: claim.planFingerprint,
      acquiredAt: now,
      expiresAt: now + claim.ttlMs,
    });
  }
  return { grants, denied, allGranted: denied.length === 0, persisted: false };
}

function evaluateIdempotency(input) {
  if (!input || typeof input !== 'object') fail('idempotency input is required');
  requiredString(input.operationKey, 'operationKey');
  requiredString(input.requestFingerprint, 'requestFingerprint');
  const record = input.existingRecord;
  if (!record) return { decision: 'execute_once', reuseResult: false };
  if (record.operationKey !== input.operationKey) return { decision: 'conflict', reason: 'ledger key mismatch' };
  if (record.requestFingerprint !== input.requestFingerprint) {
    return { decision: 'conflict', reason: 'same operation key was reused with a different request fingerprint' };
  }
  if (record.state === 'succeeded') {
    return { decision: 'replay_recorded_result', reuseResult: true, result: record.result };
  }
  if (record.state === 'running') return { decision: 'wait_for_existing_operation', reuseResult: false };
  if (record.state === 'failed' && record.retryable === true) {
    return { decision: 'retry_same_operation', reuseResult: false };
  }
  if (record.state === 'failed') return { decision: 'blocked', reason: 'previous operation failed and is not retryable' };
  return { decision: 'unknown', reason: 'ledger state is not recognized' };
}

function validateCheckpointChain(events) {
  if (!Array.isArray(events)) fail('events must be an array');
  const ids = new Set();
  let runId = null;
  let previousEventId = null;
  let previousTime = -1;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (!event || typeof event !== 'object') fail('checkpoint event must be an object');
    requiredString(event.eventId, 'eventId');
    requiredString(event.runId, 'runId');
    requiredString(event.type, 'type');
    if (!Number.isSafeInteger(event.sequence) || event.sequence !== index + 1) {
      return { valid: false, reason: 'checkpoint sequence is not contiguous', at: index };
    }
    if (ids.has(event.eventId)) return { valid: false, reason: 'duplicate checkpoint event ID', at: index };
    if (runId !== null && event.runId !== runId) return { valid: false, reason: 'run identity changed within checkpoint chain', at: index };
    if ((event.previousEventId || null) !== previousEventId) {
      return { valid: false, reason: 'checkpoint predecessor link is broken', at: index };
    }
    if (!Number.isSafeInteger(event.timestamp) || event.timestamp < previousTime) {
      return { valid: false, reason: 'checkpoint timestamp is invalid or moved backwards', at: index };
    }
    ids.add(event.eventId);
    runId = event.runId;
    previousEventId = event.eventId;
    previousTime = event.timestamp;
  }
  return { valid: true, count: events.length, runId };
}

function appendCheckpointEvent(events, event) {
  const current = validateCheckpointChain(events);
  if (!current.valid) return { appended: false, reason: 'existing checkpoint chain is invalid', validation: current };
  if (!event || typeof event !== 'object') fail('new event is required');
  const next = {
    ...event,
    sequence: events.length + 1,
    previousEventId: events.length ? events[events.length - 1].eventId : null,
  };
  const validation = validateCheckpointChain([...events, next]);
  if (!validation.valid) return { appended: false, reason: 'new event violates checkpoint invariants', validation };
  return { appended: true, event: next, events: [...events, next], persisted: false };
}

module.exports = {
  evaluateExecutionFence,
  acquirePathLeases,
  evaluateIdempotency,
  validateCheckpointChain,
  appendCheckpointEvent,
  normalizePath,
  pathOverlap,
};
