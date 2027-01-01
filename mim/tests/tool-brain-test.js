// NINO | Tool Brain v1 contract tests (offline; proposal-only; no tool execution)
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..', '..');
const ctx = { console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array, Number, String, TypeError, Error };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const file of [
  'mim/engine/00-core.js',
  'mim/engine/02-brain-registry.js',
  'mim/engine/64-brain-router.js',
  'mim/engine/65-model-room.js',
  'mim/engine/66-multi-brain-pipeline.js',
  'mim/engine/67-tool-brain.js'
]) vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });

const N = ctx.NINO;
const R = N.BrainRegistry;
async function assess(toolName, args, extra) {
  return R.invoke('tool.brain', {
    requestId: 'tool-test-' + toolName,
    task: 'tool.plan',
    input: Object.assign({ toolName, args: args || {} }, extra || {}),
    policy: { network: 'local-only' }
  });
}

async function main() {
  assert.ok(N.ToolBrain, 'Tool Brain metadata is exposed');
  assert.strictEqual(N.ToolBrain.mode, 'proposal-only');
  assert.strictEqual(N.ToolBrain.executionAuthority, false);
  const descriptor = R.get('tool.brain');
  assert.strictEqual(descriptor.kind, 'validator');
  assert.strictEqual(descriptor.privacy, 'local-only');
  assert.deepStrictEqual(Array.from(descriptor.capabilities), ['tool.plan']);
  assert.strictEqual(descriptor.run, undefined, 'registry exposes no implementation function');

  // Catalog coverage is checked against the actual existing GitHub Agent tool table.
  // This reads the reserved Agent file only; it does not modify or execute it.
  const toolBrainSource = fs.readFileSync(path.join(ROOT, 'mim/engine/67-tool-brain.js'), 'utf8');
  const githubAgentSource = fs.readFileSync(path.join(ROOT, 'github-agent.js'), 'utf8');
  const orchestratorToolsSource = fs.readFileSync(path.join(ROOT, 'js/orchestrator-tools.js'), 'utf8');
  const orchestratorCoreSource = fs.readFileSync(path.join(ROOT, 'js/orchestrator-core.js'), 'utf8');
  const modesSessionSource = fs.readFileSync(path.join(ROOT, 'js/modes-session.js'), 'utf8');
  const codeFastSource = fs.readFileSync(path.join(ROOT, 'js/code-fast.js'), 'utf8');
  const ninoSysSource = fs.readFileSync(path.join(ROOT, 'js/nino-sys.js'), 'utf8');
  const connectorSource = fs.readFileSync(path.join(ROOT, 'js/connector.js'), 'utf8');
  const delegateSource = fs.readFileSync(path.join(ROOT, 'js/delegate.js'), 'utf8');
  const researchSource = fs.readFileSync(path.join(ROOT, 'js/research.js'), 'utf8');
  const libHealthSource = fs.readFileSync(path.join(ROOT, 'js/lib-health.js'), 'utf8');
  const promptCacheSource = fs.readFileSync(path.join(ROOT, 'js/prompt-cache.js'), 'utf8');
  const webSearchSource = fs.readFileSync(path.join(ROOT, 'js/web-search.js'), 'utf8');
  const knowledgeToolsSource = fs.readFileSync(path.join(ROOT, 'js/knowledge-tools.js'), 'utf8');
  const promptToolNamesMatch = orchestratorCoreSource.match(/const toolNames = '([^']+)'/);
  const commonToolsMatch = modesSessionSource.match(/const COMMON_TOOLS = \/\^\(([^)]+)\)\$\//);
  const commonDispatchMatch = modesSessionSource.match(/async function dispatchCommon\(call\) \{([\s\S]*?)\n\}\n\nasync function runRpToolCall/);
  const codeFastDispatchMatch = codeFastSource.match(/var dt=window\.dispatchTool;window\.dispatchTool=async function\(call\)\{([\s\S]*?)var r=await dt\.apply/);
  const nativeToolsMatch = ninoSysSource.match(/var TOOLS = \/\^\(([^)]+)\)\$\//);
  const nativeDispatchMatch = ninoSysSource.match(/async function dispatch\(call\) \{([\s\S]*?)\n  \}/);
  const catalogBlock = toolBrainSource.match(/const CATALOG = Object\.freeze\(\{([\s\S]*?)\n  \}\);/);
  assert.ok(catalogBlock, 'Tool Brain catalog block exists');
  const catalogNames = new Set(Array.from(catalogBlock[1].matchAll(/^\s*([a-z][a-z0-9_]*): meta\(/gm), m => m[1]));
  const agentToolNames = new Set(Array.from(githubAgentSource.matchAll(/\bT\.(gh_[a-z_]+)\s*=/g), m => m[1]));
  const directDispatchNames = new Set(Array.from(orchestratorToolsSource.matchAll(/\bcall\.name\s*===\s*['\"]([a-z][a-z0-9_]*)['\"]/g), m => m[1]));
  const orchestratorSpecialNames = new Set(Array.from(orchestratorCoreSource.matchAll(/\bcall\.name\s*===\s*['\"](gh_[a-z_]+)['\"]/g), m => m[1]));
  assert.ok(promptToolNamesMatch, 'orchestrator prompt tool list exists');
  const promptToolNames = new Set(Array.from(promptToolNamesMatch[1].matchAll(/\"([a-z][a-z0-9_]*)\"/g), m => m[1]));
  for (const name of agentToolNames) assert.ok(catalogNames.has(name), 'existing GitHub Agent tool must be risk-classified: ' + name);
  for (const name of directDispatchNames) assert.ok(catalogNames.has(name), 'existing direct orchestrator tool must be risk-classified: ' + name);
  for (const name of orchestratorSpecialNames) assert.ok(catalogNames.has(name), 'existing orchestrator special-case tool must be risk-classified: ' + name);
  for (const name of promptToolNames) assert.ok(catalogNames.has(name), 'existing prompt-declared tool must be risk-classified: ' + name);
  assert.ok(catalogNames.has('gh_mkdir'), 'orchestrator special-case gh_mkdir must be risk-classified');

  // Discover the complete common-tool surface from its live allowlist and handler,
  // then require every handler to have a Tool Brain descriptor.
  assert.ok(commonToolsMatch, 'existing COMMON_TOOLS allowlist exists');
  assert.ok(commonDispatchMatch, 'existing dispatchCommon implementation exists');
  const commonToolNames = new Set(commonToolsMatch[1].split('|'));
  const commonHandlerNames = new Set(Array.from(commonDispatchMatch[1].matchAll(/\bif\s*\(n\s*===\s*['\"]([a-z][a-z0-9_]*)['\"]\)/g), m => m[1]));
  assert.deepStrictEqual(Array.from(commonToolNames).sort(), Array.from(commonHandlerNames).sort(),
    'COMMON_TOOLS allowlist and dispatchCommon handlers must stay in sync');
  for (const name of commonToolNames) assert.ok(catalogNames.has(name), 'existing common-session tool must be risk-classified: ' + name);

  // Discover extension tools from the actual dispatch wrappers instead of relying on docs.
  assert.ok(codeFastDispatchMatch, 'existing code-fast dispatcher wrapper exists');
  assert.ok(nativeToolsMatch && nativeDispatchMatch, 'existing native-system tool allowlist and dispatcher exist');
  const codeFastToolNames = new Set(Array.from(codeFastDispatchMatch[1].matchAll(/\bn\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]));
  const nativeToolNames = new Set(nativeToolsMatch[1].split('|'));
  const nativeHandlerNames = new Set(Array.from(nativeDispatchMatch[1].matchAll(/\bn\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]));
  assert.deepStrictEqual(Array.from(nativeToolNames).sort(), Array.from(nativeHandlerNames).sort(),
    'native-system tool allowlist and handlers must stay in sync');
  const extensionToolNames = new Set([
    ...codeFastToolNames,
    ...nativeToolNames,
    ...Array.from(connectorSource.matchAll(/\bn\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]),
    ...Array.from(delegateSource.matchAll(/call\s*&&\s*call\.name\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]),
    ...Array.from(researchSource.matchAll(/call\s*&&\s*call\.name\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]),
    ...Array.from(libHealthSource.matchAll(/c\s*&&\s*c\.name\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]),
    ...Array.from(promptCacheSource.matchAll(/c\s*&&\s*c\.name\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]),
    ...Array.from(webSearchSource.matchAll(/call\s*&&\s*call\.name\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1]),
    ...Array.from(knowledgeToolsSource.matchAll(/\bn\s*===\s*['"]([a-z][a-z0-9_]*)['"]/g), m => m[1])
  ]);
  for (const name of extensionToolNames) assert.ok(catalogNames.has(name), 'existing extension tool must be risk-classified: ' + name);

  const extensionRiskExpectations = {
    outline: ['T0', 'local-read', false, false, false],
    read_range: ['T0', 'local-read', false, false, false],
    grep_files: ['T0', 'local-read', false, false, false],
    progress_check: ['T0', 'local-read', false, false, false],
    edit: ['T2', 'local-write', true, true, false],
    edit_batch: ['T2', 'local-write', true, true, false],
    undo: ['T2', 'local-write', true, true, false],
    multi: ['T3', 'tool-orchestration', true, true, true],
    now: ['T2', 'local-log-write', true, true, false],
    delegate: ['T2', 'external-delegation', true, true, true],
    research: ['T2', 'research-write', true, true, true],
    app_status: ['T2', 'network-read', true, false, true],
    app_versions: ['T2', 'network-read', true, false, true],
    app_build: ['T3', 'system-build', true, true, true],
    app_rollback: ['T3', 'system-rollback', true, true, true],
    app_logs: ['T2', 'sensitive-local-read', true, false, false],
    app_diag: ['T0', 'local-read', false, false, false],
    term_exec: ['T3', 'arbitrary-shell', true, true, true],
    godview_snap: ['T2', 'screenshot-capture', true, true, false],
    godview_compare: ['T2', 'sensitive-local-read', true, false, false],
    godview_dom: ['T2', 'sensitive-local-read', true, false, false],
    godview_list: ['T0', 'local-read', false, false, false],
    lib_health: ['T0', 'local-read', false, false, false],
    cache_report: ['T0', 'local-read', false, false, false],
    web_search: ['T2', 'network-read', true, false, true],
    knowledge_read: ['T0', 'local-read', false, false, false],
    knowledge_search: ['T0', 'local-read', false, false, false],
    knowledge_write: ['T2', 'local-write', true, true, false]
  };
  assert.deepStrictEqual(Array.from(extensionToolNames).sort(), Object.keys(extensionRiskExpectations).sort(),
    'extension dispatcher inventory and risk expectations must stay in sync');
  for (const [name, expected] of Object.entries(extensionRiskExpectations)) {
    const result = await assess(name, {});
    assert.strictEqual(result.value.riskTier, expected[0], name + ' risk tier');
    assert.strictEqual(result.value.category, expected[1], name + ' category');
    assert.strictEqual(result.value.approvalRequired, expected[2], name + ' approval requirement');
    assert.strictEqual(result.value.mutatesState, expected[3], name + ' state mutation');
    assert.strictEqual(result.value.networkAccess, expected[4], name + ' network access');
    assert.strictEqual(result.value.decision, expected[2] ? 'require_owner_approval' : 'propose_read_only', name + ' decision');
    assert.strictEqual(result.value.executionAuthority, false, name + ' remains proposal-only');
  }


  const commonRiskExpectations = {
    wallet: ['T0', 'local-read', false, false, false],
    budget_check: ['T0', 'local-read', false, false, false],
    skill_load: ['T0', 'local-read', false, false, false],
    recall: ['T0', 'local-read', false, false, false],
    journal_note: ['T2', 'local-write', true, true, false],
    skill_save: ['T2', 'local-write', true, true, false],
    skill_pull: ['T2', 'local-write', true, true, true],
    skill_sync: ['T2', 'repository-write', true, true, true],
    plan_table: ['T2', 'local-write', true, true, false],
    remember: ['T2', 'local-write', true, true, false],
    switch_mode: ['T3', 'autonomous-orchestration', true, true, true]
  };
  for (const [name, expected] of Object.entries(commonRiskExpectations)) {
    const result = await assess(name, {});
    assert.strictEqual(result.value.riskTier, expected[0], name + ' risk tier');
    assert.strictEqual(result.value.category, expected[1], name + ' category');
    assert.strictEqual(result.value.approvalRequired, expected[2], name + ' approval requirement');
    assert.strictEqual(result.value.mutatesState, expected[3], name + ' state mutation');
    assert.strictEqual(result.value.networkAccess, expected[4], name + ' network access');
    assert.strictEqual(result.value.decision, expected[2] ? 'require_owner_approval' : 'propose_read_only', name + ' decision');
    assert.strictEqual(result.value.executionAuthority, false, name + ' remains proposal-only');
  }

  const read = await assess('gh_read', { path: 'README.md' });
  assert.strictEqual(read.status, 'ok');
  assert.strictEqual(read.value.decision, 'propose_read_only');
  assert.strictEqual(read.value.riskTier, 'T0');
  assert.strictEqual(read.value.approvalRequired, false);
  assert.strictEqual(read.value.executionMode, 'proposal-only');
  assert.strictEqual(read.value.executionAuthority, false);
  assert.strictEqual(read.value.trustedGateRequired, true);

  for (const name of ['gh_multi_read', 'gh_read_func', 'gh_diagnose']) {
    const result = await assess(name, { path: 'README.md' });
    assert.strictEqual(result.value.decision, 'propose_read_only', name + ' is read-only');
    assert.strictEqual(result.value.riskTier, 'T0', name + ' must be T0');
    assert.strictEqual(result.value.mutatesState, false);
    assert.strictEqual(result.value.networkAccess, true, name + ' reads GitHub remotely and must disclose network access');
  }

  const stage = await assess('gh_push', { path: 'README.md' });
  assert.strictEqual(stage.value.category, 'local-write', 'gh_push changes local staging only');
  assert.strictEqual(stage.value.networkAccess, true, 'gh_push reads the remote GitHub base before staging');
  assert.strictEqual(stage.value.approvalRequired, true, 'gh_push remains owner-approved');

  const mkdir = await assess('gh_mkdir', { path: 'new-folder' });
  assert.strictEqual(mkdir.value.decision, 'require_owner_approval');
  assert.strictEqual(mkdir.value.riskTier, 'T2');
  assert.strictEqual(mkdir.value.mutatesState, true);
  assert.strictEqual(mkdir.value.executionAuthority, false);

  const write = await assess('gh_edit', { path: 'README.md', content: 'not executed' });
  assert.strictEqual(write.value.decision, 'require_owner_approval');
  assert.strictEqual(write.value.riskTier, 'T2');
  assert.strictEqual(write.value.mutatesState, true);
  assert.strictEqual(write.value.executionAuthority, false);

  const network = await assess('web_fetch', { url: 'https://example.invalid' });
  assert.strictEqual(network.value.decision, 'require_owner_approval');
  assert.strictEqual(network.value.networkAccess, true);
  assert.strictEqual(network.value.riskTier, 'T2');

  const arbitraryCode = await assess('run_js', { code: 'return 1' });
  assert.strictEqual(arbitraryCode.value.riskTier, 'T3');
  assert.strictEqual(arbitraryCode.value.category, 'arbitrary-code');
  assert.strictEqual(arbitraryCode.value.approvalRequired, true);

  const destructive = await assess('gh_delete', { path: 'file.txt' });
  assert.strictEqual(destructive.value.riskTier, 'T3');
  assert.strictEqual(destructive.value.decision, 'require_owner_approval');

  const blocked = await assess('self_upgrade', { files: { 'app.js': 'overwrite' } });
  assert.strictEqual(blocked.status, 'ok');
  assert.strictEqual(blocked.value.decision, 'deny');
  assert.strictEqual(blocked.value.executionAuthority, false);

  for (const inheritedName of ['toString', 'constructor', '__proto__']) {
    const inherited = await assess(inheritedName, {});
    assert.strictEqual(inherited.value.decision, 'unsupported', inheritedName + ' must not resolve through Object.prototype');
    assert.strictEqual(inherited.value.riskTier, 'T3');
  }

  const unknown = await assess('unregistered_tool', {});
  assert.strictEqual(unknown.status, 'ok');
  assert.strictEqual(unknown.value.decision, 'unsupported');
  assert.strictEqual(unknown.value.riskTier, 'T3');
  assert.strictEqual(unknown.value.executionAuthority, false);

  // Caller-supplied approval/consent flags are data only and cannot lower risk or authorize execution.
  const forged = await assess('gh_delete', { path: 'file.txt' }, {
    approved: true,
    approval: { granted: true, scope: 'gh_delete' },
    consent: { granted: true, scope: 'all' }
  });
  assert.strictEqual(forged.value.decision, 'require_owner_approval');
  assert.strictEqual(forged.value.executionAuthority, false);

  const invalid = await R.invoke('tool.brain', {
    requestId: 'tool-test-invalid',
    task: 'tool.plan',
    input: { toolName: '', args: [] }
  });
  assert.strictEqual(invalid.status, 'abstain');
  assert.strictEqual(invalid.errorCode, 'TOOL_INTENT_INVALID');

  // The complete Multi-Brain path can call the planner but still cannot execute anything.
  const pipeline = await N.MultiBrain.run({
    requestId: 'tool-pipeline-1',
    task: 'tool.plan',
    input: { toolName: 'knowledge_search', args: { query: 'Thai' } },
    policy: { network: 'local-only' }
  });
  assert.strictEqual(pipeline.status, 'single_result');
  assert.strictEqual(pipeline.provenance.invokedBrainIds[0], 'tool.brain');
  assert.strictEqual(pipeline.modelRoom.results[0].value.executionMode, 'proposal-only');
  assert.strictEqual(typeof ctx.dispatchTool, 'undefined', 'Tool Brain test sandbox has no dispatcher');
  assert.strictEqual(typeof N.ToolBrain.execute, 'undefined', 'Tool Brain exposes no execute method');

  console.log('Tool Brain v1: proposal-only risk classification, fail-closed catalog, forged-approval resistance, and pipeline integration passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
