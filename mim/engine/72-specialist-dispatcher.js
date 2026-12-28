/* NINO | 72-specialist-dispatcher
 * Conservative local-only bridge from TaskClassifier to the existing MultiBrain pipeline.
 * This module is callable but deliberately does not replace or hook the legacy chat route.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.TaskClassifier || !NINO.MultiBrain || !NINO.BrainRegistry) return;

  const MAX_ACTIVE = 8;
  const MAX_CHANNEL_ID = 96;
  let sequence = 0;
  const active = new Map();
  const latestByChannel = new Map();

  function frozen(value) { return Object.freeze(value); }

  function response(status, requestId, channelId, classification, extra) {
    return frozen(Object.assign({
      status,
      requestId: requestId || '',
      channelId: channelId || '',
      classification: classification || null,
      result: null,
      errorCode: null
    }, extra || {}));
  }

  function dispatch(rawText, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const classification = NINO.TaskClassifier.classify(rawText);
    if (classification.kind === 'chat') {
      return Promise.resolve(response('chat', '', '', classification));
    }
    if (classification.kind === 'evidence_required' &&
        (!Array.isArray(opts.evidence) || opts.evidence.length === 0)) {
      return Promise.resolve(response('evidence_required', '', '', classification, {
        reasonCode: 'EVIDENCE_NOT_SUPPLIED'
      }));
    }
    if (classification.kind === 'evidence_required' &&
        (!Array.isArray(opts.evidence) || opts.evidence.length > 32)) {
      return Promise.resolve(response('error', '', '', classification, {
        errorCode: 'EVIDENCE_LIST_INVALID'
      }));
    }

    const channelId = String(opts.channelId || 'default').trim();
    if (!channelId || channelId.length > MAX_CHANNEL_ID) {
      return Promise.resolve(response('error', '', '', classification, {
        errorCode: 'CHANNEL_ID_INVALID'
      }));
    }
    const requestId = String(opts.requestId || ('specialist-' + (++sequence))).trim();
    if (!requestId || requestId.length > 128) {
      return Promise.resolve(response('error', '', channelId, classification, {
        errorCode: 'REQUEST_ID_INVALID'
      }));
    }
    if (active.has(requestId)) {
      return Promise.resolve(response('error', requestId, channelId, classification, {
        errorCode: 'REQUEST_ID_ALREADY_ACTIVE'
      }));
    }
    const external = opts.cancelToken || null;
    if (external && (
      typeof external.onCancel !== 'function' ||
      typeof external.cancel !== 'function' ||
      typeof external.cancelled !== 'boolean'
    )) {
      return Promise.resolve(response('error', requestId, channelId, classification, {
        errorCode: 'CANCEL_TOKEN_INVALID'
      }));
    }

    const previousId = latestByChannel.get(channelId);
    const previous = previousId && active.get(previousId);
    if (previous) {
      previous.token.cancel('superseded-by-newer-request');
      // Release the superseded slot immediately; its eventual cleanup is identity-guarded.
      active.delete(previousId);
    }
    if (active.size >= MAX_ACTIVE) {
      return Promise.resolve(response('error', requestId, channelId, classification, {
        errorCode: 'ACTIVE_REQUEST_LIMIT'
      }));
    }

    const token = NINO.BrainRegistry.createCancelToken();
    const offExternal = external
      ? external.onCancel(reason => token.cancel(reason || 'external-cancel'))
      : function () {};
    if (external && external.cancelled) token.cancel(external.reason || 'external-cancel');

    const record = { requestId, channelId, token };
    active.set(requestId, record);
    latestByChannel.set(channelId, requestId);

    const input = classification.kind === 'specialist'
      ? classification.input
      : { proposition: classification.proposition, evidence: opts.evidence };
    const request = {
      requestId,
      task: classification.task,
      input,
      contextRefs: [],
      constraints: { deadlineMs: Number.isFinite(Number(opts.deadlineMs))
        ? Math.max(100, Math.min(120000, Math.floor(Number(opts.deadlineMs))))
        : 15000 },
      // Specialist dispatch is always local-only. Personal MiM memory is not passed.
      policy: { network: 'local-only', personalMemory: 'none' }
    };

    const emit = typeof opts.onEvent === 'function'
      ? function (event) {
          if (latestByChannel.get(channelId) !== requestId || token.cancelled) return;
          try { opts.onEvent(event); } catch (_) {}
        }
      : undefined;

    return Promise.resolve().then(() => NINO.MultiBrain.run(request, {
      maxBrains: 1,
      cancelToken: token,
      onEvent: emit
    })).then(result => {
      const current = latestByChannel.get(channelId) === requestId;
      if (!current) return response('superseded', requestId, channelId, classification);
      if (token.cancelled || (result && result.status === 'cancelled')) {
        return response('cancelled', requestId, channelId, classification, { result: result || null });
      }
      if (!result || result.status === 'error') {
        return response('error', requestId, channelId, classification, {
          result: result || null,
          errorCode: result && result.errorCode || 'SPECIALIST_PIPELINE_FAILED'
        });
      }
      return response('completed', requestId, channelId, classification, { result });
    }).catch(() => response('error', requestId, channelId, classification, {
      errorCode: 'SPECIALIST_DISPATCH_FAILED'
    })).finally(() => {
      offExternal();
      if (active.get(requestId) === record) active.delete(requestId);
      if (latestByChannel.get(channelId) === requestId && token.cancelled) {
        latestByChannel.delete(channelId);
      }
    });
  }

  function cancel(requestId, reason) {
    const record = active.get(String(requestId || ''));
    return record ? record.token.cancel(reason || 'caller-cancelled') : false;
  }

  function cancelChannel(channelId, reason) {
    const id = latestByChannel.get(String(channelId || 'default'));
    return id ? cancel(id, reason || 'channel-cancelled') : false;
  }

  NINO.SpecialistDispatcher = Object.freeze({
    dispatch,
    cancel,
    cancelChannel,
    get activeCount() { return active.size; },
    maxActive: MAX_ACTIVE,
    version: '1.0.0'
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
