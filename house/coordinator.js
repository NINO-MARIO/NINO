'use strict';

// Pure, read-only aggregation for House status snapshots.
// No filesystem, network, session hooks, capability grants, or task execution.
const bus = require('./conversation-bus.js');
const contracts = require('./coordination-model.js');

const MAX_RECORDS = 256;
const MAX_AGENT_AGE_MS = 5 * 60 * 1000;

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }

function summarize(input) {
  const errors = [];
  if (!isObject(input)) return { ok: false, errors: ['snapshot must be an object'], value: null };
  const allowed = new Set(['schema_version', 'observed_at', 'agents', 'tasks']);
  Object.keys(input).forEach(key => { if (!allowed.has(key)) errors.push('unknown snapshot field ' + key); });
  if (input.schema_version !== 1) errors.push('schema_version must be 1');
  if (!bus.isRfc3339Timestamp(input.observed_at)) errors.push('observed_at must be RFC3339');
  ['agents', 'tasks'].forEach(key => {
    if (!Array.isArray(input[key]) || input[key].length > MAX_RECORDS) errors.push(key + ' must be an array within the record limit');
  });
  if (errors.length) return { ok: false, errors, value: null };

  const agents = input.agents;
  const tasks = input.tasks;
  const agentIds = new Set();
  const taskIds = new Set();
  agents.forEach((agent, index) => {
    const checked = contracts.validateAgent(agent);
    if (!checked.ok) errors.push('agents[' + index + ']: ' + checked.errors.join(', '));
    else if (agentIds.has(agent.agent_id)) errors.push('duplicate agent_id ' + agent.agent_id);
    else agentIds.add(agent.agent_id);
  });
  tasks.forEach((task, index) => {
    const checked = contracts.validateTask(task);
    if (!checked.ok) errors.push('tasks[' + index + ']: ' + checked.errors.join(', '));
    else if (taskIds.has(task.task_id)) errors.push('duplicate task_id ' + task.task_id);
    else taskIds.add(task.task_id);
  });
  if (errors.length) return { ok: false, errors, value: null };

  const unresolvedDependencies = [];
  const waitingDependencies = [];
  const tasksById = new Map(tasks.map(task => [task.task_id, task]));
  const graph = new Map();
  tasks.forEach(task => {
    graph.set(task.task_id, task.depends_on);
    task.depends_on.forEach(dep => {
      if (!taskIds.has(dep)) unresolvedDependencies.push({ task_id: task.task_id, depends_on: dep });
      else if (tasksById.get(dep).state !== 'completed') waitingDependencies.push({
        task_id: task.task_id, depends_on: dep, dependency_state: tasksById.get(dep).state,
      });
    });
  });

  const visiting = new Set();
  const visited = new Set();
  let hasCycle = false;
  function visit(id) {
    if (visiting.has(id)) { hasCycle = true; return; }
    if (visited.has(id)) return;
    visiting.add(id);
    (graph.get(id) || []).forEach(dep => { if (graph.has(dep)) visit(dep); });
    visiting.delete(id);
    visited.add(id);
  }
  graph.forEach((_, id) => visit(id));

  const observedMs = Date.parse(input.observed_at);
  const agentCounts = { declared: 0, available: 0, busy: 0, degraded: 0, offline: 0, retired: 0, stale: 0 };
  agents.forEach(agent => {
    agentCounts[agent.state] += 1;
    const age = observedMs - Date.parse(agent.updated_at);
    if (age < 0 || age > MAX_AGENT_AGE_MS) agentCounts.stale += 1;
  });
  const taskCounts = {};
  contracts.TASK_STATES.forEach(state => { taskCounts[state] = 0; });
  tasks.forEach(task => { taskCounts[task.state] += 1; });

  const value = {
    schema_version: 1,
    observed_at: input.observed_at,
    read_only: true,
    agent_count: agents.length,
    task_count: tasks.length,
    agents: agentCounts,
    tasks: taskCounts,
    unresolved_dependency_count: unresolvedDependencies.length,
    unresolved_dependencies: unresolvedDependencies,
    waiting_dependency_count: waitingDependencies.length,
    waiting_dependencies: waitingDependencies,
    dependency_cycle: hasCycle,
    health: hasCycle || unresolvedDependencies.length || waitingDependencies.length || agentCounts.stale || agentCounts.degraded ||
      taskCounts.blocked || taskCounts.failed ? 'degraded' : 'observed',
  };
  return { ok: true, errors: [], value };
}

module.exports = { MAX_RECORDS, MAX_AGENT_AGE_MS, summarize };
