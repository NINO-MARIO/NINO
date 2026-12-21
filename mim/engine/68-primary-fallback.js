/* NINO | 68-primary-fallback
 * Narrow, local-only fallback from the existing Multi-Brain pipeline to the
 * deterministic Thai Primary table. It never writes MiM memory or dispatches tools.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.MultiBrain || !NINO.BrainRegistry) return;
  let sequence = 0;

  function abstain(requestId, reason) {
    return {
      status: 'abstain',
      requestId: requestId || '',
      errorCode: reason || 'PRIMARY_FALLBACK_ABSTAINED',
      candidateBrainIds: [],
      invokedBrainIds: []
    };
  }

  function resolve(rawQuestion) {
    const question = typeof rawQuestion === 'string' ? rawQuestion.trim() : '';
    if (!question || question.length > 512) {
      return Promise.resolve(abstain('', 'INVALID_QUESTION'));
    }

    const requestId = 'mim-primary-fallback-' + (++sequence);
    const request = {
      requestId,
      task: 'thai.primary.answer',
      input: { text: question },
      // Never widen this to user-opted-online: this path is deterministic and local.
      policy: { network: 'local-only' }
    };

    return NINO.MultiBrain.run(request, { maxBrains: 1 }).then(result => {
      const room = result && result.modelRoom;
      const router = result && result.router;
      const candidates = router && Array.isArray(router.candidateBrainIds)
        ? router.candidateBrainIds.slice() : [];
      const invoked = router && Array.isArray(router.results)
        ? router.results.map(x => x.brainId) : [];
      if (!room || room.status !== 'single_result' ||
          !Array.isArray(room.results) || room.results.length !== 1 ||
          candidates.length !== 1 || candidates[0] !== 'thai.primary') {
        return Object.assign(abstain(requestId, 'PRIMARY_SPECIALIST_UNAVAILABLE'), {
          candidateBrainIds: candidates,
          invokedBrainIds: invoked
        });
      }

      const specialist = room.results[0];
      const source = Array.isArray(specialist.evidence)
        ? specialist.evidence.find(x => x && x.sourceId === 'mim/data/thai-primary.js')
        : null;
      if (specialist.brainId !== 'thai.primary' || specialist.status !== 'ok' ||
          !specialist.value || typeof specialist.value.text !== 'string' ||
          !specialist.value.text.trim() || !source) {
        return Object.assign(abstain(requestId, 'PRIMARY_RESULT_UNVERIFIED'), {
          candidateBrainIds: candidates,
          invokedBrainIds: invoked
        });
      }

      return {
        status: 'ok',
        requestId,
        text: specialist.value.text.trim(),
        sourceId: source.sourceId,
        candidateBrainIds: candidates,
        invokedBrainIds: invoked,
        evidence: specialist.evidence.slice()
      };
    }).catch(() => abstain(requestId, 'PRIMARY_PIPELINE_FAILED'));
  }

  NINO.MultiBrainFallback = Object.freeze({ resolve, mode: 'local-only', writesMemory: false });
})(typeof globalThis !== 'undefined' ? globalThis : this);
