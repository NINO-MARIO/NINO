'use strict';

// Pure validation contracts for House coordination metadata.
// This module does not claim work, grant capabilities, or execute tools.
const bus = require('./conversation-bus.js');

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ROLES = ['coordinator', 'researcher', 'implementer', 'reviewer', 'tester', 'release-observer', 'human-owner'];
const RUNTIMES = ['claude-code', 'nino', 'human', 'service', 'other'];
const AGENT_STATES = ['declared', 'available', 'busy', 'degraded', 'offline', 'retired'];
const TASK_STATES = ['proposed', 'ready', 'claimed', 'running', 'review', 'completed', 'cancelled', 'blocked', 'failed'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const TASK_TRANSITIONS = {
  proposed: ['ready', 'cancelled'],
  ready: ['claimed', 'blocked', 'cancelled'],
  claimed: ['running', 'ready', 'blocked', 'failed', 'cancelled'],
  running: ['review', 'blocked', 'failed', 'cancelled'],
  review: ['completed', 'ready', 'blocked', 'failed', 'cancelled'],
  blocked: ['ready', 'cancelled'],
  failed: ['ready', 'cancelled'],
  completed: [],
  cancelled: [],
};

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function validId(value) { return typeof value === 'string' && ID_RE.test(value); }
function validTime(value) { return bus.isRfc3339Timestamp(value); }
function exactKeys(value, allowed, errors) {
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
}
function boundedStrings(value, maxItems, maxLength, field, errors, required) {
  if (!Array.isArray(value) || (required && value.length === 0) || value.length > maxItems) {
    errors.push(field + ' must be an array within its item limit'); return;
  }
  if (value.some(item => typeof item !== 'string' || item.length < 1 || item.length > maxLength)) {
    errors.push(field + ' contains an invalid string');
  }
  if (new Set(value).size !== value.length) errors.push(field + ' must not contain duplicates');
}

function validateAgent(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['agent must be an object'] };
  const required = ['schema_version', 'agent_id', 'role', 'runtime', 'owner_id', 'state', 'protocol_versions', 'capabilities', 'updated_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validId(value.agent_id)) errors.push('agent_id is invalid');
  if (!ROLES.includes(value.role)) errors.push('role is invalid');
  if (!RUNTIMES.includes(value.runtime)) errors.push('runtime is invalid');
  if (typeof value.owner_id !== 'string' || value.owner_id.length < 1 || value.owner_id.length > 128) errors.push('owner_id is invalid');
  if (!AGENT_STATES.includes(value.state)) errors.push('state is invalid');
  boundedStrings(value.protocol_versions, 8, 32, 'protocol_versions', errors, true);
  boundedStrings(value.capabilities, 32, 64, 'capabilities', errors, false);
  if (!validTime(value.updated_at)) errors.push('updated_at must be RFC3339');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

function validateTask(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['task must be an object'] };
  const required = ['schema_version', 'task_id', 'requester_id', 'owner_id', 'objective', 'acceptance_criteria', 'priority', 'state', 'depends_on', 'repository', 'branch', 'path_scope', 'requested_capabilities', 'created_at', 'updated_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validId(value.task_id) || !validId(value.requester_id)) errors.push('task or requester id is invalid');
  if (value.owner_id !== null && !validId(value.owner_id)) errors.push('owner_id must be null or a valid id');
  if (typeof value.objective !== 'string' || value.objective.trim().length < 1 || value.objective.length > 2000) errors.push('objective must be a bounded non-empty string');
  boundedStrings(value.acceptance_criteria, 16, 500, 'acceptance_criteria', errors, true);
  if (!PRIORITIES.includes(value.priority)) errors.push('priority is invalid');
  if (!TASK_STATES.includes(value.state)) errors.push('state is invalid');
  boundedStrings(value.depends_on, 64, 128, 'depends_on', errors, false);
  if (Array.isArray(value.depends_on) && value.depends_on.includes(value.task_id)) errors.push('task cannot depend on itself');
  if (typeof value.repository !== 'string' || value.repository.split('/').length !== 2 || value.repository.split('/').some(part => part === '.' || part === '..' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(part) || part.endsWith('.'))) errors.push('repository must be a safe owner/name');
  if (typeof value.branch !== 'string' || value.branch.length < 1 || value.branch.length > 255 || value.branch.startsWith('-') || value.branch.endsWith('/') || value.branch.endsWith('.') || value.branch.includes('..') || value.branch.includes('@{') || value.branch.split('').some(ch => ['~', '^', ':', '?', '*', '[', ']', String.fromCharCode(92)].includes(ch) || ch.charCodeAt(0) < 33)) errors.push('branch is invalid');
  boundedStrings(value.path_scope, 64, 512, 'path_scope', errors, true);
  if (Array.isArray(value.path_scope) && value.path_scope.some(p => p.startsWith('/') || p.includes(String.fromCharCode(92)) || p.includes(String.fromCharCode(0)) || p.split('/').includes('..'))) errors.push('path_scope must contain safe repository-relative paths');
  boundedStrings(value.requested_capabilities, 32, 64, 'requested_capabilities', errors, false);
  if (!validTime(value.created_at) || !validTime(value.updated_at) || Date.parse(value.updated_at) < Date.parse(value.created_at)) errors.push('task timestamps are invalid or move backwards');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

function validateLease(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['lease must be an object'] };
  const required = ['schema_version', 'task_id', 'owner_session_id', 'fencing_token', 'heartbeat_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validId(value.task_id) || !validId(value.owner_session_id)) errors.push('lease identity is invalid');
  if (!Number.isSafeInteger(value.fencing_token) || value.fencing_token < 1) errors.push('fencing_token must be a positive safe integer');
  if (!validTime(value.heartbeat_at) || !validTime(value.expires_at) || Date.parse(value.expires_at) <= Date.parse(value.heartbeat_at)) errors.push('lease timestamps are invalid');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

function transitionTask(task, nextState, updatedAt) {
  const checked = validateTask(task);
  if (!checked.ok) return { ok: false, errors: checked.errors, value: null };
  const allowed = TASK_TRANSITIONS[task.state] || [];
  if (!allowed.includes(nextState)) return { ok: false, errors: ['task state transition is not allowed'], value: null };
  if (!validTime(updatedAt) || Date.parse(updatedAt) < Date.parse(task.updated_at)) return { ok: false, errors: ['updated_at must be valid and monotonic'], value: null };
  return { ok: true, errors: [], value: Object.assign({}, task, { state: nextState, updated_at: updatedAt }) };
}

module.exports = {
  ROLES, RUNTIMES, AGENT_STATES, TASK_STATES, PRIORITIES, TASK_TRANSITIONS,
  validateAgent, validateTask, validateLease, transitionTask,
};
