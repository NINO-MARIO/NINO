'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');
const { createRuntimeHttpServer } = require('./http-adapter');

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-runtime-http-'));
  const store = createFileStore({ statePath: path.join(root, 'state.json') });
  const agent = createRuntimeAgent({
    store, agentId: 'runtime-http-test', pollMs: 100, leaseMs: 1000, taskTimeoutMs: 500,
    handlers: { 'runtime.echo': async payload => ({ echoed: payload.message }) },
  });
  const token = 'nino-test-token-' + 'x'.repeat(40);
  const server = createRuntimeHttpServer({ store, agent, token });
  try {
    await agent.start();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    const base = 'http://127.0.0.1:' + address.port;

    const health = await fetch(base + '/health');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).ok, true);

    const denied = await fetch(base + '/v1/status');
    assert.equal(denied.status, 401);

    const wrongType = await fetch(base + '/v1/tasks', {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'text/plain' }, body: '{}',
    });
    assert.equal(wrongType.status, 415);

    const submitted = await fetch(base + '/v1/tasks', {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ task_id: 'task-http-001', task_type: 'runtime.echo', payload: { message: 'command-center' } }),
    });
    assert.equal(submitted.status, 202);
    const duplicate = await fetch(base + '/v1/tasks', {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ task_id: 'task-http-001', task_type: 'runtime.echo', payload: { message: 'command-center' } }),
    });
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).duplicate, true);

    let task = null;
    for (let i = 0; i < 30; i++) {
      const response = await fetch(base + '/v1/tasks/task-http-001', { headers: { authorization: 'Bearer ' + token } });
      assert.equal(response.status, 200);
      task = (await response.json()).task;
      if (task.state === 'completed') break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(task.state, 'completed');
    assert.deepEqual(task.result, { echoed: 'command-center' });

    const status = await fetch(base + '/v1/status', { headers: { authorization: 'Bearer ' + token } });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).runtime.agent_id, 'runtime-http-test');

    const metrics = await fetch(base + '/v1/metrics', { headers: { authorization: 'Bearer ' + token } });
    assert.equal(metrics.status, 200);
    const metricBody = await metrics.json();
    assert.equal(metricBody.tasks.total, 1);
    assert.equal(metricBody.tasks.completed, 1);
    assert.equal(metricBody.tasks.queued, 0);
    assert.equal(metricBody.tasks.failed, 0);
    console.log('persistent runtime HTTP adapter: regression assertions passed');
  } finally {
    await new Promise(resolve => server.close(() => resolve()));
    await agent.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
