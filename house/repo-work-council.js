'use strict';

// Repository-work checkpoint contract for the five-character Council.
// Pure validation only: no provider calls, storage, GitHub writes, or execution authority.
const personas = require('./clone-thinking-personas.js');
const bus = require('./conversation-bus.js');

const PERSONA_ORDER = Object.freeze([
  'intj-raven',
  'intp-lumen',
  'entj-vesper',
  'entp-kiro',
  'nino-synthesis',
]);
const TURN_PHASES = Object.freeze([
  'architecture',
  'evidence',
  'planning',
  'challenge',
  'synthesis',
]);
const DECISIONS = new Set(['continue', 'blocked', 'needs_owner', 'complete']);
const NEXT_ACTIONS = new Set([
  'inspect',
  'implement_candidate',
  'run_focused_tests',
  'run_ci',
  'open_pull_request',
  'reconcile_checkpoint',
  'stop',
]);
const HIGH_RISK_PATHS = [
  /^android\/signing(?:\/|$)/,
  /^\.github\/workflows(?:\/|$)/,
  /^android\/ci(?:\/|$)/,
  /^house\/CAPABILITIES-LOCKED\.md$/,
  /^tools\/merge-guard(?:\.|\/)/,
  /^tools\/file-guardrails(?:\.|\/)/,
  /^tools\/lanes\.json$/,
  /^tools\/check\.js$/,
  /^github-agent\.js$/,
  /^version\.js$/,
  /^NOW\.md$/,
];
const SHA_RE = /^[a-f0-9]{40}$/i;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const SECRET_RE = /(?:gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._~+\/-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:api[_-]?key|access[_-]?token|client[_-]?secret|password)\s*[:=]\s*[^\s]{8,})/i;

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function validText(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max && !SECRET_RE.test(value);
}

function validList(value, maxItems, maxLength, allowEmpty) {
  return Array.isArray(value) && value.length <= maxItems &&
    (allowEmpty || value.length > 0) &&
    value.every(item => validText(item, maxLength)) &&
    new Set(value).size === value.length;
}

function validPath(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 240 &&
    !value.startsWith('/') && !value.includes('\\') && !/[\u0000-\u001f]/.test(value) &&
    !value.split('/').some(part => part === '..' || part === '.');
}

function hasHighRiskPath(paths) {
  return Array.isArray(paths) && paths.some(path => HIGH_RISK_PATHS.some(pattern => pattern.test(path)));
}

function validateTurns(turns) {
  const errors = [];
  if (!Array.isArray(turns) || turns.length !== PERSONA_ORDER.length) {
    return { ok: false, errors: ['turns must contain exactly five ordered persona turns'] };
  }
  const ids = new Set();
  const priorIds = [];
  turns.forEach((turn, index) => {
    if (!isObject(turn)) {
      errors.push('turns[' + index + '] must be an object');
      return;
    }
    const expectedKeys = ['turn_id', 'sequence', 'persona_id', 'phase', 'content', 'evidence_refs', 'uncertainties', 'responds_to'];
    const unknown = Object.keys(turn).filter(key => !expectedKeys.includes(key));
    if (unknown.length) errors.push('turns[' + index + '] has unknown fields');
    if (!ID_RE.test(turn.turn_id || '') || ids.has(turn.turn_id)) errors.push('turns[' + index + '] turn_id is invalid or duplicated');
    if (Number.isSafeInteger(turn.sequence) !== true || turn.sequence !== index + 1) errors.push('turns[' + index + '] sequence is out of order');
    if (turn.persona_id !== PERSONA_ORDER[index] || !personas.getPersona(turn.persona_id)) errors.push('turns[' + index + '] persona order is invalid');
    if (turn.phase !== TURN_PHASES[index]) errors.push('turns[' + index + '] phase does not match the persona duty');
    if (!validText(turn.content, 4000)) errors.push('turns[' + index + '] content is empty or too long');
    if (!validList(turn.evidence_refs, 8, 2048, false)) errors.push('turns[' + index + '] requires bounded evidence references');
    if (!validList(turn.uncertainties, 8, 500, true)) errors.push('turns[' + index + '] uncertainties are invalid');
    if (!validList(turn.responds_to, 4, 128, true)) errors.push('turns[' + index + '] responds_to is invalid');
    if (Array.isArray(turn.responds_to)) {
      turn.responds_to.forEach(parent => {
        if (!priorIds.includes(parent)) errors.push('turns[' + index + '] responds_to must reference an earlier turn');
      });
      if (index === 0 && turn.responds_to.length !== 0) errors.push('Raven must open the discussion');
      if (index > 0 && turn.responds_to.length < index) errors.push('turns[' + index + '] must address all earlier perspectives');
    }
    ids.add(turn.turn_id);
    priorIds.push(turn.turn_id);
  });
  if (turns.length === 5 && Array.isArray(turns[4] && turns[4].responds_to) &&
      turns[4].responds_to.length !== 4) errors.push('NINO synthesis must reconcile all four preceding turns');
  return { ok: errors.length === 0, errors };
}

function validateSynthesis(synthesis, riskTier, paths, preauthorizationRef) {
  const errors = [];
  if (!isObject(synthesis)) return { ok: false, errors: ['synthesis must be an object'] };
  const allowed = ['decision', 'summary', 'next_action', 'evidence_refs', 'unresolved', 'approval_reason'];
  if (Object.keys(synthesis).some(key => !allowed.includes(key))) errors.push('synthesis contains unknown fields');
  if (!DECISIONS.has(synthesis.decision)) errors.push('synthesis decision is invalid');
  if (!validText(synthesis.summary, 2500)) errors.push('synthesis summary is invalid');
  if (!NEXT_ACTIONS.has(synthesis.next_action)) errors.push('synthesis next_action is not allowed');
  if (!validList(synthesis.evidence_refs, 8, 2048, false)) errors.push('synthesis requires bounded evidence references');
  if (!validList(synthesis.unresolved, 8, 500, true)) errors.push('synthesis unresolved list is invalid');
  if (synthesis.approval_reason !== undefined && !validText(synthesis.approval_reason, 1000)) errors.push('approval_reason is invalid');

  const highRisk = hasHighRiskPath(paths);
  if (riskTier === 3 || highRisk) {
    if (synthesis.decision !== 'needs_owner') errors.push('Tier 3 or protected-path work must stop for scoped owner authorization');
  }
  if (riskTier === 2 && synthesis.decision === 'continue' && !validText(preauthorizationRef, 2048)) {
    errors.push('Tier 2 continuation requires a preauthorization reference');
  }
  if (synthesis.decision === 'continue' && synthesis.next_action === 'stop') errors.push('continue decision requires a next action');
  if (synthesis.decision === 'blocked' && (synthesis.next_action !== 'stop' || !Array.isArray(synthesis.unresolved) || synthesis.unresolved.length === 0)) {
    errors.push('blocked decision requires unresolved items and stop action');
  }
  if (synthesis.decision === 'needs_owner' &&
      (synthesis.next_action !== 'stop' || !validText(synthesis.approval_reason, 1000))) {
    errors.push('needs_owner requires stop action and an approval reason');
  }
  if (synthesis.decision === 'complete' &&
      (synthesis.next_action !== 'stop' || !Array.isArray(synthesis.evidence_refs) || synthesis.evidence_refs.length === 0)) {
    errors.push('complete decision requires evidence and stop action');
  }
  return { ok: errors.length === 0, errors };
}

function validateCheckpoint(value) {
  const errors = [];
  if (!isObject(value)) return { ok: false, errors: ['checkpoint must be an object'] };
  const required = [
    'schema_version', 'checkpoint_id', 'task_id', 'repository', 'branch',
    'base_sha', 'head_sha', 'updated_at', 'risk_tier', 'allowed_paths',
    'turns', 'synthesis',
  ];
  required.forEach(key => {
    if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push('missing ' + key);
  });
  const allowed = new Set(required.concat(['preauthorization_ref']));
  if (Object.keys(value).some(key => !allowed.has(key))) errors.push('checkpoint contains unknown fields');
  if (value.schema_version !== 1) errors.push('schema_version must be 1');
  if (!ID_RE.test(value.checkpoint_id || '') || !ID_RE.test(value.task_id || '')) errors.push('checkpoint_id or task_id is invalid');
  if (typeof value.repository !== 'string' || !/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value.repository)) errors.push('repository is invalid');
  if (!validText(value.branch, 200) || /[\u0000-\u001f]/.test(value.branch || '')) errors.push('branch is invalid');
  if (!SHA_RE.test(value.base_sha || '') || !SHA_RE.test(value.head_sha || '')) errors.push('base_sha and head_sha must be full commit SHAs');
  if (!bus.isRfc3339Timestamp(value.updated_at)) errors.push('updated_at must be RFC3339');
  if (!Number.isInteger(value.risk_tier) || value.risk_tier < 0 || value.risk_tier > 3) errors.push('risk_tier must be 0 to 3');
  if (!Array.isArray(value.allowed_paths) || value.allowed_paths.length < 1 || value.allowed_paths.length > 40 ||
      value.allowed_paths.some(path => !validPath(path)) || new Set(value.allowed_paths).size !== value.allowed_paths.length) {
    errors.push('allowed_paths must be a unique bounded list of safe repository paths');
  }
  if (value.preauthorization_ref !== undefined && !validText(value.preauthorization_ref, 2048)) errors.push('preauthorization_ref is invalid');
  const turns = validateTurns(value.turns);
  turns.errors.forEach(error => errors.push(error));
  const synthesis = validateSynthesis(value.synthesis, value.risk_tier, value.allowed_paths || [], value.preauthorization_ref);
  synthesis.errors.forEach(error => errors.push(error));
  return { ok: errors.length === 0, errors };
}

function createCheckpoint(input) {
  const checked = validateCheckpoint(input);
  if (!checked.ok) return { ok: false, errors: checked.errors, checkpoint: null };
  const checkpoint = Object.freeze(Object.assign({}, input, {
    allowed_paths: Object.freeze(input.allowed_paths.slice()),
    turns: Object.freeze(input.turns.map(turn => Object.freeze(Object.assign({}, turn, {
      evidence_refs: Object.freeze(turn.evidence_refs.slice()),
      uncertainties: Object.freeze(turn.uncertainties.slice()),
      responds_to: Object.freeze(turn.responds_to.slice()),
    })))),
    synthesis: Object.freeze(Object.assign({}, input.synthesis, {
      evidence_refs: Object.freeze(input.synthesis.evidence_refs.slice()),
      unresolved: Object.freeze(input.synthesis.unresolved.slice()),
    })),
  }));
  return { ok: true, errors: [], checkpoint };
}

function resumeCheckpoint(checkpoint, current) {
  const checked = validateCheckpoint(checkpoint);
  if (!checked.ok) return { ok: false, status: 'invalid_checkpoint', errors: checked.errors };
  if (!isObject(current)) return { ok: false, status: 'stale_checkpoint', reason: 'current repository state is unavailable' };
  const keys = ['repository', 'branch', 'base_sha', 'head_sha'];
  const changed = keys.filter(key => current[key] !== checkpoint[key]);
  if (changed.length) return { ok: false, status: 'stale_checkpoint', reason: 'repository state changed: ' + changed.join(', ') };
  const decision = checkpoint.synthesis.decision;
  if (decision === 'continue') {
    return { ok: true, status: 'ready_to_continue', next_action: checkpoint.synthesis.next_action };
  }
  if (decision === 'complete') return { ok: true, status: 'completed', next_action: 'stop' };
  if (decision === 'needs_owner') return { ok: true, status: 'needs_owner', next_action: 'stop' };
  return { ok: true, status: 'blocked', next_action: 'stop' };
}

module.exports = Object.freeze({
  PERSONA_ORDER,
  TURN_PHASES,
  NEXT_ACTIONS,
  validateTurns,
  validateCheckpoint,
  createCheckpoint,
  resumeCheckpoint,
  hasHighRiskPath,
});
