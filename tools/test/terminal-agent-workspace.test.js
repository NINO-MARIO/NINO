'use strict';

require('../task-envelope.test.js');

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


// Orchestrator resume must preserve its in-memory checkpoint instead of reinitializing the task.
const orchestrator = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'orchestrator-tools.js'), 'utf8');
assert(orchestrator.includes('async function orchestratorRun(userText, runOptions)'));
assert(orchestrator.includes('const isResume = !!(runOptions && runOptions.resume)'));
assert(orchestrator.includes('if (!isResume) {'));
assert(orchestrator.includes('const stepOffset = isResume ? Math.max(0, Number(orchestratorState.step) || 0) : 0;'));
assert(orchestrator.includes('for (let step = stepOffset + 1;; step++)'));
assert(orchestrator.includes('orchestratorRun(originalTask + ') && orchestrator.includes('[ANSWER]') && orchestrator.includes('String(userReply || '), 'paused answers resume the original task without resetting the checkpoint');
assert(orchestrator.includes('if (!orchestratorState.paused || !orchestratorState.pendingUserText)'));
assert(orchestrator.includes('orchestratorState.pendingQuestion = String(call.args?.question || result.question || \'รอคำตอบ\')'), 'interactive pause question is durable across restart');
assert(orchestrator.includes('orchestratorState.resumeOnBoot = true'));
assert(orchestrator.includes('async function resumeOrchestratorFromCheckpoint()'));
assert(orchestrator.includes('orchestratorState.done || orchestratorState.paused || orchestratorState.pendingQuestion'));
assert(orchestrator.includes('orchestratorRun(taskText, { resume: true, sessionRecovery: true })'));
const writeAheadAt = orchestrator.indexOf('orchestratorState.inFlightTool = {');
const checkpointAt = orchestrator.indexOf('const checkpointSaved = await persistSession();', writeAheadAt);
const dispatchAt = orchestrator.indexOf('const result = await dispatchTool(call);', checkpointAt);
assert(writeAheadAt >= 0 && checkpointAt > writeAheadAt && dispatchAt > checkpointAt,
  'tool intent must be persisted before dispatch');
assert(orchestrator.includes('pre-dispatch checkpoint failed'));

// Exercise the resume functions with controlled dependencies, not only source-text assertions.
async function verifyOrchestratorResumeBehavior() {
  const start = orchestrator.indexOf('async function resumeOrchestrator(userReply)');
  const marker = orchestrator.indexOf('// Resume an interrupted task', start);
  const close = orchestrator.lastIndexOf('}', marker);
  assert(start >= 0 && marker > start && close > start, 'resumeOrchestrator must be extractable');
  const resumeSource = orchestrator.slice(start, close + 1);
  const state = {
    paused: true, pendingUserText: 'original creator task', pendingQuestion: 'confirm?', history: [],
    resumeOnBoot: false, recoveryRequired: true, step: 7
  };
  let runArgs = null;
  let writes = 0;
  const resume = vm.runInNewContext('(' + resumeSource + ')', {
    orchestratorState: state,
    persistSession: async () => { writes += 1; return true; },
    orchestratorRun: async (text, options) => { runArgs = { text, options }; return { done: true }; }
  });
  const result = await resume('yes');
  assert(result.done && runArgs.options.resume === true, 'paused task resumes through the existing orchestrator resume path');
  assert(runArgs.text.includes('original creator task') && runArgs.text.includes('[ANSWER]') && runArgs.text.includes('yes'),
    'resume retains the original creator task and appends the user answer');
  assert.strictEqual(state.step, 7, 'resume does not reset the saved step');
  assert.strictEqual(state.history[0].content, 'yes', 'user answer is retained in the task history');
  assert.strictEqual(state.pendingUserText, '', 'completed resume clears the pending task');
  assert.strictEqual(state.recoveryRequired, false, 'confirmed recovery clears the recovery-required marker');
  assert.strictEqual(writes, 2, 'answer and final continuation state are both checkpointed');

  const pausedState = { paused: true, pendingUserText: 'task two', pendingQuestion: 'next?', history: [], resumeOnBoot: false };
  const pausedResume = vm.runInNewContext('(' + resumeSource + ')', {
    orchestratorState: pausedState, persistSession: async () => true,
    orchestratorRun: async () => ({ paused: true })
  });
  const pausedResult = await pausedResume('answer');
  assert(pausedResult.paused && pausedState.pendingUserText === 'task two' && pausedState.resumeOnBoot === false,
    'a second interactive pause remains paused and keeps the original task');

  const noPendingState = { paused: false, pendingUserText: '', history: [] };
  let called = false;
  const noPending = vm.runInNewContext('(' + resumeSource + ')', {
    orchestratorState: noPendingState, persistSession: async () => true,
    orchestratorRun: async () => { called = true; }
  });
  assert.strictEqual((await noPending('x')).done, true);
  assert.strictEqual(called, false, 'resume without a pending task does not start work');

  const autoStart = orchestrator.indexOf('async function resumeOrchestratorFromCheckpoint()');
  const autoSource = orchestrator.slice(autoStart).trim();
  assert(autoStart >= 0 && autoSource.endsWith('}'), 'automatic checkpoint resume must be extractable');
  const autoState = { resumeOnBoot: true, done: false, paused: false, pendingQuestion: null, pendingUserText: 'resume me', resumeInProgress: false };
  let autoArgs = null, autoWrites = 0;
  const autoResume = vm.runInNewContext('(' + autoSource + ')', {
    orchestratorState: autoState,
    orchestratorRun: async (text, options) => { autoArgs = { text, options }; return { done: true }; },
    persistSession: async () => { autoWrites += 1; return true; }
  });
  const autoResult = await autoResume();
  assert(autoResult.resumed && autoArgs.text === 'resume me' && autoArgs.options.sessionRecovery === true,
    'startup recovery resumes the saved task through the same orchestrator');
  assert(autoState.pendingUserText === '' && autoState.resumeOnBoot === false && autoWrites === 1,
    'successful startup recovery clears and persists the checkpoint');
}
verifyOrchestratorResumeBehavior()
  .then(() => console.log('orchestrator resume behavior: regression assertions passed'))
  .catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });

const sessionSource = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'modes-session.js'), 'utf8');
assert(sessionSource.includes('function snapshotOrchestratorCheckpoint()'));
assert(sessionSource.includes('orchestrator: snapshotOrchestratorCheckpoint()'));
assert(sessionSource.includes('snap.orchestrator.schemaVersion === 1'));
assert(sessionSource.includes('pendingUserText: typeof cp.pendingUserText'));
assert(sessionSource.includes('resumeOnBoot: cp.resumeOnBoot === true'));
assert(sessionSource.includes('resumeOrchestratorFromCheckpoint().catch'));
assert(sessionSource.includes('inFlightTool: orchestratorState.inFlightTool || null'));
assert(sessionSource.includes('recoveryRequired: cp.recoveryRequired === true'));
assert(sessionSource.includes('execution outcome unknown; reconcile external state before retrying'));
assert(sessionSource.includes('Never replay it automatically') || sessionSource.includes('Never replay'));
const recoveryStart = sessionSource.indexOf('function buildInterruptedToolRecovery(');
const recoveryEnd = sessionSource.indexOf('\n}\n', recoveryStart) + 2;
assert(recoveryStart >= 0 && recoveryEnd > recoveryStart, 'recovery helper must be extractable');
const buildRecovery = vm.runInNewContext('(' + sessionSource.slice(recoveryStart, recoveryEnd) + ')');
assert.strictEqual(buildRecovery(null), null);
const recoveredTool = buildRecovery({ step: 7, name: 'gh_commit', args: { message: 'commit safely' } });
assert.strictEqual(recoveredTool.historyEntry.call.name, 'gh_commit');
assert.strictEqual(recoveredTool.historyEntry.call.args.message, 'commit safely');
assert.strictEqual(recoveredTool.historyEntry.toolResult.ok, false);
assert(recoveredTool.question.includes('gh_commit'));
assert(recoveredTool.question.includes('ไม่รันคำสั่งซ้ำเอง'));
assert(sessionSource.includes('return true;') && sessionSource.includes('return false;'));
assert(sessionSource.includes('function scrubSessionCheckpoint(value, depth = 0)'));
assert(sessionSource.includes('[REDACTED TOKEN]'));

const scrubStart = sessionSource.indexOf('function scrubSessionCheckpoint(');
const scrubEnd = sessionSource.indexOf('\n}\n', scrubStart) + 2;
assert(scrubStart >= 0 && scrubEnd > scrubStart, 'checkpoint scrubber must be extractable');
const scrubCheckpoint = vm.runInNewContext('(' + sessionSource.slice(scrubStart, scrubEnd) + ')');
const scrubbed = scrubCheckpoint({
  note: 'token ghp_' + 'a'.repeat(36) + ' and key AIza' + 'b'.repeat(36) + ' plus Bearer ' + 'c'.repeat(32),
  nested: { apiKey: 'must not persist', harmless: 'ok' },
  privateKey: 'must not persist'
});
assert(!/ghp_[a]{36}/.test(scrubbed.note), 'GitHub tokens are redacted from persisted values');
assert(!/AIza[b]{36}/.test(scrubbed.note), 'Google API keys are redacted from persisted values');
assert(!/Bearer c{32}/.test(scrubbed.note), 'Bearer credentials are redacted from persisted values');
assert(!Object.prototype.hasOwnProperty.call(scrubbed.nested, 'apiKey') &&
  !Object.prototype.hasOwnProperty.call(scrubbed, 'privateKey'), 'secret-bearing property names are omitted');
const pem = '-----BEGIN PRIVATE KEY-----\n' + 'd'.repeat(48) + '\n-----END PRIVATE KEY-----';
assert(scrubCheckpoint(pem).includes('[REDACTED PRIVATE KEY]'), 'multiline private keys are redacted');
assert.strictEqual(scrubbed.nested.harmless, 'ok', 'non-secret checkpoint fields survive redaction');
assert.deepStrictEqual(Array.from(scrubCheckpoint({ events: Array.from({ length: 25 }, (_, i) => i) }).events), Array.from({ length: 20 }, (_, i) => i + 5),
  'checkpoint arrays retain only the bounded recent tail');
assert.strictEqual(scrubCheckpoint({ a: { b: { c: { d: { e: { f: 'too deep' } } } } } }).a.b.c.d.e.f, null,
  'checkpoint recursion is depth-bounded');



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



// Trusted current-main evidence for code/roleplay session snapshot persistence.
async function verifySessionSnapshotPersistence() {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'modes-session.js'), 'utf8');
  const start = source.indexOf('async function persistSession()');
  const end = source.indexOf('\nasync function restoreSession()', start);
  assert(start >= 0 && end > start, 'persistSession function must be present and extractable');
  const calls = [];
  let saved = null;
  let chatSaved = false;
  const context = {
    session: { files: { newFile: 'new content' }, currentFile: 'newFile', messages: [] },
    currentCharacter: { id: 'nino-default' },
    snapMem(memory) { return { facts: [{ id: 'fact-1' }], events: [], summaries: [], tags: {} }; },
    snapshotOrchestratorCheckpoint() { return { schemaVersion: 1 }; },
    SPACES: {
      code: { memory: {}, vector: { async save(id) { calls.push('code.vector:' + id); } }, episodic: { async save(id) { calls.push('code.episodic:' + id); } } },
      roleplay: { memory: {}, vector: { async save(id) { calls.push('roleplay.vector:' + id); } }, episodic: { async save(id) { calls.push('roleplay.episodic:' + id); } } }
    },
    DB: {
      async get(store, id) { return { files: { existingFile: 'existing content' } }; },
      async put(store, snapshot) { saved = snapshot; }
    },
    navigator: {},
    async saveChatForCharacter(id, messages) { chatSaved = id === 'nino-default' && messages.length === 0; },
    Date, Map
  };
  const persistSession = vm.runInNewContext('(' + source.slice(start, end).trim() + ')', context);
  await persistSession();
  assert(saved && saved.id === 'default', 'session snapshot is written to the default session record');
  assert(saved.files.existingFile === 'existing content' && saved.files.newFile === 'new content',
    'session snapshot preserves existing files and merges current files');
  assert(saved.currentFile === 'newFile', 'session snapshot preserves the active file');
  assert(saved.memory.facts.length === 1 && saved.memoryRoleplay.facts.length === 1,
    'session persistence stores code and roleplay memory separately');
  assert(calls.includes('code.vector:default') && calls.includes('code.episodic:default') &&
    calls.includes('roleplay.vector:roleplay') && calls.includes('roleplay.episodic:roleplay'),
    'session persistence saves both code and roleplay vector stores');
  assert(chatSaved, 'session persistence saves the active character chat');
}
verifySessionSnapshotPersistence()
  .then(() => console.log('session snapshot persistence: regression assertions passed'))
  .catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
