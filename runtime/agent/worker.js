'use strict';

// Minimal persistent process entrypoint. It exposes an authenticated task intake API
// and intentionally registers only the health-check handler until a capability is
// explicitly reviewed and added to this trusted worker.
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');
const { createRuntimeHttpServer } = require('./http-adapter');
const { createGitHubReadOnlyHandlers } = require('./github-observer');

const token = process.env.NINO_RUNTIME_API_TOKEN;
if (typeof token !== 'string' || Buffer.byteLength(token, 'utf8') < 32) {
  process.stderr.write('NINO_RUNTIME_API_TOKEN must be configured with at least 32 bytes.\n');
  process.exit(1);
}
const statePath = path.resolve(process.env.NINO_RUNTIME_STATE_PATH || '.nino/runtime/state.json');
const host = process.env.NINO_RUNTIME_HOST || '127.0.0.1';
const port = Number(process.env.NINO_RUNTIME_PORT || 8787);
const store = createFileStore({ statePath });
const agent = createRuntimeAgent({
  store,
  agentId: process.env.NINO_RUNTIME_AGENT_ID || 'nino-runtime-core',
  pollMs: Number(process.env.NINO_RUNTIME_POLL_MS || 1000),
  leaseMs: 30000,
  taskTimeoutMs: 10000,
  handlers: {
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
  },
  onEvent: event => process.stdout.write(JSON.stringify(event) + '\n'),
});
const server = createRuntimeHttpServer({ store, agent, token });

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  process.stdout.write(JSON.stringify({ type: 'runtime.shutdown_requested', signal, at: new Date().toISOString() }) + '\n');
  await new Promise(resolve => server.close(() => resolve()));
  await agent.stop();
}
process.once('SIGINT', () => shutdown('SIGINT').catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; }));
process.once('SIGTERM', () => shutdown('SIGTERM').catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; }));

(async () => {
  await agent.start();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  process.stdout.write(JSON.stringify({ type: 'runtime.listening', host, port, state_path: statePath, at: new Date().toISOString() }) + '\n');
})().catch(async error => {
  process.stderr.write('NINO runtime failed to start: ' + String(error.message || error) + '\n');
  await agent.stop().catch(() => {});
  process.exitCode = 1;
});
