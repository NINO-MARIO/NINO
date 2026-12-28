'use strict';

const assert = require('assert');
const path = require('path');
const council = require('./clone-thinking-personas.js');

const expected = [
  ['intj-raven', 'INTJ', 'Raven', 'strategy_architecture'],
  ['intp-lumen', 'INTP', 'Lumen', 'analysis_research'],
  ['entj-vesper', 'ENTJ', 'Vesper', 'planning_prioritization'],
  ['entp-kiro', 'ENTP', 'Kiro', 'challenge_alternatives'],
  ['nino-synthesis', null, 'NINO', 'synthesis_continuity'],
];

assert.deepStrictEqual(council.listPersonas().map(p => [p.id, p.mbti, p.name, p.duty]), expected);
assert.strictEqual(council.validatePersonaRoster(expected.map(p => p[0])).ok, true);
assert.strictEqual(council.validatePersonaRoster(['intj-raven']).ok, true);
assert.strictEqual(council.validatePersonaRoster(['intj-raven', 'intj-raven']).ok, false);
assert.strictEqual(council.validatePersonaRoster(['intj-raven', 'enfp-mira']).ok, false);
assert.strictEqual(council.validatePersonaRoster(['nino-synthesis']).ok, true);
assert.strictEqual(council.validatePersonaRoster([]).ok, false);
assert.strictEqual(council.getPersona('intp-lumen').name, 'Lumen');
assert.strictEqual(council.getPersona('nino-synthesis').name, 'NINO');
assert.strictEqual(council.isPurpleHouseType('INTJ'), true);
assert.strictEqual(council.isPurpleHouseType('ENTP'), true);
assert.strictEqual(council.isPurpleHouseType('ENFP'), false);
assert.strictEqual(council.MASCOT.mbti, null);
assert.strictEqual(council.MASCOT.mayAuthorCouncilTurns, true);
assert.strictEqual(council.MASCOT.id, 'nino-synthesis');
assert.strictEqual(council.isPurpleHouseType(null), false);
assert.deepStrictEqual(council.MASCOT.capabilities, []);

console.log('PASS Clone Thinking persona contract: 17 assertions');

const visualRoot = path.resolve(__dirname, '..');
const visualCheck = council.validateVisualRegistry(council.VISUAL_REGISTRY, visualRoot);
assert.strictEqual(visualCheck.ok, true, visualCheck.errors.join('; '));
assert.strictEqual(council.VISUAL_REGISTRY.roster.length, 5);
for (const entry of council.VISUAL_REGISTRY.roster) {
  assert.strictEqual(entry.portrait.status, 'unmapped');
  assert.strictEqual(entry.identity_card.status, 'not_verified');
  assert.strictEqual(council.resolveVisualAsset(entry.persona_id), null);
}
assert.strictEqual(council.resolveVisualAsset('unknown-persona'), null);

const badVisualOrder = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
[badVisualOrder.roster[0], badVisualOrder.roster[1]] = [badVisualOrder.roster[1], badVisualOrder.roster[0]];
assert.strictEqual(council.validateVisualRegistry(badVisualOrder, visualRoot).ok, false);
const wrongVisualName = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
wrongVisualName.roster[0].name = 'Not Raven';
assert.strictEqual(council.validateVisualRegistry(wrongVisualName, visualRoot).ok, false);
const guessedVisual = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
guessedVisual.roster[0].portrait = { status: 'verified', asset_path: 'https://example.com/raven.png', git_blob_sha: 'a'.repeat(40) };
assert.strictEqual(council.validateVisualRegistry(guessedVisual, visualRoot).ok, false);
assert.strictEqual(council.resolveVisualAsset('intj-raven', guessedVisual), null);
const inventedVisual = JSON.parse(JSON.stringify(council.VISUAL_REGISTRY));
inventedVisual.roster[0].identity_card = { status: 'not_verified', visual_traits: { hair: 'pink' } };
assert.strictEqual(council.validateVisualRegistry(inventedVisual, visualRoot).ok, false);

console.log('PASS Council visual registry: canonical roster, fail-closed resolution, and asset integrity');


const reportEvidence = [{ evidence_id: 'ev-council-001', kind: 'ci', source: 'exact-head-check', observed_at: '2026-12-23T13:00:00Z', sha: 'a'.repeat(40), summary: 'Focused report contract test evidence' }];
const reportRoles = council.buildCouncilReportTemplate().map(role => Object.assign(role, {
  mission: 'Complete the assigned perspective',
  method: ['Inspect pinned task evidence', 'Record findings and unknowns'],
  cautions: ['Do not infer missing facts', 'Do not exceed role authority'],
  acceptance: [{ criterion: 'All required findings are evidence-backed', status: 'passed', evidence_refs: ['ev-council-001'] }],
  evidence_refs: ['ev-council-001'],
  ...(role.persona_id === 'nino-synthesis' ? { recommended_sources: [{
    title: 'GitHub Actions documentation', url: 'https://docs.github.com/en/actions',
    source_type: 'official_documentation', why_relevant: 'Primary source for GitHub conveyor behavior',
    verify_for: 'Confirm exact workflow event and status-check behavior',
  }] } : {}),
}));
const reportFixture = { schema_version: 1, task_id: 'council-report-test', observed_at: '2026-12-23T13:00:00Z', roles: reportRoles, evidence: reportEvidence };
assert.strictEqual(council.validateCouncilReport(reportFixture).ok, true);
assert.strictEqual(council.validateCouncilReport(reportFixture).completion_percent, 100);
assert.strictEqual(council.validateCouncilReport(Object.assign({}, reportFixture, { roles: reportRoles.slice(0, 4) })).ok, false);
const reportWithoutProof = JSON.parse(JSON.stringify(reportFixture));
reportWithoutProof.roles[0].acceptance[0].evidence_refs = [];
assert.strictEqual(council.validateCouncilReport(reportWithoutProof).ok, false);
const reportBadSource = JSON.parse(JSON.stringify(reportFixture));
reportBadSource.roles[4].recommended_sources[0].url = 'javascript:alert(1)';
assert.strictEqual(council.validateCouncilReport(reportBadSource).ok, false);
const baseReady = council.evaluateCouncilBaseReadiness({
  candidate_head_sha: 'a'.repeat(40), observed_base_sha: 'b'.repeat(40), current_target_sha: 'c'.repeat(40),
  has_conflicts: false, dependencies_ready: true, candidate_parent_verified: true, diff_reviewed: true,
  exact_head_checks_passed: true, checks_sha: 'a'.repeat(40), current_target_confirmed: true, protected_path_reviewed: true,
});
assert.strictEqual(baseReady.state, council.COUNCIL_BASE_STATES.READY_FOR_RETARGET_REVIEW);
assert.strictEqual(baseReady.merge_allowed, false);
const baseBlocked = council.evaluateCouncilBaseReadiness({
  candidate_head_sha: 'a'.repeat(40), observed_base_sha: 'b'.repeat(40), current_target_sha: 'c'.repeat(40),
  has_conflicts: false, dependencies_ready: true, candidate_parent_verified: true, diff_reviewed: true,
  exact_head_checks_passed: true, checks_sha: 'd'.repeat(40), current_target_confirmed: true, protected_path_reviewed: true,
});
assert.strictEqual(baseBlocked.state, council.COUNCIL_BASE_STATES.BLOCKED);
const baseCurrent = council.evaluateCouncilBaseReadiness({
  candidate_head_sha: 'a'.repeat(40), observed_base_sha: 'c'.repeat(40), current_target_sha: 'c'.repeat(40),
});
assert.strictEqual(baseCurrent.state, council.COUNCIL_BASE_STATES.ALREADY_ON_TARGET);

console.log('PASS Council reporting contract: five roles, evidence-backed 100%, NINO sources, and base readiness');
