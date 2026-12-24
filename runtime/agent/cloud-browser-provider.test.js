'use strict';
const assert = require('node:assert/strict');
const { createBrowserlessProvider } = require('./browserless-provider');
require('./browserless-origin-policy.test');
async function run() {
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'file:///tmp', token: 'x'.repeat(32) }), /plain HTTP/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://user:pass@nino-browserless:3000', token: 'x'.repeat(32) }), /plain HTTP/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://nino-browserless:3000/path', token: 'x'.repeat(32) }), /plain HTTP/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'short' }), /at least 24/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'x'.repeat(32), timeoutMs: 50 }), /timeout/);
  let called;
  const provider = createBrowserlessProvider({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'test-secret-token-which-is-long-enough',
    fetch: async (url, options) => { called = { url, options }; return { status: 204 }; },
  });
  const result = await provider.health();
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'browserless');
  assert.equal(result.mode, 'self-hosted-headless-chromium');
  assert.equal(called.options.method, 'GET');
  assert.equal(called.options.redirect, 'error');
  assert.match(called.url, /^http:\/\/nino-browserless:3000\/active\?token=/);
  assert.doesNotMatch(JSON.stringify(result), /test-secret-token/);

  const capabilityBody = {
    version: 1, route: '/chromium/agent',
    capabilities: {
      snapshot: { available: true, primitives: ['snapshot'] },
      tabs: { available: true, primitives: ['getTabs', 'createTab'] },
      uploads: { available: false, primitives: [] },
      downloads: { available: true, primitives: ['getDownloads'] },
    },
  };
  let capabilityCall;
  const ready = createBrowserlessProvider({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'test-secret-token-which-is-long-enough',
    fetch: async (url, options) => {
      capabilityCall = { url, options };
      return { status: 200, text: async () => JSON.stringify(capabilityBody) };
    },
  });
  const capabilities = await ready.capabilities();
  assert.equal(capabilities.ok, true);
  assert.equal(capabilities.route, '/chromium/agent');
  assert.deepEqual(capabilities.available_capabilities, ['snapshot', 'tabs', 'downloads']);
  assert.equal(capabilityCall.options.method, 'GET');
  assert.equal(capabilityCall.options.redirect, 'error');
  assert.match(capabilityCall.url, /^http:\/\/nino-browserless:3000\/chromium\/agent\/capabilities\?token=/);
  assert.doesNotMatch(JSON.stringify(capabilities), /test-secret-token/);

  const denied = createBrowserlessProvider({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'test-secret-token-which-is-long-enough',
    fetch: async () => ({ status: 401 }),
  });
  await assert.rejects(denied.health(), /unexpected status/);
  await assert.rejects(denied.capabilities(), /unexpected status/);

  const invalid = createBrowserlessProvider({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'test-secret-token-which-is-long-enough',
    fetch: async () => ({ status: 200, text: async () => JSON.stringify({ version: 2, route: '/wrong', capabilities: {} }) }),
  });
  await assert.rejects(invalid.capabilities(), /contract is unsupported/);

  const oversized = createBrowserlessProvider({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'test-secret-token-which-is-long-enough',
    fetch: async () => ({ status: 200, text: async () => 'x'.repeat(16385) }),
  });
  await assert.rejects(oversized.capabilities(), /response is invalid/);

  const failed = createBrowserlessProvider({
    baseUrl: 'http://nino-browserless:3000', allowInsecureHttp: true, token: 'test-secret-token-which-is-long-enough',
    fetch: async () => { throw new Error('secret in lower-level error'); },
  });
  await assert.rejects(failed.health(), error => {
    assert.equal(error.message, 'Browserless probe failed');
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
}
if (require.main === module) run().then(() => console.log('cloud browser provider: regression assertions passed')).catch(error => {
  console.error(error); process.exitCode = 1;
});
module.exports = { run };
