'use strict';

// Optional adapter for a self-hosted Browserless service.
// It intentionally exposes health evidence only; browser commands remain a
// separate, explicitly reviewed integration surface.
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
  async function health() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = new URL('/active', origin);
      url.searchParams.set('token', token);
      const response = await fetchImpl(url.toString(), {
        method: 'GET', redirect: 'error', signal: controller.signal,
        headers: { accept: 'application/json' },
      });
      if (!response || response.status !== 204) throw new Error('Browserless health probe did not return HTTP 204');
      return Object.freeze({
        ok: true, provider: 'browserless', mode: 'self-hosted-headless-chromium',
        status: 204, checked_at: new Date().toISOString(),
      });
    } catch (error) {
      const safe = error && error.name === 'AbortError'
        ? 'Browserless health probe timed out'
        : error && error.message === 'Browserless health probe did not return HTTP 204'
          ? 'Browserless health probe did not return HTTP 204'
          : 'Browserless health probe failed';
      throw new Error(safe);
    } finally { clearTimeout(timer); }
  }
  return Object.freeze({ provider: 'browserless', health });
}
module.exports = { createBrowserlessProvider };
