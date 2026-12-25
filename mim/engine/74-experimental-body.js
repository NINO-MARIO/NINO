/* NINO | Experimental Body
 * Bounded, inert lifecycle registry for unfinished capabilities.
 * This module stores experiment records only: it never executes candidate code,
 * accesses MiM personal memory, registers a production brain, or uses the network.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  if (NINO.ExperimentalBody) return;

  const MAX_ITEMS = 100;
  const MAX_TEXT = 8000;
  const MAX_EVENTS = 32;
  const STATES = new Set(['quarantined', 'experimenting', 'challenged', 'evaluated', 'selected', 'integrated', 'rejected', 'retained']);
  const NEXT = {
    quarantined: new Set(['experimenting', 'rejected', 'retained']),
    experimenting: new Set(['challenged', 'rejected', 'retained']),
    challenged: new Set(['experimenting', 'evaluated', 'rejected', 'retained']),
    evaluated: new Set(['experimenting', 'selected', 'rejected', 'retained']),
    selected: new Set(['integrated', 'rejected', 'retained']),
    integrated: new Set(['retained']),
    rejected: new Set(['retained']),
    retained: new Set()
  };
  let volatile = { revision: 0, items: [] };
  let seq = 0;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function cleanText(value, max, required, code) {
    const s = String(value == null ? '' : value).trim();
    if ((required && !s) || s.length > max) throw new TypeError(code);
    return s;
  }
  // User-authored hypotheses and payloads can contain sensitive context.
  // Keep records in memory only until a dedicated encrypted read/write record API exists.
  function read() { return clone(volatile); }
  function write(state) {
    state.revision = (Number(state.revision) || 0) + 1;
    volatile = clone(state);
    return state.revision;
  }
  function publicItem(item) { return clone(item); }
  function get(id) {
    const state = read();
    const item = state.items.find(x => x.id === String(id || ''));
    return item ? publicItem(item) : null;
  }
  function list(filter) {
    const state = read();
    const f = filter || {};
    return state.items.filter(x => (!f.status || x.status === f.status) && (!f.owner || x.owner === f.owner))
      .map(publicItem);
  }
  function record(item, type, detail) {
    item.events.push({ type, at: Date.now(), detail: cleanText(detail || '', 500, false, 'EXPERIMENT_EVENT_INVALID') });
    item.events = item.events.slice(-MAX_EVENTS);
    item.updatedAt = Date.now();
  }
  function create(input) {
    const raw = input || {};
    const state = read();
    if (state.items.length >= MAX_ITEMS) return { ok: false, code: 'EXPERIMENT_CAPACITY_REACHED' };
    let item;
    try {
      const owner = cleanText(raw.owner, 100, true, 'EXPERIMENT_OWNER_REQUIRED');
      const title = cleanText(raw.title, 160, true, 'EXPERIMENT_TITLE_REQUIRED');
      const hypothesis = cleanText(raw.hypothesis, 1200, true, 'EXPERIMENT_HYPOTHESIS_REQUIRED');
      const payload = cleanText(raw.payload, MAX_TEXT, false, 'EXPERIMENT_PAYLOAD_TOO_LARGE');
      const provenance = cleanText(raw.provenance, 500, true, 'EXPERIMENT_PROVENANCE_REQUIRED');
      const privacy = raw.privacy === 'non-personal' ? 'non-personal' : 'sensitive';
      const now = Date.now();
      const id = 'exp-' + now.toString(36) + '-' + (++seq).toString(36);
      item = {
        id, owner, title, hypothesis, payload, provenance, privacy,
        status: 'quarantined',
        dependencies: Array.isArray(raw.dependencies) ? raw.dependencies.slice(0, 16).map(x => cleanText(x, 100, true, 'EXPERIMENT_DEPENDENCY_INVALID')) : [],
        resourceLimits: { maxRuntimeMs: 30000, maxMemoryMb: 64, network: false, personalMemory: false, execution: false },
        evaluation: null, rollbackPlan: '',
        createdAt: now, updatedAt: now,
        events: [{ type: 'created', at: now, detail: 'Created in memory-only Experimental Body session' }]
      };
    } catch (error) { return { ok: false, code: String(error.message || 'EXPERIMENT_INVALID') }; }
    state.items.push(item);
    write(state);
    return { ok: true, item: publicItem(item) };
  }
  function transition(id, next, evidence) {
    const state = read();
    const item = state.items.find(x => x.id === String(id || ''));
    if (!item) return { ok: false, code: 'EXPERIMENT_NOT_FOUND' };
    if (!STATES.has(next) || !NEXT[item.status] || !NEXT[item.status].has(next)) return { ok: false, code: 'EXPERIMENT_TRANSITION_DENIED' };
    const proof = evidence && typeof evidence === 'object' ? evidence : {};
    if (next === 'evaluated') {
      const required = ['reproducible', 'regressionPassed', 'privacyReviewed', 'baseline'];
      if (!required.every(k => proof[k] === true || (k === 'baseline' && typeof proof[k] === 'string' && proof[k].trim()))) {
        return { ok: false, code: 'EXPERIMENT_EVIDENCE_INCOMPLETE' };
      }
      item.evaluation = {
        reproducible: true, regressionPassed: true, privacyReviewed: true,
        baseline: cleanText(proof.baseline, 300, true, 'EXPERIMENT_BASELINE_REQUIRED'),
        correctness: Number.isFinite(Number(proof.correctness)) ? Number(proof.correctness) : null,
        latencyMs: Number.isFinite(Number(proof.latencyMs)) ? Math.max(0, Number(proof.latencyMs)) : null,
        resourceCost: cleanText(proof.resourceCost, 200, false, 'EXPERIMENT_RESOURCE_COST_INVALID'),
        evidenceRef: cleanText(proof.evidenceRef, 300, true, 'EXPERIMENT_EVIDENCE_REF_REQUIRED')
      };
    }
    if (next === 'integrated') {
      if (proof.approved !== true || !String(proof.rollbackPlan || '').trim()) return { ok: false, code: 'EXPERIMENT_INTEGRATION_REQUIRES_APPROVAL_AND_ROLLBACK' };
      item.rollbackPlan = cleanText(proof.rollbackPlan, 500, true, 'EXPERIMENT_ROLLBACK_REQUIRED');
    }
    item.status = next;
    record(item, 'status:' + next, cleanText(proof.note || '', 500, false, 'EXPERIMENT_NOTE_INVALID'));
    write(state);
    return { ok: true, item: publicItem(item) };
  }
  function remove(id) {
    const state = read();
    const item = state.items.find(x => x.id === String(id || ''));
    if (!item) return { ok: false, code: 'EXPERIMENT_NOT_FOUND' };
    if (item.status !== 'retained' && item.status !== 'rejected') return { ok: false, code: 'EXPERIMENT_MUST_BE_CLOSED_FIRST' };
    state.items = state.items.filter(x => x.id !== item.id);
    write(state);
    return { ok: true, id: item.id };
  }

  NINO.ExperimentalBody = Object.freeze({
    version: '1.0.0',
    states: Object.freeze([...STATES]),
    create, get, list, transition, remove,
    stats() {
      const state = read();
      const items = state.items;
      const counts = {};
      for (const status of STATES) counts[status] = items.filter(x => x.status === status).length;
      return { revision: state.revision, total: items.length, counts, maxItems: MAX_ITEMS, persistence: 'session-only', storage: 'memory-only', privacyDefault: 'sensitive', executionEnabled: false, networkEnabled: false, personalMemoryAccess: false };
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
