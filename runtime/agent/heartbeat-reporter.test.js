'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createHeartbeatReporter, registryUrl } = require('./heartbeat-reporter');

(async () => {
  const secret = 'runtime-heartbeat-test-secret-0000000000000000000000';
  const requests = [];
  const events = [];
  const reporter = createHeartbeatReporter({
    url: 'https://registry.example.test',
    agentId: 'nino-runtime-worker',
    secret,
    provider: 'nino-runtime',
    model: 'node-task-worker',
    runtimeVersion: 'node-test',
    capabilities: ['runtime.health-check', 'runtime.logs.status'],
    contextClasses: ['task-metadata', 'untrusted-task-content'],
    egressHosts: ['api.example.test'],
    intervalMs: 30000,
    clock: () => 1766800000000,
    nonceFactory: () => 'a'.repeat(48),
    onEvent: event => events.push(event),
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, status: 202, json: async () => ({ code: 'heartbeat_accepted' }) };
    },
  });

  const first = await reporter.start();
  assert.deepEqual(first, { ok: true, status: 202, code: 'heartbeat_accepted' });
  assert.equal(reporter.isRunning(), true);
  assert.equal(requests.length, 1);
  const request = requests[0];
  assert.equal(request.url, 'https://registry.example.test/v1/agents/heartbeat');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['x-nino-agent-id'], 'nino-runtime-worker');
  assert.equal(request.options.headers['x-nino-agent-time'], '1766800000000');
  const expected = crypto.createHmac('sha256', secret)
    .update('1766800000000\n' + 'a'.repeat(48) + '\n' + request.options.body).digest('hex');
  assert.equal(request.options.headers['x-nino-agent-signature'], expected);
  assert.ok(request.options.body.includes('runtime.logs.status'));
  assert.ok(!JSON.stringify(request.options.headers).includes(secret));
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'agent.heartbeat');

  await reporter.stop();
  assert.equal(reporter.isRunning(), false);
  assert.equal(registryUrl('http://127.0.0.1:8787'), 'http://127.0.0.1:8787/v1/agents/heartbeat');
  assert.throws(() => registryUrl('http://registry.example.test'), /HTTPS origin/);
  assert.throws(() => createHeartbeatReporter({
    url: 'https://registry.example.test', agentId: 'worker-one', secret: 'short',
  }), /32 bytes/);
  console.log('runtime heartbeat reporter: 13 assertions passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
