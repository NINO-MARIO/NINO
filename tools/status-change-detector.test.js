'use strict';

const assert = require('node:assert/strict');
const { hasMeaningfulChange } = require('./status-change-detector');

const sha = 'a'.repeat(40);
const base = {
  repository: { full_name: 'NINO-MARIO/NINO' },
  observed_at: '2026-12-29T10:00:00Z',
  snapshot_main_sha: sha,
  main_consistency: { stable: true, confirmed_main_sha: sha, confirmed_at: '2026-12-29T10:00:01Z' },
  pull_requests: { status: 'Verified', data: [{ number: 532, head_sha: 'b'.repeat(40), updated_at: '2026-12-29T10:00:00Z', exact_head_checks: { status: 'Passed' } }] },
  workflow_runs: { data: { items: [{ id: 99, name: 'NINO Realtime Status Bot', status: 'completed', conclusion: 'success', created_at: '2026-12-29T10:00:00Z' }] } },
  agent_runtime: { observed_at: '2026-12-29T10:00:00Z', agents: [{ agent_id: 'agent-a', received_at: '2026-12-29T10:00:00Z' }] },
};

function check(name, fn) { fn(); console.log('ok   Doraemon change detector: ' + name); }

check('first snapshot is published', () => assert.equal(hasMeaningfulChange(null, base), true));
check('timestamp-only refresh does not create a new log commit', () => {
  const next = structuredClone(base);
  next.observed_at = '2026-12-29T10:05:00Z';
  next.main_consistency.confirmed_at = '2026-12-29T10:05:01Z';
  next.pull_requests.data[0].updated_at = '2026-12-29T10:04:59Z';
  next.agent_runtime.observed_at = '2026-12-29T10:05:00Z';
  next.agent_runtime.agents[0].received_at = '2026-12-29T10:05:00Z';
  next.workflow_runs.data.items.push({ id: 100, name: 'NINO Realtime Status Bot', status: 'completed', conclusion: 'success' });
  assert.equal(hasMeaningfulChange(base, next), false);
});
check('Main SHA movement is meaningful', () => {
  const next = structuredClone(base);
  next.snapshot_main_sha = 'c'.repeat(40);
  next.main_consistency.confirmed_main_sha = 'c'.repeat(40);
  assert.equal(hasMeaningfulChange(base, next), true);
});
check('PR head or check-state movement is meaningful', () => {
  const next = structuredClone(base);
  next.pull_requests.data[0].head_sha = 'd'.repeat(40);
  assert.equal(hasMeaningfulChange(base, next), true);
});
check('external workflow activity is meaningful', () => {
  const next = structuredClone(base);
  next.workflow_runs.data.items.push({ id: 101, name: 'NINO Android APK', conclusion: 'failure' });
  assert.equal(hasMeaningfulChange(base, next), true);
});
check('meaningful inventory and finding changes are preserved', () => {
  const next = structuredClone(base);
  next.agent_runtime.agents[0].capabilities = ['read-only'];
  assert.equal(hasMeaningfulChange(base, next), true);
});
console.log('PASS Doraemon meaningful-change detection');
