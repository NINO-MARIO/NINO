'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-worker-pool-'));
  const store = createFileStore({ statePath: path.join(root, 'state.json') });
  await store.open();
  const total = 6;
  for (let i = 1; i <= total; i += 1) {
    await store.enqueue({
      task_id: 'pool-task-' + String(i).padStart(3, '0'),
      task_type: 'runtime.pool-test',
      payload: { index: i },
    });
  }

  let active = 0;
  let maxActive = 0;
  const startedWorkers = new Set();
  const events = [];
  const agent = createRuntimeAgent({
    store,
    agentId: 'nino-pool-test',
    workerCount: 3,
    pollMs: 100,
    leaseMs: 1000,
    taskTimeoutMs: 2000,
    onEvent(event) {
      events.push(event);
      if (event.type === 'task.started') startedWorkers.add(event.worker_id);
    },
    handlers: {
      'runtime.pool-test': async payload => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise(resolve => setTimeout(resolve, 100));
        active -= 1;
        return { completed_index: payload.index };
      },
    },
  });

  assert.deepEqual(await agent.start(), { started: true, worker_count: 3 });
  assert.equal(agent.status().worker_count, 3);
  assert.equal(agent.status().worker_ids.length, 3);
  assert.equal(new Set(agent.status().worker_ids).size, 3);
  const deadline = Date.now() + 5000;
  let snapshot;
  do {
    await new Promise(resolve => setTimeout(resolve, 30));
    snapshot = await store.snapshot();
  } while (Date.now() < deadline && snapshot.tasks.some(task => task.state !== 'completed'));

  assert.equal(snapshot.tasks.filter(task => task.state === 'completed').length, total);
  assert.ok(maxActive >= 2, 'worker lanes must execute tasks concurrently');
  assert.ok(maxActive <= 3, 'active tasks must respect the configured worker limit');
  assert.equal(startedWorkers.size, 3, 'each worker lane should claim work with its own identity');
  assert.ok(events.some(event => event.type === 'runtime.started' && event.details.worker_count === 3));
  await agent.stop();
  assert.equal(agent.status().state, 'offline');
  assert.equal(agent.status().active_workers, 0);

  await assert.rejects(Promise.resolve().then(() => createRuntimeAgent({
    store, agentId: 'invalid-pool', workerCount: 9, handlers: {},
  })), /worker count or agent identity/);

  const reopened = createFileStore({ statePath: path.join(root, 'state.json') });
  await reopened.open();
  assert.equal((await reopened.snapshot()).tasks.filter(task => task.state === 'completed').length, total);
  await reopened.close();
  fs.rmSync(root, { recursive: true, force: true });
  console.log('runtime worker pool: bounded concurrency, distinct lease owners, durable completion and graceful shutdown passed');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
