'use strict';

const assert = require('assert');
const reportBuilder = require('./repo-work-council-report.js');

const SHA = 'c'.repeat(40);
const NOW = '2026-12-23T08:00:00.000Z';
const catalog = [
  { evidence_id: 'ev-source', kind: 'source', reference: 'house/repo-work-council.js', claim: 'Validator source at the checkpoint head.', status: 'verified', observed_at: NOW, revision_sha: SHA },
  { evidence_id: 'ev-test', kind: 'test', reference: 'house/repo-work-council.test.js', claim: 'Council contract tests at the checkpoint head.', status: 'verified', observed_at: NOW, revision_sha: SHA },
  { evidence_id: 'ev-ci', kind: 'workflow', reference: 'workflow:house-run-77', claim: 'House checks for the checkpoint head.', status: 'verified', observed_at: NOW, revision_sha: SHA, run_id: '77', conclusion: 'success' },
];
const turns = [
  { turn_id: 'raven', sequence: 1, persona_id: 'intj-raven', phase: 'architecture', content: 'The report projection can reuse the existing five-turn contract.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: [] },
  { turn_id: 'lumen', sequence: 2, persona_id: 'intp-lumen', phase: 'evidence', content: 'The source and regression suite are available at the pinned revision.', evidence_refs: ['ev-source', 'ev-test'], uncertainties: [], responds_to: ['raven'] },
  { turn_id: 'vesper', sequence: 3, persona_id: 'entj-vesper', phase: 'planning', content: 'Add a read-only report projection and focused tests.', evidence_refs: ['ev-test'], uncertainties: [], responds_to: ['raven', 'lumen'] },
  { turn_id: 'kiro', sequence: 4, persona_id: 'entp-kiro', phase: 'challenge', content: 'Reject stale revisions and workflow conclusions other than success.', evidence_refs: ['ev-ci'], uncertainties: [], responds_to: ['raven', 'lumen', 'vesper'] },
  { turn_id: 'nino', sequence: 5, persona_id: 'nino-synthesis', phase: 'synthesis', content: 'Reconcile the four perspectives and report only what the evidence supports.', evidence_refs: ['ev-source', 'ev-ci'], uncertainties: [], responds_to: ['raven', 'lumen', 'vesper', 'kiro'] },
];
function checkpoint(overrides) {
  return Object.assign({
    schema_version: 2, checkpoint_id: 'checkpoint-report-1', task_id: 'task-report-1',
    repository: 'NINO-MARIO/NINO', branch: 'feat/report', base_sha: 'a'.repeat(40),
    head_sha: SHA, updated_at: NOW, risk_tier: 1,
    allowed_paths: ['house/repo-work-council-report.js'], turns,
    evidence_catalog: catalog,
    synthesis: { decision: 'continue', summary: 'Proceed only when the live report confirms all five roles.', next_action: 'implement_candidate', evidence_refs: ['ev-source', 'ev-ci'], unresolved: [], dissent: [] },
  }, overrides || {});
}
const observations = [
  { evidence_id: 'ev-source', reference: catalog[0].reference, claim: catalog[0].claim, revision_sha: SHA, observed_at: '2026-12-23T08:01:00.000Z' },
  { evidence_id: 'ev-test', reference: catalog[1].reference, claim: catalog[1].claim, revision_sha: SHA, observed_at: '2026-12-23T08:01:00.000Z' },
  { evidence_id: 'ev-ci', reference: catalog[2].reference, claim: catalog[2].claim, revision_sha: SHA, run_id: '77', conclusion: 'success', observed_at: '2026-12-23T08:02:00.000Z' },
];

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   repo-work-council-report: ' + name); }

check('reports all five named roles with exact live evidence coverage', () => {
  const result = reportBuilder.buildReport(checkpoint(), observations, ['77']);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.report.turns.length, 5);
  assert.strictEqual(result.report.turns[4].role.startsWith('NINO'), true);
  assert.strictEqual(result.report.evidence_summary.evidence_backed, true);
  assert.strictEqual(result.report.effective_state.can_continue, true);
});
check('does not call catalog labels alone live-verified evidence', () => {
  const result = reportBuilder.buildReport(checkpoint(), [], ['77']);
  assert.strictEqual(result.report.evidence_summary.evidence_backed, false);
  assert.strictEqual(result.report.effective_state.can_continue, false);
  assert.strictEqual(result.report.effective_state.status, 'evidence_incomplete');
});
check('rejects observations tied to a different commit SHA', () => {
  const stale = observations.map(item => Object.assign({}, item));
  stale[0].revision_sha = 'b'.repeat(40);
  const result = reportBuilder.buildReport(checkpoint(), stale, ['77']);
  assert.strictEqual(result.report.turns[0].evidence[0].status, 'stale');
  assert.strictEqual(result.report.effective_state.can_continue, false);
});
check('reports skipped or failed workflow as observed but not passed', () => {
  const skippedCatalog = catalog.map(item => Object.assign({}, item));
  skippedCatalog[2].conclusion = 'skipped';
  const skippedObservation = observations.map(item => Object.assign({}, item));
  skippedObservation[2].conclusion = 'skipped';
  const result = reportBuilder.buildReport(checkpoint({ evidence_catalog: skippedCatalog }), skippedObservation, ['77']);
  assert.strictEqual(result.report.required_workflows[0].passed, false);
  assert.strictEqual(result.report.effective_state.can_continue, false);
});
check('does not continue when a required workflow run is absent', () => {
  const result = reportBuilder.buildReport(checkpoint(), observations, ['missing-run']);
  assert.strictEqual(result.report.required_workflows[0].status, 'missing');
  assert.strictEqual(result.report.effective_state.can_continue, false);
});
check('keeps inferred and unknown catalog records visibly unverified', () => {
  const inferred = catalog.map(item => Object.assign({}, item));
  inferred[0].status = 'inferred';
  const result = reportBuilder.buildReport(checkpoint({ evidence_catalog: inferred }), observations, ['77']);
  assert.strictEqual(result.report.turns[0].evidence[0].status, 'inferred');
  assert.strictEqual(result.report.evidence_summary.evidence_backed, false);
});
check('rejects duplicate, foreign, and malformed observation entries', () => {
  assert.strictEqual(reportBuilder.buildReport(checkpoint(), [observations[0], observations[0]]).ok, false);
  assert.strictEqual(reportBuilder.buildReport(checkpoint(), [Object.assign({}, observations[0], { evidence_id: 'foreign' })]).ok, false);
  assert.strictEqual(reportBuilder.buildReport(checkpoint(), [Object.assign({}, observations[0], { unexpected: true })]).report.turns[0].evidence[0].status, 'mismatch');
});
check('rejects impossible observation timestamps and ambiguous required workflow run IDs', () => {
  const invalidTime = observations.map(item => Object.assign({}, item));
  invalidTime[0].observed_at = '2026-02-30T08:01:00.000Z';
  const invalidReport = reportBuilder.buildReport(checkpoint(), invalidTime, ['77']);
  assert.strictEqual(invalidReport.report.turns[0].evidence[0].status, 'mismatch');
  const duplicatedCatalog = catalog.concat([Object.assign({}, catalog[2], { evidence_id: 'ev-ci-duplicate' })]);
  const ambiguous = reportBuilder.buildReport(checkpoint({ evidence_catalog: duplicatedCatalog }), observations, ['77']);
  assert.strictEqual(ambiguous.report.required_workflows[0].status, 'ambiguous');
  assert.strictEqual(ambiguous.report.effective_state.can_continue, false);
});
check('validates required workflow run ID input', () => {
  assert.strictEqual(reportBuilder.buildReport(checkpoint(), observations, ['77', '77']).ok, false);
  assert.strictEqual(reportBuilder.buildReport(checkpoint(), observations, Array(17).fill('x')).ok, false);
});
check('keeps dissent visible and blocks continuation while material dissent is unresolved', () => {
  const c = checkpoint({
    synthesis: {
      decision: 'blocked', summary: 'A material disagreement remains unresolved.', next_action: 'stop',
      evidence_refs: ['ev-source', 'ev-ci'], unresolved: ['Evidence freshness concern remains unresolved.'],
      dissent: [{ turn_id: 'kiro', position: 'A freshness check may be insufficient.', disposition: 'unresolved', rationale: 'The source does not show a trusted freshness guarantee.', evidence_refs: ['ev-test'] }],
    },
  });
  const result = reportBuilder.buildReport(c, observations, ['77']);
  assert.strictEqual(result.report.synthesis.dissent[0].disposition, 'unresolved');
  assert.strictEqual(result.report.effective_state.can_continue, false);
  assert.strictEqual(result.report.effective_state.status, 'blocked');
});
check('does not continue or complete while synthesis has unresolved items', () => {
  const c = checkpoint({ synthesis: { decision: 'continue', summary: 'An open issue remains.', next_action: 'inspect', evidence_refs: ['ev-source', 'ev-ci'], unresolved: ['The required owner confirmation is still missing.'], dissent: [] } });
  const result = reportBuilder.buildReport(c, observations, ['77']);
  assert.strictEqual(result.report.evidence_summary.unresolved_items, true);
  assert.strictEqual(result.report.effective_state.can_continue, false);
  assert.strictEqual(result.report.effective_state.status, 'evidence_incomplete');
});
check('schema v1 remains valid but is never falsely labelled evidence-backed', () => {
  const v1 = checkpoint({ schema_version: 1, synthesis: { decision: 'continue', summary: 'Legacy checkpoint remains readable.', next_action: 'inspect', evidence_refs: ['legacy:reference'], unresolved: [] } });
  delete v1.evidence_catalog;
  const result = reportBuilder.buildReport(v1, [], []);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.report.evidence_summary.evidence_backed, false);
  assert.strictEqual(result.report.effective_state.can_continue, false);
});

console.log('PASS ' + passed + ' repository work council report checks');
