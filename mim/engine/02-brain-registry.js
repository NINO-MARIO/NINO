/* NINO | 02-brain-registry
 * Minimal adapter-first registry for versioned specialist capabilities.
 * It does not replace the legacy Graph or grant access to MiM storage.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  const brains = new Map();
  const KINDS = new Set(['deterministic', 'ranker', 'memory', 'language', 'validator', 'decision']);
  const PRIVACY = new Set(['local-only', 'user-opted-online']);
  const STATUSES = new Set(['ok', 'abstain', 'unavailable', 'cancelled', 'error']);
  const ID_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
  const CAP_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;

  function failure(requestId, brainId, status, errorCode, durationMs) {
    return {
      requestId: requestId || '',
      brainId: brainId || '',
      status: status,
      value: null,
      confidence: null,
      evidence: [],
      metrics: { durationMs: Math.max(0, Number(durationMs) || 0) },
      errorCode: errorCode || null
    };
  }

  function register(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('BRAIN_DESCRIPTOR_REQUIRED');
    const id = String(raw.id || '').trim();
    const version = String(raw.version || '').trim();
    const kind = String(raw.kind || '');
    const privacy = String(raw.privacy || 'local-only');
    const capabilities = Array.isArray(raw.capabilities)
      ? [...new Set(raw.capabilities.map(x => String(x || '').trim()))]
      : [];
    if (!ID_RE.test(id)) throw new TypeError('BRAIN_ID_INVALID');
    if (!version || version.length > 40) throw new TypeError('BRAIN_VERSION_INVALID');
    if (!KINDS.has(kind)) throw new TypeError('BRAIN_KIND_INVALID');
    if (!PRIVACY.has(privacy)) throw new TypeError('BRAIN_PRIVACY_INVALID');
    if (!capabilities.length || capabilities.some(x => !CAP_RE.test(x))) throw new TypeError('BRAIN_CAPABILITIES_INVALID');
    if (typeof raw.availability !== 'function' || typeof raw.run !== 'function') throw new TypeError('BRAIN_METHODS_REQUIRED');
    if (brains.has(id)) throw new Error('BRAIN_ID_DUPLICATE:' + id);

    const descriptor = Object.freeze({
      id, version, kind, privacy,
      capabilities: Object.freeze(capabilities),
      availability: raw.availability,
      run: raw.run,
      runSync: typeof raw.runSync === 'function' ? raw.runSync : null
    });
    brains.set(id, descriptor);
    return publicDescriptor(descriptor);
  }

  function publicDescriptor(d) {
    return {
      id: d.id,
      version: d.version,
      kind: d.kind,
      privacy: d.privacy,
      capabilities: d.capabilities.slice()
    };
  }

  function get(id) { const d = brains.get(String(id || '')); return d ? publicDescriptor(d) : null; }

  function list() {
    return [...brains.values()].map(publicDescriptor);
  }

  function policyAllows(d) {
    if (d.privacy === 'local-only') return true;
    // A request-supplied policy object is caller-controlled data, not proof of user consent.
    // v1 has no trusted native/host consent authority, so every online adapter fails closed.
    return false;
  }

  function resolve(capability, policy) {
    const cap = String(capability || '');
    return [...brains.values()]
      .filter(d => d.capabilities.includes(cap) && policyAllows(d, policy || { network: 'local-only' }))
      .map(publicDescriptor);
  }

  function createCancelToken() {
    let cancelled = false, reason = null;
    const listeners = new Set();
    return {
      get cancelled() { return cancelled; },
      get reason() { return reason; },
      cancel(why) {
        if (cancelled) return false;
        cancelled = true;
        reason = String(why || 'cancelled');
        for (const fn of [...listeners]) {
          try { fn(reason); } catch (_) {}
        }
        listeners.clear();
        return true;
      },
      onCancel(fn) {
        if (typeof fn !== 'function') return () => {};
        if (cancelled) { try { fn(reason); } catch (_) {} return () => {}; }
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  }

  function freezeTree(value, depth) {
    if (!value || typeof value !== 'object') return value;
    if (depth > 8) throw new TypeError('REQUEST_NESTING_TOO_DEEP');
    Object.keys(value).forEach(key => freezeTree(value[key], depth + 1));
    return Object.freeze(value);
  }

  function normalizeRequest(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const requestId = String(raw.requestId || '').trim();
    const task = String(raw.task || '').trim();
    if (!requestId || requestId.length > 128 || !CAP_RE.test(task)) return null;
    if (!raw.input || typeof raw.input !== 'object' || Array.isArray(raw.input)) return null;
    const refs = raw.contextRefs === undefined ? [] : raw.contextRefs;
    if (!Array.isArray(refs) || refs.length > 32 || refs.some(x => typeof x !== 'string' || !x.trim() || x.length > 160)) return null;
    let input;
    try {
      const encoded = JSON.stringify(raw.input);
      if (!encoded || encoded.length > 65536) return null;
      input = freezeTree(JSON.parse(encoded), 0);
    } catch (_) { return null; }
    const sourcePolicy = raw.policy && typeof raw.policy === 'object' ? raw.policy : {};
    const network = sourcePolicy.network === 'user-opted-online' ? 'user-opted-online' : 'local-only';
    const constraints = raw.constraints && typeof raw.constraints === 'object' ? raw.constraints : {};
    const deadlineMs = Number(constraints.deadlineMs);
    const safeDeadline = Number.isFinite(deadlineMs) && deadlineMs > 0
      ? Math.min(120000, Math.floor(deadlineMs))
      : 30000;
    const policy = Object.freeze({
      network,
      consent: sourcePolicy.consent && typeof sourcePolicy.consent === 'object'
        ? Object.freeze({
            granted: sourcePolicy.consent.granted === true,
            scope: String(sourcePolicy.consent.scope || ''),
            at: Number(sourcePolicy.consent.at) || 0
          })
        : null
    });
    return Object.freeze({
      requestId,
      task,
      input,
      contextRefs: Object.freeze(refs.slice()),
      constraints: Object.freeze({ deadlineMs: safeDeadline }),
      policy
    });
  }

  function invoke(id, rawRequest, options) {
    const d = brains.get(String(id || '')) || null;
    const req = normalizeRequest(rawRequest);
    const opts = options && typeof options === 'object' ? options : {};
    const started = Date.now();
    if (!req) return Promise.resolve(failure('', id, 'error', 'INVALID_REQUEST', 0));
    if (!d) return Promise.resolve(failure(req.requestId, id, 'unavailable', 'BRAIN_NOT_FOUND', 0));
    if (!d.capabilities.includes(req.task)) return Promise.resolve(failure(req.requestId, d.id, 'unavailable', 'CAPABILITY_UNSUPPORTED', 0));
    if (!policyAllows(d, req.policy)) return Promise.resolve(failure(req.requestId, d.id, 'unavailable', 'CONSENT_REQUIRED', 0));

    let available;
    try { available = d.availability(req); }
    catch (_) { return Promise.resolve(failure(req.requestId, d.id, 'error', 'AVAILABILITY_CHECK_FAILED', Date.now() - started)); }
    const availableNow = typeof available === 'object' && available !== null ? available.available === true : available === true;
    if (!availableNow) return Promise.resolve(failure(req.requestId, d.id, 'unavailable', 'BRAIN_NOT_READY', Date.now() - started));

    const token = opts.cancelToken || createCancelToken();
    if (!token || typeof token.onCancel !== 'function' || typeof token.cancel !== 'function' || typeof token.cancelled !== 'boolean') {
      return Promise.resolve(failure(req.requestId, d.id, 'error', 'CANCEL_TOKEN_INVALID', Date.now() - started));
    }
    if (token.cancelled) return Promise.resolve(failure(req.requestId, d.id, 'cancelled', 'CANCELLED', Date.now() - started));

    let seq = 0, settled = false, timedOut = false, timer = null;
    const onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : null;
    const emit = (type, payload) => {
      if (settled || token.cancelled || typeof type !== 'string' || !type) return false;
      if (onEvent) {
        try {
          onEvent({ requestId: req.requestId, brainId: d.id, seq: ++seq, type, payload: payload === undefined ? null : payload });
        } catch (_) {}
      } else seq++;
      return true;
    };

    let offCancel = () => {};
    const cancelled = new Promise(resolve => {
      offCancel = token.onCancel(() => {
        if (!timedOut && !settled) resolve({ kind: 'cancelled' });
      });
    });
    const deadline = req.constraints.deadlineMs
      ? new Promise(resolve => {
          timer = setTimeout(() => {
            timedOut = true;
            token.cancel('timeout');
            resolve({ kind: 'timeout' });
          }, req.constraints.deadlineMs);
        })
      : new Promise(() => {});

    const execution = Promise.resolve()
      .then(() => token.cancelled ? { status: 'cancelled', errorCode: 'CANCELLED' } : d.run(req, emit, token))
      .then(value => ({ kind: 'result', value }))
      .catch(error => ({ kind: 'thrown', error }));

    return Promise.race([execution, cancelled, deadline]).then(outcome => {
      settled = true;
      if (timer !== null) clearTimeout(timer);
      offCancel();
      const elapsed = Date.now() - started;
      if (outcome.kind === 'cancelled') return failure(req.requestId, d.id, 'cancelled', 'CANCELLED', elapsed);
      if (outcome.kind === 'timeout') return failure(req.requestId, d.id, 'error', 'TIMEOUT', elapsed);
      if (outcome.kind === 'thrown') return failure(req.requestId, d.id, 'error', 'BRAIN_EXECUTION_FAILED', elapsed);
      const value = outcome.value;
      if (!value || typeof value !== 'object' || Array.isArray(value) || !STATUSES.has(value.status)) {
        return failure(req.requestId, d.id, 'error', 'INVALID_RESULT', elapsed);
      }
      // Preserve explicit unknown confidence; Number(null) would incorrectly become 0.
      const confidence = value.confidence === null || value.confidence === undefined
        ? NaN
        : Number(value.confidence);
      return {
        requestId: req.requestId,
        brainId: d.id,
        status: value.status,
        value: value.value === undefined ? null : value.value,
        confidence: Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : null,
        evidence: Array.isArray(value.evidence) ? value.evidence.slice(0, 32) : [],
        metrics: Object.assign({}, value.metrics && typeof value.metrics === 'object' ? value.metrics : {}, { durationMs: elapsed }),
        errorCode: value.errorCode ? String(value.errorCode).slice(0, 80) : null
      };
    });
  }


  // Synchronous adapter path for legacy generator consumers.
  // JavaScript cannot preempt synchronous work: runSync implementations must enforce
  // their own strict input/work bounds. Promises are rejected to preserve generator timing.
  function invokeSync(id, rawRequest) {
    const d = brains.get(String(id || '')) || null;
    const req = normalizeRequest(rawRequest);
    const started = Date.now();
    if (!req) return failure('', id, 'error', 'INVALID_REQUEST', 0);
    if (!d) return failure(req.requestId, id, 'unavailable', 'BRAIN_NOT_FOUND', 0);
    if (!d.capabilities.includes(req.task)) return failure(req.requestId, d.id, 'unavailable', 'CAPABILITY_UNSUPPORTED', 0);
    if (!policyAllows(d, req.policy)) return failure(req.requestId, d.id, 'unavailable', 'CONSENT_REQUIRED', 0);
    if (typeof d.runSync !== 'function') return failure(req.requestId, d.id, 'unavailable', 'SYNC_EXECUTION_UNSUPPORTED', 0);

    let available;
    try { available = d.availability(req); }
    catch (_) { return failure(req.requestId, d.id, 'error', 'AVAILABILITY_CHECK_FAILED', Date.now() - started); }
    if (available && typeof available.then === 'function') {
      if (typeof available.catch === 'function') available.catch(() => {});
      return failure(req.requestId, d.id, 'error', 'SYNC_AVAILABILITY_ASYNC', Date.now() - started);
    }
    const availableNow = typeof available === 'object' && available !== null ? available.available === true : available === true;
    if (!availableNow) return failure(req.requestId, d.id, 'unavailable', 'BRAIN_NOT_READY', Date.now() - started);

    let value;
    try { value = d.runSync(req); }
    catch (_) { return failure(req.requestId, d.id, 'error', 'BRAIN_EXECUTION_FAILED', Date.now() - started); }
    if (value && typeof value.then === 'function') {
      if (typeof value.catch === 'function') value.catch(() => {});
      return failure(req.requestId, d.id, 'error', 'SYNC_EXECUTION_ASYNC', Date.now() - started);
    }
    if (!value || typeof value !== 'object' || Array.isArray(value) || !STATUSES.has(value.status)) {
      return failure(req.requestId, d.id, 'error', 'INVALID_RESULT', Date.now() - started);
    }
    const confidence = value.confidence === null || value.confidence === undefined ? NaN : Number(value.confidence);
    return {
      requestId: req.requestId,
      brainId: d.id,
      status: value.status,
      value: value.value === undefined ? null : value.value,
      confidence: Number.isFinite(confidence) && confidence >= 0 && confidence <= 1 ? confidence : null,
      evidence: Array.isArray(value.evidence) ? value.evidence.slice(0, 32) : [],
      metrics: Object.assign({}, value.metrics && typeof value.metrics === 'object' ? value.metrics : {}, { durationMs: Date.now() - started }),
      errorCode: value.errorCode ? String(value.errorCode).slice(0, 80) : null
    };
  }

  NINO.BrainRegistry = Object.freeze({
    register,
    get,
    list,
    resolve,
    invoke,
    invokeSync,
    createCancelToken,
    get size() { return brains.size; }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
