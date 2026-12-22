'use strict';

// Compose a proposed Clone Thinking Council session into the existing House bus envelope.
// This is a pure contract adapter: it does not publish, persist, inject, acknowledge, or execute.
// approved_summary and approval_ref are caller-supplied assertions; host authorization remains authoritative.
const bus = require('./conversation-bus.js');
const protocol = require('./mini-agent-protocol.js');
const cloneAdapter = require('./clone-thinking-adapter.js');

const INPUT_KEYS = Object.freeze([
  'session', 'assignments', 'message_id', 'sequence', 'created_at',
  'approved_summary', 'approval_ref',
]);
const ASSIGNMENT_KEYS = Object.freeze([
  'schema_version', 'persona_id', 'mbti', 'display_name', 'duty', 'focus',
  'interaction', 'scene_cue', 'participant_id', 'provider', 'role',
  'allowed_phases', 'context_allowlist', 'authority_boundary', 'tools_granted',
]);

function fail(errors) {
  return { ok: false, errors, envelope: null };
}

function sameArray(left, right) {
  return Array.isArray(left) && Array.isArray(right) &&
    JSON.stringify(left) === JSON.stringify(right);
}

function validateAssignment(assignment, participant, index) {
  const errors = [];
  if (!assignment || typeof assignment !== 'object' || Array.isArray(assignment)) {
    return ['assignments[' + index + '] must be an assignment object'];
  }
  const keys = Object.keys(assignment).sort();
  const expectedKeys = ASSIGNMENT_KEYS.slice().sort();
  if (!sameArray(keys, expectedKeys)) {
    errors.push('assignments[' + index + '] must contain exactly the approved assignment fields');
    return errors;
  }
  const expected = cloneAdapter.createAssignment(assignment.persona_id, participant);
  if (!expected.ok) return expected.errors.map(error => 'assignments[' + index + ']: ' + error);
  const value = expected.assignment;
  ASSIGNMENT_KEYS.forEach(key => {
    if (key === 'allowed_phases' || key === 'context_allowlist' || key === 'tools_granted') {
      if (!sameArray(assignment[key], value[key])) errors.push('assignments[' + index + ']: ' + key + ' does not match the validated participant contract');
    } else if (assignment[key] !== value[key]) {
      errors.push('assignments[' + index + ']: ' + key + ' does not match the validated participant contract');
    }
  });
  return errors;
}

function createEnvelope(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return fail(['bus envelope input must be an object']);
  }
  const unknown = Object.keys(input).filter(key => !INPUT_KEYS.includes(key));
  if (unknown.length) return fail(unknown.map(key => 'unknown input field ' + key));

  const sessionCheck = protocol.validateSession(input.session);
  if (!sessionCheck.ok) return fail(sessionCheck.errors.map(error => 'session: ' + error));
  if (input.session.status !== 'proposed' || input.session.turn_count !== 0) {
    return fail(['only a newly proposed Council session can be placed on the House bus']);
  }
  if (!Array.isArray(input.assignments) || input.assignments.length < 2 ||
      input.assignments.length > protocol.MAX_PARTICIPANTS ||
      input.assignments.length !== input.session.participants.length) {
    return fail(['assignments must match the 2–4 participants in the proposed session']);
  }
  if (typeof input.approved_summary !== 'string' ||
      input.approved_summary.trim().length < 1 || input.approved_summary.length > 1200) {
    return fail(['approved_summary must be a bounded, non-empty caller-approved summary']);
  }
  if (typeof input.approval_ref !== 'string' ||
      input.approval_ref.trim().length < 1 || input.approval_ref.length > bus.MAX_EVIDENCE_CHARS) {
    return fail(['approval_ref must be a bounded, non-empty approval evidence reference']);
  }

  const participants = new Map(input.session.participants.map(item => [item.participant_id, item]));
  const seenPersonas = new Set();
  const seenParticipants = new Set();
  const summaryParticipants = [];
  const errors = [];

  input.assignments.forEach((assignment, index) => {
    const participantId = assignment && assignment.participant_id;
    const participant = participants.get(participantId);
    if (!participant) {
      errors.push('assignments[' + index + ']: participant_id is not in the proposed session');
      return;
    }
    const assignmentErrors = validateAssignment(assignment, participant, index);
    if (assignmentErrors.length) {
      assignmentErrors.forEach(error => errors.push(error));
      return;
    }
    if (seenPersonas.has(assignment.persona_id)) errors.push('duplicate persona_id ' + assignment.persona_id);
    if (seenParticipants.has(participantId)) errors.push('duplicate participant_id ' + participantId);
    seenPersonas.add(assignment.persona_id);
    seenParticipants.add(participantId);
    summaryParticipants.push({
      persona_id: assignment.persona_id,
      participant_id: participantId,
      role: assignment.role,
      allowed_phases: assignment.allowed_phases.slice(),
    });
  });
  if (errors.length) return fail(errors);
  if (seenParticipants.size !== participants.size) {
    return fail(['every proposed session participant must have exactly one persona assignment']);
  }

  // Do not copy session.objective, provider labels, capabilities, context allowlists, or memory.
  // The caller must provide an explicitly approved summary for this shared transport.
  const payload = {
    schema_version: 1,
    event_type: 'clone_thinking_council_session_proposed',
    session_id: input.session.session_id,
    thread_id: input.session.thread_id,
    approved_summary: input.approved_summary,
    participants: summaryParticipants,
    authority_boundary: 'Proposal only. This message grants no tools, write access, provider dispatch, or execution authority.',
  };
  const envelope = {
    schema_version: 1,
    message_id: input.message_id,
    sequence: input.sequence,
    created_at: input.created_at,
    sender: 'assistant',
    lane: 'house',
    kind: 'task',
    correlation_id: input.session.session_id,
    content: JSON.stringify(payload),
    evidence: [input.approval_ref],
    requires_ack: true,
  };
  const checked = bus.validateEnvelope(envelope);
  if (!checked.ok) return fail(checked.errors.map(error => 'envelope: ' + error));

  return {
    ok: true,
    errors: [],
    envelope: Object.freeze(Object.assign({}, envelope, {
      evidence: Object.freeze(envelope.evidence.slice()),
    })),
  };
}

module.exports = Object.freeze({ createEnvelope });
