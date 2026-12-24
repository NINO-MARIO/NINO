'use strict';

const RISK = Object.freeze({ R0: 0, R1: 1, R2: 2, R3: 3, R4: 4 });
const EFFECTS = Object.freeze({
  'read.inspect': 'R0',
  'workspace.write': 'R1',
  'sandbox.execute': 'R2',
  'network.access': 'R3',
  'external.mutate': 'R3',
  'host.privilege': 'R4',
  'destructive.delete': 'R4',
});
const CAPABILITIES = Object.freeze({
  'runtime.command.execute': Object.freeze({
    version: 1, effect: 'sandbox.execute', plane: 'sandbox',
    description: 'Execute structured commands or explicit shell scripts inside an isolated task sandbox.',
  }),
  'runtime.workspace.read': Object.freeze({
    version: 1, effect: 'read.inspect', plane: 'workspace',
    description: 'Read files from the task-scoped workspace.',
  }),
  'runtime.workspace.write': Object.freeze({
    version: 1, effect: 'workspace.write', plane: 'workspace',
    description: 'Write staged files inside the task-scoped workspace.',
  }),
  'runtime.network.request': Object.freeze({
    version: 1, effect: 'network.access', plane: 'network',
    description: 'Access explicitly scoped external network destinations.',
  }),
  'runtime.host.privileged': Object.freeze({
    version: 1, effect: 'host.privilege', plane: 'host',
    description: 'Request a privileged host operation; never provided by the Docker sandbox adapter.',
  }),
});

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function hasOnlyKeys(value, keys) {
  return isRecord(value) && Object.keys(value).every(key => keys.includes(key));
}
function approvalValid(approval, request, verifier) {
  if (!isRecord(approval) || typeof approval.request_id !== 'string' ||
      !/^[A-Za-z0-9._:-]{3,128}$/.test(approval.request_id) ||
      typeof approval.receipt !== 'string' || approval.receipt.length > 4096) return false;
  // A caller-provided boolean is not proof. A trusted host must verify a signed,
  // task-bound owner approval receipt before this engine can accept R3/R4 effects.
  if (typeof verifier !== 'function') return false;
  try { return verifier(approval, request) === true; }
  catch (_) { return false; }
}
function createPolicyEngine(options = {}) {
  const capabilities = Object.assign({}, CAPABILITIES, options.capabilities || {});
  const maxContextBytes = options.maxContextBytes || 8192;
  const verifyApproval = options.verifyApproval;

  function evaluate(request) {
    const reasons = [];
    const obligations = [];
    if (!isRecord(request) || !hasOnlyKeys(request, ['capability', 'effect', 'scope', 'context', 'approval'])) {
      return { decision: 'deny', risk: 'R4', reasons: ['malformed_request'], obligations: [] };
    }
    if (typeof request.capability !== 'string' || !Object.prototype.hasOwnProperty.call(capabilities, request.capability)) {
      return { decision: 'deny', risk: 'R4', reasons: ['unknown_capability'], obligations: [] };
    }
    const cap = capabilities[request.capability];
    const risk = EFFECTS[request.effect];
    if (!risk || request.effect !== cap.effect || !isRecord(request.scope) || !isRecord(request.context || {})) {
      return { decision: 'deny', risk: 'R4', reasons: ['capability_effect_or_scope_mismatch'], obligations: [] };
    }
    let contextBytes;
    try { contextBytes = Buffer.byteLength(JSON.stringify(request.context || {}), 'utf8'); }
    catch (_) { return { decision: 'deny', risk: 'R4', reasons: ['invalid_context'], obligations: [] }; }
    if (contextBytes > maxContextBytes) {
      return { decision: 'deny', risk: 'R4', reasons: ['context_too_large'], obligations: [] };
    }
    if (request.capability === 'runtime.command.execute') {
      if (request.scope.execution_plane !== 'sandbox') reasons.push('command_must_run_in_sandbox');
      if (request.scope.network_policy !== 'deny-all') reasons.push('network_must_be_denied_by_default');
      if (request.scope.workspace !== 'task-scoped') reasons.push('workspace_must_be_task_scoped');
      obligations.push('isolated_execution', 'resource_limits', 'audit_evidence', 'cleanup');
    }
    if (request.capability === 'runtime.network.request') {
      if (!Array.isArray(request.scope.destinations) || request.scope.destinations.length < 1 ||
          request.scope.destinations.some(item => typeof item !== 'string' || item.length > 253)) {
        reasons.push('explicit_network_destinations_required');
      }
      obligations.push('destination_allowlist', 'egress_audit');
    }
    if (request.capability === 'runtime.host.privileged') {
      const hostReasons = reasons.concat(['host_privilege_not_provided_by_sandbox_backend']);
      if (!approvalValid(request.approval, request, verifyApproval)) hostReasons.push('owner_approval_required');
      return { decision: 'approval_required', risk: 'R4',
        reasons: hostReasons, obligations: obligations.concat(['separate_host_executor_required']) };
    }
    if (risk === 'R3' || risk === 'R4') {
      if (!approvalValid(request.approval, request, verifyApproval)) {
        return { decision: 'approval_required', risk, reasons: reasons.concat(['owner_approval_required']), obligations };
      }
      obligations.push('approval_receipt');
    }
    if (reasons.length) return { decision: 'deny', risk, reasons, obligations };
    return { decision: 'allow', risk, reasons: ['policy_satisfied'], obligations };
  }

  return Object.freeze({
    version: 1,
    listCapabilities() {
      return Object.keys(capabilities).sort().map(name => Object.assign({ name }, capabilities[name]));
    },
    evaluate,
  });
}

module.exports = { RISK, EFFECTS, CAPABILITIES, createPolicyEngine };
