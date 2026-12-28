'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');
const { createRuntimeHttpServer } = require('./http-adapter');
const { createRuntimeClient } = require('./client');

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-runtime-client-'));
  const store = createFileStore({ statePath: path.join(root, 'state.json') });
  const agent = createRuntimeAgent({
    store, agentId: 'runtime-client-test', pollMs: 100, leaseMs: 1000, taskTimeoutMs: 500,
    handlers: { 'runtime.echo': async payload => ({ echoed: payload.message }) },
  });
  const token = 'nino-client-test-' + 'x'.repeat(40);
  const server = createRuntimeHttpServer({ store, agent, token });
  try {
    await agent.start();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    const client = createRuntimeClient({ baseUrl, token });
    assert.equal((await client.health()).ok, true);
    assert.equal((await client.status()).runtime.agent_id, 'runtime-client-test');
    assert.equal((await client.metrics()).tasks.total, 0);

    const submitted = await client.enqueue({
      task_id: 'task-client-001', task_type: 'runtime.echo', payload: { message: 'sdk' },
    });
    assert.equal(submitted.accepted, true);
    const task = await client.waitForTask('task-client-001', { timeoutMs: 5000, pollMs: 100 });
    assert.equal(task.state, 'completed');
    assert.deepEqual(task.result, { echoed: 'sdk' });
    const metrics = await client.metrics();
    assert.equal(metrics.tasks.completed, 1);
    assert.equal(metrics.tasks.failed, 0);
    assert.equal((await client.getTask('task-client-001')).state, 'completed');

    await assert.rejects(Promise.resolve().then(() => createRuntimeClient({ baseUrl: 'http://example.org', token })), /require HTTPS/);
    await assert.rejects(Promise.resolve().then(() => createRuntimeClient({ baseUrl, token: 'short' })), /at least 32 bytes/);
    await assert.rejects(client.getTask('../invalid'), /task id is invalid/);
    console.log('persistent runtime client SDK: regression assertions passed');
  } finally {
    await new Promise(resolve => server.close(() => resolve()));
    await agent.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
