'use strict';

const crypto = require('node:crypto');

const ID = /^[a-z0-9][a-z0-9._:-]{2,63}$/i;
const LABEL = /^[a-z0-9][a-z0-9._:-]{0,79}$/i;
const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;

function stringList(value, pattern, max, label) {
  if (!Array.isArray(value) || value.length > max) throw new TypeError(label + ' must be a bounded array');
  const out = [];
  for (const item of value) {
    if (typeof item !== 'string' || !pattern.test(item) || out.includes(item)) {
      throw new TypeError(label + ' contains an invalid or duplicate value');
    }
    out.push(item);
  }
  return out.sort();
}

function registryUrl(value) {
  let url;
  try { url = new URL(value); } catch (_) { throw new TypeError('NINO_AGENT_REGISTRY_URL must be an absolute URL'); }
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
      url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new TypeError('agent registry URL must be an HTTPS origin (HTTP is allowed only for loopback tests)');
  }
  return url.origin + '/v1/agents/heartbeat';
}

function createHeartbeatReporter(options = {}) {
  const agentId = String(options.agentId || '');
  const secret = options.secret;
  if (!ID.test(agentId)) throw new TypeError('a valid per-instance agentId is required');
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new TypeError('a per-instance heartbeat secret of at least 32 bytes is required');
  }
  const endpoint = registryUrl(options.url);
  const provider = String(options.provider || 'nino-runtime');
  const model = String(options.model || 'node-task-worker');
  const runtimeVersion = String(options.runtimeVersion || process.version);
  if (!LABEL.test(provider) || !LABEL.test(model) || !runtimeVersion.trim() || runtimeVersion.length > 80) {
    throw new TypeError('provider, model or runtimeVersion is invalid');
  }
  const capabilities = stringList(options.capabilities || [], LABEL, 64, 'capabilities');
  const contextClasses = stringList(options.contextClasses || [], LABEL, 16, 'contextClasses');
  const egressHosts = stringList(options.egressHosts || [], HOST, 64, 'egressHosts').map(x => x.toLowerCase());
  const fetchImpl = options.fetch || globalThis.fetch;
  const clock = options.clock || Date.now;
  const nonceFactory = options.nonceFactory || (() => crypto.randomBytes(24).toString('hex'));
  const intervalMs = options.intervalMs === undefined ? 30000 : options.intervalMs;
  const timeoutMs = options.timeoutMs === undefined ? 8000 : options.timeoutMs;
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is required');
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 10000 || intervalMs > 300000 ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) {
    throw new TypeError('heartbeat timing is outside the allowed range');
  }

  let timer = null;
  let controller = null;
  let inFlight = false;
  let stopped = true;

  async function send() {
    if (stopped || inFlight) return { ok: false, code: 'not_sending' };
    inFlight = true;
    const timestamp = String(clock());
    const nonce = nonceFactory();
    const payload = {
      agent_id: agentId, provider, model, runtime_version: runtimeVersion,
      capabilities, context_classes: contextClasses, egress_hosts: egressHosts,
    };
    const rawBody = JSON.stringify(payload);
    const signature = crypto.createHmac('sha256', secret)
      .update(timestamp + '\n' + nonce + '\n' + rawBody, 'utf8').digest('hex');
    controller = new AbortController();
    const timeout = setTimeout(() => controller && controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-nino-agent-id': agentId,
          'x-nino-agent-time': timestamp,
          'x-nino-agent-nonce': nonce,
          'x-nino-agent-signature': signature,
        },
        body: rawBody,
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      const result = {
        ok: !!response.ok,
        status: Number(response.status) || 0,
        code: typeof data.code === 'string' ? data.code : (typeof data.error === 'string' ? data.error : 'invalid_response'),
      };
      if (typeof options.onEvent === 'function') options.onEvent({ type: 'agent.heartbeat', ...result, at: new Date(clock()).toISOString() });
      return result;
    } catch (_) {
      const result = { ok: false, status: 0, code: 'registry_unreachable' };
      if (typeof options.onEvent === 'function') options.onEvent({ type: 'agent.heartbeat', ...result, at: new Date(clock()).toISOString() });
      return result;
    } finally {
      clearTimeout(timeout);
      controller = null;
      inFlight = false;
    }
  }

  async function start() {
    if (!stopped) return { ok: true, code: 'already_started' };
    stopped = false;
    const first = await send();
    timer = setInterval(() => { void send(); }, intervalMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
    return first;
  }

  async function stop() {
    stopped = true;
    if (timer) clearInterval(timer);
    timer = null;
    if (controller) controller.abort();
    return { stopped: true };
  }

  return Object.freeze({ start, stop, send, isRunning: () => !stopped });
}

module.exports = { createHeartbeatReporter, registryUrl };
