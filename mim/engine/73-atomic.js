/* MiM | 73-atomic
 * Staged, idempotent transactions over one MiM Workspace record.
 * Atomicity applies only to the workspace's single storage record; external effects
 * require separate compensation and are deliberately outside this coordinator.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || !NINO.MiMWorkspace) return;
  if (NINO.MiMAtomic) return;

  function create(options) {
    const opts = options || {};
    const workspace = opts.workspace;
    if (!workspace || typeof workspace.snapshot !== 'function' || typeof workspace.applyAtomic !== 'function') {
      throw new TypeError('ATOMIC_WORKSPACE_REQUIRED');
    }
    const maxMutations = Math.max(1, Math.min(100, Number(opts.maxMutations) || 40));
    const transactions = new Map();
    function clone(value) { return JSON.parse(JSON.stringify(value)); }
    function begin(input) {
      const raw = input || {};
      const workspaceId = String(raw.workspaceId || '');
      const operationId = String(raw.operationId || '');
      if (!/^[a-z0-9][a-z0-9._:-]{0,127}$/i.test(operationId)) return { ok: false, code: 'ATOMIC_OPERATION_ID_INVALID' };
      const snapshot = workspace.snapshot(workspaceId);
      if (!snapshot) return { ok: false, code: 'WORKSPACE_NOT_FOUND' };
      const prior = transactions.get(operationId);
      if (prior) {
        if (prior.workspaceId !== workspaceId) return { ok: false, code: 'ATOMIC_OPERATION_ID_CONFLICT' };
        return { ok: true, transaction: prior.publicState() };
      }
      // Recover committed idempotency receipts after the coordinator itself is recreated.
      const committedReceipt = Array.isArray(snapshot.receipts)
        ? snapshot.receipts.find(x => x && x.operationId === operationId)
        : null;
      if (committedReceipt) {
        const restored = {
          operationId, workspaceId, baseRevision: snapshot.revision, mutations: [],
          status: 'committed', receipt: clone(committedReceipt),
          publicState() { return { operationId, workspaceId, baseRevision: this.baseRevision, mutationCount: this.mutations.length, status: this.status }; }
        };
        transactions.set(operationId, restored);
        return { ok: true, replayed: true, transaction: restored.publicState() };
      }
      const tx = {
        operationId, workspaceId, baseRevision: snapshot.revision, mutations: [], status: 'staging',
        publicState() { return { operationId, workspaceId, baseRevision: this.baseRevision, mutationCount: this.mutations.length, status: this.status }; }
      };
      transactions.set(operationId, tx);
      return { ok: true, transaction: tx.publicState() };
    }
    function stage(operationId, mutation) {
      const tx = transactions.get(String(operationId || ''));
      if (!tx) return { ok: false, code: 'ATOMIC_TRANSACTION_NOT_FOUND' };
      if (tx.status !== 'staging') return { ok: false, code: 'ATOMIC_TRANSACTION_NOT_STAGING' };
      if (tx.mutations.length >= maxMutations) return { ok: false, code: 'ATOMIC_MUTATION_LIMIT' };
      const m = mutation || {};
      if (!['put', 'delete'].includes(m.type) || typeof m.key !== 'string') return { ok: false, code: 'ATOMIC_MUTATION_INVALID' };
      if (tx.mutations.some(x => x.key === m.key)) return { ok: false, code: 'ATOMIC_DUPLICATE_KEY' };
      try {
        const safe = m.type === 'put' ? { type: 'put', key: m.key, value: clone(m.value) } : { type: 'delete', key: m.key };
        tx.mutations.push(safe);
        return { ok: true, mutationCount: tx.mutations.length };
      } catch (error) { return { ok: false, code: String(error.message || 'ATOMIC_VALUE_INVALID') }; }
    }
    function preview(operationId) {
      const tx = transactions.get(String(operationId || ''));
      if (!tx) return { ok: false, code: 'ATOMIC_TRANSACTION_NOT_FOUND' };
      return { ok: true, transaction: tx.publicState(), mutations: clone(tx.mutations) };
    }
    function commit(operationId) {
      const tx = transactions.get(String(operationId || ''));
      if (!tx) return { ok: false, code: 'ATOMIC_TRANSACTION_NOT_FOUND' };
      if (tx.status === 'committed') return { ok: true, replayed: true, receipt: clone(tx.receipt) };
      if (tx.status !== 'staging' || !tx.mutations.length) return { ok: false, code: 'ATOMIC_TRANSACTION_NOT_COMMITTABLE' };
      const result = workspace.applyAtomic(tx.workspaceId, {
        operationId: tx.operationId, expectedRevision: tx.baseRevision, mutations: clone(tx.mutations)
      });
      if (!result.ok) return result;
      tx.status = 'committed';
      tx.receipt = result.receipt;
      return { ok: true, replayed: !!result.replayed, receipt: clone(result.receipt) };
    }
    function abort(operationId, reason) {
      const tx = transactions.get(String(operationId || ''));
      if (!tx) return { ok: false, code: 'ATOMIC_TRANSACTION_NOT_FOUND' };
      if (tx.status === 'committed') return { ok: false, code: 'ATOMIC_ALREADY_COMMITTED' };
      if (tx.status === 'aborted') return { ok: true, replayed: true };
      tx.status = 'aborted';
      tx.mutations = [];
      tx.reason = String(reason || 'aborted').slice(0, 120);
      return { ok: true, status: tx.status };
    }
    return Object.freeze({ begin, stage, preview, commit, abort, version: '1.0.0', semantics: 'single-workspace-record' });
  }
  NINO.MiMAtomic = Object.freeze({ create, version: '1.0.0' });
})(typeof globalThis !== 'undefined' ? globalThis : this);
