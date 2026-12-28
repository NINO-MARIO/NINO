'use strict';

const crypto = require('node:crypto');

const ID = /^[a-z0-9][a-z0-9._:-]{2,63}$/i;
const LABEL = /^[a-z0-9][a-z0-9._:-]{0,79}$/i;
const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;
const DEFAULT_TTL_MS = 90000;
const DEFAULT_SKEW_MS = 60000;
const DEFAULT_NONCE_TTL_MS = 300000;

function plainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function boundedStrings(value, pattern, max) {
  if (!Array.isArray(value) || value.length > max) return null;
  const out = [];
  for (const item of value) {
    if (typeof item !== 'string' || !pattern.test(item) || out.includes(item)) return null;
    out.push(item);
  }
  return out.sort();
}

function safeEqualHex(actual, expected) {
  if (!/^[a-f0-9]{64}$/i.test(actual || '') || !/^[a-f0-9]{64}$/i.test(expected || '')) return false;
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function normalizeRegistry(input) {
  if (!plainObject(input)) throw new TypeError('agent registry must be an object keyed by agent_id');
  const entries = new Map();
  for (const [agentId, value] of Object.entries(input)) {
    if (!ID.test(agentId) || !plainObject(value)) throw new TypeError('agent registry contains an invalid entry');
    if (typeof value.secret !== 'string' || Buffer.byteLength(value.secret, 'utf8') < 32) {
      throw new TypeError('each registered agent secret must contain at least 32 bytes');
    }
    if (typeof value.provider !== 'string' || !LABEL.test(value.provider)) {
      throw new TypeError('each registered agent must bind an expected provider label');
    }
    const allowedModels = boundedStrings(value.allowed_models, LABEL, 16);
    const capabilities = boundedStrings(value.allowed_capabilities || [], LABEL, 64);
    const contextClasses = boundedStrings(value.allowed_context_classes || [], LABEL, 16);
    const egressHosts = boundedStrings(value.allowed_egress_hosts || [], HOST, 64);
    if (!allowedModels || allowedModels.length === 0 || !capabilities || !contextClasses || !egressHosts) {
      throw new TypeError('agent model, capability, context or egress allowlist is malformed');
    }
    entries.set(agentId, Object.freeze({
      secret: value.secret,
      provider: value.provider,
      allowedModels: new Set(allowedModels),
      allowedCapabilities: new Set(capabilities),
      allowedContextClasses: new Set(contextClasses),
      allowedEgressHosts: new Set(egressHosts.map(x => x.toLowerCase())),
    }));
  }
  if (entries.size > 256) throw new TypeError('agent registry exceeds 256 configured identities');
  return entries;
}

function registryFromEnvironment(value) {
  if (!value) return {};
  let parsed;
  try { parsed = JSON.parse(value); }
  catch (_) { throw new Error('NINO_AGENT_REGISTRY_JSON must be valid JSON'); }
  return parsed;
}

function createAgentSentinel(options = {}) {
  const clock = options.clock || Date.now;
  const ttlMs = options.ttlMs === undefined ? DEFAULT_TTL_MS : options.ttlMs;
  const skewMs = options.skewMs === undefined ? DEFAULT_SKEW_MS : options.skewMs;
  const nonceTtlMs = options.nonceTtlMs === undefined ? DEFAULT_NONCE_TTL_MS : options.nonceTtlMs;
  if (![ttlMs, skewMs, nonceTtlMs].every(Number.isSafeInteger) || ttlMs < 10000 || ttlMs > 600000 ||
      skewMs < 1000 || skewMs > 300000 || nonceTtlMs < skewMs || nonceTtlMs > 3600000) {
    throw new TypeError('agent sentinel time limits are invalid');
  }
  const registryInput = options.registry === undefined
    ? registryFromEnvironment(process.env.NINO_AGENT_REGISTRY_JSON)
    : options.registry;
  const registry = normalizeRegistry(registryInput);
  const latest = new Map();
  const nonces = new Map();

  function purge() {
    const now = clock();
    for (const [key, expires] of nonces) if (expires <= now) nonces.delete(key);
    for (const [id, record] of latest) if (record.expires_at_ms <= now) latest.delete(id);
  }

  function acceptHeartbeat(headers, rawBody) {
    purge();
    if (!registry.size) return { ok: false, status: 503, code: 'registry_unconfigured' };
    const h = headers || {};
    const agentId = String(h['x-nino-agent-id'] || '');
    const timestampText = String(h['x-nino-agent-time'] || '');
    const nonce = String(h['x-nino-agent-nonce'] || '');
    const signature = String(h['x-nino-agent-signature'] || '').replace(/^sha256=/i, '');
    if (!ID.test(agentId) || !/^\d{13}$/.test(timestampText) || !/^[a-f0-9]{32,128}$/i.test(nonce)) {
      return { ok: false, status: 400, code: 'invalid_auth_headers' };
    }
    const configured = registry.get(agentId);
    if (!configured) return { ok: false, status: 401, code: 'unknown_agent_identity' };
    const timestamp = Number(timestampText);
    if (!Number.isSafeInteger(timestamp) || Math.abs(clock() - timestamp) > skewMs) {
      return { ok: false, status: 401, code: 'heartbeat_timestamp_out_of_window' };
    }
    const nonceKey = agentId + ':' + nonce.toLowerCase();
    if (nonces.has(nonceKey)) return { ok: false, status: 409, code: 'heartbeat_replay' };
    if (typeof rawBody !== 'string' || Buffer.byteLength(rawBody, 'utf8') > 8192) {
      return { ok: false, status: 413, code: 'heartbeat_body_too_large' };
    }
    const expected = crypto.createHmac('sha256', configured.secret)
      .update(timestampText + '\n' + nonce + '\n' + rawBody, 'utf8').digest('hex');
    if (!safeEqualHex(signature, expected)) return { ok: false, status: 401, code: 'heartbeat_signature_invalid' };

    let body;
    try { body = JSON.parse(rawBody); }
    catch (_) { return { ok: false, status: 400, code: 'heartbeat_invalid_json' }; }
    const keys = ['agent_id', 'provider', 'model', 'runtime_version', 'capabilities', 'context_classes', 'egress_hosts'];
    if (!plainObject(body) || Object.keys(body).length !== keys.length ||
        keys.some(key => !Object.prototype.hasOwnProperty.call(body, key)) ||
        body.agent_id !== agentId ||
        !LABEL.test(body.provider || '') || !LABEL.test(body.model || '') ||
        typeof body.runtime_version !== 'string' || body.runtime_version.length > 80 ||
        !body.runtime_version.trim()) {
      return { ok: false, status: 400, code: 'heartbeat_schema_invalid' };
    }
    const capabilities = boundedStrings(body.capabilities, LABEL, 64);
    const contextClasses = boundedStrings(body.context_classes, LABEL, 16);
    const egressHosts = boundedStrings(body.egress_hosts, HOST, 64);
    if (!capabilities || !contextClasses || !egressHosts) {
      return { ok: false, status: 400, code: 'heartbeat_claims_invalid' };
    }
    if (body.provider !== configured.provider || !configured.allowedModels.has(body.model)) {
      return { ok: false, status: 403, code: 'heartbeat_provider_model_mismatch' };
    }
    if (capabilities.some(item => !configured.allowedCapabilities.has(item)) ||
        contextClasses.some(item => !configured.allowedContextClasses.has(item)) ||
        egressHosts.some(item => !configured.allowedEgressHosts.has(item.toLowerCase()))) {
      return { ok: false, status: 403, code: 'heartbeat_claim_exceeds_allowlist' };
    }

    nonces.set(nonceKey, clock() + nonceTtlMs);
    const receivedAt = new Date(clock()).toISOString();
    latest.set(agentId, {
      agent_id: agentId,
      provider: body.provider,
      model: body.model,
      runtime_version: body.runtime_version,
      capabilities,
      context_classes: contextClasses,
      egress_hosts: egressHosts.map(x => x.toLowerCase()),
      identity_status: 'key_authenticated',
      capability_status: 'within_configured_allowlist_self_report',
      received_at: receivedAt,
      expires_at: new Date(clock() + ttlMs).toISOString(),
      expires_at_ms: clock() + ttlMs,
    });
    return { ok: true, status: 202, code: 'heartbeat_accepted', expires_at: latest.get(agentId).expires_at };
  }

  function snapshot() {
    purge();
    if (!registry.size) {
      return {
        status: 'unknown',
        configured_agent_count: 0,
        live_configured_agent_count: 0,
        agents: [],
        inventory_scope: 'configured_per_instance_keys_only',
        inventory_complete: false,
        reason: 'No per-instance agent keys are configured; no live identity can be attested.',
      };
    }
    const now = clock();
    const agents = [...registry.keys()].sort().map(agentId => {
      const record = latest.get(agentId);
      if (!record || record.expires_at_ms <= now) {
        return { agent_id: agentId, status: 'unknown', reason: 'No fresh authenticated heartbeat.' };
      }
      const { expires_at_ms, ...safe } = record;
      return { ...safe, status: 'live' };
    });
    const live = agents.filter(item => item.status === 'live').length;
    return {
      status: live ? 'partial' : 'unknown',
      configured_agent_count: registry.size,
      live_configured_agent_count: live,
      agents,
      inventory_scope: 'configured_per_instance_keys_only',
      inventory_complete: false,
      observed_at: new Date(now).toISOString(),
      note: 'HMAC proves possession of a configured instance key, not process integrity or truthful self-reported capabilities. Unconfigured agents are not visible.',
    };
  }

  return Object.freeze({ acceptHeartbeat, snapshot, configuredAgentCount: registry.size });
}

module.exports = { createAgentSentinel, normalizeRegistry, registryFromEnvironment };
