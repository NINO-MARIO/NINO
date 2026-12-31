(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || NINO.ToolCapabilityGateway) return;

  let sequence = 0;
  let nativeInfoPromise = null;

  function denied(errorCode, extra) {
    return Object.assign({ ok: false, errorCode: errorCode }, extra || {});
  }

  function nextRequestId() {
    sequence += 1;
    return 'nino-tool-' + Date.now().toString(36) + '-' + sequence.toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function nativeBridge() {
    const bridge = root.ninoNative;
    if (!bridge || typeof bridge.call !== 'function' || typeof bridge.info !== 'function') return null;
    return bridge;
  }

  async function requireNativeBridge() {
    const bridge = nativeBridge();
    if (!bridge) return denied('NATIVE_TOOL_GATE_UNAVAILABLE');
    if (!nativeInfoPromise) {
      nativeInfoPromise = bridge.info().then(function (info) {
        const result = info && Number(info.bridge) >= 11 ? { ok: true, bridge: bridge } : denied('NATIVE_TOOL_GATE_UNAVAILABLE');
        if (!result.ok) nativeInfoPromise = null;
        return result;
      }).catch(function () {
        nativeInfoPromise = null;
        return denied('NATIVE_TOOL_GATE_UNAVAILABLE');
      });
    }
    return nativeInfoPromise;
  }

  async function revoke(bridge, token) {
    if (!token) return;
    try { await bridge.call('tool.revoke', { token: token }); } catch (_) {}
  }

  async function authorize(call) {
    const toolName = call && typeof call.name === 'string' ? call.name.trim() : '';
    if (!toolName || toolName.length > 80) return denied('TOOL_NAME_INVALID');
    if (call && call.args !== undefined && (!call.args || typeof call.args !== 'object' || Array.isArray(call.args))) {
      return denied('TOOL_ARGS_INVALID', { toolName: toolName });
    }
    const args = call && call.args ? call.args : {};
    const registry = NINO.BrainRegistry;
    const toolBrain = NINO.ToolBrain;
    if (!registry || typeof registry.invoke !== 'function' ||
        !toolBrain || toolBrain.mode !== 'proposal-only' ||
        toolBrain.executionAuthority !== false) {
      return denied('TOOL_POLICY_UNAVAILABLE', { toolName: toolName });
    }

    const requestId = nextRequestId();
    let assessment;
    try {
      assessment = await registry.invoke('tool.brain', {
        requestId: requestId,
        task: 'tool.plan',
        input: { toolName: toolName, args: args },
        contextRefs: [],
        constraints: { deadlineMs: 500 },
        policy: { network: 'local-only' }
      });
    } catch (_) {
      return denied('TOOL_POLICY_EVALUATION_FAILED', { toolName: toolName });
    }

    if (!assessment || assessment.status !== 'ok' || !assessment.value || typeof assessment.value !== 'object') {
      return denied('TOOL_POLICY_EVALUATION_FAILED', { toolName: toolName });
    }
    const policy = assessment.value;
    if (policy.toolName !== toolName || policy.executionMode !== 'proposal-only' ||
        policy.executionAuthority !== false || policy.trustedGateRequired !== true) {
      return denied('TOOL_POLICY_CONTRACT_INVALID', { toolName: toolName });
    }
    if (policy.decision === 'deny') return denied('TOOL_POLICY_DENIED', { toolName: toolName });
    if (policy.decision === 'unsupported') return denied('TOOL_NOT_CATALOGUED', { toolName: toolName });
    if (typeof policy.approvalRequired !== 'boolean' ||
        typeof policy.mutatesState !== 'boolean' ||
        typeof policy.networkAccess !== 'boolean') {
      return denied('TOOL_POLICY_METADATA_INVALID', { toolName: toolName });
    }
    const lowRisk = policy.riskTier === 'T0' || policy.riskTier === 'T1';
    const elevatedRisk = policy.riskTier === 'T2' || policy.riskTier === 'T3';
    if ((!policy.approvalRequired && (!lowRisk || policy.decision !== 'propose_read_only')) ||
        (policy.approvalRequired && (!elevatedRisk || policy.decision !== 'require_owner_approval'))) {
      return denied('TOOL_POLICY_INCONSISTENT', { toolName: toolName });
    }

    const native = await requireNativeBridge();
    if (!native.ok) return native;
    let grant;
    try {
      grant = await native.bridge.call('tool.authorize', {
        toolName: toolName,
        requestId: requestId,
        args: args
      });
    } catch (_) {
      return denied('NATIVE_TOOL_AUTHORIZATION_FAILED', { toolName: toolName });
    }
    const riskRank = { T0: 0, T1: 1, T2: 2, T3: 3 };
    const nativeAtLeastAsStrict = grant &&
      Object.prototype.hasOwnProperty.call(riskRank, grant.riskTier) &&
      typeof grant.approvalRequired === 'boolean' &&
      typeof grant.mutatesState === 'boolean' &&
      typeof grant.networkAccess === 'boolean' &&
      (grant.category === 'unclassified' || grant.category === policy.category) &&
      riskRank[grant.riskTier] >= riskRank[policy.riskTier] &&
      (!policy.approvalRequired || grant.approvalRequired === true) &&
      (!policy.mutatesState || grant.mutatesState === true) &&
      (!policy.networkAccess || grant.networkAccess === true);
    if (!grant || typeof grant.token !== 'string' || !nativeAtLeastAsStrict) {
      await revoke(native.bridge, grant && grant.token);
      return denied('NATIVE_TOOL_POLICY_MISMATCH', { toolName: toolName });
    }

    return {
      ok: true,
      token: grant.token,
      requestId: requestId,
      toolName: toolName,
      args: args,
      riskTier: grant.riskTier,
      approvalRequired: grant.approvalRequired,
      expiresAt: grant.expiresAt
    };
  }

  async function consume(authorization, call) {
    if (!authorization || authorization.ok !== true || typeof authorization.token !== 'string') {
      return denied('TOOL_AUTHORIZATION_MISSING');
    }
    const toolName = call && typeof call.name === 'string' ? call.name.trim() : '';
    if (call && call.args !== undefined && (!call.args || typeof call.args !== 'object' || Array.isArray(call.args))) {
      return denied('TOOL_ARGS_INVALID', { toolName: toolName });
    }
    const args = call && call.args ? call.args : {};
    if (toolName !== authorization.toolName) return denied('TOOL_AUTHORIZATION_SCOPE_MISMATCH');
    const native = await requireNativeBridge();
    if (!native.ok) return native;
    try {
      const result = await native.bridge.call('tool.consume', {
        token: authorization.token,
        toolName: toolName,
        requestId: authorization.requestId,
        args: args
      });
      return result && result.authorized === true
        ? { ok: true, toolName: toolName, riskTier: authorization.riskTier }
        : denied('TOOL_GRANT_INVALID');
    } catch (_) {
      return denied('TOOL_GRANT_INVALID');
    }
  }

  async function authorizeAndConsume(call) {
    const authorization = await authorize(call);
    if (!authorization.ok) return authorization;
    const consumed = await consume(authorization, call);
    if (!consumed.ok) await revoke(await nativeBridge(), authorization.token);
    return consumed;
  }

  NINO.ToolCapabilityGateway = {
    version: '2.0.0',
    mode: 'native-host-issued-one-time',
    executionAuthority: false,
    authorize: authorize,
    consume: consume,
    authorizeAndConsume: authorizeAndConsume
  };
})(typeof window !== 'undefined' ? window : this);
