/* NINO | 65-model-room
 * Evidence collation for Brain Router outputs.
 * This module never writes a final answer or chooses a winning brain.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.BrainRouter) return;

  const STATUSES = new Set(['ok', 'abstain', 'unavailable', 'cancelled', 'error']);
  const ID_RE = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
  const MAX_BRAINS = 4;
  const MAX_BYTES = 262144;

  function cloneBounded(value) {
    const encoded = JSON.stringify(value);
    if (typeof encoded !== 'string' || encoded.length > MAX_BYTES) {
      throw new TypeError('MODEL_ROOM_PAYLOAD_TOO_LARGE');
    }
    return JSON.parse(encoded);
  }

  function canonical(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    return '{' + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ':' + canonical(value[key])
    ).join(',') + '}';
  }

  function freezeTree(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.keys(value).forEach(key => freezeTree(value[key]));
    return Object.freeze(value);
  }

  function analyze(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
        typeof raw.requestId !== 'string' || !raw.requestId.trim() ||
        raw.requestId.length > 128 ||
        typeof raw.task !== 'string' || !ID_RE.test(raw.task) ||
        !Array.isArray(raw.results) || raw.results.length > MAX_BRAINS) {
      return { status: 'error', errorCode: 'INVALID_ROUTER_RESULT' };
    }

    let snapshot;
    try { snapshot = cloneBounded(raw); }
    catch (_) { return { status: 'error', errorCode: 'MODEL_ROOM_PAYLOAD_INVALID' }; }

    const results = snapshot.results;
    const seen = new Set();
    for (const result of results) {
      if (!result || typeof result !== 'object' || Array.isArray(result) ||
          typeof result.brainId !== 'string' || !ID_RE.test(result.brainId) ||
          seen.has(result.brainId) || !STATUSES.has(result.status)) {
        return { status: 'error', errorCode: 'BRAIN_RESULT_INVALID' };
      }
      seen.add(result.brainId);
    }

    const candidateIds = Array.isArray(snapshot.candidateBrainIds)
      ? snapshot.candidateBrainIds.slice() : results.map(x => x.brainId);
    const omittedIds = Array.isArray(snapshot.omittedBrainIds)
      ? snapshot.omittedBrainIds.slice() : [];
    if (candidateIds.length > MAX_BRAINS ||
        candidateIds.some(x => typeof x !== 'string' || !ID_RE.test(x)) ||
        new Set(candidateIds).size !== candidateIds.length ||
        omittedIds.some(x => typeof x !== 'string' || !ID_RE.test(x)) ||
        new Set(omittedIds).size !== omittedIds.length ||
        results.some(x => !candidateIds.includes(x.brainId))) {
      return { status: 'error', errorCode: 'BRAIN_SET_INVALID' };
    }

    const counts = { total: results.length, ok: 0, abstain: 0, unavailable: 0, cancelled: 0, error: 0 };
    for (const result of results) counts[result.status]++;

    const successful = results.filter(x => x.status === 'ok');
    const fingerprints = new Set(successful.map(x => canonical(x.value)));
    let status;
    let consensus = null;
    let disagreementBrainIds = [];

    if (!results.length) status = 'unavailable';
    else if (successful.length === results.length && successful.length === 1) status = 'single_result';
    else if (successful.length === results.length && fingerprints.size === 1) {
      status = 'unanimous';
      consensus = { agreementCount: successful.length, value: cloneBounded(successful[0].value) };
    } else if (successful.length === results.length) {
      status = 'disagreement';
      disagreementBrainIds = successful.map(x => x.brainId);
    } else if (counts.abstain === results.length) status = 'abstained';
    else if (counts.cancelled === results.length) status = 'cancelled';
    else if (counts.unavailable === results.length) status = 'unavailable';
    else if (counts.error === results.length) status = 'error';
    else status = 'partial';

    return freezeTree({
      requestId: snapshot.requestId,
      task: snapshot.task,
      status,
      results,
      candidateBrainIds: candidateIds,
      omittedBrainIds: omittedIds,
      counts,
      consensus,
      disagreementBrainIds,
      routerStatus: typeof snapshot.status === 'string' ? snapshot.status : null,
      metrics: {
        candidateCount: candidateIds.length + omittedIds.length,
        resultCount: results.length
      }
    });
  }

  NINO.ModelRoom = Object.freeze({ analyze, maxBrains: MAX_BRAINS });
})(typeof globalThis !== 'undefined' ? globalThis : this);
