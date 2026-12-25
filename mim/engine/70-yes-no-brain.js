/* NINO | 70-yes-no-brain
 * Evidence-summary decision specialist: YES / NO / UNKNOWN.
 * It never authenticates sources or verifies whether a cited source is genuine.
 * Verdicts summarize caller-supplied structured evidence only.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRegistry || NINO.BrainRegistry.get('decision.yes-no')) return;

  const STANCES = new Set(['YES', 'NO']);
  const TYPES = new Set(['document', 'test', 'measurement', 'observation', 'other']);
  const MAX_EVIDENCE = 32;

  function unknown(reasonCode, evidence) {
    return {
      status: 'abstain',
      value: {
        verdict: 'UNKNOWN',
        reasonCode,
        scope: 'provided-evidence-summary-only',
        verification: 'not-performed'
      },
      confidence: null,
      evidence: evidence || []
    };
  }

  function decide(request) {
    const input = request && request.input && typeof request.input === 'object'
      ? request.input : {};
    const proposition = input.proposition;
    if (typeof proposition !== 'string' || !proposition.trim() || proposition.length > 512) {
      return { status: 'error', value: null, errorCode: 'INVALID_PROPOSITION', confidence: null, evidence: [] };
    }
    if (!Array.isArray(input.evidence)) {
      return { status: 'error', value: null, errorCode: 'INVALID_EVIDENCE_LIST', confidence: null, evidence: [] };
    }
    if (input.evidence.length > MAX_EVIDENCE) return unknown('EVIDENCE_LIMIT');
    if (input.evidence.length === 0) return unknown('NO_EVIDENCE');

    const normalized = [];
    for (const item of input.evidence) {
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
          typeof item.sourceId !== 'string' || !item.sourceId.trim() || item.sourceId.length > 160 ||
          typeof item.type !== 'string' || !TYPES.has(item.type) ||
          typeof item.stance !== 'string' || !STANCES.has(item.stance) ||
          typeof item.summary !== 'string' || !item.summary.trim() || item.summary.length > 300) {
        return unknown('MALFORMED_EVIDENCE');
      }
      normalized.push({
        sourceId: item.sourceId.trim(),
        type: item.type,
        stance: item.stance,
        summary: item.summary.trim()
      });
    }

    const stances = new Set(normalized.map(item => item.stance));
    if (stances.size !== 1) return unknown('CONFLICTING_EVIDENCE', normalized);

    const sourceIds = new Set(normalized.map(item => item.sourceId));
    // Distinct caller-supplied IDs are only a counting rule, not proof of source independence.
    if (sourceIds.size < 2) return unknown('INSUFFICIENT_DISTINCT_SOURCES', normalized);

    return {
      status: 'ok',
      value: {
        verdict: normalized[0].stance,
        reasonCode: 'CONSISTENT_EVIDENCE',
        proposition: proposition.trim(),
        sourceCount: sourceIds.size,
        scope: 'provided-evidence-summary-only',
        verification: 'not-performed'
      },
      confidence: null,
      evidence: normalized.map(item => ({
        sourceId: item.sourceId,
        type: item.type,
        stance: item.stance
      }))
    };
  }

  NINO.BrainRegistry.register({
    id: 'decision.yes-no',
    version: '1.0.0',
    kind: 'decision',
    capabilities: ['decision.yes-no'],
    privacy: 'local-only',
    availability: function () {
      return { available: !!(NINO.BrainRegistry && typeof NINO.BrainRegistry.invokeSync === 'function') };
    },
    run: decide,
    runSync: decide
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
