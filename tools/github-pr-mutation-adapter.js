'use strict';

// Provider-neutral adapter factory. The supplied merge operation must forward the
// expected head SHA to GitHub's PR merge endpoint. GitHub's base update endpoint
// has no equivalent atomic expected-head precondition.
function createGitHubPrMutationAdapter(operations) {
  if (!operations || typeof operations.getPullRequest !== 'function' ||
      typeof operations.mergePullRequest !== 'function') {
    throw new TypeError('getPullRequest and mergePullRequest operations are required');
  }
  const getPullRequest = async prNumber => {
    const raw = await operations.getPullRequest(prNumber);
    if (!raw) return null;
    return {
      state: raw.state,
      draft: raw.draft === true,
      baseBranch: raw.baseBranch || raw.base,
      baseSha: raw.baseSha || raw.base_sha,
      headSha: raw.headSha || raw.head_sha,
      merged: raw.merged === true,
      mergeable: raw.mergeable === true,
      mergeSha: raw.mergeSha || raw.merge_commit_sha || null,
      checks: Array.isArray(raw.checks) ? raw.checks : null,
      checksHeadSha: raw.checksHeadSha || raw.checks_head_sha || null,
    };
  };
  const mergePullRequest = async (prNumber, input) => {
    if (!input || !/^[a-f0-9]{40}$/i.test(input.expectedHeadSha || '')) {
      throw new TypeError('merge requires a full expectedHeadSha');
    }
    return operations.mergePullRequest(prNumber, {
      expectedHeadSha: input.expectedHeadSha,
      mergeMethod: input.mergeMethod || 'squash',
    });
  };
  mergePullRequest.supportsExpectedHeadSha = true;
  const updateBase = async () => {
    throw new Error('GitHub PR base update has no atomic expected-head compare-and-swap contract');
  };
  updateBase.supportsExpectedHeadSha = false;
  return { getPullRequest, mergePullRequest, updateBase };
}
module.exports = { createGitHubPrMutationAdapter };
