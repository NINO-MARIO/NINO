'use strict';

// Read-only GitHub REST adapter for the Council PR-stack evaluator.
// It only GETs public GitHub API resources and never changes refs or PR bases.
const evaluator = require('./repo-work-council-stack.js');
const API_VERSION = '2026-03-10';
const PAGE_SIZE = 100;
const MAX_PR_PAGES = 5;
const MAX_FILE_PAGES = 3;

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function makeHeaders(token) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': API_VERSION };
  if (token) headers.Authorization = 'Bearer ' + token;
  return headers;
}
async function getJson(fetchImpl, url, headers, expected) {
  const response = await fetchImpl(url, { method: 'GET', headers });
  if (!response || response.ok !== true) {
    const status = response && Number.isInteger(response.status) ? response.status : 0;
    throw new Error('github_api_http_' + status);
  }
  const value = await response.json();
  if (expected === 'array' ? !Array.isArray(value) : !isObject(value)) {
    throw new Error('github_api_response_shape_invalid');
  }
  return { value, hasNext: !!(response.headers && typeof response.headers.get === 'function' &&
    /rel="next"/.test(response.headers.get('link') || '')) };
}
function apiUrl(owner, repo, path) {
  return 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + path;
}
function normalizePull(pr) {
  if (!isObject(pr) || !Number.isSafeInteger(pr.number) || !isObject(pr.head) || !isObject(pr.base)) {
    throw new Error('github_pull_request_record_invalid');
  }
  const headRepo = pr.head.repo && pr.head.repo.full_name;
  const baseRepo = pr.base.repo && pr.base.repo.full_name;
  return {
    number: pr.number,
    state: pr.state,
    merged: pr.merged === true || !!pr.merged_at,
    draft: pr.draft === true,
    head_ref: pr.head.ref,
    head_sha: pr.head.sha,
    head_repo: headRepo || null,
    base_ref: pr.base.ref,
    base_sha: pr.base.sha,
    base_repo: baseRepo || null,
    merge_commit_sha: pr.merge_commit_sha || null,
  };
}
async function fetchAllPulls(fetchImpl, owner, repo, headers) {
  const all = [];
  let complete = false;
  for (let page = 1; page <= MAX_PR_PAGES; page++) {
    const result = await getJson(fetchImpl, apiUrl(owner, repo, '/pulls?state=all&per_page=' + PAGE_SIZE + '&page=' + page), headers, 'array');
    all.push(...result.value);
    if (all.length > 1000) throw new Error('github_pull_request_list_exceeds_bound');
    // An explicit Link: rel="next" always wins over page length. A short page
    // with a next link is still incomplete and must never be promoted to complete.
    if (result.hasNext) {
      if (page === MAX_PR_PAGES) break;
      continue;
    }
    if (result.value.length < PAGE_SIZE) { complete = true; break; }
    // A full page without a Link header may be the final page; probe the next
    // bounded page to distinguish it from an API/proxy that omitted pagination.
    if (page < MAX_PR_PAGES) continue;
  }
  return { pulls: all.map(normalizePull), complete };
}
function samePullSnapshot(a, b) {
  return a.number === b.number && a.state === b.state && a.merged === b.merged &&
    a.draft === b.draft && a.head_ref === b.head_ref && a.head_sha === b.head_sha &&
    (a.head_repo === undefined || b.head_repo === undefined || a.head_repo === b.head_repo) &&
    a.base_ref === b.base_ref && a.base_sha === b.base_sha &&
    (a.base_repo === undefined || b.base_repo === undefined || a.base_repo === b.base_repo) &&
    a.merge_commit_sha === b.merge_commit_sha;
}
async function fetchChangedPaths(fetchImpl, owner, repo, prNumber, headers) {
  const paths = [];
  let complete = false;
  for (let page = 1; page <= MAX_FILE_PAGES; page++) {
    const result = await getJson(fetchImpl, apiUrl(owner, repo,
      '/pulls/' + prNumber + '/files?per_page=' + PAGE_SIZE + '&page=' + page), headers, 'array');
    for (const file of result.value) {
      if (!isObject(file) || typeof file.filename !== 'string' || !file.filename || file.filename.length > 300) {
        throw new Error('github_pull_request_file_record_invalid');
      }
      paths.push(file.filename);
    }
    if (paths.length >= 300) break;
    // Do not infer completion from a short page when GitHub explicitly advertises
    // another page. Missing pagination data must fail closed at the page bound.
    if (!result.hasNext) { complete = true; break; }
  }
  return { paths: [...new Set(paths)].sort(), complete };
}
async function fetchCompare(fetchImpl, owner, repo, baseSha, headSha, headers) {
  const result = await getJson(fetchImpl, apiUrl(owner, repo,
    '/compare/' + encodeURIComponent(baseSha) + '...' + encodeURIComponent(headSha)), headers);
  const value = result.value;
  const mergeBase = value.merge_base_commit && value.merge_base_commit.sha;
  const baseCommit = value.base_commit && value.base_commit.sha;
  const files = Array.isArray(value.files) ? value.files : null;
  return {
    base_sha: baseSha,
    head_sha: headSha,
    merge_base_sha: typeof mergeBase === 'string' ? mergeBase : null,
    status: typeof value.status === 'string' ? value.status : 'unknown',
    ahead_by: Number.isSafeInteger(value.ahead_by) ? value.ahead_by : null,
    behind_by: Number.isSafeInteger(value.behind_by) ? value.behind_by : null,
    base_commit_sha: typeof baseCommit === 'string' ? baseCommit : null,
    files_complete: !!files && files.length < 300 && value.too_large !== true,
    file_count: files ? files.length : null,
  };
}
async function collectStackSnapshot(request, options) {
  const opts = options || {};
  const repositoryParts = isObject(request) && typeof request.repository === 'string'
    ? request.repository.split('/') : [];
  if (!isObject(request) || Object.keys(request).some(key => !['repository', 'pull_request_number', 'target_base_ref'].includes(key)) ||
      !Number.isSafeInteger(request.pull_request_number) ||
      request.pull_request_number < 1 || typeof request.target_base_ref !== 'string' ||
      !request.target_base_ref.trim() || request.target_base_ref.length > 200 ||
      !/^[A-Za-z0-9._/-]+$/.test(request.target_base_ref) ||
      request.target_base_ref.startsWith('/') || request.target_base_ref.endsWith('/') ||
      request.target_base_ref !== 'main' ||
      request.target_base_ref.includes('..') || request.target_base_ref.includes('//') ||
      repositoryParts.length !== 2 ||
      repositoryParts.some(part => !/^[A-Za-z0-9_.-]+$/.test(part) || part === '.' || part === '..')) {
    return { ok: false, errors: ['request requires a safe repository, pull_request_number, and the live main target_base_ref'] };
  }
  const token = opts.token;
  if (token !== undefined && (typeof token !== 'string' || !token.trim() || /[\r\n]/.test(token))) {
    return { ok: false, errors: ['token must be a non-empty single-line string when supplied'] };
  }
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') return { ok: false, errors: ['a fetch implementation is required'] };
  const apiBase = opts.apiBase || 'https://api.github.com';
  let parsed;
  try { parsed = new URL(apiBase); } catch (_) { return { ok: false, errors: ['apiBase must be a valid URL'] }; }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'api.github.com' || parsed.pathname !== '/') {
    return { ok: false, errors: ['only official https://api.github.com is allowed'] };
  }
  const [owner, repo] = request.repository.split('/');
  const headers = makeHeaders(token);
  const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
  try {
    const [rootResult, pullList] = await Promise.all([
      getJson(fetchImpl, apiUrl(owner, repo, '/pulls/' + request.pull_request_number), headers),
      fetchAllPulls(fetchImpl, owner, repo, headers),
    ]);
    const root = normalizePull(rootResult.value);
    if (root.number !== request.pull_request_number) throw new Error('github_root_pr_identity_mismatch');
    const chain = [];
    const lineageIssues = [];
    const listedRoot = pullList.pulls.find(pr => pr.number === root.number);
    let lineageComplete = pullList.complete;
    if (!listedRoot || !samePullSnapshot(root, listedRoot)) {
      lineageIssues.push('root PR detail and list snapshots do not match');
      lineageComplete = false;
    }
    const candidatesByHead = new Map();
    const unresolvedHeadRefs = new Set();
    for (const pr of pullList.pulls) {
      if (pr.head_repo === request.repository) {
        if (!candidatesByHead.has(pr.head_ref)) candidatesByHead.set(pr.head_ref, []);
        candidatesByHead.get(pr.head_ref).push(pr);
      } else if (!pr.head_repo && pr.head_ref) {
        unresolvedHeadRefs.add(pr.head_ref);
      }
    }
    const seen = new Set();
    let current = root;
    while (current && chain.length < evaluator.MAX_PRS) {
      if (seen.has(current.number)) { lineageIssues.push('cycle detected at PR #' + current.number); lineageComplete = false; break; }
      seen.add(current.number);
      const candidates = current.base_ref === request.target_base_ref ? [] : (candidatesByHead.get(current.base_ref) || []);
      let parent = null;
      let relation = 'none';
      if (candidates.length > 1) {
        relation = 'ambiguous';
        lineageIssues.push('base branch ' + current.base_ref + ' maps to multiple PRs');
      } else if (candidates.length === 1) {
        parent = candidates[0];
        relation = parent.head_sha === current.base_sha ? 'exact' : 'stale';
        if (relation === 'stale') lineageIssues.push('PR #' + current.number + ' base SHA does not match parent PR #' + parent.number + ' head SHA');
      } else if (unresolvedHeadRefs.has(current.base_ref)) {
        relation = 'ambiguous';
        lineageIssues.push('parent PR head repository identity is unavailable for base branch ' + current.base_ref);
      } else if (current.base_ref !== request.target_base_ref) {
        // A non-target base with no uniquely identified parent PR is not a
        // proven stack root. Do not silently treat an orphan branch as target.
        relation = 'unresolved';
        lineageIssues.push('PR #' + current.number + ' base branch ' + current.base_ref + ' has no uniquely identified parent PR or target-base match');
        lineageComplete = false;
      }
      const paths = await fetchChangedPaths(fetchImpl, owner, repo, current.number, headers);
      if (!paths.complete) lineageIssues.push('changed paths are incomplete for PR #' + current.number);
      chain.push({
        number: current.number, state: current.state, merged: current.merged, draft: current.draft,
        head_ref: current.head_ref, head_sha: current.head_sha, base_ref: current.base_ref,
        base_sha: current.base_sha, merge_commit_sha: current.merge_commit_sha,
        parent_pr_number: parent ? parent.number : null, base_relation_status: relation,
        changed_paths: paths.paths, changed_paths_complete: paths.complete,
      });
      if (relation === 'ambiguous') { lineageComplete = false; break; }
      if (!parent) break;
      current = parent;
    }
    if (chain.length >= evaluator.MAX_PRS && current) {
      lineageIssues.push('PR lineage exceeds the maximum depth');
      lineageComplete = false;
    }
    const targetResult = await getJson(fetchImpl, apiUrl(owner, repo, '/branches/' + encodeURIComponent(request.target_base_ref)), headers);
    const targetSha = targetResult.value.commit && targetResult.value.commit.sha;
    if (typeof targetSha !== 'string' || !/^[a-f0-9]{40}$/i.test(targetSha)) throw new Error('github_target_branch_sha_invalid');
    const currentBaseSha = root.base_sha;
    const [currentToTarget, targetToSource] = await Promise.all([
      fetchCompare(fetchImpl, owner, repo, currentBaseSha, targetSha, headers),
      fetchCompare(fetchImpl, owner, repo, targetSha, root.head_sha, headers),
    ]);
    const mergedAncestorChecks = [];
    for (const parent of chain.slice(1).filter(pr => pr.merged)) {
      if (!parent.merge_commit_sha) {
        lineageIssues.push('merged ancestor PR #' + parent.number + ' has no merge commit SHA');
        continue;
      }
      const compare = await fetchCompare(fetchImpl, owner, repo, parent.merge_commit_sha, targetSha, headers);
      mergedAncestorChecks.push({
        pr_number: parent.number,
        merge_commit_sha: parent.merge_commit_sha,
        target_sha: targetSha,
        base_commit_sha: compare.base_commit_sha,
        merge_base_sha: compare.merge_base_sha,
        status: compare.status,
        ahead_by: compare.ahead_by,
        behind_by: compare.behind_by,
      });
    }
    // Re-read every PR and target branch after comparisons to reject moving snapshots.
    for (const recorded of chain) {
      const freshResult = await getJson(fetchImpl, apiUrl(owner, repo, '/pulls/' + recorded.number), headers);
      const fresh = normalizePull(freshResult.value);
      const recordedNormalized = {
        number: recorded.number, state: recorded.state, merged: recorded.merged, draft: recorded.draft,
        head_ref: recorded.head_ref, head_sha: recorded.head_sha, base_ref: recorded.base_ref,
        base_sha: recorded.base_sha, merge_commit_sha: recorded.merge_commit_sha,
      };
      if (!samePullSnapshot(fresh, recordedNormalized)) {
        lineageIssues.push('PR #' + recorded.number + ' changed during evidence collection');
        lineageComplete = false;
      }
    }
    const freshTargetResult = await getJson(fetchImpl,
      apiUrl(owner, repo, '/branches/' + encodeURIComponent(request.target_base_ref)), headers);
    if (!freshTargetResult.value.commit || freshTargetResult.value.commit.sha !== targetSha) {
      lineageIssues.push('target base branch moved during evidence collection');
      lineageComplete = false;
    }
    // Parent discovery depends on the complete all-state PR listing. Re-read it
    // so a newly opened/closed PR or changed head-repository identity cannot
    // silently invalidate the uniqueness of a branch-to-parent match.
    const freshPullList = await fetchAllPulls(fetchImpl, owner, repo, headers);
    const originalByNumber = new Map(pullList.pulls.map(pr => [pr.number, pr]));
    const freshByNumber = new Map(freshPullList.pulls.map(pr => [pr.number, pr]));
    const sameListing = pullList.complete === freshPullList.complete &&
      originalByNumber.size === freshByNumber.size &&
      [...originalByNumber.entries()].every(([number, pr]) => {
        const fresh = freshByNumber.get(number);
        return !!fresh && samePullSnapshot(pr, fresh);
      });
    if (!sameListing) {
      lineageIssues.push('repository PR listing changed during evidence collection');
      lineageComplete = false;
    }
    const shared = new Map();
    for (const child of chain) {
      for (const path of child.changed_paths) {
        if (!shared.has(path)) shared.set(path, []);
        shared.get(path).push(child.number);
      }
    }
    const sharedPathReview = [...shared.entries()]
      .filter(([, numbers]) => numbers.length > 1)
      .map(([path, numbers]) => ({ path, pull_requests: numbers.sort((a, b) => a - b) }));
    const snapshot = {
      schema_version: 1,
      repository: request.repository,
      root_pr_number: root.number,
      target_base_ref: request.target_base_ref,
      target_base_sha: targetSha,
      source_pr: { number: root.number, head_sha: root.head_sha, state: root.state, merged: root.merged, mergeable: rootResult.value.mergeable === true },
      current_base: { ref: root.base_ref, sha: currentBaseSha },
      pull_requests: chain,
      lineage_complete: lineageComplete && chain.length > 0,
      lineage_issues: lineageIssues,
      current_base_to_target: currentToTarget,
      target_to_source: targetToSource,
      merged_ancestor_checks: mergedAncestorChecks,
      path_audit: {
        complete: chain.every(pr => pr.changed_paths_complete) && currentToTarget.files_complete && targetToSource.files_complete,
        shared_path_review: sharedPathReview,
      },
      observed_at: now(),
    };
    const validation = evaluator.validateSnapshot(snapshot);
    if (!validation.ok) return { ok: false, errors: validation.errors, snapshot };
    return { ok: true, snapshot, report: evaluator.buildFiveRoleReport(snapshot) };
  } catch (error) {
    return { ok: false, errors: [error && error.message ? error.message : 'github_stack_collection_failed'] };
  }
}

module.exports = Object.freeze({ collectStackSnapshot, API_VERSION, PAGE_SIZE, MAX_PR_PAGES, MAX_FILE_PAGES });
