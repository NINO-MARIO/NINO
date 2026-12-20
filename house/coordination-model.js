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

const MAX_TASK_GRAPH_NODES = 256;

// Build a deterministic, read-only dependency graph. This is structural analysis
// only: it does not claim tasks, grant capabilities, or dispatch work.
function analyzeTaskGraph(tasks) {
  const errors = [];
  if (!Array.isArray(tasks) || tasks.length > MAX_TASK_GRAPH_NODES) {
    return { ok: false, errors: ['tasks must be an array within the graph node limit'], value: null };
  }
  const byId = new Map();
  tasks.forEach((task, index) => {
    const checked = validateTask(task);
    if (!checked.ok) errors.push('tasks[' + index + ']: ' + checked.errors.join(', '));
    else if (byId.has(task.task_id)) errors.push('duplicate task_id ' + task.task_id);
    else byId.set(task.task_id, task);
  });
  if (errors.length) return { ok: false, errors, value: null };

  const ids = tasks.map(task => task.task_id);
  const dependents = new Map(ids.map(id => [id, []]));
  const indegree = new Map(ids.map(id => [id, 0]));
  const edges = [];
  const unresolvedDependencies = [];
  tasks.forEach(task => {
    task.depends_on.forEach(dependencyId => {
      if (!byId.has(dependencyId)) {
        unresolvedDependencies.push({ task_id: task.task_id, depends_on: dependencyId });
        // A missing reference is an unsatisfied dependency, not a graph root.
        indegree.set(task.task_id, indegree.get(task.task_id) + 1);
        return;
      }
      dependents.get(dependencyId).push(task.task_id);
      indegree.set(task.task_id, indegree.get(task.task_id) + 1);
      edges.push({ from: dependencyId, to: task.task_id });
    });
  });

  // Kahn's algorithm produces stable layers in original snapshot order.
  const dependencyLayers = [];
  const topologicalOrder = [];
  let frontier = ids.filter(id => indegree.get(id) === 0);
  while (frontier.length) {
    dependencyLayers.push(frontier.slice());
    const next = [];
    frontier.forEach(id => {
      topologicalOrder.push(id);
      dependents.get(id).forEach(dependentId => {
        const remaining = indegree.get(dependentId) - 1;
        indegree.set(dependentId, remaining);
        if (remaining === 0) next.push(dependentId);
      });
    });
    frontier = next;
  }

  // Tarjan SCC identifies actual cycle members separately from downstream
  // nodes that are merely blocked by a cycle.
  let nextIndex = 0;
  const indexes = new Map();
  const lowLinks = new Map();
  const stack = [];
  const onStack = new Set();
  const cycleMembers = new Set();
  function connect(id) {
    indexes.set(id, nextIndex);
    lowLinks.set(id, nextIndex);
    nextIndex += 1;
    stack.push(id);
    onStack.add(id);
    byId.get(id).depends_on.forEach(dependencyId => {
      if (!byId.has(dependencyId)) return;
      if (!indexes.has(dependencyId)) {
        connect(dependencyId);
        lowLinks.set(id, Math.min(lowLinks.get(id), lowLinks.get(dependencyId)));
      } else if (onStack.has(dependencyId)) {
        lowLinks.set(id, Math.min(lowLinks.get(id), indexes.get(dependencyId)));
      }
    });
    if (lowLinks.get(id) !== indexes.get(id)) return;
    const component = [];
    let member;
    do {
      member = stack.pop();
      onStack.delete(member);
      component.push(member);
    } while (member !== id);
    if (component.length > 1) component.forEach(item => cycleMembers.add(item));
  }
  ids.forEach(id => { if (!indexes.has(id)) connect(id); });

  const cycleTaskIds = ids.filter(id => cycleMembers.has(id));
  const unresolvedRoots = new Set(unresolvedDependencies.map(item => item.task_id));
  function collectBlocked(roots) {
    const blocked = new Set(roots);
    const queue = Array.from(roots);
    while (queue.length) {
      const id = queue.shift();
      dependents.get(id).forEach(dependentId => {
        if (!blocked.has(dependentId)) {
          blocked.add(dependentId);
          queue.push(dependentId);
        }
      });
    }
    return blocked;
  }
  const unresolvedBlocked = collectBlocked(unresolvedRoots);
  const cycleBlocked = collectBlocked(cycleMembers);
  const cycleBlockedTaskIds = ids.filter(id => cycleBlocked.has(id) && !cycleMembers.has(id));
  const unresolvedBlockedTaskIds = ids.filter(id => unresolvedBlocked.has(id));
  const value = {
    node_count: ids.length,
    edge_count: edges.length,
    nodes: tasks.map(task => ({
      task_id: task.task_id,
      state: task.state,
      depends_on: task.depends_on.slice(),
      dependent_task_ids: dependents.get(task.task_id).slice(),
    })),
    edges,
    topological_order: topologicalOrder,
    dependency_layers: dependencyLayers,
    unresolved_dependencies: unresolvedDependencies,
    unresolved_blocked_task_ids: unresolvedBlockedTaskIds,
    cycle_task_ids: cycleTaskIds,
    cycle_blocked_task_ids: cycleBlockedTaskIds,
    has_cycle: cycleTaskIds.length > 0,
  };
  return { ok: true, errors: [], value };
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
  validateAgent, validateTask, validateLease, analyzeTaskGraph, MAX_TASK_GRAPH_NODES, transitionTask,
};
