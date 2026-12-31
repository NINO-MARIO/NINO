(function (root) {
  'use strict';
  const NINO = root.NINO;
  const gateway = NINO && NINO.ToolCapabilityGateway;
  if (!gateway || typeof gateway.authorizeAndConsume !== 'function') {
    if (root.console && root.console.error) root.console.error('[NINO] trusted tool gateway unavailable; tool dispatch remains disabled.');
    return;
  }
  const marker = '__ninoNativeToolGateV2';

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value === undefined || value === null ? {} : value));
  }

  function blocked(code) {
    return { ok: false, result: null, error: 'TOOL_POLICY_BLOCKED: ' + String(code || 'UNKNOWN') };
  }

  const originalDispatch = root.dispatchTool;
  if (typeof originalDispatch === 'function' && !originalDispatch[marker]) {
    const guardedDispatch = async function (call) {
      let snapshot;
      try { snapshot = cloneJson(call); } catch (_) { return blocked('TOOL_ARGS_NOT_JSON'); }
      const name = snapshot && typeof snapshot.name === 'string' ? snapshot.name : '';
      // GitHub calls are authorized at ninoGH.run, including Roleplay's direct dispatchGH path.
      if (/^gh_/.test(name)) return originalDispatch.apply(this, [snapshot]);
      const permission = await gateway.authorizeAndConsume(snapshot);
      if (!permission || permission.ok !== true) return blocked(permission && permission.errorCode);
      return originalDispatch.apply(this, [snapshot]);
    };
    guardedDispatch[marker] = true;
    root.dispatchTool = guardedDispatch;
  } else if (typeof originalDispatch !== 'function') {
    if (root.console && root.console.error) root.console.error('[NINO] dispatchTool missing; agent tools are unavailable.');
  }

  const gh = root.ninoGH;
  if (gh && typeof gh.run === 'function' && !gh.run[marker]) {
    const originalRun = gh.run;
    const guardedRun = async function (name, args) {
      let argsSnapshot;
      try { argsSnapshot = cloneJson(args); } catch (_) { return { ok: false, error: 'TOOL_ARGS_NOT_JSON' }; }
      const call = { name: String(name || ''), args: argsSnapshot };
      const permission = await gateway.authorizeAndConsume(call);
      if (!permission || permission.ok !== true) {
        return { ok: false, error: 'TOOL_POLICY_BLOCKED: ' + String(permission && permission.errorCode || 'UNKNOWN') };
      }
      return originalRun.apply(this, [call.name, argsSnapshot]);
    };
    guardedRun[marker] = true;
    gh.run = guardedRun;
  } else if (!gh || typeof gh.run !== 'function') {
    if (root.console && root.console.warn) root.console.warn('[NINO] GitHub agent unavailable; GitHub tool calls will fail closed.');
  }

  NINO.ToolCapabilityGateway.runtimeInstalled = true;
  NINO.ToolCapabilityGateway.runtimeVersion = '2.0.0';
})(typeof window !== 'undefined' ? window : this);
