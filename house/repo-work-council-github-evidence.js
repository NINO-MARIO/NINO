'use strict';

// Read-only GitHub REST evidence collector for repository-work Council reports.
// The caller supplies fetch/token; this module never writes to GitHub or executes repo code.
const council = require('./repo-work-council.js');
const reportBuilder = require('./repo-work-council-report.js');
const API_VERSION = '2026-03-10';
const MAX_JOB_PAGES = 5;
const SHA_RE = /^[a-f0-9]{40}$/i;
const WORKFLOW_KINDS = new Set(['workflow']);
const FILE_KINDS = new Set(['source', 'test']);

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validRequiredJobs(value) {
  if (value === undefined) return {};
  if (!isObject(value)) return null;
  const result = {};
  for (const [runId, names] of Object.entries(value)) {
    if (!/^\d{1,20}$/.test(runId) || !Array.isArray(names) || names.length > 32 ||
        names.some(name => typeof name !== 'string' || !name.trim() || name.length > 200) ||
        new Set(names).size !== names.length) return null;
    result[runId] = names.slice();
  }
  return result;
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

function makeHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': API_VERSION,
  };
  if (token) headers.Authorization = 'Bearer ' + token;
  return headers;
}

async function getJson(fetchImpl, url, headers) {
  const response = await fetchImpl(url, { method: 'GET', headers });
  if (!response || response.ok !== true) {
    const status = response && Number.isInteger(response.status) ? response.status : 0;
    throw new Error('github_api_http_' + status);
  }
  const value = await response.json();
  if (!isObject(value)) throw new Error('github_api_invalid_json_object');
  return value;
}

function workflowConclusion(run) {
  if (typeof run.conclusion === 'string' && run.conclusion) return run.conclusion;
  if (['queued', 'in_progress', 'waiting', 'requested', 'pending'].includes(run.status)) return 'queued';
  return 'unknown';
}

function summarizeJobs(jobs) {
  return jobs.map(job => ({
    name: job.name,
    status: job.status,
    conclusion: job.conclusion || 'unknown',
  }));
}

function checkRequiredJobs(requiredNames, jobs) {
  const errors = [];
  for (const name of requiredNames) {
    const matches = jobs.filter(job => job.name === name);
    if (matches.length === 0) {
      errors.push({ job: name, status: 'missing' });
    } else {
      const failed = matches.filter(job => job.status !== 'completed' || job.conclusion !== 'success');
      if (failed.length) errors.push({ job: name, status: 'not_all_passed', attempts: failed.length });
    }
  }
  if (requiredNames.length === 0) errors.push({ reason: 'no_required_jobs_configured' });
  return { configured: requiredNames.length > 0, passed: requiredNames.length > 0 && errors.length === 0, errors };
}

async function fetchAllJobs(fetchImpl, apiBase, owner, repo, runId, headers) {
  const jobs = [];
  let totalCount = null;
  for (let page = 1; page <= MAX_JOB_PAGES; page++) {
    const payload = await getJson(
      fetchImpl,
      apiBase + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
        '/actions/runs/' + encodeURIComponent(runId) + '/jobs?per_page=100&page=' + page,
      headers
    );
    if (!Array.isArray(payload.jobs) || !Number.isSafeInteger(payload.total_count) || payload.total_count < 0) {
      throw new Error('github_jobs_payload_invalid');
    }
    if (totalCount === null) totalCount = payload.total_count;
    if (payload.total_count !== totalCount) throw new Error('github_jobs_total_changed_during_read');
    if (payload.jobs.some(job => !isObject(job) || !Number.isSafeInteger(job.id) || typeof job.name !== 'string' || typeof job.status !== 'string')) {
      throw new Error('github_job_record_invalid');
    }
    jobs.push(...payload.jobs);
    if (new Set(jobs.map(job => job.id)).size !== jobs.length) throw new Error('github_job_ids_duplicated');
    if (jobs.length > totalCount) throw new Error('github_jobs_exceed_reported_total');
    if (jobs.length >= totalCount) return { jobs, complete: true, total_count: totalCount };
    if (payload.jobs.length === 0) break;
  }
  return { jobs, complete: false, total_count: totalCount };
}

async function collectGitHubEvidence(checkpoint, options) {
  const opts = options || {};
  const checked = council.validateCheckpoint(checkpoint);
  if (!checked.ok) return { ok: false, errors: checked.errors, observations: [], issues: [] };
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') {
    return { ok: false, errors: ['a fetch implementation is required'], observations: [], issues: [] };
  }
  const token = opts.token;
  if (token !== undefined && (typeof token !== 'string' || !token.trim() || /[\r\n]/.test(token))) {
    return { ok: false, errors: ['token must be a non-empty single-line string when supplied'], observations: [], issues: [] };
  }
  const apiBase = opts.apiBase || 'https://api.github.com';
  let parsedBase;
  try { parsedBase = new URL(apiBase); } catch (_) {
    return { ok: false, errors: ['apiBase must be a valid HTTPS GitHub API URL'], observations: [], issues: [] };
  }
  if (parsedBase.protocol !== 'https:' || parsedBase.hostname !== 'api.github.com' || parsedBase.pathname !== '/') {
    return { ok: false, errors: ['only the official https://api.github.com endpoint is allowed'], observations: [], issues: [] };
  }
  const requiredJobs = validRequiredJobs(opts.requiredJobsByRun);
  if (!requiredJobs) return { ok: false, errors: ['requiredJobsByRun must map run IDs to unique bounded job names'], observations: [], issues: [] };
  const now = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
  const headers = makeHeaders(token);
  const [owner, repo] = checkpoint.repository.split('/');
  const baseUrl = parsedBase.origin;
  const observations = [];
  const issues = [];
  const contentCache = new Map();
  const runCache = new Map();
  const jobsCache = new Map();

  for (const item of checkpoint.evidence_catalog || []) {
    try {
      if (FILE_KINDS.has(item.kind)) {
        if (!item.reference || item.reference.startsWith('/') || item.reference.split('/').some(part => part === '..' || part === '.')) {
          throw new Error('unsafe_repository_path');
        }
        const url = baseUrl + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
          '/contents/' + encodePath(item.reference) + '?ref=' + encodeURIComponent(checkpoint.head_sha);
        if (!contentCache.has(item.reference)) contentCache.set(item.reference, getJson(fetchImpl, url, headers));
        const file = await contentCache.get(item.reference);
        if (file.type !== 'file' || file.path !== item.reference || !SHA_RE.test(file.sha || '')) {
          throw new Error('github_content_does_not_match_expected_file');
        }
        observations.push({
          evidence_id: item.evidence_id,
          reference: item.reference,
          claim: item.claim,
          revision_sha: checkpoint.head_sha,
          observed_at: now(),
          provider: 'github-rest',
          source_path: file.path,
          source_blob_sha: file.sha,
        });
      } else if (WORKFLOW_KINDS.has(item.kind)) {
        if (!/^\d{1,20}$/.test(item.run_id || '')) throw new Error('invalid_workflow_run_id');
        if (!runCache.has(item.run_id)) runCache.set(item.run_id, getJson(
          fetchImpl,
          baseUrl + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
            '/actions/runs/' + encodeURIComponent(item.run_id),
          headers
        ));
        const run = await runCache.get(item.run_id);
        if (String(run.id) !== String(item.run_id)) throw new Error('github_run_id_mismatch');
        if (!isObject(run.repository) || run.repository.full_name !== checkpoint.repository) {
          throw new Error('github_run_repository_mismatch');
        }
        if (!jobsCache.has(item.run_id)) jobsCache.set(item.run_id, fetchAllJobs(fetchImpl, baseUrl, owner, repo, item.run_id, headers));
        const jobsResult = await jobsCache.get(item.run_id);
        const jobs = summarizeJobs(jobsResult.jobs);
        const required = checkRequiredJobs(requiredJobs[item.run_id] || [], jobs);
        const actualConclusion = workflowConclusion(run);
        observations.push({
          evidence_id: item.evidence_id,
          reference: item.reference,
          claim: item.claim,
          revision_sha: typeof run.head_sha === 'string' ? run.head_sha : '',
          run_id: String(run.id),
          conclusion: actualConclusion,
          observed_at: now(),
          provider: 'github-rest',
          run_status: typeof run.status === 'string' ? run.status : 'unknown',
          run_attempt: Number.isSafeInteger(run.run_attempt) ? run.run_attempt : null,
          event: typeof run.event === 'string' ? run.event : 'unknown',
          workflow_path: typeof run.path === 'string' ? run.path : 'unknown',
          run_url: typeof run.html_url === 'string' ? run.html_url : null,
          jobs,
          jobs_complete: jobsResult.complete,
          required_jobs: required.errors,
          required_jobs_configured: required.configured,
          required_jobs_passed: required.passed,
        });
        if (!jobsResult.complete) issues.push({ evidence_id: item.evidence_id, reason: 'workflow_job_list_incomplete', total_jobs: jobsResult.total_count });
        if (!required.configured) issues.push({ evidence_id: item.evidence_id, reason: 'required_workflow_jobs_not_configured' });
        if (required.configured && !required.passed) issues.push({ evidence_id: item.evidence_id, reason: 'required_workflow_jobs_not_passed', details: required.errors });
      } else {
        issues.push({ evidence_id: item.evidence_id, reason: 'evidence_kind_requires_a_dedicated_adapter', kind: item.kind });
      }
    } catch (error) {
      issues.push({
        evidence_id: item.evidence_id,
        reason: error && typeof error.message === 'string' ? error.message : 'github_evidence_collection_failed',
      });
    }
  }
  return { ok: true, errors: [], observations, issues, complete: issues.length === 0 };
}

async function collectAndBuildReport(checkpoint, options) {
  const collected = await collectGitHubEvidence(checkpoint, options);
  if (!collected.ok) return { ok: false, errors: collected.errors, collection: collected, report: null };
  const requiredRuns = (checkpoint.evidence_catalog || [])
    .filter(item => item.kind === 'workflow')
    .map(item => item.run_id);
  const built = reportBuilder.buildReport(checkpoint, collected.observations, requiredRuns);
  return {
    ok: built.ok,
    errors: built.errors,
    collection: {
      complete: collected.complete,
      issues: collected.issues,
      observed_items: collected.observations.length,
    },
    report: built.report,
  };
}

module.exports = Object.freeze({
  collectGitHubEvidence,
  collectAndBuildReport,
  API_VERSION,
});
