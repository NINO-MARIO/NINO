'use strict';

// Compose Purple House presentation personas with the existing Mini-Agent protocol.
// This adapter is pure: it creates no provider sessions, grants no tools, and dispatches no work.
// identity_state/adapter_evidence_ref are upstream assertions; this module does not cryptographically authenticate a provider.
const personas = require('./clone-thinking-personas.js');
const protocol = require('./mini-agent-protocol.js');

const PERSONA_PHASES = Object.freeze({
  'intj-raven': Object.freeze(['proposal', 'cross_review', 'revision']),
  'intp-lumen': Object.freeze(['proposal', 'cross_review', 'revision']),
  'entj-vesper': Object.freeze(['proposal', 'synthesis']),
  'entp-kiro': Object.freeze(['cross_review', 'revision']),
});

function failure(errors) {
  return { ok: false, errors, assignment: null };
}

function createAssignment(personaId, participantCard) {
  const persona = personas.getPersona(personaId);
  if (!persona) return failure(['persona_id is not in the approved Purple House roster']);

  if (!PERSONA_PHASES[personaId]) {
    return failure(['NINO is the local repository synthesis chair, not a provider-backed Mini-Agent participant']);
  }

  const checked = protocol.validateParticipantCard(participantCard);
  if (!checked.ok) return failure(checked.errors.map(error => 'participant: ' + error));
  if (participantCard.state !== 'available') return failure(['participant must be available']);
  if (participantCard.identity_state !== 'adapter_verified') {
    return failure(['participant identity must be adapter_verified']);
  }

  const rolePhases = protocol.ROLE_PHASES[participantCard.role] || [];
  const allowedPhases = rolePhases.filter(phase => PERSONA_PHASES[personaId].includes(phase));
  if (allowedPhases.length === 0) {
    return failure(['participant role has no phase compatible with this persona duty']);
  }

  return {
    ok: true,
    errors: [],
    assignment: Object.freeze({
      schema_version: 1,
      persona_id: persona.id,
      mbti: persona.mbti,
      display_name: persona.name,
      duty: persona.duty,
      focus: persona.focus,
      interaction: persona.interaction,
      scene_cue: persona.sceneCue,
      participant_id: participantCard.participant_id,
      provider: participantCard.provider,
      role: participantCard.role,
      allowed_phases: Object.freeze(allowedPhases),
      context_allowlist: Object.freeze(participantCard.context_allowlist.slice()),
      authority_boundary: 'No authority is added. identity_state is an upstream adapter assertion, not cryptographic provider attestation; the Mini-Agent participant card and host enforcement remain authoritative.',
      tools_granted: Object.freeze([]),
    }),
  };
}

function createRoster(entries) {
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 4) {
    return { ok: false, errors: ['roster must contain 1 to 4 provider-backed persona assignments'], assignments: [] };
  }

  const seenPersonas = new Set();
  const seenParticipants = new Set();
  const assignments = [];
  const errors = [];

  entries.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push('entries[' + index + '] must contain persona_id and participant_card');
      return;
    }
    const unknown = Object.keys(entry).filter(key => key !== 'persona_id' && key !== 'participant_card');
    if (unknown.length) {
      unknown.forEach(key => errors.push('entries[' + index + ']: unknown field ' + key));
      return;
    }
    const result = createAssignment(entry.persona_id, entry.participant_card);
    if (!result.ok) {
      result.errors.forEach(error => errors.push('entries[' + index + ']: ' + error));
      return;
    }
    const assignment = result.assignment;
    if (seenPersonas.has(assignment.persona_id)) errors.push('duplicate persona_id ' + assignment.persona_id);
    if (seenParticipants.has(assignment.participant_id)) errors.push('duplicate participant_id ' + assignment.participant_id);
    seenPersonas.add(assignment.persona_id);
    seenParticipants.add(assignment.participant_id);
    assignments.push(assignment);
  });

  if (errors.length) return { ok: false, errors, assignments: [] };
  return { ok: true, errors: [], assignments };
}

function createSession(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['session input must be an object'], session: null, assignments: [] };
  }
  const allowedKeys = new Set(['session_id', 'thread_id', 'objective', 'created_at', 'entries']);
  const unknown = Object.keys(input).filter(key => !allowedKeys.has(key));
  if (unknown.length) {
    return { ok: false, errors: unknown.map(key => 'unknown session input field ' + key), session: null, assignments: [] };
  }
  const roster = createRoster(input.entries);
  if (!roster.ok) return { ok: false, errors: roster.errors, session: null, assignments: [] };
  if (roster.assignments.length < 2) {
    return { ok: false, errors: ['a Mini-Agent Council session requires at least 2 persona assignments'], session: null, assignments: [] };
  }

  const session = {
    schema_version: 1,
    session_id: input.session_id,
    thread_id: input.thread_id,
    objective: input.objective,
    created_at: input.created_at,
    updated_at: input.created_at,
    status: 'proposed',
    participants: input.entries.map(entry => Object.freeze(Object.assign({}, entry.participant_card, {
      capabilities: Object.freeze(entry.participant_card.capabilities.slice()),
      context_allowlist: Object.freeze(entry.participant_card.context_allowlist.slice()),
    }))),
    max_rounds: 2,
    turn_count: 0,
  };
  const checked = protocol.validateSession(session);
  if (!checked.ok) {
    return { ok: false, errors: checked.errors.map(error => 'session: ' + error), session: null, assignments: [] };
  }
  return {
    ok: true,
    errors: [],
    session: Object.freeze(Object.assign({}, session, {
      participants: Object.freeze(session.participants.slice()),
    })),
    assignments: roster.assignments,
  };
}

module.exports = Object.freeze({ PERSONA_PHASES, createAssignment, createRoster, createSession });
