'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');
const { createPolicyEngine } = require('../security/policy-engine');
const { createRuntimeCommandHandler } = require('../security/command-handler');

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-command-handler-'));
  const workspaceRoot = path.join(root, 'workspaces');
  fs.mkdirSync(workspaceRoot, { recursive: true, mode: 0o700 });
  const calls = [];
  const handler = createRuntimeCommandHandler({
    policy: createPolicyEngine(),
    sandbox: {
      execute: async request => {
        calls.push(request);
        return {
          exitCode: 0, timedOut: false, cancelled: false,
          stdout: 'sandbox-ok', stderr: '', outputTruncated: false,
          sandbox: { backend: 'fake-test', network: 'none' },
        };
      },
    },
    workspaceForTask: async taskId => {
      const workspace = path.join(workspaceRoot, taskId);
      fs.mkdirSync(workspace, { recursive: true, mode: 0o700 });
      return workspace;
    },
  });
  const store = createFileStore({ statePath: path.join(root, 'state.json') });
  const agent = createRuntimeAgent({
    store, agentId: 'runtime-command-test', pollMs: 100, leaseMs: 1000, taskTimeoutMs: 5000,
    handlers: { 'runtime.command.execute': handler },
  });
  try {
    await agent.start();
    await store.enqueue({
      task_id: 'task-command-valid', task_type: 'runtime.command.execute',
      payload: { command: { executable: 'node', argv: ['--version'] }, timeout_ms: 500 },
      max_attempts: 1,
    });
    await store.enqueue({
      task_id: 'task-command-forged', task_type: 'runtime.command.execute',
      payload: { command: { executable: 'node', argv: ['--version'] }, workspacePath: '/tmp/forged' },
      max_attempts: 1,
    });
    const deadline = Date.now() + 4000;
    let snapshot;
    do {
      await new Promise(resolve => setTimeout(resolve, 50));
      snapshot = await store.snapshot();
    } while (Date.now() < deadline && snapshot.tasks.some(task => task.state === 'queued' || task.state === 'running'));
    const valid = snapshot.tasks.find(task => task.task_id === 'task-command-valid');
    const forged = snapshot.tasks.find(task => task.task_id === 'task-command-forged');
    assert.equal(valid.state, 'completed');
    assert.equal(valid.result.policy.decision, 'allow');
    assert.equal(valid.result.result.stdout, 'sandbox-ok');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command.executable, 'node');
    assert.equal(calls[0].signal instanceof AbortSignal, true);
    assert.ok(calls[0].workspacePath.startsWith(workspaceRoot));
    assert.equal(forged.state, 'failed');
    assert.match(forged.last_error, /unsupported or missing fields/);
    console.log('runtime command integration: Runtime -> Policy -> command handler -> sandbox contract passed');
  } finally {
    await agent.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
