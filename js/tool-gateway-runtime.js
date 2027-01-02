(function (root) {
  'use strict';
  const NINO = root.NINO;
  const gateway = NINO && NINO.ToolCapabilityGateway;
  const gatewayReady = !!gateway && typeof gateway.authorizeAndConsume === 'function';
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
    if (!gatewayReady) return blocked('TOOL_GATEWAY_UNAVAILABLE');
    let snapshot;
    try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
    const permission = await gateway.authorizeAndConsume(snapshot);
    if (!permission || permission.ok !== true) return blocked(permission && permission.errorCode);
    return executor.call(thisArg, snapshot);
  }

  // Install direct guards when providers exist. Missing providers are handled
  // by the global dispatcher below; they must never cause an early return.
  let ghGuardInstalled = false;
  const gh = root.ninoGH;
  if (gh && typeof gh.run === 'function') {
    if (gh.run[marker]) {
      ghGuardInstalled = true;
    } else {
      const originalGhRun = gh.run;
      const guardedGhRun = async function (name, args) {
        const call = { name: String(name || ''), args: cloneJson(args) };
        return authorizeAndRun(call, function () { return originalGhRun.apply(this, [name, args]); }, this);
      };
      guardedGhRun[marker] = true;
      gh.run = guardedGhRun;
      ghGuardInstalled = true;
    }
  } else if (root.console && root.console.error) {
    root.console.error('[NINO] GitHub agent unavailable; direct GitHub calls remain blocked.');
  }

  let systemGuardInstalled = false;
  const system = root.ninoSys;
  if (system && typeof system.dispatch === 'function') {
    if (system.dispatch[marker]) {
      systemGuardInstalled = true;
    } else {
      const originalSystemDispatch = system.dispatch;
      const guardedSystemDispatch = async function (call) {
        let snapshot;
        try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
        // Terminal execution retains its atomic native consent dialog.
        if (snapshot && snapshot.name === 'term_exec') return originalSystemDispatch.apply(this, [snapshot]);
        return authorizeAndRun(snapshot, originalSystemDispatch, this);
      };
      guardedSystemDispatch[marker] = true;
      system.dispatch = guardedSystemDispatch;
      systemGuardInstalled = true;
    }
  }

  let knowledgeGuardInstalled = false;
  const knowledge = root.ninoKnowledgeTools;
  if (knowledge && typeof knowledge.handleAsync === 'function') {
    if (knowledge.handleAsync[marker]) {
      knowledgeGuardInstalled = true;
    } else {
      const originalKnowledgeHandler = knowledge.handleAsync;
      const guardedKnowledgeHandler = async function (name, args) {
        const call = { name: String(name || ''), args: cloneJson(args) };
        return authorizeAndRun(call, function () { return originalKnowledgeHandler.apply(this, [name, args]); }, this);
      };
      guardedKnowledgeHandler[marker] = true;
      knowledge.handleAsync = guardedKnowledgeHandler;
      knowledgeGuardInstalled = true;
    }
  }

  // This is deliberately the last dispatchTool wrapper in chat.html. If a
  // provider-specific wrapper is missing, the global path still authorizes it.
  let dispatchGuardInstalled = false;
  const originalDispatch = root.dispatchTool;
  if (typeof originalDispatch === 'function') {
    if (originalDispatch[marker]) {
      dispatchGuardInstalled = true;
    } else {
      const guardedDispatch = async function (call) {
        let snapshot;
        try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
        const name = snapshot && typeof snapshot.name === 'string' ? snapshot.name : '';
        if ((/^gh_/.test(name) && ghGuardInstalled) ||
            (SYSTEM_TOOLS.test(name) && systemGuardInstalled) ||
            (KNOWLEDGE_TOOLS.test(name) && knowledgeGuardInstalled)) {
          return originalDispatch.apply(this, [snapshot]);
        }
        return authorizeAndRun(snapshot, originalDispatch, this);
      };
      guardedDispatch[marker] = true;
      root.dispatchTool = guardedDispatch;
      dispatchGuardInstalled = true;
    }
  } else if (root.console && root.console.error) {
    root.console.error('[NINO] dispatchTool unavailable; direct guarded providers remain fail-closed.');
  }

  if (NINO && NINO.ToolCapabilityGateway) {
    NINO.ToolCapabilityGateway.runtimeInstalled = gatewayReady && ghGuardInstalled && dispatchGuardInstalled;
    NINO.ToolCapabilityGateway.runtimeVersion = '2.2.0';
  }
})(typeof window !== 'undefined' ? window : this);
