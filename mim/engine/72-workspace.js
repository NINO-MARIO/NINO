/* MiM | 72-workspace
 * Local, bounded workspaces with revision checks and single-record commits.
 * No network, filesystem paths, shell, or legacy-memory writes.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  if (NINO.MiMWorkspace) return;

  const KEY = 'nino_mim_workspaces_v1';
  const LIMITS = Object.freeze({ workspaces: 20, items: 100, valueChars: 16000, name: 100, key: 120, receipts: 100 });
  const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
  const ITEM_RE = /^[a-z0-9][a-z0-9._/-]{0,119}$/i;

  function clone(value, maxChars) {
    let raw;
    try { raw = JSON.stringify(value); } catch (_) { throw new TypeError('WORKSPACE_JSON_REQUIRED'); }
    if (typeof raw !== 'string' || raw.length > (maxChars || LIMITS.valueChars)) throw new TypeError('WORKSPACE_VALUE_TOO_LARGE');
    const result = JSON.parse(raw);
    function inspect(node, depth) {
      if (!node || typeof node !== 'object') return;
      if (depth > 8) throw new TypeError('WORKSPACE_NESTING_TOO_DEEP');
      Object.keys(node).forEach(key => {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new TypeError('WORKSPACE_UNSAFE_KEY');
        inspect(node[key], depth + 1);
      });
    }
    inspect(result, 0);
    return result;
  }
  function hash(value) {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  function create(options) {
    const opts = options || {};
    let storage = opts.storage;
    if (!storage) {
      try {
        storage = root.localStorage;
        const probe = '__mim_workspace_probe__';
        storage.setItem(probe, '1'); storage.removeItem(probe);
      } catch (_) { storage = null; }
    }
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new Error('WORKSPACE_STORAGE_UNAVAILABLE');
    }
    const key = typeof opts.key === 'string' && opts.key ? opts.key : KEY;
    let state = { version: 1, workspaces: {} };
    function load() {
      const raw = storage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !parsed.workspaces || typeof parsed.workspaces !== 'object' || Array.isArray(parsed.workspaces)) {
        throw new Error('WORKSPACE_STORE_INVALID');
      }
      state = parsed;
    }
    function persist(next) {
      const encoded = JSON.stringify(next);
      if (encoded.length > 1000000) throw new Error('WORKSPACE_STORE_LIMIT');
      storage.setItem(key, encoded);
      state = next;
    }
    function validId(id) { return typeof id === 'string' && ID_RE.test(id); }
    function validItemKey(itemKey) { return typeof itemKey === 'string' && ITEM_RE.test(itemKey) && !itemKey.split('/').some(x => x === '.' || x === '..'); }
    function view(record) { return record ? clone(record, 1000000) : null; }
    function getRecord(id) {
      if (!validId(id)) throw new TypeError('WORKSPACE_ID_INVALID');
      return state.workspaces[id] || null;
    }
    load();
    return Object.freeze({
      version: '1.0.0',
      privacy: 'local-only',
      create(input) {
        const raw = input || {};
        const id = String(raw.id || '').trim();
        const name = String(raw.name || '').trim().slice(0, LIMITS.name);
        if (!validId(id) || !name) return { ok: false, code: 'WORKSPACE_ID_AND_NAME_REQUIRED' };
        if (getRecord(id)) return { ok: false, code: 'WORKSPACE_ALREADY_EXISTS' };
        if (Object.keys(state.workspaces).length >= LIMITS.workspaces) return { ok: false, code: 'WORKSPACE_LIMIT' };
        const now = Date.now();
        const next = clone(state, 1000000);
        next.workspaces[id] = { id, name, revision: 0, createdAt: now, updatedAt: now, items: {}, receipts: [] };
        try { persist(next); return { ok: true, workspace: view(next.workspaces[id]) }; }
        catch (_) { return { ok: false, code: 'WORKSPACE_STORAGE_FAILED' }; }
      },
      list() {
        return Object.keys(state.workspaces).sort().map(id => {
          const w = state.workspaces[id];
          return { id: w.id, name: w.name, revision: w.revision, itemCount: Object.keys(w.items).length, updatedAt: w.updatedAt };
        });
      },
      get(id) { return view(getRecord(id)); },
      read(id, itemKey) {
        if (!validItemKey(itemKey)) throw new TypeError('WORKSPACE_ITEM_KEY_INVALID');
        const w = getRecord(id);
        if (!w) return { ok: false, code: 'WORKSPACE_NOT_FOUND' };
        return Object.prototype.hasOwnProperty.call(w.items, itemKey)
          ? { ok: true, value: clone(w.items[itemKey].value), revision: w.revision, updatedAt: w.items[itemKey].updatedAt }
          : { ok: false, code: 'WORKSPACE_ITEM_NOT_FOUND', revision: w.revision };
      },
      snapshot(id) {
        const w = getRecord(id);
        return w ? view(w) : null;
      },
      applyAtomic(id, batch) {
        const w = getRecord(id);
        if (!w) return { ok: false, code: 'WORKSPACE_NOT_FOUND' };
        const b = batch || {};
        const operationId = String(b.operationId || '').slice(0, 128);
        if (!operationId || !Array.isArray(b.mutations) || !b.mutations.length || b.mutations.length > LIMITS.items) {
          return { ok: false, code: 'WORKSPACE_BATCH_INVALID' };
        }
        const fingerprint = hash(JSON.stringify({ expectedRevision: b.expectedRevision, mutations: b.mutations }));
        const previous = w.receipts.find(x => x.operationId === operationId);
        if (previous) return previous.fingerprint === fingerprint
          ? { ok: true, replayed: true, receipt: clone(previous) }
          : { ok: false, code: 'WORKSPACE_IDEMPOTENCY_CONFLICT' };
        if (b.expectedRevision !== w.revision) return { ok: false, code: 'WORKSPACE_REVISION_CONFLICT', currentRevision: w.revision };
        const mutations = [];
        const touched = new Set();
        for (const m of b.mutations) {
          if (!m || !['put', 'delete'].includes(m.type) || !validItemKey(m.key) || touched.has(m.key)) {
            return { ok: false, code: 'WORKSPACE_MUTATION_INVALID' };
          }
          touched.add(m.key);
          if (m.type === 'put') {
            try { mutations.push({ type: 'put', key: m.key, value: clone(m.value), updatedAt: Date.now() }); }
            catch (error) { return { ok: false, code: String(error.message || 'WORKSPACE_VALUE_INVALID') }; }
          } else mutations.push({ type: 'delete', key: m.key });
        }
        const next = clone(state, 1000000);
        const target = next.workspaces[id];
        for (const m of mutations) {
          if (m.type === 'put') target.items[m.key] = { value: m.value, updatedAt: m.updatedAt };
          else delete target.items[m.key];
        }
        if (Object.keys(target.items).length > LIMITS.items) return { ok: false, code: 'WORKSPACE_ITEM_LIMIT' };
        target.revision += 1;
        target.updatedAt = Date.now();
        const receipt = { operationId, fingerprint, revision: target.revision, mutationCount: mutations.length, committedAt: target.updatedAt };
        target.receipts = (target.receipts || []).concat([receipt]).slice(-LIMITS.receipts);
        try {
          persist(next);
          return { ok: true, replayed: false, receipt: clone(receipt) };
        } catch (_) { return { ok: false, code: 'WORKSPACE_STORAGE_FAILED' }; }
      },
      limits: LIMITS
    });
  }
  NINO.MiMWorkspace = Object.freeze({ create, key: KEY, version: '1.0.0', limits: LIMITS });
})(typeof globalThis !== 'undefined' ? globalThis : this);
