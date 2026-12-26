// Tests for the exact-head PR merge gate (no GitHub network calls).
'use strict';
const assert = require('assert');
const { REQUIRED_CHECKS, FLUX_SIM, TRUSTED_PR_SCRIPT_ADMISSION, judge, judgeBase, judgePullRequest } = require('../merge-guard.js');
let nextRunId = 1;
const run = (name, status = 'completed', conclusion = 'success', started_at = '2026-12-21T16:00:00Z', id = nextRunId++) => ({ name, status, conclusion, ...(started_at ? {started_at} : {}), ...(id !== undefined ? {id} : {}) });
const allRequired = (requireFluxSim = false, requireTrusted = true) =>
  [...REQUIRED_CHECKS.filter(name => requireTrusted || name !== TRUSTED_PR_SCRIPT_ADMISSION).map(name => run(name)), ...(requireFluxSim ? [run(FLUX_SIM)] : [])];

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   ' + name); }

check('all required exact-head checks success', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
});
check('empty or missing check-runs fail closed', () => {
  assert.strictEqual(judge([]).ok, false);
  assert.strictEqual(judge(null).ok, false);
});
check('unnamed check-run is malformed and fails closed', () => {
  assert.strictEqual(judge([...allRequired(), {status:'completed',conclusion:'success'}]).ok, false);
});
check('a missing required check fails', () => {
  assert.strictEqual(judge(allRequired().filter(x => x.name !== 'house')).ok, false);
});
check('newest rerun supersedes older check-runs; latest success passes', () => {
  const runs = allRequired();
  runs.push(run('house', 'completed', 'failure', '2026-12-21T17:00:00Z', 10));
  runs.push(run('house', 'completed', 'success', '2026-12-21T17:01:00Z', 11));
  assert.strictEqual(judge(runs).ok, true);
});
check('latest in-progress rerun blocks older success', () => {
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
check('only explicit APK and OTA optional checks may be skipped', () => {
  const runs = [...allRequired(), run('Android APK', 'completed', 'skipped'), run('OTA web bundle', 'completed', 'neutral')];
  assert.strictEqual(judge(runs).ok, true);
});
check('optional APK/OTA failure still fails', () => {
  const runs = [...allRequired(), run('Android APK', 'completed', 'failure')];
  assert.strictEqual(judge(runs).ok, false);
});
check('unknown checks are advisory regardless of failure, skip, or running state', () => {
  for (const [status, conclusion] of [['completed','failure'], ['completed','skipped'], ['completed','neutral'], ['in_progress',null]]) {
    assert.strictEqual(judge([...allRequired(), run('New diagnostic check', status, conclusion)]).ok, true);
  }
});
check('ambiguous reruns of unknown advisory checks do not become blockers', () => {
  const unknown = [
    run('Unknown telemetry', 'completed', 'failure', '2026-12-21T17:00:00Z', null),
    run('Unknown telemetry', 'in_progress', null, '2026-12-21T17:00:00Z', null),
  ];
  assert.strictEqual(judge([...allRequired(), ...unknown]).ok, true);
});
check('trusted PR Script Water Treatment is required after bootstrap', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
  assert.strictEqual(judge(allRequired(true, false)).ok, false);
  assert.strictEqual(judge(allRequired(true, false), {requireTrustedPrScriptAdmission:false}).ok, true);
  assert.strictEqual(judge([...allRequired(true, false), run(TRUSTED_PR_SCRIPT_ADMISSION, 'completed', 'skipped')], {requireTrustedPrScriptAdmission:false}).ok, false);
});
check('Flux-Sim API variants are advisory by default and conditionally blocking', () => {
  const api34 = 'Build sim APK and run on emulator (API 34)';
  const api35 = 'Build sim APK and run on emulator (API 35)';
  const failedSim = [...allRequired(), run(api34, 'completed', 'failure'), run(api35, 'completed', 'failure')];
  assert.strictEqual(judge(failedSim).ok, true);
  assert.strictEqual(judge(failedSim, { requireFluxSim: true }).ok, false);
  assert.strictEqual(judge([...allRequired(), run(api34, 'completed', 'success'), run(api35, 'completed', 'success')], { requireFluxSim: true }).ok, true);
  assert.strictEqual(judge(allRequired(), { requireFluxSim: true }).ok, false);
});
check('base must be main', () => {
  assert.strictEqual(judgeBase('main').ok, true);
  assert.strictEqual(judgeBase('feature').ok, false);
  assert.strictEqual(judgeBase('').ok, false);
});
check('PR must be open, ready, changed, and up-to-date', () => {
  assert.strictEqual(judgePullRequest({state:'open',draft:false,changed_files:2,behind_by:0}).ok, true);
  assert.strictEqual(judgePullRequest({state:'closed',draft:false,changed_files:2,behind_by:0}).ok, false);
  assert.strictEqual(judgePullRequest({state:'open',draft:true,changed_files:2,behind_by:0}).ok, false);
  assert.strictEqual(judgePullRequest({state:'open',draft:false,changed_files:0,behind_by:0}).ok, false);
  assert.strictEqual(judgePullRequest({state:'open',draft:false,changed_files:2,behind_by:1}).ok, false);
});
console.log('PASS ' + passed + ' merge-guard test groups');
