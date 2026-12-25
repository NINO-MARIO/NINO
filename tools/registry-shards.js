'use strict';

// Symlink-safe, fail-closed loader for sharded NINO registries.
// Allows parallel PRs to add drop-in JSON shards under tools/file-roles.d/ and
// tools/script-admission.d/ instead of colliding on the bottom line of the base
// JSON files. Base files remain authoritative; duplicate keys/paths fail closed.

const fs = require('fs');
const path = require('path');

const FILE_ROLES_BASE = 'tools/file-roles.json';
const FILE_ROLES_DIR = 'tools/file-roles.d';
const SCRIPT_ADMISSION_BASE = 'tools/script-admission.json';
const SCRIPT_ADMISSION_DIR = 'tools/script-admission.d';

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isSafeRepoPath(value, allowTrailingSlash) {
  if (typeof value !== 'string' || !value || value.includes('\\') || value.includes('\0') ||
      value.startsWith('/') || /^[a-z]:/i.test(value)) return false;
  const parts = value.split('/');
  if (allowTrailingSlash && parts[parts.length - 1] === '') parts.pop();
  return parts.length > 0 && parts.every(part => part && part !== '.' && part !== '..');
}

function escapesRoot(rel) {
  return !rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel);
}

function insideRoot(targetReal, rootReal) {
  const rel = path.relative(rootReal, targetReal);
  return !escapesRoot(rel);
}

function resolveSafeFile(repoRoot, relPath, rootReal) {
  if (!isSafeRepoPath(relPath, false)) {
    throw new Error('registry-shards: unsafe repository-relative file path: ' + relPath);
  }
  const abs = path.resolve(repoRoot, relPath);
  const rel = path.relative(repoRoot, abs);
  if (escapesRoot(rel)) {
    throw new Error('registry-shards: path escapes repository root: ' + relPath);
  }
  const st = fs.lstatSync(abs);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error('registry-shards: expected regular non-symlink file: ' + relPath);
  }
  const real = fs.realpathSync(abs);
  if (!insideRoot(real, rootReal)) {
    throw new Error('registry-shards: realpath escapes repository root: ' + relPath);
  }
  return real;
}

function listShardFiles(repoRoot, relDir) {
  const rootReal = fs.realpathSync(repoRoot);
  if (!isSafeRepoPath(relDir, false)) {
    throw new Error('registry-shards: unsafe shard directory path: ' + relDir);
  }
  const absDir = path.resolve(repoRoot, relDir);
  const rel = path.relative(repoRoot, absDir);
  if (escapesRoot(rel)) {
    throw new Error('registry-shards: shard directory escapes repository root: ' + relDir);
  }
  let dirStat;
  try {
    dirStat = fs.lstatSync(absDir);
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    throw new Error('registry-shards: shard directory must be a real non-symlink directory: ' + relDir);
  }
  const dirReal = fs.realpathSync(absDir);
  if (!insideRoot(dirReal, rootReal)) {
    throw new Error('registry-shards: shard directory realpath escapes root: ' + relDir);
  }

  const names = fs.readdirSync(dirReal).sort();
  const result = [];
  for (const name of names) {
    const entryRel = relDir + '/' + name;
    const entryAbs = path.join(dirReal, name);
    const st = fs.lstatSync(entryAbs);
    if (st.isSymbolicLink()) {
      throw new Error('registry-shards: symlink disallowed inside shard directory: ' + entryRel);
    }
    if (!name.toLowerCase().endsWith('.json')) continue;
    if (!st.isFile()) {
      throw new Error('registry-shards: json shard entry must be a regular file: ' + entryRel);
    }
    const real = fs.realpathSync(entryAbs);
    if (!insideRoot(real, dirReal)) {
      throw new Error('registry-shards: shard file escapes shard directory: ' + entryRel);
    }
    result.push(entryRel);
  }
  return result;
}

function readJsonFile(repoRoot, relPath, rootReal) {
  const real = resolveSafeFile(repoRoot, relPath, rootReal);
  const raw = fs.readFileSync(real, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error('registry-shards: invalid JSON in ' + relPath + ': ' + err.message);
  }
  return parsed;
}

function loadFileRoles(repoRoot) {
  const rootReal = fs.realpathSync(repoRoot);
  const base = readJsonFile(repoRoot, FILE_ROLES_BASE, rootReal);
  if (!isPlainObject(base)) {
    throw new Error('registry-shards: ' + FILE_ROLES_BASE + ' must be a JSON object');
  }
  const merged = Object.create(null);
  for (const [k, v] of Object.entries(base)) {
    if (!isSafeRepoPath(k, true)) {
      throw new Error('registry-shards: unsafe file-role path in ' + FILE_ROLES_BASE + ': ' + k);
    }
    if (typeof v !== 'string' || !v.trim()) {
      throw new Error('registry-shards: role description must be non-empty string in ' + FILE_ROLES_BASE + ' for ' + k);
    }
    merged[k] = v;
  }

  const shards = listShardFiles(repoRoot, FILE_ROLES_DIR);
  for (const shardRel of shards) {
    const data = readJsonFile(repoRoot, shardRel, rootReal);
    if (!isPlainObject(data)) {
      throw new Error('registry-shards: role shard must be a JSON object: ' + shardRel);
    }
    for (const [k, v] of Object.entries(data)) {
      if (!isSafeRepoPath(k, true)) {
        throw new Error('registry-shards: unsafe file-role path in ' + shardRel + ': ' + k);
      }
      if (typeof v !== 'string' || !v.trim()) {
        throw new Error('registry-shards: role description must be non-empty string in ' + shardRel + ' for ' + k);
      }
      if (Object.prototype.hasOwnProperty.call(merged, k)) {
        throw new Error('registry-shards: duplicate file-role key "' + k + '" in ' + shardRel);
      }
      merged[k] = v;
    }
  }
  return merged;
}

function loadScriptAdmissions(repoRoot) {
  const rootReal = fs.realpathSync(repoRoot);
  const base = readJsonFile(repoRoot, SCRIPT_ADMISSION_BASE, rootReal);
  if (!isPlainObject(base) || base.schema_version !== 1 || typeof base.baseline_commit !== 'string' || !Array.isArray(base.entries)) {
    throw new Error('registry-shards: ' + SCRIPT_ADMISSION_BASE + ' schema invalid');
  }
  const entries = [];
  const seen = new Set();
  for (const entry of base.entries) {
    if (!isPlainObject(entry) || !isSafeRepoPath(entry.path, false)) {
      throw new Error('registry-shards: invalid or unsafe entry path in ' + SCRIPT_ADMISSION_BASE);
    }
    if (seen.has(entry.path)) {
      throw new Error('registry-shards: duplicate admission path "' + entry.path + '" in ' + SCRIPT_ADMISSION_BASE);
    }
    seen.add(entry.path);
    entries.push(entry);
  }

  const shards = listShardFiles(repoRoot, SCRIPT_ADMISSION_DIR);
  for (const shardRel of shards) {
    const data = readJsonFile(repoRoot, shardRel, rootReal);
    if (!isPlainObject(data) || data.schema_version !== 1 || !Array.isArray(data.entries)) {
      throw new Error('registry-shards: admission shard must be {schema_version:1, entries:[...]}: ' + shardRel);
    }
    if (Object.prototype.hasOwnProperty.call(data, 'baseline_commit') && data.baseline_commit !== base.baseline_commit) {
      throw new Error('registry-shards: baseline_commit mismatch in ' + shardRel);
    }
    for (const entry of data.entries) {
      if (!isPlainObject(entry) || !isSafeRepoPath(entry.path, false)) {
        throw new Error('registry-shards: invalid or unsafe entry path in ' + shardRel);
      }
      if (seen.has(entry.path)) {
        throw new Error('registry-shards: duplicate admission path "' + entry.path + '" in ' + shardRel);
      }
      seen.add(entry.path);
      entries.push(entry);
    }
  }

  return {
    schema_version: 1,
    baseline_commit: base.baseline_commit,
    entries,
  };
}

module.exports = {
  FILE_ROLES_BASE,
  FILE_ROLES_DIR,
  SCRIPT_ADMISSION_BASE,
  SCRIPT_ADMISSION_DIR,
  listShardFiles,
  loadFileRoles,
  loadScriptAdmissions,
};
