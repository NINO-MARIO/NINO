(function (root) {
  'use strict';
  const NINO = root.NINO;
  const gateway = NINO && NINO.ToolCapabilityGateway;
  if (!gateway || typeof gateway.authorizeAndConsume !== 'function') {
    if (root.console && root.console.error) root.console.error('[NINO] trusted tool gateway unavailable; all tool paths fail closed.');
    return;
  }
  const marker = '__ninoNativeToolGateV2';
  const SYSTEM_TOOLS = /^(app_status|app_versions|app_build|app_rollback|app_logs|app_diag|term_exec|godview_snap|godview_compare|godview_dom|godview_list)$/;
  const KNOWLEDGE_TOOLS = /^(knowledge_read|knowledge_write|knowledge_search)$/;

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value === undefined || value === null ? {} : value));
  }
  function blocked(code) {
    return { ok: false, result: null, error: 'TOOL_POLICY_BLOCKED: ' + String(code || 'UNKNOWN') };
  }
  async function authorizeAndRun(call, executor, thisArg) {
    let snapshot;
    try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
    const permission = await gateway.authorizeAndConsume(snapshot);
    if (!permission || permission.ok !== true) return blocked(permission && permission.errorCode);
    return executor.call(thisArg, snapshot);
  }

  // Roleplay and every other direct GitHub route converge here.
  const gh = root.ninoGH;
  if (!gh || typeof gh.run !== 'function' || gh.run[marker]) {
    if (root.console && root.console.error) root.console.error('[NINO] GitHub agent unavailable; tool runtime is not installed.');
    return;
  }
  const originalGhRun = gh.run;
  const guardedGhRun = async function (name, args) {
    const call = { name: String(name || ''), args: cloneJson(args) };
    const permission = await gateway.authorizeAndConsume(call);
    if (!permission || permission.ok !== true) return { ok: false, error: 'TOOL_POLICY_BLOCKED: ' + String(permission && permission.errorCode || 'UNKNOWN') };
    return originalGhRun.apply(this, [call.name, call.args]);
  };
  guardedGhRun[marker] = true;
  gh.run = guardedGhRun;

  // Native-system tools use their public dispatcher. Terminal execution retains
  // its atomic native consent dialog, which approves the exact command being run.
  const system = root.ninoSys;
  if (system && typeof system.dispatch === 'function' && !system.dispatch[marker]) {
    const originalSystemDispatch = system.dispatch;
    const guardedSystemDispatch = async function (call) {
      let snapshot;
      try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
      if (snapshot && snapshot.name === 'term_exec') return originalSystemDispatch.apply(this, [snapshot]);
      return authorizeAndRun(snapshot, originalSystemDispatch, this);
    };
    guardedSystemDispatch[marker] = true;
    system.dispatch = guardedSystemDispatch;
  }

  // Knowledge tools have a direct public handler in addition to dispatchTool.
  const knowledge = root.ninoKnowledgeTools;
  if (knowledge && typeof knowledge.handleAsync === 'function' && !knowledge.handleAsync[marker]) {
    const originalKnowledgeHandler = knowledge.handleAsync;
    const guardedKnowledgeHandler = async function (name, args) {
      const call = { name: String(name || ''), args: cloneJson(args) };
      const permission = await gateway.authorizeAndConsume(call);
      if (!permission || permission.ok !== true) return blocked(permission && permission.errorCode);
      return originalKnowledgeHandler.apply(this, [call.name, call.args]);
    };
    guardedKnowledgeHandler[marker] = true;
    knowledge.handleAsync = guardedKnowledgeHandler;
  }

  // This is deliberately the last dispatchTool wrapper in chat.html.
  const originalDispatch = root.dispatchTool;
  if (typeof originalDispatch !== 'function' || originalDispatch[marker]) {
    if (root.console && root.console.error) root.console.error('[NINO] dispatchTool unavailable; tool runtime is not installed.');
    return;
  }
  const guardedDispatch = async function (call) {
    let snapshot;
    try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
    const name = snapshot && typeof snapshot.name === 'string' ? snapshot.name : '';
    // These paths have their own wrapped public execution boundary above.
    if (/^gh_/.test(name) || SYSTEM_TOOLS.test(name) || KNOWLEDGE_TOOLS.test(name)) {
      return originalDispatch.apply(this, [snapshot]);
    }
    const permission = await gateway.authorizeAndConsume(snapshot);
    if (!permission || permission.ok !== true) return blocked(permission && permission.errorCode);
    return originalDispatch.apply(this, [snapshot]);
  };
  guardedDispatch[marker] = true;
  root.dispatchTool = guardedDispatch;

  NINO.ToolCapabilityGateway.runtimeInstalled = true;
  NINO.ToolCapabilityGateway.runtimeVersion = '2.1.0';
})(typeof window !== 'undefined' ? window : this);
