'use strict';
const assert = require('node:assert/strict');
const { createRepairSupervisor } = require('./repair-supervisor');
async function run() {
  let timerCallback = null, timerCleared = false, recovered = false, starts = 1, stops = 0, state = 'idle';
  const events = [];
  const store = {
    async recoverExpired() { const value = recovered; recovered = false; return value; },
    async snapshot() { return { tasks: [{ state: 'queued' }, { state: 'failed' }, { state: 'completed' }] }; },
  };
  const agent = {
    status() { return { state }; },
    async stop() { stops += 1; state = 'offline'; },
    async start() { starts += 1; state = 'idle'; return { started: true }; },
  };
  const supervisor = createRepairSupervisor({
    agent, store, clock: () => 1000000, intervalMs: 1000, maxRestarts: 2,
    setInterval(fn) { timerCallback = fn; return { unref() {} }; },
    clearInterval() { timerCleared = true; }, onEvent(event) { events.push(event); },
  });
  assert.deepEqual(supervisor.start(), { started: true });
  assert.equal(supervisor.start().started, false);
  recovered = true;
  const first = await supervisor.check();
  assert.equal(first.ok, true);
  assert.equal(first.recovered_expired_leases, true);
  assert.deepEqual(first.queue, { queued: 1, running: 0, completed: 1, failed: 1 });
  assert.equal(first.restarted, false);
  assert.ok(events.some(event => event.type === 'runtime.repair.leases_recovered'));
  state = 'offline';
  const second = await supervisor.check();
  assert.equal(second.restarted, true);
  assert.equal(starts, 2);
  assert.equal(stops, 1);
  state = 'offline'; await supervisor.check();
  state = 'offline';
  const exhausted = await supervisor.check();
  assert.equal(exhausted.ok, false);
  assert.equal(exhausted.reason, 'restart_budget_exhausted');
  assert.equal(starts, 3);
  assert.equal(typeof timerCallback, 'function');
  await timerCallback();
  await supervisor.stop();
  assert.equal(timerCleared, true);
  assert.equal(supervisor.status().running, false);
  await assert.rejects(Promise.resolve().then(() => createRepairSupervisor({ agent: {}, store })), /compatible runtime agent/);
  let statsCalls = 0, snapshotCalls = 0;
  const statsStore = {
    async recoverExpired() { return false; },
    async stats() { statsCalls += 1; return { queued: 2, running: 1, completed: 3, failed: 0 }; },
    async snapshot() { snapshotCalls += 1; throw new Error('stats path must not load the task snapshot'); },
  };
  const statsAgent = { status() { return { state: 'idle' }; }, async stop() {}, async start() { return { started: true }; } };
  const statsSupervisor = createRepairSupervisor({ agent: statsAgent, store: statsStore, intervalMs: 1000, setInterval() { return { unref() {} }; }, clearInterval() {} });
  statsSupervisor.start();
  const statsReport = await statsSupervisor.check();
  assert.equal(statsReport.ok, true);
  assert.deepEqual(statsReport.queue, { queued: 2, running: 1, completed: 3, failed: 0 });
  assert.equal(statsCalls, 1);
  assert.equal(snapshotCalls, 0);
  await statsSupervisor.stop();

  console.log('runtime repair supervisor: bounded lease recovery, queue diagnostics, offline restart budget and shutdown passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
