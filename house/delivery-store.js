'use strict';

// Durable append-only delivery ledger for a single local House runtime.
// Records are hash chained and fsynced. Corrupt or partial tails fail closed.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bus = require('./conversation-bus.js');

const MAX_LINE_BYTES = 8192;
const MAX_LEDGER_BYTES = 64 * 1024 * 1024;

function stableEntry(seq, previousHash, delivery) {
  return { schema_version: 1, ledger_sequence: seq, previous_hash: previousHash, delivery };
}

function digest(entry) {
  return crypto.createHash('sha256').update(JSON.stringify(entry), 'utf8').digest('hex');
}

function fail(message) {
  const error = new Error(message);
  error.code = 'HOUSE_LEDGER_INVALID';
  throw error;
}

function readLedger(filePath) {
  const target = path.resolve(filePath);
  let stat;
  try { stat = fs.lstatSync(target); }
  catch (error) {
    if (error.code === 'ENOENT') return { entries: [], latest: Object.create(null), lastHash: '0'.repeat(64) };
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink()) fail('ledger path must be a regular non-symlink file');
  if (stat.size > MAX_LEDGER_BYTES) fail('ledger exceeds the configured 64 MiB recovery limit');
  const raw = fs.readFileSync(target);
  if (raw.length === 0) return { entries: [], latest: Object.create(null), lastHash: '0'.repeat(64) };
  if (raw[raw.length - 1] !== 10) fail('ledger has an incomplete final line; refusing recovery');
  const lines = raw.toString('utf8').split('\n');
  lines.pop();
  const entries = [];
  const latest = Object.create(null);
  let previousHash = '0'.repeat(64);
  let sequence = 0;
  for (const line of lines) {
    if (!line || Buffer.byteLength(line, 'utf8') > MAX_LINE_BYTES) fail('ledger contains an empty or oversized record');
    let item;
    try { item = JSON.parse(line); } catch (_) { fail('ledger contains malformed JSON'); }
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.keys(item).sort().join(',') !== 'delivery,hash,ledger_sequence,previous_hash,schema_version' ||
        item.schema_version !== 1 || item.ledger_sequence !== sequence + 1 ||
        item.previous_hash !== previousHash || typeof item.hash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(item.hash) || !bus.validateDelivery(item.delivery).ok) {
      fail('ledger chain or record validation failed');
    }
    const expected = digest(stableEntry(item.ledger_sequence, item.previous_hash, item.delivery));
    if (expected !== item.hash) fail('ledger hash mismatch');
    const key = item.delivery.message_id + '\n' + item.delivery.consumer_id;
    const prior = latest[key];
    if (!prior) {
      if (item.delivery.status !== 'posted') fail('first delivery state must be posted');
    } else {
      if (prior.sequence !== item.delivery.sequence) fail('delivery sequence changed within a consumer/message lifecycle');
      const advanced = bus.advanceDelivery(prior, item.delivery.status, item.delivery.updated_at, item.delivery.evidence);
      if (!advanced.ok || advanced.duplicate) fail('ledger contains an invalid delivery transition');
    }
    latest[key] = item.delivery;
    entries.push(item);
    sequence = item.ledger_sequence;
    previousHash = item.hash;
  }
  return { entries, latest, lastHash: previousHash };
}

function appendTransition(filePath, delivery) {
  if (!bus.validateDelivery(delivery).ok) fail('delivery record failed validation');
  const target = path.resolve(filePath);
  const parent = path.dirname(target);
  if (!fs.existsSync(parent) || !fs.statSync(parent).isDirectory()) fail('ledger directory must already exist');
  const lockPath = target + '.lock';
  let lockFd;
  let ledgerFd;
  try {
    lockFd = fs.openSync(lockPath, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') fail('ledger is locked by another writer; retry later');
    throw error;
  }
  try {
    const current = readLedger(target);
    const key = delivery.message_id + '\n' + delivery.consumer_id;
    const prior = current.latest[key];
    if (!prior) {
      if (delivery.status !== 'posted') fail('first delivery state must be posted');
    } else {
      if (prior.sequence !== delivery.sequence) fail('delivery sequence changed within a consumer/message lifecycle');
      const advanced = bus.advanceDelivery(prior, delivery.status, delivery.updated_at, delivery.evidence);
      if (!advanced.ok) fail(advanced.errors.join('; '));
      if (advanced.duplicate) {
        const matching = current.entries.slice().reverse().find(item =>
          item.delivery.message_id === delivery.message_id && item.delivery.consumer_id === delivery.consumer_id);
        return { duplicate: true, entry: matching };
      }
    }
    const body = stableEntry(current.entries.length + 1, current.lastHash, delivery);
    const item = Object.assign({}, body, { hash: digest(body) });
    const line = Buffer.from(JSON.stringify(item) + '\n', 'utf8');
    if (line.length > MAX_LINE_BYTES) fail('ledger record exceeds maximum line size');
    ledgerFd = fs.openSync(target, fs.constants.O_APPEND | fs.constants.O_CREAT | fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW || 0), 0o600);
    let offset = 0;
    while (offset < line.length) {
      const written = fs.writeSync(ledgerFd, line, offset, line.length - offset);
      if (written <= 0) fail('ledger write made no progress');
      offset += written;
    }
    fs.fsyncSync(ledgerFd);
    return { duplicate: false, entry: item };
  } finally {
    if (ledgerFd !== undefined) fs.closeSync(ledgerFd);
    if (lockFd !== undefined) fs.closeSync(lockFd);
    try { fs.unlinkSync(lockPath); } catch (_) {}
  }
}

module.exports = { readLedger, appendTransition };
