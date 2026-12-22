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

check('keeps the fifth NINO synthesis chair local and rejects unknown or unverified provider participants', () => {
  assert.strictEqual(adapter.createAssignment('nino-synthesis', card('agent-nino-001', 'synthesis_chair', 'other')).ok, false);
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
  const fiveExternal = adapter.createRoster([
    { persona_id: 'intj-raven', participant_card: card('agent-raven-005', 'reviewer', 'claude') },
    { persona_id: 'intp-lumen', participant_card: card('agent-lumen-005', 'researcher', 'openai') },
    { persona_id: 'entj-vesper', participant_card: card('agent-vesper-005', 'synthesis_chair', 'other') },
    { persona_id: 'entp-kiro', participant_card: card('agent-kiro-005', 'reviewer', 'claude') },
    { persona_id: 'nino-synthesis', participant_card: card('agent-nino-005', 'synthesis_chair', 'other') },
  ]);
  assert.strictEqual(fiveExternal.ok, false, 'NINO is local synthesis, not a fifth provider delegate');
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


check('composes a valid Mini-Agent session while preserving the separate persona assignment map', () => {
  const entries = [
    { persona_id: 'intp-lumen', participant_card: card('agent-session-lumen', 'researcher', 'openai') },
    { persona_id: 'entj-vesper', participant_card: card('agent-session-vesper', 'synthesis_chair', 'other') },
  ];
  const before = JSON.stringify(entries);
  const result = adapter.createSession({
    session_id: 'council-session-001',
    thread_id: 'house-thread-001',
    objective: 'Review the bounded House integration and identify missing runtime evidence.',
    created_at: NOW,
    entries,
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.session.status, 'proposed');
  assert.strictEqual(result.session.turn_count, 0);
  assert.strictEqual(result.session.participants.length, 2);
  assert.deepStrictEqual(result.assignments.map(item => item.persona_id), ['intp-lumen', 'entj-vesper']);
  assert.strictEqual(JSON.stringify(entries), before);
});

check('rejects one-person, malformed and unknown-field council session requests', () => {
  const one = [{ persona_id: 'intp-lumen', participant_card: card('agent-session-one', 'researcher', 'openai') }];
  assert.strictEqual(adapter.createSession({
    session_id: 'council-session-002', thread_id: 'house-thread-002',
    objective: 'A valid but undersized council session.', created_at: NOW, entries: one,
  }).ok, false);
  assert.strictEqual(adapter.createSession({
    session_id: 'x', thread_id: 'house-thread-003',
    objective: 'A valid objective for a session.', created_at: NOW,
    entries: [
      { persona_id: 'intp-lumen', participant_card: card('agent-session-bad-a', 'researcher', 'openai') },
      { persona_id: 'entj-vesper', participant_card: card('agent-session-bad-b', 'synthesis_chair', 'other') },
    ],
  }).ok, false);
  const two = [
    { persona_id: 'intp-lumen', participant_card: card('agent-session-extra-a', 'researcher', 'openai') },
    { persona_id: 'entj-vesper', participant_card: card('agent-session-extra-b', 'synthesis_chair', 'other') },
  ];
  assert.strictEqual(adapter.createSession({
    session_id: 'council-session-004', thread_id: 'house-thread-004',
    objective: 'A valid objective for a session.', created_at: NOW, entries: two, provider_override: true,
  }).ok, false);
});


check('rejects unknown roster-entry fields instead of silently discarding them', () => {
  const entries = [
    { persona_id: 'intp-lumen', participant_card: card('agent-entry-a', 'researcher', 'openai'), tools_granted: ['shell'] },
    { persona_id: 'entj-vesper', participant_card: card('agent-entry-b', 'synthesis_chair', 'other') },
  ];
  assert.strictEqual(adapter.createRoster(entries).ok, false);
  assert.strictEqual(adapter.createSession({
    session_id: 'council-session-entry-extra', thread_id: 'house-thread-entry-extra',
    objective: 'Reject undeclared entry fields.', created_at: NOW, entries,
  }).ok, false);
});

check('deep-freezes composed participant authority arrays', () => {
  const result = adapter.createSession({
    session_id: 'council-session-frozen', thread_id: 'house-thread-frozen',
    objective: 'Verify session participant data is immutable.', created_at: NOW,
    entries: [
      { persona_id: 'intp-lumen', participant_card: card('agent-frozen-a', 'researcher', 'openai') },
      { persona_id: 'entj-vesper', participant_card: card('agent-frozen-b', 'synthesis_chair', 'other') },
    ],
  });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(Object.isFrozen(result.session), true);
  assert.strictEqual(Object.isFrozen(result.session.participants), true);
  assert.strictEqual(Object.isFrozen(result.session.participants[0]), true);
  assert.strictEqual(Object.isFrozen(result.session.participants[0].capabilities), true);
  assert.strictEqual(Object.isFrozen(result.session.participants[0].context_allowlist), true);
});

console.log('PASS ' + passed + ' Clone Thinking adapter checks');
