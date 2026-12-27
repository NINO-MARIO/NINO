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

  let egressHosts = [];
  if (env.NINO_AGENT_EGRESS_HOSTS) {
    try { egressHosts = JSON.parse(env.NINO_AGENT_EGRESS_HOSTS); }
    catch (_) { throw new Error('NINO_AGENT_EGRESS_HOSTS must be a JSON array'); }
    if (!Array.isArray(egressHosts) || egressHosts.some(x => typeof x !== 'string' || !x.trim())) {
      throw new Error('NINO_AGENT_EGRESS_HOSTS must be a JSON array of host names');
    }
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
    egressHosts: Object.freeze(egressHosts.slice()),
    intervalMs,
  });
}

module.exports = { resolveHeartbeatConfig };
