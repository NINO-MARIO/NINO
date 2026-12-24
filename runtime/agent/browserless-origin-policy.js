'use strict';

// Restricts the configured Browserless control-plane origin.
// This is not a general-purpose URL or navigation allowlist.
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const SERVICE_HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function validateBrowserlessOrigin(value, options = {}) {
  if (typeof value !== 'string' || value.length > 2048) {
    throw new Error('Browserless URL must be a valid origin');
  }
  let parsed;
  try { parsed = new URL(value); } catch (_) { throw new Error('Browserless URL must be a valid origin'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('Browserless URL must be a plain HTTP(S) origin');
  }
  if (parsed.protocol === 'https:') return parsed.origin;

  const host = parsed.hostname.toLowerCase();
  const explicitlyEnabled = options.allowInsecureHttp === true;
  const privateName = LOOPBACK.has(host) || (!host.includes('.') && SERVICE_HOST.test(host));
  if (!explicitlyEnabled || !privateName) {
    throw new Error('Browserless HTTP is limited to explicitly enabled loopback or single-label private service origins; use HTTPS otherwise');
  }
  return parsed.origin;
}

module.exports = { validateBrowserlessOrigin };
