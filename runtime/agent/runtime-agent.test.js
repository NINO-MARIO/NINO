'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-runtime-'));
  const statePath = path.join(root, 'state.json');
  const fakeClock = { value: Date.now() };
  const store = createFileStore({ statePath, clock: () => fakeClock.value });
  await store.open();

  const queued = await store.enqueue({ task_id: 'task-runtime-001', task_type: 'runtime.echo', payload: { message: 'hello' }, idempotency_key: 'idem-runtime-001' });
  assert.equal(queued.accepted, true);
  assert.equal((await store.enqueue({ task_id: 'task-runtime-001', task_type: 'runtime.echo', payload: { message: 'hello' } })).duplicate, true);
  assert.equal((await store.enqueue({ task_id: 'task-runtime-002', task_type: 'runtime.echo', payload: { message: 'hello' }, idempotency_key: 'idem-runtime-001' })).duplicate, true);
  await assert.rejects(store.enqueue({ task_id: 'task-runtime-001', task_type: 'runtime.echo', payload: { message: 'different' } }), /different content/);
  await assert.rejects(store.enqueue({ task_id: 'task-runtime-003', task_type: 'runtime.echo', payload: ['not-object'] }), /JSON object/);
  await assert.rejects(store.enqueue({ task_id: 'task-runtime-004', task_type: 'runtime.echo', payload: { x: 'a'.repeat(33000) } }), /size limit/);

  const secondStore = createFileStore({ statePath });
  await assert.rejects(secondStore.open(), /already active/);

  const claimed = await store.claimNext('runtime-worker-001', 30000, ['runtime.echo']);
  assert.equal(claimed.state, 'running');
  assert.equal(claimed.attempts, 1);
  await assert.rejects(store.complete(claimed.task_id, 'runtime-worker-other', claimed.fencing_token, { ok: true }), /stale fencing token/);
  await assert.rejects(store.heartbeat(claimed.task_id, 'runtime-worker-001', claimed.fencing_token, 0), /lease duration is invalid/);
  await store.heartbeat(claimed.task_id, 'runtime-worker-001', claimed.fencing_token, 30000);
  await store.complete(claimed.task_id, 'runtime-worker-001', claimed.fencing_token, { echoed: 'hello' });
  assert.equal((await store.getTask(claimed.task_id)).state, 'completed');

  await store.enqueue({ task_id: 'task-runtime-retry', task_type: 'runtime.echo', payload: { message: 'retry' }, max_attempts: 2 });
  const retry = await store.claimNext('runtime-worker-001', 1000, ['runtime.echo']);
  assert.equal(retry.task_id, 'task-runtime-retry');
  const failed = await store.fail(retry.task_id, 'runtime-worker-001', retry.fencing_token, new Error('temporary'));
  assert.equal(failed.state, 'queued');
  assert.equal(failed.attempts, 1);
  assert.ok(Date.parse(failed.available_at) > Date.now());
  fakeClock.value += 1000;
  const retryClaim = await store.claimNext('runtime-worker-001', 1000, ['runtime.echo']);
  assert.equal(retryClaim.task_id, 'task-runtime-retry');
  await store.complete(retryClaim.task_id, 'runtime-worker-001', retryClaim.fencing_token, { retried: true });

  await store.enqueue({ task_id: 'task-runtime-unhandled', task_type: 'runtime.not-registered', payload: {} });
  assert.equal(await store.claimNext('runtime-worker-001', 1000, ['runtime.echo']), null);
  await assert.rejects(store.claimNext('runtime-worker-001', 1000, ['INVALID TYPE']), /allowed task types/);

  await store.enqueue({ task_id: 'task-runtime-expired', task_type: 'runtime.expire', payload: {} });
  const expiring = await store.claimNext('runtime-worker-001', 1000, ['runtime.expire']);
  fakeClock.value += 1001;
  await assert.rejects(store.complete(expiring.task_id, 'runtime-worker-001', expiring.fencing_token, { stale: true }), /expired or stale/);
  await assert.rejects(store.heartbeat(expiring.task_id, 'runtime-worker-001', expiring.fencing_token, 1000), /expired or stale/);
  await store.recoverExpired();
  assert.equal((await store.getTask('task-runtime-expired')).state, 'queued');

  await store.enqueue({ task_id: 'task-runtime-recovery', task_type: 'runtime.echo', payload: { message: 'after-restart' } });
  const interrupted = await store.claimNext('runtime-worker-001', 1000, ['runtime.echo']);
  assert.equal(interrupted.task_id, 'task-runtime-recovery');
  await store.close();
  fakeClock.value += 2000;
  const recoveredStore = createFileStore({ statePath, clock: () => fakeClock.value });
  await recoveredStore.open();
  const recovered = await recoveredStore.claimNext('runtime-worker-002', 1000, ['runtime.echo']);
  assert.equal(recovered.task_id, 'task-runtime-recovery');
  assert.ok(recovered.fencing_token > interrupted.fencing_token);
  await assert.rejects(recoveredStore.complete(interrupted.task_id, 'runtime-worker-001', interrupted.fencing_token, { stale: true }), /stale fencing token/);
  await recoveredStore.enqueue({ task_id: 'task-runtime-agent', task_type: 'runtime.echo', payload: { message: 'agent-executed' } });
  await recoveredStore.enqueue({ task_id: 'task-runtime-heartbeat', task_type: 'runtime.slow', payload: { message: 'long-running' } });
  await recoveredStore.fail(recovered.task_id, 'runtime-worker-002', recovered.fencing_token, new Error('release recovery test lease'));
  const recoveredAgent = createRuntimeAgent({
    store: recoveredStore,
    agentId: 'runtime-worker-002',
    pollMs: 100,
    leaseMs: 1000,
    taskTimeoutMs: 2000,
    handlers: {
      'runtime.echo': async payload => ({ echoed: payload.message }),
      'runtime.slow': async payload => {
        await new Promise(resolve => setTimeout(resolve, 1200));
        return { echoed: payload.message, lease_renewed: true };
      },
    },
  });
  assert.equal((await recoveredAgent.start()).started, true);
  const executionDeadline = Date.now() + 3000;
  let snapshot;
  do {
    await new Promise(resolve => setTimeout(resolve, 100));
    snapshot = await recoveredStore.snapshot();
  } while (Date.now() < executionDeadline &&
    !snapshot.tasks.some(task => task.task_id === 'task-runtime-heartbeat' && task.state === 'completed'));
  
  assert.ok(snapshot.tasks.some(task => task.task_id === 'task-runtime-unhandled' && task.state === 'queued'));
  assert.ok(snapshot.tasks.some(task => task.task_id === 'task-runtime-agent' && task.state === 'completed'));
  assert.ok(snapshot.tasks.some(task => task.task_id === 'task-runtime-heartbeat' && task.state === 'completed' && task.result.lease_renewed));
  assert.ok(snapshot.tasks.some(task => task.task_id === 'task-runtime-recovery' && task.state === 'queued'));
  await recoveredAgent.stop();

  // A producer write racing graceful close must be fully persisted before the lock is released.
  await recoveredStore.open();
  const pendingWrite = recoveredStore.enqueue({ task_id: 'task-runtime-close-drain', task_type: 'runtime.echo', payload: { durable: true } });
  const closing = recoveredStore.close();
  await assert.rejects(recoveredStore.enqueue({ task_id: 'task-runtime-after-close', task_type: 'runtime.echo', payload: {} }), /is closing/);
  await Promise.all([pendingWrite, closing]);
  const verifyStore = createFileStore({ statePath });
  await verifyStore.open();
  assert.equal((await verifyStore.getTask('task-runtime-close-drain')).payload.durable, true);
  await verifyStore.close();

  const cappedPath = path.join(root, 'capped-state.json');
  const cappedStore = createFileStore({ statePath: cappedPath, maxStateBytes: 1024 });
  await cappedStore.open();
  await assert.rejects(cappedStore.enqueue({
    task_id: 'task-runtime-capacity', task_type: 'runtime.echo', payload: { content: 'x'.repeat(900) },
  }), /runtime state exceeds its configured size limit/);
  await assert.rejects(cappedStore.snapshot(), /restart is required/);
  await cappedStore.close();
  const afterCapacity = createFileStore({ statePath: cappedPath, maxStateBytes: 1024 });
  await afterCapacity.open();
  assert.equal((await afterCapacity.snapshot()).tasks.length, 0, 'failed capacity writes must not appear after restart');
  await afterCapacity.close();

  const corruptPath = path.join(root, 'corrupt-state.json');
  fs.writeFileSync(corruptPath, JSON.stringify({
    schema_version: 1, updated_at: new Date().toISOString(), tasks: [{ task_id: 'broken-record' }],
  }));
  const corruptStore = createFileStore({ statePath: corruptPath });
  await assert.rejects(corruptStore.open(), /malformed or duplicate task records/);
  assert.equal(fs.existsSync(corruptPath + '.lock'), false, 'failed recovery must release its lock');

  fs.rmSync(root, { recursive: true, force: true });
  console.log('persistent runtime agent: regression assertions passed');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
