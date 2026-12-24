'use strict';
const assert = require('node:assert/strict');
const { validateBrowserlessOrigin } = require('./browserless-origin-policy');

assert.equal(validateBrowserlessOrigin('https://browserless.example'), 'https://browserless.example');
assert.equal(validateBrowserlessOrigin('http://nino-browserless:3000', { allowInsecureHttp: true }), 'http://nino-browserless:3000');
assert.equal(validateBrowserlessOrigin('http://127.0.0.1:3000', { allowInsecureHttp: true }), 'http://127.0.0.1:3000');
for (const [url, options] of [
  ['http://nino-browserless:3000', {}],
  ['http://public.example', { allowInsecureHttp: true }],
  ['http://192.168.1.2:3000', { allowInsecureHttp: true }],
  ['http://[::1]:3000', {}],
  ['https://user:pass@example.com', {}],
  ['https://example.com/path', {}],
  ['https://example.com/?token=x', {}],
]) assert.throws(() => validateBrowserlessOrigin(url, options));
console.log('Browserless origin policy: HTTPS default, explicit private HTTP opt-in, and malformed/public HTTP rejection passed');
