// NINO | Native Trusted Tool Gateway contract tests
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function loadContext(bridgeVersion) {
  const policySource = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/ToolAuthorization.kt'), 'utf8');
  const policies = new Map();
  const policyRe = /"([a-z][a-z0-9_]*)" to p\("(T[0-3])", "([^"]+)", (true|false), (true|false), (true|false), "([^"]+)"(?:, (true|false))?\)/g;
  let match;
  while ((match = policyRe.exec(policySource))) {
    policies.set(match[1], {
      riskTier: match[2], category: match[3], approvalRequired: match[4] === 'true',
      mutatesState: match[5] === 'true', networkAccess: match[6] === 'true',
      description: match[7], blocked: match[8] === 'true'
    });
  }

  const grants = new Map();
  const nativeCalls = [];
  let sequence = 0;
  let nativeApproval = true;
  let policyMismatch = null;
  const ctx = {
    console, Date, setTimeout, clearTimeout, Promise, Map, Set, Object, Array,
    Number, String, TypeError, Error, Math, JSON,
    confirm() { throw new Error('JavaScript confirm must never be an authorization source'); }
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  ctx.ninoNative = {
    info: async () => ({ bridge: bridgeVersion }),
    call: async (op, payload) => {
      nativeCalls.push({ op, payload });
      if (op === 'tool.authorize') {
        const policy = policies.get(payload.toolName);
        if (!policy || policy.blocked) throw new Error('native policy denied');
        if (policy.approvalRequired && !nativeApproval) throw new Error('native consent denied');
        const token = 'native-grant-' + String(++sequence).padStart(32, '0');
        grants.set(token, {
          toolName: payload.toolName, requestId: payload.requestId,
          args: stable(payload.args || {}), policy: policy
        });
        return {
          token: token,
          riskTier: policyMismatch || policy.riskTier,
          category: policy.category,
          approvalRequired: policy.approvalRequired,
          mutatesState: policy.mutatesState,
          networkAccess: policy.networkAccess,
          expiresAt: Date.now() + 30000
        };
      }
      if (op === 'tool.consume') {
        const grant = grants.get(payload.token);
        grants.delete(payload.token);
        if (!grant || grant.toolName !== payload.toolName ||
            grant.requestId !== payload.requestId || grant.args !== stable(payload.args || {})) {
          return { authorized: false };
        }
        return { authorized: true };
      }
      if (op === 'tool.revoke') {
        return { revoked: grants.delete(payload.token) };
      }
      throw new Error('unknown native operation: ' + op);
    }
  };
  vm.createContext(ctx);
  for (const file of [
    'mim/engine/00-core.js',
    'mim/engine/02-brain-registry.js',
    'mim/engine/67-tool-brain.js',
    'mim/engine/75-tool-capability-gateway.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
  }
  return {
    ctx, policies, grants, nativeCalls,
    setNativeApproval(value) { nativeApproval = value; },
    setPolicyMismatch(value) { policyMismatch = value; }
  };
}

async function main() {
  const loaded = loadContext(11);
  const { ctx, policies, nativeCalls, grants } = loaded;
  const gateway = ctx.NINO.ToolCapabilityGateway;
  assert.ok(gateway, 'gateway is exposed');
  assert.strictEqual(gateway.mode, 'native-host-issued-one-time');
  assert.strictEqual(gateway.executionAuthority, false);

  const toolBrainSource = fs.readFileSync(path.join(ROOT, 'mim/engine/67-tool-brain.js'), 'utf8');
  const catalog = new Map();
  const catalogRe = /^\s*([a-z][a-z0-9_]*): meta\('(T[0-3])', '([^']+)', (true|false), (true|false), (true|false),/gm;
  let match;
  while ((match = catalogRe.exec(toolBrainSource))) {
    catalog.set(match[1], {
      riskTier: match[2], category: match[3], approvalRequired: match[4] === 'true',
      mutatesState: match[5] === 'true', networkAccess: match[6] === 'true'
    });
  }
  assert.strictEqual(catalog.size, 68, 'Tool Brain catalog count is explicit');
  assert.strictEqual(policies.size, catalog.size, 'native host catalog covers every Tool Brain tool');
  for (const [name, policy] of catalog) {
    const native = policies.get(name);
    assert.ok(native, 'native policy includes ' + name);
    assert.strictEqual(native.riskTier, policy.riskTier, name + ' risk tier matches');
    assert.strictEqual(native.category, policy.category, name + ' category matches');
    assert.strictEqual(native.approvalRequired, policy.approvalRequired, name + ' approval matches');
    assert.strictEqual(native.mutatesState, policy.mutatesState, name + ' mutation flag matches');
    assert.strictEqual(native.networkAccess, policy.networkAccess, name + ' network flag matches');
    if (name.startsWith('gh_')) {
      const localOnly = new Set(['gh_diff', 'gh_status', 'gh_discard', 'gh_push']);
      assert.strictEqual(policy.networkAccess, !localOnly.has(name), name + ' must disclose its actual network boundary');
    }
    if (name === 'gh_push') assert.strictEqual(policy.category, 'local-write', 'gh_push only stages local NINO files');
  }
  assert.strictEqual(policies.get('self_upgrade').blocked, true, 'self-upgrade remains host-blocked');

  const read = await gateway.authorizeAndConsume({ name: 'gh_tree', args: { depth: 2 } });
  assert.strictEqual(read.ok, true, 'T0 read-only action receives and consumes a native grant');
  assert.strictEqual(nativeCalls.filter(x => x.op === 'tool.authorize').length, 1);

  const writeCall = { name: 'gh_edit', args: { path: 'src/a.js', ops: [{ op: 'replace', with: 'new' }] } };
  const write = await gateway.authorize(writeCall);
  assert.strictEqual(write.ok, true, 'T2 action receives a host-issued grant');
  const consumed = await gateway.consume(write, writeCall);
  assert.strictEqual(consumed.ok, true, 'exact tool, request and args consume the grant');
  assert.strictEqual(nativeCalls.filter(x => x.op === 'tool.authorize').length, 2);

  const changed = await gateway.authorize({ name: 'gh_edit', args: { path: 'src/a.js' } });
  const changedArgs = await gateway.consume(changed, { name: 'gh_edit', args: { path: 'src/b.js' } });
  assert.strictEqual(changedArgs.ok, false, 'argument changes invalidate the native grant');

  const unknown = await gateway.authorize({ name: 'unknown_tool', args: {} });
  assert.strictEqual(unknown.errorCode, 'TOOL_NOT_CATALOGUED');
  const blocked = await gateway.authorize({ name: 'self_upgrade', args: {} });
  assert.strictEqual(blocked.errorCode, 'TOOL_POLICY_DENIED');

  loaded.setNativeApproval(false);
  const denied = await gateway.authorize({ name: 'gh_delete', args: { path: 'src/old.js' } });
  assert.strictEqual(denied.errorCode, 'NATIVE_TOOL_AUTHORIZATION_FAILED');
  loaded.setNativeApproval(true);

  loaded.setPolicyMismatch('T0');
  const mismatch = await gateway.authorize({ name: 'gh_edit', args: { path: 'src/a.js' } });
  assert.strictEqual(mismatch.errorCode, 'NATIVE_TOOL_POLICY_MISMATCH');
  assert.strictEqual(grants.size, 0, 'policy mismatch revokes the unconsumed native grant');
  loaded.setPolicyMismatch(null);

  const invalidArgs = await gateway.authorize({ name: 'gh_read', args: [] });
  assert.strictEqual(invalidArgs.errorCode, 'TOOL_ARGS_INVALID');

  const oldBridge = loadContext(10);
  const oldResult = await oldBridge.ctx.NINO.ToolCapabilityGateway.authorize({ name: 'gh_tree', args: {} });
  assert.strictEqual(oldResult.errorCode, 'NATIVE_TOOL_GATE_UNAVAILABLE', 'old APK bridge fails closed');

  const runtime = fs.readFileSync(path.join(ROOT, 'js/tool-gateway-runtime.js'), 'utf8');
  const runtimeCalls = [];
  const ghCalls = [];
  const systemCalls = [];
  const knowledgeCalls = [];
  ctx.ninoSys = {
    dispatch: async function (call) { systemCalls.push(call.name); return { ok: true }; }
  };
  ctx.ninoKnowledgeTools = {
    handleAsync: async function (name, args) { knowledgeCalls.push(name); return { ok: true }; }
  };
  ctx.dispatchTool = async function (call) {
    runtimeCalls.push(call.name);
    if (call.name === 'multi') return ctx.dispatchTool({ name: 'gh_read', args: { path: 'child.js' } });
    if (call.name.indexOf('gh_') === 0) return ctx.ninoGH.run(call.name, call.args);
    if (/^(app_status|app_versions|app_build|app_rollback|app_logs|app_diag|term_exec|godview_snap|godview_compare|godview_dom|godview_list)$/.test(call.name)) return ctx.ninoSys.dispatch(call);
    if (/^knowledge_(read|write|search)$/.test(call.name)) return ctx.ninoKnowledgeTools.handleAsync(call.name, call.args);
    return { ok: true };
  };
  ctx.ninoGH = {
    run: async function (name, args) { ghCalls.push({ name, args }); return { ok: true }; }
  };
  vm.runInContext(runtime, ctx, { filename: 'js/tool-gateway-runtime.js' });
  assert.strictEqual(ctx.NINO.ToolCapabilityGateway.runtimeInstalled, true);

  const knowledge = await ctx.dispatchTool({ name: 'knowledge_write', args: { book: 'notes', text: 'private text' } });
  assert.strictEqual(knowledge.ok, true, 'Knowledge Tools public handler is gated');
  const directKnowledge = await ctx.ninoKnowledgeTools.handleAsync('knowledge_search', { query: 'Thai' });
  assert.strictEqual(directKnowledge.ok, true, 'direct Knowledge Tools handler is also gated');

  const systemRead = await ctx.dispatchTool({ name: 'app_diag', args: {} });
  assert.strictEqual(systemRead.ok, true, 'native-system tool dispatch is gated');
  const directSystemWrite = await ctx.ninoSys.dispatch({ name: 'app_build', args: { message: 'test build' } });
  assert.strictEqual(directSystemWrite.ok, true, 'direct native-system dispatcher is gated');

  const beforeTerminal = nativeCalls.filter(x => x.op === 'tool.authorize').length;
  const terminal = await ctx.ninoSys.dispatch({ name: 'term_exec', args: { cmd: 'echo test' } });
  assert.strictEqual(terminal.ok, true, 'terminal path remains guarded by its atomic native consent');
  assert.strictEqual(nativeCalls.filter(x => x.op === 'tool.authorize').length, beforeTerminal,
    'terminal does not receive a duplicate generic prompt; NativeBridge owns its one-time consent');

  const ghEdit = await ctx.dispatchTool({ name: 'gh_edit', args: { path: 'src/b.js' } });
  assert.strictEqual(ghEdit.ok, true, 'GitHub dispatcher path is gated at ninoGH.run');
  const directGh = await ctx.ninoGH.run('gh_delete', { path: 'src/old.js' });
  assert.strictEqual(directGh.ok, true, 'direct GitHub run entrypoint is also gated');
  const multi = await ctx.dispatchTool({ name: 'multi', args: { calls: [] } });
  assert.strictEqual(multi.ok, true, 'multi tool is gated and nested tool calls pass through the final wrapper');
  assert.ok(runtimeCalls.includes('knowledge_write'));
  assert.ok(runtimeCalls.includes('app_diag'));
  assert.ok(runtimeCalls.includes('multi'));
  assert.ok(runtimeCalls.includes('gh_read'));
  assert.ok(knowledgeCalls.includes('knowledge_write'));
  assert.ok(knowledgeCalls.includes('knowledge_search'));
  assert.ok(systemCalls.includes('app_diag'));
  assert.ok(systemCalls.includes('app_build'));
  assert.ok(systemCalls.includes('term_exec'));
  assert.ok(ghCalls.some(x => x.name === 'gh_edit'));
  assert.ok(ghCalls.some(x => x.name === 'gh_delete'));
  assert.ok(ghCalls.some(x => x.name === 'gh_read'));

  const html = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
  const order = [
    './js/native-bridge.js',
    './js/nino-sys.js',
    './js/code-fast.js',
    './mim/engine/67-tool-brain.js',
    './mim/engine/75-tool-capability-gateway.js',
    './js/knowledge-tools.js',
    './js/tool-gateway-runtime.js'
  ].map(x => html.indexOf(x));
  assert.ok(order.every(x => x >= 0), 'all runtime scripts are present');
  assert.ok(order.every((x, i) => i === 0 || order[i - 1] < x), 'native gateway runtime loads after every tool wrapper');

  const modes = fs.readFileSync(path.join(ROOT, 'js/modes-session.js'), 'utf8');
  assert.ok(modes.includes('runRpToolCall') && modes.includes('dispatchGH'),
    'Roleplay direct GitHub route remains covered by the ninoGH.run wrapper');

  const nativeBridge = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/NativeBridge.kt'), 'utf8');
  assert.ok(nativeBridge.includes('const val BRIDGE_API = 11'));
  assert.ok(nativeBridge.includes('"tool.authorize"') && nativeBridge.includes('"tool.consume"'));
  assert.ok(nativeBridge.includes('consent.ask("อนุญาตให้ NINO ใช้เครื่องมือนี้?", body, false)'));
  assert.ok(nativeBridge.includes('toolAuthorization.consume(token, toolName, requestId, args)'));
  assert.ok(nativeBridge.includes('consent.ask("ให้ NINO รันคำสั่งนี้?", cmd, false)'),
    'terminal execution retains a one-time native command consent');
  const nativeJs = fs.readFileSync(path.join(ROOT, 'js/native-bridge.js'), 'utf8');
  assert.ok(nativeJs.includes('bridge:11'));
  const baseDispatcher = fs.readFileSync(path.join(ROOT, 'js/orchestrator-tools.js'), 'utf8');
  const githubAgent = fs.readFileSync(path.join(ROOT, 'github-agent.js'), 'utf8');
  const ninoSys = fs.readFileSync(path.join(ROOT, 'js/nino-sys.js'), 'utf8');
  const codeFast = fs.readFileSync(path.join(ROOT, 'js/code-fast.js'), 'utf8');
  const knowledgeTools = fs.readFileSync(path.join(ROOT, 'js/knowledge-tools.js'), 'utf8');
  assert.ok(baseDispatcher.includes('runtimeInstalled !== true'), 'base dispatcher fails closed');
  assert.ok(githubAgent.includes('runtimeInstalled!==true'), 'direct GitHub executor fails closed');
  assert.ok(ninoSys.includes('window.ninoSys.dispatch(call)'), 'native tools use wrapped public dispatcher');
  assert.ok(codeFast.includes('TOOL_GATEWAY_UNAVAILABLE'), 'Code Mode wrapper fails closed');
  assert.ok(knowledgeTools.includes('window.ninoKnowledgeTools.handleAsync'), 'Knowledge Tools use wrapped public handler');

  console.log('Native Trusted Tool Gateway: policy parity, host consent, one-time grants, fail-closed routing, and wrapper coverage passed.');
}
main().catch(error => { console.error(error); process.exit(1); });
