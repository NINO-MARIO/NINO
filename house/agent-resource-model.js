'use strict';

// Read-only resource accounting and advisory allocation for House agents.
// This module never creates leases, starts sessions, reserves capacity, or dispatches work.
const bus = require('./conversation-bus.js');

const RESOURCE_KINDS = new Set(['provider_request', 'local_inference', 'session_slot', 'review_slot']);
const AGENT_STATES = new Set(['available', 'busy', 'degraded', 'offline', 'retired']);
const ASSIGNMENT_STATES = new Set(['proposed', 'active', 'released', 'expired', 'cancelled']);
const MAX_AGENTS = 64;
const MAX_POOLS = 64;
const MAX_ASSIGNMENTS = 256;
const MAX_REQUESTS = 128;
const MAX_AGENT_AGE_MS = 5 * 60 * 1000;
const MAX_POOL_AGE_MS = 5 * 60 * 1000;

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function id(value) { return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(value); }
function text(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function keys(value, allowed, errors) { Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); }); }
function uniqueList(items, key, label, errors) {
  const seen = new Set();
  items.forEach((item, index) => {
    if (!item || !id(item[key])) errors.push(label + '[' + index + '].' + key + ' is invalid');
    else if (seen.has(item[key])) errors.push('duplicate ' + label + ' ' + item[key]);
    else seen.add(item[key]);
  });
  return seen;
}
function result(errors, value) { return { ok: errors.length === 0, errors, value: errors.length ? null : value }; }

function validateAgent(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['agent resource record must be an object'] };
  const required = ['agent_id', 'owner_id', 'state', 'max_concurrent_sessions', 'max_concurrent_tasks', 'last_seen_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (!id(value.agent_id) || !id(value.owner_id)) errors.push('agent_id or owner_id is invalid');
  if (!AGENT_STATES.has(value.state)) errors.push('agent state is invalid');
  ['max_concurrent_sessions', 'max_concurrent_tasks'].forEach(key => {
    if (!Number.isSafeInteger(value[key]) || value[key] < 0 || value[key] > 64) errors.push(key + ' must be an integer from 0 to 64');
  });
  if (!bus.isRfc3339Timestamp(value.last_seen_at)) errors.push('last_seen_at is invalid');
  keys(value, new Set(required.concat(['capability_tags'])), errors);
  if (value.capability_tags !== undefined && (!Array.isArray(value.capability_tags) || value.capability_tags.length > 32 || value.capability_tags.some(item => !text(item, 64)) || new Set(value.capability_tags).size !== value.capability_tags.length)) errors.push('capability_tags must be unique bounded strings');
  return { ok: errors.length === 0, errors };
}

function validatePool(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['resource pool must be an object'] };
  const required = ['pool_id', 'owner_id', 'kind', 'capacity', 'observed_at', 'state'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (!id(value.pool_id) || !id(value.owner_id)) errors.push('pool_id or owner_id is invalid');
  if (!RESOURCE_KINDS.has(value.kind)) errors.push('resource kind is invalid');
  if (!Number.isSafeInteger(value.capacity) || value.capacity < 0 || value.capacity > 1000000) errors.push('capacity is invalid');
  if (!bus.isRfc3339Timestamp(value.observed_at)) errors.push('observed_at is invalid');
  if (!['available', 'degraded', 'offline'].includes(value.state)) errors.push('pool state is invalid');
  keys(value, new Set(required.concat(['unit_label'])), errors);
  if (value.unit_label !== undefined && !text(value.unit_label, 32)) errors.push('unit_label is invalid');
  return { ok: errors.length === 0, errors };
}

function validateAssignment(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['resource assignment must be an object'] };
  const required = ['assignment_id', 'agent_id', 'owner_id', 'pool_id', 'session_id', 'units', 'state', 'fencing_token', 'created_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  ['assignment_id', 'agent_id', 'owner_id', 'pool_id', 'session_id'].forEach(key => { if (!id(value[key])) errors.push(key + ' is invalid'); });
  if (!Number.isSafeInteger(value.units) || value.units < 1 || value.units > 1000000) errors.push('units must be a positive safe integer');
  if (!ASSIGNMENT_STATES.has(value.state)) errors.push('assignment state is invalid');
  if (!Number.isSafeInteger(value.fencing_token) || value.fencing_token < 1) errors.push('fencing_token must be a positive safe integer');
  if (!bus.isRfc3339Timestamp(value.created_at) || !bus.isRfc3339Timestamp(value.expires_at) ||
      (bus.isRfc3339Timestamp(value.created_at) && bus.isRfc3339Timestamp(value.expires_at) && Date.parse(value.expires_at) <= Date.parse(value.created_at))) errors.push('assignment timestamps are invalid');
  keys(value, new Set(required.concat(['task_id', 'purpose'])), errors);
  if (value.task_id !== undefined && !id(value.task_id)) errors.push('task_id is invalid');
  if (value.purpose !== undefined && !text(value.purpose, 240)) errors.push('purpose is invalid');
  return { ok: errors.length === 0, errors };
}

function validateSnapshot(snapshot, now) {
  const errors = [];
  if (!isObject(snapshot)) return { ok: false, errors: ['resource snapshot must be an object'], utilization: null };
  const allowed = new Set(['schema_version', 'observed_at', 'agents', 'pools', 'assignments']);
  keys(snapshot, allowed, errors);
  if (snapshot.schema_version !== 1) errors.push('schema_version must be 1');
  if (!bus.isRfc3339Timestamp(snapshot.observed_at)) errors.push('observed_at is invalid');
  const instant = now === undefined ? Date.parse(snapshot.observed_at) : Date.parse(now);
  if (!Number.isFinite(instant) || !bus.isRfc3339Timestamp(now === undefined ? snapshot.observed_at : now)) errors.push('evaluation time is invalid');
  if (!Array.isArray(snapshot.agents) || snapshot.agents.length > MAX_AGENTS) errors.push('agents must be an array within limit');
  if (!Array.isArray(snapshot.pools) || snapshot.pools.length > MAX_POOLS) errors.push('pools must be an array within limit');
  if (!Array.isArray(snapshot.assignments) || snapshot.assignments.length > MAX_ASSIGNMENTS) errors.push('assignments must be an array within limit');
  if (errors.length) return { ok: false, errors, utilization: null };
  snapshot.agents.forEach((item, i) => { const v = validateAgent(item); if (!v.ok) errors.push('agents[' + i + ']: ' + v.errors.join(', ')); });
  snapshot.pools.forEach((item, i) => { const v = validatePool(item); if (!v.ok) errors.push('pools[' + i + ']: ' + v.errors.join(', ')); });
  snapshot.assignments.forEach((item, i) => { const v = validateAssignment(item); if (!v.ok) errors.push('assignments[' + i + ']: ' + v.errors.join(', ')); });
  if (errors.length) return { ok: false, errors, utilization: null };
  const agentIds = uniqueList(snapshot.agents, 'agent_id', 'agent', errors);
  const poolIds = uniqueList(snapshot.pools, 'pool_id', 'pool', errors);
  uniqueList(snapshot.assignments, 'assignment_id', 'assignment', errors);
  const agents = new Map(snapshot.agents.map(item => [item.agent_id, item]));
  const pools = new Map(snapshot.pools.map(item => [item.pool_id, item]));
  const used = new Map();
  const sessions = new Map();
  const perAgent = new Map();
  snapshot.assignments.forEach((assignment, i) => {
    if (!agentIds.has(assignment.agent_id)) errors.push('assignments[' + i + '] references unknown agent');
    if (!poolIds.has(assignment.pool_id)) errors.push('assignments[' + i + '] references unknown pool');
    const agent = agents.get(assignment.agent_id), pool = pools.get(assignment.pool_id);
    if (agent && assignment.owner_id !== agent.owner_id) errors.push('assignment owner does not match agent owner');
    if (pool && assignment.owner_id !== pool.owner_id) errors.push('assignment owner does not match pool owner');
    if (Date.parse(assignment.created_at) > instant) errors.push('assignment creation time is in the future');
    const live = assignment.state === 'active' && Date.parse(assignment.expires_at) > instant;
    if (!live) continue;
    if (agent && (Date.parse(agent.last_seen_at) > instant || instant - Date.parse(agent.last_seen_at) > MAX_AGENT_AGE_MS)) errors.push('active assignment belongs to a stale or future-heartbeat agent');
    if (agent && !['available', 'busy'].includes(agent.state)) errors.push('active assignment belongs to unavailable agent');
    if (pool && pool.state !== 'available') errors.push('active assignment uses unavailable resource pool');
    if (pool && (Date.parse(pool.observed_at) > instant || instant - Date.parse(pool.observed_at) > MAX_POOL_AGE_MS)) errors.push('active assignment uses a stale or future resource-pool snapshot');
    if (pool) used.set(pool.pool_id, (used.get(pool.pool_id) || 0) + assignment.units);
    if (agent) {
      const count = perAgent.get(agent.agent_id) || { sessions: new Set(), tasks: new Set() };
      count.sessions.add(assignment.session_id);
      if (assignment.task_id) count.tasks.add(assignment.task_id);
      perAgent.set(agent.agent_id, count);
    }
    if (sessions.has(assignment.session_id) && sessions.get(assignment.session_id) !== assignment.agent_id) {
      // Multiple agents may share a council session; this is expected.
    }
    sessions.set(assignment.session_id, assignment.agent_id);
  });
  snapshot.agents.forEach(agent => {
    const count = perAgent.get(agent.agent_id) || { sessions: new Set(), tasks: new Set() };
    if (count.sessions.size > agent.max_concurrent_sessions) errors.push('agent ' + agent.agent_id + ' exceeds concurrent session limit');
    if (count.tasks.size > agent.max_concurrent_tasks) errors.push('agent ' + agent.agent_id + ' exceeds concurrent task limit');
  });
  snapshot.pools.forEach(pool => {
    if ((used.get(pool.pool_id) || 0) > pool.capacity) errors.push('pool ' + pool.pool_id + ' exceeds capacity');
  });
  const utilization = snapshot.pools.map(pool => ({
    pool_id: pool.pool_id, kind: pool.kind, capacity: pool.capacity,
    used: used.get(pool.pool_id) || 0,
    remaining: Math.max(0, pool.capacity - (used.get(pool.pool_id) || 0)),
    state: pool.state,
  }));
  return { ok: errors.length === 0, errors, utilization };
}

// Advisory only: deterministic first-fit. Does not mutate snapshot or create assignments.
function planAllocations(snapshot, requests, now) {
  const checked = validateSnapshot(snapshot, now);
  if (!checked.ok) return { ok: false, errors: checked.errors, allocations: [], unallocated: [] };
  if (!Array.isArray(requests) || requests.length > MAX_REQUESTS) return { ok: false, errors: ['requests must be an array within limit'], allocations: [], unallocated: [] };
  const pools = snapshot.pools;
  const agents = snapshot.agents;
  const remainingPools = new Map(checked.utilization.map(item => [item.pool_id, item.remaining]));
  const activeByAgent = new Map();
  snapshot.assignments.forEach(a => {
    if (a.state !== 'active' || Date.parse(a.expires_at) <= Date.parse(now || snapshot.observed_at)) return;
    const count = activeByAgent.get(a.agent_id) || { sessions: new Set(), tasks: new Set() };
    count.sessions.add(a.session_id);
    if (a.task_id) count.tasks.add(a.task_id);
    activeByAgent.set(a.agent_id, count);
  });
  const allocations = [], unallocated = [], seen = new Set();
  requests.forEach((request, index) => {
    const errors = [];
    if (!isObject(request)) { unallocated.push({ index, reason: 'invalid request' }); return; }
    keys(request, new Set(['request_id', 'agent_id', 'owner_id', 'session_id', 'kind', 'units', 'task_id']), errors);
    if (!id(request.request_id) || seen.has(request.request_id)) errors.push('request_id is invalid or duplicated');
    seen.add(request.request_id);
    if (!id(request.agent_id) || !id(request.session_id) || !id(request.owner_id) || !RESOURCE_KINDS.has(request.kind)) errors.push('request identity or kind is invalid');
    if (!Number.isSafeInteger(request.units) || request.units < 1 || request.units > 1000000) errors.push('request units are invalid');
    if (request.task_id !== undefined && !id(request.task_id)) errors.push('task_id is invalid');
    if (errors.length) { unallocated.push({ request_id: request.request_id || null, reason: errors.join('; ') }); return; }
    const agent = agents.find(a => a.agent_id === request.agent_id);
    const instant = Date.parse(now || snapshot.observed_at);
    if (agent && (Date.parse(agent.last_seen_at) > instant || instant - Date.parse(agent.last_seen_at) > MAX_AGENT_AGE_MS)) { unallocated.push({ request_id: request.request_id, reason: 'agent heartbeat is stale or from the future' }); return; }
    if (!agent || agent.owner_id !== request.owner_id || !['available', 'busy'].includes(agent.state)) { unallocated.push({ request_id: request.request_id, reason: 'agent unavailable or owner mismatch' }); return; }
    const counts = activeByAgent.get(agent.agent_id) || { sessions: new Set(), tasks: new Set() };
    const isNewSession = !counts.sessions.has(request.session_id);
    const isNewTask = request.task_id && !counts.tasks.has(request.task_id);
    if (isNewSession && counts.sessions.size >= agent.max_concurrent_sessions) { unallocated.push({ request_id: request.request_id, reason: 'agent session capacity exhausted' }); return; }
    if (isNewTask && counts.tasks.size >= agent.max_concurrent_tasks) { unallocated.push({ request_id: request.request_id, reason: 'agent task capacity exhausted' }); return; }
    const pool = pools.find(p => p.owner_id === request.owner_id && p.kind === request.kind && p.state === 'available' && Date.parse(p.observed_at) <= instant && instant - Date.parse(p.observed_at) <= MAX_POOL_AGE_MS && (remainingPools.get(p.pool_id) || 0) >= request.units);
    if (!pool) { unallocated.push({ request_id: request.request_id, reason: 'no compatible resource capacity' }); return; }
    remainingPools.set(pool.pool_id, remainingPools.get(pool.pool_id) - request.units);
    counts.sessions.add(request.session_id);
    if (request.task_id) counts.tasks.add(request.task_id);
    activeByAgent.set(agent.agent_id, counts);
    allocations.push({ request_id: request.request_id, agent_id: agent.agent_id, session_id: request.session_id, pool_id: pool.pool_id, units: request.units, advisory: true });
  });
  return { ok: true, errors: [], allocations, unallocated };
}

module.exports = {
  RESOURCE_KINDS, AGENT_STATES, ASSIGNMENT_STATES, MAX_AGENTS, MAX_POOLS, MAX_ASSIGNMENTS, MAX_AGENT_AGE_MS, MAX_POOL_AGE_MS,
  validateAgent, validatePool, validateAssignment, validateSnapshot, planAllocations,
};
