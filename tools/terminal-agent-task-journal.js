'use strict';

// Durable, local-only checkpoint journal for the Terminal Agent candidate loop.
// This is a persistence primitive, not a scheduler, worker, GitHub client, or sandbox.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SCHEMA_VERSION = 1;
const MAX_RECORD_BYTES = 128 * 1024;
const TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const EVENT = /^[a-z][a-z0-9_]{0,63}$/;
const SNAPSHOT_FIELDS = Object.freeze([
 'taskId', 'objective', 'acceptanceCriteria', 'allowedPaths', 'requiredGates',
 'targetBranch', 'baseSha', 'riskTier', 'maxRepairAttempts', 'repairAttempts',
 'candidateBranch', 'headSha', 'diffDigest', 'prNumber', 'state', 'history',
 'changedPaths', 'rollbackPlanSha', 'diffReviewDigest', 'testMatrixDigest',
 'auditRecordDigest', 'candidateEvidence', 'lastFailure', 'blockReason',
 'promotionBlockers', 'promotionEvidence', 'mergeCommitSha', 'mainShaAfter',
]);
const FORBIDDEN_KEY = /(?:secret|token|password|credential|private.?memory|conversation|chat.?history|api.?key)/i;

function fail(message) { throw new TypeError(message); }
function stable(value) {
 if (value === null || typeof value !== 'object') return JSON.stringify(value);
 if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
 const keys = Object.keys(value).sort();
 return '{' + keys.map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
}
function digest(value) { return crypto.createHash('sha256').update(stable(value)).digest('hex'); }
function assertPlainJson(value, depth = 0) {
 if (depth > 12) fail('task snapshot exceeds maximum nesting depth');
 if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
 if (typeof value === 'number') {
   if (!Number.isFinite(value)) fail('task snapshot contains a non-finite number');
   return;
 }
 if (Array.isArray(value)) {
   if (value.length > 2048) fail('task snapshot array is too large');
   value.forEach(item => assertPlainJson(item, depth + 1));
   return;
 }
 if (typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
   fail('task snapshot must contain plain JSON values only');
 }
 for (const [key, item] of Object.entries(value)) {
   if (FORBIDDEN_KEY.test(key)) fail('task snapshot contains a forbidden sensitive field name');
   assertPlainJson(item, depth + 1);
 }
}
function snapshotTask(task) {
 if (!task || typeof task !== 'object' || Array.isArray(task)) fail('task snapshot is required');
 if (typeof task.taskId !== 'string' || !TASK_ID.test(task.taskId)) fail('taskId is invalid');
 if (typeof task.state !== 'string' || !task.state) fail('task state is required');
 const snapshot = {};
 for (const key of SNAPSHOT_FIELDS) {
   if (Object.prototype.hasOwnProperty.call(task, key) && task[key] !== undefined) snapshot[key] = task[key];
 }
 assertPlainJson(snapshot);
 const encoded = Buffer.from(stable(snapshot), 'utf8');
 if (encoded.length > MAX_RECORD_BYTES / 2) fail('task snapshot is too large');
 return JSON.parse(encoded.toString('utf8'));
}
function ensureDirectory(directory) {
 const absolute = path.resolve(directory);
 fs.mkdirSync(absolute, { recursive: true, mode: 0o700 });
 const stat = fs.lstatSync(absolute);
 if (!stat.isDirectory() || stat.isSymbolicLink()) fail('journal directory must be a real directory, not a symlink');
 try { fs.chmodSync(absolute, 0o700); } catch (_) { /* platform may not support chmod */ }
 return absolute;
}
function readJournalFile(file) {
 try {
   const stat = fs.lstatSync(file);
   if (!stat.isFile() || stat.isSymbolicLink()) fail('journal path must be a regular file, not a symlink');
   const raw = fs.readFileSync(file, 'utf8');
   if (!raw) return [];
   if (!raw.endsWith('\\n')) fail('journal has an incomplete trailing record; refusing automatic repair');
   const lines = raw.slice(0, -1).split('\\n');
   return lines.map((line, index) => {
     if (!line || Buffer.byteLength(line, 'utf8') > MAX_RECORD_BYTES) fail('journal record ' + (index + 1) + ' is empty or too large');
     let record;
     try { record = JSON.parse(line); } catch (_) { fail('journal record ' + (index + 1) + ' is invalid JSON'); }
     return record;
   });
 } catch (error) {
   if (error && error.code === 'ENOENT') return [];
   throw error;
 }
}
function verifyRecords(records) {
 let previousHash = '0'.repeat(64);
 const latest = new Map();
 records.forEach((record, index) => {
   if (!record || record.schemaVersion !== SCHEMA_VERSION || record.sequence !== index + 1 ||
       typeof record.taskId !== 'string' || !TASK_ID.test(record.taskId) ||
       typeof record.event !== 'string' || !EVENT.test(record.event) ||
       typeof record.at !== 'string' || !Number.isFinite(Date.parse(record.at)) ||
       record.previousHash !== previousHash || typeof record.hash !== 'string' ||
       !/^[a-f0-9]{64}$/.test(record.hash)) {
     fail('journal integrity check failed at sequence ' + (index + 1));
   }
   const body = { schemaVersion: record.schemaVersion, sequence: record.sequence,
     taskId: record.taskId, event: record.event, at: record.at,
     previousHash: record.previousHash, snapshot: record.snapshot };
   assertPlainJson(body.snapshot);
   if (record.snapshot.taskId !== record.taskId || digest(body) !== record.hash) {
     fail('journal hash or task identity mismatch at sequence ' + (index + 1));
   }
   previousHash = record.hash;
   latest.set(record.taskId, record);
 });
 return { records, latest, lastHash: previousHash };
}
function acquireLock(lockPath) {
 const token = crypto.randomBytes(24).toString('hex');
 let fd;
 try { fd = fs.openSync(lockPath, 'wx', 0o600); }
 catch (error) {
   if (error && error.code === 'EEXIST') fail('journal writer lock exists; another writer may be active or manual recovery may be required');
   throw error;
 }
 try { fs.writeFileSync(fd, token, 'utf8'); fs.fsyncSync(fd); }
 finally { fs.closeSync(fd); }
 return () => {
   try {
     if (fs.readFileSync(lockPath, 'utf8') === token) fs.unlinkSync(lockPath);
   } catch (error) { if (!error || error.code !== 'ENOENT') throw error; }
 };
}

function createTaskJournal(directory) {
 const root = ensureDirectory(directory);
 const file = path.join(root, 'tasks.jsonl');
 const lock = path.join(root, 'tasks.lock');
 function load() { return verifyRecords(readJournalFile(file)); }
 function append(task, event, at = new Date().toISOString()) {
   if (typeof event !== 'string' || !EVENT.test(event)) fail('event name is invalid');
   if (!Number.isFinite(Date.parse(at))) fail('event timestamp is invalid');
   const snapshot = snapshotTask(task);
   const release = acquireLock(lock);
   try {
     const current = load();
     const body = { schemaVersion: SCHEMA_VERSION, sequence: current.records.length + 1,
       taskId: snapshot.taskId, event, at, previousHash: current.lastHash, snapshot };
     const record = { ...body, hash: digest(body) };
     const line = stable(record) + '\\n';
     if (Buffer.byteLength(line, 'utf8') > MAX_RECORD_BYTES) fail('journal record is too large');
     const fd = fs.openSync(file, 'a', 0o600);
     try { fs.writeFileSync(fd, line, 'utf8'); fs.fsyncSync(fd); }
     finally { fs.closeSync(fd); }
     return record;
   } finally { release(); }
 }
 function resume(taskId) {
   if (typeof taskId !== 'string' || !TASK_ID.test(taskId)) fail('taskId is invalid');
   const record = load().latest.get(taskId);
   return record ? { sequence: record.sequence, event: record.event, at: record.at,
     hash: record.hash, task: JSON.parse(JSON.stringify(record.snapshot)) } : null;
 }
 function list() {
   return [...load().latest.values()].map(record => ({ taskId: record.taskId,
     sequence: record.sequence, event: record.event, state: record.snapshot.state,
     headSha: record.snapshot.headSha || null, updatedAt: record.at }));
 }
 return Object.freeze({ append, load: () => load().records, resume, list, directory: root });
}

module.exports = Object.freeze({ SCHEMA_VERSION, MAX_RECORD_BYTES, createTaskJournal, snapshotTask });
