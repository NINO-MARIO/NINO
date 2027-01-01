'use strict';
const assert = require('node:assert/strict');
const { createPostgresStore, normalizeInput } = require('./postgres-store');

function row(overrides = {}) {
  const now = new Date('2027-01-01T00:00:00.000Z');
  return {
    task_id: 'task-001', task_type: 'runtime.health-check', payload: { ping: true },
    idempotency_key: 'idem-001', state: 'queued', attempts: 0, max_attempts: 3,
    fencing_token: 0, created_at: now, updated_at: now, available_at: now,
    lease_owner_id: null, lease_heartbeat_at: null, lease_expires_at: null,
    result: null, last_error: null,
    ...overrides,
  };
}
function mockPool(handler) {
  const calls = [];
  let ended = 0;
  return {
    calls,
    get ended() { return ended; },
    async query(sql, params) { calls.push({ sql, params }); return handler(sql, params, calls.length); },
    async end() { ended += 1; },
  };
}
async function openedStore(pool) {
  const store = createPostgresStore({ pool, ownsPool: true });
  await store.open();
  return store;
}

async function run() {
  assert.throws(() => createPostgresStore(), /query pool/);
  assert.throws(() => normalizeInput({ task_id: 'a', task_type: 'x', payload: {} }), /task_id or task_type/);
  assert.throws(() => normalizeInput({ task_id: 'task-001', task_type: 'runtime.health-check', payload: [], }), /payload must be a JSON object/);
  assert.throws(() => normalizeInput({ task_id: 'task-001', task_type: 'runtime.health-check', payload: {}, max_attempts: 6 }), /max_attempts/);

  const badSchemaPool = mockPool(() => ({ rows: [{ version: 2 }], rowCount: 1 }));
  const badSchemaStore = createPostgresStore({ pool: badSchemaPool });
  await assert.rejects(badSchemaStore.open(), /schema version.*unsupported/);
  const unavailablePool = mockPool(() => { const error = new Error('connection refused'); error.code = 'ECONNREFUSED'; throw error; });
  const unavailableStore = createPostgresStore({ pool: unavailablePool });
  await assert.rejects(unavailableStore.open(), /database error ECONNREFUSED/);

  const pool = mockPool((sql, params) => {
    if (sql.includes('SELECT version FROM nino_runtime.schema_version')) return { rows: [{ version: 1 }], rowCount: 1 };
    if (sql.includes('INSERT INTO nino_runtime.tasks')) return { rows: [row({ task_type: params[1], payload: JSON.parse(params[2]), idempotency_key: params[3], max_attempts: params[4] })], rowCount: 1 };
    if (sql.includes('SELECT * FROM nino_runtime.tasks') && sql.includes('idempotency_key')) return { rows: [row()], rowCount: 1 };
    if (sql.includes('WITH candidate AS')) return { rows: [row({
      state: 'running', attempts: 1, fencing_token: 1, lease_owner_id: params[0],
      lease_heartbeat_at: new Date('2027-01-01T00:00:00.000Z'),
      lease_expires_at: new Date('2027-01-01T00:00:30.000Z'),
    })], rowCount: 1 };
    if (sql.includes('SET lease_heartbeat_at')) return { rows: [{ lease_heartbeat_at: new Date('2027-01-01T00:00:05.000Z'), lease_expires_at: new Date('2027-01-01T00:00:35.000Z') }], rowCount: 1 };
    if (sql.includes("SET state = 'completed'")) return { rows: [row({ state: 'completed', result: { ok: true }, attempts: 1, fencing_token: 1 })], rowCount: 1 };
    if (sql.includes('SELECT COUNT(*)::integer')) return { rows: [{ total: '2', queued: '1', running: '1', completed: '0', failed: '0', oldest_queued_at: new Date('2027-01-01T00:00:00.000Z') }], rowCount: 1 };
    if (sql.includes('SELECT * FROM nino_runtime.tasks ORDER BY')) return { rows: [row()], rowCount: 1 };
    if (sql.includes('UPDATE nino_runtime.tasks') && sql.includes('worker lease expired')) return { rows: [], rowCount: 0 };
    throw new Error('unexpected SQL in test: ' + sql.slice(0, 80));
  });
  const store = await openedStore(pool);
  const accepted = await store.enqueue({ task_id: 'task-001', task_type: 'runtime.health-check', payload: { ping: true }, idempotency_key: 'idem-001' });
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.task.state, 'queued');
  assert.equal(pool.calls.some(call => call.sql.includes('ON CONFLICT DO NOTHING')), true);

  const duplicatePool = mockPool((sql) => {
    if (sql.includes('SELECT version FROM nino_runtime.schema_version')) return { rows: [{ version: 1 }], rowCount: 1 };
    if (sql.includes('INSERT INTO nino_runtime.tasks')) return { rows: [], rowCount: 0 };
    if (sql.includes('SELECT * FROM nino_runtime.tasks') && sql.includes('idempotency_key')) return { rows: [row()], rowCount: 1 };
    throw new Error('unexpected duplicate SQL');
  });
  const duplicateStore = await openedStore(duplicatePool);
  const duplicate = await duplicateStore.enqueue({ task_id: 'task-002', task_type: 'runtime.health-check', payload: { ping: true }, idempotency_key: 'idem-001' });
  assert.equal(duplicate.accepted, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.task.task_id, 'task-001');

  const claimed = await store.claimNext('worker-001', 30000, ['runtime.health-check']);
  assert.equal(claimed.state, 'running');
  assert.equal(claimed.lease.owner_id, 'worker-001');
  const claimSql = pool.calls.find(call => call.sql.includes('WITH candidate AS')).sql;
  assert.match(claimSql, /FOR UPDATE SKIP LOCKED/);
  assert.match(claimSql, /clock_timestamp\(\)/);
  assert.match(claimSql, /fencing_token = task\.fencing_token \+ 1/);

  const heartbeat = await store.heartbeat('task-001', 'worker-001', 1, 30000);
  assert.equal(heartbeat.expires_at, '2027-01-01T00:00:35.000Z');
  const completed = await store.complete('task-001', 'worker-001', 1, { ok: true });
  assert.equal(completed.state, 'completed');

  const failPool = mockPool((sql, params) => {
    if (sql.includes('SELECT version FROM nino_runtime.schema_version')) return { rows: [{ version: 1 }], rowCount: 1 };
    if (sql.includes('worker lease expired')) return { rows: [], rowCount: 0 };
    if (sql.includes('WITH candidate AS')) return { rows: [row({ state: 'running', attempts: 1, fencing_token: 1, lease_owner_id: params[0], lease_heartbeat_at: new Date('2027-01-01T00:00:00.000Z'), lease_expires_at: new Date('2027-01-01T00:00:30.000Z') })], rowCount: 1 };
    if (sql.includes('SET state = CASE WHEN attempts < max_attempts')) return { rows: [row({ state: 'queued', attempts: 1, fencing_token: 1, last_error: 'temporary' })], rowCount: 1 };
    throw new Error('unexpected fail SQL');
  });
  const failStore = await openedStore(failPool);
  await failStore.claimNext('worker-fail', 30000, ['runtime.health-check']);
  const failed = await failStore.fail('task-001', 'worker-fail', 1, new Error('temporary'));
  assert.equal(failed.state, 'queued');
  assert.match(failPool.calls.find(call => call.sql.includes('SET state = CASE WHEN attempts < max_attempts')).sql, /fencing_token = \$3/);
  await failStore.destroy();

  const stats = await store.stats();
  assert.deepEqual(stats, { total: 2, queued: 1, running: 1, completed: 0, failed: 0, oldest_queued_at: '2027-01-01T00:00:00.000Z' });
  assert.equal(pool.calls.find(call => call.sql.includes('SELECT COUNT(*)::integer')).sql.includes('payload'), false);
  assert.equal(typeof store.snapshot, 'undefined', 'PostgreSQL store must not expose an unbounded task snapshot');

  const stalePool = mockPool((sql) => {
    if (sql.includes('SELECT version FROM nino_runtime.schema_version')) return { rows: [{ version: 1 }], rowCount: 1 };
    if (sql.includes('worker lease expired')) return { rows: [], rowCount: 0 };
    if (sql.includes('SET lease_heartbeat_at')) return { rows: [], rowCount: 0 };
    throw new Error('unexpected stale SQL');
  });
  const staleStore = await openedStore(stalePool);
  await assert.rejects(staleStore.heartbeat('task-001', 'worker-old', 1, 30000), /stale fencing token/);

  await store.close();
  assert.equal(pool.ended, 0, 'logical close must preserve the pool for bounded in-process agent restart');
  await store.open();
  await store.close();
  await store.destroy();
  await store.destroy();
  assert.equal(pool.ended, 1, 'destroy must be idempotent across overlapping shutdown signals');
  await duplicateStore.destroy();
  await staleStore.destroy();

  process.stdout.write('NINO PostgreSQL task store tests passed\n');
}

run().catch(error => { process.stderr.write(String(error.stack || error) + '\n'); process.exitCode = 1; });
