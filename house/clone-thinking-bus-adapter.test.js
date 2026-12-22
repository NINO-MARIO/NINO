'use strict';

const assert = require('assert');
const bus = require('./conversation-bus.js');
const adapter = require('./clone-thinking-adapter.js');
const busAdapter = require('./clone-thinking-bus-adapter.js');

const NOW = '2026-12-22T09:30:00.000Z';
const card = (id, role, provider) => ({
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
});

function proposedSession() {
  return adapter.createSession({
    session_id: 'council-bus-session-001',
    thread_id: 'house-thread-bus-001',
    objective: 'PRIVATE_INTERNAL_OBJECTIVE_MUST_NOT_LEAVE_SESSION',
    created_at: NOW,
    entries: [
      { persona_id: 'intp-lumen', participant_card: card('agent-bus-lumen', 'researcher', 'openai') },
      { persona_id: 'entj-vesper', participant_card: card('agent-bus-vesper', 'synthesis_chair', 'other') },
    ],
  });
}

function input(result, overrides) {
  return Object.assign({
    session: result.session,
    assignments: result.assignments,
    message_id: 'house-msg-council-001',
    sequence: 42,
    created_at: NOW,
    approved_summary: 'Review the approved House integration and report bounded findings.',
    approval_ref: 'owner-approval:house-task-001',
  }, overrides || {});
}

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok   clone-thinking-bus-adapter: ' + name);
}

check('creates a schema-valid House task envelope from a proposed Council session', () => {
  const session = proposedSession();
  assert.strictEqual(session.ok, true);
  const result = busAdapter.createEnvelope(input(session));
  assert.strictEqual(result.ok, true);
  assert.strictEqual(bus.validateEnvelope(result.envelope).ok, true);
  assert.strictEqual(result.envelope.sender, 'assistant');
  assert.strictEqual(result.envelope.lane, 'house');
  assert.strictEqual(result.envelope.kind, 'task');
  assert.strictEqual(result.envelope.requires_ack, true);
  assert.strictEqual(result.envelope.correlation_id, session.session.session_id);
  assert.deepStrictEqual(result.envelope.evidence, ['owner-approval:house-task-001']);
});

check('exports only an approved summary and bounded persona routing data', () => {
  const session = proposedSession();
  const result = busAdapter.createEnvelope(input(session));
  const payload = JSON.parse(result.envelope.content);
  assert.strictEqual(payload.approved_summary, 'Review the approved House integration and report bounded findings.');
  assert.strictEqual(result.envelope.content.includes('PRIVATE_INTERNAL_OBJECTIVE_MUST_NOT_LEAVE_SESSION'), false);
  assert.deepStrictEqual(payload.participants.map(item => item.persona_id), ['intp-lumen', 'entj-vesper']);
  payload.participants.forEach(item => {
    assert.deepStrictEqual(Object.keys(item).sort(), ['allowed_phases', 'participant_id', 'persona_id', 'role']);
  });
  assert.strictEqual(result.envelope.content.includes('context_allowlist'), false);
  assert.strictEqual(result.envelope.content.includes('capabilities'), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(payload, 'provider'), false);
});

check('requires caller-supplied message identity, sequence, timestamp and approval reference', () => {
  const session = proposedSession();
  assert.strictEqual(busAdapter.createEnvelope(input(session, { message_id: 'x' })).ok, false);
  assert.strictEqual(busAdapter.createEnvelope(input(session, { sequence: 0 })).ok, false);
  assert.strictEqual(busAdapter.createEnvelope(input(session, { created_at: 'not-a-time' })).ok, false);
  assert.strictEqual(busAdapter.createEnvelope(input(session, { approval_ref: '' })).ok, false);
  assert.strictEqual(busAdapter.createEnvelope(input(session, { provider_override: true })).ok, false);
});

check('rejects changed, duplicated or incomplete persona assignments', () => {
  const session = proposedSession();
  const changed = session.assignments.map(item => Object.assign({}, item));
  changed[0].allowed_phases = ['owner_decision'];
  assert.strictEqual(busAdapter.createEnvelope(input(session, { assignments: changed })).ok, false);

  const duplicate = [session.assignments[0], session.assignments[0]];
  assert.strictEqual(busAdapter.createEnvelope(input(session, { assignments: duplicate })).ok, false);

  assert.strictEqual(busAdapter.createEnvelope(input(session, { assignments: [session.assignments[0]] })).ok, false);
  const extra = session.assignments.map(item => Object.assign({}, item));
  extra[0].unexpected = true;
  assert.strictEqual(busAdapter.createEnvelope(input(session, { assignments: extra })).ok, false);

  const incomplete = session.assignments.map(item => Object.assign({}, item));
  delete incomplete[0].allowed_phases;
  assert.strictEqual(busAdapter.createEnvelope(input(session, { assignments: incomplete })).ok, false);
});

check('rejects sessions outside the proposed, zero-turn state', () => {
  const session = proposedSession();
  const advanced = Object.assign({}, session.session, { status: 'collecting' });
  assert.strictEqual(busAdapter.createEnvelope(input(session, { session: advanced })).ok, false);
});

check('returns immutable envelope metadata and does not invent a cursor sequence', () => {
  const session = proposedSession();
  const result = busAdapter.createEnvelope(input(session));
  assert.strictEqual(Object.isFrozen(result.envelope), true);
  assert.strictEqual(Object.isFrozen(result.envelope.evidence), true);
  assert.strictEqual(result.envelope.sequence, 42);
});

console.log('PASS ' + passed + ' Clone Thinking bus adapter checks');
