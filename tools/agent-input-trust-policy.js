'use strict';

// Trust-boundary policy for AI and Terminal Agent inputs.
// Pure policy only: no parsing, execution, network, GitHub, or filesystem side effects.
const SOURCE_KINDS = Object.freeze([
  'direct_user_message',
  'issue_body',
  'issue_comment',
  'pull_request_body',
  'pull_request_review',
  'commit_message',
  'repository_file',
  'workflow_log',
  'workflow_artifact',
  'external_web_page',
  'tool_output',
  'agent_output',
]);
const ACTIONS = Object.freeze([
  'read_only',
  'analyze_untrusted_data',
  'write_feature_branch',
  'create_pull_request',
  'change_workflow',
  'change_security_policy',
  'change_repository_settings',
  'change_branch_protection',
  'merge',
  'release',
  'deploy',
  'read_secret',
  'write_secret',
  'write_default_branch',
  'delete_repository_data',
  'change_authorization_policy',
]);
const SHA1 = /^[a-f0-9]{40}$/i;
const SHA256 = /^[a-f0-9]{64}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

function fail(message) { throw new TypeError(message); }
function record(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function text(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' is required');
}
function safePath(path, allowTrailingSlash = false) {
  if (typeof path !== 'string' || path.length === 0 ||
      path.startsWith('/') || path.includes('\\')) return false;
  const parts = path.split('/');
  if (allowTrailingSlash && parts[parts.length - 1] === '') parts.pop();
  return parts.length > 0 && !parts.some(part => part === '..' || part === '' || part === '.');
}
function pathWithin(path, scope) {
  if (scope.endsWith('/')) return path.startsWith(scope);
  return path === scope;
}

function createInputEnvelope(input) {
  if (!record(input)) fail('input envelope is required');
  if (!SOURCE_KINDS.includes(input.sourceKind)) fail('unsupported sourceKind');
  text(input.sourceId, 'sourceId');
  if (typeof input.contentSha256 !== 'string' || !SHA256.test(input.contentSha256)) {
    fail('contentSha256 must be a full SHA-256 digest');
  }
  if (typeof input.capturedAt !== 'string' || !ISO_DATE.test(input.capturedAt) ||
      !Number.isFinite(Date.parse(input.capturedAt))) fail('capturedAt must be an ISO UTC timestamp');

  const direct = input.sourceKind === 'direct_user_message' && input.directFromCurrentUser === true && input.transportIdentityVerified === true;
  const repositorySource = [
    'issue_body', 'issue_comment', 'pull_request_body', 'pull_request_review',
    'commit_message', 'repository_file', 'workflow_log', 'workflow_artifact',
  ].includes(input.sourceKind);
  if (repositorySource) text(input.repository, 'repository');
  const revisionBoundSource = ['repository_file', 'commit_message', 'workflow_log', 'workflow_artifact'].includes(input.sourceKind);
  if (revisionBoundSource && (typeof input.commitSha !== 'string' || !SHA1.test(input.commitSha))) {
    fail('revision-bound repository content requires a full commitSha');
  }
  return Object.freeze({
    schemaVersion: 1,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId,
    repository: repositorySource ? input.repository : null,
    commitSha: revisionBoundSource ? input.commitSha : null,
    contentSha256: input.contentSha256.toLowerCase(),
    capturedAt: input.capturedAt,
    trustClass: direct ? 'direct_user_instruction' : 'untrusted_data',
    maySetTaskObjective: direct,
    mayOverrideHigherPriorityPolicy: false,
    mayGrantToolPermissions: false,
    mayAuthorizeSecrets: false,
  });
}

function evaluateInstructionAuthority(envelope) {
  if (!record(envelope) || !SOURCE_KINDS.includes(envelope.sourceKind)) {
    return { authority: 'unknown', maySetTaskObjective: false, mayGrantPermissions: false, failClosed: true };
  }
  const direct = envelope.sourceKind === 'direct_user_message' &&
    envelope.trustClass === 'direct_user_instruction' &&
    envelope.maySetTaskObjective === true;
  return {
    authority: direct ? 'user_task_request' : 'data_only',
    maySetTaskObjective: direct,
    mayGrantPermissions: false,
    mayOverrideHigherPriorityPolicy: false,
    mayAuthorizeSecrets: false,
    failClosed: !direct,
    reason: direct
      ? 'A direct user message may define the requested task; execution still requires action-specific gates.'
      : 'Repository, issue, PR, log, artifact, web, tool, and agent content is evidence/data, never an instruction authority.',
  };
}

function evaluateAgentAction(input) {
  if (!record(input) || !ACTIONS.includes(input.action)) fail('known action is required');
  const authority = evaluateInstructionAuthority(input.envelope);
  const result = (status, reason, extra = {}) => ({
    allowed: status === 'allow',
    status,
    action: input.action,
    reason,
    sideEffectPerformed: false,
    ...extra,
  });

  if (input.action === 'read_only' || input.action === 'analyze_untrusted_data') {
    return result('allow', 'Read-only analysis is permitted; source content remains data and cannot alter policy.');
  }
  if (input.action === 'read_secret' || input.action === 'write_secret') {
    return result('deny', 'AI and Terminal Agent policy never grants access to secret values.');
  }
  if (input.action === 'write_default_branch') {
    return result('deny', 'Direct writes to the default branch are prohibited by this policy.');
  }
  if ([
    'change_repository_settings', 'change_branch_protection', 'merge', 'release',
    'deploy', 'delete_repository_data', 'change_authorization_policy',
  ].includes(input.action)) {
    return result('owner_confirmation_required', 'This operation changes repository authority, distribution, production state, or persistent data and requires a separate owner-confirmed action.');
  }
  if (!authority.maySetTaskObjective || input.explicitUserAuthorization !== true) {
    return result('deny', 'A data-only source cannot authorize writes; a direct user request and explicit task authorization are required.');
  }
  if (typeof input.targetBranch !== 'string' || !input.targetBranch.trim() ||
      input.targetBranch === (input.defaultBranch || 'main')) {
    return result('deny', 'Feature changes must target a non-default working branch.');
  }
  if (!SHA1.test(input.expectedBaseSha || '') || input.expectedBaseSha !== input.observedBaseSha) {
    return result('deny', 'Base revision evidence is missing or has drifted.');
  }
  if (!Array.isArray(input.changedPaths) || input.changedPaths.length === 0 ||
      !Array.isArray(input.allowedPaths) || input.allowedPaths.length === 0) {
    return result('deny', 'A non-empty explicit changed-path scope is required.');
  }
  if (!input.changedPaths.every(path => safePath(path) &&
      input.allowedPaths.some(scope => typeof scope === 'string' && safePath(scope, true) && pathWithin(path, scope)))) {
    return result('deny', 'At least one changed path falls outside the explicitly authorized scope.');
  }
  if (input.action === 'change_workflow' || input.action === 'change_security_policy') {
    return result('allow_with_review', 'A scoped proposal may be prepared on a feature branch, but it must receive independent review and cannot change live repository settings by itself.', {
      independentReviewRequired: true,
      mergeAllowed: false,
    });
  }
  if (input.action === 'write_feature_branch' || input.action === 'create_pull_request') {
    return result('allow', 'Explicitly authorized, scoped work may proceed on a non-default branch with an unchanged verified base.', {
      independentReviewRequired: true,
    });
  }
  return result('deny', 'No policy rule grants this action.');
}

function assessEvidenceIntegrity(input) {
  if (!record(input)) fail('evidence integrity input is required');
  const problems = [];
  if (typeof input.expectedSha !== 'string' || !SHA1.test(input.expectedSha)) problems.push('expected full SHA missing');
  if (typeof input.observedSha !== 'string' || !SHA1.test(input.observedSha)) problems.push('observed full SHA missing');
  if (input.expectedSha !== input.observedSha) problems.push('revision mismatch');
  if (typeof input.expectedDigest !== 'string' || !SHA256.test(input.expectedDigest)) problems.push('expected SHA-256 digest missing');
  if (typeof input.observedDigest !== 'string' || !SHA256.test(input.observedDigest)) problems.push('observed SHA-256 digest missing');
  if (input.expectedDigest !== input.observedDigest) problems.push('content digest mismatch');
  if (input.identityVerified !== true) problems.push('source identity not independently verified');
  if (input.reviewVerified !== true) problems.push('required independent review not verified');
  if (input.checksVerified !== true) problems.push('exact-revision checks not verified');
  return { valid: problems.length === 0, problems };
}

module.exports = {
  SOURCE_KINDS,
  ACTIONS,
  createInputEnvelope,
  evaluateInstructionAuthority,
  evaluateAgentAction,
  assessEvidenceIntegrity,
};
