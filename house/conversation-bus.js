'use strict';

// Pure validation helpers for House's shared conversation-bus envelope.
// This module does not access the network, filesystem, sessions, or tools.
const MAX_CONTENT_CHARS = 12000;
const MAX_EVIDENCE_ITEMS = 8;
const MAX_EVIDENCE_CHARS = 2048;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const NAME_RE = /^[a-z][a-z0-9_-]{0,63}$/;
const KINDS = new Set(['info', 'task', 'handoff', 'question', 'result']);
const REQUIRED = ['schema_version', 'message_id', 'sequence', 'created_at', 'sender', 'lane', 'kind', 'content', 'evidence', 'requires_ack'];

function isRfc3339Timestamp(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const hour = Number(match[4]), minute = Number(match[5]), second = Number(match[6]);
  if (year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  if (match[8] && (Number(match[9]) > 23 || Number(match[10]) > 59)) return false;
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month - 1, day);
  calendar.setUTCHours(hour, minute, second, 0);
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 ||
      calendar.getUTCDate() !== day || calendar.getUTCHours() !== hour ||
      calendar.getUTCMinutes() !== minute || calendar.getUTCSeconds() !== second) return false;
  return Number.isFinite(Date.parse(value));
}

function validateEnvelope(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['envelope must be an object'] };
  }
  REQUIRED.forEach(key => {
    if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key);
  });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (typeof value.message_id !== 'string' || !ID_RE.test(value.message_id)) errors.push('message_id is invalid');
  if (!Number.isSafeInteger(value.sequence) || value.sequence < 1) errors.push('sequence must be a positive safe integer');
  if (!isRfc3339Timestamp(value.created_at)) errors.push('created_at must be a valid RFC3339 timestamp');
  if (typeof value.sender !== 'string' || !/^(owner|claude|assistant|[a-z][a-z0-9_-]{0,63})$/.test(value.sender)) errors.push('sender is invalid');
  if (typeof value.lane !== 'string' || !NAME_RE.test(value.lane)) errors.push('lane is invalid');
  if (typeof value.kind !== 'string' || !KINDS.has(value.kind)) errors.push('kind is invalid');
  if (typeof value.content !== 'string' || value.content.length > MAX_CONTENT_CHARS) errors.push('content must be a string within the size limit');
  if (!Array.isArray(value.evidence) || value.evidence.length > MAX_EVIDENCE_ITEMS ||
      value.evidence.some(item => typeof item !== 'string' || item.length > MAX_EVIDENCE_CHARS)) {
    errors.push('evidence must be a bounded array of strings');
  }
  if (typeof value.requires_ack !== 'boolean') errors.push('requires_ack must be boolean');
  if (value.correlation_id !== undefined && (typeof value.correlation_id !== 'string' || !ID_RE.test(value.correlation_id))) {
    errors.push('correlation_id is invalid');
  }
  const allowed = new Set(REQUIRED.concat(['correlation_id']));
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
  return { ok: errors.length === 0, errors };
}

function parseEnvelope(text) {
  if (typeof text !== 'string') return { ok: false, errors: ['input must be text'], value: null };
  let value;
  try { value = JSON.parse(text); }
  catch (e) { return { ok: false, errors: ['invalid JSON'], value: null }; }
  const result = validateEnvelope(value);
  return { ok: result.ok, errors: result.errors, value: result.ok ? value : null };
}

function deduplicate(envelopes) {
  const seen = new Set();
  const out = [];
  (Array.isArray(envelopes) ? envelopes : []).forEach(item => {
    const checked = validateEnvelope(item);
    if (!checked.ok || seen.has(item.message_id)) return;
    seen.add(item.message_id);
    out.push(item);
  });
  return out;
}


const CURSOR_REQUIRED = ['schema_version', 'consumer_id', 'last_sequence', 'updated_at'];
const CHECKPOINT_REQUIRED = ['schema_version', 'session_id', 'consumer_id', 'repository', 'branch', 'head_sha', 'cursor_sequence', 'updated_at'];

function validateCursor(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['cursor must be an object'] };
  CURSOR_REQUIRED.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (typeof value.consumer_id !== 'string' || !ID_RE.test(value.consumer_id)) errors.push('consumer_id is invalid');
  if (!Number.isSafeInteger(value.last_sequence) || value.last_sequence < 0) errors.push('last_sequence must be a non-negative safe integer');
  if (!isRfc3339Timestamp(value.updated_at)) errors.push('updated_at must be a valid RFC3339 timestamp');
  const allowed = new Set(CURSOR_REQUIRED);
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
  return { ok: errors.length === 0, errors };
}

function validateCheckpoint(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['checkpoint must be an object'] };
  CHECKPOINT_REQUIRED.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (typeof value.session_id !== 'string' || !ID_RE.test(value.session_id)) errors.push('session_id is invalid');
  if (typeof value.consumer_id !== 'string' || !ID_RE.test(value.consumer_id)) errors.push('consumer_id is invalid');
  if (typeof value.repository !== 'string' || !/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value.repository)) errors.push('repository is invalid');
  if (typeof value.branch !== 'string' || value.branch.length < 1 || value.branch.length > 200 || /[\u0000-\u001f]/.test(value.branch)) errors.push('branch is invalid');
  if (typeof value.head_sha !== 'string' || !/^[a-f0-9]{40}$/i.test(value.head_sha)) errors.push('head_sha must be a full commit SHA');
  if (!Number.isSafeInteger(value.cursor_sequence) || value.cursor_sequence < 0) errors.push('cursor_sequence must be a non-negative safe integer');
  if (!isRfc3339Timestamp(value.updated_at)) errors.push('updated_at must be a valid RFC3339 timestamp');
  if (value.summary !== undefined && (typeof value.summary !== 'string' || value.summary.length > 4000)) errors.push('summary exceeds the safe size limit');
  const allowed = new Set(CHECKPOINT_REQUIRED.concat(['summary']));
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
  return { ok: errors.length === 0, errors };
}

function advanceCursor(cursor, sequence, updatedAt) {
  const checked = validateCursor(cursor);
  if (!checked.ok) return { ok: false, errors: checked.errors, value: null };
  if (!Number.isSafeInteger(sequence) || sequence < cursor.last_sequence) {
    return { ok: false, errors: ['sequence cannot move cursor backwards'], value: null };
  }
  if (!isRfc3339Timestamp(updatedAt)) return { ok: false, errors: ['updated_at must be a valid RFC3339 timestamp'], value: null };
  if (Date.parse(updatedAt) < Date.parse(cursor.updated_at)) return { ok: false, errors: ['updated_at cannot move backwards'], value: null };
  return { ok: true, errors: [], value: Object.assign({}, cursor, { last_sequence: sequence, updated_at: updatedAt }) };
}

function readAfterCursor(envelopes, cursor) {
  const checked = validateCursor(cursor);
  if (!checked.ok) return { ok: false, errors: checked.errors, events: [] };
  if (!Array.isArray(envelopes)) return { ok: false, errors: ['envelopes must be an array'], events: [] };
  const valid = [];
  const byId = new Map();
  const bySequence = new Map();
  for (const item of envelopes) {
    if (!validateEnvelope(item).ok) continue;
    const priorId = byId.get(item.message_id);
    if (priorId) {
      const priorFingerprint = JSON.stringify(Object.keys(priorId).sort().map(key => [key, priorId[key]]));
      const itemFingerprint = JSON.stringify(Object.keys(item).sort().map(key => [key, item[key]]));
      if (priorFingerprint !== itemFingerprint) {
        return { ok: false, errors: ['message_id is reused with different envelope content'], events: [] };
      }
      continue;
    }
    const priorSequence = bySequence.get(item.sequence);
    if (priorSequence && priorSequence.message_id !== item.message_id) {
      return { ok: false, errors: ['sequence is assigned to more than one message_id'], events: [] };
    }
    byId.set(item.message_id, item);
    bySequence.set(item.sequence, item);
    if (item.sequence > cursor.last_sequence) valid.push(item);
  }
  valid.sort((a, b) => a.sequence - b.sequence);
  let expected = cursor.last_sequence + 1;
  for (const item of valid) {
    if (item.sequence !== expected) {
      return { ok: false, errors: ['sequence gap after cursor: expected ' + expected + ', received ' + item.sequence], events: [] };
    }
    expected += 1;
  }
  return { ok: true, errors: [], events: valid };
}


const DELIVERY_STATES = ['posted', 'fetched', 'hook_output_emitted', 'injected', 'seen', 'acknowledged', 'completed'];

function validateDelivery(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, errors: ['delivery record must be an object'] };
  const required = ['schema_version', 'message_id', 'consumer_id', 'status', 'updated_at', 'evidence'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (typeof value.message_id !== 'string' || !ID_RE.test(value.message_id)) errors.push('message_id is invalid');
  if (typeof value.consumer_id !== 'string' || !ID_RE.test(value.consumer_id)) errors.push('consumer_id is invalid');
  if (!DELIVERY_STATES.includes(value.status)) errors.push('status is invalid');
  if (!isRfc3339Timestamp(value.updated_at)) errors.push('updated_at must be a valid RFC3339 timestamp');
  if (typeof value.evidence !== 'string' || value.evidence.length < 1 || value.evidence.length > 2048) errors.push('evidence must be a bounded non-empty string');
  if (value.sequence !== undefined && (!Number.isSafeInteger(value.sequence) || value.sequence < 1)) errors.push('sequence must be a positive safe integer when present');
  const allowed = new Set(required.concat(['sequence']));
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
  return { ok: errors.length === 0, errors };
}

function advanceDelivery(record, nextStatus, updatedAt, evidence) {
  const checked = validateDelivery(record);
  if (!checked.ok) return { ok: false, errors: checked.errors, value: null };
  const currentIndex = DELIVERY_STATES.indexOf(record.status);
  if (nextStatus === record.status) {
    if (evidence === record.evidence && updatedAt === record.updated_at) {
      return { ok: true, duplicate: true, errors: [], value: Object.assign({}, record) };
    }
    return { ok: false, duplicate: false, errors: ['same-state update must be an exact replay'], value: null };
  }
  const legacySequenceLessInjection = record.sequence === undefined &&
    record.status === 'fetched' && nextStatus === 'injected';
  if (DELIVERY_STATES.indexOf(nextStatus) !== currentIndex + 1 && !legacySequenceLessInjection) {
    return { ok: false, duplicate: false, errors: ['delivery state transition must advance exactly one step'], value: null };
  }
  if (!isRfc3339Timestamp(updatedAt)) return { ok: false, duplicate: false, errors: ['updated_at must be a valid RFC3339 timestamp'], value: null };
  if (Date.parse(updatedAt) < Date.parse(record.updated_at)) return { ok: false, duplicate: false, errors: ['updated_at cannot move backwards'], value: null };
  if (typeof evidence !== 'string' || evidence.length < 1 || evidence.length > 2048) {
    return { ok: false, duplicate: false, errors: ['evidence must be a bounded non-empty string'], value: null };
  }
  return {
    ok: true, duplicate: false, errors: [],
    value: Object.assign({}, record, { status: nextStatus, updated_at: updatedAt, evidence }),
  };
}

module.exports = {
  MAX_CONTENT_CHARS, MAX_EVIDENCE_ITEMS, MAX_EVIDENCE_CHARS,
  validateEnvelope, parseEnvelope, deduplicate,
  validateCursor, validateCheckpoint, advanceCursor, readAfterCursor,
  DELIVERY_STATES, validateDelivery, advanceDelivery, isRfc3339Timestamp,
};