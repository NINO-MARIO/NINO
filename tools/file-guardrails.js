'use strict';

// Read-only file safety policy audit and change classifier.
// This module never edits files, grants approval, or bypasses github-agent.js PROT.
const fs = require('fs');
const path = require('path');

const POLICY_FILE = 'tools/file-guardrails.json';
const REQUIRED = ['schema_version', 'default', 'principles', 'protected_paths', 'immutable_paths', 'critical_paths', 'generated_paths', 'review_rules'];
const GROUPS = ['protected_paths', 'immutable_paths', 'critical_paths', 'generated_paths'];

function isPathRule(value) {
  return typeof value === 'string' && value.length > 0 &&
    !value.startsWith('/') && !value.includes('\\') &&
    !value.split('/').includes('..') && !value.includes('*') &&
    !value.endsWith('//');
}
function matches(rule, file) {
  return rule.endsWith('/') ? file.startsWith(rule) : file === rule;
}
function load(root) {
  const full = path.join(root, POLICY_FILE);
  const policy = JSON.parse(fs.readFileSync(full, 'utf8'));
  const errors = [];
  for (const key of REQUIRED) if (!Object.prototype.hasOwnProperty.call(policy, key)) errors.push('missing ' + key);
  if (policy.schema_version !== 1) errors.push('schema_version must be 1');
  if (policy.default !== 'review-required') errors.push('default must be review-required');
  if (!policy.principles || policy.principles.fail_closed !== true ||
      policy.principles.never_auto_approve !== true ||
      policy.principles.preserve_existing_behavior !== true ||
      policy.principles.unknown_paths_require_review !== true ||
      policy.principles.generated_files_are_not_hand_edited !== true) errors.push('mandatory safety principles must remain enabled');
  const seen = new Set();
  for (const group of GROUPS) {
    if (!Array.isArray(policy[group])) { errors.push(group + ' must be an array'); continue; }
    for (const rule of policy[group]) {
      if (!isPathRule(rule)) errors.push(group + ' contains an invalid repository-relative path rule');
      if (seen.has(rule)) errors.push('duplicate or overlapping exact rule ' + rule);
      seen.add(rule);
    }
  }
  if (!policy.protected_paths || !policy.protected_paths.includes('android/signing/')) errors.push('android/signing/ must remain protected');
  if (!policy.immutable_paths || !policy.immutable_paths.includes('house/CAPABILITIES-LOCKED.md')) errors.push('locked capabilities source must remain immutable');
  if (!policy.review_rules || GROUPS.some(k => typeof policy.review_rules[k.replace('_paths', '')] !== 'string')) errors.push('review_rules are incomplete');
  const agent = fs.readFileSync(path.join(root, 'github-agent.js'), 'utf8');
  if (!/var PROT=\/\^\(android\\\/signing\\\/\)\//.test(agent)) {
    errors.push('github-agent.js protected-path gate changed; reconcile policy with the existing gate before proceeding');
  }
  return { policy, errors };
}
function classify(policy, files) {
  return files.map(file => {
    if (policy.protected_paths.some(rule => matches(rule, file))) return { file, class: 'protected', action: 'block-until-existing-owner-gate' };
    if (policy.immutable_paths.some(rule => matches(rule, file))) return { file, class: 'immutable', action: 'do-not-edit' };
    if (policy.critical_paths.some(rule => matches(rule, file))) return { file, class: 'critical', action: 'narrow-diff-tests-exact-head-review-evidence' };
    if (policy.generated_paths.some(rule => matches(rule, file))) return { file, class: 'generated', action: 'regenerate-after-source-integration' };
    return { file, class: 'unknown', action: 'stop-and-review' };
  });
}
function selfTest() {
  const sample = {
    protected_paths: ['android/signing/'],
    immutable_paths: ['house/CAPABILITIES-LOCKED.md'],
    critical_paths: ['tools/check.js'],
    generated_paths: ['NOW.md'],
  };
  const got = classify(sample, ['android/signing/key.properties', 'house/CAPABILITIES-LOCKED.md', 'tools/check.js', 'NOW.md', 'new/unknown.js']);
  const want = ['protected', 'immutable', 'critical', 'generated', 'unknown'];
  if (got.some((x, i) => x.class !== want[i])) throw new Error('classification regression');
  if (got[2].action !== 'narrow-diff-tests-exact-head-review-evidence') throw new Error('critical review action policy regression');
  if (matches('js/', 'js/agent.js') !== true || matches('js/', 'javascript.js') !== false) throw new Error('path boundary regression');
  return 'PASS: five file classes and directory-boundary matching';
}
module.exports = { load, classify, selfTest };
