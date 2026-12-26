// Tests for the exact-head PR merge gate (no GitHub network calls).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  REQUIRED_CHECKS, FLUX_SIM, FLUX_SIM_REQUIRED, TRUSTED_PR_SCRIPT_ADMISSION,
  OPTIONAL_CHECKS, judge, relevantCheckSnapshot, judgeBase, judgePullRequest
} = require('../merge-guard.js');

let nextRunId = 1;
const run = (name, status = 'completed', conclusion = 'success', started_at = '2026-12-21T16:00:00Z', id = nextRunId++) =>
  ({ name, status, conclusion, ...(started_at ? { started_at } : {}), ...(id !== undefined ? { id } : {}) });
const allRequired = () => REQUIRED_CHECKS.map(name => run(name));
const withFlux = () => [...allRequired(), ...FLUX_SIM_REQUIRED.map(name => run(name))];
const guardShell = fs.readFileSync(path.join(__dirname, '..', 'merge-guard.sh'), 'utf8');
const fluxWorkflow = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'android-sim.yml'), 'utf8');

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   ' + name); }

check('all explicitly required exact-head checks success', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
});
check('empty or missing check-runs fail closed', () => {
  assert.strictEqual(judge([]).ok, false);
  assert.strictEqual(judge(null).ok, false);
});
check('unnamed check-run is malformed and fails closed', () => {
  assert.strictEqual(judge([...allRequired(), { status: 'completed', conclusion: 'success' }]).ok, false);
});
check('every product-required check is mandatory, including Android APK', () => {
  assert.ok(REQUIRED_CHECKS.includes('Android APK'));
  assert.strictEqual(OPTIONAL_CHECKS.has('Android APK'), false);
  assert.strictEqual(judge(allRequired().filter(x => x.name !== 'Android APK')).ok, false);
});
check('missing trusted script admission is always a failure', () => {
  assert.ok(REQUIRED_CHECKS.includes(TRUSTED_PR_SCRIPT_ADMISSION));
  assert.strictEqual(judge(allRequired().filter(x => x.name !== TRUSTED_PR_SCRIPT_ADMISSION)).ok, false);
});
check('newest rerun supersedes older check-runs; latest success passes', () => {
  const runs = allRequired();
  runs.push(run('house', 'completed', 'failure', '2026-12-21T17:00:00Z', 100));
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:01:00Z', 101));
  assert.strictEqual(judge(runs).ok, true);
});
check('latest in-progress rerun blocks older success', () => {
  const runs = allRequired();
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:00:00Z', 100));
  runs.push(run('house', 'in_progress', null, '2026-12-21T17:01:00Z', 101));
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
check('optional OTA check never blocks when absent, pending, skipped, neutral, or failed', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
  for (const [status, conclusion] of [
    ['queued', null], ['in_progress', null], ['completed', 'skipped'],
    ['completed', 'neutral'], ['completed', 'failure']
  ]) {
    assert.strictEqual(judge([...allRequired(), run('OTA web bundle', status, conclusion)]).ok, true, status + '/' + conclusion);
  }
});
check('unknown diagnostics are advisory regardless of result or status', () => {
  for (const [status, conclusion] of [
    ['completed', 'failure'], ['completed', 'skipped'], ['completed', 'neutral'], ['in_progress', null]
  ]) {
    assert.strictEqual(judge([...allRequired(), run('New diagnostic check', status, conclusion)]).ok, true);
  }
});
check('Flux-Sim is path-sensitive and both API matrix variants are mandatory when required', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
  assert.strictEqual(judge(withFlux(), { requireFluxSim: true }).ok, true);
  assert.strictEqual(judge([...allRequired(), run(FLUX_SIM_REQUIRED[0])], { requireFluxSim: true }).ok, false);
  assert.strictEqual(judge(allRequired(), { requireFluxSim: true }).ok, false);
  assert.ok(FLUX_SIM_REQUIRED.every(name => name.startsWith(FLUX_SIM)));
});
check('advisory reruns do not change the relevant evidence snapshot', () => {
  const base = allRequired();
  const changed = [...base,
    run('Unknown telemetry', 'completed', 'failure'),
    run('OTA web bundle', 'in_progress', null)
  ];
  assert.deepStrictEqual(relevantCheckSnapshot(changed), relevantCheckSnapshot(base));
});
check('a required rerun changes the relevant evidence snapshot', () => {
  const base = allRequired();
  const changed = [...base, run('house', 'in_progress', null, '2026-12-21T17:00:00Z', 999)];
  assert.notDeepStrictEqual(relevantCheckSnapshot(changed), relevantCheckSnapshot(base));
});
check('Flux-Sim variants are included in the snapshot only when path-required', () => {
  const runs = withFlux();
  assert.strictEqual(relevantCheckSnapshot(runs).some(x => x.name === FLUX_SIM_REQUIRED[0]), false);
  assert.strictEqual(relevantCheckSnapshot(runs, { requireFluxSim: true }).filter(x => x.name.startsWith(FLUX_SIM)).length, 2);
});
check('base must be main', () => {
  assert.strictEqual(judgeBase('main').ok, true);
  assert.strictEqual(judgeBase('feature').ok, false);
  assert.strictEqual(judgeBase('').ok, false);
});
check('PR must be open, ready, changed, and up-to-date', () => {
  assert.strictEqual(judgePullRequest({ state: 'open', draft: false, changed_files: 2, behind_by: 0 }).ok, true);
  assert.strictEqual(judgePullRequest({ state: 'closed', draft: false, changed_files: 2, behind_by: 0 }).ok, false);
  assert.strictEqual(judgePullRequest({ state: 'open', draft: true, changed_files: 2, behind_by: 0 }).ok, false);
  assert.strictEqual(judgePullRequest({ state: 'open', draft: false, changed_files: 0, behind_by: 0 }).ok, false);
  assert.strictEqual(judgePullRequest({ state: 'open', draft: false, changed_files: 2, behind_by: 1 }).ok, false);
});

check('check-run retrieval paginates without a global-count race gate', () => {
  assert.ok(guardShell.includes('--paginate --slurp'));
  assert.ok(!guardShell.includes('TOTAL_CHECKS'));
  assert.ok(!guardShell.includes('LATEST_TOTAL'));
});
check('Flux-Sim path rules stay aligned with the active workflow triggers', () => {
  const triggerPaths = [
    ['android/**', 'android/*'], ['js/**', 'js/*'], ['github-agent.js', 'github-agent.js'],
    ['chat.html', 'chat.html'], ['index.html', 'index.html'], ['mim/**', 'mim/*'],
    ['tools/ci/prepare-web.sh', 'tools/ci/prepare-web.sh'],
    ['tools/ci/sim-test.sh', 'tools/ci/sim-test.sh'],
    ['tools/ci/lib/adb-guard.sh', 'tools/ci/lib/adb-guard.sh'],
    ['tools/test/sim-test-adb-guard.test.sh', 'tools/test/sim-test-adb-guard.test.sh'],
    ['tools/ci/check-apk-compat.sh', 'tools/ci/check-apk-compat.sh'],
    ['tools/test/apk-compat.test.sh', 'tools/test/apk-compat.test.sh'],
    ['.github/workflows/android-sim.yml', '.github/workflows/android-sim.yml']
  ];
  for (const [workflowPath, guardPattern] of triggerPaths) {
    assert.ok(fluxWorkflow.includes(workflowPath), 'workflow trigger missing ' + workflowPath);
    assert.ok(guardShell.includes(guardPattern), 'Merge Guard path rule missing ' + guardPattern);
  }
});
check('Merge Guard contains no historical PR-specific bootstrap bypass', () => {
  assert.ok(!guardShell.includes('291'));
  assert.ok(!guardShell.includes('requireTrustedPrScriptAdmission'));
  assert.ok(REQUIRED_CHECKS.includes(TRUSTED_PR_SCRIPT_ADMISSION));
});

console.log('PASS ' + passed + ' merge-guard test groups');
