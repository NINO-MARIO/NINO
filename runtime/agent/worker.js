'use strict';

// Minimal process entry point. Production task handlers must be registered explicitly;
// this starter intentionally exposes only a health-check handler.
const path = require('node:path');
const { createFileStore, createRuntimeAgent } = require('./runtime-agent');

const statePath = path.resolve(process.env.NINO_RUNTIME_STATE_PATH || '.nino/runtime/state.json');
const pollMs = Number(process.env.NINO_RUNTIME_POLL_MS || 1000);
const store = createFileStore({ statePath });
const agent = createRuntimeAgent({
  store,
  agentId: process.env.NINO_RUNTIME_AGENT_ID || 'nino-runtime-core',
  pollMs,
  leaseMs: 30000,
  taskTimeoutMs: 10000,
  handlers: {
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

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  process.stdout.write(JSON.stringify({ type: 'runtime.shutdown_requested', signal, at: new Date().toISOString() }) + '\n');
  await agent.stop();
}
process.once('SIGINT', () => shutdown('SIGINT').catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; }));
process.once('SIGTERM', () => shutdown('SIGTERM').catch(error => { process.stderr.write(String(error) + '\n'); process.exitCode = 1; }));

agent.start().then(result => {
  if (!result.started) throw new Error('runtime did not start');
}).catch(error => {
  process.stderr.write('NINO runtime failed to start: ' + String(error.message || error) + '\n');
  process.exitCode = 1;
});
