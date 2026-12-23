'use strict';

const assert = require('assert');
const collector = require('./repo-work-council-github-evidence.js');

const SHA = 'd'.repeat(40);
const NOW = '2020-01-01T00:00:00.000Z';
const checkpoint = {
  schema_version: 2, checkpoint_id: 'github-evidence-001', task_id: 'council-live-001',
  repository: 'NINO-MARIO/NINO', branch: 'feat/council-report',
  base_sha: 'a'.repeat(40), head_sha: SHA, updated_at: NOW, risk_tier: 1,
  allowed_paths: ['house/repo-work-council-report.js'],
  turns: [
    { turn_id: 'raven', sequence: 1, persona_id: 'intj-raven', phase: 'architecture', content: 'Inspect the report source.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: [] },
    { turn_id: 'lumen', sequence: 2, persona_id: 'intp-lumen', phase: 'evidence', content: 'Confirm the source and CI run.', evidence_refs: ['ev-source', 'ev-ci'], uncertainties: [], responds_to: ['raven'] },
    { turn_id: 'vesper', sequence: 3, persona_id: 'entj-vesper', phase: 'planning', content: 'Use a read-only collector.', evidence_refs: ['ev-test'], uncertainties: [], responds_to: ['raven', 'lumen'] },
    { turn_id: 'kiro', sequence: 4, persona_id: 'entp-kiro', phase: 'challenge', content: 'Reject stale heads and incomplete jobs.', evidence_refs: ['ev-ci'], uncertainties: [], responds_to: ['raven', 'lumen', 'vesper'] },
    { turn_id: 'nino', sequence: 5, persona_id: 'nino-synthesis', phase: 'synthesis', content: 'Report only verified facts.', evidence_refs: ['ev-source', 'ev-ci'], uncertainties: [], responds_to: ['raven', 'lumen', 'vesper', 'kiro'] },
  ],
  evidence_catalog: [
    { evidence_id: 'ev-source', kind: 'source', reference: 'house/repo-work-council-report.js', claim: 'Report source exists at checkpoint SHA.', status: 'verified', observed_at: NOW, revision_sha: SHA },
    { evidence_id: 'ev-test', kind: 'test', reference: 'house/repo-work-council-github-evidence.test.js', claim: 'Collector test source exists at checkpoint SHA.', status: 'verified', observed_at: NOW, revision_sha: SHA },
    { evidence_id: 'ev-ci', kind: 'workflow', reference: 'workflow:9001', claim: 'House and browser checks passed at checkpoint SHA.', status: 'verified', observed_at: NOW, revision_sha: SHA, run_id: '9001', conclusion: 'success' },
  ],
  synthesis: { decision: 'continue', summary: 'Use only exact-head GitHub observations.', next_action: 'run_focused_tests', evidence_refs: ['ev-source', 'ev-ci'], unresolved: [], dissent: [] },
};

function response(value, status) {
  return { ok: status === undefined || status === 200, status: status || 200, json: async () => value };
}
function fixtureFetch(overrides) {
  const calls = [];
  const values = Object.assign({
    '/contents/house/repo-work-council-report.js': { type: 'file', path: 'house/repo-work-council-report.js', sha: '1'.repeat(40) },
    '/contents/house/repo-work-council-github-evidence.test.js': { type: 'file', path: 'house/repo-work-council-github-evidence.test.js', sha: '2'.repeat(40) },
    '/actions/runs/9001': {
      id: 9001, head_sha: SHA, status: 'completed', conclusion: 'success', run_attempt: 2,
      event: 'pull_request', path: '.github/workflows/house-and-browser.yml',
      html_url: 'https://github.com/NINO-MARIO/NINO/actions/runs/9001',
      repository: { full_name: 'NINO-MARIO/NINO' },
    },
    '/actions/runs/9001/jobs?per_page=100&page=1': {
      total_count: 2,
      jobs: [
        { id: 101, name: 'house', status: 'completed', conclusion: 'success' },
        { id: 102, name: 'Terminal Agent browser integration', status: 'completed', conclusion: 'success' },
      ],
    },
  }, overrides || {});
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const key = url.includes('/contents/') ? url.slice(url.indexOf('/contents/')).split('?')[0] : url.slice(url.indexOf('/actions/'));
    const value = values[key] || values[url.slice(url.indexOf('/actions/'))];
    return value ? response(value) : response({ message: 'Not Found' }, 404);
  };
  return { fetchImpl, calls };
}

let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log('ok   repo-work-council-github-evidence: ' + name); }

(async () => {
  await check('collects exact-SHA file snapshots and completed workflow plus required jobs', async () => {
    const fixture = fixtureFetch();
    const result = await collector.collectAndBuildReport(checkpoint, {
      fetchImpl: fixture.fetchImpl, now: () => '2026-12-23T09:01:00.000Z',
      requiredJobsByRun: { '9001': ['house', 'Terminal Agent browser integration'] },
    });
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.collection.complete, true);
    assert.strictEqual(result.report.evidence_summary.evidence_backed, true);
    assert.strictEqual(result.report.required_workflows[0].passed, true);
    assert.strictEqual(fixture.calls.every(call => call.init.method === 'GET'), true);
    assert.strictEqual(fixture.calls.every(call => call.init.headers['X-GitHub-Api-Version'] === collector.API_VERSION), true);
    assert.strictEqual(fixture.calls[0].url.includes('ref=' + SHA), true);
  });
  await check('rejects a workflow from a different repository', async () => {
    const fixture = fixtureFetch({ '/actions/runs/9001': {
      id: 9001, head_sha: SHA, status: 'completed', conclusion: 'success',
      repository: { full_name: 'someone-else/other-repo' },
    } });
    const result = await collector.collectGitHubEvidence(checkpoint, { fetchImpl: fixture.fetchImpl });
    assert.strictEqual(result.observations.some(item => item.evidence_id === 'ev-ci'), false);
    assert.strictEqual(result.complete, false);
    assert.strictEqual(result.issues.some(item => item.reason === 'github_run_repository_mismatch'), true);
  });
  await check('retains stale run head as stale evidence rather than silently upgrading it', async () => {
    const fixture = fixtureFetch({ '/actions/runs/9001': {
      id: 9001, head_sha: 'e'.repeat(40), status: 'completed', conclusion: 'success',
      repository: { full_name: 'NINO-MARIO/NINO' },
    } });
    const result = await collector.collectAndBuildReport(checkpoint, { fetchImpl: fixture.fetchImpl });
    assert.strictEqual(result.report.required_workflows[0].status, 'stale');
    assert.strictEqual(result.report.effective_state.can_continue, false);
  });
  await check('does not pass a workflow when a required job was skipped', async () => {
    const fixture = fixtureFetch({
      '/actions/runs/9001/jobs?per_page=100&page=1': {
        total_count: 2,
        jobs: [
          { id: 101, name: 'house', status: 'completed', conclusion: 'success' },
          { id: 102, name: 'Terminal Agent browser integration', status: 'completed', conclusion: 'skipped' },
        ],
      },
    });
    const result = await collector.collectAndBuildReport(checkpoint, {
      fetchImpl: fixture.fetchImpl,
      requiredJobsByRun: { '9001': ['house', 'Terminal Agent browser integration'] },
    });
    assert.strictEqual(result.report.required_workflows[0].passed, false);
    assert.strictEqual(result.report.effective_state.can_continue, false);
  });
  await check('keeps queued or in-progress runs as not passed', async () => {
    const fixture = fixtureFetch({ '/actions/runs/9001': {
      id: 9001, head_sha: SHA, status: 'in_progress', conclusion: null, run_attempt: 1,
      event: 'pull_request', path: '.github/workflows/house-and-browser.yml',
      repository: { full_name: 'NINO-MARIO/NINO' },
    } });
    const result = await collector.collectAndBuildReport(checkpoint, { fetchImpl: fixture.fetchImpl, requiredJobsByRun: { '9001': ['house'] } });
    assert.strictEqual(result.report.required_workflows[0].status, 'verified_not_passed');
    assert.strictEqual(result.report.effective_state.can_continue, false);
  });
  await check('marks truncated job pagination incomplete instead of assuming success', async () => {
    const fixture = fixtureFetch({
      '/actions/runs/9001/jobs?per_page=100&page=1': { total_count: 101, jobs: Array.from({ length: 100 }, (_, i) => ({ id: 200 + i, name: 'job-' + i, status: 'completed', conclusion: 'success' })) },
      '/actions/runs/9001/jobs?per_page=100&page=2': { total_count: 101, jobs: [] },
    });
    const result = await collector.collectAndBuildReport(checkpoint, { fetchImpl: fixture.fetchImpl, requiredJobsByRun: { '9001': ['house'] } });
    assert.strictEqual(result.collection.complete, false);
    assert.strictEqual(result.report.required_workflows[0].passed, false);
  });
  await check('does not pass workflows when critical job names were not explicitly configured', async () => {
    const fixture = fixtureFetch();
    const result = await collector.collectAndBuildReport(checkpoint, { fetchImpl: fixture.fetchImpl });
    assert.strictEqual(result.report.required_workflows[0].status, 'verified_not_passed');
    assert.strictEqual(result.collection.complete, false);
    assert.strictEqual(result.collection.issues.some(item => item.reason === 'required_workflow_jobs_not_configured'), true);
  });
  await check('deduplicates repeated file reads within one checkpoint collection', async () => {
    const expanded = Object.assign({}, checkpoint, {
      evidence_catalog: checkpoint.evidence_catalog.concat([
        { evidence_id: 'ev-source-copy', kind: 'source', reference: 'house/repo-work-council-report.js', claim: 'Same source file is referenced again.', status: 'verified', observed_at: NOW, revision_sha: SHA },
      ]),
    });
    const fixture = fixtureFetch();
    const result = await collector.collectGitHubEvidence(expanded, {
      fetchImpl: fixture.fetchImpl, requiredJobsByRun: { '9001': ['house'] },
    });
    assert.strictEqual(result.observations.filter(item => item.evidence_id === 'ev-source-copy').length, 1);
    assert.strictEqual(fixture.calls.filter(call => call.url.includes('/contents/house/repo-work-council-report.js')).length, 1);
  });
  await check('does not label runtime or external evidence verified without a dedicated adapter', async () => {
    const expanded = Object.assign({}, checkpoint, {
      evidence_catalog: checkpoint.evidence_catalog.concat([
        { evidence_id: 'ev-runtime', kind: 'runtime', reference: 'device:android', claim: 'Runtime benchmark exists.', status: 'verified', observed_at: NOW, revision_sha: SHA },
      ]),
    });
    const result = await collector.collectGitHubEvidence(expanded, { fetchImpl: fixtureFetch().fetchImpl });
    assert.strictEqual(result.observations.some(item => item.evidence_id === 'ev-runtime'), false);
    assert.strictEqual(result.issues.some(item => item.reason === 'evidence_kind_requires_a_dedicated_adapter'), true);
  });
  await check('refuses non-GitHub API hosts and malformed required job maps', async () => {
    const fetchImpl = async () => { throw new Error('must not call'); };
    assert.strictEqual((await collector.collectGitHubEvidence(checkpoint, { fetchImpl, apiBase: 'http://api.github.com' })).ok, false);
    assert.strictEqual((await collector.collectGitHubEvidence(checkpoint, { fetchImpl, requiredJobsByRun: { '9001': ['house', 'house'] } })).ok, false);
  });
  await check('keeps API errors as visible collection issues without fabricating observations', async () => {
    const fixture = fixtureFetch();
    const result = await collector.collectGitHubEvidence(checkpoint, { fetchImpl: async (url, init) => {
      if (url.includes('/actions/runs/9001')) return response({ message: 'Forbidden' }, 403);
      return fixture.fetchImpl(url, init);
    } });
    assert.strictEqual(result.observations.some(item => item.evidence_id === 'ev-ci'), false);
    assert.strictEqual(result.issues.some(item => item.reason === 'github_api_http_403'), true);
  });
  console.log('PASS ' + passed + ' repository work council GitHub evidence checks');
})().catch(error => { console.error(error); process.exitCode = 1; });
