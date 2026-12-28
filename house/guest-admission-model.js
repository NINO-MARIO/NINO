'use strict';

// Pure admission-policy assessment. This module never grants access, verifies
// cryptographic identity, reads repositories, or executes tools. Trusted
// adapters must authenticate both provider identity and GitHub authorization.
const miniAgent = require('./mini-agent-protocol.js');
const bus = require('./conversation-bus.js');

const ROOMS = new Set(['honey_room', 'repository_read']);
const PROVIDERS = new Set(['claude', 'openai', 'local', 'human', 'other']);
const READ_ONLY = ['read'];
const GITHUB_READ_PERMISSION = 'contents:read';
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
  return bus.isRfc3339Timestamp(start) && bus.isRfc3339Timestamp(end) && Date.parse(end) > Date.parse(start);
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

// Provider identity is deliberately separate from GitHub account authorization.
function validateIdentityEvidence(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['provider identity evidence must be an object'] };
  const required = ['schema_version', 'evidence_ref', 'verifier_id', 'provider', 'participant_id', 'subject_id', 'verification_status', 'verified_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validText(value.evidence_ref, 2048) || !validId(value.verifier_id) || !validId(value.participant_id) || !validId(value.subject_id)) errors.push('identity evidence reference or identity is invalid');
  if (!PROVIDERS.has(value.provider)) errors.push('provider is invalid');
  if (value.verification_status !== 'verified') errors.push('provider identity evidence is not verified');
  if (!validInterval(value.verified_at, value.expires_at)) errors.push('identity evidence timestamps are invalid');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

// A trusted account-link adapter attests that one provider subject is linked to
// one GitHub subject for this participant. The pure model validates the binding;
// it does not authenticate the adapter or the assertion itself.
function validateAccountLinkEvidence(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['account-link evidence must be an object'] };
  const required = ['schema_version', 'evidence_ref', 'verifier_id', 'provider', 'participant_id', 'provider_subject_id', 'github_subject_id', 'verification_status', 'verified_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validText(value.evidence_ref, 2048) || !validId(value.verifier_id) || !validId(value.participant_id) ||
      !validId(value.provider_subject_id) || !validText(value.github_subject_id, 120)) errors.push('account-link identity or evidence reference is invalid');
  if (!PROVIDERS.has(value.provider)) errors.push('account-link provider is invalid');
  if (value.verification_status !== 'verified') errors.push('account-link evidence is not verified');
  if (!validInterval(value.verified_at, value.expires_at)) errors.push('account-link timestamps are invalid');
  exactKeys(value, new Set(required), errors);
  return { ok: errors.length === 0, errors };
}

// This record represents a separate trusted check of the GitHub credential's
// actual account/repository permission. Never pass tokens or credential bytes.
function validateGitHubAuthorization(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['GitHub authorization evidence must be an object'] };
  const required = ['schema_version', 'authorization_ref', 'verifier_id', 'participant_id', 'github_subject_id', 'repository', 'permissions', 'path_scope', 'verification_status', 'verified_at', 'expires_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!validText(value.authorization_ref, 2048) || !validId(value.verifier_id) || !validId(value.participant_id) || !validText(value.github_subject_id, 120)) errors.push('GitHub authorization identity is invalid');
  if (!validRepo(value.repository)) errors.push('repository must be owner/name');
  stringList(value.permissions, 8, 64, 'permissions', errors);
  if (Array.isArray(value.permissions) && (value.permissions.length !== 1 || value.permissions[0] !== GITHUB_READ_PERMISSION)) {
    errors.push('guest GitHub authorization must be limited to contents:read');
  }
  stringList(value.path_scope, MAX_PATHS, 512, 'path_scope', errors, validPath);
  if (value.verification_status !== 'verified') errors.push('GitHub authorization evidence is not verified');
  if (!validInterval(value.verified_at, value.expires_at)) errors.push('GitHub authorization timestamps are invalid');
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
// Both evidence records and owner approvals must be authenticated by trusted
// adapters before this pure model is called; schema validation is not proof.
function assessAdmission(input) {
  if (!isObject(input)) return decision('denied', ['assessment input must be an object']);
  const participantCheck = miniAgent.validateParticipantCard(input.participant);
  if (!participantCheck.ok) return decision('quarantined', participantCheck.errors);
  const requestCheck = validateAdmissionRequest(input.request);
  if (!requestCheck.ok) return decision('denied', requestCheck.errors);
  if (!validId(input.expected_owner_id)) return decision('denied', ['trusted expected_owner_id is required']);
  if (!bus.isRfc3339Timestamp(input.now)) return decision('denied', ['now must be RFC3339']);

  const participant = input.participant;
  const request = input.request;
  if (request.participant_id !== participant.participant_id) return decision('denied', ['request participant does not match participant card']);
  if (participant.state !== 'available') return decision('quarantined', ['participant is not currently available'], { room: 'honey_room' });
  if (participant.owner_id !== input.expected_owner_id) return decision('denied', ['participant owner does not match the trusted owner registry']);
  if (request.room === 'honey_room') return decision('quarantined', [], { room: 'honey_room' });
  if (participant.identity_state !== 'adapter_verified' || !participant.adapter_evidence_ref) {
    return decision('quarantined', ['participant has no adapter-verified identity evidence'], { room: 'honey_room' });
  }
  if (Date.parse(request.expires_at) <= Date.parse(input.now) || Date.parse(request.created_at) > Date.parse(input.now)) {
    return decision('denied', ['admission request is expired or from the future']);
  }

  const identityCheck = validateIdentityEvidence(input.identity_evidence);
  if (!identityCheck.ok) return decision('quarantined', identityCheck.errors, { room: 'honey_room' });
  const identity = input.identity_evidence;
  if (identity.evidence_ref !== participant.adapter_evidence_ref ||
      identity.provider !== participant.provider ||
      identity.participant_id !== participant.participant_id ||
      Date.parse(identity.expires_at) <= Date.parse(input.now) ||
      Date.parse(identity.verified_at) > Date.parse(input.now)) {
    return decision('denied', ['provider identity evidence does not match this participant or time window']);
  }

  if (!input.account_link_evidence) return decision('awaiting_account_link', [], { room: 'repository_read' });
  const linkCheck = validateAccountLinkEvidence(input.account_link_evidence);
  if (!linkCheck.ok) return decision('denied', linkCheck.errors);
  const link = input.account_link_evidence;
  if (link.provider !== identity.provider || link.participant_id !== participant.participant_id ||
      link.provider_subject_id !== identity.subject_id ||
      Date.parse(link.expires_at) <= Date.parse(input.now) ||
      Date.parse(link.verified_at) > Date.parse(input.now)) {
    return decision('denied', ['account-link evidence does not bind the verified provider subject to this participant or time window']);
  }

  if (!input.github_authorization) return decision('awaiting_github_authorization', [], { room: 'repository_read' });
  const githubCheck = validateGitHubAuthorization(input.github_authorization);
  if (!githubCheck.ok) return decision('denied', githubCheck.errors);
  const github = input.github_authorization;
  if (github.participant_id !== participant.participant_id ||
      link.github_subject_id !== github.github_subject_id ||
      github.repository !== request.repository ||
      github.permissions.length !== 1 || github.permissions[0] !== GITHUB_READ_PERMISSION ||
      Date.parse(github.expires_at) <= Date.parse(input.now) ||
      Date.parse(github.verified_at) > Date.parse(input.now) ||
      !isSubset(request.requested_paths, github.path_scope)) {
    return decision('denied', ['GitHub authorization does not match this participant, repository, read-only permission, path scope, or time window']);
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
      Date.parse(approval.approved_at) < Date.parse(request.created_at) ||
      Date.parse(approval.approved_at) > Date.parse(input.now) ||
      Date.parse(approval.expires_at) <= Date.parse(input.now) ||
      Date.parse(request.expires_at) > Date.parse(approval.expires_at) ||
      Date.parse(request.expires_at) > Date.parse(identity.expires_at) ||
      Date.parse(request.expires_at) > Date.parse(link.expires_at) ||
      Date.parse(request.expires_at) > Date.parse(github.expires_at) ||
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
  ROOMS, GITHUB_READ_PERMISSION, validateAdmissionRequest,
  validateIdentityEvidence, validateAccountLinkEvidence, validateGitHubAuthorization,
  validateOwnerApproval, assessAdmission,
};
