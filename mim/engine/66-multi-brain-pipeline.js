/* NINO | 66-multi-brain-pipeline
 * Cohesive, callable Router -> Model Room pipeline.
 * Specialist outputs and evidence remain separate; no final answer is synthesized.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRouter || !NINO.ModelRoom) return;

  const MAX_BRAINS = 4;

  function run(rawRequest, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const routerOptions = {};
    if (Object.prototype.hasOwnProperty.call(opts, 'maxBrains')) routerOptions.maxBrains = opts.maxBrains;
    if (Object.prototype.hasOwnProperty.call(opts, 'cancelToken')) routerOptions.cancelToken = opts.cancelToken;
    if (typeof opts.onEvent === 'function') routerOptions.onEvent = opts.onEvent;

    return NINO.BrainRouter.route(rawRequest, routerOptions).then(router => {
      if (!router || router.status === 'error') {
        return Object.freeze({
          requestId: router && router.requestId || '',
          task: router && router.task || '',
          status: 'error',
          errorCode: router && router.errorCode || 'ROUTER_RESULT_INVALID',
          router: router || null,
          modelRoom: null,
          provenance: Object.freeze({ router: 'NINO.BrainRouter', modelRoom: null })
        });
      }

      const modelRoom = NINO.ModelRoom.analyze(router);
      const status = modelRoom && modelRoom.status ? modelRoom.status : 'error';
      return Object.freeze({
        requestId: router.requestId,
        task: router.task,
        status,
        errorCode: modelRoom && modelRoom.errorCode || null,
        router,
        modelRoom,
        provenance: Object.freeze({
          router: 'NINO.BrainRouter',
          modelRoom: 'NINO.ModelRoom',
          candidateBrainIds: Object.freeze((router.candidateBrainIds || []).slice()),
          invokedBrainIds: Object.freeze((router.results || []).map(x => x.brainId)),
          omittedBrainIds: Object.freeze((router.omittedBrainIds || []).slice())
        })
      });
    }).catch(() => Object.freeze({
      requestId: rawRequest && typeof rawRequest.requestId === 'string' ? rawRequest.requestId.slice(0, 128) : '',
      task: rawRequest && typeof rawRequest.task === 'string' ? rawRequest.task : '',
      status: 'error',
      errorCode: 'PIPELINE_EXECUTION_FAILED',
      router: null,
      modelRoom: null,
      provenance: Object.freeze({ router: 'NINO.BrainRouter', modelRoom: 'NINO.ModelRoom' })
    }));
  }

  NINO.MultiBrain = Object.freeze({ run, maxBrains: MAX_BRAINS, version: '1.0.0' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
