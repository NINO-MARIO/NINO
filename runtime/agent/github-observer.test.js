'use strict';

const assert = require('node:assert/strict');
const { createGitHubReadOnlyHandlers } = require('./github-observer');

async function run() {
  const sha = 'a'.repeat(40);
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url: String(url), method: options.method, headers: options.headers });
    let body;
    if (String(url).includes('/pulls/415')) {
      body = {
        number: 415, title: 'Persistent Runtime Agent', state: 'open', draft: true,
        merged: false, mergeable: true, updated_at: '2026-12-24T00:00:00Z',
        head: { ref: 'runtime/agent', sha }, base: { ref: 'main', sha: 'b'.repeat(40) },
      };
    } else if (String(url).includes('/check-runs')) {
      body = { total_count: 1, check_runs: [{ name: 'house', status: 'completed', conclusion: 'success', completed_at: '2026-12-24T00:01:00Z' }] };
    } else if (String(url).endsWith('/status')) {
      body = { state: 'success' };
    } else if (String(url).endsWith('/branches/main')) {
      body = { protected: false, commit: { sha: 'b'.repeat(40) } };
    } else {
      throw new Error('unexpected URL ' + url);
    }
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  };
  const handlers = createGitHubReadOnlyHandlers({
    repository: 'NINO-MARIO/NINO',
    token: 'github-read-only-token-' + 'x'.repeat(24),
    fetch: fakeFetch,
  });

  const pr = await handlers['runtime.github.pr-status']({ pr_number: 415 });
  assert.equal(pr.number, 415);
  assert.equal(pr.head.sha, sha);
  assert.equal(pr.checks.combined_status, 'success');
  assert.equal(pr.checks.checks[0].name, 'house');
  assert.equal(pr.merged, false);

  const checks = await handlers['runtime.github.commit-checks']({ commit_sha: sha });
  assert.equal(checks.total_count, 1);
  assert.equal(checks.checks[0].conclusion, 'success');
  const main = await handlers['runtime.github.main-branch']({});
  assert.equal(main.branch, 'main');
  assert.equal(main.sha, 'b'.repeat(40));

  assert.ok(calls.length >= 5);
  assert.ok(calls.every(call => call.method === 'GET'));
  assert.ok(calls.every(call => call.url.startsWith('https://api.github.com/repos/NINO-MARIO/NINO/')));
  assert.ok(calls.every(call => call.headers.authorization.startsWith('Bearer ')));
  await assert.rejects(handlers['runtime.github.commit-checks']({ commit_sha: 'short' }), /full 40-character/);
  await assert.rejects(Promise.resolve().then(() => createGitHubReadOnlyHandlers({ repository: '../other/repo', fetch: fakeFetch })), /safe owner\/name/);
  console.log('read-only GitHub observer: allowlisted GETs, scoped repo, PR/check status and validation passed');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
