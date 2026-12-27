'use strict';

const AGENT_ID = /^[a-z0-9][a-z0-9._:-]{2,63}$/i;

function resolveHeartbeatConfig(env = process.env) {
  const url = typeof env.NINO_AGENT_REGISTRY_URL === 'string' ? env.NINO_AGENT_REGISTRY_URL.trim() : '';
  const secret = typeof env.NINO_AGENT_REGISTRY_KEY === 'string' ? env.NINO_AGENT_REGISTRY_KEY : '';
  if (!!url !== !!secret) {
    throw new Error('NINO_AGENT_REGISTRY_URL and NINO_AGENT_REGISTRY_KEY must be configured together');
  }
  const agentId = typeof env.NINO_RUNTIME_AGENT_ID === 'string' && env.NINO_RUNTIME_AGENT_ID.trim()
    ? env.NINO_RUNTIME_AGENT_ID.trim()
    : 'nino-runtime-core';
  if (!AGENT_ID.test(agentId)) throw new Error('NINO_RUNTIME_AGENT_ID is invalid');

  const egressHosts = new Set(['api.github.com']);
  for (const origin of [url, env.NINO_RUNTIME_BROWSERLESS_URL || '']) {
    if (!origin) continue;
    let parsed;
    try { parsed = new URL(origin); }
    catch (_) { throw new Error('heartbeat and Browserless endpoints must be valid URLs'); }
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw new Error('heartbeat and Browserless endpoints must be HTTP(S) origins without credentials, path, query or fragment');
    }
    egressHosts.add(parsed.hostname.toLowerCase());
  }
  if (env.NINO_AGENT_EGRESS_HOSTS) {
    let additional;
    try { additional = JSON.parse(env.NINO_AGENT_EGRESS_HOSTS); }
    catch (_) { throw new Error('NINO_AGENT_EGRESS_HOSTS must be a JSON array'); }
    if (!Array.isArray(additional) || additional.some(x => typeof x !== 'string' || !x.trim())) {
      throw new Error('NINO_AGENT_EGRESS_HOSTS must be a JSON array of host names');
    }
    additional.forEach(host => egressHosts.add(host.trim().toLowerCase()));
  }

  const intervalMs = Number(env.NINO_AGENT_HEARTBEAT_INTERVAL_MS || 30000);
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 10000 || intervalMs > 300000) {
    throw new Error('NINO_AGENT_HEARTBEAT_INTERVAL_MS must be between 10000 and 300000');
  }

  return Object.freeze({
    enabled: !!url,
    url,
    agentId,
    secret,
    egressHosts: Object.freeze(Array.from(egressHosts).sort()),
    intervalMs,
  });
}

module.exports = { resolveHeartbeatConfig };
