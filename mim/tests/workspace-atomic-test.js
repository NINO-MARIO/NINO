'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map(x => x[1].replace(/^\.\//, ''));
const workspaceAt = scripts.indexOf('mim/engine/72-workspace.js');
const atomicAt = scripts.indexOf('mim/engine/73-atomic.js');
const mimAt = scripts.indexOf('mim/mim.js');
assert.ok(workspaceAt >= 0 && atomicAt > workspaceAt && mimAt > atomicAt, 'Workspace and Atomic must load in dependency order before MiM UI');

const data = new Map();
const storage = {
  getItem: key => data.has(key) ? data.get(key) : null,
  setItem: (key, value) => data.set(key, String(value)),
  removeItem: key => data.delete(key)
};
const ctx = { console, Date, Map, Set, Object, Array, Number, String, TypeError, Error, JSON, Math, localStorage: storage };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of ['mim/engine/72-workspace.js', 'mim/engine/73-atomic.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
const workspace = ctx.NINO.MiMWorkspace.create({ storage });
const atomic = ctx.NINO.MiMAtomic.create({ workspace });
assert.strictEqual(workspace.create({ id: 'project-alpha', name: 'Project Alpha' }).ok, true);

const begun = atomic.begin({ workspaceId: 'project-alpha', operationId: 'op-001' });
assert.strictEqual(begun.ok, true);
assert.strictEqual(atomic.stage('op-001', { type: 'put', key: 'task/state', value: { status: 'ready' } }).ok, true);
assert.strictEqual(atomic.stage('op-001', { type: 'put', key: 'task/result', value: { verified: true } }).ok, true);
assert.strictEqual(atomic.preview('op-001').mutations.length, 2);
const committed = atomic.commit('op-001');
assert.strictEqual(committed.ok, true);
assert.strictEqual(workspace.read('project-alpha', 'task/state').value.status, 'ready');
assert.strictEqual(workspace.read('project-alpha', 'task/result').value.verified, true);
assert.strictEqual(atomic.commit('op-001').replayed, true, 'repeat commit must be idempotent');
const reopenedWorkspace = ctx.NINO.MiMWorkspace.create({ storage });
assert.strictEqual(reopenedWorkspace.read('project-alpha', 'task/state').value.status, 'ready', 'committed workspace data must survive store recreation');
const restartedAtomic = ctx.NINO.MiMAtomic.create({ workspace: reopenedWorkspace });
const recovered = restartedAtomic.begin({ workspaceId: 'project-alpha', operationId: 'op-001' });
assert.strictEqual(recovered.ok, true);
assert.strictEqual(recovered.replayed, true, 'committed operation receipt must recover after coordinator restart');
assert.strictEqual(restartedAtomic.commit('op-001').replayed, true);

assert.strictEqual(atomic.begin({ workspaceId: 'project-alpha', operationId: 'op-002' }).ok, true);
assert.strictEqual(atomic.stage('op-002', { type: 'put', key: 'task/state', value: { status: 'stale' } }).ok, true);
assert.strictEqual(workspace.applyAtomic('project-alpha', {
  operationId: 'external-update', expectedRevision: 1,
  mutations: [{ type: 'put', key: 'other/key', value: true }]
}).ok, true);
assert.strictEqual(atomic.commit('op-002').code, 'WORKSPACE_REVISION_CONFLICT', 'stale snapshot must not overwrite newer state');
assert.strictEqual(workspace.read('project-alpha', 'task/state').value.status, 'ready');

assert.strictEqual(atomic.begin({ workspaceId: 'project-alpha', operationId: 'op-003' }).ok, true);
assert.strictEqual(atomic.stage('op-003', { type: 'put', key: 'discard/me', value: 1 }).ok, true);
assert.strictEqual(atomic.abort('op-003', 'owner-cancel').ok, true);
assert.strictEqual(atomic.commit('op-003').code, 'ATOMIC_TRANSACTION_NOT_COMMITTABLE');
assert.strictEqual(workspace.read('project-alpha', 'discard/me').ok, false);

assert.strictEqual(atomic.begin({ workspaceId: 'project-alpha', operationId: 'op-004' }).ok, true);
assert.strictEqual(atomic.stage('op-004', { type: 'put', key: 'same/key', value: 1 }).ok, true);
assert.strictEqual(atomic.stage('op-004', { type: 'delete', key: 'same/key' }).code, 'ATOMIC_DUPLICATE_KEY');
console.log('MiM Workspace + Atomic: load order, isolation, staged commit, idempotency, revision conflict and abort passed.');
