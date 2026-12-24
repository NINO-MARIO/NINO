'use strict';

// Classify GitHub-native stack metadata separately from a manually stacked base chain.
// This module is pure: it reads supplied API snapshots and never mutates GitHub.
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function repositoryName(repo) {
  return isRecord(repo) && nonEmpty(repo.full_name) ? repo.full_name.toLowerCase() : null;
}

function inspectStackEvidence(input) {
  if (!isRecord(input)) throw new TypeError('stack evidence input is required');
  const pullRequest = input.pullRequest;
  if (!isRecord(pullRequest)) throw new TypeError('pullRequest must be a GitHub pull request resource');

  const stack = pullRequest.stack;
  if (stack !== undefined && stack !== null) {
    if (!isRecord(stack) || Object.keys(stack).length === 0) {
      return {
        classification: 'unknown',
        nativeStack: false,
        reason: 'GitHub returned a malformed or empty stack field; do not infer membership.',
        evidence: { source: 'pull_request_rest_resource', stackFieldPresent: true },
        mutationAllowed: false,
      };
    }
    return {
      classification: 'native_stack',
      nativeStack: true,
      reason: 'The pull request resource contains GitHub-native stack metadata.',
      evidence: {
        source: 'pull_request_rest_resource',
        stackFieldPresent: true,
        stackMetadata: { ...stack },
        pullRequestNumber: Number.isSafeInteger(pullRequest.number) ? pullRequest.number : null,
      },
      mutationAllowed: false,
    };
  }

  const basePullRequest = input.basePullRequest;
  if (basePullRequest !== undefined && basePullRequest !== null) {
    if (!isRecord(basePullRequest) || !isRecord(basePullRequest.head) ||
        !isRecord(pullRequest.base) || !isRecord(basePullRequest.head.repo) ||
        !isRecord(pullRequest.base.repo)) {
      return {
        classification: 'unknown',
        nativeStack: false,
        reason: 'A possible parent PR was supplied but its repository/ref evidence is incomplete.',
        evidence: { source: 'pull_request_rest_resource', stackFieldPresent: false },
        mutationAllowed: false,
      };
    }
    const sameRepository = repositoryName(basePullRequest.head.repo) !== null &&
      repositoryName(basePullRequest.head.repo) === repositoryName(pullRequest.base.repo);
    const matchingRef = nonEmpty(basePullRequest.head.ref) &&
      basePullRequest.head.ref === pullRequest.base.ref;
    const matchingSha = nonEmpty(basePullRequest.head.sha) &&
      nonEmpty(pullRequest.base.sha) &&
      basePullRequest.head.sha === pullRequest.base.sha;
    if (sameRepository && matchingRef && matchingSha) {
      return {
        classification: 'manual_base_chain',
        nativeStack: false,
        reason: 'The child PR base matches the supplied parent PR head in the same repository, but GitHub-native stack metadata is absent.',
        evidence: {
          source: 'pull_request_and_parent_pull_request_resources',
          stackFieldPresent: false,
          pullRequestNumber: Number.isSafeInteger(pullRequest.number) ? pullRequest.number : null,
          parentPullRequestNumber: Number.isSafeInteger(basePullRequest.number) ? basePullRequest.number : null,
          baseRef: pullRequest.base.ref,
          baseSha: pullRequest.base.sha,
          parentHeadSha: basePullRequest.head.sha,
          sameRepository,
        },
        mutationAllowed: false,
      };
    }
  }

  if (nonEmpty(input.defaultBranch) && isRecord(pullRequest.base) &&
      pullRequest.base.ref === input.defaultBranch) {
    return {
      classification: 'not_stacked',
      nativeStack: false,
      reason: 'No native stack metadata is present and the PR targets the declared default branch.',
      evidence: {
        source: 'pull_request_rest_resource',
        stackFieldPresent: false,
        baseRef: pullRequest.base.ref,
        defaultBranch: input.defaultBranch,
      },
      mutationAllowed: false,
    };
  }

  return {
    classification: 'unknown',
    nativeStack: false,
    reason: 'No native stack metadata or fully verified parent-PR base relationship was supplied.',
    evidence: {
      source: 'pull_request_rest_resource',
      stackFieldPresent: false,
      baseRef: isRecord(pullRequest.base) && nonEmpty(pullRequest.base.ref) ? pullRequest.base.ref : null,
    },
    mutationAllowed: false,
  };
}

module.exports = { inspectStackEvidence };
