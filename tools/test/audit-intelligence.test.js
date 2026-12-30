'use strict';
const assert = require('assert');
const { CATALOG, validateReport } = require('../audit-intelligence');

const sha = 'a'.repeat(40);
const nextSha = 'b'.repeat(40);
const base = {
  schema_version: 1,
  audit_id: 'audit-nino-001',
  created_at: '2026-12-30T16:00:00Z',
  target: { repository: 'NINO-MARIO/NINO', base_sha: sha, head_sha: nextSha },
  scope: 'Feature verification for local MiM chat path',
  evidence: [{
    evidence_id: 'E-001', kind: 'unit-test', source: 'tools/test/mim-chat.test.js',
    revision_sha: nextSha, locator: 'test case: adapter returns model response',
    observed_at: '2026-12-30T16:01:00Z', summary: 'Synthetic fixture confirms adapter output contract.'
  }],
  cases: [{
    case_id: 'C-001', topic_id: 'ai-features', requirement: 'Response must come from configured model adapter.',
    method: 'Run isolated unit test with synthetic adapter fixture.',
    expected: 'Adapter response is surfaced to caller.', actual: 'Fixture response surfaced.',
    status: 'PASS', evidence_ids: ['E-001']
  }],
  findings: []
};
assert.deepStrictEqual(validateReport(base), []);
assert.strictEqual(CATALOG.length, 26);
assert.strictEqual(new Set(CATALOG.map(x => x.id)).size, 26);

const noEvidence = structuredClone(base);
noEvidence.cases[0].evidence_ids = [];
assert(validateReport(noEvidence).some(x => x.includes('requires evidence_ids')));

const fakePass = structuredClone(base);
fakePass.cases[0].status = 'PASS';
fakePass.evidence[0].revision_sha = sha;
assert(validateReport(fakePass).some(x => x.includes('must bind to target.head_sha')));

const failWithoutFinding = structuredClone(base);
failWithoutFinding.cases[0].status = 'FAIL';
assert(validateReport(failWithoutFinding).some(x => x.includes('requires at least one finding')));

const failWithFinding = structuredClone(failWithoutFinding);
failWithFinding.findings = [{
  finding_id: 'F-001', case_id: 'C-001', severity: 'P1', title: 'Model path not verified',
  root_cause: 'The test only covers a stub adapter.', impact: 'Runtime model invocation remains unknown.',
  minimal_fix: 'Add a separate integration test for the actual adapter boundary.',
  verification: 'Run integration test against the exact candidate build.', evidence_ids: ['E-001']
}];
assert.deepStrictEqual(validateReport(failWithFinding), []);

const blockedWithoutReason = structuredClone(base);
blockedWithoutReason.cases[0].status = 'BLOCKED';
assert(validateReport(blockedWithoutReason).some(x => x.includes('requires reason')));

const secret = structuredClone(base);
secret.evidence[0].summary = 'token ghp_abcdefghijklmnopqrstuvwxyz123456';
assert(validateReport(secret).some(x => x.includes('appears to contain a secret')));

const reAudit = structuredClone(base);
reAudit.re_audit = {
  previous_audit_id: 'audit-nino-000', previous_head_sha: sha,
  results: [{ finding_id: 'F-OLD-01', status: 'VERIFIED_FIXED', evidence_ids: ['E-001'], notes: 'Comparable regression now passes.' }]
};
assert.deepStrictEqual(validateReport(reAudit), []);

const invalidReAudit = structuredClone(reAudit);
invalidReAudit.re_audit.previous_head_sha = nextSha;
assert(validateReport(invalidReAudit).some(x => x.includes('different valid SHA')));

console.log('audit-intelligence: catalogue, status, evidence, root-cause and re-audit assertions passed');
