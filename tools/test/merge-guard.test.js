// Tests for exact-head merge readiness, optional diagnostics, and ancestry proof.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  REQUIRED_CHECKS, OPTIONAL_CHECKS, FLUX_SIM, FLUX_SIM_VARIANTS,
  TRUSTED_PR_SCRIPT_ADMISSION, judge, judgeBase, judgePullRequest
} = require('../merge-guard.js');

let nextRunId = 1;
const run = (name, status, conclusion, started_at, id) => ({
  name: name,
  status: status || 'completed',
  conclusion: conclusion === undefined ? 'success' : conclusion,
  ...(started_at === undefined ? { started_at: '2026-12-21T16:00:00Z' } : (started_at ? { started_at: started_at } : {})),
  ...(id === undefined ? { id: nextRunId++ } : (id !== null ? { id: id } : {}))
});
const allRequired = (withFlux) => REQUIRED_CHECKS.map(name => run(name)).concat(withFlux ? FLUX_SIM_VARIANTS.map(name => run(name)) : []);
const baseSha = 'a'.repeat(40);
const validPR = { state: 'open', draft: false, changed_files: 2, ahead_by: 3, behind_by: 0, base_sha: baseSha, merge_base_sha: baseSha };

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   ' + name); }

check('all required exact-head checks succeed', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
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
check('required checks match the current exact workflow names and reject retired names', () => {
  const current = [
    'NDS CodeQL (java-kotlin)',
    'Script Filter regression tests',
    'Trusted-base PR script admission',
    'nds-core / Rust NDS core (native tests + WebAssembly)',
    'NDS browser suite (chromium)',
    'NDS browser suite (firefox)',
    'NDS browser suite (webkit)'
  ];
  for (const name of current) assert.ok(REQUIRED_CHECKS.includes(name), name);
  for (const retired of ['Android local unit tests (PR only)', 'nds-core / probe-engine', 'nds-core / build-wasm', 'Android APK']) {
    assert.ok(!REQUIRED_CHECKS.includes(retired), retired + ' is not emitted by current CI');
  }
  for (const name of current) {
    assert.strictEqual(judge(allRequired().filter(x => x.name !== name)).ok, false, name + ' must be required');
    assert.strictEqual(judge(allRequired().map(x => x.name === name ? run(x.name, 'completed', 'failure') : x)).ok, false, name + ' failure must block');
  }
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
check('trusted-base admission and Script Filter regression are both required', () => {
  assert.strictEqual(TRUSTED_PR_SCRIPT_ADMISSION, 'Trusted-base PR script admission');
  assert.ok(REQUIRED_CHECKS.includes('Script Filter regression tests'));
  assert.ok(REQUIRED_CHECKS.includes(TRUSTED_PR_SCRIPT_ADMISSION));
  for (const name of ['Script Filter regression tests', TRUSTED_PR_SCRIPT_ADMISSION]) {
    assert.strictEqual(judge(allRequired().filter(x => x.name !== name)).ok, false, name);
    assert.strictEqual(judge(allRequired().map(x => x.name === name ? run(x.name, 'completed', 'skipped') : x)).ok, false, name);
  }
});
check('Flux-Sim requires the complete API 34 and API 35 matrix when risk paths demand it', () => {
  assert.strictEqual(judge(allRequired().concat([run(FLUX_SIM_VARIANTS[0])]), { requireFluxSim: true }).ok, false);
  assert.strictEqual(judge(allRequired(true), { requireFluxSim: true }).ok, true);
  assert.strictEqual(judge(allRequired(true).map(x => FLUX_SIM_VARIANTS.includes(x.name) ? run(x.name, 'completed', 'failure') : x), { requireFluxSim: true }).ok, false);
  assert.strictEqual(judge(allRequired()).ok, true);
  assert.ok(FLUX_SIM.includes('Build sim APK'));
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
  assert.ok(shell.includes('--merge-base-sha="$MERGE_BASE_SHA"'));
  assert.ok(!shell.includes('PR" = "291'));
  assert.ok(!shell.includes('js/*|'));
});
console.log('PASS ' + passed + ' merge-guard test groups');
