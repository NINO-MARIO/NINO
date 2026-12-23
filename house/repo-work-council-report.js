'use strict';

// Builds a user-facing, evidence-aware report from an existing five-role checkpoint.
// Live observations must come from a trusted host adapter; this pure module never
// fetches GitHub, authenticates identities, or grants execution authority.
const council = require('./repo-work-council.js');
const bus = require('./conversation-bus.js');

const ROLE_LABELS = Object.freeze({
  'intj-raven': 'Raven — architecture and invariants',
  'intp-lumen': 'Lumen — evidence and unknowns',
  'entj-vesper': 'Vesper — plan and prioritization',
  'entp-kiro': 'Kiro — adversarial challenge',
  'nino-synthesis': 'NINO — synthesis and continuity',
});
const REVISION_BOUND_KINDS = new Set(['source', 'test', 'workflow', 'runtime']);

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isTimestamp(value) {
  return bus.isRfc3339Timestamp(value);
}

function reconcileOne(item, observation, checkpoint) {
  if (item.status !== 'verified') return { status: item.status, live_verified: false, reason: 'catalog_not_verified' };
  if (!observation) return { status: 'not_rechecked', live_verified: false, reason: 'no_live_observation' };
  if (!isObject(observation)) return { status: 'mismatch', live_verified: false, reason: 'invalid_observation' };
  const allowed = ['evidence_id', 'reference', 'claim', 'revision_sha', 'run_id', 'conclusion', 'observed_at'];
  if (Object.keys(observation).some(key => !allowed.includes(key))) return { status: 'mismatch', live_verified: false, reason: 'unknown_observation_fields' };
  if (observation.evidence_id !== item.evidence_id ||
      observation.reference !== item.reference ||
      observation.claim !== item.claim ||
      !isTimestamp(observation.observed_at) ||
      Date.parse(observation.observed_at) < Date.parse(item.observed_at)) {
    return { status: 'mismatch', live_verified: false, reason: 'observation_does_not_match_catalog' };
  }
  if (REVISION_BOUND_KINDS.has(item.kind)) {
    if (observation.revision_sha !== checkpoint.head_sha ||
        item.revision_sha !== checkpoint.head_sha) {
      return { status: 'stale', live_verified: false, reason: 'revision_does_not_match_checkpoint_head' };
    }
  } else if (observation.revision_sha !== undefined) {
    return { status: 'mismatch', live_verified: false, reason: 'unexpected_revision_binding' };
  }
  if (item.kind === 'workflow') {
    if (observation.run_id !== item.run_id || observation.conclusion !== item.conclusion) {
      return { status: 'mismatch', live_verified: false, reason: 'workflow_identity_or_conclusion_mismatch' };
    }
    return {
      status: item.conclusion === 'success' ? 'verified_passed' : 'verified_not_passed',
      live_verified: true,
      workflow_passed: item.conclusion === 'success',
      reason: item.conclusion === 'success' ? 'exact_run_and_head_confirmed' : 'run_confirmed_but_not_success',
    };
  }
  if (observation.run_id !== undefined || observation.conclusion !== undefined) {
    return { status: 'mismatch', live_verified: false, reason: 'unexpected_workflow_fields' };
  }
  return { status: 'verified', live_verified: true, reason: 'exact_reference_claim_and_revision_confirmed' };
}

function buildReport(checkpoint, liveObservations, requiredWorkflowRunIds) {
  const checked = council.validateCheckpoint(checkpoint);
  if (!checked.ok) return { ok: false, errors: checked.errors, report: null };
  const observations = Array.isArray(liveObservations) ? liveObservations : [];
  const requiredRuns = requiredWorkflowRunIds === undefined ? [] : requiredWorkflowRunIds;
  if (!Array.isArray(requiredRuns) || requiredRuns.length > 16 ||
      requiredRuns.some(id => typeof id !== 'string' || !id.trim()) ||
      new Set(requiredRuns).size !== requiredRuns.length) {
    return { ok: false, errors: ['requiredWorkflowRunIds must be a unique bounded list of run IDs'], report: null };
  }
  if (observations.length > 32) return { ok: false, errors: ['liveObservations exceeds the evidence catalog bound'], report: null };

  const catalog = checkpoint.schema_version === 2 ? checkpoint.evidence_catalog : [];
  const byId = new Map(catalog.map(item => [item.evidence_id, item]));
  const observedById = new Map();
  const errors = [];
  observations.forEach((observation, index) => {
    if (!isObject(observation) || typeof observation.evidence_id !== 'string' ||
        !byId.has(observation.evidence_id) || observedById.has(observation.evidence_id)) {
      errors.push('liveObservations[' + index + '] must identify one unique catalog evidence item');
      return;
    }
    observedById.set(observation.evidence_id, observation);
  });
  if (errors.length) return { ok: false, errors, report: null };

  const evidence = new Map();
  catalog.forEach(item => evidence.set(item.evidence_id, Object.assign({
    evidence_id: item.evidence_id,
    kind: item.kind,
    reference: item.reference,
    claim: item.claim,
    catalog_status: item.status,
    revision_sha: item.revision_sha || null,
    run_id: item.run_id || null,
    conclusion: item.conclusion || null,
  }, reconcileOne(item, observedById.get(item.evidence_id), checkpoint))));

  function refsFor(refs) {
    return refs.map(id => evidence.has(id) ? evidence.get(id) : {
      evidence_id: id, status: 'missing', live_verified: false, reason: 'not_in_catalog',
    });
  }
  function summarizeTurn(turn) {
    const refs = refsFor(turn.evidence_refs);
    return {
      persona_id: turn.persona_id,
      role: ROLE_LABELS[turn.persona_id],
      phase: turn.phase,
      report: turn.content,
      evidence: refs,
      evidence_coverage: {
        referenced: refs.length,
        live_verified: refs.filter(item => item.live_verified).length,
        missing_or_unverified: refs.filter(item => !item.live_verified).length,
      },
      uncertainties: turn.uncertainties.slice(),
      responds_to: turn.responds_to.slice(),
    };
  }

  const turns = checkpoint.turns.map(summarizeTurn);
  const synthesisRefs = refsFor(checkpoint.synthesis.evidence_refs);
  const allFiveCovered = turns.every(turn => turn.evidence_coverage.live_verified > 0);
  const synthesisCovered = synthesisRefs.some(item => item.live_verified);
  const evidenceBacked = checkpoint.schema_version === 2 && allFiveCovered && synthesisCovered;
  const synthesisWorkflowRefs = synthesisRefs.filter(item => item.kind === 'workflow');
  const synthesisWorkflowsPassed = synthesisWorkflowRefs.every(item => item.status === 'verified_passed');
  const requiredWorkflows = requiredRuns.map(runId => {
    const matches = catalog.filter(record => record.kind === 'workflow' && record.run_id === runId);
    const item = matches.length === 1 ? matches[0] : null;
    const reconciled = item && evidence.get(item.evidence_id);
    return {
      run_id: runId,
      evidence_id: item ? item.evidence_id : null,
      status: matches.length > 1 ? 'ambiguous' : (reconciled ? reconciled.status : 'missing'),
      passed: matches.length === 1 && !!reconciled && reconciled.status === 'verified_passed',
    };
  });
  const requiredWorkflowsPassed = requiredWorkflows.every(item => item.passed);
  const dissent = Array.isArray(checkpoint.synthesis.dissent) ? checkpoint.synthesis.dissent.map(item => ({
    persona_id: checkpoint.turns.find(turn => turn.turn_id === item.turn_id).persona_id,
    position: item.position,
    disposition: item.disposition,
    rationale: item.rationale,
    evidence: refsFor(item.evidence_refs),
  })) : [];
  const unresolvedDissent = dissent.some(item => item.disposition === 'unresolved');
  const unresolvedItems = checkpoint.synthesis.unresolved.length > 0;
  const safeEvidenceGate = evidenceBacked && synthesisWorkflowsPassed && requiredWorkflowsPassed && !unresolvedDissent && !unresolvedItems;
  const decision = checkpoint.synthesis.decision;
  return {
    ok: true,
    errors: [],
    report: {
      schema_version: 1,
      checkpoint_id: checkpoint.checkpoint_id,
      task_id: checkpoint.task_id,
      repository: checkpoint.repository,
      branch: checkpoint.branch,
      base_sha: checkpoint.base_sha,
      head_sha: checkpoint.head_sha,
      risk_tier: checkpoint.risk_tier,
      updated_at: checkpoint.updated_at,
      turns,
      synthesis: {
        decision,
        summary: checkpoint.synthesis.summary,
        next_action: checkpoint.synthesis.next_action,
        evidence: synthesisRefs,
        unresolved: checkpoint.synthesis.unresolved.slice(),
        dissent,
      },
      required_workflows: requiredWorkflows,
      evidence_summary: {
        catalog_items: catalog.length,
        live_verified_items: Array.from(evidence.values()).filter(item => item.live_verified).length,
        all_five_roles_have_live_evidence: allFiveCovered,
        synthesis_has_live_evidence: synthesisCovered,
        synthesis_workflows_passed: synthesisWorkflowsPassed,
        required_workflows_passed: requiredWorkflowsPassed,
        unresolved_dissent: unresolvedDissent,
        unresolved_items: unresolvedItems,
        evidence_backed: evidenceBacked,
      },
      effective_state: {
        can_continue: decision === 'continue' && safeEvidenceGate,
        can_mark_complete: decision === 'complete' && safeEvidenceGate,
        status: decision === 'blocked' || decision === 'needs_owner' ? decision : (safeEvidenceGate ? decision : 'evidence_incomplete'),
      },
      trust_boundary: 'Live verification is asserted by the trusted host adapter that supplied observations; this pure report builder checks exact matching but does not authenticate GitHub or the adapter.',
    },
  };
}

module.exports = Object.freeze({ buildReport });
