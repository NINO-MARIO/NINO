/* NINO | 64-brain-router
 * Deterministic, bounded fan-out over the existing BrainRegistry.
 * Results remain separate; this module does not synthesize a final answer.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRegistry) return;
  const Registry = NINO.BrainRegistry;
  const HARD_MAX_BRAINS = 4;

  function summarize(results) {
    if (!results.length) return 'unavailable';
    const statuses = results.map(x => x.status);
    if (statuses.every(x => x === 'ok')) return 'ok';
    if (statuses.every(x => x === 'abstain')) return 'abstain';
    if (statuses.every(x => x === 'cancelled')) return 'cancelled';
    if (statuses.every(x => x === 'unavailable')) return 'unavailable';
    if (statuses.every(x => x === 'error')) return 'error';
    return 'partial';
  }

  function route(rawRequest, options) {
    const request = rawRequest && typeof rawRequest === 'object' && !Array.isArray(rawRequest)
      ? rawRequest : null;
    const requestId = request && typeof request.requestId === 'string'
      ? request.requestId.trim() : '';
    const task = request && typeof request.task === 'string' ? request.task.trim() : '';
    const opts = options && typeof options === 'object' ? options : {};
    const requestedMax = Number(opts.maxBrains);
    const maxBrains = Number.isFinite(requestedMax) && requestedMax > 0
      ? Math.max(1, Math.min(HARD_MAX_BRAINS, Math.floor(requestedMax)))
      : HARD_MAX_BRAINS;

    if (!request || !requestId || requestId.length > 128 ||
        !/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(task) ||
        !request.input || typeof request.input !== 'object' || Array.isArray(request.input)) {
      return Promise.resolve({
        requestId: requestId.slice(0, 128), task,
        status: 'error', results: [], candidateBrainIds: [],
        omittedBrainIds: [], errorCode: 'INVALID_REQUEST'
      });
    }

    let candidates;
    try {
      candidates = Registry.resolve(task, request.policy || { network: 'local-only' })
        .map(x => x.id).sort();
    } catch (_) {
      return Promise.resolve({
        requestId, task, status: 'error', results: [],
        candidateBrainIds: [], omittedBrainIds: [], errorCode: 'REGISTRY_RESOLUTION_FAILED'
      });
    }

    const selected = candidates.slice(0, maxBrains);
    const omitted = candidates.slice(maxBrains);
    if (opts.cancelToken && (
      typeof opts.cancelToken.onCancel !== 'function' ||
      typeof opts.cancelToken.cancel !== 'function' ||
      typeof opts.cancelToken.cancelled !== 'boolean'
    )) {
      return Promise.resolve({
        requestId, task, status: 'error', results: [],
        candidateBrainIds: selected, omittedBrainIds: omitted,
        errorCode: 'CANCEL_TOKEN_INVALID'
      });
    }

    function invokeCandidate(id) {
      const token = Registry.createCancelToken();
      const offExternalCancel = opts.cancelToken
        ? opts.cancelToken.onCancel(reason => token.cancel(reason))
        : () => {};
      if (opts.cancelToken && opts.cancelToken.cancelled) {
        token.cancel(opts.cancelToken.reason || 'cancelled');
      }
      const invokeOptions = { cancelToken: token };
      if (typeof opts.onEvent === 'function') invokeOptions.onEvent = opts.onEvent;
      return Registry.invoke(id, request, invokeOptions)
        .catch(() => ({
          requestId, brainId: id, status: 'error', value: null,
          confidence: null, evidence: [], metrics: { durationMs: 0 },
          errorCode: 'ROUTER_INVOCATION_FAILED'
        }))
        .then(result => {
          offExternalCancel();
          return result;
        });
    }

    return Promise.all(selected.map(invokeCandidate)).then(results => ({
      requestId,
      task,
      status: summarize(results),
      results,
      candidateBrainIds: selected,
      omittedBrainIds: omitted,
      metrics: { candidateCount: candidates.length, invokedCount: results.length }
    }));
  }

  NINO.BrainRouter = Object.freeze({
    route,
    maxBrains: HARD_MAX_BRAINS
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
