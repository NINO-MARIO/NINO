'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAuditLog } = require('./audit-log');

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-audit-log-'));
  const filePath = path.join(root, 'runtime.jsonl');
  try {
    const log = createAuditLog({ filePath });
    assert.equal((await log.open()).opened, true);
    const first = await log.append({
      type: 'runtime.task.started', at: '2026-12-24T08:00:00.000Z',
      task_id: 'task-audit-001', task_type: 'runtime.health-check',
      token: 'must-not-be-stored', payload: { private: 'must-not-be-stored' },
    });
    assert.equal(first.seq, 1);
    await Promise.all([
      log.append({ type: 'runtime.worker.heartbeat', worker_id: 'worker-1' }),
      log.append({ type: 'runtime.task.completed', task_id: 'task-audit-001', details: { status: 'ok' } }),
    ]);
    const rows = await log.query({ limit: 10 });
    assert.equal(rows.length, 3);
    assert.deepEqual(rows.map(row => row.seq), [1, 2, 3]);
    assert.equal(rows[0].details.task_id, 'task-audit-001');
    assert.equal(Object.hasOwn(rows[0].details, 'token'), false);
    assert.equal(Object.hasOwn(rows[0].details, 'payload'), false);
    assert.equal(rows[2].previous_hash, rows[1].hash);
    assert.equal(log.status().healthy, true);
    await log.close();

    const reopened = createAuditLog({ filePath });
    assert.equal((await reopened.open()).entries, 3);
    await reopened.append({ type: 'runtime.shutdown', signal: 'SIGTERM' });
    await reopened.close();

    const tampered = fs.readFileSync(filePath, 'utf8').replace('runtime.task.started', 'runtime.task.forged');
    fs.writeFileSync(filePath, tampered);
    const verifier = createAuditLog({ filePath });
    await assert.rejects(verifier.open(), /hash chain verification failed/);
    console.log('runtime audit log: append ordering, redaction, bounded query, restart verification and tamper detection passed');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
