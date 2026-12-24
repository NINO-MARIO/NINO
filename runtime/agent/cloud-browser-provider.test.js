'use strict';
const assert = require('node:assert/strict');
const { createBrowserlessProvider } = require('./browserless-provider');
async function run() {
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'file:///tmp', token: 'x'.repeat(32) }), /http\(s\)/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://user:pass@browserless:3000', token: 'x'.repeat(32) }), /without credentials/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://browserless:3000/path', token: 'x'.repeat(32) }), /without credentials/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://browserless:3000', token: 'short' }), /at least 24/);
  assert.throws(() => createBrowserlessProvider({ baseUrl: 'http://browserless:3000', token: 'x'.repeat(32), timeoutMs: 50 }), /timeout/);
  let called;
  const provider = createBrowserlessProvider({
    baseUrl: 'http://browserless:3000', token: 'test-secret-token-which-is-long-enough',
    fetch: async (url, options) => { called = { url, options }; return { status: 204 }; },
  });
  const result = await provider.health();
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'browserless');
  assert.equal(result.mode, 'self-hosted-headless-chromium');
  assert.equal(called.options.method, 'GET');
  assert.equal(called.options.redirect, 'error');
  assert.match(called.url, /^http:\/\/browserless:3000\/active\?token=/);
  assert.doesNotMatch(JSON.stringify(result), /test-secret-token/);
  const denied = createBrowserlessProvider({
    baseUrl: 'http://browserless:3000', token: 'test-secret-token-which-is-long-enough',
    fetch: async () => ({ status: 401 }),
  });
  await assert.rejects(denied.health(), /did not return HTTP 204/);
  const failed = createBrowserlessProvider({
    baseUrl: 'http://browserless:3000', token: 'test-secret-token-which-is-long-enough',
    fetch: async () => { throw new Error('secret in lower-level error'); },
  });
  await assert.rejects(failed.health(), error => {
    assert.equal(error.message, 'Browserless health probe failed');
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
}
if (require.main === module) run().then(() => console.log('cloud browser provider: regression assertions passed')).catch(error => {
  console.error(error); process.exitCode = 1;
});
module.exports = { run };
