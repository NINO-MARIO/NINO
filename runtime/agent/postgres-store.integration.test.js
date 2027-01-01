'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createPostgresStore } = require('./postgres-store');

async function run() {
  const connectionString = process.env.NINO_RUNTIME_TEST_DATABASE_URL;
  if (!connectionString) {
    process.stdout.write('SKIP PostgreSQL integration test: NINO_RUNTIME_TEST_DATABASE_URL is not set\n');
    return;
  }
  const { Pool } = require('pg');
  const url = new URL(connectionString);
  const host = url.hostname.replaceAll('[', '').replaceAll(']', '');
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!['localhost', '127.0.0.1', '::1'].includes(host) || database !== 'nino_runtime_test') {
    throw new Error('refusing destructive PostgreSQL integration test outside the local nino_runtime_test database');
  }

  const pool = new Pool({ connectionString, max: 16, connectionTimeoutMillis: 5000, application_name: 'nino-runtime-ci-test' });
  const store = createPostgresStore({ pool });
  try {
    // This database is a disposable GitHub Actions service container, guarded above.
    await pool.query('DROP SCHEMA IF EXISTS nino_runtime CASCADE');
    const migration = fs.readFileSync(path.join(__dirname, 'migrations', '001_runtime_tasks.sql'), 'utf8');
    await pool.query(migration);
    await store.open();

    const first = await store.enqueue({
      task_id: 'idem-task-001', task_type: 'runtime.idempotency-check', payload: { safe: true }, idempotency_key: 'idem-key-001',
    });
    assert.equal(first.accepted, true);
    const duplicate = await store.enqueue({
      task_id: 'idem-task-002', task_type: 'runtime.idempotency-check', payload: { safe: true }, idempotency_key: 'idem-key-001',
    });
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.task.task_id, 'idem-task-001');

    const taskCount = 12;
    for (let i = 0; i < taskCount; i += 1) {
      const suffix = String(i).padStart(4, '0');
      await store.enqueue({ task_id: 'queue-' + suffix, task_type: 'runtime.health-check', payload: { sequence: i } });
    }
    const claims = await Promise.all(Array.from({ length: taskCount }, (_, i) =>
      store.claimNext('worker-' + String(i).padStart(4, '0'), 30000, ['runtime.health-check'])));
    assert.equal(claims.filter(Boolean).length, taskCount, 'concurrent workers must each claim one task');
    assert.equal(new Set(claims.map(task => task.task_id)).size, taskCount, 'SKIP LOCKED claims must not duplicate tasks');
    await Promise.all(claims.map(task => store.complete(task.task_id, task.lease.owner_id, task.fencing_token, { completed: true })));

    await store.enqueue({ task_id: 'stale-task-001', task_type: 'runtime.stale-check', payload: {}, max_attempts: 2 });
    const staleLease = await store.claimNext('worker-stale-old', 30000, ['runtime.stale-check']);
    await pool.query(String.raw`UPDATE nino_runtime.tasks
      SET lease_heartbeat_at = clock_timestamp() - INTERVAL '2 seconds',
          lease_expires_at = clock_timestamp() - INTERVAL '1 second'
      WHERE task_id = $1`, [staleLease.task_id]);
    await assert.rejects(store.heartbeat(staleLease.task_id, staleLease.lease.owner_id, staleLease.fencing_token, 30000), /stale fencing token/);
    const freshLease = await store.claimNext('worker-stale-new', 30000, ['runtime.stale-check']);
    assert.equal(freshLease.fencing_token, staleLease.fencing_token + 1);
    await assert.rejects(store.complete(staleLease.task_id, staleLease.lease.owner_id, staleLease.fencing_token, { stale: true }), /stale fencing token/);
    await store.complete(freshLease.task_id, freshLease.lease.owner_id, freshLease.fencing_token, { fresh: true });

    await store.enqueue({ task_id: 'retry-task-001', task_type: 'runtime.retry-check', payload: {}, max_attempts: 2 });
    const firstAttempt = await store.claimNext('worker-retry-1', 30000, ['runtime.retry-check']);
    const retried = await store.fail(firstAttempt.task_id, firstAttempt.lease.owner_id, firstAttempt.fencing_token, new Error('transient'));
    assert.equal(retried.state, 'queued');
    await pool.query("UPDATE nino_runtime.tasks SET available_at = clock_timestamp() + INTERVAL '1 minute' WHERE task_id = $1", [firstAttempt.task_id]);
    assert.equal(await store.claimNext('worker-retry-too-early', 30000, ['runtime.retry-check']), null);
    await pool.query('UPDATE nino_runtime.tasks SET available_at = clock_timestamp() WHERE task_id = $1', [firstAttempt.task_id]);
    const secondAttempt = await store.claimNext('worker-retry-2', 30000, ['runtime.retry-check']);
    const failed = await store.fail(secondAttempt.task_id, secondAttempt.lease.owner_id, secondAttempt.fencing_token, new Error('permanent'));
    assert.equal(failed.state, 'failed');

    await store.enqueue({ task_id: 'expired-task-001', task_type: 'runtime.expiry-check', payload: {}, max_attempts: 1 });
    const expiredLease = await store.claimNext('worker-expired', 30000, ['runtime.expiry-check']);
    await pool.query(String.raw`UPDATE nino_runtime.tasks
      SET lease_heartbeat_at = clock_timestamp() - INTERVAL '2 seconds',
          lease_expires_at = clock_timestamp() - INTERVAL '1 second'
      WHERE task_id = $1`, [expiredLease.task_id]);
    assert.equal(await store.recoverExpired(), true);
    assert.equal((await store.getTask(expiredLease.task_id)).state, 'failed');

    const stats = await store.stats();
    assert.equal(stats.total, 16);
    assert.equal(stats.completed, 13);
    assert.equal(stats.failed, 2);
    assert.equal(stats.queued, 1);
    await store.close();
    await store.open();
    assert.equal((await store.getTask('idem-task-001')).state, 'queued');
    process.stdout.write('NINO PostgreSQL integration tests passed: migration, idempotency, concurrent SKIP LOCKED claims, fencing, retries, recovery, stats, and pool reopen\n');
  } finally {
    await store.close().catch(() => {});
    await pool.query('DROP SCHEMA IF EXISTS nino_runtime CASCADE').catch(() => {});
    await pool.end();
  }
}

run().catch(error => { process.stderr.write(String(error.stack || error) + '\n'); process.exitCode = 1; });
