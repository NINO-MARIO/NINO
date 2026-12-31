/* NINO | 75-tool-capability-gateway
 * Enforces the existing Tool Brain risk catalog before the legacy orchestrator dispatches.
 * It does not execute tools or grant authority; existing host dispatchers remain the executors.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO;
  if (!NINO || NINO.ToolCapabilityGateway) return;

  let sequence = 0;

  function denied(errorCode, extra) {
    return Object.assign({ ok: false, errorCode: errorCode }, extra || {});
  }

  async function authorize(call) {
    const toolName = call && typeof call.name === 'string' ? call.name.trim() : '';
    if (!toolName || toolName.length > 80) return denied('TOOL_NAME_INVALID');

    const registry = NINO.BrainRegistry;
    const toolBrain = NINO.ToolBrain;
    if (!registry || typeof registry.invoke !== 'function' ||
        !toolBrain || toolBrain.mode !== 'proposal-only' ||
        toolBrain.executionAuthority !== false) {
      return denied('TOOL_POLICY_UNAVAILABLE');
    }

    const requestId = 'tool-gate-' + Date.now().toString(36) + '-' + (++sequence).toString(36);
    let assessment;
    try {
      assessment = await registry.invoke('tool.brain', {
        requestId: requestId,
        task: 'tool.plan',
        input: { toolName: toolName },
        contextRefs: [],
        constraints: { deadlineMs: 500 },
        policy: { network: 'local-only' }
      });
    } catch (_) {
      return denied('TOOL_POLICY_EVALUATION_FAILED', { toolName: toolName });
    }

    if (!assessment || assessment.status !== 'ok' ||
        !assessment.value || typeof assessment.value !== 'object') {
      return denied('TOOL_POLICY_EVALUATION_FAILED', { toolName: toolName });
    }

    const policy = assessment.value;
    if (policy.toolName !== toolName || policy.executionMode !== 'proposal-only' ||
        policy.executionAuthority !== false || policy.trustedGateRequired !== true) {
      return denied('TOOL_POLICY_CONTRACT_INVALID', { toolName: toolName });
    }

    if (policy.decision === 'deny') {
      return denied('TOOL_POLICY_DENIED', { toolName: toolName, riskTier: policy.riskTier });
    }
    if (policy.decision === 'unsupported') {
      return denied('TOOL_NOT_CATALOGUED', { toolName: toolName });
    }

    if (typeof policy.approvalRequired !== 'boolean' ||
        typeof policy.networkAccess !== 'boolean' ||
        typeof policy.mutatesState !== 'boolean') {
      return denied('TOOL_POLICY_METADATA_INVALID', { toolName: toolName });
    }

    const lowRisk = policy.riskTier === 'T0' || policy.riskTier === 'T1';
    const elevatedRisk = policy.riskTier === 'T2' || policy.riskTier === 'T3';
    if ((!policy.approvalRequired && (!lowRisk || policy.decision !== 'propose_read_only')) ||
        (policy.approvalRequired && (!elevatedRisk || policy.decision !== 'require_owner_approval'))) {
      return denied('TOOL_POLICY_INCONSISTENT', { toolName: toolName, riskTier: policy.riskTier });
    }

    if (policy.approvalRequired) {
      const prompt = [
        'NINO ขออนุญาตใช้เครื่องมือก่อนดำเนินการ',
        'เครื่องมือ: ' + toolName,
        'ระดับความเสี่ยง: ' + policy.riskTier + ' · ' + String(policy.category || 'unknown'),
        'รายละเอียด: ' + String(policy.reason || 'ไม่มีคำอธิบาย'),
        'เข้าถึงเครือข่าย: ' + (policy.networkAccess ? 'ใช่' : 'ไม่'),
        'เปลี่ยนแปลงสถานะหรือข้อมูล: ' + (policy.mutatesState ? 'ใช่' : 'ไม่'),
        '',
        'อนุญาตให้ดำเนินการครั้งนี้หรือไม่?'
      ].join('\n');

      if (typeof root.confirm !== 'function') {
        return denied('OWNER_APPROVAL_UI_UNAVAILABLE', { toolName: toolName, riskTier: policy.riskTier });
      }
      let approved = false;
      try { approved = root.confirm(prompt) === true; } catch (_) { approved = false; }
      if (!approved) {
        return denied('OWNER_APPROVAL_DECLINED', { toolName: toolName, riskTier: policy.riskTier });
      }
    }

    return {
      ok: true,
      toolName: toolName,
      riskTier: policy.riskTier,
      category: policy.category,
      approvalRequired: policy.approvalRequired,
      networkAccess: policy.networkAccess,
      mutatesState: policy.mutatesState,
      executionAuthority: false,
      executionMode: 'preflight-only'
    };
  }

  NINO.ToolCapabilityGateway = Object.freeze({
    version: '1.0.0',
    mode: 'enforced-preflight',
    executionAuthority: false,
    authorize: authorize
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
