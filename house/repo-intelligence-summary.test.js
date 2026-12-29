'use strict';
const assert = require('assert');
const { classifySnapshot, formatSummary, latestCompletedScan, MAX_AGE_MS } = require('./repo-intelligence-summary.js');

const now = Date.parse('2026-12-29T08:12:00.000Z');
const sha = '9a1b5b47002d769cd3b00c1157bceab53c49b34a';
function fixture(overrides) {
  return Object.assign({
    schema_version: 1,
    repository: { full_name: 'NINO-MARIO/NINO' },
    observed_at: '2026-12-29T08:11:12.000Z',
    snapshot_main_sha: sha,
    main_consistency: { stable: true, confirmed_main_sha: sha },
    coverage: { completeness: 'Partial', verified_domains: 13, total_domains: 19, limitations: ['protection Unknown, not zero'] },
    pull_requests: { status: 'Verified', data: [{ number: 532, title: 'status integration', url: 'https://github.com/NINO-MARIO/NINO/pull/532', head_sha: 'a'.repeat(40), exact_head_checks: { status: 'Failed', failed: 4, incomplete: 2 } }] },
    workflow_runs: { status: 'Partial', data: { items: [{ name: 'NINO Realtime Status Bot', head_branch: 'main', status: 'completed', conclusion: 'success', html_url: 'https://github.com/NINO-MARIO/NINO/actions/runs/123', created_at: '2026-12-29T08:10:00Z' }] } },
    agent_runtime: { status: 'Unknown', active_count: null },
  }, overrides || {});
}
function check(name, fn) { fn(); console.log('ok   Doraemon House Summary: ' + name); }
function livePulls(number, headSha) {
  return [{ number: number || 532, head: { sha: headSha || 'a'.repeat(40) } }];
}

check('LIVE requires stable internal snapshot, exact live Main SHA, and fresh timestamp', () => {
  const result = classifySnapshot(fixture(), sha, now);
  assert.strictEqual(result.status, 'LIVE');
  assert.ok(result.ageMs >= 0 && result.ageMs < MAX_AGE_MS);
});
check('Main SHA mismatch is OUT OF SYNC', () => {
  assert.strictEqual(classifySnapshot(fixture(), 'b'.repeat(40), now).status, 'OUT OF SYNC');
});
check('snapshot older than five minutes is STALE', () => {
  const data = fixture({ observed_at: '2026-12-29T08:00:00.000Z' });
  assert.strictEqual(classifySnapshot(data, sha, now).status, 'STALE');
});
check('a fresh successful scan keeps an unchanged activity log LIVE', () => {
  const data = fixture({ observed_at: '2026-12-29T07:00:00.000Z' });
  const scan = { status: 'completed', conclusion: 'success', updated_at: '2026-12-29T08:11:30.000Z' };
  const result = classifySnapshot(data, sha, now, scan);
  assert.strictEqual(result.status, 'LIVE');
  assert.strictEqual(result.scanAt, '2026-12-29T08:11:30.000Z');
});
check('failed or unavailable latest scan is UNKNOWN even if an older scan succeeded', () => {
  assert.strictEqual(classifySnapshot(fixture(), sha, now, { status: 'completed', conclusion: 'failure', updated_at: '2026-12-29T08:11:30Z' }).status, 'UNKNOWN');
  assert.strictEqual(classifySnapshot(fixture(), sha, now, { status: 'unavailable' }).status, 'UNKNOWN');
});
check('an in-progress newer scan does not erase the most recent completed successful inspection', () => {
  const latest = latestCompletedScan([
    { status: 'in_progress', conclusion: null, updated_at: '2026-12-29T08:12:00Z' },
    { status: 'completed', conclusion: 'success', updated_at: '2026-12-29T08:11:30Z' },
  ]);
  assert.strictEqual(latest.conclusion, 'success');
  assert.strictEqual(classifySnapshot(fixture(), sha, now, latest).status, 'LIVE');
});
check('the newest completed failure remains UNKNOWN even if an older success exists', () => {
  const latest = latestCompletedScan([
    { status: 'completed', conclusion: 'failure', updated_at: '2026-12-29T08:12:00Z' },
    { status: 'completed', conclusion: 'success', updated_at: '2026-12-29T08:11:30Z' },
  ]);
  assert.strictEqual(classifySnapshot(fixture(), sha, now, latest).status, 'UNKNOWN');
});
check('last successful inspection beyond five minutes is STALE', () => {
  const scan = { status: 'completed', conclusion: 'success', updated_at: '2026-12-29T08:00:00.000Z' };
  assert.strictEqual(classifySnapshot(fixture(), sha, now, scan).status, 'STALE');
});
check('missing feed or live Main verification is UNKNOWN, not zero', () => {
  assert.strictEqual(classifySnapshot(null, sha, now).status, 'UNKNOWN');
  assert.strictEqual(classifySnapshot(fixture(), null, now).status, 'UNKNOWN');
});
check('unstable Main snapshot is UNKNOWN', () => {
  const data = fixture({ main_consistency: { stable: false, confirmed_main_sha: sha } });
  assert.strictEqual(classifySnapshot(data, sha, now).status, 'UNKNOWN');
});
check('invalid or far-future timestamp is UNKNOWN', () => {
  assert.strictEqual(classifySnapshot(fixture({ observed_at: 'not-a-date' }), sha, now).status, 'UNKNOWN');
  assert.strictEqual(classifySnapshot(fixture({ observed_at: '2026-12-29T09:00:00.000Z' }), sha, now).status, 'UNKNOWN');
});
check('wrong repository identity is UNKNOWN', () => {
  const data = fixture({ repository: { full_name: 'someone/else' } });
  assert.strictEqual(classifySnapshot(data, sha, now).status, 'UNKNOWN');
});
check('missing or malformed PR inventory remains Unknown rather than zero', () => {
  for (const inventory of [{ status: 'Verified' }, { status: 'Verified', data: 'not-an-array' }]) {
    const data = fixture({ pull_requests: inventory });
    const md = formatSummary(data, classifySnapshot(data, sha, now), livePulls(1, sha));
    assert.ok(md.includes('Open PR inventory (feed):** Verified · Unknown รายการ'));
  }
});
check('House Summary includes PR exact-head failures and preserves Unknown runtime semantics', () => {
  const md = formatSummary(fixture(), classifySnapshot(fixture(), sha, now), livePulls());
  assert.ok(md.includes('โดราเอมอน'));
  assert.ok(md.includes('LIVE'));
  assert.ok(md.includes('exact-head checks: **Failed · failed 4 · incomplete 2**'));
  assert.ok(md.includes('Agent Runtime:** Unknown'));
  assert.ok(md.includes('active count: Unknown (Unknown ไม่ใช่ 0)'));
  assert.ok(md.includes('13/19 domains'));
  assert.ok(md.includes('protection Unknown, not zero'));
});
check('PR exact-head checks are current only when the live PR head SHA matches', () => {
  const data = fixture();
  const md = formatSummary(data, classifySnapshot(data, sha, now), livePulls());
  assert.ok(md.includes('Live PR head reconciliation:** VERIFIED'));
  assert.ok(md.includes('head: **CURRENT**'));
  assert.ok(md.includes('exact-head checks: **Failed · failed 4 · incomplete 2**'));
});
check('stale PR head suppresses old exact-head check results', () => {
  const data = fixture();
  const md = formatSummary(data, classifySnapshot(data, sha, now), livePulls(532, 'b'.repeat(40)));
  assert.ok(md.includes('Live PR head reconciliation:** OUT OF SYNC'));
  assert.ok(md.includes('head: **STALE HEAD**'));
  assert.ok(md.includes('NOT CURRENT — live head verification STALE HEAD'));
  assert.ok(!md.includes('Failed · failed 4 · incomplete 2'));
});
check('unavailable live PR inventory never presents feed checks as current', () => {
  const data = fixture();
  const md = formatSummary(data, classifySnapshot(data, sha, now), null);
  assert.ok(md.includes('Live PR head reconciliation:** UNKNOWN'));
  assert.ok(md.includes('NOT CURRENT — live head verification UNKNOWN'));
  assert.ok(!md.includes('Failed · failed 4 · incomplete 2'));
});
check('live PR verification failure is reported explicitly', () => {
  const data = fixture();
  const md = formatSummary(data, classifySnapshot(data, sha, now), null, 'HTTP 403');
  assert.ok(md.includes('Live PR head reconciliation:** UNKNOWN'));
  assert.ok(md.includes('HTTP 403'), 'live PR API failure reason must remain visible');
});

check('missing feed renders an explicit UNKNOWN section', () => {
  const md = formatSummary(null, { status: 'UNKNOWN', reason: 'HTTP 404' });
  assert.ok(md.includes('**สถานะ Feed:** UNKNOWN'));
  assert.ok(md.includes('ไม่มีข้อมูลที่อ่านได้'));
});
check('untrusted labels are escaped and non-GitHub URLs are not linked', () => {
  const data = fixture({ pull_requests: { status: 'Verified', data: [{ number: 1, title: '](https://evil.example)', url: 'https://evil.example/path', head_sha: sha, exact_head_checks: {} }] } });
  const md = formatSummary(data, classifySnapshot(data, sha, now));
  assert.ok(md.includes('\\]'));
  assert.ok(!md.includes('](https://evil.example)'));
});
console.log('PASS Doraemon House Summary integration tests');
