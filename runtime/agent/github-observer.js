'use strict';

// Read-only GitHub observer for the NINO command base. Every request is a fixed,
// allowlisted GET against api.github.com; task payloads never contain credentials.
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const SHA_RE = /^[0-9a-f]{40}$/;
const MAX_RESPONSE_BYTES = 512 * 1024;

function createGitHubReadOnlyHandlers(options = {}) {
  const repository = options.repository || 'NINO-MARIO/NINO';
  const token = options.token || '';
  const fetchImpl = options.fetch || globalThis.fetch;
  const timeoutMs = options.timeoutMs === undefined ? 10000 : options.timeoutMs;
  if (!REPO_RE.test(repository) || repository.split('/').some(part => part === '.' || part === '..')) {
    throw new Error('GitHub repository must be a safe owner/name');
  }
  if (typeof token !== 'string' || (token && token.length < 20)) throw new Error('GitHub read-only token is invalid');
  if (typeof fetchImpl !== 'function') throw new Error('a Fetch-compatible implementation is required');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60000) throw new Error('GitHub observer timeout is invalid');

  async function get(apiPath) {
    const url = new URL(apiPath, 'https://api.github.com');
    if (url.origin !== 'https://api.github.com' || !url.pathname.startsWith('/repos/' + repository + '/')) {
      throw new Error('GitHub observer rejected an out-of-scope API path');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = {
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'NINO-Persistent-Runtime-ReadOnly-Observer',
      };
      if (token) headers.authorization = 'Bearer ' + token;
      const response = await fetchImpl(url, { method: 'GET', headers, signal: controller.signal });
      const raw = await response.text();
      if (Buffer.byteLength(raw, 'utf8') > MAX_RESPONSE_BYTES) throw new Error('GitHub API response exceeds the size limit');
      if (!response.ok) throw new Error('GitHub read-only API returned HTTP ' + response.status);
      let value;
      try { value = JSON.parse(raw); } catch (_) { throw new Error('GitHub API returned invalid JSON'); }
      return value;
    } catch (error) {
      if (controller.signal.aborted) throw new Error('GitHub read-only request timed out');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function commitChecks(payload) {
    if (!payload || typeof payload !== 'object' || !SHA_RE.test(payload.commit_sha || '')) {
      throw new Error('commit_sha must be a full 40-character hexadecimal SHA');
    }
    const [checks, status] = await Promise.all([
      get('/repos/' + repository + '/commits/' + payload.commit_sha + '/check-runs?per_page=100'),
      get('/repos/' + repository + '/commits/' + payload.commit_sha + '/status'),
    ]);
    const rows = Array.isArray(checks.check_runs)
      ? checks.check_runs.filter(item => item && typeof item === 'object' && !Array.isArray(item))
      : [];
    const totalCount = Number.isInteger(checks.total_count) ? checks.total_count : rows.length;
    return {
      repository,
      commit_sha: payload.commit_sha,
      total_count: totalCount,
      combined_status: typeof status.state === 'string' ? status.state : 'unknown',
      truncated: totalCount > 50 || rows.length > 50,
      checks: rows.slice(0, 50).map(item => ({
        name: String(item.name || '').slice(0, 120),
        status: String(item.status || 'unknown').slice(0, 32),
        conclusion: item.conclusion == null ? null : String(item.conclusion).slice(0, 32),
        completed_at: item.completed_at || null,
      })),
    };
  }

  async function prStatus(payload) {
    if (!payload || typeof payload !== 'object' ||
        !Number.isSafeInteger(payload.pr_number) || payload.pr_number < 1 || payload.pr_number > 1000000) {
      throw new Error('pr_number must be a positive integer');
    }
    const pr = await get('/repos/' + repository + '/pulls/' + payload.pr_number);
    if (!pr.head || !SHA_RE.test(pr.head.sha || '') || !pr.base || !SHA_RE.test(pr.base.sha || '')) {
      throw new Error('GitHub returned an invalid pull request reference');
    }
    const checks = await commitChecks({ commit_sha: pr.head.sha });
    return {
      repository,
      number: pr.number,
      title: String(pr.title || '').slice(0, 300),
      state: pr.state,
      draft: !!pr.draft,
      merged: !!pr.merged,
      mergeable: typeof pr.mergeable === 'boolean' ? pr.mergeable : null,
      updated_at: pr.updated_at || null,
      head: { branch: String(pr.head.ref || '').slice(0, 255), sha: pr.head.sha },
      base: { branch: String(pr.base.ref || '').slice(0, 255), sha: pr.base.sha },
      checks,
    };
  }

  async function mainBranch() {
    const branch = await get('/repos/' + repository + '/branches/main');
    if (!branch.commit || !SHA_RE.test(branch.commit.sha || '')) throw new Error('GitHub returned an invalid main branch SHA');
    return {
      repository,
      branch: 'main',
      sha: branch.commit.sha,
      protected: typeof branch.protected === 'boolean' ? branch.protected : null,
    };
  }

  return Object.freeze({
    'runtime.github.pr-status': prStatus,
    'runtime.github.commit-checks': commitChecks,
    'runtime.github.main-branch': mainBranch,
  });
}

module.exports = { createGitHubReadOnlyHandlers };
