'use strict';
const assert = require('node:assert/strict');
const {
  resolveDecisionAuthority, executeBaseMigration, executePrMerge, planConflictRecovery,
  validateLedgerRecord, decideLedgerReplay, verifyPostAction,
} = require('../autonomous-command-authority');

const basePolicy = {
  policyId: 'owner-routine-v1', owner: 'NINO-MARIO', repository: 'NINO-MARIO/NINO',
  approvalRef: 'owner-approved-repository-delegation', version: '1',
  expiresAt: 5000, actions: ['pr.retarget', 'pr.merge', 'pr.consolidate', 'branch.organize'],
  branches: ['main'], revokedAt: null,
};
const request = { action: 'pr.retarget', tier: 'routine', repository: 'NINO-MARIO/NINO', baseBranch: 'main', ownerVerified: true, evidenceFresh: true };
const authorityVerifier = { verify: policy => policy.approvalRef === 'owner-approved-repository-delegation' };

assert.equal(resolveDecisionAuthority(basePolicy, request, 1000, authorityVerifier).allowed, true);
assert.equal(resolveDecisionAuthority(basePolicy, request, 1000).allowed, false);
assert.equal(resolveDecisionAuthority({ ...basePolicy, revokedAt: 10 }, request, 1000, authorityVerifier).allowed, false);
assert.equal(resolveDecisionAuthority(basePolicy, { ...request, repository: 'other/repo' }, 1000, authorityVerifier).allowed, false);
assert.equal(resolveDecisionAuthority(basePolicy, { ...request, tier: 'protected' }, 1000, authorityVerifier).allowed, false);
assert.equal(resolveDecisionAuthority(basePolicy, { ...request, evidenceFresh: false }, 1000, authorityVerifier).allowed, false);

assert.equal(planConflictRecovery({ conflictedPaths: ['src/a.js'], ownerVerified: true, evidenceFresh: true, sameOwner: true, sameObjective: true, foldable: true, pathOwnershipClear: true }).decision, 'build_integration_candidate');
assert.equal(planConflictRecovery({ conflictedPaths: ['.github/workflows/x.yml'], ownerVerified: true, evidenceFresh: true, securitySensitive: true }).decision, 'hold_for_protected_review');
assert.equal(planConflictRecovery({ conflictedPaths: ['src/a.js'], ownerVerified: true, evidenceFresh: true, sourceHeadReachable: true, targetBaseVerified: true, pathOwnershipClear: true }).decision, 'repair_existing_branch');
assert.equal(planConflictRecovery({ conflictedPaths: ['src/a.js'] }).decision, 'refresh_evidence');

assert.equal(validateLedgerRecord({ operationKey: 'x', requestFingerprint: 'f', state: 'running', revision: 1 }).valid, true);
assert.equal(decideLedgerReplay(null, 'f').decision, 'claim_new');
assert.equal(decideLedgerReplay({ operationKey: 'x', requestFingerprint: 'f', state: 'succeeded', revision: 1, result: 7 }, 'f').decision, 'reuse_result');
assert.equal(decideLedgerReplay({ operationKey: 'x', requestFingerprint: 'old', state: 'running', revision: 1 }, 'f').decision, 'idempotency_conflict');
assert.equal(decideLedgerReplay({ operationKey: 'x', requestFingerprint: 'f', state: 'running', revision: 1 }, 'f').decision, 'reconcile_inflight');

(async () => {
  const pending = await verifyPostAction({
    prNumber: 42, expected: { baseBranch: 'main', headSha: 'a'.repeat(40) },
    github: { getPullRequest: async () => ({ baseBranch: 'main', headSha: 'a'.repeat(40), checks: [{ status: 'queued' }] }) },
  });
  assert.equal(pending.state, 'checks_pending');

  assert.equal(pending.queue.kind, 'post_action_reconcile');
  let queuedItem = null;
  const persistedPending = await verifyPostAction({
    prNumber: 42, operationKey: 'op-recheck',
    expected: { baseBranch: 'main' },
    github: { getPullRequest: async () => ({ baseBranch: 'feature', headSha: 'a'.repeat(40), checks: [] }) },
    queueAdapter: { enqueueRecheck: async item => { queuedItem = item; return { queued: true }; } },
  });
  assert.equal(persistedPending.state, 'mismatch');
  assert.equal(queuedItem.kind, 'post_action_reconcile');
  assert.equal(queuedItem.dedupeKey, 'op-recheck:42:mismatch:' + 'a'.repeat(40));
  const unknownChecks = await verifyPostAction({
    prNumber: 42, expected: { baseBranch: 'main' },
    github: { getPullRequest: async () => ({ baseBranch: 'main', headSha: 'a'.repeat(40), checks: [] }) },
  });
  assert.equal(unknownChecks.state, 'state_verified_checks_unknown');

  const mismatch = await verifyPostAction({
    prNumber: 42, expected: { baseBranch: 'main' },
    github: { getPullRequest: async () => ({ baseBranch: 'feature' }) },
  });
  assert.equal(mismatch.state, 'mismatch');
  assert.equal(mismatch.recheckRequired, true);

  const blocked = await executeBaseMigration({
    policy: basePolicy, authorityVerifier, repository: 'NINO-MARIO/NINO', targetBase: 'main', now: 1000,
    ownerVerified: true, evidenceFresh: true, prNumber: 42,
    expectedHeadSha: 'a'.repeat(40), expectedBaseSha: 'b'.repeat(40),
    operationKey: 'op-1', requestFingerprint: 'fp-1',
  }, { ledger: {}, github: {} });
  assert.equal(blocked.state, 'blocked');


  assert.equal(blocked.stage, 'ledger');
  const retargetBlocked = await executeBaseMigration({
    policy: basePolicy, authorityVerifier, repository: 'NINO-MARIO/NINO', targetBase: 'main', now: 1000,
    ownerVerified: true, evidenceFresh: true, prNumber: 42,
    expectedHeadSha: 'a'.repeat(40), expectedBaseSha: 'b'.repeat(40),
    operationKey: 'retarget-42', requestFingerprint: 'retarget-fp',
  }, {
    ledger: { claim: async()=>({state:'claimed',revision:1}), complete:async()=>({state:'succeeded'}),
      fail:async()=>({state:'failed'}), get:async()=>null, enqueueRecheck:async()=>({queued:true}) },
    github: { getPullRequest: async()=>({}), updateBase: async()=>({}) },
  });
  assert.equal(retargetBlocked.state, 'blocked');
  assert.equal(retargetBlocked.stage, 'executor');


  let mergeCalls = 0;
  let ledgerCompleted = false;
  const mergeLedger = {
    claim: async () => ({ state: 'claimed', revision: 4 }),
    complete: async (key, result, revision) => { ledgerCompleted = revision === 4; return { state: 'succeeded' }; },
    fail: async () => ({ state: 'failed' }),
    get: async () => null,
    enqueueRecheck: async () => ({ queued: true }),
  };
  const mergeGithub = {
    getPullRequest: async () => ({
      state: 'open', draft: false, mergeable: true, baseBranch: 'main', headSha: 'a'.repeat(40),
      checksHeadSha: 'a'.repeat(40), checks: [{ status: 'completed', conclusion: 'success' }],
      merged: mergeCalls > 0, mergeSha: mergeCalls > 0 ? 'c'.repeat(40) : null,
    }),
    mergePullRequest: async (number, args) => {
      mergeCalls += 1;
      assert.equal(args.expectedHeadSha, 'a'.repeat(40));
      return { merged: true, sha: 'c'.repeat(40) };
    },
  };
  mergeGithub.mergePullRequest.supportsExpectedHeadSha = true;
  const merged = await executePrMerge({
    policy: basePolicy, authorityVerifier, repository: 'NINO-MARIO/NINO', baseBranch: 'main', now: 1000,
    ownerVerified: true, evidenceFresh: true, prNumber: 42,
    expectedHeadSha: 'a'.repeat(40), operationKey: 'merge-42', requestFingerprint: 'merge-fp',
    dependenciesVerified: true, dependenciesEvidenceHeadSha: 'a'.repeat(40),
  }, { ledger: mergeLedger, github: mergeGithub });
  assert.equal(merged.state, 'succeeded');
  assert.equal(mergeCalls, 1);
  assert.equal(ledgerCompleted, true);

  // No synthetic reviewer approval is required by this executor. GitHub remains
  // authoritative: when branch protection/rulesets reject a merge, the result
  // must stay unconfirmed and must not complete the durable ledger operation.
  let rejectedMergeCalls = 0;
  const rejectedLedger = {
    claim: async () => ({ state: 'claimed', revision: 5 }),
    complete: async () => { throw new Error('rejected merge must not complete ledger'); },
    fail: async () => ({ state: 'failed' }),
    get: async () => null,
    enqueueRecheck: async () => ({ queued: true }),
  };
  const rejectedGithub = {
    getPullRequest: async () => ({
      state: 'open', draft: false, mergeable: true, baseBranch: 'main', headSha: 'a'.repeat(40),
      checksHeadSha: 'a'.repeat(40), checks: [{ status: 'completed', conclusion: 'success' }],
    }),
    mergePullRequest: async () => {
      rejectedMergeCalls += 1;
      return { merged: false, message: 'Branch protection requires review' };
    },
  };
  rejectedGithub.mergePullRequest.supportsExpectedHeadSha = true;
  const rejected = await executePrMerge({
    policy: basePolicy, authorityVerifier, repository: 'NINO-MARIO/NINO', baseBranch: 'main', now: 1000,
    ownerVerified: true, evidenceFresh: true, prNumber: 43,
    expectedHeadSha: 'a'.repeat(40), operationKey: 'merge-43', requestFingerprint: 'merge-fp-2',
    dependenciesVerified: true, dependenciesEvidenceHeadSha: 'a'.repeat(40),
  }, { ledger: rejectedLedger, github: rejectedGithub });
  assert.equal(rejected.state, 'merge_unconfirmed');
  assert.equal(rejectedMergeCalls, 1);

  process.stdout.write('autonomous-command-authority: ok\\n');
})().catch(error => { process.stderr.write(String(error.stack || error) + '\\n'); process.exitCode = 1; });
