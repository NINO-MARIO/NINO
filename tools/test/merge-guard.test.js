// Tests for exact-head merge readiness, optional diagnostics, and ancestry proof.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const {
  REQUIRED_CHECKS, OPTIONAL_CHECKS, NDS_REQUIRED_CHECKS,
  SCRIPT_FILTER_REGRESSION, TRUSTED_PR_SCRIPT_ADMISSION, EVENT_SCOPED_REQUIRED_CHECKS,
  filterEventScopedCheckRuns, judge, judgeBase, judgePullRequest, waitForRequiredChecks
} = require('../merge-guard.js');

let nextRunId = 1;
const run = (name, status, conclusion, started_at, id) => {
  const fixtureId = nextRunId++;
  const checkId = id === undefined ? fixtureId : id;
  return {
    name: name,
    status: status || 'completed',
    conclusion: conclusion === undefined ? 'success' : conclusion,
    ...(started_at === undefined ? { started_at: '2026-12-21T16:00:00Z' } : (started_at ? { started_at: started_at } : {})),
    ...(id === undefined ? { id: checkId } : (id !== null ? { id: id } : {})),
    ...(EVENT_SCOPED_REQUIRED_CHECKS.has(name) ? { details_url: 'https://github.com/NINO-MARIO/NINO/actions/runs/' + (fixtureId + 1000) + '/job/' + (checkId || fixtureId) } : {})
  };
};
const allRequired = withNdsBrowser => REQUIRED_CHECKS.map(name => run(name)).concat(withNdsBrowser ? NDS_REQUIRED_CHECKS.map(name => run(name)) : []);
const baseSha = 'a'.repeat(40);
const validPR = { state: 'open', draft: false, mergeable: true, changed_files: 2, ahead_by: 3, behind_by: 0, base_sha: baseSha, merge_base_sha: baseSha };

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   ' + name); }

check('all required exact-head checks succeed', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
});
check('NDS Rust core requires the single current workflow check name', () => {
  const current = 'nds-core / Rust cores (native tests + WebAssembly)';
  assert.ok(REQUIRED_CHECKS.includes(current));
  assert.ok(!REQUIRED_CHECKS.includes('nds-core / probe-engine'));
  assert.ok(!REQUIRED_CHECKS.includes('nds-core / build-wasm'));
  assert.strictEqual(REQUIRED_CHECKS.filter(name => name.startsWith('nds-core /')).length, 1);
  assert.strictEqual(judge(allRequired().filter(x => x.name !== current)).ok, false);
});
check('empty or missing check-runs fail closed', () => {
  assert.strictEqual(judge([]).ok, false);
  assert.strictEqual(judge(null).ok, false);
});
check('unnamed check-run is malformed and fails closed', () => {
  assert.strictEqual(judge(allRequired().concat([{ status: 'completed', conclusion: 'success' }])).ok, false);
});
check('a missing required check fails', () => {
  assert.strictEqual(judge(allRequired().filter(x => x.name !== 'house')).ok, false);
});
check('Android APK is required unless the successful build planner intentionally skips it', () => {
  assert.ok(REQUIRED_CHECKS.includes('Android APK'));
  assert.ok(!OPTIONAL_CHECKS.has('Android APK'));
  assert.strictEqual(judge(allRequired().filter(x => x.name !== 'Android APK')).ok, false);
  assert.strictEqual(judge(allRequired().map(x => x.name === 'Android APK' ? run(x.name, 'completed', 'failure') : x)).ok, false);
  const plannedSkip = judge(allRequired().map(x => x.name === 'Android APK' ? run(x.name, 'completed', 'skipped') : x));
  assert.strictEqual(plannedSkip.ok, true);
  assert.ok(plannedSkip.advisories.some(x => x.includes('intentionally skipped by successful build planner')));
  for (const prerequisite of ['Decide what to build', 'Static checks and tests']) {
    const failedPrerequisite = judge(allRequired().map(x =>
      x.name === 'Android APK' ? run(x.name, 'completed', 'skipped') :
      x.name === prerequisite ? run(x.name, 'completed', 'failure') : x
    ));
    assert.strictEqual(failedPrerequisite.ok, false, prerequisite);
  }
  const pendingPrerequisite = judge(allRequired().map(x =>
    x.name === 'Android APK' ? run(x.name, 'completed', 'skipped') :
    x.name === 'Static checks and tests' ? run(x.name, 'in_progress', null) : x
  ));
  assert.strictEqual(pendingPrerequisite.ok, false);
  assert.ok(pendingPrerequisite.pending.some(x => x.startsWith('Android APK:')));
});
check('newest rerun supersedes older check-runs; latest success passes', () => {
  const runs = allRequired();
  runs.push(run('house', 'completed', 'failure', '2026-12-21T17:00:00Z', 10));
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:01:00Z', 11));
  assert.strictEqual(judge(runs).ok, true);
});
check('latest in-progress required rerun blocks older success', () => {
  const runs = allRequired();
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:00:00Z', 10));
  runs.push(run('house', 'in_progress', null, '2026-12-21T17:01:00Z', 11));
  assert.strictEqual(judge(runs).ok, false);
});
check('ambiguous duplicate timestamps without ordered IDs fail closed', () => {
  const runs = allRequired().filter(x => x.name !== 'house');
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:00:00Z', null));
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:00:00Z', null));
  assert.strictEqual(judge(runs).ok, false);
});
check('a required check skipped or neutral fails', () => {
  for (const conclusion of ['skipped', 'neutral']) {
    const runs = allRequired().map(x => x.name === 'house' ? run('house', 'completed', conclusion) : x);
    assert.strictEqual(judge(runs).ok, false, conclusion);
  }
});
check('queued and in-progress required checks fail', () => {
  for (const status of ['queued', 'in_progress']) {
    const runs = allRequired().map(x => x.name === 'house' ? run('house', status, null) : x);
    assert.strictEqual(judge(runs).ok, false, status);
  }
});
check('optional OTA absence, pending, skipped, neutral and failure never block', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
  for (const candidate of [
    run('OTA web bundle', 'in_progress', null),
    run('OTA web bundle', 'completed', 'skipped'),
    run('OTA web bundle', 'completed', 'neutral'),
    run('OTA web bundle', 'completed', 'failure'),
    run('OTA web bundle', 'completed', 'cancelled')
  ]) assert.strictEqual(judge(allRequired().concat([candidate])).ok, true, candidate.status + '/' + candidate.conclusion);
});
check('ambiguous optional reruns remain advisory', () => {
  const ambiguous = [
    run('OTA web bundle', 'completed', 'success', '2026-12-21T17:00:00Z', null),
    run('OTA web bundle', 'in_progress', null, '2026-12-21T17:00:00Z', null)
  ];
  const result = judge(allRequired().concat(ambiguous));
  assert.strictEqual(result.ok, true);
  assert.ok(result.advisories.length > 0);
});
check('unknown diagnostics remain advisory', () => {
  for (const [status, conclusion] of [['completed', 'failure'], ['completed', 'skipped'], ['completed', 'neutral'], ['in_progress', null]]) {
    assert.strictEqual(judge(allRequired().concat([run('New diagnostic check', status, conclusion)])).ok, true);
  }
});
check('trusted-base admission and Script Filter regression are separate required checks', () => {
  assert.ok(REQUIRED_CHECKS.includes(SCRIPT_FILTER_REGRESSION));
  assert.ok(REQUIRED_CHECKS.includes(TRUSTED_PR_SCRIPT_ADMISSION));
  for (const name of [SCRIPT_FILTER_REGRESSION, TRUSTED_PR_SCRIPT_ADMISSION]) {
    assert.strictEqual(judge(allRequired().filter(x => x.name !== name)).ok, false, name + ' missing');
    assert.strictEqual(judge(allRequired().map(x => x.name === name ? run(x.name, 'completed', 'skipped') : x)).ok, false, name + ' skipped');
  }
});
check('API 34/35 emulator diagnostics are not required for the production APK merge', () => {
  const diagnostics = ['Build sim APK and run on emulator (API 34)', 'Build sim APK and run on emulator (API 35)']
    .map(name => run(name, 'completed', 'failure'));
  assert.strictEqual(judge(allRequired().concat(diagnostics)).ok, true);
  assert.ok(!REQUIRED_CHECKS.includes('Android local unit tests (PR only)'),
    'local Android unit tests are a mandatory step inside the Android APK job, not a standalone check-run');
  assert.ok(REQUIRED_CHECKS.includes('Android APK'));
  assert.strictEqual(judge(allRequired().filter(x => x.name !== 'Android APK')).ok, false,
    'missing Android APK (which includes the local unit test step) must block');
});
check('any observed NDS workflow result requires the complete browser and real-core matrix', () => {
  assert.strictEqual(NDS_REQUIRED_CHECKS.length, 6);
  assert.strictEqual(judge(allRequired()).ok, true, 'unrelated change must not inherit NDS browser checks');
  const partial = allRequired().concat([run(NDS_REQUIRED_CHECKS[0], 'completed', 'success')]);
  assert.strictEqual(judge(partial).ok, false, 'a single observed NDS check must not hide missing matrix results');
  assert.strictEqual(judge(allRequired(true)).ok, true);
  for (const name of NDS_REQUIRED_CHECKS) {
    assert.strictEqual(judge(allRequired(true).map(x => x.name === name ? run(name, 'completed', 'failure') : x)).ok, false, name);
    assert.strictEqual(judge(allRequired(true).map(x => x.name === name ? run(name, 'in_progress', null) : x)).ok, false, name + ' pending');
  }
});
check('explicit false or unknown GitHub mergeability is rejected when supplied', () => {
  assert.strictEqual(judgePullRequest(validPR).ok, true);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { mergeable: true })).ok, true);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { mergeable: false })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { mergeable: null })).ok, false);
  const legacy = Object.assign({}, validPR);
  delete legacy.mergeable;
  assert.strictEqual(judgePullRequest(legacy).ok, true, 'legacy metadata callers must not invent mergeability; operator must fetch the live PR field separately');
});
check('read-only watchdog metadata is distinct from merge authorization', () => {
  const monitorOnly = { state: 'open', draft: false, changed_files: 2, behind_by: 0 };
  assert.strictEqual(require('../merge-guard.js').judgePullRequestMetadata(monitorOnly).ok, true);
  assert.strictEqual(judgePullRequest(monitorOnly).ok, false, 'monitor metadata cannot prove merge ancestry');
});
check('base must be main', () => {
  assert.strictEqual(judgeBase('main').ok, true);
  assert.strictEqual(judgeBase('feature').ok, false);
  assert.strictEqual(judgeBase('').ok, false);
});
check('PR must be open, ready, changed, current, and based on its exact merge ancestor', () => {
  assert.strictEqual(judgePullRequest(validPR).ok, true);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { state: 'closed' })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { draft: true })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { changed_files: 0 })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { behind_by: 1 })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { ahead_by: 0 })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { merge_base_sha: 'b'.repeat(40) })).ok, false);
  assert.strictEqual(judgePullRequest(Object.assign({}, validPR, { base_sha: null })).ok, false);
});
check('shell wrapper paginates exact-head checks, proves ancestry, and has no PR-number bypass', () => {
  const shell = fs.readFileSync(path.join(__dirname, '../merge-guard.sh'), 'utf8');
  assert.ok(shell.includes('--paginate --slurp'));
  assert.ok(shell.includes('merge_base_commit.sha'));
  assert.ok(shell.includes('branches/main'), 'the guard must fetch the live main ref, not trust a cached PR base SHA');
  assert.ok(shell.includes('compare/$BASE...$SHA'), 'the ancestry comparison must resolve the live main ref');
  assert.ok(!shell.includes('.base.sha'), 'the PR embedded base SHA may be stale after main advances');
  assert.ok(shell.includes('--merge-base-sha="$MERGE_BASE_SHA"'));
  assert.ok(!shell.includes('PR" = "291'));
  assert.ok(shell.includes('read_mergeable()') && shell.includes('LATEST_MERGEABLE'), 'the trusted shell guard must read and recheck live GitHub mergeability');
  assert.ok(shell.includes('export REPO'), 'the shell must pass repository identity to the event-aware Node judge');
  assert.ok(!shell.includes('--require-nds-browser='), 'NDS matrix admission is inferred by the shared judge from exact-head check identities');
  assert.ok(!shell.includes('REQUIRE_FLUX_SIM') && !shell.includes('android-sim.yml'), 'emulator API 34/35 is not a path-based merge requirement');
  assert.ok(!shell.includes('games/nds/*'), 'do not expand an unmapped ancestor shell script');
  assert.ok(NDS_REQUIRED_CHECKS.includes('NDS real Rust core browser integration (Chromium)'));
  assert.ok(NDS_REQUIRED_CHECKS.includes('NDS CodeQL (java-kotlin)'));
  assert.ok(NDS_REQUIRED_CHECKS.includes('Trivy filesystem security analysis'));
});

check('owner-upload workflow mirror keeps trusted read-only Merge Guard boundary', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../../android/ci/pr-script-water-treatment.merge-guard-template.txt'), 'utf8');
  const canonical = fs.readFileSync(path.join(__dirname, '../../.github/workflows/pr-script-water-treatment.yml'), 'utf8');
  const mirror = fs.readFileSync(path.join(__dirname, '../../android/ci/pr-script-water-treatment.yml'), 'utf8');
  assert.strictEqual(mirror, canonical, 'the owner-upload mirror must remain byte-identical to the active canonical workflow');
  assert.ok(workflow.includes('pull_request_target:'));
  assert.ok(workflow.includes('name: Trusted-base PR script admission'));
  assert.ok(workflow.includes('name: Merge Guard'));
  assert.ok(workflow.includes('needs: trusted-script-admission'));
  assert.ok(workflow.includes('checks: read'));
  assert.ok(workflow.includes('actions: read'));
  assert.ok(workflow.includes('pull-requests: read'));
  assert.ok(workflow.includes('contents: read'));
  assert.ok(workflow.includes('ref: main'));
  assert.ok(workflow.includes('persist-credentials: false'));
  assert.ok(workflow.includes('node tools/merge-guard.js --wait-for-checks'));
  assert.ok(workflow.includes('bash tools/merge-guard.sh "$PR_NUMBER"'));
  assert.ok(!/^\s+pull_request:\s*$/m.test(workflow), 'must remain pull_request_target, not untrusted pull_request');
  assert.ok(!/contents:\s*write|pull-requests:\s*write|checks:\s*write/.test(workflow), 'must not grant write permissions');
  assert.ok(!workflow.includes('gh pr merge'), 'guard reports eligibility; it never auto-merges');
  const androidWorkflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/android.yml'), 'utf8');
  assert.ok(androidWorkflow.includes('name: Static checks and tests'));
  assert.ok(androidWorkflow.includes('name: Decide what to build'));
  assert.ok(androidWorkflow.includes('needs: [check, plan]'));
  assert.ok(androidWorkflow.includes('apk: ${{ steps.p.outputs.apk }}'));
  assert.ok(androidWorkflow.includes("if: needs.plan.outputs.apk == 'true'"));
});

check('pull_request_target skipped duplicates cannot shadow the actual PR-event required checks', () => {
  const prHouse = run('house', 'completed', 'success');
  const targetHouse = run('house', 'completed', 'skipped');
  const prTerminal = run('Terminal Agent browser integration', 'in_progress', null);
  const targetTerminal = run('Terminal Agent browser integration', 'completed', 'skipped');
  const events = new Map();
  for (const item of [prHouse, targetHouse, prTerminal, targetTerminal]) {
    const marker = '/actions/runs/';
    const id = item.details_url.slice(item.details_url.indexOf(marker) + marker.length).split('/')[0];
    events.set(id, item === targetHouse || item === targetTerminal ? 'pull_request_target' : 'pull_request');
  }
  const selected = filterEventScopedCheckRuns([prHouse, targetHouse, prTerminal, targetTerminal], id => events.get(id));
  assert.deepStrictEqual(selected, [prHouse, prTerminal]);
  const targetOnly = filterEventScopedCheckRuns([targetHouse, targetTerminal], id => events.get(id));
  const targetOnlyAssessment = judge(targetOnly);
  assert.strictEqual(targetOnlyAssessment.ok, false, 'target-only skipped checks must remain missing, never green');
  assert.ok(targetOnlyAssessment.problems.some(x => x.startsWith('house:')));
  assert.deepStrictEqual(Array.from(EVENT_SCOPED_REQUIRED_CHECKS), ['house', 'Terminal Agent browser integration']);
});

check('event-scoped required checks fail closed on missing run identity or unknown event', () => {
  const malformed = run('house');
  delete malformed.details_url;
  assert.throws(() => filterEventScopedCheckRuns([malformed], () => 'pull_request'), /cannot identify the workflow run/);
  const item = run('house');
  assert.throws(() => filterEventScopedCheckRuns([item], () => 'workflow_dispatch'), /unexpected workflow event/);
});

function runMergeGuardCliFixture(options) {
  options = options || {};
  const root = path.resolve(__dirname, '../..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-merge-guard-cli-'));
  const files = ['android/app/src/main/AndroidManifest.xml', 'games/nds/player.js'];
  const names = REQUIRED_CHECKS.concat(NDS_REQUIRED_CHECKS);
  const checkRuns = names.map((name, index) => ({
    id: index + 1,
    name,
    status: 'completed',
    conclusion: options.failedCheck === name ? 'failure' : 'success',
    started_at: '2026-12-27T00:00:00Z',
    ...(EVENT_SCOPED_REQUIRED_CHECKS.has(name) ? { details_url: 'https://github.com/NINO-MARIO/NINO/actions/runs/' + (index + 2000) + '/job/' + (index + 1) } : {})
  }));
  if (options.targetEventDuplicates) {
    for (const name of ['house', 'Terminal Agent browser integration']) {
      const duplicate = run(name, 'completed', 'skipped', '2026-12-27T00:02:00Z');
      duplicate.workflow_event = 'pull_request_target';
      checkRuns.push(duplicate);
    }
  }
  if (options.emulatorFailure) checkRuns.push({
    id: checkRuns.length + 1,
    name: 'Build sim APK and run on emulator (API 35)',
    status: 'completed',
    conclusion: 'failure',
    started_at: '2026-12-27T00:01:00Z'
  });
  const fixture = {
    state: 'open',
    draft: 'false',
    changed_files: files.length,
    base: 'main',
    base_sha: 'c'.repeat(40), // Deliberately stale PR snapshot; live main is authoritative.
    live_main_sha: 'a'.repeat(40),
    mergeable: options.mergeable === undefined ? true : options.mergeable,
    mergeability_moves: options.mergeabilityMoves === true,
    main_moves: options.mainMoves === true,
    head_sha: 'b'.repeat(40),
    ahead_by: 14,
    behind_by: 0,
    merge_base_sha: 'a'.repeat(40),
    files,
    total_count: checkRuns.length + (options.truncated ? 1 : 0),
    check_runs: checkRuns,
    run_events: Object.fromEntries(checkRuns.filter(x => x.details_url).map(x => {
      const marker = '/actions/runs/';
      const id = x.details_url.slice(x.details_url.indexOf(marker) + marker.length).split('/')[0];
      return [id, x.workflow_event || 'pull_request'];
    }))
  };
  const fixturePath = path.join(temp, 'fixture.json');
  const ghPath = path.join(temp, 'gh');
  fs.writeFileSync(fixturePath, JSON.stringify(fixture));
  fs.writeFileSync(ghPath, String.raw`#!/usr/bin/env node
'use strict';
const fs = require('fs');
const f = JSON.parse(fs.readFileSync(process.env.NINO_MERGE_GUARD_FIXTURE, 'utf8'));
const args = process.argv.slice(2).join(' ');
if (args.includes('/branches/main')) {
  const countPath = process.env.NINO_MERGE_GUARD_FIXTURE + '.main-reads';
  let count = 0;
  try { count = Number(fs.readFileSync(countPath, 'utf8')) || 0; } catch (_) {}
  count += 1;
  fs.writeFileSync(countPath, String(count));
  const sha = f.main_moves && count > 1 ? 'c'.repeat(40) : f.live_main_sha;
  process.stdout.write(sha + '\n');
} else if (args.includes('/actions/runs/')) {
  const marker = '/actions/runs/';
  const position = args.indexOf(marker);
  const id = position < 0 ? '' : args.slice(position + marker.length).split('/')[0].split(' ')[0];
  const event = f.run_events[id];
  if (!event) {
    process.stderr.write('unknown fixture workflow run event: ' + args + '\n');
    process.exit(2);
  }
  process.stdout.write(event + '\n');
} else if (args.includes('/pulls/507/files')) {
  process.stdout.write(f.files.join('\n') + '\n');
} else if (args.includes('/pulls/507') && args.includes('.mergeable')) {
  const countPath = process.env.NINO_MERGE_GUARD_FIXTURE + '.mergeable-reads';
  let count = 0;
  try { count = Number(fs.readFileSync(countPath, 'utf8')) || 0; } catch (_) {}
  count += 1;
  fs.writeFileSync(countPath, String(count));
  const mergeable = f.mergeability_moves && count > 1 ? false : f.mergeable;
  process.stdout.write(String(mergeable) + '\n');
} else if (args.includes('/pulls/507')) {
  process.stdout.write([f.state, f.draft, String(f.changed_files), f.base, f.head_sha].join('\t') + '\n');
} else if (args.includes('/compare/')) {
  process.stdout.write([String(f.ahead_by), String(f.behind_by), f.merge_base_sha].join('\t') + '\n');
} else if (args.includes('/check-runs')) {
  process.stdout.write(JSON.stringify([{ total_count: f.total_count, check_runs: f.check_runs }]));
} else {
  process.stderr.write('unexpected fake gh invocation: ' + args + '\n');
  process.exit(2);
}
`);
  fs.chmodSync(ghPath, 0o755);
  try {
    return spawnSync('bash', [path.join(root, 'tools/merge-guard.sh'), '507'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 20000,
      env: Object.assign({}, process.env, {
        PATH: temp + path.delimiter + process.env.PATH,
        NINO_MERGE_GUARD_FIXTURE: fixturePath,
        REPO: 'NINO-MARIO/NINO'
      })
    });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

check('merge-guard CLI requires the production APK and NDS matrix, not emulator jobs', () => {
  const result = runMergeGuardCliFixture({ emulatorFailure: true });
  assert.strictEqual(result.error, undefined, String(result.error || ''));
  assert.strictEqual(result.status, 0, (result.stdout || '') + (result.stderr || ''));
  assert.ok((result.stdout || '').includes('PASS required checks'));
  assert.ok((result.stdout || '').includes('PR metadata, GitHub mergeability, live-main ancestry and every exact-head check-run stayed unchanged'));
});

check('merge-guard CLI rejects a stale embedded PR base SHA when live main is proven', () => {
  const result = runMergeGuardCliFixture();
  assert.strictEqual(result.status, 0, (result.stdout || '') + (result.stderr || ''));
  assert.ok((result.stdout || '').includes('live-main ancestry'));
});

check('merge-guard CLI rejects live main movement during review', () => {
  const result = runMergeGuardCliFixture({ mainMoves: true });
  assert.notStrictEqual(result.status, 0);
  assert.ok(((result.stdout || '') + (result.stderr || '')).includes('live main changed during review'));
});

check('merge-guard CLI rejects incomplete exact-head check-run pagination', () => {
  const result = runMergeGuardCliFixture({ truncated: true });
  assert.notStrictEqual(result.status, 0);
  assert.ok(((result.stdout || '') + (result.stderr || '')).includes('check-run pagination incomplete'));
});

check('merge-guard CLI rejects false or unknown GitHub mergeability', () => {
  for (const mergeable of [false, null]) {
    const result = runMergeGuardCliFixture({ mergeable: mergeable });
    assert.notStrictEqual(result.status, 0);
    assert.ok(((result.stdout || '') + (result.stderr || '')).includes('mergeability'));
  }
});

check('merge-guard CLI rejects mergeability movement during the final snapshot', () => {
  const result = runMergeGuardCliFixture({ mergeabilityMoves: true });
  assert.notStrictEqual(result.status, 0);
  assert.ok(((result.stdout || '') + (result.stderr || '')).includes('mergeability changed'));
});

check('merge-guard CLI ignores pull_request_target skip duplicates without hiding PR-event failures', () => {
  const result = runMergeGuardCliFixture({ targetEventDuplicates: true });
  assert.strictEqual(result.status, 0, (result.stdout || '') + (result.stderr || ''));
  assert.ok((result.stdout || '').includes('PASS required checks'));
  const failedPrRun = runMergeGuardCliFixture({ targetEventDuplicates: true, failedCheck: 'house' });
  assert.notStrictEqual(failedPrRun.status, 0);
  assert.ok(((failedPrRun.stdout || '') + (failedPrRun.stderr || '')).includes('house: latest required check must be success'));
});

require('./base-watchdog.test.js');
require('./status-engine.test.js');

function checkAsync(name, fn) {
  return Promise.resolve().then(fn).then(() => {
    passed++;
    console.log('ok   ' + name);
  });
}

function testPR(overrides) {
  return Object.assign({
    state: 'open',
    draft: false,
    mergeable: true,
    base: { ref: 'main' },
    head: { sha: 'b'.repeat(40) }
  }, overrides || {});
}

(async function runWaiterTests() {
  await checkAsync('trusted Actions waiter returns only after all required checks and mergeability are green', async () => {
    const pr = testPR();
    const result = await waitForRequiredChecks({
      expectedHeadSha: pr.head.sha,
      fetchPullRequest: async () => pr,
      fetchCheckRuns: async () => allRequired(),
      timeoutMs: 100,
      pollIntervalMs: 10
    });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.requiredChecks, REQUIRED_CHECKS.length);
    assert.strictEqual(result.attempts, 1);
  });

  await checkAsync('trusted Actions waiter retries pending checks and accepts the newest successful rerun', async () => {
    const pr = testPR();
    let calls = 0;
    let clock = 0;
    const result = await waitForRequiredChecks({
      expectedHeadSha: pr.head.sha,
      fetchPullRequest: async () => pr,
      fetchCheckRuns: async () => {
        calls++;
        return calls === 1
          ? allRequired().map(item => item.name === 'house' ? run('house', 'in_progress', null, '2026-12-21T16:01:00Z', 900) : item)
          : allRequired();
      },
      timeoutMs: 100,
      pollIntervalMs: 10,
      now: () => clock,
      sleep: async ms => { clock += ms; }
    });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.attempts, 2);
  });

  await checkAsync('trusted Actions waiter waits for GitHub mergeability to resolve true', async () => {
    let calls = 0;
    let clock = 0;
    const pr = testPR();
    const result = await waitForRequiredChecks({
      expectedHeadSha: pr.head.sha,
      fetchPullRequest: async () => {
        calls++;
        return calls === 1 ? testPR({ mergeable: null }) : pr;
      },
      fetchCheckRuns: async () => allRequired(),
      timeoutMs: 100,
      pollIntervalMs: 10,
      now: () => clock,
      sleep: async ms => { clock += ms; }
    });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.attempts, 2);
  });

  await checkAsync('trusted Actions waiter stops immediately on a failed required check', async () => {
    const pr = testPR();
    await assert.rejects(waitForRequiredChecks({
      expectedHeadSha: pr.head.sha,
      fetchPullRequest: async () => pr,
      fetchCheckRuns: async () => allRequired().map(item => item.name === 'house' ? run('house', 'completed', 'failure') : item),
      timeoutMs: 100,
      pollIntervalMs: 10
    }), /cannot wait past a failed or ambiguous gate/);
  });

  await checkAsync('trusted Actions waiter rejects PR head movement rather than reusing stale evidence', async () => {
    let calls = 0;
    const pr = testPR();
    await assert.rejects(waitForRequiredChecks({
      expectedHeadSha: pr.head.sha,
      fetchPullRequest: async () => {
        calls++;
        return calls === 1 ? pr : testPR({ head: { sha: 'c'.repeat(40) } });
      },
      fetchCheckRuns: async () => [],
      timeoutMs: 100,
      pollIntervalMs: 10,
      now: () => 0,
      sleep: async () => {}
    }), /head changed/);
  });

  await checkAsync('trusted Actions waiter fails closed on draft, wrong base, or non-mergeable PRs', async () => {
    const pr = testPR();
    for (const override of [{ state: 'closed' }, { draft: true }, { base: { ref: 'feature' } }, { mergeable: false }]) {
      await assert.rejects(waitForRequiredChecks({
        expectedHeadSha: pr.head.sha,
        fetchPullRequest: async () => testPR(override),
        fetchCheckRuns: async () => allRequired(),
        timeoutMs: 100,
        pollIntervalMs: 10
      }));
    }
  });

  await checkAsync('trusted Actions waiter times out on permanently missing required checks', async () => {
    let clock = 0;
    const pr = testPR();
    await assert.rejects(waitForRequiredChecks({
      expectedHeadSha: pr.head.sha,
      fetchPullRequest: async () => pr,
      fetchCheckRuns: async () => [],
      timeoutMs: 20,
      pollIntervalMs: 10,
      now: () => clock,
      sleep: async ms => { clock += ms; }
    }), /Timed out waiting/);
  });

  console.log('PASS ' + passed + ' merge-guard test groups');
})().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
