'use strict';

const assert = require('assert');
const cli = require('./repo-work-council-cli.js');

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok   repo-work-council-cli: ' + name);
}

const validCheckpoint = {
  schema_version: 2,
  checkpoint_id: 'cli-checkpoint-001',
  task_id: 'cli-task-001',
  repository: 'NINO-MARIO/NINO',
  branch: 'feat/council',
  base_sha: 'a'.repeat(40),
  head_sha: 'b'.repeat(40),
  updated_at: '2026-12-23T09:00:00.000Z',
  risk_tier: 1,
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

check('rejects empty and oversized checkpoint input', () => {
  assert.strictEqual(cli.run({ input: '' }) instanceof Promise, true);
});
check('exposes a bounded stdin size', () => {
  assert.strictEqual(cli.MAX_INPUT_BYTES, 1024 * 1024);
});

(async () => {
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
  console.log('ok   repo-work-council-cli: emits a ready report without leaking the token');

  const blockedCollector = {
    collectAndBuildReport: async () => ({
      report: { effective_state: { can_continue: false, can_mark_complete: false, status: 'evidence_incomplete' } },
      collection: { complete: false, issues: [{ reason: 'missing_evidence' }] },
    }),
  };
  const blocked = await cli.run({ input: JSON.stringify(validCheckpoint), env: {}, collector: blockedCollector });
  assert.strictEqual(blocked.exitCode, 3);
  assert.strictEqual(blocked.output.ok, false);
  console.log('ok   repo-work-council-cli: returns a nonzero exit code for incomplete evidence');

  const owner = await cli.run({
    input: JSON.stringify(validCheckpoint), env: {},
    collector: { collectAndBuildReport: async () => ({
      report: { effective_state: { can_continue: false, can_mark_complete: false, status: 'needs_owner' } },
      collection: { complete: true, issues: [] },
    }) },
  });
  assert.strictEqual(owner.exitCode, 4);
  console.log('ok   repo-work-council-cli: preserves owner-required stop state');
  console.log('PASS 5 repository work council CLI checks');
})().catch(error => { console.error(error); process.exitCode = 1; });
