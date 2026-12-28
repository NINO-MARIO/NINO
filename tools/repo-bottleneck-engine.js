'use strict';

const { planRepositoryTopology } = require('./repo-conveyor-topology');

// Evidence-first bottleneck analysis for the NINO engineering conveyor.
// Pure and advisory: it never calls GitHub, retries jobs, edits refs, or changes permissions.
const DEFAULTS = Object.freeze({
  queueWaitMs: 120000,
  queuedStaleMs: 600000,
  slowJobMs: 300000,
  staleEvidenceMs: 900000,
  maxAutomaticRetries: 1,
});
const HARD_GATE_STATES = new Set(['failed', 'failure', 'cancelled', 'timed_out', 'blocked', 'security_blocked']);

function fail(message) { throw new TypeError(message); }
function list(value, label) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(label + ' must be an array');
  return value;
}
function dateMs(value, label, optional) {
  if (value == null && optional) return null;
  const n = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(n) || n < 0) fail(label + ' must be a valid timestamp');
  return n;
}
function text(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' must be a non-empty string');
  return value.trim();
}
function issue(id, kind, severity, evidence, recommendation, autonomy) {
  return { id, kind, severity, evidence, recommendation, autonomy };
}

function analyzeBottlenecks(snapshot, options = {}) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) fail('snapshot is required');
  const now = dateMs(options.now == null ? Date.now() : options.now, 'now', false);
  const thresholds = { ...DEFAULTS, ...(options.thresholds || {}) };
  for (const key of Object.keys(DEFAULTS)) {
    if (!Number.isSafeInteger(thresholds[key]) || thresholds[key] < 0) fail('threshold ' + key + ' must be a non-negative integer');
  }
  const findings = [];
  const runs = list(snapshot.workflowRuns, 'workflowRuns');
  const prs = list(snapshot.pullRequests, 'pullRequests');
  const tasks = list(snapshot.tasks, 'tasks');
  const capacity = list(snapshot.capacity, 'capacity');

  for (const run of runs) {
    if (!run || typeof run !== 'object') fail('workflow run entries must be objects');
    const runId = text(String(run.id == null ? '' : run.id), 'workflow run id');
    const created = dateMs(run.createdAt, 'workflow run createdAt', false);
    const started = dateMs(run.startedAt, 'workflow run startedAt', true);
    const updated = dateMs(run.updatedAt, 'workflow run updatedAt', true);
    const status = text(run.status || 'unknown', 'workflow run status').toLowerCase();
    if (!started && ['queued', 'pending', 'requested', 'waiting'].includes(status)) {
      const age = Math.max(0, now - created);
      if (age >= thresholds.queuedStaleMs) findings.push(issue(
        'queued:' + runId, 'ci_queue_stall', 'high',
        { runId, status, createdAt: created, ageMs: age, headSha: run.headSha || null },
        'Inspect runner availability and workflow concurrency; continue independent work while this run waits.',
        'auto_continue_independent_work'
      ));
    } else if (started) {
      const wait = Math.max(0, started - created);
      if (wait >= thresholds.queueWaitMs) findings.push(issue(
        'queue:' + runId, 'ci_queue_latency', wait >= thresholds.queuedStaleMs ? 'high' : 'medium',
        { runId, queueWaitMs: wait, createdAt: created, startedAt: started, headSha: run.headSha || null },
        'Measure runner queue pressure and workflow/job concurrency before changing runner capacity.',
        'auto_continue_independent_work'
      ));
    }

    for (const job of list(run.jobs, 'workflow run jobs')) {
      if (!job || typeof job !== 'object') fail('workflow job entries must be objects');
      const jobId = text(String(job.id == null ? '' : job.id), 'workflow job id');
      const jobStatus = String(job.status || '').toLowerCase();
      const jobStarted = dateMs(job.startedAt, 'job startedAt', true);
      const completed = dateMs(job.completedAt, 'job completedAt', true);
      if (jobStarted && completed && completed >= jobStarted) {
        const duration = completed - jobStarted;
        if (duration >= thresholds.slowJobMs) findings.push(issue(
          'slow-job:' + runId + ':' + jobId, 'slow_ci_job', duration >= thresholds.slowJobMs * 3 ? 'high' : 'medium',
          { runId, jobId, name: job.name || null, durationMs: duration, headSha: run.headSha || null },
          'Profile the slow step and compare recent runs; optimize only the measured hotspot.',
          'prepare_evidence_backed_optimization'
        ));
      } else if (['queued', 'pending', 'waiting'].includes(jobStatus) && job.createdAt) {
        const jobAge = Math.max(0, now - dateMs(job.createdAt, 'job createdAt', false));
        if (jobAge >= thresholds.queuedStaleMs) findings.push(issue(
          'queued-job:' + runId + ':' + jobId, 'ci_job_queue_stall', 'high',
          { runId, jobId, name: job.name || null, ageMs: jobAge, headSha: run.headSha || null },
          'Check runner pool and dependency scheduling; do not bypass required checks.',
          'auto_continue_independent_work'
        ));
      }
    }
  }

  const history = list(snapshot.jobHistory, 'jobHistory');
  const grouped = new Map();
  for (const record of history) {
    if (!record || typeof record !== 'object') fail('job history entries must be objects');
    const key = [record.workflow, record.job, record.headSha].join('::');
    if (!record.workflow || !record.job || !record.headSha) continue;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(record);
  }
  for (const [key, records] of grouped) {
    const failed = records.some(x => HARD_GATE_STATES.has(String(x.conclusion || '').toLowerCase()));
    const passed = records.some(x => String(x.conclusion || '').toLowerCase() === 'success');
    if (failed && passed) findings.push(issue(
      'flaky:' + key, 'possible_flaky_ci', 'medium',
      { workflow: records[0].workflow, job: records[0].job, headSha: records[0].headSha, attempts: records.length,
        conclusions: records.map(x => String(x.conclusion || 'unknown')) },
      'Compare failed and successful attempts on the same SHA; isolate the nondeterministic cause before considering a narrowly scoped retry.',
      'diagnose_flake_no_automatic_retry'
    ));
  }

  for (const pr of prs) {
    if (!pr || typeof pr !== 'object') fail('pull request entries must be objects');
    const id = text(String(pr.id == null ? '' : pr.id), 'pull request id');
    const state = String(pr.state || 'unknown').toLowerCase();
    if (pr.headSha && pr.evidenceHeadSha && pr.headSha !== pr.evidenceHeadSha) findings.push(issue(
      'stale-pr-evidence:' + id, 'stale_pr_evidence', 'high',
      { prId: id, headSha: pr.headSha, evidenceHeadSha: pr.evidenceHeadSha },
      'Refresh checks, review, diff and admission evidence for the current exact head SHA.',
      'refresh_evidence_only'
    ));
    const parents = list(pr.dependencies, 'PR dependencies');
    const unresolved = parents.filter(parent => !parent || parent.state !== 'merged_and_verified');
    if (unresolved.length && ['open', 'draft'].includes(state)) findings.push(issue(
      'dependency:' + id, 'dependency_wait', 'medium',
      { prId: id, dependencies: unresolved.map(parent => parent && parent.id || 'unknown') },
      'Keep this PR waiting and advance independent lanes; do not retarget or merge around an unverified parent.',
      'auto_continue_independent_work'
    ));
    const checks = list(pr.checks, 'PR checks');
    if (checks.some(check => check && HARD_GATE_STATES.has(String(check.conclusion || check.status || '').toLowerCase()))) {
      findings.push(issue(
        'hard-gate:' + id, 'hard_gate_failure', 'critical',
        { prId: id, headSha: pr.headSha || null, checks: checks.filter(check => check && HARD_GATE_STATES.has(String(check.conclusion || check.status || '').toLowerCase())).map(check => check.name || check.id || 'unnamed') },
        'Stop promotion. Diagnose and repair the failed gate, then rerun exact-head verification.',
        'stop_no_bypass'
      ));
    }
  }

  for (const task of tasks) {
    if (!task || typeof task !== 'object') fail('task entries must be objects');
    const id = text(String(task.id == null ? '' : task.id), 'task id');
    if (task.state === 'blocked' && task.blockerClass === 'engineering' && task.independentReady === true) findings.push(issue(
      'blocked-lane:' + id, 'recoverable_engineering_block', 'medium',
      { taskId: id, blocker: task.blocker || 'unspecified', independentReady: true },
      'Route around the blocked lane by selecting an independent task with disjoint paths and verified dependencies.',
      'auto_schedule_independent_lane'
    ));
    if (task.state === 'blocked' && ['security', 'identity', 'owner_authorization', 'protected_path', 'destructive'].includes(task.blockerClass)) findings.push(issue(
      'protected-block:' + id, 'protected_boundary', 'critical',
      { taskId: id, blockerClass: task.blockerClass, blocker: task.blocker || null },
      'Keep the boundary closed and report the missing authorization or security evidence.',
      'stop_no_bypass'
    ));
  }

  for (const item of capacity) {
    if (!item || typeof item !== 'object') fail('capacity entries must be objects');
    const name = text(item.name, 'capacity name');
    if (!Number.isFinite(item.used) || !Number.isFinite(item.limit) || item.limit <= 0 || item.used < 0) fail('capacity used/limit is invalid');
    const ratio = item.used / item.limit;
    if (ratio >= 0.9) findings.push(issue(
      'capacity:' + name, 'capacity_pressure', ratio >= 1 ? 'critical' : 'high',
      { name, used: item.used, limit: item.limit, utilization: ratio },
      'Apply backpressure, reduce duplicate work, or wait for capacity to recover; do not amplify retries.',
      'auto_backpressure'
    ));
  }

  const rank = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => rank[a.severity] - rank[b.severity] || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  return {
    schemaVersion: 1,
    observedAt: now,
    status: findings.some(x => x.severity === 'critical') ? 'critical' : findings.length ? 'degraded' : 'healthy',
    findings,
    summary: {
      total: findings.length,
      critical: findings.filter(x => x.severity === 'critical').length,
      high: findings.filter(x => x.severity === 'high').length,
      medium: findings.filter(x => x.severity === 'medium').length,
    },
    mutationPerformed: false,
    authorityNote: 'Findings are advisory. This engine cannot grant permissions, waive reviews, bypass checks, change protected refs, or authorize destructive/security-sensitive actions.',
  };
}

function planAutonomousRecovery(finding, context = {}) {
  if (!finding || typeof finding !== 'object') fail('finding is required');
  const allowed = new Set([
    'auto_continue_independent_work', 'auto_schedule_independent_lane',
    'refresh_evidence_only', 'prepare_evidence_backed_optimization',
    'diagnose_flake_no_automatic_retry', 'auto_backpressure',
  ]);
  const action = finding.autonomy;
  if (action === 'stop_no_bypass' || !allowed.has(action)) {
    return { decision: 'stop', allowed: false, reason: 'hard trust/security/authorization boundary; no autonomous bypass', mutationPerformed: false };
  }
  const independentAction = ['auto_continue_independent_work', 'auto_schedule_independent_lane'].includes(action);
  if (independentAction && context.independentLane !== true) {
    return { decision: 'need_independent_lane_evidence', allowed: false, reason: 'independent lane evidence is required', mutationPerformed: false };
  }
  if (independentAction && context.pathsVerified !== true) {
    return { decision: 'need_path_evidence', allowed: false, reason: 'disjoint paths, path ownership and dependency evidence are required', mutationPerformed: false };
  }
  if (action === 'refresh_evidence_only' && context.currentHeadSha !== context.evidenceHeadSha) {
    return { decision: 'refresh_required', allowed: true, reason: 'stale evidence may be refreshed; stale checks cannot be reused', mutationPerformed: false };
  }
  return { decision: 'continue_within_existing_policy', allowed: true, action, mutationPerformed: false };
}

function evaluateRetryCandidate(input, options = {}) {
  if (!input || typeof input !== 'object') fail('retry evidence is required');
  const maxRetries = options.maxRetries == null ? DEFAULTS.maxAutomaticRetries : options.maxRetries;
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0 || maxRetries > DEFAULTS.maxAutomaticRetries) fail('maxRetries exceeds the bounded retry policy');
  if (!Number.isSafeInteger(input.attempts) || input.attempts < 0) fail('attempts must be a non-negative integer');
  const retryable = new Set(['runner_unavailable', 'network_transient', 'dependency_download_transient']);
  const blockers = [];
  if (!retryable.has(input.failureClass)) blockers.push('failure class is not an approved transient infrastructure failure');
  if (input.attempts >= maxRetries) blockers.push('retry budget is exhausted');
  if (input.sameHeadSha !== true) blockers.push('failure evidence does not match the current exact head SHA');
  if (input.idempotent !== true) blockers.push('operation is not proven idempotent');
  if (input.hardGate !== false) blockers.push('hard-gate state must be explicitly false before retry consideration');
  if (input.securityRelated !== false) blockers.push('security-related state must be explicitly false before retry consideration');
  return {
    decision: blockers.length ? 'blocked' : 'retry_once_candidate',
    allowed: blockers.length === 0,
    retryNumber: blockers.length ? null : input.attempts + 1,
    blockers,
    mutationPerformed: false,
    note: 'Candidate only: a trusted runner adapter must still verify current run/job identity and invoke the existing GitHub retry permission boundary.',
  };
}

function planRecovery(report, workItems) {
  if (!report || !Array.isArray(report.findings)) fail('a bottleneck report is required');
  if (!Array.isArray(workItems) || workItems.length === 0) fail('workItems must be a non-empty array');
  const topology = planRepositoryTopology(workItems.map(item => ({
    id: item.id,
    paths: item.paths,
    dependsOn: item.dependsOn || [],
    concernKey: item.concernKey,
    foldable: item.foldable === true,
  })));
  const byId = new Map(workItems.map(item => [item.id, item]));
  const cycleOrMissing = new Set(topology.blockedItems);
  const runnable = [], waiting = [], blocked = [];
  for (const item of workItems) {
    const id = item.id;
    if (cycleOrMissing.has(id)) {
      blocked.push({ id, reason: 'dependency graph contains a missing parent or cycle' });
      continue;
    }
    if (item.state === 'blocked' || ['security', 'identity', 'owner_authorization', 'protected_path', 'destructive'].includes(item.blockerClass)) {
      blocked.push({ id, reason: item.blockerClass || item.blocker || 'task is blocked' });
      continue;
    }
    const unresolved = (item.dependsOn || []).filter(parentId => {
      const parent = byId.get(parentId);
      return !parent || !['completed', 'merged_and_verified'].includes(parent.state);
    });
    if (unresolved.length) {
      waiting.push({ id, reason: 'prerequisite work is not completed', dependencies: unresolved });
      continue;
    }
    const placement = topology.placements.find(entry => entry.id === id);
    if (item.state === 'ready' && placement && placement.strategy !== 'serialize') runnable.push(id);
    else if (item.state === 'ready') waiting.push({ id, reason: 'shared-path lease/order is required before writing' });
    else waiting.push({ id, reason: 'task is not ready' });
  }
  const hardStops = report.findings.filter(finding => finding.autonomy === 'stop_no_bypass').map(finding => ({
    id: finding.id, kind: finding.kind, severity: finding.severity,
  }));
  return {
    runnable: runnable.sort(),
    waiting: waiting.sort((a, b) => a.id.localeCompare(b.id)),
    blocked: blocked.sort((a, b) => a.id.localeCompare(b.id)),
    hardStops,
    topology: { ok: topology.ok, collisions: topology.collisions, cycleNodes: topology.cycleNodes, missingDependencies: topology.missingDependencies },
    mutationPerformed: false,
    note: 'This plan routes around engineering delays only. It does not clear a task blocker, satisfy a dependency, acquire a lease, or authorize an action.',
  };
}

module.exports = { analyzeBottlenecks, planAutonomousRecovery, evaluateRetryCandidate, planRecovery, DEFAULTS };
