'use strict';

// Compose Purple House presentation personas with the existing Mini-Agent protocol.
// This adapter is pure: it creates no provider sessions, grants no tools, and dispatches no work.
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
      authority_boundary: 'No authority is added; the Mini-Agent participant card and host enforcement remain authoritative.',
      tools_granted: Object.freeze([]),
    }),
  };
}

function createRoster(entries) {
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > personas.PERSONAS.length) {
    return { ok: false, errors: ['roster must contain 1 to 4 persona assignments'], assignments: [] };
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

module.exports = Object.freeze({ PERSONA_PHASES, createAssignment, createRoster });
