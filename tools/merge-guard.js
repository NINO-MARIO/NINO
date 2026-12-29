#!/usr/bin/env node
// Exact-head merge gate: required evidence blocks; optional publication and diagnostics never do.
'use strict';

const FLUX_SIM = 'Build sim APK and run on emulator';
const FLUX_SIM_VARIANTS = Object.freeze([
  FLUX_SIM + ' (API 34)',
  FLUX_SIM + ' (API 35)',
]);
const SCRIPT_FILTER_REGRESSION = 'Script Filter regression tests';
const TRUSTED_PR_SCRIPT_ADMISSION = 'Trusted-base PR script admission';
const NDS_REQUIRED_CHECKS = Object.freeze([
  'NDS browser suite (chromium)',
  'NDS browser suite (firefox)',
  'NDS browser suite (webkit)',
  'NDS real Rust core browser integration (Chromium)',
  'NDS CodeQL (java-kotlin)',
  'Trivy filesystem security analysis',
]);
const REQUIRED_CHECKS = Object.freeze([
  'house',
  'Terminal Agent browser integration',
  'Static checks and tests',
  'CodeQL (javascript-typescript)',
  SCRIPT_FILTER_REGRESSION,
  TRUSTED_PR_SCRIPT_ADMISSION,
  'Decide what to build',
  // Android local unit tests run as a mandatory step inside the Android APK job.
  'nds-core / Rust cores (native tests + WebAssembly)',
  'Android APK',
]);
const OPTIONAL_CHECKS = new Set(['OTA web bundle']);
const OPTIONAL_CONCLUSIONS = new Set(['success', 'skipped', 'neutral']);

function runTime(run) {
  const value = run && (run.started_at || run.completed_at || run.created_at);
  if (typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function latestRunForName(runs, name, issues) {
  if (runs.length === 1) return runs[0];
  const decorated = runs.map(run => ({ run: run, time: runTime(run), id: Number(run.id) }));
  if (decorated.some(x => x.time === null)) {
    issues.push(name + ': duplicate runs lack timestamps to prove the latest result');
    return null;
  }
  decorated.sort((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    if (Number.isSafeInteger(a.id) && Number.isSafeInteger(b.id) && a.id !== b.id) return a.id - b.id;
    return 0;
  });
  const last = decorated[decorated.length - 1];
  const prior = decorated[decorated.length - 2];
  if (last.time === prior.time && (!Number.isSafeInteger(last.id) || !Number.isSafeInteger(prior.id) || last.id === prior.id)) {
    issues.push(name + ': latest duplicate run ordering is ambiguous');
    return null;
  }
  return last.run;
}

function judge(checkRuns, options) {
  options = options || {};
  const problems = [];
  const pending = [];
  const advisories = [];
  const required = REQUIRED_CHECKS.slice();
  if (options.requireFluxSim === true) required.push.apply(required, FLUX_SIM_VARIANTS);
  // The existing NDS workflow is path-filtered. When any one of its distinctive
  // exact-head checks is present, require the complete browser + real-core matrix.
  const ndsWorkflowObserved = Array.isArray(checkRuns) && checkRuns.some(run =>
    run && NDS_REQUIRED_CHECKS.includes(run.name));
  if (options.requireNdsBrowser === true || ndsWorkflowObserved) required.push.apply(required, NDS_REQUIRED_CHECKS);
  if (!Array.isArray(checkRuns) || checkRuns.length === 0) {
    return { ok: false, problems: ['No check-runs exist for this exact commit'], pending: [], advisories: [], required: required };
  }
  const recognized = new Set(required.concat(Array.from(OPTIONAL_CHECKS)));
  const grouped = new Map();

  checkRuns.forEach(function (run) {
    if (!run || typeof run.name !== 'string' || !run.name.trim()) {
      problems.push('check-run has no verifiable name');
      return;
    }
    if (!grouped.has(run.name)) grouped.set(run.name, []);
    grouped.get(run.name).push(run);
  });

  const latest = new Map();
  grouped.forEach(function (runs, name) {
    if (!recognized.has(name)) return;
    const sink = OPTIONAL_CHECKS.has(name) ? advisories : problems;
    const selected = latestRunForName(runs, name, sink);
    if (selected) latest.set(name, selected);
  });

  required.forEach(function (name) {
    const run = latest.get(name);
    if (!run) {
      if (!problems.some(function (p) { return p.indexOf(name + ':') === 0; })) problems.push(name + ': required check is missing');
      return;
    }
    if (run.status !== 'completed') {
      const message = name + ': latest required check is not complete (' + (run.status || 'unknown') + ')';
      problems.push(message);
      pending.push(message);
    } else if (run.conclusion !== 'success') {
      problems.push(name + ': latest required check must be success (got ' + run.conclusion + ')');
    }
  });

  OPTIONAL_CHECKS.forEach(function (name) {
    const run = latest.get(name);
    if (!run) {
      if (!advisories.some(function (p) { return p.indexOf(name + ':') === 0; })) advisories.push(name + ': optional check is absent');
      return;
    }
    if (run.status !== 'completed') advisories.push(name + ': optional check is still running (' + (run.status || 'unknown') + ')');
    else if (!OPTIONAL_CONCLUSIONS.has(run.conclusion)) advisories.push(name + ': optional check did not pass (' + run.conclusion + ')');
  });

  return { ok: problems.length === 0, problems: problems, required: required, pending: pending, advisories: advisories };
}

function judgeBase(baseRef, allowed) {
  allowed = allowed || 'main';
  if (baseRef === allowed) return { ok: true, problems: [] };
  return { ok: false, problems: ['PR base must be ' + allowed + ', got "' + baseRef + '"'] };
}

function judgePullRequestMetadata(metadata) {
  const problems = [];
  if (!metadata || metadata.state !== 'open') problems.push('PR must be open');
  if (!metadata || metadata.draft !== false) problems.push('PR must be ready, not draft');
  if (!metadata || !Number.isInteger(metadata.changed_files) || metadata.changed_files < 1) problems.push('PR must contain at least one changed file');
  if (!metadata || !Number.isInteger(metadata.behind_by) || metadata.behind_by !== 0) problems.push('PR must include the current base; behind_by must be exactly 0');
  return { ok: problems.length === 0, problems: problems };
}

function judgePullRequest(metadata) {
  const base = judgePullRequestMetadata(metadata);
  const problems = base.problems.slice();
  const sha = /^[0-9a-f]{40}$/i;
  // Validate live mergeability when the caller supplied it; the legacy shell
  // wrapper does not fetch this field, so its absence is reported separately by
  // the operator pre-merge snapshot rather than inferred as true or false.
  if (metadata && Object.prototype.hasOwnProperty.call(metadata, 'mergeable') && metadata.mergeable !== true) {
    problems.push('GitHub did not explicitly confirm that the PR is mergeable');
  }
  if (!metadata || !Number.isInteger(metadata.ahead_by) || metadata.ahead_by < 1) problems.push('PR head must be ahead of current base');
  if (!metadata || typeof metadata.base_sha !== 'string' || !sha.test(metadata.base_sha)) problems.push('current base SHA is missing or invalid');
  if (!metadata || typeof metadata.merge_base_sha !== 'string' || !sha.test(metadata.merge_base_sha) || metadata.merge_base_sha !== metadata.base_sha) {
    problems.push('current base SHA is not the merge base; PR ancestry is not proven');
  }
  return { ok: problems.length === 0, problems: problems };
}

module.exports = {
  REQUIRED_CHECKS: REQUIRED_CHECKS,
  OPTIONAL_CHECKS: OPTIONAL_CHECKS,
  FLUX_SIM: FLUX_SIM,
  FLUX_SIM_VARIANTS: FLUX_SIM_VARIANTS,
  NDS_REQUIRED_CHECKS: NDS_REQUIRED_CHECKS,
  SCRIPT_FILTER_REGRESSION: SCRIPT_FILTER_REGRESSION,
  TRUSTED_PR_SCRIPT_ADMISSION: TRUSTED_PR_SCRIPT_ADMISSION,
  judge: judge,
  judgeBase: judgeBase,
  judgePullRequestMetadata: judgePullRequestMetadata,
  judgePullRequest: judgePullRequest
};

if (require.main === module) {
  const arg = function (name) {
    const prefix = '--' + name + '=';
    const item = process.argv.find(function (x) { return x.indexOf(prefix) === 0; });
    return item ? item.slice(prefix.length) : null;
  };
  const integer = function (name) {
    const value = arg(name);
    return value !== null && /^\d+$/.test(value) ? Number(value) : null;
  };
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', function (chunk) { raw += chunk; });
  process.stdin.on('end', function () {
    let data;
    try { data = JSON.parse(raw); } catch (_) {
      console.log('FAIL  unable to parse check-run JSON');
      process.exit(1);
    }
    const checks = judge(data.check_runs, { requireFluxSim: arg('require-flux-sim') === 'true', requireNdsBrowser: arg('require-nds-browser') === 'true' });
    const baseRef = arg('base');
    const base = baseRef === null ? { ok: false, problems: ['PR base is missing'] } : judgeBase(baseRef);
    const pr = judgePullRequest({
      state: arg('state'),
      ...(arg('mergeable') === null ? {} : { mergeable: arg('mergeable') === 'true' }),
      draft: arg('draft') === 'true' ? true : arg('draft') === 'false' ? false : null,
      changed_files: integer('changed-files'),
      ahead_by: integer('ahead-by'),
      behind_by: integer('behind-by'),
      base_sha: arg('base-sha'),
      merge_base_sha: arg('merge-base-sha')
    });
    if (checks.ok && base.ok && pr.ok) {
      console.log('PASS required checks (' + checks.required.length + ') · optional OTA is advisory · base=main · base is proven ancestor · draft=false · changed_files>0 · ahead_by>0 · behind_by=0');
      process.exit(0);
    }
    checks.problems.concat(base.problems, pr.problems).forEach(function (p) { console.log('FAIL  ' + p); });
    checks.advisories.forEach(function (p) { console.log('ADVISORY  ' + p); });
    process.exit(1);
  });
}
