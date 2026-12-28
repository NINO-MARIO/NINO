'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_RECORD_BYTES = 8192;
const MAX_ENTRIES = 50000;
const EVENT_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+){0,10}$/;
const SAFE_FIELDS = new Set([
  'owner_id', 'worker_id', 'task_id', 'task_type', 'method', 'reason',
  'attempt', 'attempts', 'max_restarts', 'interval_ms', 'window_ms',
  'restart_window_ms', 'queue', 'queued', 'running', 'completed', 'failed',
  'recovered_expired_leases', 'restarted', 'signal', 'host', 'port',
  'provider', 'expires_at', 'available_methods', 'status', 'active_sessions',
  'max_sessions', 'shutting_down',
]);

function stableJson(value) { return JSON.stringify(value); }
function validAt(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
    new Date(Date.parse(value)).toISOString() === value;
}
function safeValue(value, depth = 0) {
  if (depth > 3) return undefined;
  if (value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (typeof value === 'string') return value.replace(/[\r\n\t\u0000-\u001f\u007f]/g, ' ').slice(0, 256);
  if (Array.isArray(value)) return value.slice(0, 20).map(item => safeValue(item, depth + 1)).filter(item => item !== undefined);
  if (!value || typeof value !== 'object') return undefined;
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (!SAFE_FIELDS.has(key)) continue;
    const clean = safeValue(value[key], depth + 1);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
}
function digest(record) {
  const copy = { ...record };
  delete copy.hash;
  return crypto.createHash('sha256').update(stableJson(copy)).digest('hex');
}
function verifyLine(record, expectedSeq, previousHash) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      record.schema_version !== 1 || record.seq !== expectedSeq ||
      !validAt(record.at) || typeof record.event !== 'string' || !EVENT_RE.test(record.event) ||
      !record.details || typeof record.details !== 'object' || Array.isArray(record.details) ||
      record.previous_hash !== previousHash || typeof record.hash !== 'string' ||
      !/^[a-f0-9]{64}$/.test(record.hash)) return false;
  return digest(record) === record.hash;
}

function createAuditLog(options = {}) {
  const filePath = path.resolve(options.filePath || '.nino/runtime/logs.jsonl');
  const clock = options.clock || Date.now;
  const maxBytes = options.maxBytes === undefined ? MAX_BYTES : options.maxBytes;
  const maxEntries = options.maxEntries === undefined ? MAX_ENTRIES : options.maxEntries;
  if (!Number.isInteger(maxBytes) || maxBytes < 4096 || maxBytes > MAX_BYTES ||
      !Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > MAX_ENTRIES) {
    throw new Error('audit log bounds are invalid');
  }
  let opened = false, closing = false, seq = 0, previousHash = '0'.repeat(64), bytes = 0;
  let writeTail = Promise.resolve(), writeError = null;

  async function verifyExisting() {
    let raw;
    try { raw = await fs.promises.readFile(filePath, 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new Error('audit log exceeds its configured size limit');
    const lines = raw.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    if (lines.length > maxEntries) throw new Error('audit log exceeds its configured entry limit');
    let expected = 1, prior = '0'.repeat(64);
    for (const line of lines) {
      let record;
      try { record = JSON.parse(line); } catch (_) { throw new Error('audit log contains malformed JSON'); }
      if (!verifyLine(record, expected, prior)) throw new Error('audit log hash chain verification failed at sequence ' + expected);
      prior = record.hash;
      expected += 1;
    }
    seq = expected - 1;
    previousHash = prior;
    bytes = Buffer.byteLength(raw, 'utf8');
  }

  async function append(event) {
    if (!opened || closing) throw new Error('audit log is not open');
    if (writeError) throw new Error('audit log persistence failed; restart is required');
    const eventName = event && (event.type || event.event);
    if (typeof eventName !== 'string' || !EVENT_RE.test(eventName)) throw new Error('audit event type is invalid');
    const at = event.at || new Date(clock()).toISOString();
    if (!validAt(at)) throw new Error('audit event timestamp is invalid');
    const details = safeValue(event.details || event);
    const operation = writeTail.then(async () => {
      if (writeError) throw new Error('audit log persistence failed; restart is required');
      if (seq >= maxEntries) throw new Error('audit log entry capacity reached');
      const record = {
        schema_version: 1, seq: seq + 1, at, event: eventName,
        details: details || {}, previous_hash: previousHash,
      };
      record.hash = digest(record);
      const line = stableJson(record) + '\n';
      const size = Buffer.byteLength(line, 'utf8');
      if (bytes + size > maxBytes || size > MAX_RECORD_BYTES) throw new Error('audit log capacity or record-size limit reached');
      await fs.promises.appendFile(filePath, line, { encoding: 'utf8', mode: 0o600, flag: 'a' });
      seq = record.seq;
      previousHash = record.hash;
      bytes += size;
      return { accepted: true, seq: record.seq, hash: record.hash };
    });
    writeTail = operation.catch(error => { writeError = error; });
    return operation;
  }

  return Object.freeze({
    filePath,
    async open() {
      if (opened) return { opened: false, reason: 'already_open' };
      await fs.promises.mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
      await verifyExisting();
      await fs.promises.chmod(filePath, 0o600).catch(error => { if (error.code !== 'ENOENT') throw error; });
      opened = true;
      closing = false;
      writeError = null;
      return { opened: true, entries: seq, bytes };
    },
    append,
    async query(options = {}) {
      if (!opened || closing) throw new Error('audit log is not open');
      const limit = options.limit === undefined ? 50 : options.limit;
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('audit query limit must be 1–100');
      await writeTail;
      if (writeError) throw new Error('audit log persistence failed; restart is required');
      let raw = '';
      try { raw = await fs.promises.readFile(filePath, 'utf8'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      const lines = raw.split('\n').filter(Boolean);
      return lines.slice(-limit).map(line => JSON.parse(line));
    },
    status() {
      return { opened, closing, entries: seq, bytes, max_entries: maxEntries, max_bytes: maxBytes, healthy: !writeError };
    },
    async close() {
      if (!opened) return { closed: true };
      closing = true;
      await writeTail;
      opened = false;
      closing = false;
      if (writeError) throw new Error('audit log failed to persist before close');
      return { closed: true, entries: seq, bytes };
    },
  });
}

module.exports = { createAuditLog, verifyLine };
