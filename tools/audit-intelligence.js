#!/usr/bin/env node
'use strict';

const fs = require('fs');

const STATUSES = new Set(['PASS', 'FAIL', 'BLOCKED', 'NOT_TESTED', 'N/A']);
const FINDING_STATES = new Set(['STILL_OPEN', 'VERIFIED_FIXED', 'REGRESSED', 'BLOCKED', 'NOT_TESTED']);
const SHA = /^[a-f0-9]{40}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const CATALOG = [
  ['feature-verification','Trace implemented user journeys across UI, adapter, service/model, persistence and output.'],
  ['business-logic','Check state transitions, authorization, idempotency, quotas and calculations using synthetic fixtures.'],
  ['architecture','Map actual components, dependencies, ownership and failure boundaries.'],
  ['frontend','Inspect rendering, responsive behavior, focus, accessibility and error states.'],
  ['backend','Inspect native bridges, workers, services and server functions that exist in the target revision.'],
  ['database','Inspect local stores, schemas, migrations, ownership and row-level security.'],
  ['api-contracts','Check request/response schemas, compatibility, versioning and error contracts.'],
  ['integration','Trace data and failure propagation across component boundaries.'],
  ['accessibility','Check keyboard, screen-reader, focus, contrast and reduced-motion behavior.'],
  ['i18n-localization','Check Thai/English text, Unicode, locale, dates and timezone handling.'],
  ['seo','Check public documentation/site discoverability; mark private app surfaces N/A.'],
  ['pwa-offline','Check offline-first behavior, cache consistency and network recovery.'],
  ['files-media','Check import/export, path validation, file limits and local media handling.'],
  ['notifications','Check notification permission, routing, duplication and timing without sending messages.'],
  ['analytics-tracking','Check telemetry correctness, minimization, consent and opt-out behavior.'],
  ['ai-features','Trace real model routing, grounding, tool permissions, fallback and capability claims.'],
  ['security-code-review','Review trust boundaries, authorization, input handling, secrets, IPC and sandboxing; not penetration testing.'],
  ['security-controls','Map declared security controls to implementation and revision-bound evidence.'],
  ['privacy','Check collection, purpose, retention, deletion, export, consent and minimization.'],
  ['testing-qa','Check negative cases, fixture realism, regression strength and false-green paths.'],
  ['performance','Measure startup, memory, latency, CPU and model-load cost on named hardware.'],
  ['reliability-observability','Check detection, redaction, bounded retry, recovery and state integrity.'],
  ['devops','Inspect CI provenance, artifact integrity, rollout and rollback definitions; do not deploy.'],
  ['infrastructure-cost','Review supplied cost evidence only where external services are used.'],
  ['production-readiness','Check candidate SHA, required gates, rollback, backup, privacy and operations; never release.'],
  ['post-deployment','Compare supplied operations evidence across a release; do not access production.']
].map(([id, purpose]) => ({ id, purpose }));

function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function keysOnly(obj, allowed, label, errors) {
  for (const key of Object.keys(obj)) if (!allowed.includes(key)) errors.push(label + ' has unsupported field "' + key + '"');
}
function nonempty(v) { return typeof v === 'string' && v.trim().length > 0; }
function unique(items, key, label, errors) {
  const seen = new Set();
  for (const item of items) {
    const value = item && item[key];
    if (!nonempty(value)) errors.push(label + ' requires a non-empty ' + key);
    else if (seen.has(value)) errors.push('duplicate ' + label + ' ' + value);
    else seen.add(value);
  }
  return seen;
}

function validateReport(report) {
  const errors = [];
  if (!isObject(report)) return ['report must be a JSON object'];
  keysOnly(report, ['schema_version','audit_id','created_at','target','scope','cases','evidence','findings','re_audit'], 'report', errors);
  if (report.schema_version !== 1) errors.push('schema_version must be 1');
  if (!nonempty(report.audit_id)) errors.push('audit_id is required');
  if (!ISO.test(report.created_at || '') || Number.isNaN(Date.parse(report.created_at))) errors.push('created_at must be an ISO-8601 UTC timestamp');
  if (!isObject(report.target)) errors.push('target must be an object');
  else {
    keysOnly(report.target, ['repository','base_sha','head_sha'], 'target', errors);
    if (!nonempty(report.target.repository)) errors.push('target.repository is required');
    if (!SHA.test(report.target.base_sha || '')) errors.push('target.base_sha must be a 40-character SHA');
    if (!SHA.test(report.target.head_sha || '')) errors.push('target.head_sha must be a 40-character SHA');
    if (SHA.test(report.target.base_sha || '') && report.target.base_sha === report.target.head_sha) errors.push('target.head_sha must differ from target.base_sha');
  }
  if (!nonempty(report.scope)) errors.push('scope is required');
  for (const field of ['cases','evidence','findings']) if (!Array.isArray(report[field])) errors.push(field + ' must be an array');
  const evidence = Array.isArray(report.evidence) ? report.evidence : [];
  const cases = Array.isArray(report.cases) ? report.cases : [];
  const findings = Array.isArray(report.findings) ? report.findings : [];
  const evidenceIds = unique(evidence, 'evidence_id', 'evidence', errors);
  const caseIds = unique(cases, 'case_id', 'case', errors);
  const findingIds = unique(findings, 'finding_id', 'finding', errors);
  const failCases = new Set();

  for (const item of evidence) {
    if (!isObject(item)) { errors.push('evidence entries must be objects'); continue; }
    keysOnly(item, ['evidence_id','kind','source','revision_sha','locator','observed_at','summary'], 'evidence ' + (item.evidence_id || '?'), errors);
    for (const field of ['kind','source','locator','summary']) if (!nonempty(item[field])) errors.push('evidence ' + item.evidence_id + ' requires ' + field);
    if (!SHA.test(item.revision_sha || '') || item.revision_sha !== (report.target && report.target.head_sha)) errors.push('evidence ' + item.evidence_id + ' must bind to target.head_sha');
    if (!ISO.test(item.observed_at || '') || Number.isNaN(Date.parse(item.observed_at))) errors.push('evidence ' + item.evidence_id + ' observed_at must be UTC ISO-8601');
    const evidenceText = [item.source, item.locator, item.summary].filter(x => typeof x === 'string').join(' ');
    if (/(gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)/.test(evidenceText)) errors.push('evidence ' + item.evidence_id + ' reference or summary appears to contain a secret; redact it');
  }

  for (const item of cases) {
    if (!isObject(item)) { errors.push('case entries must be objects'); continue; }
    keysOnly(item, ['case_id','topic_id','requirement','method','expected','actual','status','evidence_ids','reason'], 'case ' + (item.case_id || '?'), errors);
    for (const field of ['topic_id','requirement','method','expected','actual']) if (!nonempty(item[field])) errors.push('case ' + item.case_id + ' requires ' + field);
    if (!STATUSES.has(item.status)) errors.push('case ' + item.case_id + ' has invalid status');
    if (!Array.isArray(item.evidence_ids)) errors.push('case ' + item.case_id + ' evidence_ids must be an array');
    else for (const id of item.evidence_ids) if (!evidenceIds.has(id)) errors.push('case ' + item.case_id + ' references missing evidence ' + id);
    if (['PASS','FAIL'].includes(item.status) && (!Array.isArray(item.evidence_ids) || item.evidence_ids.length === 0)) errors.push(caseEvidenceMessage(item));
    if (['BLOCKED','NOT_TESTED','N/A'].includes(item.status) && !nonempty(item.reason)) errors.push('case ' + item.case_id + ' status ' + item.status + ' requires reason');
    if (item.status === 'FAIL') failCases.add(item.case_id);
  }

  const findingsByCase = new Map();
  for (const item of findings) {
    if (!isObject(item)) { errors.push('finding entries must be objects'); continue; }
    keysOnly(item, ['finding_id','case_id','severity','title','root_cause','impact','minimal_fix','verification','evidence_ids'], 'finding ' + (item.finding_id || '?'), errors);
    if (!failCases.has(item.case_id)) errors.push('finding ' + item.finding_id + ' must reference a FAIL case');
    findingsByCase.set(item.case_id, (findingsByCase.get(item.case_id) || 0) + 1);
    if (!['P0','P1','P2','P3'].includes(item.severity)) errors.push('finding ' + item.finding_id + ' has invalid severity');
    for (const field of ['title','root_cause','impact','minimal_fix','verification']) if (!nonempty(item[field])) errors.push('finding ' + item.finding_id + ' requires ' + field);
    if (!Array.isArray(item.evidence_ids) || item.evidence_ids.length === 0) errors.push('finding ' + item.finding_id + ' requires evidence_ids');
    else for (const id of item.evidence_ids) if (!evidenceIds.has(id)) errors.push('finding ' + item.finding_id + ' references missing evidence ' + id);
  }
  for (const id of failCases) if (!findingsByCase.has(id)) errors.push('FAIL case ' + id + ' requires at least one finding');

  if (report.re_audit !== undefined) {
    const re = report.re_audit;
    if (!isObject(re)) errors.push('re_audit must be an object');
    else {
      keysOnly(re, ['previous_audit_id','previous_head_sha','results'], 're_audit', errors);
      if (!nonempty(re.previous_audit_id)) errors.push('re_audit.previous_audit_id is required');
      if (!SHA.test(re.previous_head_sha || '') || re.previous_head_sha === (report.target && report.target.head_sha)) errors.push('re_audit.previous_head_sha must be a different valid SHA');
      if (!Array.isArray(re.results)) errors.push('re_audit.results must be an array');
      else {
        unique(re.results, 'finding_id', 're-audit finding', errors);
        for (const result of re.results) {
          if (!isObject(result)) { errors.push('re-audit results must be objects'); continue; }
          keysOnly(result, ['finding_id','status','evidence_ids','notes'], 're-audit result ' + (result.finding_id || '?'), errors);
          if (!FINDING_STATES.has(result.status)) errors.push('re-audit finding ' + result.finding_id + ' has invalid status');
          if (!Array.isArray(result.evidence_ids)) errors.push('re-audit finding ' + result.finding_id + ' evidence_ids must be an array');
          else for (const id of result.evidence_ids) if (!evidenceIds.has(id)) errors.push('re-audit finding ' + result.finding_id + ' references missing evidence ' + id);
          if (result.status === 'VERIFIED_FIXED' && (!Array.isArray(result.evidence_ids) || result.evidence_ids.length === 0)) errors.push('VERIFIED_FIXED requires new evidence');
          if (['BLOCKED','NOT_TESTED'].includes(result.status) && !nonempty(result.notes)) errors.push(result.status + ' re-audit result requires notes');
        }
      }
    }
  }
  return errors;
}
function caseEvidenceMessage(item) { return 'case ' + item.case_id + ' status ' + item.status + ' requires evidence_ids'; }

function main(argv) {
  if (argv.includes('--catalog')) {
    process.stdout.write(JSON.stringify(CATALOG, null, 2) + '\n');
    return 0;
  }
  const index = argv.indexOf('--validate');
  if (index < 0 || !argv[index + 1]) {
    process.stderr.write('Usage: node tools/audit-intelligence.js --catalog | --validate <report.json>\n');
    return 2;
  }
  let report;
  try { report = JSON.parse(fs.readFileSync(argv[index + 1], 'utf8')); }
  catch (error) { process.stderr.write('Cannot read valid JSON report: ' + error.message + '\n'); return 2; }
  const errors = validateReport(report);
  if (errors.length) {
    process.stderr.write('AUDIT REPORT INVALID (' + errors.length + ')\n' + errors.map(x => '- ' + x).join('\n') + '\n');
    return 1;
  }
  process.stdout.write('AUDIT REPORT VALID — schema and revision-bound evidence references only; no audit was performed.\n');
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { CATALOG, validateReport };
