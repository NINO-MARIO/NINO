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

const EVENT_SCOPED_REQUIRED_CHECKS = new Set([
  // house-notify runs both pull_request and pull_request_target. The latter
  // intentionally skips these two jobs, so its skipped check-runs must not
  // shadow the actual PR-event test results.
  'house',
  'Terminal Agent browser integration'
]);

function filterEventScopedCheckRuns(checkRuns, fetchRunEvent) {
  if (!Array.isArray(checkRuns)) throw new Error('check-runs must be an array');
  const eventCache = new Map();
  return checkRuns.filter(run => {
    if (!run || !EVENT_SCOPED_REQUIRED_CHECKS.has(run.name)) return true;
    const marker = '/actions/runs/';
    const position = typeof run.details_url === 'string' ? run.details_url.indexOf(marker) : -1;
    const runId = position < 0 ? '' : run.details_url.slice(position + marker.length).split('/')[0];
    if (!/^\d+$/.test(runId)) throw new Error(run.name + ': cannot identify the workflow run for event scoping');
    if (!eventCache.has(runId)) {
      if (typeof fetchRunEvent !== 'function') {
        throw new Error(run.name + ': workflow event lookup is required to disambiguate duplicate check-runs');
      }
      const event = fetchRunEvent(runId);
      if (typeof event !== 'string' || !event) {
        throw new Error(run.name + ': workflow run event is missing or malformed');
      }
      eventCache.set(runId, event);
    }
    const event = eventCache.get(runId);
    if (event === 'pull_request') return true;
    if (event === 'pull_request_target') return false;
    throw new Error(run.name + ': unexpected workflow event "' + event + '"');
  });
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
    if (name === 'Android APK' && run.status === 'completed' && run.conclusion === 'skipped') {
      // The Android workflow deliberately skips the APK job when its trusted
      // build planner says apk=false. Accept that skip only after both planner
      // and shared static-check jobs have completed successfully.
      const planner = latest.get('Decide what to build');
      const staticChecks = latest.get('Static checks and tests');
      const prerequisites = [planner, staticChecks];
      if (prerequisites.some(item => item && item.status === 'completed' && item.conclusion !== 'success')) {
        problems.push('Android APK: skipped although build planner and static checks did not both succeed');
      } else if (prerequisites.some(item => !item || item.status !== 'completed')) {
        const message = 'Android APK: latest required check is not complete (skipped pending successful build planner and static checks)';
        problems.push(message);
        pending.push(message);
      } else {
        advisories.push('Android APK: intentionally skipped by successful build planner; static checks and build plan passed');
      }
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
  // When supplied, require explicit live GitHub mergeability. The trusted shell
  // guard and Actions waiter fetch and recheck this value before reporting PASS.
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


const DEFAULT_WAIT_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_POLL_INTERVAL_MS = 30 * 1000;
const COMMIT_SHA_PATTERN = /^[0-9a-f]{40}$/i;

function isRetryableCheckAssessment(assessment) {
  if (!assessment || assessment.ok !== false || !Array.isArray(assessment.problems) || assessment.problems.length === 0) return false;
  return assessment.problems.every(problem =>
    problem === 'No check-runs exist for this exact commit' ||
    /: required check is missing$/.test(problem) ||
    /: latest required check is not complete \(/.test(problem)
  );
}

async function waitForRequiredChecks(options) {
  options = options || {};
  if (typeof options.fetchPullRequest !== 'function' || typeof options.fetchCheckRuns !== 'function') {
    throw new Error('fetchPullRequest and fetchCheckRuns adapters are required');
  }
  const expectedHeadSha = options.expectedHeadSha;
  if (typeof expectedHeadSha !== 'string' || !COMMIT_SHA_PATTERN.test(expectedHeadSha)) {
    throw new Error('A valid expected PR head SHA is required');
  }
  const timeoutMs = options.timeoutMs === undefined ? DEFAULT_WAIT_TIMEOUT_MS : options.timeoutMs;
  const pollIntervalMs = options.pollIntervalMs === undefined ? DEFAULT_POLL_INTERVAL_MS : options.pollIntervalMs;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) throw new Error('timeoutMs must be a positive integer');
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 1) throw new Error('pollIntervalMs must be a positive integer');
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const sleep = typeof options.sleep === 'function'
    ? options.sleep
    : ms => new Promise(resolve => setTimeout(resolve, ms));
  const deadline = now() + timeoutMs;
  let attempts = 0;

  while (true) {
    attempts += 1;
    const pr = await options.fetchPullRequest();
    if (!pr || pr.state !== 'open') throw new Error('PR must remain open while Merge Guard runs');
    if (pr.draft !== false) throw new Error('PR must be ready and not draft');
    if (!pr.base || pr.base.ref !== 'main') throw new Error('PR base must be main');
    if (!pr.head || pr.head.sha !== expectedHeadSha) throw new Error('PR head changed during Merge Guard wait; a fresh synchronize run is required');
    if (pr.mergeable === false) throw new Error('GitHub reports that the PR is not mergeable');

    const rawCheckRuns = await options.fetchCheckRuns(expectedHeadSha);
    if (!Array.isArray(rawCheckRuns)) throw new Error('Exact-head check-run adapter returned malformed data');
    const checkRuns = options.fetchRunEvent
      ? filterEventScopedCheckRuns(rawCheckRuns, options.fetchRunEvent)
      : rawCheckRuns;
    const assessment = judge(checkRuns, options.judgeOptions);
    if (assessment.ok && pr.mergeable === true) {
      return { ok: true, headSha: expectedHeadSha, requiredChecks: assessment.required.length, attempts: attempts, advisories: assessment.advisories };
    }
    const waitable = isRetryableCheckAssessment(assessment) || (assessment.ok && pr.mergeable == null);
    if (!waitable) {
      const details = assessment.problems.length ? assessment.problems.join('; ') : 'GitHub mergeability is still unknown';
      throw new Error('Merge Guard cannot wait past a failed or ambiguous gate: ' + details);
    }
    const remaining = deadline - now();
    if (remaining <= 0) {
      throw new Error('Timed out waiting for exact-head required checks and GitHub mergeability: ' +
        (assessment.problems.length ? assessment.problems.join('; ') : 'mergeable is not true'));
    }
    if (typeof options.onPoll === 'function') options.onPoll({ attempts: attempts, remainingMs: remaining, assessment: assessment, mergeable: pr.mergeable });
    await sleep(Math.min(pollIntervalMs, remaining));
  }
}

async function runWaitForChecksCli() {
  const repo = process.env.REPO || process.env.GITHUB_REPOSITORY || '';
  const prRaw = process.env.PR_NUMBER || '';
  const expectedHeadSha = process.env.PR_HEAD_SHA || '';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('REPO must be an owner/name repository');
  if (!/^\d+$/.test(prRaw) || Number(prRaw) < 1) throw new Error('PR_NUMBER must be a positive integer');
  if (!COMMIT_SHA_PATTERN.test(expectedHeadSha)) throw new Error('PR_HEAD_SHA must be a full commit SHA');
  const timeoutMs = process.env.MERGE_GUARD_WAIT_TIMEOUT_MS === undefined ? DEFAULT_WAIT_TIMEOUT_MS : Number(process.env.MERGE_GUARD_WAIT_TIMEOUT_MS);
  const pollIntervalMs = process.env.MERGE_GUARD_POLL_INTERVAL_MS === undefined ? DEFAULT_POLL_INTERVAL_MS : Number(process.env.MERGE_GUARD_POLL_INTERVAL_MS);
  const { execFileSync } = require('child_process');
  const prNumber = Number(prRaw);
  const fetchPullRequest = () => JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/pulls/' + prNumber], { encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 }));
  const runEventCache = new Map();
  const fetchRunEvent = runId => {
    if (!runEventCache.has(runId)) {
      const event = execFileSync('gh', ['api', 'repos/' + repo + '/actions/runs/' + runId, '--jq', '.event'], { encoding: 'utf8', maxBuffer: 1024 * 1024 }).trim();
      runEventCache.set(runId, event);
    }
    return runEventCache.get(runId);
  };
  const fetchCheckRuns = sha => {
    const raw = execFileSync('gh', ['api', '--paginate', '--slurp', 'repos/' + repo + '/commits/' + sha + '/check-runs?per_page=100'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    const pages = JSON.parse(raw);
    if (!Array.isArray(pages) || pages.some(page => !page || !Array.isArray(page.check_runs))) throw new Error('GitHub returned malformed exact-head check-run pages');
    return pages.flatMap(page => page.check_runs);
  };
  const result = await waitForRequiredChecks({
    expectedHeadSha: expectedHeadSha,
    timeoutMs: timeoutMs,
    pollIntervalMs: pollIntervalMs,
    fetchPullRequest: fetchPullRequest,
    fetchCheckRuns: fetchCheckRuns,
    fetchRunEvent: fetchRunEvent,
    onPoll: state => console.log('WAIT  exact-head required checks/mergeability pending; attempt=' + state.attempts + ' remaining_ms=' + state.remainingMs)
  });
  console.log('PASS  required exact-head checks completed (' + result.requiredChecks + '); GitHub mergeable=true; head=' + result.headSha + '; attempts=' + result.attempts);
}

module.exports = {
  REQUIRED_CHECKS: REQUIRED_CHECKS,
  OPTIONAL_CHECKS: OPTIONAL_CHECKS,
  FLUX_SIM: FLUX_SIM,
  FLUX_SIM_VARIANTS: FLUX_SIM_VARIANTS,
  NDS_REQUIRED_CHECKS: NDS_REQUIRED_CHECKS,
  SCRIPT_FILTER_REGRESSION: SCRIPT_FILTER_REGRESSION,
  TRUSTED_PR_SCRIPT_ADMISSION: TRUSTED_PR_SCRIPT_ADMISSION,
  EVENT_SCOPED_REQUIRED_CHECKS: EVENT_SCOPED_REQUIRED_CHECKS,
  filterEventScopedCheckRuns: filterEventScopedCheckRuns,
  judge: judge,
  judgeBase: judgeBase,
  judgePullRequestMetadata: judgePullRequestMetadata,
  judgePullRequest: judgePullRequest,
  isRetryableCheckAssessment: isRetryableCheckAssessment,
  waitForRequiredChecks: waitForRequiredChecks
};

if (require.main === module && process.argv.includes('--wait-for-checks')) {
  runWaitForChecksCli().catch(error => {
    console.error('FAIL  ' + (error && error.message ? error.message : String(error)));
    process.exitCode = 1;
  });
} else if (require.main === module) {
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
    const { execFileSync } = require('child_process');
    const repo = process.env.REPO || process.env.GITHUB_REPOSITORY || 'NINO-MARIO/NINO';
    const runEventCache = new Map();
    const fetchRunEvent = runId => {
      if (!runEventCache.has(runId)) {
        const event = execFileSync('gh', ['api', 'repos/' + repo + '/actions/runs/' + runId, '--jq', '.event'], { encoding: 'utf8', maxBuffer: 1024 * 1024 }).trim();
        runEventCache.set(runId, event);
      }
      return runEventCache.get(runId);
    };
    const applicableChecks = filterEventScopedCheckRuns(data.check_runs, fetchRunEvent);
    const checks = judge(applicableChecks, { requireFluxSim: arg('require-flux-sim') === 'true', requireNdsBrowser: arg('require-nds-browser') === 'true' });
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
