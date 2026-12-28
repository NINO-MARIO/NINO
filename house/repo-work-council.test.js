'use strict';

const assert = require('assert');
const council = require('./repo-work-council.js');

const NOW = '2026-12-23T05:00:00.000Z';
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const turns = [
  { turn_id: 'turn-raven', sequence: 1, persona_id: 'intj-raven', phase: 'architecture', content: 'Map the current structure and invariants.', evidence_refs: ['src:house/architecture'], uncertainties: [], responds_to: [] },
  { turn_id: 'turn-lumen', sequence: 2, persona_id: 'intp-lumen', phase: 'evidence', content: 'Check the cited source and identify missing evidence.', evidence_refs: ['src:house/protocol'], uncertainties: ['provider runtime not verified'], responds_to: ['turn-raven'] },
  { turn_id: 'turn-vesper', sequence: 3, persona_id: 'entj-vesper', phase: 'planning', content: 'Order the smallest safe implementation steps.', evidence_refs: ['src:tools/ci-gate'], uncertainties: [], responds_to: ['turn-raven', 'turn-lumen'] },
  { turn_id: 'turn-kiro', sequence: 4, persona_id: 'entp-kiro', phase: 'challenge', content: 'Challenge replay, stale-head, and authority edge cases.', evidence_refs: ['test:recovery-regression'], uncertainties: [], responds_to: ['turn-raven', 'turn-lumen', 'turn-vesper'] },
  { turn_id: 'turn-nino', sequence: 5, persona_id: 'nino-synthesis', phase: 'synthesis', content: 'Synthesize the four views and choose the next verified action.', evidence_refs: ['decision:checkpoint'], uncertainties: [], responds_to: ['turn-raven', 'turn-lumen', 'turn-vesper', 'turn-kiro'] },
];

function base(overrides) {
  return Object.assign({
    schema_version: 1,
    checkpoint_id: 'checkpoint-001',
    task_id: 'nino-task-001',
    repository: 'NINO-MARIO/NINO',
    branch: 'nino/work-council',
    base_sha: SHA_A,
    head_sha: SHA_B,
    updated_at: NOW,
    risk_tier: 1,
    allowed_paths: ['docs/CLONE_THINKING_COUNCIL_ARCHITECTURE.md', 'house/repo-work-council.js'],
    turns,
    synthesis: {
      decision: 'continue',
      summary: 'All five perspectives reviewed the same pinned evidence and agree on the next bounded implementation step.',
      next_action: 'implement_candidate',
      evidence_refs: ['sha:' + SHA_B, 'issue:166'],
      unresolved: [],
    },
  }, overrides || {});
}

function baseV2(overrides) {
  const evidence_catalog = [
    { evidence_id: 'ev-source', kind: 'source', reference: 'house/repo-work-council.js', claim: 'Council validator source at the pinned candidate revision.', status: 'verified', observed_at: NOW, revision_sha: SHA_B },
    { evidence_id: 'ev-test', kind: 'test', reference: 'house/repo-work-council.test.js', claim: 'Deterministic Council regression suite at the pinned candidate revision.', status: 'verified', observed_at: NOW, revision_sha: SHA_B },
    { evidence_id: 'ev-ci', kind: 'workflow', reference: 'workflow:fixture-run-001', claim: 'Synthetic workflow evidence fixture at the pinned candidate revision.', status: 'verified', observed_at: NOW, revision_sha: SHA_B, run_id: 'fixture-run-001', conclusion: 'success' },
  ];
  const refsByTurn = [
    ['ev-source'],
    ['ev-source', 'ev-test'],
    ['ev-source', 'ev-test'],
    ['ev-test', 'ev-ci'],
    ['ev-source', 'ev-ci'],
  ];
  const v2Turns = turns.map((turn, index) => Object.assign({}, turn, { evidence_refs: refsByTurn[index].slice() }));
  const synthesis = Object.assign({}, base().synthesis, { evidence_refs: ['ev-source', 'ev-ci'], dissent: [] });
  return Object.assign({}, base({
    schema_version: 2,
    turns: v2Turns,
    synthesis,
    evidence_catalog,
  }), overrides || {});
}

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok   repo-work-council: ' + name); }

check('accepts five ordered turns with explicit cross-references and NINO synthesis last', () => {
  const result = council.createCheckpoint(base());
  assert.strictEqual(result.ok, true, result.errors.join('; '));
  assert.strictEqual(result.checkpoint.turns.length, 5);
  assert.strictEqual(result.checkpoint.turns[4].persona_id, 'nino-synthesis');
  assert.strictEqual(Object.isFrozen(result.checkpoint.turns), true);
});

check('rejects missing or extra persona turns', () => {
  assert.strictEqual(council.validateTurns(turns.slice(0, 4)).ok, false);
  assert.strictEqual(council.validateTurns(turns.concat(turns[4])).ok, false);
});

check('rejects reordered, duplicated, or unknown persona identities', () => {
  const reordered = turns.slice(); [reordered[0], reordered[1]] = [reordered[1], reordered[0]];
  assert.strictEqual(council.validateTurns(reordered).ok, false);
  const duplicated = turns.slice(); duplicated[4] = Object.assign({}, duplicated[4], { persona_id: 'entp-kiro' });
  assert.strictEqual(council.validateTurns(duplicated).ok, false);
  const unknown = turns.slice(); unknown[4] = Object.assign({}, unknown[4], { persona_id: 'enfp-unknown' });
  assert.strictEqual(council.validateTurns(unknown).ok, false);
});

check('requires each later character to respond to every earlier perspective', () => {
  const incomplete = turns.map(turn => Object.assign({}, turn));
  incomplete[3].responds_to = ['turn-raven'];
  assert.strictEqual(council.validateTurns(incomplete).ok, false);
});

check('rejects evidence-free turns and synthesis', () => {
  const noTurnEvidence = turns.map(turn => Object.assign({}, turn));
  noTurnEvidence[1].evidence_refs = [];
  assert.strictEqual(council.validateTurns(noTurnEvidence).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ synthesis: Object.assign({}, base().synthesis, { evidence_refs: [] }) })).ok, false);
});

check('rejects references to future or unknown turns', () => {
  const invalid = turns.map(turn => Object.assign({}, turn));
  invalid[1].responds_to = ['turn-kiro'];
  assert.strictEqual(council.validateTurns(invalid).ok, false);
});

check('allows continuation for ordinary Tier 0/1 work without asking the owner', () => {
  assert.strictEqual(council.createCheckpoint(base()).ok, true);
});

check('requires a preauthorization reference for Tier 2 continuation', () => {
  assert.strictEqual(council.createCheckpoint(base({ risk_tier: 2 })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ risk_tier: 2, preauthorization_ref: 'issue:166' })).ok, true);
});

check('fails closed for Tier 3 continuation', () => {
  assert.strictEqual(council.createCheckpoint(base({ risk_tier: 3 })).ok, false);
  const needsOwner = Object.assign({}, base(), {
    risk_tier: 3,
    synthesis: { decision: 'needs_owner', summary: 'A scoped owner authorization is required.', next_action: 'stop', evidence_refs: ['policy:tier-3'], unresolved: ['approval'], approval_reason: 'This change would alter a permission boundary.' },
  });
  assert.strictEqual(council.createCheckpoint(needsOwner).ok, true);
});

check('fails closed when protected paths are in the candidate scope', () => {
  assert.strictEqual(council.createCheckpoint(base({ allowed_paths: ['.github/workflows/android.yml'] })).ok, false);
});

check('rejects privileged or unbounded next actions', () => {
  const synthesis = Object.assign({}, base().synthesis, { next_action: 'merge' });
  assert.strictEqual(council.createCheckpoint(base({ synthesis })).ok, false);
});

check('requires a reason and stop action when owner authorization is needed', () => {
  const synthesis = { decision: 'needs_owner', summary: 'Need authorization.', next_action: 'stop', evidence_refs: ['policy:tier-3'], unresolved: [], approval_reason: 'Permission scope would change.' };
  assert.strictEqual(council.createCheckpoint(base({ synthesis })).ok, true);
  assert.strictEqual(council.createCheckpoint(base({ synthesis: Object.assign({}, synthesis, { approval_reason: '' }) })).ok, false);
});

check('blocked checkpoints preserve unresolved items and never auto-continue', () => {
  const synthesis = { decision: 'blocked', summary: 'The required evidence is missing.', next_action: 'stop', evidence_refs: ['ci:missing'], unresolved: ['exact-head check has not completed'] };
  const result = council.createCheckpoint(base({ synthesis }));
  assert.strictEqual(result.ok, true);
  assert.strictEqual(council.resumeCheckpoint(result.checkpoint, base()).status, 'blocked');
});

check('resumes only when repository, branch, base and head all match exactly', () => {
  const checkpoint = council.createCheckpoint(base()).checkpoint;
  assert.deepStrictEqual(council.resumeCheckpoint(checkpoint, base()), { ok: true, status: 'ready_to_continue', next_action: 'implement_candidate' });
  assert.strictEqual(council.resumeCheckpoint(checkpoint, Object.assign({}, base(), { head_sha: SHA_A })).status, 'stale_checkpoint');
  assert.strictEqual(council.resumeCheckpoint(checkpoint, Object.assign({}, base(), { base_sha: SHA_B })).status, 'stale_checkpoint');
  assert.strictEqual(council.resumeCheckpoint(checkpoint, Object.assign({}, base(), { branch: 'main' })).status, 'stale_checkpoint');
});

check('complete checkpoints require evidence and never schedule another action', () => {
  const synthesis = { decision: 'complete', summary: 'The bounded task is complete.', next_action: 'stop', evidence_refs: ['ci:passed'], unresolved: [] };
  const result = council.createCheckpoint(base({ synthesis }));
  assert.strictEqual(result.ok, true);
  assert.strictEqual(council.resumeCheckpoint(result.checkpoint, base()).status, 'completed');
  assert.strictEqual(council.createCheckpoint(base({ synthesis: Object.assign({}, synthesis, { evidence_refs: [] }) })).ok, false);
});

check('rejects unsafe paths, malformed SHAs, impossible timestamps, secrets and unknown fields', () => {
  assert.strictEqual(council.createCheckpoint(base({ allowed_paths: ['../secrets'] })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ allowed_paths: ['house\\\\..\\\\secrets'] })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ allowed_paths: {} })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ head_sha: 'short' })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ updated_at: 'yesterday' })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ updated_at: '2026-02-30T12:00:00Z' })).ok, false);
  const leaked = turns.map(turn => Object.assign({}, turn));
  leaked[1].content = 'Credential ghp_' + 'a'.repeat(30);
  assert.strictEqual(council.createCheckpoint(base({ turns: leaked })).ok, false);
  assert.strictEqual(council.createCheckpoint(base({ extra_permission: true })).ok, false);
});

check('keeps schema v1 checkpoints backward-compatible', () => {
  assert.strictEqual(council.createCheckpoint(base()).ok, true);
});

check('accepts schema v2 with a typed, revision-bound evidence catalog', () => {
  const result = council.createCheckpoint(baseV2());
  assert.strictEqual(result.ok, true, result.errors.join('; '));
  assert.strictEqual(result.checkpoint.schema_version, 2);
  assert.strictEqual(Object.isFrozen(result.checkpoint.evidence_catalog), true);
  assert.strictEqual(Object.isFrozen(result.checkpoint.evidence_catalog[0]), true);
});

check('schema v2 rejects evidence references absent from its catalog', () => {
  const invalid = baseV2();
  invalid.turns[0].evidence_refs = ['ev-not-in-catalog'];
  assert.strictEqual(council.createCheckpoint(invalid).ok, false);
  const invalidSynthesis = baseV2();
  invalidSynthesis.synthesis.evidence_refs = ['ev-not-in-catalog'];
  assert.strictEqual(council.createCheckpoint(invalidSynthesis).ok, false);
});

check('schema v2 requires workflow evidence to bind a run, conclusion and exact revision', () => {
  const invalid = baseV2();
  invalid.evidence_catalog[2] = Object.assign({}, invalid.evidence_catalog[2], { run_id: undefined });
  assert.strictEqual(council.createCheckpoint(invalid).ok, false);
  const wrongRevision = baseV2();
  wrongRevision.evidence_catalog[2] = Object.assign({}, wrongRevision.evidence_catalog[2], { revision_sha: 'short' });
  assert.strictEqual(council.createCheckpoint(wrongRevision).ok, false);
});

check('schema v2 requires a catalog and rejects duplicate or unknown evidence records', () => {
  const missing = baseV2();
  delete missing.evidence_catalog;
  assert.strictEqual(council.createCheckpoint(missing).ok, false);
  const duplicate = baseV2();
  duplicate.evidence_catalog[1].evidence_id = 'ev-source';
  assert.strictEqual(council.createCheckpoint(duplicate).ok, false);
  const unknown = baseV2();
  unknown.evidence_catalog[0].extra = true;
  assert.strictEqual(council.createCheckpoint(unknown).ok, false);
});

check('preserves skipped workflow evidence as skipped rather than upgrading it to success', () => {
  const skipped = baseV2();
  skipped.evidence_catalog[2].conclusion = 'skipped';
  const result = council.createCheckpoint(skipped);
  assert.strictEqual(result.ok, true, result.errors.join('; '));
  assert.strictEqual(result.checkpoint.evidence_catalog[2].conclusion, 'skipped');
});

check('NINO records dissent disposition and cannot continue with unresolved dissent', () => {
  const unresolved = {
    turn_id: 'turn-kiro',
    position: 'The proposed path may silently accept a stale evidence snapshot.',
    disposition: 'unresolved',
    rationale: 'The current evidence does not demonstrate snapshot freshness.',
    evidence_refs: ['ev-test'],
  };
  const continueWithDissent = baseV2();
  continueWithDissent.synthesis.dissent = [unresolved];
  assert.strictEqual(council.createCheckpoint(continueWithDissent).ok, false);
  const blocked = baseV2();
  blocked.synthesis = Object.assign({}, blocked.synthesis, {
    decision: 'blocked',
    summary: 'A material challenge remains unresolved.',
    next_action: 'stop',
    unresolved: ['Evidence snapshot freshness is not established.'],
    dissent: [unresolved],
  });
  assert.strictEqual(council.createCheckpoint(blocked).ok, true);
});

check('rejects dissent attributed to NINO, unknown turns, or missing evidence', () => {
  const invalidPersona = baseV2();
  invalidPersona.synthesis.dissent = [{ turn_id: 'turn-nino', position: 'No dissent.', disposition: 'deferred', rationale: 'Not a prior reviewer.', evidence_refs: ['ev-test'] }];
  assert.strictEqual(council.createCheckpoint(invalidPersona).ok, false);
  const noEvidence = baseV2();
  noEvidence.synthesis.dissent = [{ turn_id: 'turn-kiro', position: 'Challenge.', disposition: 'deferred', rationale: 'Needs a traceable reason.', evidence_refs: [] }];
  assert.strictEqual(council.createCheckpoint(noEvidence).ok, false);
});

check('resume rejects changed risk tier, allowed paths, or preauthorization reference', () => {
  const ordinary = council.createCheckpoint(base()).checkpoint;
  assert.strictEqual(council.resumeCheckpoint(ordinary, Object.assign({}, base(), { risk_tier: 2 })).status, 'stale_checkpoint');
  assert.strictEqual(council.resumeCheckpoint(ordinary, Object.assign({}, base(), { allowed_paths: ['docs/other.md'] })).status, 'stale_checkpoint');
  const tierTwo = council.createCheckpoint(base({ risk_tier: 2, preauthorization_ref: 'issue:166' })).checkpoint;
  assert.strictEqual(council.resumeCheckpoint(tierTwo, Object.assign({}, base({ risk_tier: 2, preauthorization_ref: 'issue:167' }))).status, 'stale_checkpoint');
});

check('schema v2 resume rejects a changed evidence catalog even when repository SHAs match', () => {
  const checkpoint = council.createCheckpoint(baseV2()).checkpoint;
  const changed = baseV2();
  changed.evidence_catalog[0] = Object.assign({}, changed.evidence_catalog[0], { claim: 'A different claim.' });
  assert.strictEqual(council.resumeCheckpoint(checkpoint, changed).status, 'stale_checkpoint');
  assert.strictEqual(council.resumeCheckpoint(checkpoint, baseV2()).status, 'ready_to_continue');
});

console.log('PASS ' + passed + ' repository work council checks');
