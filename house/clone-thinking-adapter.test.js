'use strict';

const assert = require('assert');
const adapter = require('./clone-thinking-adapter.js');

const NOW = '2026-12-22T08:00:00.000Z';
const card = (id, role, provider, over) => Object.assign({
  schema_version: 1,
  participant_id: id,
  provider,
  representation: 'authorized_delegate',
  model_label: provider + ' test adapter',
  identity_state: 'adapter_verified',
  role,
  adapter_kind: 'provider_api',
  owner_id: 'owner-main',
  state: 'available',
  capabilities: ['proposal', 'cross_review', 'revision', 'synthesis'],
  context_allowlist: ['task_brief', 'approved_sources'],
  updated_at: NOW,
  adapter_evidence_ref: 'evidence:' + id,
}, over || {});

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok   clone-thinking-adapter: ' + name);
}

check('maps Raven to protocol-allowed architecture/review phases without changing participant authority', () => {
  const source = card('agent-raven-001', 'reviewer', 'claude');
  const before = JSON.stringify(source);
  const result = adapter.createAssignment('intj-raven', source);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.assignment.allowed_phases, ['cross_review']);
  assert.strictEqual(result.assignment.participant_id, source.participant_id);
  assert.deepStrictEqual(result.assignment.tools_granted, []);
  assert.strictEqual(JSON.stringify(source), before);
});

check('maps Lumen researcher to proposal, cross-review and revision phases', () => {
  const result = adapter.createAssignment('intp-lumen', card('agent-lumen-001', 'researcher', 'openai'));
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.assignment.allowed_phases, ['proposal', 'cross_review', 'revision']);
});

check('maps Vesper only to synthesis when the participant role permits synthesis', () => {
  const result = adapter.createAssignment('entj-vesper', card('agent-vesper-001', 'synthesis_chair', 'other'));
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.assignment.allowed_phases, ['synthesis']);
  assert.strictEqual(adapter.createAssignment('entj-vesper', card('agent-vesper-002', 'reviewer', 'claude')).ok, false);
});

check('maps Kiro only to the participant role allowed cross-review and revision', () => {
  const result = adapter.createAssignment('entp-kiro', card('agent-kiro-001', 'reviewer', 'claude'));
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.assignment.allowed_phases, ['cross_review']);
});

check('rejects mascot, unknown persona and unverified participant identities', () => {
  assert.strictEqual(adapter.createAssignment('nino-mascot', card('agent-mascot-001', 'researcher', 'claude')).ok, false);
  assert.strictEqual(adapter.createAssignment('unknown-persona', card('agent-unknown-001', 'researcher', 'claude')).ok, false);
  assert.strictEqual(adapter.createAssignment('intp-lumen', card('agent-unverified-001', 'researcher', 'claude', { identity_state: 'declared', adapter_evidence_ref: undefined })).ok, false);
});

check('rejects unavailable, malformed and provider-role-mismatched participants', () => {
  assert.strictEqual(adapter.createAssignment('intp-lumen', card('agent-away-001', 'researcher', 'claude', { state: 'unavailable' })).ok, false);
  assert.strictEqual(adapter.createAssignment('intp-lumen', card('agent-invalid-001', 'claude_delegate', 'openai')).ok, false);
  assert.strictEqual(adapter.createAssignment('intp-lumen', null).ok, false);
});

check('creates a bounded, unique roster without assigning tools or widening context', () => {
  const result = adapter.createRoster([
    { persona_id: 'intj-raven', participant_card: card('agent-raven-002', 'reviewer', 'claude') },
    { persona_id: 'intp-lumen', participant_card: card('agent-lumen-002', 'researcher', 'openai') },
    { persona_id: 'entj-vesper', participant_card: card('agent-vesper-003', 'synthesis_chair', 'other') },
    { persona_id: 'entp-kiro', participant_card: card('agent-kiro-002', 'reviewer', 'claude') },
  ]);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.assignments.length, 4);
  assert.ok(result.assignments.every(item => item.tools_granted.length === 0));
  assert.ok(result.assignments.every(item => item.context_allowlist.length === 2));
});

check('rejects duplicate personas, duplicate participants and partial rosters', () => {
  const same = card('agent-duplicate-001', 'researcher', 'claude');
  assert.strictEqual(adapter.createRoster([
    { persona_id: 'intp-lumen', participant_card: same },
    { persona_id: 'intp-lumen', participant_card: card('agent-lumen-003', 'researcher', 'claude') },
  ]).ok, false);
  assert.strictEqual(adapter.createRoster([
    { persona_id: 'intp-lumen', participant_card: same },
    { persona_id: 'entp-kiro', participant_card: same },
  ]).ok, false);
  assert.strictEqual(adapter.createRoster([
    { persona_id: 'intp-lumen', participant_card: same },
    { persona_id: 'entj-vesper', participant_card: card('agent-vesper-004', 'reviewer', 'claude') },
  ]).ok, false);
  assert.strictEqual(adapter.createRoster([]).ok, false);
});

console.log('PASS ' + passed + ' Clone Thinking adapter checks');
