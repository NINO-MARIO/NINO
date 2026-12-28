'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPolicyEngine } = require('./policy-engine');
const { validateCommand, resolveWorkspace, dockerRunArgs, createDockerSandboxProvider } = require('./sandbox-provider');
const { validateCommandTaskPayload, createRuntimeCommandHandler } = require('./command-handler');

function run(check) {
  const policy = createPolicyEngine();
  const verifiedPolicy = createPolicyEngine({
    verifyApproval: (approval, request) => approval.receipt === 'verified:' + approval.request_id &&
      request.scope.destinations.includes('api.example.test'),
  });
  check('policy: sandbox command allowed only with isolated task scope and no network', () => {
    const result = policy.evaluate({
      capability: 'runtime.command.execute', effect: 'sandbox.execute',
      scope: { execution_plane: 'sandbox', network_policy: 'deny-all', workspace: 'task-scoped' },
      context: { task_id: 'task-123' },
    });
    assert.equal(result.decision, 'allow');
    assert.ok(result.obligations.includes('cleanup'));
  });
  check('policy: command outside sandbox denied', () => {
    const result = policy.evaluate({
      capability: 'runtime.command.execute', effect: 'sandbox.execute',
      scope: { execution_plane: 'host', network_policy: 'deny-all', workspace: 'task-scoped' },
    });
    assert.equal(result.decision, 'deny');
    assert.ok(result.reasons.includes('command_must_run_in_sandbox'));
  });
  check('policy: network access requires explicit owner approval and destinations', () => {
    const base = { capability: 'runtime.network.request', effect: 'network.access',
      scope: { destinations: ['api.example.test'] }, context: {} };
    assert.equal(policy.evaluate(base).decision, 'approval_required');
    const forged = Object.assign({}, base, {
      approval: { owner_approved: true, request_id: 'approval-123', receipt: 'forged' },
    });
    assert.equal(policy.evaluate(forged).decision, 'approval_required');
    assert.equal(verifiedPolicy.evaluate(Object.assign({}, base, {
      approval: { request_id: 'approval-123', receipt: 'verified:approval-123' },
    })).decision, 'allow');
  });
  check('policy: privileged host capability is never silently granted', () => {
    const result = policy.evaluate({
      capability: 'runtime.host.privileged', effect: 'host.privilege',
      scope: { host: true }, approval: { request_id: 'approval-123', receipt: 'verified:approval-123' },
    });
    assert.equal(result.decision, 'approval_required');
    assert.ok(result.reasons.includes('host_privilege_not_provided_by_sandbox_backend'));
  });
  check('policy: unknown capabilities and malformed requests denied', () => {
    assert.equal(policy.evaluate({ capability: 'unknown', effect: 'read.inspect', scope: {} }).decision, 'deny');
    assert.equal(policy.evaluate(null).decision, 'deny');
  });
  check('sandbox: structured argv is preserved without host shell parsing', () => {
    assert.deepEqual(validateCommand({ executable: 'node', argv: ['-e', 'process.exit(0)'] }),
      ['node', '-e', 'process.exit(0)']);
    assert.throws(() => validateCommand({ executable: 'node', argv: [], shell: 'echo unsafe' }));
  });
  check('sandbox: explicit shell compatibility remains inside guest', () => {
    assert.deepEqual(validateCommand({ shell: 'echo hello' }), ['/bin/sh', '-lc', 'echo hello']);
    assert.throws(() => validateCommand({ shell: 'x'.repeat(17000) }));
  });
  check('sandbox: Docker arguments enforce no network, read-only root and least privilege', () => {
    const args = dockerRunArgs({
      image: 'node:22-bookworm-slim', pidsLimit: 128, memory: '512m', cpus: 1,
    }, '/tmp/nino-task', ['node', '--version'], 'nino-task-test');
    for (const required of ['--network=none', '--read-only', '--cap-drop=ALL',
      '--security-opt=no-new-privileges:true', '--pids-limit', '--memory', '--cpus',
      '--user', '1000:1000', '--mount']) assert.ok(args.includes(required), required);
    assert.ok(!args.includes('--privileged'));
  });
  check('sandbox: task workspace is contained by configured root and symlinks are rejected', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-sandbox-root-'));
    const child = path.join(root, 'task-001');
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-sandbox-outside-'));
    fs.mkdirSync(child);
    const link = path.join(root, 'task-link');
    fs.symlinkSync(outside, link, 'dir');
    try {
      assert.equal(resolveWorkspace(root, child), fs.realpathSync(child));
      assert.throws(() => resolveWorkspace(root, outside));
      assert.throws(() => resolveWorkspace(root, link));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
  check('sandbox: image allowlist and resource bounds enforced', () => {
    assert.throws(() => createDockerSandboxProvider({ image: 'untrusted:latest', workspaceRoot: '/tmp' }));
    assert.throws(() => createDockerSandboxProvider({ timeoutMs: 9999999, workspaceRoot: '/tmp' }));
    assert.throws(() => createDockerSandboxProvider());
  });
  check('command handler: accepts only structured task payload and bounded timeout', () => {
    assert.deepEqual(validateCommandTaskPayload({ command: { executable: 'node', argv: ['--version'] }, timeout_ms: 5000 }),
      { command: { executable: 'node', argv: ['--version'] }, timeoutMs: 5000 });
    assert.throws(() => validateCommandTaskPayload({ command: { shell: 'echo ok' }, workspacePath: '/host' }));
    assert.throws(() => validateCommandTaskPayload({ command: { shell: 'echo ok' }, timeout_ms: 9999999 }));
  });
  check('command handler: requires trusted policy, sandbox and workspace resolver', () => {
    assert.throws(() => createRuntimeCommandHandler());
    const handler = createRuntimeCommandHandler({
      policy: { version: 1, evaluate: () => ({ decision: 'allow', risk: 'R2' }) },
      sandbox: { execute: async () => ({ exitCode: 0 }) },
      workspaceForTask: () => '/var/lib/nino/workspaces/task-123',
    });
    assert.equal(typeof handler, 'function');
  });
  check('sandbox: request cannot pass arbitrary Docker flags or host environment', () => {
    const provider = createDockerSandboxProvider({ workspaceRoot: '/tmp' });
    assert.equal(provider.backend, 'docker');
    assert.equal(typeof provider.execute, 'function');
    assert.throws(() => validateCommand({ executable: 'sh;touch', argv: [] }));
  });
}

module.exports = { run };
