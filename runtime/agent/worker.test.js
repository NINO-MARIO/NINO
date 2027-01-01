'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { createRuntimeHttpServer } = require('./http-adapter');

const workerPath = path.join(__dirname, 'worker.js');
const token = 'nino-worker-smoke-' + 'x'.repeat(40);

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

function waitForLine(child, predicate, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error('worker did not become ready before timeout')), timeoutMs);
    child.stdout.on('data', chunk => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (predicate(parsed)) { clearTimeout(timer); resolve(parsed); return; }
        } catch (_) {}
      }
    });
    child.stderr.on('data', chunk => {
      const line = chunk.toString('utf8');
      if (line.includes('failed to start')) { clearTimeout(timer); reject(new Error(line)); }
    });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      reject(new Error('worker exited before readiness: code=' + code + ' signal=' + signal));
    });
  });
}

function startWorker(env) {
  const child = spawn(process.execPath, [workerPath], {
    cwd: path.resolve(__dirname, '../..'),
    env: Object.assign({}, process.env, env),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return child;
}

async function stopWorker(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('worker did not stop gracefully within 5 seconds'));
    }, 5000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  });
}

async function testAggregateMetricsRoute() {
  const expected = {
    total: 7, queued: 2, running: 1, completed: 3, failed: 1,
    oldest_queued_at: '2027-01-01T00:00:00.000Z',
  };
  let snapshotCalls = 0;
  const store = {
    enqueue: async () => ({ accepted: true }),
    getTask: async () => null,
    stats: async () => expected,
    snapshot: async () => { snapshotCalls += 1; throw new Error('aggregate metrics must not load task snapshots'); },
  };
  const server = createRuntimeHttpServer({
    store,
    agent: { status: () => ({ state: 'idle' }) },
    token,
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/v1/metrics', {
      headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).tasks, expected);
    assert.equal(snapshotCalls, 0, 'aggregate store metrics must not read unbounded task snapshots');
  } finally {
    await new Promise(resolve => server.close(() => resolve()));
  }
}

function runPostgresStoreUnitTests() {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'postgres-store.test.js')], {
    cwd: path.resolve(__dirname, '../..'), encoding: 'utf8', timeout: 30000,
  });
  assert.equal(result.status, 0, 'PostgreSQL store unit tests failed: ' + (result.stdout || '') + (result.stderr || ''));
}

async function run() {
  runPostgresStoreUnitTests();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-runtime-worker-'));
  const statePath = path.join(root, 'state.json');
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const env = {
    NINO_RUNTIME_API_TOKEN: token,
    NINO_RUNTIME_STATE_PATH: statePath,
    NINO_RUNTIME_HOST: '127.0.0.1',
    NINO_RUNTIME_PORT: String(port),
    NINO_RUNTIME_POLL_MS: '100',
    NINO_RUNTIME_AGENT_ID: 'runtime-worker-smoke',
  };
  let child = null;
  try {
    const missingToken = startWorker({
      NINO_RUNTIME_API_TOKEN: '',
      NINO_RUNTIME_STATE_PATH: path.join(root, 'missing-token.json'),
      NINO_RUNTIME_HOST: '127.0.0.1',
      NINO_RUNTIME_PORT: String(port + 1),
    });
    const missingExit = await new Promise(resolve => missingToken.once('exit', (code, signal) => resolve({ code, signal })));
    assert.equal(missingExit.code, 1, 'worker must fail closed when no API token is configured');

    child = startWorker(env);
    const ready = await waitForLine(child, event => event.type === 'runtime.listening');
    assert.equal(ready.host, '127.0.0.1');
    assert.equal(ready.port, port);

    const health = await fetch(base + '/health');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).state, 'idle');
    const runtimeStatus = await fetch(base + '/v1/status', { headers: { authorization: 'Bearer ' + token } });
    assert.equal(runtimeStatus.status, 200);
    const runtimeSnapshot = (await runtimeStatus.json()).runtime;
    const supported = runtimeSnapshot.supported_task_types;
    assert.equal(runtimeSnapshot.worker_count, 2, 'command-base worker must start with two bounded worker lanes');
    assert.equal(runtimeSnapshot.active_workers, 0);
    assert.ok(supported.includes('runtime.logs.status'));
    assert.ok(supported.includes('runtime.logs.query'));
    for (const type of ['runtime.health-check', 'runtime.logs.status', 'runtime.logs.query', 'runtime.github.pr-status', 'runtime.github.commit-checks', 'runtime.github.main-branch']) {
      assert.ok(supported.includes(type), 'worker must register ' + type);
    }

    const submitted = await fetch(base + '/v1/tasks', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ task_id: 'task-worker-smoke-001', task_type: 'runtime.health-check', payload: {} }),
    });
    assert.equal(submitted.status, 202);

    let task = null;
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const response = await fetch(base + '/v1/tasks/task-worker-smoke-001', {
        headers: { authorization: 'Bearer ' + token },
      });
      assert.equal(response.status, 200);
      task = (await response.json()).task;
      if (task.state === 'completed') break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(task.state, 'completed');
    assert.equal(task.result.ok, true);
    const metrics = await fetch(base + '/v1/metrics', { headers: { authorization: 'Bearer ' + token } });
    assert.equal(metrics.status, 200);
    const metricBody = await metrics.json();
    assert.equal(metricBody.tasks.total, 1);
    assert.equal(metricBody.tasks.completed, 1);
    assert.equal(metricBody.tasks.queued, 0);
    assert.equal(metricBody.tasks.failed, 0);

    await stopWorker(child);
    child = null;
    assert.ok(fs.existsSync(statePath), 'worker must persist its journal before graceful exit');
    const logPath = statePath + '.logs.jsonl';
    assert.ok(fs.existsSync(logPath), 'worker must persist its native LOGS journal');
    const logEvents = fs.readFileSync(logPath, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line).event);
    assert.ok(logEvents.includes('runtime.starting'));
    assert.ok(logEvents.includes('runtime.listening'));
    assert.ok(logEvents.includes('runtime.shutdown_requested'));

    child = startWorker(env);
    await waitForLine(child, event => event.type === 'runtime.listening');
    const recovered = await fetch(base + '/v1/tasks/task-worker-smoke-001', {
      headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(recovered.status, 200);
    assert.equal((await recovered.json()).task.state, 'completed');
    await testAggregateMetricsRoute();
    if (process.env.NINO_RUNTIME_TEST_DATABASE_URL) {
      const integration = spawnSync(process.execPath, [path.join(__dirname, 'postgres-store.integration.test.js')], {
        cwd: path.resolve(__dirname, '../..'), env: process.env, encoding: 'utf8', timeout: 30000,
      });
      assert.equal(integration.status, 0, 'PostgreSQL integration wrapper failed: ' + (integration.stdout || '') + (integration.stderr || ''));
    }
    console.log('persistent runtime worker process and HTTP metrics: startup, auth, task execution, restart persistence, file snapshot fallback, bounded aggregate metrics and optional PostgreSQL integration passed');
  } finally {
    if (child) await stopWorker(child).catch(() => {});
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
