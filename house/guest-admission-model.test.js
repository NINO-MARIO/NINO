'use strict';
const assert = require('assert');
const admission = require('./guest-admission-model.js');

const NOW = '2026-12-21T12:00:00.000Z';
const participant = over => Object.assign({
  schema_version: 1, participant_id: 'agent-claude-001', provider: 'claude',
  representation: 'authorized_delegate', model_label: 'Claude',
  identity_state: 'adapter_verified', role: 'claude_delegate',
  adapter_kind: 'provider_api', owner_id: 'owner-main', state: 'available',
  capabilities: ['proposal', 'cross_review'],
  context_allowlist: ['task_brief', 'approved_sources'],
  updated_at: '2026-12-21T11:00:00.000Z',
  adapter_evidence_ref: 'evidence:claude:001',
}, over || {});
const request = over => Object.assign({
  schema_version: 1, request_id: 'request-guest-001',
  participant_id: 'agent-claude-001', room: 'repository_read',
  repository: 'NINO-MARIO/NINO', requested_paths: ['house/ARCHITECTURE.md'],
  requested_operations: ['read'], created_at: '2026-12-21T11:00:00.000Z',
  expires_at: '2026-12-21T13:00:00.000Z',
}, over || {});
const identityEvidence = over => Object.assign({
  schema_version: 1, evidence_ref: 'evidence:claude:001',
  verifier_id: 'provider-adapter-001', provider: 'claude',
  participant_id: 'agent-claude-001', subject_id: 'provider-subject-001',
  verification_status: 'verified', verified_at: '2026-12-21T10:55:00.000Z',
  expires_at: '2026-12-21T14:00:00.000Z',
}, over || {});
const accountLinkEvidence = over => Object.assign({
  schema_version: 1, evidence_ref: 'account-link:claude:001',
  verifier_id: 'account-link-adapter-001', provider: 'claude',
  participant_id: 'agent-claude-001', provider_subject_id: 'provider-subject-001',
  github_subject_id: '283707652', verification_status: 'verified',
  verified_at: '2026-12-21T10:57:00.000Z', expires_at: '2026-12-21T14:00:00.000Z',
}, over || {});
const githubAuthorization = over => Object.assign({
  schema_version: 1, authorization_ref: 'github-auth:claude:001',
  verifier_id: 'github-adapter-001', participant_id: 'agent-claude-001',
  github_subject_id: '283707652', repository: 'NINO-MARIO/NINO',
  permissions: ['contents:read'], path_scope: ['house/ARCHITECTURE.md'],
  verification_status: 'verified', verified_at: '2026-12-21T10:58:00.000Z',
  expires_at: '2026-12-21T14:00:00.000Z',
}, over || {});
const approval = over => Object.assign({
  schema_version: 1, approval_ref: 'approval:owner:001',
  owner_id: 'owner-main', request_id: 'request-guest-001',
  participant_id: 'agent-claude-001', repository: 'NINO-MARIO/NINO',
  path_scope: ['house/ARCHITECTURE.md'], operations: ['read'],
  approved_at: '2026-12-21T11:30:00.000Z',
  expires_at: '2026-12-21T13:30:00.000Z',
}, over || {});
const assess = over => admission.assessAdmission(Object.assign({
  participant: participant(), request: request(),
  identity_evidence: identityEvidence(),
  account_link_evidence: accountLinkEvidence(),
  github_authorization: githubAuthorization(),
  owner_approval: approval(), expected_owner_id: 'owner-main', now: NOW,
}, over || {}));

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok   honey-room: ' + name);
}

check('validates request, provider identity, GitHub authorization and owner approval separately', () => {
  assert.strictEqual(admission.validateAdmissionRequest(request()).ok, true);
  assert.strictEqual(admission.validateIdentityEvidence(identityEvidence()).ok, true);
  assert.strictEqual(admission.validateAccountLinkEvidence(accountLinkEvidence()).ok, true);
  assert.strictEqual(admission.validateGitHubAuthorization(githubAuthorization()).ok, true);
  assert.strictEqual(admission.validateOwnerApproval(approval()).ok, true);
});

check('keeps every unverified participant in the isolated Honey Room', () => {
  const result = assess({
    participant: participant({ identity_state: 'declared', adapter_evidence_ref: undefined }),
    identity_evidence: null, github_authorization: null, owner_approval: null,
  });
  assert.strictEqual(result.decision, 'quarantined');
  assert.deepStrictEqual(result.granted_operations, []);
  assert.strictEqual(result.grant, null);
  assert.strictEqual(result.room, 'honey_room');
});

check('Honey Room requests never receive repository capabilities', () => {
  const result = assess({ request: request({ room: 'honey_room' }) });
  assert.strictEqual(result.decision, 'quarantined');
  assert.deepStrictEqual(result.granted_operations, []);
  assert.strictEqual(result.grant, null);
});

check('requires separate, matching provider identity evidence', () => {
  assert.strictEqual(assess({ identity_evidence: identityEvidence({ evidence_ref: 'other-ref' }) }).decision, 'denied');
  assert.strictEqual(assess({ identity_evidence: identityEvidence({ provider: 'openai' }) }).decision, 'denied');
  assert.strictEqual(assess({ identity_evidence: identityEvidence({ participant_id: 'agent-other-001' }) }).decision, 'denied');
});

check('requires an adapter-verified link between provider and GitHub subjects', () => {
  assert.strictEqual(assess({ account_link_evidence: null }).decision, 'awaiting_account_link');
  assert.strictEqual(assess({ account_link_evidence: accountLinkEvidence({ provider_subject_id: 'different-provider-subject' }) }).decision, 'denied');
  assert.strictEqual(assess({ account_link_evidence: accountLinkEvidence({ github_subject_id: 'different-github-subject' }) }).decision, 'denied');
  assert.strictEqual(assess({ account_link_evidence: accountLinkEvidence({ participant_id: 'agent-other-001' }) }).decision, 'denied');
  assert.strictEqual(assess({ account_link_evidence: accountLinkEvidence({ expires_at: '2026-12-21T11:59:00.000Z' }) }).decision, 'denied');
});

check('quarantines unavailable and retired participants before admission', () => {
  for (const state of ['unavailable', 'retired']) {
    const result = assess({ participant: participant({ state }) });
    assert.strictEqual(result.decision, 'quarantined');
    assert.strictEqual(result.room, 'honey_room');
    assert.deepStrictEqual(result.granted_operations, []);
    assert.strictEqual(result.grant, null);
  }
});

check('requires independently verified GitHub authorization before owner approval', () => {
  assert.strictEqual(assess({ github_authorization: null, owner_approval: null }).decision, 'awaiting_github_authorization');
  assert.strictEqual(assess({ github_authorization: githubAuthorization({ repository: 'other/repo' }) }).decision, 'denied');
  assert.strictEqual(assess({ github_authorization: githubAuthorization({ permissions: ['contents:write'] }) }).decision, 'denied');
  assert.strictEqual(assess({ github_authorization: githubAuthorization({ path_scope: ['README.md'] }) }).decision, 'denied');
});

check('requires explicit owner approval before read-only admission', () => {
  const result = assess({ owner_approval: null });
  assert.strictEqual(result.decision, 'awaiting_owner_approval');
  assert.deepStrictEqual(result.granted_operations, []);
  assert.strictEqual(result.grant, null);
});

check('permits only a trusted-collaborator candidate after both proofs and approval match', () => {
  const result = assess();
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.decision, 'trusted_collaborator_candidate');
  assert.deepStrictEqual(result.approved_paths, ['house/ARCHITECTURE.md']);
  assert.deepStrictEqual(result.granted_operations, []);
  assert.strictEqual(result.grant, null);
  assert.strictEqual(result.enforcement_required, true);
  assert.strictEqual(result.runtime_revalidation_required, true);
});

check('classifies a verified non-core provider as a read-only guest candidate', () => {
  const guest = participant({
    participant_id: 'agent-other-001', provider: 'other', role: 'researcher',
    representation: 'authorized_delegate', adapter_kind: 'provider_api',
    adapter_evidence_ref: 'evidence:other:001',
  });
  const req = request({ participant_id: 'agent-other-001' });
  const identity = identityEvidence({ evidence_ref: 'evidence:other:001', provider: 'other', participant_id: 'agent-other-001' });
  const link = accountLinkEvidence({ provider: 'other', participant_id: 'agent-other-001' });
  const github = githubAuthorization({ participant_id: 'agent-other-001' });
  const app = approval({ participant_id: 'agent-other-001' });
  assert.strictEqual(assess({ participant: guest, request: req, identity_evidence: identity, account_link_evidence: link, github_authorization: github, owner_approval: app }).decision, 'read_only_guest_candidate');
});

check('rejects write, execute and wildcard path requests', () => {
  assert.strictEqual(admission.validateAdmissionRequest(request({ requested_operations: ['write'] })).ok, false);
  assert.strictEqual(admission.validateAdmissionRequest(request({ requested_operations: ['read', 'execute'] })).ok, false);
  assert.strictEqual(admission.validateAdmissionRequest(request({ requested_paths: ['house/**'] })).ok, false);
  assert.strictEqual(admission.validateAdmissionRequest(request({ requested_paths: ['../secrets'] })).ok, false);
});

check('rejects owner, request and expiry mismatches', () => {
  assert.strictEqual(assess({ owner_approval: approval({ owner_id: 'someone-else' }) }).decision, 'denied');
  assert.strictEqual(assess({ owner_approval: approval({ request_id: 'request-other-001' }) }).decision, 'denied');
  assert.strictEqual(assess({ participant: participant({ owner_id: 'other-owner' }) }).decision, 'denied');
  assert.strictEqual(assess({ identity_evidence: identityEvidence({ expires_at: '2026-12-21T11:59:00.000Z' }) }).decision, 'denied');
  assert.strictEqual(assess({ github_authorization: githubAuthorization({ expires_at: '2026-12-21T11:59:00.000Z' }) }).decision, 'denied');
  assert.strictEqual(assess({ owner_approval: approval({ expires_at: '2026-12-21T11:59:00.000Z' }) }).decision, 'denied');
  assert.strictEqual(assess({ request: request({ expires_at: '2026-12-21T11:59:00.000Z' }) }).decision, 'denied');
});

console.log('PASS ' + passed + ' Honey Room admission checks');
// Shared House regression entrypoint also exercises the new Clone Thinking persona contract.
require('./clone-thinking-personas.test.js');

// Verify that Purple House presentation roles compose with the existing Mini-Agent protocol.
require('./clone-thinking-adapter.test.js');
require('./clone-thinking-bus-adapter.test.js');
