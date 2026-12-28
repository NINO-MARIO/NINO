/* MiM | 70-agent-core
 * Bounded, adapter-first Agent Core.
 * The planner proposes typed JSON steps; this module validates, authorizes,
 * executes allowlisted handlers, and requires independent verification.
 * It never evaluates model text, shell commands, or generated JavaScript.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  if (NINO.MiMAgent) return;

  const ID_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
  const RISK = new Set(['T0', 'T1', 'T2', 'T3']);
  const STATUS = Object.freeze({
    OK: 'ok', PARTIAL: 'partial', REJECTED: 'rejected',
    CANCELLED: 'cancelled', FAILED: 'failed', UNVERIFIED: 'unverified'
  });
  const DEFAULTS = Object.freeze({ maxSteps: 6, stepTimeoutMs: 15000, taskTimeoutMs: 60000 });

  function cloneJson(value, maxChars) {
    let encoded;
    try { encoded = JSON.stringify(value); } catch (_) { throw new TypeError('JSON_VALUE_REQUIRED'); }
    if (typeof encoded !== 'string' || encoded.length > (maxChars || 32768)) throw new TypeError('JSON_VALUE_TOO_LARGE');
    const parsed = JSON.parse(encoded);
    function inspect(node, depth) {
      if (!node || typeof node !== 'object') return;
      if (depth > 8) throw new TypeError('JSON_NESTING_TOO_DEEP');
      Object.keys(node).forEach(key => {
        if (key === '__proto__' || key === 'prototype' || key === 'constructor') throw new TypeError('UNSAFE_JSON_KEY');
        inspect(node[key], depth + 1);
      });
    }
    inspect(parsed, 0);
    return parsed;
  }

  function validSchema(value, schema, path) {
    const at = path || 'input';
    if (!schema || typeof schema !== 'object') return true;
    const type = schema.type;
    if (type === 'object') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const props = schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
      const required = Array.isArray(schema.required) ? schema.required : [];
      if (required.some(key => !Object.prototype.hasOwnProperty.call(value, key))) return false;
      if (schema.additionalProperties === false && Object.keys(value).some(key => !Object.prototype.hasOwnProperty.call(props, key))) return false;
      return Object.keys(value).every(key => !Object.prototype.hasOwnProperty.call(props, key) || validSchema(value[key], props[key], at + '.' + key));
    }
    if (type === 'array') {
      return Array.isArray(value) &&
        (schema.maxItems === undefined || value.length <= schema.maxItems) &&
        (schema.minItems === undefined || value.length >= schema.minItems) &&
        (!schema.items || value.every((item, i) => validSchema(item, schema.items, at + '[' + i + ']')));
    }
    if (type === 'string') return typeof value === 'string' &&
      (schema.maxLength === undefined || value.length <= schema.maxLength) &&
      (schema.minLength === undefined || value.length >= schema.minLength) &&
      (!Array.isArray(schema.enum) || schema.enum.includes(value));
    if (type === 'number' || type === 'integer') return typeof value === 'number' && Number.isFinite(value) &&
      (type !== 'integer' || Number.isInteger(value)) &&
      (schema.minimum === undefined || value >= schema.minimum) &&
      (schema.maximum === undefined || value <= schema.maximum);
    if (type === 'boolean') return typeof value === 'boolean';
    if (type === 'null') return value === null;
    return true;
  }

  function makeToken() {
    let cancelled = false, reason = '';
    const listeners = new Set();
    return {
      get cancelled() { return cancelled; },
      get reason() { return reason; },
      cancel(why) {
        if (cancelled) return false;
        cancelled = true;
        reason = String(why || 'cancelled').slice(0, 120);
        [...listeners].forEach(fn => { try { fn(reason); } catch (_) {} });
        listeners.clear();
        return true;
      },
      onCancel(fn) {
        if (typeof fn !== 'function') return () => {};
        if (cancelled) { fn(reason); return () => {}; }
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  }

  function timeout(promise, ms, onTimeout) {
    let timer;
    const deadline = new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        try { if (onTimeout) onTimeout(); } catch (_) {}
        reject(new Error('STEP_TIMEOUT'));
      }, ms);
    });
    return Promise.race([Promise.resolve(promise), deadline]).finally(() => clearTimeout(timer));
  }

  function create(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const config = Object.assign({}, DEFAULTS, opts.limits || {});
    config.maxSteps = Math.max(1, Math.min(8, Math.floor(Number(config.maxSteps) || DEFAULTS.maxSteps)));
    config.stepTimeoutMs = Math.max(100, Math.min(60000, Number(config.stepTimeoutMs) || DEFAULTS.stepTimeoutMs));
    config.taskTimeoutMs = Math.max(config.stepTimeoutMs, Math.min(120000, Number(config.taskTimeoutMs) || DEFAULTS.taskTimeoutMs));
    const tools = new Map();
    let sequence = 0;

    async function record(journal, event) {
      if (!journal || typeof journal.append !== 'function') return true;
      try {
        const safe = Object.freeze({
          taskId: event.taskId, at: Date.now(), type: event.type,
          step: Number.isInteger(event.step) ? event.step : null,
          toolId: event.toolId || null, status: event.status || null,
          code: event.code || null, durationMs: Math.max(0, Number(event.durationMs) || 0)
        });
        await journal.append(safe);
        return true;
      } catch (_) { return false; }
    }

    function registerTool(raw) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('TOOL_DESCRIPTOR_REQUIRED');
      const id = String(raw.id || '').trim();
      const riskTier = String(raw.riskTier || '');
      if (!ID_RE.test(id)) throw new TypeError('TOOL_ID_INVALID');
      if (!RISK.has(riskTier)) throw new TypeError('TOOL_RISK_INVALID');
      if (tools.has(id)) throw new Error('TOOL_ID_DUPLICATE:' + id);
      if (typeof raw.execute !== 'function' || typeof raw.verify !== 'function') throw new TypeError('TOOL_EXECUTOR_AND_VERIFIER_REQUIRED');
      const schema = raw.inputSchema || { type: 'object' };
      if (schema.type !== 'object') throw new TypeError('TOOL_INPUT_SCHEMA_MUST_BE_OBJECT');
      const descriptor = Object.freeze({
        id, version: String(raw.version || '1.0.0').slice(0, 40),
        riskTier, inputSchema: cloneJson(schema, 8192),
        execute: raw.execute, verify: raw.verify,
        description: String(raw.description || '').slice(0, 240)
      });
      tools.set(id, descriptor);
      return Object.freeze({ id, version: descriptor.version, riskTier, description: descriptor.description });
    }

    function listTools() {
      return [...tools.values()].map(d => Object.freeze({
        id: d.id, version: d.version, riskTier: d.riskTier,
        description: d.description, inputSchema: cloneJson(d.inputSchema, 8192)
      }));
    }

    async function makePlan(goal, context, requestId, token) {
      if (typeof opts.planner === 'function') return opts.planner({
        requestId, goal, context, tools: listTools(), cancelToken: token
      });
      if (opts.plannerBrainId && NINO.BrainRegistry && typeof NINO.BrainRegistry.invoke === 'function') {
        const result = await NINO.BrainRegistry.invoke(opts.plannerBrainId, {
          requestId, task: 'agent.plan',
          input: { goal, context, tools: listTools() },
          policy: { network: 'local-only' },
          constraints: { deadlineMs: config.stepTimeoutMs }
        });
        if (!result || result.status !== 'ok') throw new Error(result && result.errorCode || 'PLANNER_UNAVAILABLE');
        return result.value;
      }
      throw new Error('PLANNER_NOT_CONFIGURED');
    }

    function normalizePlan(raw) {
      let plan = raw;
      if (typeof plan === 'string') {
        try { plan = JSON.parse(plan); } catch (_) { throw new TypeError('PLAN_JSON_INVALID'); }
      }
      plan = cloneJson(plan, 32768);
      if (!plan || typeof plan !== 'object' || Array.isArray(plan) || !Array.isArray(plan.steps)) throw new TypeError('PLAN_SCHEMA_INVALID');
      if (!plan.steps.length || plan.steps.length > config.maxSteps) throw new TypeError('PLAN_STEP_LIMIT');
      const steps = plan.steps.map((step, index) => {
        if (!step || typeof step !== 'object' || Array.isArray(step)) throw new TypeError('PLAN_STEP_INVALID:' + index);
        const toolId = String(step.toolId || '');
        const descriptor = tools.get(toolId);
        if (!descriptor) throw new TypeError('TOOL_NOT_ALLOWLISTED:' + toolId);
        const input = step.input === undefined ? {} : cloneJson(step.input, 8192);
        if (!validSchema(input, descriptor.inputSchema)) throw new TypeError('TOOL_INPUT_SCHEMA_INVALID:' + toolId);
        return Object.freeze({ toolId, input, reason: String(step.reason || '').slice(0, 240) });
      });
      return Object.freeze({ version: '1.0', steps: Object.freeze(steps) });
    }

    async function run(request) {
      const req = request && typeof request === 'object' && !Array.isArray(request) ? request : {};
      const taskId = String(req.taskId || ('mim-task-' + Date.now().toString(36) + '-' + (++sequence).toString(36))).slice(0, 128);
      const goal = String(req.goal || '').trim();
      if (!goal || goal.length > 2000) return { taskId, status: STATUS.REJECTED, errorCode: 'GOAL_INVALID', steps: [] };
      const token = req.cancelToken || makeToken();
      if (!token || typeof token.cancelled !== 'boolean' || typeof token.onCancel !== 'function' || typeof token.cancel !== 'function') {
        return { taskId, status: STATUS.REJECTED, errorCode: 'CANCEL_TOKEN_INVALID', steps: [] };
      }
      if (token.cancelled) return { taskId, status: STATUS.CANCELLED, errorCode: 'CANCELLED', steps: [] };
      const started = Date.now();
      const journal = opts.journal;
      let context = {};
      let plan;
      try {
        if (!(await record(journal, { taskId, type: 'task.started', status: 'running' }))) {
          return { taskId, status: STATUS.FAILED, errorCode: 'JOURNAL_UNAVAILABLE', steps: [], durationMs: Date.now() - started };
        }
        if (typeof opts.contextProvider === 'function') {
          context = await timeout(opts.contextProvider({ taskId, goal, cancelToken: token }), config.stepTimeoutMs, () => token.cancel('context-timeout'));
        }
        plan = normalizePlan(await timeout(makePlan(goal, cloneJson(context || {}, 16384), taskId, token), config.stepTimeoutMs, () => token.cancel('planner-timeout')));
      } catch (error) {
        const code = String(error && error.message || 'PLANNING_FAILED').slice(0, 100);
        await record(journal, { taskId, type: 'task.planning_failed', status: STATUS.FAILED, code });
        return { taskId, status: STATUS.FAILED, errorCode: code, steps: [], durationMs: Date.now() - started };
      }

      const results = [];
      for (let index = 0; index < plan.steps.length; index++) {
        const step = plan.steps[index], descriptor = tools.get(step.toolId);
        if (token.cancelled) {
          await record(journal, { taskId, type: 'task.cancelled', step: index, status: STATUS.CANCELLED });
          return { taskId, status: STATUS.CANCELLED, errorCode: 'CANCELLED', steps: results, durationMs: Date.now() - started };
        }
        if (Date.now() - started >= config.taskTimeoutMs) {
          token.cancel('task-timeout');
          await record(journal, { taskId, type: 'task.deadline_exceeded', step: index, status: STATUS.FAILED, code: 'TASK_TIMEOUT' });
          return { taskId, status: STATUS.FAILED, errorCode: 'TASK_TIMEOUT', steps: results, durationMs: Date.now() - started };
        }
        const stepStarted = Date.now();
        if (descriptor.riskTier !== 'T0') {
          if (typeof opts.authorize !== 'function') {
            results.push({ toolId: step.toolId, status: STATUS.REJECTED, errorCode: 'AUTHORITY_REQUIRED' });
            await record(journal, { taskId, type: 'step.rejected', step: index, toolId: step.toolId, status: STATUS.REJECTED, code: 'AUTHORITY_REQUIRED' });
            return { taskId, status: STATUS.REJECTED, errorCode: 'AUTHORITY_REQUIRED', steps: results, durationMs: Date.now() - started };
          }
          let allowed = false;
          try {
            const remaining = config.taskTimeoutMs - (Date.now() - started);
            if (remaining <= 0) throw new Error('TASK_TIMEOUT');
            allowed = await timeout(opts.authorize({
              taskId, goal, step: index, toolId: step.toolId, riskTier: descriptor.riskTier,
              input: cloneJson(step.input, 8192), cancelToken: token
            }), Math.min(config.stepTimeoutMs, remaining), () => token.cancel('authorization-timeout')) === true;
          } catch (_) { allowed = false; }
          if (!allowed) {
            results.push({ toolId: step.toolId, status: STATUS.REJECTED, errorCode: 'AUTHORIZATION_DENIED' });
            await record(journal, { taskId, type: 'step.rejected', step: index, toolId: step.toolId, status: STATUS.REJECTED, code: 'AUTHORIZATION_DENIED' });
            return { taskId, status: STATUS.REJECTED, errorCode: 'AUTHORIZATION_DENIED', steps: results, durationMs: Date.now() - started };
          }
        }

        let output;
        try {
          const remainingMs = config.taskTimeoutMs - (Date.now() - started);
          if (remainingMs <= 0) throw new Error('TASK_TIMEOUT');
          output = await timeout(descriptor.execute(cloneJson(step.input, 8192), {
            taskId, goal, step: index, cancelToken: token
          }), Math.min(config.stepTimeoutMs, remainingMs), () => token.cancel('tool-timeout'));
        } catch (error) {
          const code = String(error && error.message || 'TOOL_EXECUTION_FAILED').slice(0, 100);
          results.push({ toolId: step.toolId, status: code === 'STEP_TIMEOUT' ? STATUS.UNVERIFIED : STATUS.FAILED, errorCode: code });
          await record(journal, { taskId, type: 'step.execution_failed', step: index, toolId: step.toolId, status: STATUS.FAILED, code, durationMs: Date.now() - stepStarted });
          return { taskId, status: code === 'STEP_TIMEOUT' ? STATUS.UNVERIFIED : STATUS.FAILED, errorCode: code, steps: results, durationMs: Date.now() - started };
        }

        let verification;
        try {
          const verifyRemaining = config.taskTimeoutMs - (Date.now() - started);
          if (verifyRemaining <= 0) throw new Error('TASK_TIMEOUT');
          verification = await timeout(descriptor.verify(cloneJson(output, 16384), {
            taskId, goal, step: index, input: cloneJson(step.input, 8192), cancelToken: token
          }), Math.min(config.stepTimeoutMs, verifyRemaining), () => token.cancel('verification-timeout'));
        } catch (error) {
          const code = String(error && error.message || 'VERIFICATION_FAILED').slice(0, 100);
          results.push({ toolId: step.toolId, status: STATUS.UNVERIFIED, errorCode: code });
          await record(journal, { taskId, type: 'step.verification_failed', step: index, toolId: step.toolId, status: STATUS.UNVERIFIED, code, durationMs: Date.now() - stepStarted });
          return { taskId, status: STATUS.UNVERIFIED, errorCode: code, steps: results, durationMs: Date.now() - started };
        }
        const verified = verification === true || Boolean(verification && verification.ok === true);
        if (!verified) {
          const evidence = verification && Array.isArray(verification.evidence) ? cloneJson(verification.evidence, 4096) : [];
          results.push({ toolId: step.toolId, status: STATUS.UNVERIFIED, evidence });
          await record(journal, { taskId, type: 'step.unverified', step: index, toolId: step.toolId, status: STATUS.UNVERIFIED, durationMs: Date.now() - stepStarted });
          return { taskId, status: STATUS.UNVERIFIED, errorCode: 'POST_ACTION_VERIFICATION_FAILED', steps: results, durationMs: Date.now() - started };
        }
        const evidence = verification && Array.isArray(verification.evidence) ? cloneJson(verification.evidence, 4096) : [];
        results.push({ toolId: step.toolId, status: STATUS.OK, output: cloneJson(output, 16384), evidence });
        if (!(await record(journal, { taskId, type: 'step.verified', step: index, toolId: step.toolId, status: STATUS.OK, durationMs: Date.now() - stepStarted }))) {
          results[results.length - 1].status = STATUS.UNVERIFIED;
          return { taskId, status: STATUS.UNVERIFIED, errorCode: 'JOURNAL_UNAVAILABLE', steps: results, durationMs: Date.now() - started };
        }
      }
      if (!(await record(journal, { taskId, type: 'task.completed', status: STATUS.OK, durationMs: Date.now() - started }))) {
        return { taskId, status: STATUS.UNVERIFIED, errorCode: 'JOURNAL_UNAVAILABLE', steps: results, durationMs: Date.now() - started };
      }
      return { taskId, status: STATUS.OK, steps: results, durationMs: Date.now() - started };
    }

    return Object.freeze({
      version: '1.0.0', status: STATUS, registerTool, listTools, run,
      cancelToken: makeToken,
      limits: Object.freeze({ maxSteps: config.maxSteps, stepTimeoutMs: config.stepTimeoutMs, taskTimeoutMs: config.taskTimeoutMs })
    });
  }

  NINO.MiMAgent = Object.freeze({ create, status: STATUS });
})(typeof globalThis !== 'undefined' ? globalThis : this);
