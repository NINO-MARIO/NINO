'use strict';

const assert = require('assert');
const cli = require('./repo-work-council-cli.js');

const validCheckpoint = {
  schema_version: 2, checkpoint_id: 'cli-checkpoint-001', task_id: 'cli-task-001',
  repository: 'NINO-MARIO/NINO', branch: 'feat/council',
  base_sha: 'a'.repeat(40), head_sha: 'b'.repeat(40),
  updated_at: '2026-12-23T09:00:00.000Z', risk_tier: 1,
  allowed_paths: ['house/repo-work-council-cli.js'],
  turns: [
    { turn_id: 'raven', sequence: 1, persona_id: 'intj-raven', phase: 'architecture', content: 'Inspect architecture.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: [] },
    { turn_id: 'lumen', sequence: 2, persona_id: 'intp-lumen', phase: 'evidence', content: 'Check live evidence.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: ['raven'] },
    { turn_id: 'vesper', sequence: 3, persona_id: 'entj-vesper', phase: 'planning', content: 'Plan bounded work.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: ['raven', 'lumen'] },
    { turn_id: 'kiro', sequence: 4, persona_id: 'entp-kiro', phase: 'challenge', content: 'Challenge assumptions.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: ['raven', 'lumen', 'vesper'] },
    { turn_id: 'nino', sequence: 5, persona_id: 'nino-synthesis', phase: 'synthesis', content: 'Synthesize evidence.', evidence_refs: ['ev-source'], uncertainties: [], responds_to: ['raven', 'lumen', 'vesper', 'kiro'] },
  ],
  evidence_catalog: [
    { evidence_id: 'ev-source', kind: 'source', reference: 'house/repo-work-council-cli.js', claim: 'CLI exists at exact head.', status: 'verified', observed_at: '2026-12-23T09:00:00.000Z', revision_sha: 'b'.repeat(40) },
  ],
  synthesis: { decision: 'continue', summary: 'Continue only when evidence is live.', next_action: 'inspect', evidence_refs: ['ev-source'], unresolved: [], dissent: [] },
};

module.exports = (async () => {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed++;
    console.log('ok   repo-work-council-cli: ' + name);
  }

  await check('rejects empty and oversized checkpoint input', async () => {
    assert.strictEqual((await cli.run({ input: '' })).exitCode, 2);
    assert.strictEqual((await cli.run({ input: 'x'.repeat(cli.MAX_INPUT_BYTES + 1) })).exitCode, 2);
  });
  await check('rejects malformed checkpoint and required-job JSON', async () => {
    assert.strictEqual((await cli.run({ input: '{' })).exitCode, 2);
    assert.strictEqual((await cli.run({ input: JSON.stringify(validCheckpoint), env: { NINO_COUNCIL_REQUIRED_JOBS_JSON: '[]' } })).exitCode, 2);
  });
  await check('emits a ready report without leaking the token', async () => {
    const fakeCollector = {
      collectAndBuildReport: async (checkpoint, options) => ({
        report: { effective_state: { can_continue: true, can_mark_complete: false, status: 'continue' }, checkpoint_id: checkpoint.checkpoint_id },
        collection: { complete: true, issues: [], observed_items: 1 },
        errors: [],
        seenToken: options.token,
      }),
    };
    const ready = await cli.run({
      input: JSON.stringify(validCheckpoint),
      env: { GITHUB_TOKEN: 'never-print-this-token', NINO_COUNCIL_REQUIRED_JOBS_JSON: '{"9001":["house"]}' },
      collector: fakeCollector,
    });
    assert.strictEqual(ready.exitCode, 0);
    assert.strictEqual(ready.output.ok, true);
    assert.strictEqual(JSON.stringify(ready.output).includes('never-print-this-token'), false);
  });
  await check('returns nonzero for incomplete evidence and preserves owner-required stop', async () => {
    const blockedCollector = {
      collectAndBuildReport: async () => ({
        report: { effective_state: { can_continue: false, can_mark_complete: false, status: 'evidence_incomplete' } },
        collection: { complete: false, issues: [{ reason: 'missing_evidence' }] },
      }),
    };
    const blocked = await cli.run({ input: JSON.stringify(validCheckpoint), env: {}, collector: blockedCollector });
    assert.strictEqual(blocked.exitCode, 3);
    assert.strictEqual(blocked.output.ok, false);

    const owner = await cli.run({
      input: JSON.stringify(validCheckpoint), env: {},
      collector: { collectAndBuildReport: async () => ({
        report: { effective_state: { can_continue: false, can_mark_complete: false, status: 'needs_owner' } },
        collection: { complete: true, issues: [] },
      }) },
    });
    assert.strictEqual(owner.exitCode, 4);
  });
  await check('integrates live PR stack readiness into the five-role checkpoint report', async () => {
    const stackReview = { repository: 'NINO-MARIO/NINO', pull_request_number: 399, target_base_ref: 'main' };
    const fakeStackCollector = {
      collectStackSnapshot: async (request, options) => ({
        ok: true,
        snapshot: { observed_at: '2026-12-23T09:00:00.000Z' },
        report: { synthesis: { decision: 'ready_for_retarget_review', ready_to_retarget: true } },
        seenToken: options.token,
      }),
    };
    const fakeCheckpointCollector = {
      collectAndBuildReport: async checkpoint => ({
        report: { effective_state: { can_continue: true, can_mark_complete: false, status: 'continue' }, checkpoint_id: checkpoint.checkpoint_id },
        collection: { complete: true, issues: [], observed_items: 1 },
      }),
    };
    const input = JSON.stringify({ checkpoint: validCheckpoint, stack_review: stackReview });
    const integrated = await cli.run({
      input, env: { GITHUB_TOKEN: 'do-not-leak' },
      collector: fakeCheckpointCollector, stackCollector: fakeStackCollector,
    });
    assert.strictEqual(integrated.exitCode, 0);
    assert.strictEqual(integrated.output.ok, true);
    assert.strictEqual(integrated.output.report.stack_readiness.synthesis.decision, 'ready_for_retarget_review');
    assert.strictEqual(integrated.output.stack_collection.snapshot.observed_at, '2026-12-23T09:00:00.000Z');
    assert.strictEqual(JSON.stringify(integrated.output).includes('do-not-leak'), false);
    const blocked = await cli.run({
      input, env: {}, collector: fakeCheckpointCollector,
      stackCollector: { collectStackSnapshot: async () => ({
        ok: true, snapshot: { observed_at: '2026-12-23T09:00:00.000Z' },
        report: { synthesis: { decision: 'blocked', ready_to_retarget: false } },
      }) },
    });
    assert.strictEqual(blocked.exitCode, 4);
    assert.strictEqual(blocked.output.ok, false);
    assert.strictEqual(blocked.output.report.stack_readiness.synthesis.decision, 'blocked');
    const mismatch = JSON.stringify({ checkpoint: validCheckpoint, stack_review: {
      repository: 'someone/else', pull_request_number: 399, target_base_ref: 'main',
    } });
    assert.strictEqual((await cli.run({ input: mismatch })).exitCode, 2);
  });
  console.log('PASS ' + passed + ' repository work council CLI checks');
})();
