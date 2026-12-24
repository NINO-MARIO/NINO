'use strict';

// Optional adapter for a self-hosted Browserless service.
// Exposes only fixed, read-only health and capability probes.
function createBrowserlessProvider(options = {}) {
  const baseUrl = options.baseUrl;
  const token = options.token;
  const fetchImpl = options.fetch || globalThis.fetch;
  const timeoutMs = options.timeoutMs === undefined ? 3000 : options.timeoutMs;
  if (typeof baseUrl !== 'string' || !baseUrl || typeof token !== 'string' || token.length < 24) {
    throw new Error('Browserless baseUrl and a token of at least 24 characters are required');
  }
  if (typeof fetchImpl !== 'function') throw new Error('fetch implementation is required');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 10000) {
    throw new Error('Browserless health timeout must be between 100 and 10000 ms');
  }
  let parsed;
  try { parsed = new URL(baseUrl); } catch (_) { throw new Error('Browserless baseUrl must be a valid URL'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password ||
      parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw new Error('Browserless baseUrl must be an http(s) origin without credentials, path, query or fragment');
  }
  const origin = parsed.origin;

  async function request(pathname, expectedStatus) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = new URL(pathname, origin);
      url.searchParams.set('token', token);
      const response = await fetchImpl(url.toString(), {
        method: 'GET', redirect: 'error', signal: controller.signal,
        headers: { accept: pathname.endsWith('/capabilities') ? 'application/json' : '*/*' },
      });
      if (!response || response.status !== expectedStatus) {
        throw new Error('Browserless probe returned an unexpected status');
      }
      return response;
    } catch (error) {
      if (error && error.message === 'Browserless probe returned an unexpected status') throw error;
      if (error && error.name === 'AbortError') throw new Error('Browserless probe timed out');
      throw new Error('Browserless probe failed');
    } finally { clearTimeout(timer); }
  }

  async function health() {
    await request('/active', 204);
    return Object.freeze({
      ok: true, provider: 'browserless', mode: 'self-hosted-headless-chromium',
      status: 204, checked_at: new Date().toISOString(),
    });
  }

  async function capabilities() {
    const response = await request('/chromium/agent/capabilities', 200);
    let body;
    try {
      if (!response || typeof response.text !== 'function') throw new Error('invalid response');
      const raw = await response.text();
      if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > 16384) {
        throw new Error('response too large');
      }
      body = JSON.parse(raw);
    } catch (_) {
      throw new Error('Browserless capabilities response is invalid');
    }
    if (!body || body.version !== 1 || body.route !== '/chromium/agent' ||
        !body.capabilities || typeof body.capabilities !== 'object' || Array.isArray(body.capabilities)) {
      throw new Error('Browserless agent capability contract is unsupported');
    }
    const supported = ['snapshot', 'tabs', 'uploads', 'downloads'];
    const available = supported.filter(name => body.capabilities[name] &&
      body.capabilities[name].available === true);
    return Object.freeze({
      ok: true, provider: 'browserless', route: '/chromium/agent',
      protocol_version: 1, available_capabilities: available,
      checked_at: new Date().toISOString(),
    });
  }

  return Object.freeze({ provider: 'browserless', health, capabilities });
}
module.exports = { createBrowserlessProvider };
