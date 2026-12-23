'use strict';

// Read-only intake worker. Issue content is data only: this module never executes
// shell text, scripts, provider prompts, repository writes, or release actions.
const crypto = require('crypto');

const OWNER_ID = 283707652;
const REPOSITORY = 'NINO-MARIO/NINO';
const TITLE_PREFIX = '[NINO-TASK]';
const RECEIPT_MARKER = '<!-- NINO_WORKER_RECEIPT_V1';
const LEASE_MS = 10 * 60 * 1000;
const MAX_TASKS_PER_RUN = 10;
const PROGRESS = ['posted', 'fetched', 'injected', 'checkpointed', 'acknowledged', 'completed'];

function fail(message) { const error = new Error(message); error.code = 'NINO_WORKER_INVALID'; throw error; }
function sha256(value) { return crypto.createHash('sha256').update(value, 'utf8').digest('hex'); }
function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function boundedText(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }

function section(body, heading, nextHeading) {
  const start = body.indexOf(heading);
  if (start < 0) return '';
  const from = start + heading.length;
  const end = nextHeading ? body.indexOf(nextHeading, from) : -1;
  return body.slice(from, end < 0 ? body.length : end).trim();
}

function parseTaskBody(issue) {
  if (!isObject(issue) || !Number.isSafeInteger(issue.number) || issue.number < 1 ||
      issue.user?.id !== OWNER_ID || issue.state !== 'open' ||
      typeof issue.title !== 'string' || !issue.title.startsWith(TITLE_PREFIX) ||
      typeof issue.body !== 'string' || issue.body.length > 12000) {
    fail('issue is not an open owner-authored NINO task');
  }
  const objective = section(issue.body, '## Objective', '## Acceptance criteria').replace(/<!--[\s\S]*?-->/g, '').trim();
  const criteriaBlock = section(issue.body, '## Acceptance criteria', '## Mode');
  const acceptanceCriteria = criteriaBlock.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => /^-\s+/.test(line))
    .map(line => line.replace(/^-\s+/, '').trim());
  const mode = section(issue.body, '## Mode', null).split(/\r?\n/)[0].trim().toLowerCase();
  if (!boundedText(objective, 2000) || acceptanceCriteria.length < 1 || acceptanceCriteria.length > 16 ||
      acceptanceCriteria.some(item => !boundedText(item, 500)) || mode !== 'read-only') {
    fail('task body must contain a bounded objective, 1–16 acceptance criteria, and mode read-only');
  }
  const payload = {
    schema_version: 1,
    task_id: REPOSITORY + '#' + issue.number,
    requester_id: String(issue.user.id),
    repository: REPOSITORY,
    objective,
    acceptance_criteria: acceptanceCriteria,
    mode: 'read-only',
    issue_url: typeof issue.html_url === 'string' ? issue.html_url : '',
  };
  const canonical = JSON.stringify(payload);
  return Object.assign({}, payload, { idempotency_key: sha256(canonical), payload_sha256: sha256(canonical) });
}

function validateReceipt(value) {
  return isObject(value) && value.schema_version === 1 &&
    typeof value.task_id === 'string' && typeof value.idempotency_key === 'string' &&
    /^[a-f0-9]{64}$/.test(value.idempotency_key) &&
    PROGRESS.concat(['leased']).includes(value.state) &&
    Number.isSafeInteger(value.fencing_token) && value.fencing_token >= 0 &&
    Number.isSafeInteger(value.run_id) && value.run_id > 0 &&
    typeof value.created_at === 'string' && !Number.isNaN(Date.parse(value.created_at)) &&
    typeof value.lease_expires_at === 'string' && !Number.isNaN(Date.parse(value.lease_expires_at));
}

function parseReceipts(comments, task) {
  const receipts = [];
  for (const comment of (Array.isArray(comments) ? comments : [])) {
    if (comment?.user?.login !== 'github-actions[bot]' || typeof comment.body !== 'string') continue;
    const start = comment.body.indexOf(RECEIPT_MARKER);
    if (start < 0) continue;
    const jsonStart = comment.body.indexOf('\n', start);
    const end = comment.body.indexOf('-->', jsonStart);
    if (jsonStart < 0 || end < 0) fail('worker receipt comment is malformed; refusing to continue');
    let value;
    try { value = JSON.parse(comment.body.slice(jsonStart + 1, end).trim()); }
    catch (_) { fail('worker receipt JSON is malformed; refusing to continue'); }
    if (!validateReceipt(value)) fail('worker receipt schema is invalid; refusing to continue');
    if (value.task_id === task.task_id && value.idempotency_key === task.idempotency_key) receipts.push(value);
  }
  return receipts;
}

function latestProgress(receipts) {
  let latest = 'posted';
  for (const receipt of receipts) if (PROGRESS.includes(receipt.state) &&
      PROGRESS.indexOf(receipt.state) > PROGRESS.indexOf(latest)) latest = receipt.state;
  return latest;
}

function receiptBody(receipt) {
  return RECEIPT_MARKER + '\n' + JSON.stringify(receipt) + '\n-->\n' +
    'NINO read-only worker receipt: **' + receipt.state + '**. ' +
    'Task intake only; no repository code was executed or changed.';
}

function makeReceipt(task, state, runId, fence, expiresAt, now, extra) {
  return Object.assign({
    schema_version: 1,
    task_id: task.task_id,
    idempotency_key: task.idempotency_key,
    state,
    run_id: runId,
    fencing_token: fence,
    created_at: now.toISOString(),
    lease_expires_at: expiresAt.toISOString(),
    worker_version: 'read-only-intake-v1',
  }, extra || {});
}

async function apiRequest(api, method, path, body) {
  const response = await api.fetch('https://api.github.com' + path, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + api.token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let value = {};
  if (text) { try { value = JSON.parse(text); } catch (_) { fail('GitHub API returned invalid JSON'); } }
  if (!response.ok) fail('GitHub API request failed with HTTP ' + response.status + ': ' + String(value.message || 'unknown error').slice(0, 300));
  return value;
}

function issuePath(number) { return '/repos/' + REPOSITORY + '/issues/' + number; }

async function fetchComments(api, number) {
  const all = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await apiRequest(api, 'GET', issuePath(number) + '/comments?per_page=100&page=' + page);
    if (!Array.isArray(batch)) fail('GitHub comments response is not an array');
    all.push(...batch);
    if (batch.length < 100) return all;
  }
  fail('task comment history exceeds the safe 1000-comment scan limit');
}

async function appendReceipt(api, issue, task, state, runId, fence, expiresAt, now, extra, comments) {
  const receipt = makeReceipt(task, state, runId, fence, expiresAt, now, extra);
  const duplicate = comments.find(comment => {
    if (comment?.user?.login !== 'github-actions[bot]' || typeof comment.body !== 'string') return false;
    const start = comment.body.indexOf(RECEIPT_MARKER);
    if (start < 0) return false;
    const a = comment.body.indexOf('\n', start), b = comment.body.indexOf('-->', a);
    if (a < 0 || b < 0) return false;
    try {
      const old = JSON.parse(comment.body.slice(a + 1, b).trim());
      return old.task_id === task.task_id && old.idempotency_key === task.idempotency_key &&
        old.state === state && old.run_id === runId && old.fencing_token === fence;
    } catch (_) { return false; }
  });
  if (duplicate) return duplicate;
  try {
    const created = await apiRequest(api, 'POST', issuePath(issue.number) + '/comments', { body: receiptBody(receipt) });
    comments.push(created);
    return created;
  } catch (error) {
    // Reconcile uncertain POST outcomes before allowing any retry.
    const refreshed = await fetchComments(api, issue.number);
    comments.splice(0, comments.length, ...refreshed);
    const found = comments.find(comment => {
      if (comment?.user?.login !== 'github-actions[bot]' || typeof comment.body !== 'string') return false;
      const start = comment.body.indexOf(RECEIPT_MARKER);
      if (start < 0) return false;
      const a = comment.body.indexOf('\n', start), b = comment.body.indexOf('-->', a);
      if (a < 0 || b < 0) return false;
      try {
        const old = JSON.parse(comment.body.slice(a + 1, b).trim());
        return old.task_id === task.task_id && old.idempotency_key === task.idempotency_key &&
          old.state === state && old.run_id === runId && old.fencing_token === fence;
      } catch (_) { return false; }
    });
    if (found) return found;
    throw error;
  }
}

async function processIssue(api, issue, runId, now) {
  if (issue?.pull_request || issue?.state !== 'open' || issue?.user?.id !== OWNER_ID ||
      typeof issue.title !== 'string' || !issue.title.startsWith(TITLE_PREFIX)) return { status: 'ignored', number: issue?.number };
  const task = parseTaskBody(issue);
  let comments = await fetchComments(api, issue.number);
  let receipts = parseReceipts(comments, task);
  if (receipts.some(item => item.state === 'completed')) return { status: 'already-completed', task_id: task.task_id };

  const lastLease = receipts.filter(item => item.state === 'leased').slice(-1)[0];
  const activeLease = lastLease && Date.parse(lastLease.lease_expires_at) > now.getTime();
  if (activeLease && lastLease.run_id !== runId) return { status: 'leased-elsewhere', task_id: task.task_id };

  const fence = lastLease && lastLease.run_id === runId
    ? lastLease.fencing_token
    : receipts.reduce((max, item) => Math.max(max, item.fencing_token), 0) + 1;
  const expiresAt = new Date(now.getTime() + LEASE_MS);
  if (!receipts.length) {
    await appendReceipt(api, issue, task, 'posted', runId, 0, expiresAt, now,
      { evidence: [issue.html_url || issuePath(issue.number)] }, comments);
    receipts = parseReceipts(comments, task);
  }
  if (!lastLease || lastLease.run_id !== runId) {
    await appendReceipt(api, issue, task, 'leased', runId, fence, expiresAt, now,
      { lease_owner: 'github-actions-runner' }, comments);
  }

  let progress = latestProgress(receipts);
  // Refresh after lease/posted writes so retries resume from the latest durable state.
  receipts = parseReceipts(comments, task);
  progress = latestProgress(receipts);
  const steps = PROGRESS.slice(PROGRESS.indexOf(progress) + 1);
  const common = { issue_url: issue.html_url || issuePath(issue.number) };
  for (const state of steps) {
    const extra = state === 'fetched' ? { fetched_from: common.issue_url } :
      state === 'injected' ? { injected_payload_sha256: task.payload_sha256, execution: 'deterministic-read-only-intake' } :
      state === 'checkpointed' ? { checkpoint_sha256: sha256(JSON.stringify({ task_id: task.task_id, idempotency_key: task.idempotency_key, run_id: runId, state: 'validated' })) } :
      state === 'acknowledged' ? { acknowledgement: 'worker-receiver-accepted-envelope' } :
      state === 'completed' ? { result: 'intake-lifecycle-complete; objective-not-executed' } : {};
    await appendReceipt(api, issue, task, state, runId, fence, expiresAt, now, extra, comments);
  }
  return { status: 'completed-intake-only', task_id: task.task_id, receipts: PROGRESS.length };
}

async function runWorker(options) {
  if (!isObject(options) || !options.token || options.repository !== REPOSITORY ||
      !Number.isSafeInteger(options.runId) || options.runId < 1) fail('worker configuration is invalid');
  const api = { token: options.token, fetch: options.fetch || globalThis.fetch };
  if (typeof api.fetch !== 'function') fail('fetch is unavailable');
  const now = options.now instanceof Date ? options.now : new Date();
  let issues;
  if (Number.isSafeInteger(options.issueNumber) && options.issueNumber > 0) {
    issues = [await apiRequest(api, 'GET', issuePath(options.issueNumber))];
  } else {
    issues = await apiRequest(api, 'GET', '/repos/' + REPOSITORY + '/issues?state=open&per_page=100');
  }
  const candidates = issues.filter(issue => !issue.pull_request && issue.state === 'open' &&
    issue.user?.id === OWNER_ID && typeof issue.title === 'string' && issue.title.startsWith(TITLE_PREFIX));
  const results = [];
  let newlyCompleted = 0;
  for (const issue of candidates) {
    if (newlyCompleted >= MAX_TASKS_PER_RUN) break;
    const result = await processIssue(api, issue, options.runId, now);
    results.push(result);
    if (result.status === 'completed-intake-only') newlyCompleted += 1;
  }
  return { scanned: issues.length, candidates: candidates.length, processed: results.length, results };
}

module.exports = {
  OWNER_ID, REPOSITORY, TITLE_PREFIX, RECEIPT_MARKER, PROGRESS, LEASE_MS,
  parseTaskBody, parseReceipts, latestProgress, validateReceipt, runWorker,
};


if (require.main === module) {
  const issueNumberText = String(process.env.NINO_ISSUE_NUMBER || '').trim();
  const issueNumber = issueNumberText ? Number(issueNumberText) : undefined;
  runWorker({
    token: process.env.GITHUB_TOKEN,
    repository: process.env.GITHUB_REPOSITORY,
    runId: Number(process.env.GITHUB_RUN_ID),
    issueNumber: Number.isSafeInteger(issueNumber) && issueNumber > 0 ? issueNumber : undefined,
  }).then(result => {
    console.log(JSON.stringify(result));
    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (summary) {
      const fs = require('fs');
      fs.appendFileSync(summary,
        '## NINO Durable Task Worker\\n\\n' +
        '- Scanned: ' + result.scanned + '\\n' +
        '- Eligible owner-authored tasks: ' + result.candidates + '\\n' +
        '- Results: ' + result.results.map(item => item.status + ' (' + (item.task_id || item.number || 'n/a') + ')').join(', ') + '\\n' +
        '- Mode: read-only intake; no repository code executed or changed.\\n');
    }
  }).catch(error => {
    console.error('NINO durable worker stopped safely:', error.message);
    process.exitCode = 1;
  });
}
