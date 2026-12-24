'use strict';

const assert = require('assert');
const { analyzeBottlenecks, planAutonomousRecovery, evaluateRetryCandidate, planRecovery } = require('../repo-bottleneck-engine');

const now = Date.parse('2026-12-23T12:00:00.000Z');
const report = analyzeBottlenecks({
  workflowRuns: [
    { id: 10, status: 'completed', createdAt: now - 300000, startedAt: now - 180000, headSha: 'a'.repeat(40),
      jobs: [{ id: 1, name: 'slow-test', status: 'completed', startedAt: now - 600000, completedAt: now - 1000 }] },
    { id: 11, status: 'queued', createdAt: now - 900000, jobs: [] },
  ],
  jobHistory: [
    { workflow: 'browser', job: 'unit', headSha: 'b'.repeat(40), conclusion: 'failure' },
    { workflow: 'browser', job: 'unit', headSha: 'b'.repeat(40), conclusion: 'success' },
  ],
  pullRequests: [
    { id: 397, state: 'open', headSha: 'c'.repeat(40), evidenceHeadSha: 'd'.repeat(40),
      dependencies: [{ id: 396, state: 'open' }], checks: [{ name: 'browser', conclusion: 'failure' }] },
  ],
  tasks: [
    { id: 'docs', state: 'blocked', blockerClass: 'engineering', independentReady: true, blocker: 'slow CI' },
    { id: 'protected', state: 'blocked', blockerClass: 'owner_authorization', blocker: 'owner approval missing' },
  ],
  capacity: [{ name: 'runner-pool', used: 9, limit: 10 }],
}, { now });

assert.strictEqual(report.status, 'critical');
assert(report.findings.some(x => x.kind === 'ci_queue_latency'));
assert(report.findings.some(x => x.kind === 'ci_queue_stall'));
assert(report.findings.some(x => x.kind === 'slow_ci_job'));
assert(report.findings.some(x => x.kind === 'possible_flaky_ci'));
assert(report.findings.some(x => x.kind === 'stale_pr_evidence'));
assert(report.findings.some(x => x.kind === 'dependency_wait'));
assert(report.findings.some(x => x.kind === 'hard_gate_failure'));
assert(report.findings.some(x => x.kind === 'recoverable_engineering_block'));
assert(report.findings.some(x => x.kind === 'protected_boundary'));
assert(report.findings.some(x => x.kind === 'capacity_pressure'));
assert.strictEqual(report.mutationPerformed, false);

const protectedFinding = report.findings.find(x => x.kind === 'protected_boundary');
assert.strictEqual(planAutonomousRecovery(protectedFinding, { independentLane: true, pathsVerified: true }).allowed, false);
const independentFinding = report.findings.find(x => x.kind === 'recoverable_engineering_block');
assert.strictEqual(planAutonomousRecovery(independentFinding).allowed, false);
assert.strictEqual(planAutonomousRecovery(independentFinding, { independentLane: true }).decision, 'need_path_evidence');
assert.strictEqual(planAutonomousRecovery(independentFinding, { independentLane: true, pathsVerified: true }).allowed, true);
const continueFinding = Object.assign({}, independentFinding, { autonomy: 'auto_continue_independent_work' });
assert.strictEqual(planAutonomousRecovery(continueFinding, { independentLane: true }).decision, 'need_path_evidence');
assert.strictEqual(planAutonomousRecovery(continueFinding, { independentLane: true, pathsVerified: true }).allowed, true);
const staleFinding = report.findings.find(x => x.kind === 'stale_pr_evidence');
assert.strictEqual(planAutonomousRecovery(staleFinding, { currentHeadSha: 'c'.repeat(40), evidenceHeadSha: 'd'.repeat(40) }).decision, 'refresh_required');

const retryCandidate = evaluateRetryCandidate({
  failureClass: 'network_transient', attempts: 0, sameHeadSha: true, idempotent: true,
  hardGate: false, securityRelated: false,
});
assert.strictEqual(retryCandidate.decision, 'retry_once_candidate');
assert.strictEqual(retryCandidate.retryNumber, 1);
assert.strictEqual(retryCandidate.mutationPerformed, false);
assert.strictEqual(evaluateRetryCandidate({
  failureClass: 'network_transient', attempts: 1, sameHeadSha: true, idempotent: true,
  hardGate: false, securityRelated: false,
}).allowed, false);
assert.strictEqual(evaluateRetryCandidate({
  failureClass: 'network_transient', attempts: 0, sameHeadSha: false, idempotent: true,
  hardGate: false, securityRelated: false,
}).allowed, false);
assert.strictEqual(evaluateRetryCandidate({
  failureClass: 'security', attempts: 0, sameHeadSha: true, idempotent: true,
  hardGate: true, securityRelated: true,
}).allowed, false);
assert.strictEqual(evaluateRetryCandidate({
  failureClass: 'network_transient', attempts: 0, sameHeadSha: true, idempotent: true,
  securityRelated: false,
}).allowed, false, 'missing hardGate evidence must not permit retry');
assert.strictEqual(evaluateRetryCandidate({
  failureClass: 'network_transient', attempts: 0, sameHeadSha: true, idempotent: true,
  hardGate: false,
}).allowed, false, 'missing securityRelated evidence must not permit retry');

assert.throws(() => analyzeBottlenecks({ capacity: [{ name: 'bad', used: -1, limit: 1 }] }, { now }), /capacity/);
assert.throws(() => analyzeBottlenecks({ workflowRuns: 'not-an-array' }, { now }), /workflowRuns/);

const recovery = planRecovery(report, [
  { id: 'blocked-engineering', paths: ['src/blocked.js'], dependsOn: [], state: 'blocked', blockerClass: 'engineering' },
  { id: 'independent-docs', paths: ['docs/guide.md'], dependsOn: [], state: 'ready' },
  { id: 'dependent-child', paths: ['src/child.js'], dependsOn: ['blocked-engineering'], state: 'ready' },
  { id: 'owner-gated', paths: ['src/protected.js'], dependsOn: [], state: 'blocked', blockerClass: 'owner_authorization' },
]);
assert.deepStrictEqual(recovery.runnable, ['independent-docs']);
assert(recovery.waiting.some(x => x.id === 'dependent-child' && x.dependencies.includes('blocked-engineering')));
assert(recovery.blocked.some(x => x.id === 'owner-gated'));
assert(recovery.hardStops.some(x => x.kind === 'protected_boundary'));
assert.strictEqual(recovery.mutationPerformed, false);


console.log('repo-bottleneck-engine: CI, flake, dependency, hard-gate, capacity and autonomy-boundary assertions passed');
