'use strict';
function safeError(error) {
  return String(error && (error.message || error) || 'unknown error').replace(/[\r\n\t\u0000-\u001f\u007f]+/g, ' ').slice(0, 300);
}
function createRepairSupervisor(options = {}) {
  const agent = options.agent, store = options.store, clock = options.clock || Date.now;
  const setTimer = options.setInterval || setInterval, clearTimer = options.clearInterval || clearInterval;
  const intervalMs = options.intervalMs === undefined ? 15000 : options.intervalMs;
  const restartWindowMs = options.restartWindowMs === undefined ? 300000 : options.restartWindowMs;
  const maxRestarts = options.maxRestarts === undefined ? 3 : options.maxRestarts;
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
  if (!agent || typeof agent.status !== 'function' || typeof agent.start !== 'function' || typeof agent.stop !== 'function' ||
      !store || typeof store.recoverExpired !== 'function' ||
      (typeof store.stats !== 'function' && typeof store.snapshot !== 'function')) {
    throw new Error('repair supervisor requires a compatible runtime agent and store');
  }
  if (!Number.isInteger(intervalMs) || intervalMs < 1000 || intervalMs > 300000 ||
      !Number.isInteger(restartWindowMs) || restartWindowMs < intervalMs ||
      !Number.isInteger(maxRestarts) || maxRestarts < 0 || maxRestarts > 10) throw new Error('repair supervisor limits are invalid');
  let timer = null, stopped = true, inFlight = null, restartTimes = [];
  function emit(type, details = {}) { try { onEvent({ type, at: new Date(clock()).toISOString(), details }); } catch (_) {} }
  async function repairOnce() {
    if (stopped) return { ok: false, reason: 'supervisor_stopped' };
    if (inFlight) return inFlight;
    inFlight = (async () => {
      const report = { ok: true, recovered_expired_leases: false, restarted: false, queue: null };
      try {
        report.recovered_expired_leases = await store.recoverExpired();
        if (report.recovered_expired_leases) emit('runtime.repair.leases_recovered');
        if (typeof store.stats === 'function') {
          const stats = await store.stats();
          report.queue = { queued: stats.queued, running: stats.running, completed: stats.completed, failed: stats.failed };
        } else {
          const snapshot = await store.snapshot();
          const counts = { queued: 0, running: 0, completed: 0, failed: 0 };
          for (const task of snapshot.tasks) if (Object.prototype.hasOwnProperty.call(counts, task.state)) counts[task.state] += 1;
          report.queue = counts;
        }
        if (agent.status().state === 'offline') {
          const now = clock();
          restartTimes = restartTimes.filter(at => now - at < restartWindowMs);
          if (restartTimes.length >= maxRestarts) {
            report.ok = false; report.reason = 'restart_budget_exhausted';
            emit('runtime.repair.restart_budget_exhausted', { attempts: restartTimes.length, window_ms: restartWindowMs });
            return report;
          }
          restartTimes.push(now);
          emit('runtime.repair.restart_started', { attempt: restartTimes.length, max_restarts: maxRestarts });
          await agent.stop();
          const started = await agent.start();
          if (!started || started.started !== true) throw new Error('runtime agent restart did not start');
          report.restarted = true;
          emit('runtime.repair.restart_completed', { attempt: restartTimes.length });
        }
        emit('runtime.repair.check_completed', { queue: report.queue, recovered_expired_leases: report.recovered_expired_leases, restarted: report.restarted });
        return report;
      } catch (error) {
        report.ok = false; report.reason = safeError(error);
        emit('runtime.repair.failed', { reason: report.reason });
        return report;
      } finally { inFlight = null; }
    })();
    return inFlight;
  }
  return {
    start() {
      if (!stopped) return { started: false, reason: 'already_running' };
      stopped = false; timer = setTimer(() => { repairOnce().catch(() => {}); }, intervalMs);
      if (timer && typeof timer.unref === 'function') timer.unref();
      emit('runtime.repair.supervisor_started', { interval_ms: intervalMs, max_restarts: maxRestarts, restart_window_ms: restartWindowMs });
      return { started: true };
    },
    async stop() {
      if (stopped) return { stopped: true };
      stopped = true; if (timer) clearTimer(timer); timer = null;
      if (inFlight) await inFlight;
      emit('runtime.repair.supervisor_stopped'); return { stopped: true };
    },
    check: repairOnce,
    status() { return { running: !stopped, interval_ms: intervalMs, restart_attempts_in_window: restartTimes.length, max_restarts: maxRestarts }; },
  };
}
module.exports = { createRepairSupervisor };
