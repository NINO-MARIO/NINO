'use strict';

const { execFileSync } = require('child_process');

const TASK_DIR = '.nino/tasks/';
const TASK_PATH = /^\.nino\/tasks\/(nino-[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?)\.json$/;
const TASK_ID = /^nino-[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/;
const SHA = /^[a-f0-9]{40}$/;
const INTENTS = new Set(['inspect', 'research', 'fix', 'refactor', 'feature', 'maintenance', 'unknown']);
const CAPABILITIES = new Set(['repository.read', 'checks.read']);
const ENVELOPE_KEYS = new Set([
  'schema_version', 'task_id', 'title', 'intent', 'objective',
  'acceptance_criteria', 'scope', 'risk_tier', 'base_sha',
  'dependencies', 'deadline', 'attempt_limit', 'approval_ref',
  'privacy_class',
]);
const SCOPE_KEYS = new Set(['read_paths', 'write_paths', 'capabilities']);
const MAX_TASK_BYTES = 16 * 1024;

function invalid(message) {
  const error = new Error(message);
  error.code = 'NINO_TASK_INVALID';
  throw error;
}

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every(key => allowed.has(key));
}

function boundedString(value, max) {
  return typeof value === 'string' && value.trim().length > 0 &&
    value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
}

function containsSecretLikeValue(value) {
  const patterns = [
    /gh[pousr]_[A-Za-z0-9_]{20,}/,
    /github_pat_[A-Za-z0-9_]{20,}/,
    /sk-[A-Za-z0-9_-]{20,}/,
    /AIza[0-9A-Za-z_-]{30,}/,
    /xox[baprs]-[A-Za-z0-9-]{10,}/,
    /AKIA[0-9A-Z]{16}/,
    /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/,
  ];
  return patterns.some(pattern => pattern.test(value));
}

function validateRepoPath(value) {
  if (!boundedString(value, 240) || value.startsWith('/') || value.includes('\\') ||
      value.includes('*') || value.includes('?') || value.includes(':')) return false;
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) return false;
  if (parts.some(part => part.toLowerCase() === '.git')) return false;
  return true;
}

function validatePathList(value, label, minimum) {
  if (!Array.isArray(value) || value.length < minimum || value.length > 20) {
    invalid(label + ' must contain ' + minimum + '–20 repository paths');
  }
  const seen = new Set();
  for (const item of value) {
    if (!validateRepoPath(item)) invalid(label + ' contains an invalid repository-relative path');
    if (seen.has(item)) invalid(label + ' contains a duplicate path');
    seen.add(item);
  }
}

function validateTaskEnvelope(task, options = {}) {
  const filePath = options.path;
  const expectedBaseSha = options.expectedBaseSha;
  if (!isObject(task) || !hasOnlyKeys(task, ENVELOPE_KEYS)) invalid('task envelope must be an object with only v1 fields');
  if (task.schema_version !== 1) invalid('unsupported task schema_version');
  if (!TASK_ID.test(task.task_id || '')) invalid('task_id is invalid');
  if (filePath && (!TASK_PATH.test(filePath) || filePath !== TASK_DIR + task.task_id + '.json')) {
    invalid('task file path must match .nino/tasks/<task_id>.json');
  }
  if (!boundedString(task.title, 120) || !boundedString(task.objective, 2000)) invalid('title or objective is missing or too long');
  if (!INTENTS.has(task.intent)) invalid('intent must be a supported routing hint');
  if (containsSecretLikeValue(task.title) || containsSecretLikeValue(task.objective)) invalid('task text appears to contain a secret');
  if (!Array.isArray(task.acceptance_criteria) || task.acceptance_criteria.length < 1 || task.acceptance_criteria.length > 12 ||
      task.acceptance_criteria.some(item => !boundedString(item, 500) || containsSecretLikeValue(item))) {
    invalid('acceptance_criteria must contain 1–12 bounded, secret-free strings');
  }
  if (!isObject(task.scope) || !hasOnlyKeys(task.scope, SCOPE_KEYS)) invalid('scope must contain only read_paths, write_paths and capabilities');
  validatePathList(task.scope.read_paths, 'scope.read_paths', 1);
  if (!Array.isArray(task.scope.write_paths) || task.scope.write_paths.length !== 0) {
    invalid('v1 intake is read-only; scope.write_paths must be empty');
  }
  if (!Array.isArray(task.scope.capabilities) || task.scope.capabilities.length < 1 || task.scope.capabilities.length > 2 ||
      task.scope.capabilities.some(item => !CAPABILITIES.has(item)) ||
      new Set(task.scope.capabilities).size !== task.scope.capabilities.length) {
    invalid('scope.capabilities may contain only repository.read and checks.read');
  }
  if (task.risk_tier !== 'read-only') invalid('v1 intake accepts read-only tasks only');
  if (!SHA.test(task.base_sha || '')) invalid('base_sha must be a full 40-character commit SHA');
  if (expectedBaseSha && task.base_sha !== expectedBaseSha) invalid('task base_sha does not match the pull request base SHA');
  if (!Array.isArray(task.dependencies) || task.dependencies.length > 10 ||
      task.dependencies.some(item => !TASK_ID.test(item)) ||
      new Set(task.dependencies).size !== task.dependencies.length) {
    invalid('dependencies must contain at most 10 unique task IDs');
  }
  if (task.deadline !== null && (typeof task.deadline !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(task.deadline) ||
      Number.isNaN(Date.parse(task.deadline)))) invalid('deadline must be null or an ISO-8601 UTC timestamp');
  if (!Number.isInteger(task.attempt_limit) || task.attempt_limit < 1 || task.attempt_limit > 3) {
    invalid('attempt_limit must be an integer from 1 to 3');
  }
  if (task.approval_ref !== null) invalid('read-only v1 tasks must not request privileged approval');
  if (task.privacy_class !== 'public') invalid('privacy_class must be public');
  return { valid: true, task_id: task.task_id, intent: task.intent, risk_tier: task.risk_tier };
}

function validateTaskJson(raw, options = {}) {
  const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
  if (bytes.length > MAX_TASK_BYTES) invalid('task file exceeds the 16 KiB limit');
  let task;
  try { task = JSON.parse(bytes.toString('utf8')); }
  catch (_) { invalid('task file is not valid JSON'); }
  return validateTaskEnvelope(task, options);
}

function validatePullRequestTasks({ baseSha, headSha, git = defaultGit }) {
  if (!SHA.test(baseSha || '') || !SHA.test(headSha || '')) invalid('base and head must be full commit SHAs');
  try { git(['merge-base', '--is-ancestor', baseSha, headSha]); }
  catch (_) { invalid('pull request head must descend from its exact base SHA'); }
  const changed = git([
    'diff', '--name-only', '-z', baseSha + '...' + headSha,
  ]).toString('utf8').split('\0').filter(Boolean);
  if (changed.length < 1) invalid('pull request contains no repository task JSON files');
  const summaries = [];
  const seen = new Set();
  for (const path of changed) {
    if (!TASK_PATH.test(path)) invalid('pull request may change only .nino/tasks/<task_id>.json files');
    let raw;
    try { raw = git(['show', headSha + ':' + path]); }
    catch (_) { invalid('task file must exist in PR head; deletions are not valid task submissions'); }
    const result = validateTaskJson(raw, { path, expectedBaseSha: baseSha });
    if (seen.has(result.task_id)) invalid('duplicate task_id in pull request');
    seen.add(result.task_id);
    summaries.push(result);
  }
  return { valid: true, count: summaries.length, tasks: summaries };
}

function defaultGit(args) {
  return execFileSync('git', args, { encoding: 'buffer', maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--base-sha') args.baseSha = argv[++i];
    else if (argv[i] === '--head-sha') args.headSha = argv[++i];
    else invalid('unknown command-line argument');
  }
  const result = validatePullRequestTasks(args);
  console.log(JSON.stringify(result));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error('NINO task intake rejected:', error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  TASK_DIR, TASK_PATH, TASK_ID, MAX_TASK_BYTES,
  validateRepoPath, validateTaskEnvelope, validateTaskJson, validatePullRequestTasks,
};
