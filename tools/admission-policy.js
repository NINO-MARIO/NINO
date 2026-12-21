#!/usr/bin/env node
'use strict';

// Pure policy primitives for NINO's direct-to-main admission workflow.
// This module does not call GitHub, mutate refs, execute scripts, or authorize a promotion.

const COMMON = Object.freeze([
  'provenance',
  'necessity',
  'static',
  'file-roles',
  'regression-scope',
  'evidence-integrity',
]);

const STANDARD = Object.freeze([
  ...COMMON,
  'architecture',
  'capability',
  'targeted-tests',
  'security-scope',
]);

const DEEP = Object.freeze([
  ...STANDARD,
  'security-deep',
  'runtime-compatibility',
  'independent-review',
]);

const DOC_ONLY = /^(?:docs\/.*|[^/]+\.md|README(?:\.[^/]*)?)$/i;
const DEEP_PATH = /(?:^\.github\/workflows\/|^android\/|^house\/delivery-store\.js$|^github-agent\.js$|^js\/(?:native-bridge|term|code-fast|orchestrator-tools)\.js$|^tools\/(?:safe-edit|release|merge-guard)\.(?:js|sh)$|^tools\/terminal-agent-workspace\.sh$|(?:^|\/)(?:auth|credential|permission|vault|sandbox|update|ota)(?:[-./]|$))/i;
// Gate-authority files decide whether a candidate passes. A candidate must not be able to
// change the checker that judges it, so these paths always require the deep tier and are
// reported to the scheduler, which refuses to admit candidates that modify them.
const GATE_AUTHORITY = /^(?:tools\/(?:check\.js|ci-gate\.sh|verify-all\.sh|script-filter\.js|admission-policy\.js|admission-scheduler\.js|terminal-agent-workspace\.sh)$|tools\/test\/|android\/core-tests\/|\.github\/workflows\/|android\/(?:[^/]+\/)*(?:build|settings)\.gradle(?:\.kts)?$|android\/(?:[^/]+\/)*gradle\.properties$|android\/gradle\/|android\/(?:[^/]+\/)*src\/(?:test|androidTest)\/)/;
const STANDARD_PATH = /(?:^tools\/|^mim\/|^house\/|^js\/|^android\/|\.ya?ml$|\.json$|\.sh$|\.py$|\.kt$|\.java$)/i;

function normalizeFiles(files) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new TypeError('files must be a non-empty array of repository-relative paths');
  }
  const normalized = [...new Set(files.map((p) => {
    if (typeof p !== 'string' || !p || p.startsWith('/') || p.includes('\\') || p.split('/').includes('..')) {
      throw new TypeError('invalid repository-relative path');
    }
    return p.replace(/^\.\//, '');
  }))].sort();
  if (!normalized.length) throw new TypeError('files must not be empty');
  return normalized;
}

function classifyChange(files) {
  const paths = normalizeFiles(files);
  if (paths.every((p) => DOC_ONLY.test(p))) {
    return { level: 'fast', paths, requiredGates: [...COMMON] };
  }
  if (paths.some((p) => GATE_AUTHORITY.test(p))) {
    return { level: 'deep', paths, requiredGates: [...DEEP], reason: 'gate-authority' };
  }
  if (paths.some((p) => DEEP_PATH.test(p))) {
    return { level: 'deep', paths, requiredGates: [...DEEP] };
  }
  if (paths.every((p) => STANDARD_PATH.test(p))) {
    return { level: 'standard', paths, requiredGates: [...STANDARD] };
  }
  // Unknown path classes are not treated as low risk.
  return { level: 'deep', paths, requiredGates: [...DEEP], reason: 'unknown-path-class' };
}

function evaluateEvidence(candidate, requiredGates) {
  const problems = [];
  if (!candidate || typeof candidate !== 'object') {
    return { accepted: false, problems: ['candidate evidence is missing'] };
  }
  for (const key of ['baseSha', 'expectedBaseSha', 'headSha', 'currentHeadSha', 'mainSha', 'diffDigest']) {
    if (typeof candidate[key] !== 'string' || !/^[a-f0-9]{40,64}$/i.test(candidate[key])) {
      problems.push(key + ' must be a full SHA-1/SHA-256 digest');
    }
  }
  if (candidate.baseSha && candidate.expectedBaseSha && candidate.baseSha !== candidate.expectedBaseSha) {
    problems.push('candidate base SHA does not match the expected main SHA');
  }
  if (!Array.isArray(requiredGates) || !requiredGates.length) {
    problems.push('required gate list is missing');
  } else {
    const results = candidate.gates && typeof candidate.gates === 'object' ? candidate.gates : {};
    for (const gate of requiredGates) {
      if (results[gate] !== 'pass') problems.push('gate not passed: ' + gate);
    }
  }
  if (candidate.headSha && candidate.currentHeadSha && candidate.headSha !== candidate.currentHeadSha) {
    problems.push('candidate head changed after evidence was produced');
  }
  if (candidate.mainSha && candidate.expectedBaseSha && candidate.mainSha !== candidate.expectedBaseSha) {
    problems.push('main advanced after candidate preparation; rebase and re-run affected gates');
  }
  return { accepted: problems.length === 0, problems };
}

function isGateAuthorityPath(p) {
  return typeof p === 'string' && GATE_AUTHORITY.test(p.replace(/^\.\//, ''));
}

module.exports = { COMMON, STANDARD, DEEP, classifyChange, evaluateEvidence, isGateAuthorityPath };
