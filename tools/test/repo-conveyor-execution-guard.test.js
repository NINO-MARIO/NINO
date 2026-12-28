'use strict';

const assert = require('assert');
const {
  evaluateExecutionFence,
  acquirePathLeases,
  evaluateIdempotency,
  validateCheckpointChain,
  appendCheckpointEvent,
  normalizePath,
  pathOverlap,
} = require('../repo-conveyor-execution-guard');

const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const fence = {
  expectedBaseSha: a, observedBaseSha: a,
  expectedHeadSha: b, observedHeadSha: b,
  evidenceBaseSha: a, evidenceHeadSha: b,
  expectedPlanFingerprint: 'plan-v1', observedPlanFingerprint: 'plan-v1',
  dependenciesVerified: true, pathClaimsVerified: true, hardGatesPassed: true,
};
assert.strictEqual(evaluateExecutionFence(fence).allowed, true);
const stale = evaluateExecutionFence({ ...fence, observedHeadSha: c });
assert.strictEqual(stale.allowed, false);
assert(stale.drift.some(x => x.includes('head SHA changed')));
assert.strictEqual(stale.mutationPerformed, false);
assert.strictEqual(evaluateExecutionFence({ ...fence, hardGatesPassed: false }).allowed, false);

const leases = acquirePathLeases([
  { taskId: 'docs-a', ownerId: 'worker-a', path: 'docs/', planFingerprint: 'p1', ttlMs: 1000 },
  { taskId: 'src-b', ownerId: 'worker-b', path: 'src/b.js', planFingerprint: 'p1', ttlMs: 1000 },
  { taskId: 'docs-child', ownerId: 'worker-c', path: 'docs/guide.md', planFingerprint: 'p1', ttlMs: 1000 },
], [], 100);
assert.deepStrictEqual(leases.grants.map(x => x.taskId), ['docs-a', 'src-b']);
assert.deepStrictEqual(leases.denied.map(x => x.taskId), ['docs-child']);
assert.strictEqual(leases.persisted, false);
const held = acquirePathLeases([
  { taskId: 'docs-a', ownerId: 'worker-z', path: 'docs/readme.md', planFingerprint: 'p2', ttlMs: 1000 },
], leases.grants, 200);
assert.strictEqual(held.denied.length, 1);
const expired = acquirePathLeases([
  { taskId: 'docs-next', ownerId: 'worker-z', path: 'docs/readme.md', planFingerprint: 'p2', ttlMs: 1000 },
], leases.grants, 1200);
assert.strictEqual(expired.grants.length, 1);
assert.strictEqual(normalizePath('./src//x.js'), 'src/x.js');
assert.strictEqual(pathOverlap('src', 'src/index.js'), true);
assert.throws(() => normalizePath('../secret'), /unsafe/);

assert.strictEqual(evaluateIdempotency({ operationKey: 'op-1', requestFingerprint: 'req-1' }).decision, 'execute_once');
assert.strictEqual(evaluateIdempotency({
  operationKey: 'op-1', requestFingerprint: 'req-1',
  existingRecord: { operationKey: 'op-1', requestFingerprint: 'req-1', state: 'succeeded', result: { sha: b } },
}).decision, 'replay_recorded_result');
assert.strictEqual(evaluateIdempotency({
  operationKey: 'op-1', requestFingerprint: 'different',
  existingRecord: { operationKey: 'op-1', requestFingerprint: 'req-1', state: 'succeeded' },
}).decision, 'conflict');
assert.strictEqual(evaluateIdempotency({
  operationKey: 'op-1', requestFingerprint: 'req-1',
  existingRecord: { operationKey: 'op-1', requestFingerprint: 'req-1', state: 'running' },
}).decision, 'wait_for_existing_operation');
assert.strictEqual(evaluateIdempotency({
  operationKey: 'op-1', requestFingerprint: 'req-1',
  existingRecord: { operationKey: 'op-1', requestFingerprint: 'req-1', state: 'failed', retryable: false },
}).decision, 'blocked');

const initial = [];
const one = appendCheckpointEvent(initial, { eventId: 'e1', runId: 'r1', type: 'planned', timestamp: 10 });
assert.strictEqual(one.appended, true);
const two = appendCheckpointEvent(one.events, { eventId: 'e2', runId: 'r1', type: 'checks-passed', timestamp: 20 });
assert.strictEqual(two.appended, true);
assert.strictEqual(validateCheckpointChain(two.events).valid, true);
assert.strictEqual(validateCheckpointChain([
  ...two.events,
  { eventId: 'e3', runId: 'r1', type: 'merge', timestamp: 30, sequence: 4, previousEventId: 'e2' },
]).valid, false);
assert.strictEqual(appendCheckpointEvent(two.events, {
  eventId: 'e3', runId: 'different-run', type: 'merge', timestamp: 30,
}).appended, false);
assert.strictEqual(appendCheckpointEvent(two.events, {
  eventId: 'e3', runId: 'r1', type: 'merge', timestamp: 5,
}).appended, false);

console.log('repo-conveyor-execution-guard: snapshot fence, leases, idempotency and checkpoint assertions passed');
