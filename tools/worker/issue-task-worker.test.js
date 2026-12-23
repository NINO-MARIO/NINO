'use strict';

const assert = require('assert');
const worker = require('./issue-task-worker');

const issue = {
  number: 777,
  state: 'open',
  title: '[NINO-TASK] Verify durable intake',
  html_url: 'https://github.com/NINO-MARIO/NINO/issues/777',
  user: { id: worker.OWNER_ID, login: 'NINO-MARIO' },
  body: [
    '## Objective',
    'Verify that a read-only task can be received, checkpointed, acknowledged and completed.',
    '',
    '## Acceptance criteria',
    '- The worker writes all lifecycle receipts.',
    '- Re-running the same task does not duplicate receipts.',
    '',
    '## Mode',
    'read-only',
  ].join('\n'),
};

const task = worker.parseTaskBody(issue);
assert.strictEqual(task.task_id, 'NINO-MARIO/NINO#777');
assert.strictEqual(task.mode, 'read-only');
assert.strictEqual(task.acceptance_criteria.length, 2);
assert.match(task.idempotency_key, /^[a-f0-9]{64}$/);
assert.throws(() => worker.parseTaskBody({ ...issue, user: { id: 1 } }), /owner-authored/);
assert.throws(() => worker.parseTaskBody({ ...issue, title: 'ordinary issue' }), /owner-authored/);
assert.throws(() => worker.parseTaskBody({ ...issue, body: issue.body.replace('## Mode\nread-only', '## Mode\nexecute') }), /mode read-only/);
assert.throws(() => worker.parseTaskBody({ ...issue, body: issue.body.replace('- The worker writes all lifecycle receipts.\n- Re-running the same task does not duplicate receipts.\n', '') }), /acceptance criteria/);

const now = new Date('2026-12-23T02:00:00.000Z');
const validReceipt = {
  schema_version: 1,
  task_id: task.task_id,
  idempotency_key: task.idempotency_key,
  state: 'posted',
  run_id: 123,
  fencing_token: 0,
  created_at: now.toISOString(),
  lease_expires_at: new Date(now.getTime() + worker.LEASE_MS).toISOString(),
};
assert.strictEqual(worker.validateReceipt(validReceipt), true);
assert.strictEqual(worker.validateReceipt({ ...validReceipt, fencing_token: -1 }), false);
assert.strictEqual(worker.latestProgress([
  { ...validReceipt, state: 'posted' },
  { ...validReceipt, state: 'leased' },
  { ...validReceipt, state: 'checkpointed' },
]), 'checkpointed');

(async () => {
  const comments = [];
  const calls = [];
  const fetch = async (url, init = {}) => {
    const parsed = new URL(url);
    calls.push({ method: init.method || 'GET', path: parsed.pathname + parsed.search });
    if (parsed.pathname.endsWith('/issues/777') && (init.method || 'GET') === 'GET') {
      return { ok: true, status: 200, text: async () => JSON.stringify(issue) };
    }
    if (parsed.pathname.endsWith('/issues/777/comments') && (init.method || 'GET') === 'GET') {
      return { ok: true, status: 200, text: async () => JSON.stringify(comments) };
    }
    if (parsed.pathname.endsWith('/issues/777/comments') && init.method === 'POST') {
      const created = {
        id: comments.length + 1,
        body: JSON.parse(init.body).body,
        user: { login: 'github-actions[bot]' },
      };
      comments.push(created);
      return { ok: true, status: 201, text: async () => JSON.stringify(created) };
    }
    return { ok: false, status: 404, text: async () => JSON.stringify({ message: 'unexpected mock route' }) };
  };

  const result = await worker.runWorker({
    token: 'test-token',
    repository: worker.REPOSITORY,
    runId: 123,
    issueNumber: 777,
    now,
    fetch,
  });
  assert.strictEqual(result.results[0].status, 'completed-intake-only');
  assert.strictEqual(comments.length, 7); // posted + lease + five remaining lifecycle receipts
  const receipts = worker.parseReceipts(comments, task);
  assert.deepStrictEqual(receipts.filter(x => x.state !== 'leased').map(x => x.state), worker.PROGRESS);
  assert.strictEqual(receipts[receipts.length - 1].state, 'completed');
  assert(receipts.some(x => x.state === 'injected' && x.execution === 'deterministic-read-only-intake'));
  assert(receipts.some(x => x.state === 'checkpointed' && /^[a-f0-9]{64}$/.test(x.checkpoint_sha256)));
  assert(receipts.some(x => x.state === 'completed' && x.result === 'intake-lifecycle-complete; objective-not-executed'));

  const again = await worker.runWorker({
    token: 'test-token',
    repository: worker.REPOSITORY,
    runId: 124,
    issueNumber: 777,
    now: new Date(now.getTime() + 1000),
    fetch,
  });
  assert.strictEqual(again.results[0].status, 'already-completed');
  assert.strictEqual(comments.length, 7);
  assert(calls.some(x => x.method === 'POST'));

  // An unexpired lease from another run blocks duplicate processing; an expired
  // lease is reclaimed with a strictly higher fencing token.
  const leaseExpiry = new Date(now.getTime() + worker.LEASE_MS);
  const priorReceipts = [
    { ...validReceipt, run_id: 100, state: 'posted', fencing_token: 0 },
    { ...validReceipt, run_id: 100, state: 'leased', fencing_token: 1 },
  ];
  const leaseComments = priorReceipts.map((receipt, index) => ({
    id: index + 1,
    user: { login: 'github-actions[bot]' },
    body: '<!-- NINO_WORKER_RECEIPT_V1\n' + JSON.stringify(receipt) + '\n-->',
  }));
  const leaseFetch = async (url, init = {}) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith('/issues/777') && (init.method || 'GET') === 'GET') {
      return { ok: true, status: 200, text: async () => JSON.stringify(issue) };
    }
    if (parsed.pathname.endsWith('/issues/777/comments') && (init.method || 'GET') === 'GET') {
      return { ok: true, status: 200, text: async () => JSON.stringify(leaseComments) };
    }
    if (parsed.pathname.endsWith('/issues/777/comments') && init.method === 'POST') {
      const created = { id: leaseComments.length + 1, body: JSON.parse(init.body).body, user: { login: 'github-actions[bot]' } };
      leaseComments.push(created);
      return { ok: true, status: 201, text: async () => JSON.stringify(created) };
    }
    return { ok: false, status: 404, text: async () => JSON.stringify({ message: 'unexpected mock route' }) };
  };
  const held = await worker.runWorker({
    token: 'test-token', repository: worker.REPOSITORY, runId: 124,
    issueNumber: 777, now: new Date(now.getTime() + 1000), fetch: leaseFetch,
  });
  assert.strictEqual(held.results[0].status, 'leased-elsewhere');
  assert.strictEqual(leaseComments.length, 2);
  const reclaimed = await worker.runWorker({
    token: 'test-token', repository: worker.REPOSITORY, runId: 125,
    issueNumber: 777, now: new Date(leaseExpiry.getTime() + 1000), fetch: leaseFetch,
  });
  assert.strictEqual(reclaimed.results[0].status, 'completed-intake-only');
  const reclaimedReceipts = worker.parseReceipts(leaseComments, task);
  assert(reclaimedReceipts.some(x => x.state === 'leased' && x.run_id === 125 && x.fencing_token === 2));
  console.log('durable worker read-only lifecycle: regression assertions passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
