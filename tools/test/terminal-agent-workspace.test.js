'use strict';

const assert = require('assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const homeActivity = fs.readFileSync(path.join(__dirname, '..', '..', 'android', 'app', 'src', 'main', 'java', 'app', 'nino', 'HomeActivity.kt'), 'utf8');
// Renderer recovery must not recreate HomeActivity: that would kill its live Terminal Agent shell sessions.
assert(homeActivity.includes('private fun recoverHomeWebView(dead: WebView)'));
assert(homeActivity.includes('private fun disposeDeadHomeWebView(dead: WebView)'));
assert(homeActivity.includes('homeRoot?.removeView(dead)'));
assert(homeActivity.includes('dead.destroy()'));
assert(!homeActivity.includes('recreate()'));
assert(homeActivity.includes('private fun restoreTerminalSession(target: WebView)'));
assert(homeActivity.includes('activeTerminalSessionId = s.id'));
assert(homeActivity.includes('terminalSessions.containsKey(sid)'));
assert(homeActivity.includes('terminalOutput.length > 65_536'));
assert(homeActivity.includes('fun openAgent(mode: String)'));
assert(homeActivity.includes('fun termOpen()'));
assert(homeActivity.includes('fun termWrite(sid: String, data: String)'));
assert(homeActivity.includes('fun termKill(sid: String)'));
assert(homeActivity.includes('terminalSessions.values.forEach { it.kill() }'));

const script = fs.readFileSync(path.join(__dirname, '..', 'terminal-agent-workspace.sh'), 'utf8');
assert(script.includes('git -C "$WORKSPACE" worktree add -b "$branch" "$path" "$base"'));
assert(script.includes('git -C "$path" config nino.candidateBaseSha "$base"'));
assert(script.includes('git -C "$path" merge-base "$base" "$head"'));
assert(script.includes('[[ "$merge_base" == "$base" ]]'));
assert(script.includes('trusted_root="$CANDIDATES/.trusted-main-$base"'));
assert(script.includes('trusted_filter="$trusted_root/tools/script-filter.js"'));
assert(script.includes('[[ -e "$path/.git" ]] || die "candidate worktree not found: $path"'));
assert(script.includes('[[ -z "$(git -C "$trusted_root" status --porcelain)" ]] || die "trusted base worktree is modified; refusing to execute its filter"'));
assert(script.includes('--trusted-workflow-root="$trusted_root"'));
assert(script.includes('candidate scripts are not executed'));
assert(script.includes('fetch --depth=1 --no-tags origin'));
assert(!script.includes('git reset --hard'));
assert(!script.includes('git push --force'));
assert(!script.includes('git branch -D'));
assert(!script.includes('git worktree remove'));


const { createTask, evaluatePromotion, transition, MAX_REPAIR_ATTEMPTS } = require('../terminal-agent-loop-policy');
const BASE = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const DIFF = 'c'.repeat(64);
const ROLLBACK = 'd'.repeat(40);
const MERGE = 'e'.repeat(40);
const MAIN_AFTER = 'f'.repeat(40);
const commonRequired = ['provenance', 'necessity', 'static', 'file-roles', 'regression-scope', 'evidence-integrity'];
const standardRequired = [...commonRequired, 'architecture', 'capability', 'targeted-tests', 'security-scope'];
const deepRequired = [...standardRequired, 'security-deep', 'runtime-compatibility'];
const TEST_MATRIX = '7'.repeat(64);
const AUDIT_DIGEST = '8'.repeat(64);
const DIFF_REVIEW = '9'.repeat(64);
function loopTask(riskTier = 'tier1') {
  return createTask({
    taskId: 'NINO-LOOP-001',
    objective: 'Implement a bounded candidate repair cycle',
    acceptanceCriteria: ['Exact-head evidence is required', 'Promotion fails closed'],
    allowedPaths: ['tools/', 'docs/'], requiredGates: riskTier === 'tier2' || riskTier === 'tier3' ? deepRequired : standardRequired,
    baseSha: BASE, targetBranch: 'main', riskTier,
  });
}
function candidateReady(t) {
  t = transition(t, 'workspace_created', { candidateBranch: 'candidate/terminal-agent/loop-001', baseSha: BASE });
  t = transition(t, 'implementation_started');
  return transition(t, 'candidate_ready', { headSha: HEAD, diffDigest: DIFF, changedPaths: ['tools/terminal-agent-loop-policy.js'] });
}
function candidatePassed(t) {
  t = candidateReady(t);
  const gates = Object.fromEntries(t.requiredGates.map(name => [name, 'success']));
  const evidence = { headSha: HEAD, baseSha: BASE, currentMainSha: BASE, diffDigest: DIFF, gates,
    rollbackPlanSha: ROLLBACK, diffReviewDigest: DIFF_REVIEW };
  if (t.riskTier === 'tier2' || t.riskTier === 'tier3') {
    evidence.testMatrixDigest = TEST_MATRIX;
    evidence.auditRecordDigest = AUDIT_DIGEST;
  }
  return transition(t, 'candidate_checks_passed', evidence);
}
function mainProtection() {
  return { rulesetActive: true, requirePullRequest: true, requiredChecksEnforced: true,
    strictUpToDate: true, blockForcePush: true, blockDeletion: true, bypassActorCount: 0 };
}
function promotion(t, overrides = {}) {
  const evidence = { headSha: HEAD, baseSha: BASE, mainSha: BASE, diffDigest: DIFF, behindBy: 0, mergeGuardPass: true,
    gates: Object.fromEntries(t.requiredGates.map(name => [name, 'success'])),
    mainProtection: mainProtection(), rollbackPlanSha: t.rollbackPlanSha, diffReviewDigest: t.diffReviewDigest, diffReviewed: true };
  if (t.riskTier === 'tier2' || t.riskTier === 'tier3') {
    evidence.testMatrixDigest = t.testMatrixDigest;
    evidence.auditRecordDigest = t.auditRecordDigest;
  }
  return { ...evidence, ...overrides };
}
function loopPr(riskTier = 'tier1') {
  return transition(candidatePassed(loopTask(riskTier)), 'pr_opened',
    { prNumber: 42, state: 'open', draft: false, base: 'main', headSha: HEAD });
}
assert.throws(() => transition(loopTask(), 'workspace_created',
  { candidateBranch: 'candidate/x', baseSha: '9'.repeat(40) }), /base/);
assert.throws(() => transition(loopTask(), 'workspace_created',
  { candidateBranch: 'main', baseSha: BASE }), /candidate/);
assert.throws(() => transition(loopTask(), 'workspace_created',
  { candidateBranch: 'candidate/../main', baseSha: BASE }), /safe candidate/);
let scoped = transition(loopTask(), 'workspace_created', { candidateBranch: 'candidate/x', baseSha: BASE });
scoped = transition(scoped, 'implementation_started');
assert.throws(() => transition(scoped, 'candidate_ready', {
  headSha: HEAD, diffDigest: DIFF, changedPaths: ['android/app/src/main/AndroidManifest.xml'],
}), /outside the task allowedPaths/);
const candidate = candidateReady(loopTask());
assert.throws(() => transition(candidate, 'candidate_checks_passed', {
  headSha: '9'.repeat(40), baseSha: BASE, currentMainSha: BASE, diffDigest: DIFF,
  gates: { static: 'success', unit: 'success', security: 'success' },
}), /different head/);
assert.throws(() => transition(candidate, 'candidate_checks_passed', {
  headSha: HEAD, baseSha: BASE, currentMainSha: BASE, diffDigest: DIFF,
  gates: { ...Object.fromEntries(loopTask().requiredGates.map(name => [name, 'success'])), static: 'skipped' },
}), /skipped is not pass/);
const admitted = candidatePassed(loopTask());
assert.throws(() => transition(admitted, 'pr_opened',
  { prNumber: 42, state: 'open', draft: true, base: 'main', headSha: HEAD }), /non-draft/);
assert.throws(() => transition(admitted, 'pr_opened',
  { prNumber: 42, state: 'open', draft: false, base: 'other', headSha: HEAD }), /target main/);
const tier1 = loopPr();
assert.strictEqual(evaluatePromotion(tier1, promotion(tier1, { mainProtection: {} })).accepted, false);
let blocked = transition(tier1, 'pr_checks_passed', promotion(tier1, { mainProtection: {} }));
assert.strictEqual(blocked.state, 'pr_verifying');
assert(blocked.promotionBlockers.some(x => x.includes('main protection missing')));
assert.strictEqual(transition(blocked, 'pr_checks_passed', promotion(tier1)).state, 'merge_ready');
assert.strictEqual(evaluatePromotion(tier1, promotion(tier1, { behindBy: 1 })).accepted, false);
assert.strictEqual(evaluatePromotion(tier1, promotion(tier1, { mergeGuardPass: false })).accepted, false);
assert.strictEqual(evaluatePromotion(tier1, promotion(tier1, { rollbackPlanSha: null })).accepted, false);
assert.strictEqual(evaluatePromotion(tier1, promotion(tier1, { rollbackPlanSha: '9'.repeat(40) })).accepted, false);
assert.strictEqual(evaluatePromotion(tier1, promotion(tier1, { diffReviewDigest: '6'.repeat(64) })).accepted, false);
const tier2 = loopPr('tier2');
assert.strictEqual(evaluatePromotion(tier2, promotion(tier2)).accepted, true);
assert.strictEqual(evaluatePromotion(tier2, promotion(tier2, { testMatrixDigest: null })).accepted, false);
assert.strictEqual(evaluatePromotion(tier2, promotion(tier2, { auditRecordDigest: null })).accepted, false);
assert.throws(() => createTask({ ...loopTask('tier1'), requiredGates: commonRequired }), /standard admission gate set/);
assert.throws(() => createTask({ ...loopTask('tier1'), riskTier: 'tier2' }), /deep admission gate set/);
assert.throws(() => transition(loopTask('tier0'), 'workspace_created',
  { candidateBranch: 'candidate/read-only', baseSha: BASE }), /read-only/);
const tier3 = loopPr('tier3');
const ownerAuth = { taskId: tier3.taskId, headSha: HEAD, action: 'merge', expiresAt: new Date(2000).toISOString() };
assert.strictEqual(evaluatePromotion(tier3, promotion(tier3, { ownerAuthorization: ownerAuth }), 1000).accepted, true);
assert.strictEqual(evaluatePromotion(tier3, promotion(tier3, { ownerAuthorization: { ...ownerAuth, headSha: '9'.repeat(40) } }), 1000).accepted, false);
let retry = candidateReady(loopTask());
for (let i = 0; i < MAX_REPAIR_ATTEMPTS - 1; i += 1) {
  retry = transition(retry, 'checks_failed', { headSha: retry.headSha, failedGates: ['unit'], failureDigest: 'failure evidence digest ' + i });
  assert.strictEqual(retry.state, 'repairing');
  retry = transition(retry, 'implementation_started');
  retry = transition(retry, 'candidate_ready', { headSha: String(i + 1).repeat(40), diffDigest: DIFF, changedPaths: ['tools/terminal-agent-loop-policy.js'] });
}
retry = transition(retry, 'checks_failed', { headSha: retry.headSha, failedGates: ['unit'], failureDigest: 'final failure evidence digest' });
assert.strictEqual(retry.state, 'blocked');
assert.strictEqual(retry.repairAttempts, MAX_REPAIR_ATTEMPTS);
let merged = transition(tier1, 'pr_checks_passed', promotion(tier1));
assert.strictEqual(merged.state, 'merge_ready');
assert.throws(() => transition(merged, 'merge_confirmed',
  { merged: true, mainContainsMerge: false, mergeCommitSha: MERGE, mainShaAfter: MAIN_AFTER }), /ancestry/);
merged = transition(merged, 'merge_confirmed',
  { merged: true, mainContainsMerge: true, mergeCommitSha: MERGE, mainShaAfter: MAIN_AFTER });
assert.strictEqual(merged.state, 'merged');
console.log('terminal-agent-workspace + candidate-loop policy: regression assertions passed');



// Verify the real activation handler reconciles deleted game assets in both cache layers.
async function verifyServiceWorkerCachePruning() {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'service-worker.js'), 'utf8');
  const origin = 'https://nino.test/';
  class RequestStub {
    constructor(input) {
      this.url = new URL(typeof input === 'string' ? input : input.url, origin).href;
      this.method = 'GET';
    }
  }
  function makeCache(seed) {
    const entries = new Set(seed.map(item => new URL(item, origin).href));
    return {
      entries,
      async keys() { return Array.from(entries, url => ({ url })); },
      async match(input) {
        const url = new URL(typeof input === 'string' ? input : input.url, origin).href;
        return entries.has(url) ? { url } : null;
      },
      async add(request) { entries.add(request.url); },
      async delete(input) { const url = new URL(typeof input === 'string' ? input : input.url, origin).href; return entries.delete(url); }
    };
  }
  const versionedName = 'nino-v42-g1';
  const versioned = makeCache([
    './index.html',
    './games/outlaw/offline-files.json',
    './games/outlaw/current.js',
    './games/outlaw/deleted-from-repo.js',
    './games/outlaw/dynamic-save.json',
    './games/zombie-warehouse/deleted.webp',
    './games/168ro/retained-on-invalid-manifest.js'
  ]);
  const overrides = makeCache([
    './games/outlaw/current.js',
    './games/outlaw/deleted-override.js',
    './profile/user-data.json'
  ]);
  const previousManifests = new Map([
    ['/games/outlaw/offline-files.json', ['games/outlaw/current.js', 'games/outlaw/deleted-from-repo.js']],
    ['/games/zombie-warehouse/offline-files.json', ['games/zombie-warehouse/deleted.webp']]
  ]);
  class ResponseStub {
    constructor(body) { this.body = body; }
    async json() { return JSON.parse(this.body); }
  }
  const manifestCache = {
    async match(input) {
      const pathname = new URL(typeof input === 'string' ? input : input.url, origin).pathname;
      const files = previousManifests.get(pathname);
      return files ? { async json() { return files; } } : null;
    },
    async put(input, response) {
      const pathname = new URL(typeof input === 'string' ? input : input.url, origin).pathname;
      previousManifests.set(pathname, await response.json());
    }
  };
  const stores = new Map([
    [versionedName, versioned],
    ['nino-ovr', overrides],
    ['nino-game-manifests', manifestCache],
    ['nino-v41-g1', makeCache([])]
  ]);
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, makeCache([]));
      return stores.get(name);
    },
    async keys() { return Array.from(stores.keys()); },
    async delete(name) { return stores.delete(name); },
    async match(input, options) {
      const target = new URL(typeof input === 'string' ? input : input.url, origin);
      for (const cache of stores.values()) {
        if (!cache.entries) continue;
        for (const url of cache.entries) {
          const candidate = new URL(url);
          if (options && options.ignoreSearch ? candidate.pathname === target.pathname : candidate.href === target.href) {
            return { url, fromCache: true };
          }
        }
      }
      return null;
    }
  };
  const fetch = async input => {
    const pathname = new URL(typeof input === 'string' ? input : input.url, origin).pathname;
    if (pathname === '/games/outlaw/offline-files.json') {
      return { ok: true, async json() { return ['games/outlaw/current.js', 'games/outlaw/new.js']; } };
    }
    if (pathname === '/games/zombie-warehouse/offline-files.json') {
      return { ok: true, async json() { return ['games/zombie-warehouse/current.webp']; } };
    }
    if (pathname === '/games/168ro/offline-files.json') {
      return { ok: true, async json() { return ['games/168ro/../outside.js']; } };
    }
    if (pathname === '/games/outlaw/deleted-override.js') throw new Error('deleted asset returns 404');
    return { ok: false };
  };
  const listeners = Object.create(null);
  const self = {
    NINO_VERSION: 42,
    NINO_GEN: 1,
    location: { href: origin + 'service-worker.js', origin: 'https://nino.test' },
    clients: { async claim() {} },
    async skipWaiting() {},
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  vm.runInNewContext(source, {
    self, caches, fetch, URL, Request: RequestStub, Response: ResponseStub, Promise, Array, Set, Map,
    importScripts() {}, console
  }, { filename: 'service-worker.js' });
  const waits = [];
  listeners.activate({ waitUntil(promise) { waits.push(promise); } });
  await Promise.all(waits);
  const has = (cache, relative) => cache.entries.has(new URL(relative, origin).href);
  assert(!has(versioned, './games/outlaw/deleted-from-repo.js'), 'deleted game asset is removed from the active version cache');
  assert(has(overrides, './games/outlaw/deleted-override.js'),
    'stale override bytes are preserved rather than deleting possible user data');
  let staleOverrideResponse;
  listeners.fetch({
    request: { method: 'GET', url: origin + 'games/outlaw/deleted-override.js', mode: 'cors' },
    respondWith(promise) { staleOverrideResponse = promise; },
    waitUntil() {}
  });
  const staleServed = await staleOverrideResponse;
  assert.strictEqual(staleServed, null, 'deleted override is not served after a valid current manifest excludes the path');
  assert(!has(versioned, './games/zombie-warehouse/deleted.webp'), 'deleted assets are pruned for every valid game manifest');
  assert(has(versioned, './games/outlaw/dynamic-save.json'),
    'cache entries absent from the previous manifest are preserved as possible user data');
  assert(has(versioned, './games/outlaw/current.js') && has(versioned, './games/outlaw/new.js'),
    'current and newly listed game assets are retained or precached');
  assert(has(versioned, './index.html') && has(overrides, './profile/user-data.json'),
    'unrelated application and user cache entries are preserved');
  assert(has(versioned, './games/168ro/retained-on-invalid-manifest.js'),
    'invalid manifests fail closed without pruning their game cache');
  assert(!stores.has('nino-v41-g1'), 'activation still retires the previous versioned cache');
}
verifyServiceWorkerCachePruning()
  .then(() => console.log('service-worker deleted-game cache reconciliation: PASS'))
  .catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
