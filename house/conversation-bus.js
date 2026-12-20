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
  }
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

module.exports = {
  MAX_CONTENT_CHARS, MAX_EVIDENCE_ITEMS, MAX_EVIDENCE_CHARS,
  validateEnvelope, parseEnvelope, deduplicate,
};