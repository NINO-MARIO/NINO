'use strict';

// Pure admission-policy assessment. This module never grants access, verifies
// cryptographic identity, reads repositories, or executes tools. A trusted
// adapter must resolve and authenticate evidence refs before calling this model.
const miniAgent = require('./mini-agent-protocol.js');

const ROOMS = new Set(['honey_room', 'repository_read']);
const PROVIDERS = new Set(['claude', 'openai', 'local', 'human', 'other']);
const READ_ONLY = ['read'];
const MAX_PATHS = 64;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function validId(value) { return typeof value === 'string' && ID_RE.test(value); }
function validText(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function validRepo(value) { return typeof value === 'string' && REPO_RE.test(value); }
function validPath(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 &&
    !value.startsWith('/') && !value.includes('\\') && !value.includes('\0') &&
    !value.includes('*') && !value.includes('?') &&
    value.split('/').every(part => part.length > 0 && part !== '.' && part !== '..') &&
    !/[\x00-\x1f\x7f]/.test(value);
}
function stringList(value, maxItems, maxLength, label, errors, itemCheck) {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxItems) {
    errors.push(label + ' must be a non-empty bounded list');
    return;
  }
  if (value.some(item => typeof item !== 'string' || item.length > maxLength || (itemCheck && !itemCheck(item)))) {
    errors.push(label + ' contains an invalid item');
  }
  if (new Set(value).size !== value.length) errors.push(label + ' must not contain duplicates');
}
function exactKeys(value, allowed, errors) {
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
}
function validInterval(start, end) {
  return typeof start === 'string' && typeof end === 'string' &&
    miniAgent && require('./conversation-bus.js').isRfc3339Timestamp(start) &&
    require('./conversation-bus.js').isRfc3339Timestamp(end) && Date.parse(end) > Date.parse(start);
}
function isSubset(requested, allowed) {
  return Array.isArray(requested) && Array.isArray(allowed) && requested.every(item => allowed.includes(item));
}

function validateAdmissionRequest(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['admission request must be an object'] };
  const required = ['schema_version', 'request_id', 'participant_id', 'room', 'repository', 'requested_paths', 'requested_operations', 'created_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validId(value.request_id) || !validId(value.participant_id)) errors.push('request or participant id is invalid');
  if (!ROOMS.has(value.room)) errors.push('room is invalid');
  if (!validRepo(value.repository)) errors.push('repository must be owner/name');
  stringList(value.requested_paths, MAX_PATHS, 512, 'requested_paths', errors, validPath);
  stringList(value.requested_operations, 4, 32, 'requested_operations', errors);
  if (Array.isArray(value.requested_operations) && (value.requested_operations.length !== 1 || value.requested_operations[0] !== 'read')) {
    errors.push('only the read operation can be requested through guest admission');
  }
  if (!validInterval(value.created_at, value.expires_at)) errors.push('request timestamps are invalid');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

function validateIdentityEvidence(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['identity evidence must be an object'] };
  const required = ['schema_version', 'evidence_ref', 'verifier_id', 'provider', 'subject_id', 'repository', 'path_scope', 'verification_status', 'verified_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validText(value.evidence_ref, 2048) || !validId(value.verifier_id) || !validId(value.subject_id)) errors.push('evidence reference, verifier, or subject is invalid');
  if (!PROVIDERS.has(value.provider)) errors.push('provider is invalid');
  if (!validRepo(value.repository)) errors.push('repository must be owner/name');
  stringList(value.path_scope, MAX_PATHS, 512, 'path_scope', errors, validPath);
  if (value.verification_status !== 'verified') errors.push('identity evidence is not verified');
  if (!validInterval(value.verified_at, value.expires_at)) errors.push('evidence timestamps are invalid');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

function validateOwnerApproval(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['owner approval must be an object'] };
  const required = ['schema_version', 'approval_ref', 'owner_id', 'request_id', 'participant_id', 'repository', 'path_scope', 'operations', 'approved_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validText(value.approval_ref, 2048) || !validId(value.owner_id) || !validId(value.request_id) || !validId(value.participant_id)) errors.push('approval reference or identity is invalid');
  if (!validRepo(value.repository)) errors.push('repository must be owner/name');
  stringList(value.path_scope, MAX_PATHS, 512, 'path_scope', errors, validPath);
  stringList(value.operations, 4, 32, 'operations', errors);
  if (Array.isArray(value.operations) && (value.operations.length !== 1 || value.operations[0] !== 'read')) errors.push('guest approval may authorize read only');
  if (!validInterval(value.approved_at, value.expires_at)) errors.push('approval timestamps are invalid');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

function decision(decisionName, errors, extra) {
  return Object.assign({
    ok: errors.length === 0,
    decision: decisionName,
    errors: errors.slice(),
    granted_operations: [],
    grant: null,
    enforcement_required: true,
    runtime_revalidation_required: true,
  }, extra || {});
}

// expectedOwnerId must come from the trusted owner registry, not request content.
// Evidence and approval records must be authenticated by trusted adapters before
// they are passed here; schema validation alone is not proof of identity/approval.
function assessAdmission(input) {
  const errors = [];
  if (!isObject(input)) return decision('denied', ['assessment input must be an object']);
  const participantCheck = miniAgent.validateParticipantCard(input.participant);
  if (!participantCheck.ok) return decision('quarantined', participantCheck.errors);
  const requestCheck = validateAdmissionRequest(input.request);
  if (!requestCheck.ok) return decision('denied', requestCheck.errors);
  if (!validId(input.expected_owner_id)) return decision('denied', ['trusted expected_owner_id is required']);
  if (!require('./conversation-bus.js').isRfc3339Timestamp(input.now)) return decision('denied', ['now must be RFC3339']);

  const participant = input.participant;
  const request = input.request;
  if (request.participant_id !== participant.participant_id) return decision('denied', ['request participant does not match participant card']);
  if (request.room === 'honey_room') return decision('quarantined', [], { room: 'honey_room' });
  if (participant.identity_state !== 'adapter_verified' || !participant.adapter_evidence_ref) {
    return decision('quarantined', ['participant has no adapter-verified identity evidence'], { room: 'honey_room' });
  }
  if (Date.parse(request.expires_at) <= Date.parse(input.now) || Date.parse(request.created_at) > Date.parse(input.now)) {
    return decision('denied', ['admission request is expired or from the future']);
  }

  const evidenceCheck = validateIdentityEvidence(input.identity_evidence);
  if (!evidenceCheck.ok) return decision('quarantined', evidenceCheck.errors, { room: 'honey_room' });
  const evidence = input.identity_evidence;
  if (evidence.evidence_ref !== participant.adapter_evidence_ref ||
      evidence.provider !== participant.provider ||
      evidence.subject_id !== participant.participant_id ||
      evidence.repository !== request.repository ||
      Date.parse(evidence.expires_at) <= Date.parse(input.now) ||
      Date.parse(evidence.verified_at) > Date.parse(input.now) ||
      !isSubset(request.requested_paths, evidence.path_scope)) {
    return decision('denied', ['identity evidence does not match this participant, repository, path scope, or time window']);
  }

  if (!input.owner_approval) return decision('awaiting_owner_approval', [], { room: 'repository_read' });
  const approvalCheck = validateOwnerApproval(input.owner_approval);
  if (!approvalCheck.ok) return decision('denied', approvalCheck.errors);
  const approval = input.owner_approval;
  if (approval.owner_id !== input.expected_owner_id ||
      approval.request_id !== request.request_id ||
      approval.participant_id !== participant.participant_id ||
      approval.repository !== request.repository ||
      approval.operations.length !== 1 || approval.operations[0] !== 'read' ||
      Date.parse(approval.approved_at) > Date.parse(input.now) ||
      Date.parse(approval.expires_at) <= Date.parse(input.now) ||
      Date.parse(request.expires_at) > Date.parse(approval.expires_at) ||
      Date.parse(request.expires_at) > Date.parse(evidence.expires_at) ||
      !isSubset(request.requested_paths, approval.path_scope)) {
    return decision('denied', ['owner approval does not match the exact request, owner, repository, path scope, or time window']);
  }

  const trustedProvider = (participant.provider === 'claude' && participant.role === 'claude_delegate') ||
    (participant.provider === 'openai' && participant.role === 'chatgpt_delegate');
  return decision(trustedProvider ? 'trusted_collaborator_candidate' : 'read_only_guest_candidate', [], {
    room: 'repository_read',
    participant_id: participant.participant_id,
    repository: request.repository,
    approved_paths: request.requested_paths.slice(),
    note: 'Candidate only: this assessment does not grant repository access or any tool capability.',
  });
}

module.exports = {
  ROOMS, validateAdmissionRequest, validateIdentityEvidence,
  validateOwnerApproval, assessAdmission,
};
