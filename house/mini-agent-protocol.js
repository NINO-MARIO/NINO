'use strict';

// Pure protocol contracts for bounded Mini-Agent Council conversations.
// This module never calls providers, opens sessions, grants tools, or injects context.
const bus = require('./conversation-bus.js');

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const PROVIDERS = new Set(['claude', 'openai', 'local', 'human', 'other']);
const REPRESENTATIONS = new Set(['authorized_delegate', 'local_model', 'human_operator']);
const IDENTITY_STATES = new Set(['declared', 'adapter_verified', 'unverified']);
const ROLES = new Set(['claude_delegate', 'chatgpt_delegate', 'researcher', 'reviewer', 'synthesis_chair', 'human_owner']);
const ADAPTER_KINDS = new Set(['provider_api', 'local_model', 'human']);
const PARTICIPANT_STATES = new Set(['available', 'unavailable', 'retired']);
const CONTEXT_CLASSES = new Set(['task_brief', 'approved_sources', 'project_decisions', 'public_thread_messages', 'lesson_summaries', 'repo_metadata', 'bounded_code_excerpt']);
const TURN_PHASES = new Set(['proposal', 'cross_review', 'revision', 'synthesis', 'owner_decision']);
const SESSION_STATES = ['proposed', 'collecting', 'cross_review', 'revision', 'synthesized', 'closed', 'cancelled'];
const MAX_PARTICIPANTS = 8;
const MAX_TURNS = 32;
const MAX_PARENT_TURNS = 8;
const MAX_EVIDENCE = 8;
const MAX_CONTENT = 6000;
const MAX_NOTE = 1200;
const ROLE_PHASES = {
  claude_delegate: ['proposal', 'cross_review', 'revision'],
  chatgpt_delegate: ['proposal', 'cross_review', 'revision'],
  researcher: ['proposal', 'cross_review', 'revision'],
  reviewer: ['cross_review'],
  synthesis_chair: ['synthesis'],
  human_owner: ['owner_decision'],
};

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function validId(value) { return typeof value === 'string' && ID_RE.test(value); }
function validText(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function exactKeys(value, allowed, errors) {
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
}
function stringList(value, maxItems, maxLength, label, errors) {
  if (!Array.isArray(value) || value.length > maxItems ||
      value.some(item => typeof item !== 'string' || item.length < 1 || item.length > maxLength) ||
      (Array.isArray(value) && new Set(value).size !== value.length)) {
    errors.push(label + ' must be a bounded list of unique strings');
  }
}
function result(errors) { return { ok: errors.length === 0, errors }; }

function validateParticipantCard(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['participant card must be an object'] };
  const required = ['schema_version', 'participant_id', 'provider', 'representation', 'model_label', 'identity_state', 'role', 'adapter_kind', 'owner_id', 'state', 'capabilities', 'context_allowlist', 'updated_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validId(value.participant_id) || !validId(value.owner_id)) errors.push('participant or owner id is invalid');
  if (!PROVIDERS.has(value.provider)) errors.push('provider is invalid');
  if (!REPRESENTATIONS.has(value.representation)) errors.push('representation is invalid');
  if (!validText(value.model_label, 120)) errors.push('model_label is invalid');
  if (!IDENTITY_STATES.has(value.identity_state)) errors.push('identity_state is invalid');
  if (!ROLES.has(value.role)) errors.push('role is invalid');
  if (!ADAPTER_KINDS.has(value.adapter_kind)) errors.push('adapter_kind is invalid');
  if (!PARTICIPANT_STATES.has(value.state)) errors.push('state is invalid');
  stringList(value.capabilities, 24, 64, 'capabilities', errors);
  stringList(value.context_allowlist, 16, 80, 'context_allowlist', errors);
  if (Array.isArray(value.context_allowlist) && value.context_allowlist.some(item => !CONTEXT_CLASSES.has(item))) errors.push('context_allowlist contains an unrecognized or private context class');
  if (value.role === 'claude_delegate' && value.provider !== 'claude') errors.push('claude_delegate must identify provider claude');
  if (value.role === 'chatgpt_delegate' && value.provider !== 'openai') errors.push('chatgpt_delegate must identify provider openai');
  if (value.role === 'human_owner' && value.provider !== 'human') errors.push('human_owner must identify provider human');
  if ((value.adapter_kind === 'provider_api' && value.representation !== 'authorized_delegate') || (value.adapter_kind === 'local_model' && value.representation !== 'local_model') || (value.adapter_kind === 'human' && value.representation !== 'human_operator')) errors.push('representation does not match adapter_kind');
  if (!bus.isRfc3339Timestamp(value.updated_at)) errors.push('updated_at is invalid');
  exactKeys(value, new Set(required.concat(['adapter_evidence_ref'])), errors);
  if (value.adapter_evidence_ref !== undefined && !validText(value.adapter_evidence_ref, 2048)) errors.push('adapter_evidence_ref is invalid');
  if (value.identity_state === 'adapter_verified' && value.adapter_evidence_ref === undefined) errors.push('adapter_verified requires an evidence reference');
  // A declared identity is metadata, not cryptographic proof of provider/model identity.
  return result(errors);
}

function validateTurn(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['council turn must be an object'] };
  const required = ['schema_version', 'turn_id', 'session_id', 'participant_id', 'phase', 'round', 'sequence', 'created_at', 'content', 'evidence_refs', 'uncertainties', 'parent_turn_ids'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  ['turn_id', 'session_id', 'participant_id'].forEach(key => { if (!validId(value[key])) errors.push(key + ' is invalid'); });
  if (!TURN_PHASES.has(value.phase)) errors.push('phase is invalid');
  if (!Number.isSafeInteger(value.round) || value.round < 1 || value.round > 2) errors.push('round must be 1 or 2');
  if (!Number.isSafeInteger(value.sequence) || value.sequence < 1) errors.push('sequence must be a positive safe integer');
  if (!bus.isRfc3339Timestamp(value.created_at)) errors.push('created_at is invalid');
  if (!validText(value.content, MAX_CONTENT)) errors.push('content is invalid or too long');
  stringList(value.evidence_refs, MAX_EVIDENCE, 2048, 'evidence_refs', errors);
  if (value.phase !== 'proposal' && Array.isArray(value.evidence_refs) && value.evidence_refs.length === 0) errors.push('non-proposal turns require evidence references');
  stringList(value.uncertainties, 12, MAX_NOTE, 'uncertainties', errors);
  stringList(value.parent_turn_ids, MAX_PARENT_TURNS, 128, 'parent_turn_ids', errors);
  if (Array.isArray(value.parent_turn_ids) && value.parent_turn_ids.includes(value.turn_id)) errors.push('turn cannot cite itself as a parent');
  exactKeys(value, new Set(required.concat(['confidence', 'decision_recommendation'])), errors);
  if (value.confidence !== undefined && (typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1)) errors.push('confidence must be between 0 and 1');
  if (value.decision_recommendation !== undefined && !['accept', 'revise', 'reject', 'defer', 'no_position'].includes(value.decision_recommendation)) errors.push('decision_recommendation is invalid');
  return result(errors);
}

function validateSession(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['council session must be an object'] };
  const required = ['schema_version', 'session_id', 'thread_id', 'objective', 'created_at', 'updated_at', 'status', 'participants', 'max_rounds', 'turn_count'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validId(value.session_id) || !validId(value.thread_id)) errors.push('session or thread id is invalid');
  if (!validText(value.objective, 4000)) errors.push('objective is invalid');
  if (!bus.isRfc3339Timestamp(value.created_at) || !bus.isRfc3339Timestamp(value.updated_at) ||
      (bus.isRfc3339Timestamp(value.created_at) && bus.isRfc3339Timestamp(value.updated_at) && Date.parse(value.updated_at) < Date.parse(value.created_at))) errors.push('session timestamps are invalid or non-monotonic');
  if (!SESSION_STATES.includes(value.status)) errors.push('status is invalid');
  if (!Array.isArray(value.participants) || value.participants.length < 2 || value.participants.length > MAX_PARTICIPANTS) {
    errors.push('participants must contain 2 to ' + MAX_PARTICIPANTS + ' participant cards');
  } else {
    const seen = new Set();
    value.participants.forEach((participant, index) => {
      const checked = validateParticipantCard(participant);
      if (!checked.ok) errors.push('participants[' + index + ']: ' + checked.errors.join(', '));
      else if (seen.has(participant.participant_id)) errors.push('duplicate participant_id ' + participant.participant_id);
      else seen.add(participant.participant_id);
    });
  }
  if (!Number.isSafeInteger(value.max_rounds) || value.max_rounds < 1 || value.max_rounds > 2) errors.push('max_rounds must be 1 or 2');
  if (!Number.isSafeInteger(value.turn_count) || value.turn_count < 0 || value.turn_count > MAX_TURNS) errors.push('turn_count is invalid');
  exactKeys(value, new Set(required.concat(['budget_ref', 'summary_ref', 'transition_evidence_ref'])), errors);
  if (value.budget_ref !== undefined && !validText(value.budget_ref, 2048)) errors.push('budget_ref is invalid');
  if (value.summary_ref !== undefined && !validText(value.summary_ref, 2048)) errors.push('summary_ref is invalid');
  if (value.transition_evidence_ref !== undefined && value.transition_evidence_ref !== null && !validText(value.transition_evidence_ref, 2048)) errors.push('transition_evidence_ref is invalid');
  return result(errors);
}

function validateTranscript(session, turns) {
  const errors = [];
  const checkedSession = validateSession(session);
  if (!checkedSession.ok) return { ok: false, errors: checkedSession.errors };
  if (!Array.isArray(turns) || turns.length > MAX_TURNS) return { ok: false, errors: ['turns must be an array within the turn limit'] };
  const participantIds = new Set(session.participants.map(item => item.participant_id));
  const turnIds = new Set();
  const turnsById = new Map();
  let previousSequence = 0;
  let previousTime = Date.parse(session.created_at);
  turns.forEach((turn, index) => {
    const checked = validateTurn(turn);
    if (!checked.ok) { errors.push('turns[' + index + ']: ' + checked.errors.join(', ')); return; }
    if (turn.session_id !== session.session_id) errors.push('turns[' + index + '] belongs to another session');
    if (turn.round > session.max_rounds) errors.push('turn round exceeds the session max_rounds');
    if (!participantIds.has(turn.participant_id)) errors.push('turns[' + index + '] participant is not in this session');
    const participant = session.participants.find(item => item.participant_id === turn.participant_id);
    if (participant && !(ROLE_PHASES[participant.role] || []).includes(turn.phase)) errors.push('turns[' + index + '] phase is not allowed for participant role');
    if (turnIds.has(turn.turn_id)) errors.push('duplicate turn_id ' + turn.turn_id);
    turnIds.add(turn.turn_id);
    if (turn.sequence !== previousSequence + 1) errors.push('turn sequence must be contiguous and ordered');
    if (Date.parse(turn.created_at) < previousTime) errors.push('turn timestamps must be monotonic');
    if (turn.parent_turn_ids.some(parent => !turnIds.has(parent))) errors.push('turn parent must refer to an earlier turn in this transcript');
    const parents = turn.parent_turn_ids.map(parent => turnsById.get(parent)).filter(Boolean);
    if (turn.phase === 'cross_review' && !parents.some(parent => ['proposal', 'revision'].includes(parent.phase) && parent.participant_id !== turn.participant_id)) errors.push('cross_review must reference another participant proposal or revision');
    if (turn.phase === 'revision' && !parents.some(parent => parent.phase === 'cross_review')) errors.push('revision must reference at least one cross_review turn');
    if (turn.phase === 'synthesis' && (!turns.slice(0, index).some(item => item.phase === 'proposal') || !turns.slice(0, index).some(item => item.phase === 'cross_review'))) errors.push('synthesis requires prior proposals and cross-review');
    if (turn.phase === 'owner_decision' && !parents.some(parent => parent.phase === 'synthesis')) errors.push('owner_decision must reference a synthesis turn');
    previousSequence = turn.sequence;
    previousTime = Date.parse(turn.created_at);
    turnsById.set(turn.turn_id, turn);
  });
  if (turns.length && Date.parse(session.updated_at) < previousTime) errors.push('session updated_at must be at or after its latest turn');
  if (session.turn_count !== turns.length) errors.push('session turn_count does not match transcript length');
  return result(errors);
}

function appendTurn(session, turns, turn) {
  const checked = validateTranscript(session, turns);
  if (!checked.ok) return { ok: false, errors: checked.errors, session: null, turns: null };
  if (!turn || !bus.isRfc3339Timestamp(turn.created_at) || Date.parse(turn.created_at) < Date.parse(session.updated_at)) return { ok: false, errors: ['new turn timestamp must not precede the session update'], session: null, turns: null };
  const requiredStatus = { proposal: ['collecting'], cross_review: ['cross_review'], revision: ['revision'], synthesis: ['cross_review', 'revision'], owner_decision: ['synthesized'] };
  if (!(requiredStatus[turn.phase] || []).includes(session.status)) return { ok: false, errors: ['turn phase does not match current session status'], session: null, turns: null };
  const nextTurns = turns.concat([turn]);
  const nextSession = Object.assign({}, session, { turn_count: nextTurns.length, updated_at: turn.created_at });
  const nextCheck = validateTranscript(nextSession, nextTurns);
  if (!nextCheck.ok) return { ok: false, errors: nextCheck.errors, session: null, turns: null };
  return { ok: true, errors: [], session: nextSession, turns: nextTurns };
}

function advanceSession(session, nextStatus, updatedAt, evidenceRef) {
  const checked = validateSession(session);
  if (!checked.ok) return { ok: false, errors: checked.errors, value: null };
  const allowed = {
    proposed: ['collecting', 'cancelled'],
    collecting: ['cross_review', 'cancelled'],
    cross_review: ['revision', 'synthesized', 'cancelled'],
    revision: ['cross_review', 'synthesized', 'cancelled'],
    synthesized: ['closed'],
    closed: [],
    cancelled: [],
  };
  if (!(allowed[session.status] || []).includes(nextStatus)) return { ok: false, errors: ['session state transition is not allowed'], value: null };
  if (!bus.isRfc3339Timestamp(updatedAt) || Date.parse(updatedAt) < Date.parse(session.updated_at)) return { ok: false, errors: ['updated_at must be valid and monotonic'], value: null };
  if (nextStatus !== 'cancelled' && !validText(evidenceRef, 2048)) return { ok: false, errors: ['state transition requires an evidence reference'], value: null };
  return { ok: true, errors: [], value: Object.assign({}, session, { status: nextStatus, updated_at: updatedAt, transition_evidence_ref: evidenceRef || null }) };
}

module.exports = {
  PROVIDERS, REPRESENTATIONS, IDENTITY_STATES, ROLES, ADAPTER_KINDS, TURN_PHASES, SESSION_STATES, CONTEXT_CLASSES, ROLE_PHASES,
  MAX_PARTICIPANTS, MAX_TURNS, validateParticipantCard, validateTurn, validateSession,
  validateTranscript, appendTurn, advanceSession,
};
