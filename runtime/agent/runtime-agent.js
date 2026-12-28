'use strict';

// Persistent, single-process task runtime. This module never executes shell commands,
// evaluates task-supplied code, or grants tools. Only locally registered handlers run.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const TYPE_RE = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+){0,7}$/;
const MAX_TASKS = 10000;
const MAX_PAYLOAD_BYTES = 32768;
const MAX_RESULT_BYTES = 32768;
const MAX_STATE_BYTES = 64 * 1024 * 1024;

function nowIso(clock) { return new Date(clock()).toISOString(); }
function jsonBytes(value, max, label) {
  let raw;
  try { raw = JSON.stringify(value); } catch (_) { throw new Error(label + ' must be JSON serializable'); }
  if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > max) throw new Error(label + ' exceeds the size limit');
  return raw;
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function validTimestamp(value) {
  if (typeof value !== 'string') return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}
function hasExactKeys(value, keys) {
  return isObject(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
}
function validStoredTask(task) {
  const keys = [
    'task_id', 'task_type', 'payload', 'idempotency_key', 'state', 'attempts',
    'max_attempts', 'fencing_token', 'created_at', 'updated_at', 'available_at',
    'lease', 'result', 'last_error',
  ];
  if (!hasExactKeys(task, keys) || !ID_RE.test(task.task_id || '') || !TYPE_RE.test(task.task_type || '') ||
      !isObject(task.payload) || !['queued', 'running', 'completed', 'failed'].includes(task.state) ||
      !Number.isInteger(task.attempts) || task.attempts < 0 ||
      !Number.isInteger(task.max_attempts) || task.max_attempts < 1 || task.max_attempts > 5 ||
      task.attempts > task.max_attempts || !Number.isSafeInteger(task.fencing_token) ||
      task.fencing_token < task.attempts || !validTimestamp(task.created_at) ||
      !validTimestamp(task.updated_at) || Date.parse(task.updated_at) < Date.parse(task.created_at) ||
      !validTimestamp(task.available_at) ||
      (task.idempotency_key !== null && (typeof task.idempotency_key !== 'string' || !ID_RE.test(task.idempotency_key))) ||
      (task.last_error !== null && (typeof task.last_error !== 'string' || task.last_error.length > 1000))) return false;
  try {
    jsonBytes(task.payload, MAX_PAYLOAD_BYTES, 'stored task payload');
    jsonBytes(task.result, MAX_RESULT_BYTES, 'stored task result');
  } catch (_) { return false; }
  if (task.state === 'running') {
    if (!hasExactKeys(task.lease, ['owner_id', 'fencing_token', 'heartbeat_at', 'expires_at']) ||
        !ID_RE.test(task.lease.owner_id || '') || task.lease.fencing_token !== task.fencing_token ||
        !validTimestamp(task.lease.heartbeat_at) || !validTimestamp(task.lease.expires_at) ||
        Date.parse(task.lease.expires_at) <= Date.parse(task.lease.heartbeat_at)) return false;
  } else if (task.lease !== null) return false;
  if (task.state !== 'completed' && task.result !== null) return false;
  return true;
}

function createFileStore(options = {}) {
  const statePath = path.resolve(options.statePath || '.nino/runtime/state.json');
  const lockPath = statePath + '.lock';
  const clock = options.clock || Date.now;
  const maxStateBytes = options.maxStateBytes === undefined ? MAX_STATE_BYTES : options.maxStateBytes;
  if (!Number.isInteger(maxStateBytes) || maxStateBytes < 1024 || maxStateBytes > MAX_STATE_BYTES) {
    throw new Error('runtime state size limit must be between 1 KiB and 64 MiB');
  }
  const host = options.host || os.hostname();
  let state = null;
  let lockId = null;
  let opened = false;
  let closing = false;
  let persistenceError = null;
  let persistTail = Promise.resolve();

  function freshState() { return { schema_version: 1, updated_at: nowIso(clock), tasks: [] }; }
  async function readState() {
    try {
      const stat = await fs.promises.stat(statePath);
      if (stat.size > maxStateBytes) throw new Error('runtime state file exceeds its configured size limit');
      const raw = await fs.promises.readFile(statePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!hasExactKeys(parsed, ['schema_version', 'updated_at', 'tasks']) ||
          parsed.schema_version !== 1 || !validTimestamp(parsed.updated_at) ||
          !Array.isArray(parsed.tasks) || parsed.tasks.length > MAX_TASKS) {
        throw new Error('runtime state file has an unsupported or malformed schema');
      }
      const ids = new Set();
      const idempotencyKeys = new Set();
      for (const task of parsed.tasks) {
        if (!validStoredTask(task) || ids.has(task.task_id) ||
            (task.idempotency_key && idempotencyKeys.has(task.idempotency_key))) {
          throw new Error('runtime state file contains malformed or duplicate task records');
        }
        ids.add(task.task_id);
        if (task.idempotency_key) idempotencyKeys.add(task.idempotency_key);
      }
      return parsed;
    } catch (error) {
      if (error.code === 'ENOENT') return freshState();
      throw error;
    }
  }
  async function processAlive(pid) {
    if (!Number.isSafeInteger(pid) || pid < 1) return false;
    try { process.kill(pid, 0); return true; }
    catch (error) { return error.code === 'EPERM'; }
  }
  async function acquireLock() {
    await fs.promises.mkdir(path.dirname(statePath), { recursive: true });
    lockId = crypto.randomUUID();
    const record = { schema_version: 1, lock_id: lockId, pid: process.pid, host, started_at: nowIso(clock) };
    try {
      const handle = await fs.promises.open(lockPath, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(record)); await handle.sync(); }
      finally { await handle.close(); }
      return;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    let existing;
    try { existing = JSON.parse(await fs.promises.readFile(lockPath, 'utf8')); }
    catch (_) { throw new Error('runtime lock exists but cannot be verified; inspect ' + lockPath + ' before recovery'); }
    if (existing.host !== host) throw new Error('runtime is already locked by another host; shared multi-host file storage is unsupported');
    if (await processAlive(existing.pid)) throw new Error('runtime is already active in process ' + existing.pid);
    // A stale lock from a crashed process may be removed only after verifying its host and dead PID.
    await fs.promises.unlink(lockPath);
    const handle = await fs.promises.open(lockPath, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(record)); await handle.sync(); }
    finally { await handle.close(); }
  }
  function persist() {
    const operation = persistTail.then(async () => {
      state.updated_at = nowIso(clock);
      const snapshot = JSON.stringify(state, null, 2);
      if (Buffer.byteLength(snapshot, 'utf8') > maxStateBytes) {
        throw new Error('runtime state exceeds its configured size limit; operator maintenance is required');
      }
      const temp = statePath + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp';
      const handle = await fs.promises.open(temp, 'wx', 0o600);
      try { await handle.writeFile(snapshot); await handle.sync(); }
      finally { await handle.close(); }
      try { await fs.promises.rename(temp, statePath); }
      catch (error) { await fs.promises.unlink(temp).catch(() => {}); throw error; }
    });
    persistTail = operation.catch(error => { persistenceError = error; });
    return operation;
  }
  function requireOpen() {
    if (!opened || closing || !state) throw new Error('runtime store is not open or is closing');
    if (persistenceError) throw new Error('runtime persistence failed; restart is required before accepting more work');
  }
  function ownedTask(taskId, ownerId, fencingToken) {
    const task = state.tasks.find(item => item.task_id === taskId);
    if (!task || task.state !== 'running' || !task.lease ||
        task.lease.owner_id !== ownerId || task.lease.fencing_token !== fencingToken ||
        Date.parse(task.lease.expires_at) <= clock()) {
      throw new Error('task lease is no longer valid for this runtime (expired or stale fencing token)');
    }
    return task;
  }
  async function recoverExpired() {
    requireOpen();
    const now = clock();
    let changed = false;
    for (const task of state.tasks) {
      if (task.state !== 'running' || !task.lease || Date.parse(task.lease.expires_at) > now) continue;
      task.state = task.attempts >= task.max_attempts ? 'failed' : 'queued';
      task.last_error = 'worker lease expired; task recovered after runtime interruption';
      task.available_at = nowIso(clock);
      task.lease = null;
      task.updated_at = nowIso(clock);
      changed = true;
    }
    if (changed) await persist();
    return changed;
  }

  return {
    statePath,
    async open() {
      if (opened) return;
      await acquireLock();
      try { state = await readState(); opened = true; closing = false; persistenceError = null; await persist(); }
      catch (error) {
        try {
          const current = JSON.parse(await fs.promises.readFile(lockPath, 'utf8'));
          if (current.lock_id === lockId) await fs.promises.unlink(lockPath);
        } catch (_) {}
        opened = false;
        closing = false;
        state = null;
        persistenceError = null;
        lockId = null;
        throw error;
      }
    },
    async close() {
      if (!opened) return;
      closing = true;
      // Stop new producers first, then drain every durable write before releasing the process lock.
      await persistTail;
      try {
        const current = JSON.parse(await fs.promises.readFile(lockPath, 'utf8'));
        if (current.lock_id === lockId) await fs.promises.unlink(lockPath);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      opened = false;
      state = null;
      lockId = null;
      closing = false;
    },
    async enqueue(input) {
      requireOpen();
      if (!isObject(input) || !ID_RE.test(input.task_id || '') || !TYPE_RE.test(input.task_type || '')) {
        throw new Error('task_id or task_type is invalid');
      }
      if (!isObject(input.payload)) throw new Error('task payload must be a JSON object');
      jsonBytes(input.payload, MAX_PAYLOAD_BYTES, 'task payload');
      const maxAttempts = input.max_attempts === undefined ? 3 : input.max_attempts;
      if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) throw new Error('max_attempts must be 1–5');
      const idempotencyKey = input.idempotency_key === undefined ? null : input.idempotency_key;
      if (idempotencyKey !== null && (typeof idempotencyKey !== 'string' || !ID_RE.test(idempotencyKey))) {
        throw new Error('idempotency_key is invalid');
      }
      const existing = state.tasks.find(item => item.task_id === input.task_id ||
        (idempotencyKey && item.idempotency_key === idempotencyKey));
      if (existing) {
        if (existing.task_id !== input.task_id && idempotencyKey) return { accepted: false, duplicate: true, task: clone(existing) };
        const same = existing.task_type === input.task_type && JSON.stringify(existing.payload) === JSON.stringify(input.payload);
        if (!same) throw new Error('task_id already exists with different content');
        return { accepted: false, duplicate: true, task: clone(existing) };
      }
      if (state.tasks.length >= MAX_TASKS) throw new Error('runtime task store is full; operator maintenance is required');
      const timestamp = nowIso(clock);
      const task = {
        task_id: input.task_id, task_type: input.task_type, payload: clone(input.payload),
        idempotency_key: idempotencyKey, state: 'queued', attempts: 0, max_attempts: maxAttempts,
        fencing_token: 0, created_at: timestamp, updated_at: timestamp, available_at: timestamp,
        lease: null, result: null, last_error: null,
      };
      state.tasks.push(task);
      await persist();
      return { accepted: true, duplicate: false, task: clone(task) };
    },
    async claimNext(ownerId, leaseMs, allowedTypes) {
      requireOpen();
      if (!ID_RE.test(ownerId || '') || !Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 3600000) {
        throw new Error('owner_id or lease duration is invalid');
      }
      await recoverExpired();
      if (allowedTypes !== undefined && allowedTypes !== null &&
          (!Array.isArray(allowedTypes) || allowedTypes.some(type => !TYPE_RE.test(type)))) {
        throw new Error('allowed task types must be a list of valid task type names');
      }
      const allowed = Array.isArray(allowedTypes) ? new Set(allowedTypes) : null;
      const now = clock();
      const task = state.tasks.find(item => item.state === 'queued' && Date.parse(item.available_at) <= now &&
        (!allowed || allowed.has(item.task_type)));
      if (!task) return null;
      task.state = 'running';
      task.attempts += 1;
      task.fencing_token += 1;
      task.updated_at = nowIso(clock);
      task.lease = {
        owner_id: ownerId, fencing_token: task.fencing_token,
        heartbeat_at: task.updated_at, expires_at: new Date(now + leaseMs).toISOString(),
      };
      await persist();
      return clone(task);
    },
    async heartbeat(taskId, ownerId, fencingToken, leaseMs) {
      requireOpen();
      if (!Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 3600000) {
        throw new Error('lease duration is invalid');
      }
      const task = ownedTask(taskId, ownerId, fencingToken);
      const timestamp = nowIso(clock);
      task.lease.heartbeat_at = timestamp;
      task.lease.expires_at = new Date(clock() + leaseMs).toISOString();
      task.updated_at = timestamp;
      await persist();
      return clone(task.lease);
    },
    async complete(taskId, ownerId, fencingToken, result) {
      requireOpen();
      jsonBytes(result === undefined ? null : result, MAX_RESULT_BYTES, 'task result');
      const task = ownedTask(taskId, ownerId, fencingToken);
      task.state = 'completed'; task.result = result === undefined ? null : clone(result);
      task.lease = null; task.last_error = null; task.updated_at = nowIso(clock);
      await persist();
      return clone(task);
    },
    async fail(taskId, ownerId, fencingToken, error) {
      requireOpen();
      const task = ownedTask(taskId, ownerId, fencingToken);
      const message = String(error && error.message ? error.message : error || 'task failed').slice(0, 1000);
      task.last_error = message; task.lease = null; task.updated_at = nowIso(clock);
      if (task.attempts < task.max_attempts) {
        task.state = 'queued';
        const delay = Math.min(60000, 1000 * (2 ** Math.max(0, task.attempts - 1)));
        task.available_at = new Date(clock() + delay).toISOString();
      } else task.state = 'failed';
      await persist();
      return clone(task);
    },
    async getTask(taskId) {
      requireOpen();
      const task = state.tasks.find(item => item.task_id === taskId);
      return task ? clone(task) : null;
    },
    async snapshot() { requireOpen(); return clone(state); },
    recoverExpired,
  };
}

function createRuntimeAgent(options = {}) {
  const store = options.store;
  const handlers = options.handlers || {};
  const agentId = options.agentId || 'nino-runtime-core';
  const pollMs = options.pollMs === undefined ? 1000 : options.pollMs;
  const leaseMs = options.leaseMs === undefined ? 30000 : options.leaseMs;
  const taskTimeoutMs = options.taskTimeoutMs === undefined ? 20000 : options.taskTimeoutMs;
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
  if (!store || typeof store.open !== 'function' || typeof store.claimNext !== 'function') throw new Error('a compatible persistent task store is required');
  if (!ID_RE.test(agentId) || !Number.isInteger(pollMs) || pollMs < 100 || pollMs > 60000 ||
      !Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 3600000 ||
      !Number.isInteger(taskTimeoutMs) || taskTimeoutMs < 100 || taskTimeoutMs > leaseMs * 10) {
    throw new Error('runtime configuration is invalid');
  }
  const handlerTypes = Object.keys(handlers);
  if (handlerTypes.some(type => !TYPE_RE.test(type) || typeof handlers[type] !== 'function')) {
    throw new Error('handlers must map safe task type names to functions');
  }
  const workerCount = options.workerCount === undefined ? 1 : options.workerCount;
  if (!Number.isInteger(workerCount) || workerCount < 1 || workerCount > 8 || agentId.length > 120) {
    throw new Error('runtime worker count or agent identity is invalid');
  }
  const workerIds = Array.from({ length: workerCount }, (_, index) =>
    workerCount === 1 ? agentId : agentId + '-w' + (index + 1));
  let running = false, loopPromises = [], activeControllers = new Map();
  function emit(type, details, workerId) {
    try { onEvent({ type, at: new Date().toISOString(), agent_id: agentId, worker_id: workerId || null, details: details || {} }); }
    catch (_) { /* observability callbacks cannot crash the worker */ }
  }
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function tick(workerId) {
    const ownerId = workerId || agentId;
    const task = await store.claimNext(ownerId, leaseMs, handlerTypes);
    if (!task) return false;
    if (!running) {
      await store.fail(task.task_id, ownerId, task.fencing_token, new Error('runtime stopped before handler start'));
      return true;
    }
    const handler = handlers[task.task_type];
    const controller = new AbortController();
    activeControllers.set(ownerId, controller);
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('task execution timed out'));
    }, taskTimeoutMs);
    let heartbeatInFlight = false;
    const heartbeat = setInterval(() => {
      if (heartbeatInFlight || controller.signal.aborted) return;
      heartbeatInFlight = true;
      store.heartbeat(task.task_id, ownerId, task.fencing_token, leaseMs)
        .catch(error => controller.abort(error))
        .finally(() => { heartbeatInFlight = false; });
    }, Math.max(100, Math.floor(leaseMs / 3)));
    emit('task.started', { task_id: task.task_id, task_type: task.task_type, attempt: task.attempts }, ownerId);
    try {
      const result = await Promise.race([
        Promise.resolve().then(() => handler(clone(task.payload), {
          task: clone(task), signal: controller.signal,
          heartbeat: () => store.heartbeat(task.task_id, ownerId, task.fencing_token, leaseMs),
        })),
        new Promise((_, reject) => controller.signal.addEventListener('abort', () =>
          reject(controller.signal.reason || new Error('task aborted')), { once: true })),
      ]);
      if (controller.signal.aborted) throw controller.signal.reason || new Error('task aborted');
      await store.complete(task.task_id, ownerId, task.fencing_token, result);
      emit('task.completed', { task_id: task.task_id, attempt: task.attempts }, ownerId);
    } catch (error) {
      try {
        const updated = await store.fail(task.task_id, ownerId, task.fencing_token, error);
        emit('task.failed_attempt', { task_id: task.task_id, state: updated.state, attempt: task.attempts, timed_out: timedOut }, ownerId);
      } catch (leaseError) {
        emit('task.lease_lost', { task_id: task.task_id, reason: String(leaseError.message || leaseError).slice(0, 300) }, ownerId);
      }
    } finally {
      clearTimeout(timeout); clearInterval(heartbeat);
      if (activeControllers.get(ownerId) === controller) activeControllers.delete(ownerId);
    }
    return true;
  }
  async function loop(workerId) {
    while (running) {
      const worked = await tick(workerId);
      if (!worked && running) await sleep(pollMs);
    }
  }
  return {
    async start() {
      if (running) return { started: false, reason: 'already_running' };
      await store.open();
      try { await store.recoverExpired(); }
      catch (error) { await store.close().catch(() => {}); throw error; }
      running = true;
      loopPromises = workerIds.map(workerId => loop(workerId).catch(error => {
        emit('runtime.worker_loop_failed', { reason: String(error.message || error).slice(0, 500) }, workerId);
        running = false;
      }));
      emit('runtime.started', { supported_task_types: handlerTypes, state_path: store.statePath || null, worker_count: workerCount, worker_ids: workerIds });
      return { started: true, worker_count: workerCount };
    },
    async stop() {
      if (!running && loopPromises.length === 0) return { stopped: true };
      running = false;
      for (const controller of activeControllers.values()) controller.abort(new Error('runtime is shutting down'));
      if (loopPromises.length) await Promise.all(loopPromises);
      loopPromises = [];
      await store.close();
      emit('runtime.stopped', { worker_count: workerCount });
      return { stopped: true };
    },
    async tick() { if (!running) throw new Error('runtime is not running'); return tick(workerIds[0]); },
    status() {
      return {
        state: running ? (activeControllers.size ? 'busy' : 'idle') : 'offline',
        agent_id: agentId, worker_count: workerCount, active_workers: activeControllers.size,
        worker_ids: workerIds, supported_task_types: handlerTypes,
      };
    },
  };
}

module.exports = { createFileStore, createRuntimeAgent };
