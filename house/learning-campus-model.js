'use strict';

const crypto = require('crypto');
// Pure contracts for House's learning campus. No network, filesystem, provider,
// session, secret-store, or tool access is performed by this module.
const bus = require('./conversation-bus.js');

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const SLUG_RE = /^[a-z][a-z0-9_-]{0,63}$/;
const THREAD_STATES = new Set(['open', 'paused', 'resolved', 'archived']);
const ADAPTER_KINDS = new Set(['provider_api', 'local_model', 'human']);
const PARTICIPANT_ROLES = new Set(['claude_delegate', 'chatgpt_delegate', 'researcher', 'reviewer', 'synthesis_chair', 'human_owner']);
const COUNCIL_STATES = new Set(['proposed', 'collecting', 'cross_review', 'revision', 'synthesized', 'cancelled']);
const PACKAGE_STATES = ['prepared', 'submitted', 'injected', 'acknowledged', 'incorporated', 'completed'];
const MAX_PARTICIPANTS = 8;
const MAX_SOURCES = 32;
const MAX_LIST_ITEMS = 100;
const CONTEXT_CLASSES = new Set(['task_brief', 'approved_sources', 'project_decisions', 'public_thread_messages', 'lesson_summaries', 'repo_metadata', 'bounded_code_excerpt']);

function object(value, label) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? [] : [label + ' must be an object'];
}
function string(value, max, label, errors, allowEmpty) {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && value.trim().length === 0)) {
    errors.push(label + ' must be a non-empty string within ' + max + ' characters');
  }
}
function id(value, label, errors) {
  if (typeof value !== 'string' || !ID_RE.test(value)) errors.push(label + ' is invalid');
}
function stringList(value, maxItems, maxChars, label, errors) {
  if (!Array.isArray(value) || value.length > maxItems ||
      value.some(item => typeof item !== 'string' || item.length < 1 || item.length > maxChars) ||
      (Array.isArray(value) && new Set(value).size !== value.length)) {
    errors.push(label + ' must be a bounded list of unique strings');
  }
}
function exactKeys(value, keys, errors) {
  const allowed = new Set(keys);
  Object.keys(value).forEach(key => { if (!allowed.has(key)) errors.push('unknown field ' + key); });
}
function result(errors) { return { ok: errors.length === 0, errors }; }

function validateThread(value) {
  const errors = object(value, 'thread');
  if (errors.length) return result(errors);
  const required = ['schema_version', 'thread_id', 'title', 'topic', 'created_by', 'created_at', 'status', 'participants', 'message_ids', 'linked_task_ids', 'linked_lesson_ids'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  id(value.thread_id, 'thread_id', errors);
  string(value.title, 160, 'title', errors);
  if (typeof value.topic !== 'string' || !SLUG_RE.test(value.topic)) errors.push('topic is invalid');
  id(value.created_by, 'created_by', errors);
  if (!bus.isRfc3339Timestamp(value.created_at)) errors.push('created_at is invalid');
  if (!THREAD_STATES.has(value.status)) errors.push('status is invalid');
  stringList(value.participants, MAX_PARTICIPANTS, 128, 'participants', errors);
  if (Array.isArray(value.participants)) value.participants.forEach((item, i) => id(item, 'participants[' + i + ']', errors));
  stringList(value.message_ids, MAX_LIST_ITEMS, 128, 'message_ids', errors);
  if (Array.isArray(value.message_ids)) value.message_ids.forEach((item, i) => id(item, 'message_ids[' + i + ']', errors));
  stringList(value.linked_task_ids, MAX_LIST_ITEMS, 128, 'linked_task_ids', errors);
  if (Array.isArray(value.linked_task_ids)) value.linked_task_ids.forEach((item, i) => id(item, 'linked_task_ids[' + i + ']', errors));
  stringList(value.linked_lesson_ids, MAX_LIST_ITEMS, 128, 'linked_lesson_ids', errors);
  if (Array.isArray(value.linked_lesson_ids)) value.linked_lesson_ids.forEach((item, i) => id(item, 'linked_lesson_ids[' + i + ']', errors));
  if (value.decision_record !== undefined) string(value.decision_record, 4000, 'decision_record', errors, true);
  exactKeys(value, required.concat(['decision_record']), errors);
  return result(errors);
}

function validateLesson(value) {
  const errors = object(value, 'lesson');
  if (errors.length) return result(errors);
  const required = ['schema_version', 'lesson_id', 'title', 'learning_objective', 'facilitator', 'source_refs', 'outline', 'key_claims', 'open_questions', 'exercise', 'review_rubric', 'summary', 'version', 'created_at', 'updated_at'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  id(value.lesson_id, 'lesson_id', errors);
  string(value.title, 160, 'title', errors);
  string(value.learning_objective, 2000, 'learning_objective', errors);
  id(value.facilitator, 'facilitator', errors);
  if (!Array.isArray(value.source_refs) || value.source_refs.length < 1 || value.source_refs.length > MAX_SOURCES) errors.push('source_refs must be a bounded array');
  else value.source_refs.forEach((source, i) => {
    const prefix = 'source_refs[' + i + ']';
    if (!source || typeof source !== 'object' || Array.isArray(source)) { errors.push(prefix + ' must be an object'); return; }
    const keys = ['ref', 'kind', 'retrieved_at'];
    keys.forEach(key => { if (!Object.prototype.hasOwnProperty.call(source, key)) errors.push(prefix + ' missing ' + key); });
    string(source.ref, 2048, prefix + '.ref', errors);
    if (!['url', 'file', 'commit', 'issue', 'other'].includes(source.kind)) errors.push(prefix + '.kind is invalid');
    if (!bus.isRfc3339Timestamp(source.retrieved_at)) errors.push(prefix + '.retrieved_at is invalid');
    exactKeys(source, keys, errors);
  });
  ['outline', 'key_claims', 'open_questions'].forEach(key => stringList(value[key], MAX_LIST_ITEMS, 2000, key, errors));
  string(value.exercise, 4000, 'exercise', errors, true);
  string(value.review_rubric, 4000, 'review_rubric', errors, true);
  string(value.summary, 4000, 'summary', errors, true);
  if (!Number.isSafeInteger(value.version) || value.version < 1) errors.push('version must be a positive safe integer');
  if (!bus.isRfc3339Timestamp(value.created_at) || !bus.isRfc3339Timestamp(value.updated_at) ||
      (bus.isRfc3339Timestamp(value.created_at) && bus.isRfc3339Timestamp(value.updated_at) &&
       Date.parse(value.updated_at) < Date.parse(value.created_at))) errors.push('lesson timestamps are invalid or non-monotonic');
  exactKeys(value, required, errors);
  return result(errors);
}

function validateCouncil(value) {
  const errors = object(value, 'council');
  if (errors.length) return result(errors);
  const required = ['schema_version', 'council_id', 'objective', 'created_at', 'status', 'participants', 'max_rounds', 'budget', 'context_allowlist'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  id(value.council_id, 'council_id', errors);
  string(value.objective, 4000, 'objective', errors);
  if (!bus.isRfc3339Timestamp(value.created_at)) errors.push('created_at is invalid');
  if (!COUNCIL_STATES.has(value.status)) errors.push('status is invalid');
  if (!Array.isArray(value.participants) || value.participants.length < 1 || value.participants.length > MAX_PARTICIPANTS) {
    errors.push('participants must contain 1 to ' + MAX_PARTICIPANTS + ' entries');
  } else {
    const seen = new Set();
    value.participants.forEach((p, i) => {
      const prefix = 'participants[' + i + ']';
      if (!p || typeof p !== 'object' || Array.isArray(p)) { errors.push(prefix + ' must be an object'); return; }
      ['participant_id', 'role', 'adapter_kind', 'state'].forEach(key => {
        if (!Object.prototype.hasOwnProperty.call(p, key)) errors.push(prefix + ' missing ' + key);
      });
      id(p.participant_id, prefix + '.participant_id', errors);
      if (seen.has(p.participant_id)) errors.push(prefix + ' duplicates participant_id');
      seen.add(p.participant_id);
      if (!PARTICIPANT_ROLES.has(p.role)) errors.push(prefix + '.role is invalid');
      if (!ADAPTER_KINDS.has(p.adapter_kind)) errors.push(prefix + '.adapter_kind is invalid');
      if (!['declared', 'available', 'unavailable', 'failed'].includes(p.state)) errors.push(prefix + '.state is invalid');
      exactKeys(p, ['participant_id', 'role', 'adapter_kind', 'state', 'provider'], errors);
      if (p.provider !== undefined) {
        if (typeof p.provider !== 'string' || !['claude', 'openai', 'local', 'human', 'other'].includes(p.provider)) errors.push(prefix + '.provider is invalid');
      }
    });
  }
  if (!Number.isSafeInteger(value.max_rounds) || value.max_rounds < 1 || value.max_rounds > 2) errors.push('max_rounds must be 1 or 2');
  if (!value.budget || typeof value.budget !== 'object' || Array.isArray(value.budget)) errors.push('budget must be an object');
  else {
    const b = value.budget;
    if (!Number.isSafeInteger(b.max_tokens) || b.max_tokens < 1 || b.max_tokens > 200000) errors.push('budget.max_tokens is invalid');
    if (!Number.isSafeInteger(b.timeout_seconds) || b.timeout_seconds < 1 || b.timeout_seconds > 3600) errors.push('budget.timeout_seconds is invalid');
    if (typeof b.max_cost_usd !== 'number' || !Number.isFinite(b.max_cost_usd) || b.max_cost_usd < 0 || b.max_cost_usd > 1000) errors.push('budget.max_cost_usd is invalid');
    exactKeys(b, ['max_tokens', 'timeout_seconds', 'max_cost_usd'], errors);
  }
  stringList(value.context_allowlist, 32, 80, 'context_allowlist', errors);
  if (Array.isArray(value.context_allowlist) && value.context_allowlist.some(item => !CONTEXT_CLASSES.has(item))) errors.push('context_allowlist contains an unrecognized or private context class');
  exactKeys(value, required, errors);
  return result(errors);
}

function contextPackageDigest(value) {
  return crypto.createHash('sha256').update(String(value && value.content || ''), 'utf8').digest('hex');
}

function validateConsumerReceipt(receipt, value) {
  const errors = object(receipt, 'consumer receipt');
  if (errors.length) return result(errors);
  const required = ['receipt_id', 'consumer_id', 'session_id', 'package_id', 'content_sha256', 'observed_at', 'evidence_ref'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(receipt, key)) errors.push('consumer receipt missing ' + key); });
  id(receipt.receipt_id, 'receipt_id', errors);
  id(receipt.consumer_id, 'consumer_id', errors);
  id(receipt.session_id, 'session_id', errors);
  id(receipt.package_id, 'package_id', errors);
  if (value && receipt.package_id !== value.package_id) errors.push('consumer receipt package_id does not match');
  if (value && receipt.session_id !== value.destination_id) errors.push('consumer receipt session_id does not match destination');
  if (typeof receipt.content_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(receipt.content_sha256)) errors.push('consumer receipt content_sha256 is invalid');
  if (value && receipt.content_sha256 !== contextPackageDigest(value)) errors.push('consumer receipt digest does not match package content');
  if (!bus.isRfc3339Timestamp(receipt.observed_at)) errors.push('consumer receipt observed_at is invalid');
  if (value && bus.isRfc3339Timestamp(receipt.observed_at) &&
      (Date.parse(receipt.observed_at) < Date.parse(value.created_at) ||
       Date.parse(receipt.observed_at) > Date.parse(value.expires_at))) errors.push('consumer receipt timestamp is outside package delivery window');
  string(receipt.evidence_ref, 2048, 'consumer receipt evidence_ref', errors);
  exactKeys(receipt, required, errors);
  return result(errors);
}

function validateContextPackage(value) {
  const errors = object(value, 'context package');
  if (errors.length) return result(errors);
  const required = ['schema_version', 'package_id', 'council_id', 'destination_id', 'created_at', 'expires_at', 'status', 'content', 'evidence', 'context_allowlist', 'context_classes'];
  required.forEach(key => { if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key); });
  if (value.schema_version !== 2) errors.push('schema_version must be 2');
  id(value.package_id, 'package_id', errors);
  id(value.council_id, 'council_id', errors);
  id(value.destination_id, 'destination_id', errors);
  if (!bus.isRfc3339Timestamp(value.created_at) || !bus.isRfc3339Timestamp(value.expires_at) ||
      (bus.isRfc3339Timestamp(value.created_at) && bus.isRfc3339Timestamp(value.expires_at) &&
       Date.parse(value.expires_at) <= Date.parse(value.created_at))) errors.push('package timestamps are invalid or expiry is not later than creation');
  if (!PACKAGE_STATES.includes(value.status)) errors.push('status is invalid');
  string(value.content, 12000, 'content', errors);
  stringList(value.evidence, 8, 2048, 'evidence', errors);
  stringList(value.context_allowlist, CONTEXT_CLASSES.size, 80, 'context_allowlist', errors);
  stringList(value.context_classes, CONTEXT_CLASSES.size, 80, 'context_classes', errors);
  if (Array.isArray(value.context_allowlist) && value.context_allowlist.some(item => !CONTEXT_CLASSES.has(item))) errors.push('context_allowlist contains an unrecognized or private context class');
  if (Array.isArray(value.context_allowlist) && value.context_allowlist.length === 0) errors.push('context_allowlist must not be empty');
  if (Array.isArray(value.context_classes) && value.context_classes.length === 0) errors.push('context_classes must not be empty');
  if (Array.isArray(value.context_classes) && value.context_classes.some(item => !CONTEXT_CLASSES.has(item) || !Array.isArray(value.context_allowlist) || !value.context_allowlist.includes(item))) errors.push('context_classes must be recognized and included in the destination allowlist');
  if (value.status !== 'prepared' && Array.isArray(value.evidence) && value.evidence.length === 0) errors.push('non-prepared packages require evidence');
  exactKeys(value, required.concat(['content_sha256', 'updated_at', 'last_evidence', 'consumer_receipt']), errors);
  if (value.updated_at !== undefined && (!bus.isRfc3339Timestamp(value.updated_at) ||
      Date.parse(value.updated_at) < Date.parse(value.created_at) ||
      Date.parse(value.updated_at) > Date.parse(value.expires_at))) {
    errors.push('updated_at is invalid, precedes package creation, or follows package expiry');
  }
  if (value.last_evidence !== undefined) string(value.last_evidence, 2048, 'last_evidence', errors);
  if (value.status !== 'prepared' && Array.isArray(value.evidence) && value.evidence.length > 0 &&
      value.last_evidence !== value.evidence[value.evidence.length - 1]) {
    errors.push('last_evidence must identify the newest evidence entry');
  }
  if (value.status !== 'prepared' && (value.updated_at === undefined || value.last_evidence === undefined)) errors.push('non-prepared packages require a transition timestamp and evidence reference');
  if (value.content_sha256 !== undefined && (typeof value.content_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(value.content_sha256) || value.content_sha256 !== contextPackageDigest(value))) {
    errors.push('content_sha256 must match the package content SHA-256 digest');
  }
  const requiresReceipt = PACKAGE_STATES.indexOf(value.status) >= PACKAGE_STATES.indexOf('injected');
  if (requiresReceipt && !value.consumer_receipt) errors.push('injected and later packages require a consumer receipt');
  if (!requiresReceipt && value.consumer_receipt !== undefined) errors.push('consumer receipt is only valid after consumer injection');
  if (value.consumer_receipt !== undefined) {
    const receiptCheck = validateConsumerReceipt(value.consumer_receipt, value);
    if (!receiptCheck.ok) errors.push(...receiptCheck.errors);
    if (value.content_sha256 !== contextPackageDigest(value)) errors.push('injected package must store its content digest');
    if (value.status === 'injected' && value.consumer_receipt && value.last_evidence !== value.consumer_receipt.evidence_ref) errors.push('injected package last_evidence must reference the consumer receipt');
  }
  return result(errors);
}

function advancePackage(value, nextStatus, evidence, updatedAt) {
  const checked = validateContextPackage(value);
  if (!checked.ok) return { ok: false, errors: checked.errors, value: null };
  const current = PACKAGE_STATES.indexOf(value.status);
  if (PACKAGE_STATES.indexOf(nextStatus) !== current + 1) {
    return { ok: false, errors: ['package lifecycle must advance exactly one state'], value: null };
  }
  if (nextStatus === 'injected') return { ok: false, errors: ['injection requires a validated consumer receipt'], value: null };
  if (typeof evidence !== 'string' || evidence.length < 1 || evidence.length > 2048) {
    return { ok: false, errors: ['transition evidence must be a bounded non-empty string'], value: null };
  }
  if (value.evidence.includes(evidence) || value.evidence.length >= 8) {
    return { ok: false, errors: ['transition evidence must be new and fit within the evidence limit'], value: null };
  }
  if (!bus.isRfc3339Timestamp(updatedAt) || Date.parse(updatedAt) < Date.parse(value.updated_at || value.created_at) || Date.parse(updatedAt) > Date.parse(value.expires_at)) {
    return { ok: false, errors: ['updated_at is invalid, non-monotonic, or after package expiry'], value: null };
  }
  return { ok: true, errors: [], value: Object.assign({}, value, { status: nextStatus, evidence: value.evidence.concat([evidence]), last_evidence: evidence, updated_at: updatedAt }) };
}

function recordPackageInjection(value, receipt) {
  const checked = validateContextPackage(value);
  if (!checked.ok) return { ok: false, errors: checked.errors, value: null };
  if (value.status !== 'submitted') return { ok: false, errors: ['only a submitted package can be marked injected'], value: null };
  const receiptCheck = validateConsumerReceipt(receipt, value);
  if (!receiptCheck.ok) return { ok: false, errors: receiptCheck.errors, value: null };
  if (Date.parse(receipt.observed_at) < Date.parse(value.updated_at || value.created_at)) return { ok: false, errors: ['consumer receipt predates package submission'], value: null };
  if (value.evidence.includes(receipt.evidence_ref) || value.evidence.length >= 8) return { ok: false, errors: ['consumer receipt evidence must be new and fit within the evidence limit'], value: null };
  const digest = contextPackageDigest(value);
  return {
    ok: true, errors: [],
    value: Object.assign({}, value, {
      status: 'injected', content_sha256: digest, updated_at: receipt.observed_at,
      evidence: value.evidence.concat([receipt.evidence_ref]), last_evidence: receipt.evidence_ref,
      consumer_receipt: Object.assign({}, receipt),
    }),
  };
}

module.exports = {
  THREAD_STATES, ADAPTER_KINDS, PARTICIPANT_ROLES, COUNCIL_STATES, PACKAGE_STATES, CONTEXT_CLASSES,
  validateThread, validateLesson, validateCouncil, validateContextPackage, validateConsumerReceipt, contextPackageDigest, advancePackage, recordPackageInjection,
};
