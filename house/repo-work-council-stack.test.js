'use strict';

const assert = require('assert');
const stack = require('./repo-work-council-stack.js');
const github = require('./repo-work-council-stack-github.js');

const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40), d = 'd'.repeat(40), e = 'e'.repeat(40);
const now = '2026-12-23T12:00:00.000Z';

function snapshot(overrides) {
  const value = {
    schema_version: 1, repository: 'NINO-MARIO/NINO', root_pr_number: 20,
    target_base_ref: 'main', target_base_sha: a,
    source_pr: { number: 20, head_sha: e, state: 'open', merged: false, mergeable: true },
    current_base: { ref: 'parent-branch', sha: b },
    pull_requests: [
      { number: 20, state: 'open', merged: false, draft: false, head_ref: 'child', head_sha: e,
        base_ref: 'parent-branch', base_sha: b, merge_commit_sha: null, parent_pr_number: 10,
        base_relation_status: 'exact', changed_paths: ['src/child.js'], changed_paths_complete: true },
      { number: 10, state: 'closed', merged: true, draft: false, head_ref: 'parent-branch', head_sha: b,
        base_ref: 'main', base_sha: a, merge_commit_sha: d, parent_pr_number: null,
        base_relation_status: 'none', changed_paths: ['src/parent.js'], changed_paths_complete: true },
    ],
    lineage_complete: true, lineage_issues: [],
    current_base_to_target: { base_sha: b, head_sha: a, base_commit_sha: b, merge_base_sha: b, status: 'ahead', ahead_by: 3, behind_by: 0, files_complete: true },
    target_to_source: { base_sha: a, head_sha: e, base_commit_sha: a, merge_base_sha: a, status: 'ahead', ahead_by: 2, behind_by: 0, files_complete: true },
    merged_ancestor_checks: [{ pr_number: 10, merge_commit_sha: d, target_sha: a, base_commit_sha: d, merge_base_sha: d, status: 'ahead', ahead_by: 1, behind_by: 0 }],
    path_audit: { complete: true, shared_path_review: [] },
    observed_at: now,
  };
  return Object.assign(value, overrides || {});
}

function response(value, status, link) {
  return { ok: status === undefined || status === 200, status: status || 200,
    headers: { get: name => name === 'link' ? (link || null) : null }, json: async () => value };
}
function fixtureFetch(overrides) {
  const calls = [];
  const root = {
    number: 20, state: 'open', merged: false, draft: false, mergeable: true,
    head: { ref: 'child', sha: e, repo: { full_name: 'NINO-MARIO/NINO' } },
    base: { ref: 'parent-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
    merge_commit_sha: null,
  };
  const parent = {
    number: 10, state: 'closed', merged_at: now, draft: false, merge_commit_sha: d,
    head: { ref: 'parent-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
    base: { ref: 'main', sha: a, repo: { full_name: 'NINO-MARIO/NINO' } },
  };
  const headerOverrides = overrides && overrides.__headers || {};
  const values = Object.assign({
    '/pulls/20': root,
    '/pulls/10': parent,
    '/pulls?state=all&per_page=100&page=1': [root, parent],
    '/pulls/20/files?per_page=100&page=1': [{ filename: 'src/child.js' }],
    '/pulls/10/files?per_page=100&page=1': [{ filename: 'src/parent.js' }],
    '/branches/main': { name: 'main', commit: { sha: a } },
    ['/compare/' + b + '...' + a]: { status: 'ahead', ahead_by: 3, behind_by: 0, base_commit: { sha: b }, merge_base_commit: { sha: b }, files: [{ filename: 'src/base.js' }] },
    ['/compare/' + a + '...' + e]: { status: 'ahead', ahead_by: 2, behind_by: 0, base_commit: { sha: a }, merge_base_commit: { sha: a }, files: [{ filename: 'src/child.js' }] },
    ['/compare/' + d + '...' + a]: { status: 'ahead', ahead_by: 1, behind_by: 0, base_commit: { sha: d }, merge_base_commit: { sha: d }, files: [] },
  }, overrides || {});
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const path = url.replace('https://api.github.com/repos/NINO-MARIO/NINO', '');
    if (Object.prototype.hasOwnProperty.call(values, path)) {
      const value = typeof values[path] === 'function' ? values[path]() : values[path];
      return response(value, 200, headerOverrides[path]);
    }
    return response({ message: 'Not Found' }, 404);
  };
  return { fetchImpl, calls };
}

let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log('ok   repo-work-council-stack: ' + name); }

module.exports = (async () => {
await check('accepts exact forward ancestry, merged parent inclusion, complete paths', () => {
  const result = stack.evaluateStackReadiness(snapshot());
  assert.strictEqual(result.decision, 'ready_for_retarget_review');
  assert.strictEqual(result.ready_to_retarget, true);
  assert.strictEqual(result.required_after_move.length >= 4, true);
});
await check('blocks an open ancestor even when GitHub mergeable is true and checks are green', () => {
  const s = snapshot();
  s.pull_requests[1].state = 'open';
  s.pull_requests[1].merged = false;
  s.pull_requests[1].merge_commit_sha = null;
  s.merged_ancestor_checks = [];
  assert.strictEqual(stack.evaluateStackReadiness(s).decision, 'blocked');
});
await check('blocks a non-target base ref with no verified parent even when its SHA matches the target', () => {
  const s = snapshot();
  s.pull_requests = [Object.assign({}, s.pull_requests[0], {
    base_ref: 'release', base_sha: a, parent_pr_number: null, base_relation_status: 'unresolved',
  })];
  s.current_base = { ref: 'release', sha: a };
  s.current_base_to_target = {
    base_sha: a, head_sha: a, base_commit_sha: a, merge_base_sha: a,
    status: 'identical', ahead_by: 0, behind_by: 0, files_complete: true, file_count: 0,
  };
  s.merged_ancestor_checks = [];
  s.lineage_complete = false;
  s.lineage_issues = ['non-target base has no uniquely identified parent'];
  const result = stack.evaluateStackReadiness(s);
  assert.strictEqual(result.decision, 'blocked');
  assert(result.blockers.includes('PR ancestor lineage is incomplete'));
  assert(result.blockers.some(item => item.includes('no verified parent PR or target-base match')));
});
await check('blocks a stale SHA when the requested base ref is already selected', () => {
  const s = snapshot();
  s.pull_requests = [Object.assign({}, s.pull_requests[0], {
    base_ref: 'main', parent_pr_number: null, base_relation_status: 'none',
  })];
  s.current_base = { ref: 'main', sha: b };
  s.merged_ancestor_checks = [];
  const result = stack.evaluateStackReadiness(s);
  assert.strictEqual(result.decision, 'blocked');
  assert(result.blockers.includes('source PR already targets the requested branch but its recorded base SHA differs from the live target branch tip'));
});
await check('rejects compare status/count contradictions even when the merge-base SHA appears to prove ancestry', () => {
  const s = snapshot();
  s.current_base_to_target.status = 'behind';
  s.current_base_to_target.ahead_by = 0;
  s.current_base_to_target.behind_by = 4;
  const result = stack.evaluateStackReadiness(s);
  assert.strictEqual(result.decision, 'blocked');
  assert(result.blockers.some(item => item.includes('inconsistent ancestry/status/count evidence')));
  const t = snapshot();
  t.merged_ancestor_checks[0].status = 'behind';
  t.merged_ancestor_checks[0].ahead_by = 0;
  t.merged_ancestor_checks[0].behind_by = 1;
  assert.strictEqual(stack.evaluateStackReadiness(t).decision, 'blocked');
});
await check('blocks backwards base movement', () => {
  const s = snapshot({ current_base_to_target: { base_sha: b, head_sha: a, base_commit_sha: b, merge_base_sha: a, status: 'behind', ahead_by: 0, behind_by: 3, files_complete: true } });
  assert(stack.evaluateStackReadiness(s).blockers.includes('current base is not proven as an ancestor of the target base'));
});
await check('blocks target that is not an ancestor of source head', () => {
  const s = snapshot({ target_to_source: { base_sha: a, head_sha: e, base_commit_sha: a, merge_base_sha: b, status: 'diverged', ahead_by: 2, behind_by: 1, files_complete: true } });
  assert(stack.evaluateStackReadiness(s).blockers.includes('target base is not proven as an ancestor of the source head'));
});
await check('blocks stale parent branch head and incomplete lineage', () => {
  const s = snapshot();
  s.pull_requests[0].base_relation_status = 'stale';
  s.pull_requests[1].head_sha = c;
  assert(stack.evaluateStackReadiness(s).blockers.includes('source PR base branch no longer matches its parent PR head'));
  s.lineage_complete = false;
  assert(stack.evaluateStackReadiness(s).blockers.includes('PR ancestor lineage is incomplete'));
});
await check('blocks missing merge commit inclusion and incomplete changed paths', () => {
  const s = snapshot({ merged_ancestor_checks: [], path_audit: { complete: false, shared_path_review: [] } });
  const result = stack.evaluateStackReadiness(s);
  assert(result.blockers.some(x => x.includes('does not prove inclusion')));
  assert(result.blockers.includes('changed-path comparison is incomplete; shared-path review cannot be trusted'));
});
await check('keeps shared-path overlaps as explicit review flags, not fabricated conflicts', () => {
  const s = snapshot({ path_audit: { complete: true, shared_path_review: [{ path: 'src/shared.js', pull_requests: [10, 20] }] } });
  const result = stack.evaluateStackReadiness(s);
  assert.strictEqual(result.decision, 'ready_for_retarget_review');
  assert.strictEqual(result.review_flags.length, 1);
});
await check('Lumen cannot claim verified comparisons when a merged ancestor inclusion check is missing', () => {
  const report = stack.buildFiveRoleReport(snapshot({ merged_ancestor_checks: [] }));
  assert.strictEqual(report.turns.find(turn => turn.persona === 'Lumen').status, 'incomplete');
  assert.strictEqual(report.turns.find(turn => turn.persona === 'NINO').status, 'blocked');
});
await check('rejects path-audit completeness that contradicts per-PR or compare evidence', () => {
  const s = snapshot();
  s.pull_requests[0].changed_paths_complete = false;
  assert(stack.validateSnapshot(s).errors.includes('path_audit claims completeness despite incomplete underlying evidence'));
  const t = snapshot();
  t.current_base_to_target.files_complete = false;
  assert(stack.validateSnapshot(t).errors.includes('path_audit claims completeness despite incomplete underlying evidence'));
});
await check('blocks a terminal ancestor whose base is neither the target nor a verified parent', () => {
  const s = snapshot();
  s.pull_requests[1].base_ref = 'orphan-branch';
  s.pull_requests[1].base_relation_status = 'unresolved';
  s.lineage_complete = true;
  s.lineage_issues = [];
  const result = stack.evaluateStackReadiness(s);
  assert.strictEqual(result.decision, 'blocked');
  assert(result.blockers.includes('ancestor PR #10 has no verified parent PR or target-base match'));
  const report = stack.buildFiveRoleReport(s);
  assert.strictEqual(report.turns.find(turn => turn.persona === 'Raven').status, 'incomplete');
  assert.strictEqual(report.turns.find(turn => turn.persona === 'NINO').status, 'blocked');
});
await check('five roles report only deterministic evidence projections', () => {
  const report = stack.buildFiveRoleReport(snapshot());
  assert.strictEqual(report.turns.length, 5);
  assert.deepStrictEqual(report.turns.map(x => x.persona), ['Raven', 'Lumen', 'Vesper', 'Kiro', 'NINO']);
  assert(report.execution_model.includes('not five independent'));
  assert(report.turns.every(turn => Array.isArray(turn.evidence_refs) && turn.evidence_refs.length > 0));
  assert(report.evidence.every(item => Array.isArray(item.source_urls) && item.details !== undefined));
  assert.strictEqual(report.evidence.find(item => item.evidence_id === 'ev-root-pr').source_urls[0],
    'https://github.com/NINO-MARIO/NINO/pull/20');
  assert.strictEqual(report.evidence.find(item => item.evidence_id === 'ev-current-target-ancestry').source_urls[0],
    'https://github.com/NINO-MARIO/NINO/compare/' + b + '...' + a);
  assert.strictEqual(report.evidence.find(item => item.evidence_id === 'ev-parent-merges').details[0].merge_commit_sha, d);
  assert(report.turns.find(turn => turn.persona === 'Raven').report.includes(e));
  assert(report.turns.find(turn => turn.persona === 'Lumen').report.includes('ahead 3, behind 0'));
  const blocked = snapshot();
  blocked.pull_requests[1].state = 'open';
  blocked.pull_requests[1].merged = false;
  blocked.pull_requests[1].merge_commit_sha = null;
  blocked.merged_ancestor_checks = [];
  const blockedReport = stack.buildFiveRoleReport(blocked);
  assert.strictEqual(blockedReport.turns.find(turn => turn.persona === 'Vesper').status, 'blocked');
  assert.strictEqual(blockedReport.turns.find(turn => turn.persona === 'Kiro').status, 'challenge');
  assert.strictEqual(blockedReport.turns.find(turn => turn.persona === 'NINO').status, 'blocked');
});
await check('blocks a non-target base branch with no uniquely identified parent PR', async () => {
  const fixture = fixtureFetch({
    '/pulls?state=all&per_page=100&page=1': [
      {
        number: 20, state: 'open', merged: false, draft: false, mergeable: true,
        head: { ref: 'child', sha: e, repo: { full_name: 'NINO-MARIO/NINO' } },
        base: { ref: 'orphan-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
        merge_commit_sha: null,
      },
    ],
    '/pulls/20': {
      number: 20, state: 'open', merged: false, draft: false, mergeable: true,
      head: { ref: 'child', sha: e, repo: { full_name: 'NINO-MARIO/NINO' } },
      base: { ref: 'orphan-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
      merge_commit_sha: null,
    },
  });
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.report.synthesis.decision, 'blocked');
  assert.strictEqual(result.snapshot.lineage_complete, false);
  assert(result.snapshot.lineage_issues.some(x => x.includes('has no uniquely identified parent PR or target-base match')));
  assert.strictEqual(result.snapshot.pull_requests[0].base_relation_status, 'unresolved');
});
await check('live collector reads PR ancestry, target branch and exact comparisons without writes', async () => {
  const fixture = fixtureFetch();
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.report.synthesis.decision, 'ready_for_retarget_review');
  assert(fixture.calls.every(call => call.init.method === 'GET'));
  assert(fixture.calls.some(call => call.url.includes('/compare/' + b + '...' + a)));
});
await check('does not mark a short PR listing complete when GitHub advertises another page', async () => {
  const fixture = fixtureFetch({ __headers: {
    '/pulls?state=all&per_page=100&page=1': '<https://api.github.com/repos/NINO-MARIO/NINO/pulls?state=all&per_page=100&page=2>; rel="next"',
  } });
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, false);
  assert(result.errors.some(x => x.includes('github_api_http_404')));
});
await check('does not mark a short changed-file page complete when GitHub advertises another page', async () => {
  const fixture = fixtureFetch({ __headers: {
    '/pulls/20/files?per_page=100&page=1': '<https://api.github.com/repos/NINO-MARIO/NINO/pulls/20/files?per_page=100&page=2>; rel="next"',
  } });
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, false);
  assert(result.errors.some(x => x.includes('github_api_http_404')));
});
await check('live collector blocks stale parent SHA despite mergeable metadata', async () => {
  const fixture = fixtureFetch({
    '/pulls?state=all&per_page=100&page=1': [
      { number: 20, state: 'open', merged: false, draft: false,
        head: { ref: 'child', sha: e, repo: { full_name: 'NINO-MARIO/NINO' } },
        base: { ref: 'parent-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } } },
      { number: 10, state: 'closed', merged_at: now, merge_commit_sha: d, draft: false,
        head: { ref: 'parent-branch', sha: c, repo: { full_name: 'NINO-MARIO/NINO' } },
        base: { ref: 'main', sha: a, repo: { full_name: 'NINO-MARIO/NINO' } } },
    ],
  });
  const result = await github.collectStackSnapshot({ repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main' },
    { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, true);
  assert(result.report.synthesis.blockers.some(x => x.includes('does not match parent PR')));
});
await check('rejects non-GitHub API hosts and malformed requests without network access', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; throw new Error('unexpected'); };
  assert.strictEqual((await github.collectStackSnapshot({ repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main' },
    { fetchImpl, apiBase: 'https://example.com' })).ok, false);
  assert.strictEqual((await github.collectStackSnapshot({ repository: '../escape', pull_request_number: 20, target_base_ref: 'main' },
    { fetchImpl })).ok, false);
  assert.strictEqual((await github.collectStackSnapshot({ repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: '../main' },
    { fetchImpl })).ok, false);
  assert.strictEqual((await github.collectStackSnapshot({ repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main', extra: true },
    { fetchImpl })).ok, false);
  assert.strictEqual(called, false);
});

await check('blocks when the repository PR listing changes during parent discovery', async () => {
  let listingReads = 0;
  const root = {
    number: 20, state: 'open', merged: false, draft: false, mergeable: true,
    head: { ref: 'child', sha: e, repo: { full_name: 'NINO-MARIO/NINO' } },
    base: { ref: 'parent-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
    merge_commit_sha: null,
  };
  const parent = {
    number: 10, state: 'closed', merged_at: now, draft: false, merge_commit_sha: d,
    head: { ref: 'parent-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
    base: { ref: 'main', sha: a, repo: { full_name: 'NINO-MARIO/NINO' } },
  };
  const newlyAmbiguous = {
    number: 11, state: 'open', merged: false, draft: false, merge_commit_sha: null,
    head: { ref: 'parent-branch', sha: c, repo: { full_name: 'NINO-MARIO/NINO' } },
    base: { ref: 'main', sha: a, repo: { full_name: 'NINO-MARIO/NINO' } },
  };
  const fixture = fixtureFetch({
    '/pulls?state=all&per_page=100&page=1': () => (++listingReads === 1 ? [root, parent] : [root, parent, newlyAmbiguous]),
  });
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.report.synthesis.decision, 'blocked');
  assert(result.report.synthesis.blockers.includes('PR ancestor lineage is incomplete'));
  assert(result.snapshot.lineage_issues.includes('repository PR listing changed during evidence collection'));
});
await check('live collector blocks a target branch that moves during collection', async () => {
  let reads = 0;
  const fixture = fixtureFetch({
    '/branches/main': () => ({ name: 'main', commit: { sha: ++reads === 1 ? a : c } }),
  });
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, true);
  assert(result.report.synthesis.blockers.includes('PR ancestor lineage is incomplete'));
  assert(result.report.synthesis.blockers.some(x => x.includes('target base branch moved during evidence collection')));
});
await check('live collector blocks a source PR that changes during collection', async () => {
  let reads = 0;
  const fixture = fixtureFetch({
    '/pulls/20': () => {
      reads++;
      const root = {
        number: 20, state: 'open', merged: false, draft: false, mergeable: true,
        head: { ref: 'child', sha: reads === 1 ? e : c, repo: { full_name: 'NINO-MARIO/NINO' } },
        base: { ref: 'parent-branch', sha: b, repo: { full_name: 'NINO-MARIO/NINO' } },
        merge_commit_sha: null,
      };
      return root;
    },
  });
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'main',
  }, { fetchImpl: fixture.fetchImpl, now: () => now });
  assert.strictEqual(result.ok, true);
  assert(result.report.synthesis.blockers.includes('PR ancestor lineage is incomplete'));
  assert(result.report.synthesis.blockers.some(x => x.includes('PR #20 changed during evidence collection')));
});
await check('rejects a retired feature branch as the requested ancestral target', async () => {
  const s = snapshot({ target_base_ref: 'retired-parent' });
  assert(stack.validateSnapshot(s).errors.includes('the moving ancestral base must be the live main ref'));
  const result = await github.collectStackSnapshot({
    repository: 'NINO-MARIO/NINO', pull_request_number: 20, target_base_ref: 'retired-parent',
  }, { fetch: async () => { throw new Error('must not fetch for a retired target'); } });
  assert.strictEqual(result.ok, false);
  assert(result.errors.some(x => x.includes('live main target_base_ref')));
});
console.log('PASS ' + passed + ' Council PR stack assertions');
})();
