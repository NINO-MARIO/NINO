'use strict';

function validateCommandTaskPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('command task payload must be an object');
  }
  const keys = Object.keys(payload);
  if (keys.some(key => !['command', 'timeout_ms'].includes(key)) ||
      !payload.command || typeof payload.command !== 'object' || Array.isArray(payload.command)) {
    throw new Error('command task payload contains unsupported or missing fields');
  }
  if (payload.timeout_ms !== undefined &&
      (!Number.isInteger(payload.timeout_ms) || payload.timeout_ms < 100 || payload.timeout_ms > 600000)) {
    throw new Error('timeout_ms is outside the supported range');
  }
  return { command: payload.command, timeoutMs: payload.timeout_ms };
}

function createRuntimeCommandHandler(options = {}) {
  const policy = options.policy;
  const sandbox = options.sandbox;
  const workspaceForTask = options.workspaceForTask;
  if (!policy || typeof policy.evaluate !== 'function' ||
      !sandbox || typeof sandbox.execute !== 'function' ||
      typeof workspaceForTask !== 'function') {
    throw new Error('policy, sandbox and trusted workspaceForTask dependencies are required');
  }

  return async function runtimeCommandExecute(payload, context = {}) {
    const input = validateCommandTaskPayload(payload);
    const taskId = context.task && context.task.task_id;
    if (typeof taskId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(taskId)) {
      throw new Error('trusted runtime task identity is required');
    }
    const scope = {
      execution_plane: 'sandbox',
      network_policy: 'deny-all',
      workspace: 'task-scoped',
    };
    const decision = policy.evaluate({
      capability: 'runtime.command.execute',
      effect: 'sandbox.execute',
      scope,
      context: { task_id: taskId },
    });
    if (!decision || decision.decision !== 'allow') {
      throw new Error('runtime command denied by policy: ' +
        (decision && Array.isArray(decision.reasons) ? decision.reasons.join(',') : 'invalid_policy_decision'));
    }
    const workspacePath = await workspaceForTask(taskId, context.task);
    const result = await sandbox.execute({
      command: input.command,
      workspacePath,
      timeoutMs: input.timeoutMs,
      signal: context.signal,
    });
    if (result && result.cancelled) throw new Error('runtime command cancelled');
    return {
      task_id: taskId,
      result,
      policy: { version: policy.version || 1, decision: decision.decision, risk: decision.risk },
    };
  };
}

module.exports = { validateCommandTaskPayload, createRuntimeCommandHandler };
