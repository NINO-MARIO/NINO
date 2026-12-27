'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');
const { createAuditLog } = require('./audit-log');
const { createRuntimeHttpServer } = require('./http-adapter');
const { createRepairSupervisor } = require('./repair-supervisor');
const { createBrowserlessProvider } = require('./browserless-provider');
const { createBrowserlessSessionBroker } = require('./browserless-session-broker');
const { createGitHubReadOnlyHandlers } = require('./github-observer');
const { createPolicyEngine } = require('../security/policy-engine');
const { createDockerSandboxProvider } = require('../security/sandbox-provider');
const { createRuntimeCommandHandler } = require('../security/command-handler');
const { createHeartbeatReporter } = require('./heartbeat-reporter');

const token = process.env.NINO_RUNTIME_API_TOKEN;
if (typeof token !== 'string' || Buffer.byteLength(token, 'utf8') < 32) {
  process.stderr.write('NINO_RUNTIME_API_TOKEN must be configured with at least 32 bytes.\n');
  process.exit(1);
}
const statePath = path.resolve(process.env.NINO_RUNTIME_STATE_PATH || '.nino/runtime/state.json');
const host = process.env.NINO_RUNTIME_HOST || '127.0.0.1';
const port = Number(process.env.NINO_RUNTIME_PORT || 8787);
const auditLog = createAuditLog({ filePath: process.env.NINO_RUNTIME_LOG_PATH || statePath + '.logs.jsonl' });
function emitEvent(event) {
  process.stdout.write(JSON.stringify(event) + '\n');
  auditLog.append(event).catch(error => {
    process.stderr.write('NINO audit log append failed: ' + String(error.message || error) + '\n');
  });
}
let browserSessions = null;
const handlers = {
  'runtime.logs.status': async () => auditLog.status(),
  'runtime.logs.query': async payload => ({ entries: await auditLog.query({ limit: payload.limit }) }),
  ...createGitHubReadOnlyHandlers({
    repository: process.env.NINO_RUNTIME_GITHUB_REPOSITORY || 'NINO-MARIO/NINO',
    token: process.env.NINO_RUNTIME_GITHUB_TOKEN || '',
  }),
  'runtime.health-check': async () => ({
    ok: true,
    runtime: 'nino-persistent-agent',
    pid: process.pid,
    uptime_seconds: Math.floor(process.uptime()),
    checked_at: new Date().toISOString(),
  }),
};

if (process.env.NINO_RUNTIME_BROWSERLESS_URL || process.env.NINO_RUNTIME_BROWSERLESS_TOKEN) {
  if (!process.env.NINO_RUNTIME_BROWSERLESS_URL || !process.env.NINO_RUNTIME_BROWSERLESS_TOKEN) {
    throw new Error('NINO_RUNTIME_BROWSERLESS_URL and NINO_RUNTIME_BROWSERLESS_TOKEN must be configured together');
  }
  const browserless = createBrowserlessProvider({
    baseUrl: process.env.NINO_RUNTIME_BROWSERLESS_URL,
    token: process.env.NINO_RUNTIME_BROWSERLESS_TOKEN,
  });
  handlers['runtime.cloud-browser.health'] = async () => browserless.health();
  handlers['runtime.cloud-browser.capabilities'] = async () => browserless.capabilities();
  browserSessions = createBrowserlessSessionBroker({
    baseUrl: process.env.NINO_RUNTIME_BROWSERLESS_URL,
    token: process.env.NINO_RUNTIME_BROWSERLESS_TOKEN,
    maxSessions: Number(process.env.NINO_RUNTIME_BROWSER_MAX_SESSIONS || 1),
    sessionTtlMs: Number(process.env.NINO_RUNTIME_BROWSER_SESSION_TTL_MS || 240000),
    onEvent: emitEvent,
  });
  handlers['runtime.cloud-browser.session.open'] = async (payload, context) =>
    browserSessions.open(payload.owner_id, context.signal);
  handlers['runtime.cloud-browser.session.command'] = async payload =>
    browserSessions.command(payload.owner_id, payload.session_id, payload.method, payload.params || {});
  handlers['runtime.cloud-browser.session.close'] = async payload =>
    browserSessions.close(payload.owner_id, payload.session_id);
  handlers['runtime.cloud-browser.session.status'] = async () => browserSessions.status();
}

let taskTimeoutMs = 10000;
if (process.env.NINO_RUNTIME_ENABLE_COMMANDS === 'true') {
  const dockerBin = 'docker';
  const dockerProbe = spawnSync(dockerBin, ['info', '--format', '{{.ServerVersion}}'], {
    shell: false, windowsHide: true, encoding: 'utf8', timeout: 5000,
  });
  if (dockerProbe.error || dockerProbe.status !== 0) {
    throw new Error('sandbox command capability requested, but the host Docker CLI/daemon is unavailable');
  }
  const image = process.env.NINO_RUNTIME_SANDBOX_IMAGE || 'node:22-bookworm-slim';
  const imageProbe = spawnSync(dockerBin, ['image', 'inspect', image], {
    shell: false, windowsHide: true, encoding: 'utf8', timeout: 5000,
  });
  if (imageProbe.error || imageProbe.status !== 0) {
    throw new Error('sandbox image is not present locally; pull and verify the configured allowlisted image before enabling command execution');
  }
  const workspaceRoot = path.resolve(process.env.NINO_RUNTIME_WORKSPACE_ROOT || '.nino/runtime/workspaces');
  fs.mkdirSync(workspaceRoot, { recursive: true, mode: 0o700 });
  const rootStat = fs.lstatSync(workspaceRoot);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error('runtime workspace root must be a real directory, not a symlink');
  }
  const realWorkspaceRoot = fs.realpathSync(workspaceRoot);
  const sandboxTimeoutMs = Number(process.env.NINO_RUNTIME_SANDBOX_TIMEOUT_MS || 300000);
  if (!Number.isInteger(sandboxTimeoutMs) || sandboxTimeoutMs < 1000 || sandboxTimeoutMs > 300000) {
    throw new Error('NINO_RUNTIME_SANDBOX_TIMEOUT_MS must be between 1000 and 300000');
  }
  const policy = createPolicyEngine();
  const sandbox = createDockerSandboxProvider({
    workspaceRoot: realWorkspaceRoot,
    image,
    allowedImages: [image],
    timeoutMs: sandboxTimeoutMs,
  });
  handlers['runtime.command.execute'] = createRuntimeCommandHandler({
    policy,
    sandbox,
    workspaceForTask: async taskId => {
      if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(taskId)) {
        throw new Error('trusted runtime task identity is invalid');
      }
      const taskWorkspace = path.join(realWorkspaceRoot, taskId);
      fs.mkdirSync(taskWorkspace, { recursive: true, mode: 0o700 });
      const stat = fs.lstatSync(taskWorkspace);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error('task workspace must be a real directory, not a symlink');
      }
      const realTaskWorkspace = fs.realpathSync(taskWorkspace);
      const relative = path.relative(realWorkspaceRoot, realTaskWorkspace);
      if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
        throw new Error('task workspace escaped its configured root');
      }
      return realTaskWorkspace;
    },
  });
  taskTimeoutMs = sandboxTimeoutMs;
}

const store = createFileStore({ statePath });
const agent = createRuntimeAgent({
  store,
  agentId: process.env.NINO_RUNTIME_AGENT_ID || 'nino-runtime-core',
  pollMs: Number(process.env.NINO_RUNTIME_POLL_MS || 1000),
  leaseMs: 30000,
  taskTimeoutMs,
  workerCount: Number(process.env.NINO_RUNTIME_WORKER_COUNT || 2),
  handlers,
  onEvent: emitEvent,
});
const server = createRuntimeHttpServer({ store, agent, token });
const repairSupervisor = createRepairSupervisor({
  store,
  agent,
  intervalMs: Number(process.env.NINO_RUNTIME_REPAIR_INTERVAL_MS || 15000),
  maxRestarts: Number(process.env.NINO_RUNTIME_REPAIR_MAX_RESTARTS || 3),
  restartWindowMs: Number(process.env.NINO_RUNTIME_REPAIR_WINDOW_MS || 300000),
  onEvent: emitEvent,
});

let heartbeatReporter = null;
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  emitEvent({ type: 'runtime.shutdown_requested', signal, at: new Date().toISOString() });
  if (heartbeatReporter) await heartbeatReporter.stop();
  await new Promise(resolve => server.close(() => resolve()));
  if (browserSessions) await browserSessions.closeAll();
  await repairSupervisor.stop();
  await agent.stop();
  await auditLog.close();
}
process.once('SIGINT', () => shutdown('SIGINT').catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; }));
process.once('SIGTERM', () => shutdown('SIGTERM').catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; }));

(async () => {
  await auditLog.open();
  await auditLog.append({ type: 'runtime.starting', at: new Date().toISOString(), host, port });
  await agent.start();
  repairSupervisor.start();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  const runtimeAgentId = process.env.NINO_RUNTIME_AGENT_ID || 'nino-runtime-core';
  const heartbeatConfig = {
    url: process.env.NINO_AGENT_REGISTRY_URL || '',
    agentId: runtimeAgentId,
    secret: process.env.NINO_AGENT_REGISTRY_KEY || '',
  };
  const configuredHeartbeatFields = [heartbeatConfig.url, heartbeatConfig.secret].filter(Boolean).length;
  if (configuredHeartbeatFields !== 0 && configuredHeartbeatFields !== 2) {
    throw new Error('NINO_AGENT_REGISTRY_URL and NINO_AGENT_REGISTRY_KEY must be configured together');
  }
  if (configuredHeartbeatFields === 3) {
    let egressHosts = [];
    try {
      egressHosts = process.env.NINO_AGENT_EGRESS_HOSTS ? JSON.parse(process.env.NINO_AGENT_EGRESS_HOSTS) : [];
    } catch (_) {
      throw new Error('NINO_AGENT_EGRESS_HOSTS must be a JSON array');
    }
    heartbeatReporter = createHeartbeatReporter({
      url: heartbeatConfig.url,
      agentId: heartbeatConfig.agentId,
      secret: heartbeatConfig.secret,
      provider: 'nino-runtime',
      model: 'node-task-worker',
      runtimeVersion: process.version,
      capabilities: Object.keys(handlers),
      contextClasses: ['task-metadata', 'untrusted-task-content'],
      egressHosts,
      intervalMs: Number(process.env.NINO_AGENT_HEARTBEAT_INTERVAL_MS || 30000),
      onEvent: emitEvent,
    });
    const heartbeat = await heartbeatReporter.start();
    emitEvent({ type: 'runtime.agent_registry', state: heartbeat.ok ? 'connected' : 'unreachable', code: heartbeat.code, at: new Date().toISOString() });
  } else {
    emitEvent({ type: 'runtime.agent_registry', state: 'unconfigured', at: new Date().toISOString() });
  }
  emitEvent({ type: 'runtime.listening', host, port, state_path: statePath, at: new Date().toISOString() });
})().catch(async error => {
  process.stderr.write('NINO runtime failed to start: ' + String(error.message || error) + '\n');
  if (server.listening) await new Promise(resolve => server.close(() => resolve()));
  if (heartbeatReporter) await heartbeatReporter.stop().catch(() => {});
  await agent.stop().catch(() => {});
  await auditLog.close().catch(() => {});
  process.exitCode = 1;
});
