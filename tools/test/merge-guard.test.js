// Tests for exact-head merge readiness, optional diagnostics, and ancestry proof.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  REQUIRED_CHECKS, OPTIONAL_CHECKS, FLUX_SIM, FLUX_SIM_VARIANTS, NDS_REQUIRED_CHECKS,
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
const allRequired = (withFlux, withNdsBrowser) => REQUIRED_CHECKS.map(name => run(name)).concat(withFlux ? FLUX_SIM_VARIANTS.map(name => run(name)) : [], withNdsBrowser ? NDS_REQUIRED_CHECKS.map(name => run(name)) : []);
const baseSha = 'a'.repeat(40);
const validPR = { state: 'open', draft: false, mergeable: true, changed_files: 2, ahead_by: 3, behind_by: 0, base_sha: baseSha, merge_base_sha: baseSha };

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   ' + name); }

check('all required exact-head checks succeed', () => {
  assert.strictEqual(judge(allRequired()).ok, true);
});
check('NDS Rust core requires the single current workflow check name', () => {
  const current = 'nds-core / Rust NDS core (native tests + WebAssembly)';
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
check('Android APK is a required check, not an optional publication check', () => {
  assert.ok(REQUIRED_CHECKS.includes('Android APK'));
  assert.ok(!OPTIONAL_CHECKS.has('Android APK'));
  assert.strictEqual(judge(allRequired().filter(x => x.name !== 'Android APK')).ok, false);
  assert.strictEqual(judge(allRequired().map(x => x.name === 'Android APK' ? run(x.name, 'completed', 'failure') : x)).ok, false);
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
check('Script Filter admission is always required; no historical bootstrap bypass', () => {
  assert.ok(REQUIRED_CHECKS.includes(TRUSTED_PR_SCRIPT_ADMISSION));
  assert.strictEqual(judge(allRequired().filter(x => x.name !== TRUSTED_PR_SCRIPT_ADMISSION)).ok, false);
  assert.strictEqual(judge(allRequired().map(x => x.name === TRUSTED_PR_SCRIPT_ADMISSION ? run(x.name, 'completed', 'skipped') : x)).ok, false);
});
check('Flux-Sim requires the complete API 34 and API 35 matrix when risk paths demand it', () => {
  assert.strictEqual(judge(allRequired().concat([run(FLUX_SIM_VARIANTS[0])]), { requireFluxSim: true }).ok, false);
  assert.strictEqual(judge(allRequired(true), { requireFluxSim: true }).ok, true);
  assert.strictEqual(judge(allRequired(true).map(x => FLUX_SIM_VARIANTS.includes(x.name) ? run(x.name, 'completed', 'failure') : x), { requireFluxSim: true }).ok, false);
  assert.strictEqual(judge(allRequired()).ok, true);
  assert.ok(FLUX_SIM.includes('Build sim APK'));
});
check('any observed NDS workflow result requires the complete browser and real-core matrix', () => {
  assert.strictEqual(NDS_REQUIRED_CHECKS.length, 6);
  assert.strictEqual(judge(allRequired()).ok, true, 'unrelated change must not inherit NDS browser checks');
  const partial = allRequired().concat([run(NDS_BROWSER_CHECKS[0], 'completed', 'success')]);
  assert.strictEqual(judge(partial).ok, false, 'a single observed NDS check must not hide missing matrix results');
  assert.strictEqual(judge(allRequired(false, true)).ok, true);
  for (const name of NDS_BROWSER_CHECKS) {
    assert.strictEqual(judge(allRequired(false, true).map(x => x.name === name ? run(name, 'completed', 'failure') : x)).ok, false, name);
    assert.strictEqual(judge(allRequired(false, true).map(x => x.name === name ? run(name, 'in_progress', null) : x)).ok, false, name + ' pending');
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
  assert.ok(shell.includes('--merge-base-sha="$MERGE_BASE_SHA"'));
  assert.ok(!shell.includes('PR" = "291'));
  assert.ok(shell.includes('--mergeable="$MERGEABLE"'));
  assert.ok(shell.includes('--require-nds-browser="$REQUIRE_NDS_BROWSER"'));
  assert.ok(shell.includes('games/nds/*'));
  assert.ok(NDS_BROWSER_CHECKS.includes('NDS real Rust core browser integration (Chromium)'));
  const fluxStart = shell.indexOf('case "$path" in');
  const fluxEnd = shell.indexOf('esac', fluxStart);
  assert.ok(fluxStart >= 0 && fluxEnd > fluxStart);
  assert.ok(!shell.slice(fluxStart, fluxEnd).includes('js/*|'), 'broad JS paths must not make Flux-Sim mandatory');
  assert.ok(shell.slice(fluxEnd).includes('js/*|'), 'NDS workflow paths must mirror its JS trigger');
});
// Run the existing downstream consumer regression from this already trusted test entrypoint.
require('./base-watchdog.test.js');
console.log('PASS ' + passed + ' merge-guard test groups');
