'use strict';

// Pure, fail-closed evaluator for evidence-backed GitHub PR stack/base readiness.
// It never mutates refs, retargets PRs, rebases, merges, or treats mergeable as ancestry.
const SHA_RE = /^[a-f0-9]{40}$/i;
const MAX_PRS = 30;

function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function fullSha(value) { return typeof value === 'string' && SHA_RE.test(value); }
function text(value, max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function uniqueStrings(value, max) {
  return Array.isArray(value) && value.length <= max &&
    value.every(item => text(item, 300)) && new Set(value).size === value.length;
}

function validateSnapshot(snapshot) {
  const errors = [];
  if (!isObject(snapshot)) return { ok: false, errors: ['stack snapshot must be an object'] };
  const keys = [
    'schema_version', 'repository', 'root_pr_number', 'target_base_ref', 'target_base_sha',
    'source_pr', 'current_base', 'pull_requests', 'lineage_complete', 'lineage_issues',
    'current_base_to_target', 'target_to_source', 'merged_ancestor_checks', 'path_audit',
    'observed_at',
  ];
  if (Object.keys(snapshot).some(key => !keys.includes(key))) errors.push('stack snapshot contains unknown fields');
  if (snapshot.schema_version !== 1) errors.push('stack snapshot schema_version must be 1');
  if (!text(snapshot.repository, 200) || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(snapshot.repository)) errors.push('repository is invalid');
  if (!Number.isSafeInteger(snapshot.root_pr_number) || snapshot.root_pr_number < 1) errors.push('root_pr_number is invalid');
  if (!text(snapshot.target_base_ref, 200) || !fullSha(snapshot.target_base_sha)) errors.push('target base ref/SHA is invalid');
  if (snapshot.target_base_ref !== 'main') errors.push('the moving ancestral base must be the live main ref');
  if (!text(snapshot.observed_at, 64) || !Number.isFinite(Date.parse(snapshot.observed_at))) errors.push('observed_at is invalid');
  if (typeof snapshot.lineage_complete !== 'boolean') errors.push('lineage_complete must be boolean');
  if (!Array.isArray(snapshot.lineage_issues) || snapshot.lineage_issues.length > 60 ||
      snapshot.lineage_issues.some(item => !text(item, 500))) errors.push('lineage_issues is invalid');
  if (!Array.isArray(snapshot.pull_requests) || snapshot.pull_requests.length < 1 || snapshot.pull_requests.length > MAX_PRS) {
    errors.push('pull_requests must contain 1 to 30 records');
  }
  const seen = new Set();
  (Array.isArray(snapshot.pull_requests) ? snapshot.pull_requests : []).forEach((pr, index) => {
    if (!isObject(pr)) { errors.push('pull_requests[' + index + '] must be an object'); return; }
    const allowed = ['number', 'state', 'merged', 'draft', 'head_ref', 'head_sha', 'base_ref', 'base_sha',
      'merge_commit_sha', 'parent_pr_number', 'base_relation_status', 'changed_paths', 'changed_paths_complete'];
    if (Object.keys(pr).some(key => !allowed.includes(key))) errors.push('pull_requests[' + index + '] has unknown fields');
    if (!Number.isSafeInteger(pr.number) || pr.number < 1 || seen.has(pr.number)) errors.push('pull request number is invalid or duplicated');
    if (!['open', 'closed'].includes(pr.state) || typeof pr.merged !== 'boolean' || typeof pr.draft !== 'boolean') errors.push('pull request state is invalid');
    if (!text(pr.head_ref, 200) || !text(pr.base_ref, 200) || !fullSha(pr.head_sha) || !fullSha(pr.base_sha)) errors.push('pull request refs/SHAs are invalid');
    if (pr.merge_commit_sha !== null && pr.merge_commit_sha !== undefined && !fullSha(pr.merge_commit_sha)) errors.push('merge_commit_sha is invalid');
    if (pr.parent_pr_number !== null && pr.parent_pr_number !== undefined &&
        (!Number.isSafeInteger(pr.parent_pr_number) || pr.parent_pr_number < 1)) errors.push('parent_pr_number is invalid');
    if (!['exact', 'stale', 'ambiguous', 'unresolved', 'none'].includes(pr.base_relation_status)) errors.push('base_relation_status is invalid');
    if (!uniqueStrings(pr.changed_paths, 300) || typeof pr.changed_paths_complete !== 'boolean') errors.push('changed path evidence is invalid');
    seen.add(pr.number);
    const next = Array.isArray(snapshot.pull_requests) ? snapshot.pull_requests[index + 1] : null;
    if (next) {
      if (pr.parent_pr_number !== next.number || pr.base_ref !== next.head_ref) {
        errors.push('pull request chain edge does not match the next parent record');
      }
      if (pr.base_relation_status === 'exact' && pr.base_sha !== next.head_sha) {
        errors.push('exact parent relation does not match the parent head SHA');
      }
      if (pr.base_relation_status === 'stale' && pr.base_sha === next.head_sha) {
        errors.push('stale parent relation unexpectedly matches the parent head SHA');
      }
    } else if (pr.parent_pr_number !== null && pr.parent_pr_number !== undefined) {
      errors.push('last pull request has an unresolved parent edge');
    } else if (pr.base_ref === snapshot.target_base_ref && pr.base_relation_status !== 'none') {
      errors.push('terminal PR must explicitly terminate at the requested target base');
    } else if (pr.base_ref !== snapshot.target_base_ref && pr.base_relation_status !== 'unresolved') {
      errors.push('non-target terminal PR must be marked unresolved');
    }
  });
  if (Array.isArray(snapshot.pull_requests) && snapshot.pull_requests[0] &&
      snapshot.pull_requests[0].number !== snapshot.root_pr_number) errors.push('first pull request must be the requested root PR');
  const source = snapshot.source_pr;
  const current = snapshot.current_base;
  if (!isObject(source) || source.number !== snapshot.root_pr_number || !fullSha(source.head_sha) ||
      !['open', 'closed'].includes(source.state) || typeof source.merged !== 'boolean') errors.push('source_pr snapshot is invalid');
  if (!isObject(current) || !text(current.ref, 200) || !fullSha(current.sha)) errors.push('current_base snapshot is invalid');
  function compare(name, item, expectedBase, expectedHead) {
    const validStatuses = ['ahead', 'behind', 'diverged', 'identical'];
    const countsValid = isObject(item) && Number.isSafeInteger(item.ahead_by) && item.ahead_by >= 0 &&
      Number.isSafeInteger(item.behind_by) && item.behind_by >= 0;
    const statusValid = isObject(item) && validStatuses.includes(item.status);
    const countsStatusMatch = countsValid && statusValid && (
      item.ahead_by > 0 && item.behind_by === 0 ? item.status === 'ahead' :
      item.ahead_by === 0 && item.behind_by > 0 ? item.status === 'behind' :
      item.ahead_by > 0 && item.behind_by > 0 ? item.status === 'diverged' :
      item.ahead_by === 0 && item.behind_by === 0 && item.status === 'identical'
    );
    const mergeBaseValid = isObject(item) && fullSha(item.merge_base_sha);
    const directionConsistent = mergeBaseValid && countsValid &&
      (item.merge_base_sha === expectedBase ? item.behind_by === 0 : item.behind_by > 0);
    if (!isObject(item) || item.base_sha !== expectedBase || item.head_sha !== expectedHead ||
        item.base_commit_sha !== expectedBase || typeof item.files_complete !== 'boolean' ||
        (item.file_count !== null && item.file_count !== undefined &&
          (!Number.isSafeInteger(item.file_count) || item.file_count < 0)) ||
        !countsValid || !statusValid || !countsStatusMatch || !directionConsistent) {
      errors.push(name + ' comparison has mismatched SHAs or inconsistent ancestry/status/count evidence');
    }
  }
  compare('current_base_to_target', snapshot.current_base_to_target, current && current.sha, snapshot.target_base_sha);
  compare('target_to_source', snapshot.target_to_source, snapshot.target_base_sha, source && source.head_sha);
  if (!Array.isArray(snapshot.merged_ancestor_checks) || snapshot.merged_ancestor_checks.length > MAX_PRS) {
    errors.push('merged_ancestor_checks is invalid');
  } else {
    const checkedParents = new Set();
    const parentNumbers = new Set((Array.isArray(snapshot.pull_requests) ? snapshot.pull_requests.slice(1) : []).map(pr => pr && pr.number));
    snapshot.merged_ancestor_checks.forEach((item, index) => {
      const mergeCountsValid = isObject(item) && Number.isSafeInteger(item.ahead_by) && item.ahead_by >= 0 &&
        Number.isSafeInteger(item.behind_by) && item.behind_by >= 0;
      const mergeStatusValid = isObject(item) && ['ahead', 'behind', 'diverged', 'identical'].includes(item.status);
      const mergeStatusConsistent = mergeCountsValid && mergeStatusValid && (
        item.ahead_by > 0 && item.behind_by === 0 ? item.status === 'ahead' :
        item.ahead_by === 0 && item.behind_by > 0 ? item.status === 'behind' :
        item.ahead_by > 0 && item.behind_by > 0 ? item.status === 'diverged' :
        item.ahead_by === 0 && item.behind_by === 0 && item.status === 'identical'
      );
      if (!isObject(item) || !Number.isSafeInteger(item.pr_number) || !fullSha(item.merge_commit_sha) ||
          item.target_sha !== snapshot.target_base_sha || item.base_commit_sha !== item.merge_commit_sha ||
          item.merge_base_sha !== item.merge_commit_sha || !mergeCountsValid || !mergeStatusConsistent ||
          item.behind_by !== 0 || !['ahead', 'identical'].includes(item.status) ||
          checkedParents.has(item.pr_number) || !parentNumbers.has(item.pr_number)) {
        errors.push('merged_ancestor_checks[' + index + '] is invalid, duplicated, or unrelated to the PR chain');
      }
      if (item && Number.isSafeInteger(item.pr_number)) checkedParents.add(item.pr_number);
    });
  }
  const paths = snapshot.path_audit;
  if (!isObject(paths) || typeof paths.complete !== 'boolean' ||
      !Array.isArray(paths.shared_path_review) || paths.shared_path_review.length > 300 ||
      paths.shared_path_review.some(item => !isObject(item) || !text(item.path, 300) ||
        !Array.isArray(item.pull_requests) || item.pull_requests.length < 2 ||
        item.pull_requests.some(n => !Number.isSafeInteger(n)))) {
    errors.push('path_audit is invalid');
  } else if (Array.isArray(snapshot.pull_requests) && isObject(snapshot.current_base_to_target) &&
      isObject(snapshot.target_to_source)) {
    const expectedComplete = snapshot.pull_requests.every(pr => pr && pr.changed_paths_complete === true) &&
      snapshot.current_base_to_target.files_complete === true && snapshot.target_to_source.files_complete === true;
    if (paths.complete && !expectedComplete) errors.push('path_audit claims completeness despite incomplete underlying evidence');
  }
  return { ok: errors.length === 0, errors };
}

function evaluateStackReadiness(snapshot) {
  const checked = validateSnapshot(snapshot);
  if (!checked.ok) return { decision: 'blocked', ready_to_retarget: false, blockers: checked.errors, review_flags: [], required_after_move: [] };
  const blockers = [];
  const reviewFlags = [];
  const root = snapshot.pull_requests[0];
  if (root.state !== 'open' || root.merged || snapshot.source_pr.merged) blockers.push('source PR is not an open, unmerged pull request');
  if (!snapshot.lineage_complete) blockers.push('PR ancestor lineage is incomplete');
  blockers.push(...snapshot.lineage_issues.map(issue => 'lineage: ' + issue));
  if (root.base_ref !== snapshot.current_base.ref || root.base_sha !== snapshot.current_base.sha) {
    blockers.push('source PR current base snapshot is stale or mismatched');
  }
  if (root.head_sha !== snapshot.source_pr.head_sha) blockers.push('source PR head snapshot is inconsistent');
  if (root.base_relation_status === 'stale') blockers.push('source PR base branch no longer matches its parent PR head');
  if (root.base_relation_status === 'ambiguous') blockers.push('source PR base branch maps to multiple possible parent PRs');
  if (root.base_relation_status === 'unresolved') blockers.push('source PR base branch has no verified parent PR or target-base match');
  if (snapshot.current_base.ref === snapshot.target_base_ref) {
    if (snapshot.current_base.sha !== snapshot.target_base_sha) {
      blockers.push('source PR already targets the requested branch but its recorded base SHA differs from the live target branch tip');
      return {
        decision: 'blocked',
        ready_to_retarget: false,
        blockers: [...new Set(blockers)],
        review_flags: reviewFlags,
        reason: 'the requested base ref is already selected, but its exact base commit is stale or inconsistent',
        required_after_move: [],
      };
    }
    return {
      decision: blockers.length ? 'blocked' : 'keep_base',
      ready_to_retarget: false,
      blockers,
      review_flags: reviewFlags,
      reason: blockers.length ? 'current base already equals target but the stack snapshot is inconsistent' : 'source PR already targets the requested base',
      required_after_move: [],
    };
  }
  if (snapshot.current_base_to_target.merge_base_sha !== snapshot.current_base.sha) {
    blockers.push('current base is not proven as an ancestor of the target base');
  }
  if (snapshot.target_to_source.merge_base_sha !== snapshot.target_base_sha) {
    blockers.push('target base is not proven as an ancestor of the source head');
  }
  for (const parent of snapshot.pull_requests.slice(1)) {
    if (!parent.merged || parent.state !== 'closed') blockers.push('ancestor PR #' + parent.number + ' is not merged');
    if (parent.base_relation_status === 'stale') blockers.push('ancestor PR #' + parent.number + ' has a stale parent-base SHA');
    if (parent.base_relation_status === 'ambiguous') blockers.push('ancestor PR #' + parent.number + ' has ambiguous parent lineage');
    if (parent.base_relation_status === 'unresolved') blockers.push('ancestor PR #' + parent.number + ' has no verified parent PR or target-base match');
  }
  const checkedParents = new Map(snapshot.merged_ancestor_checks.map(item => [item.pr_number, item]));
  for (const parent of snapshot.pull_requests.slice(1).filter(pr => pr.merged)) {
    const check = checkedParents.get(parent.number);
    if (!parent.merge_commit_sha || !check || check.merge_commit_sha !== parent.merge_commit_sha ||
        check.merge_base_sha !== parent.merge_commit_sha) {
      blockers.push('target base does not prove inclusion of merged ancestor PR #' + parent.number);
    }
  }
  if (!snapshot.path_audit.complete) blockers.push('changed-path comparison is incomplete; shared-path review cannot be trusted');
  if (snapshot.path_audit.shared_path_review.length) {
    reviewFlags.push('ancestor and source PRs touch shared paths; inspect the target-base diff before retargeting');
  }
  if (blockers.length) {
    return {
      decision: 'blocked',
      ready_to_retarget: false,
      blockers: [...new Set(blockers)],
      review_flags: reviewFlags,
      reason: 'one or more hard ancestry, dependency, or evidence gates remain unresolved',
      required_after_move: [],
    };
  }
  return {
    decision: 'ready_for_retarget_review',
    ready_to_retarget: true,
    blockers: [],
    review_flags: reviewFlags,
    reason: 'exact ancestry, merged dependency inclusion, lineage, and changed-path evidence are verified; this is a review candidate, not a mutation authorization',
    required_after_move: [
      'inspect the complete three-dot diff against the target base',
      're-fetch the exact PR base/head and ancestor graph',
      're-run all required CI, trusted admission, review, and Merge Guard checks on the new base/head',
      'verify unresolved review threads and changed-path ownership',
      'confirm GitHub reports the final intended base and exact head SHA',
    ],
  };
}

function buildFiveRoleReport(snapshot) {
  const evaluation = evaluateStackReadiness(snapshot);
  const root = isObject(snapshot) && Array.isArray(snapshot.pull_requests) ? snapshot.pull_requests[0] : null;
  const chain = isObject(snapshot) && Array.isArray(snapshot.pull_requests) ? snapshot.pull_requests : [];
  const parents = chain.slice(1);
  const repoUrl = snapshot && typeof snapshot.repository === 'string'
    ? 'https://github.com/' + snapshot.repository : null;
  const prUrl = number => repoUrl ? repoUrl + '/pull/' + number : null;
  const compareUrl = (base, head) => repoUrl && fullSha(base) && fullSha(head)
    ? repoUrl + '/compare/' + base + '...' + head : null;
  const parentDependenciesVerified = !!snapshot && parents.every(parent => parent.merged &&
    snapshot.merged_ancestor_checks.some(item => item.pr_number === parent.number &&
      item.merge_commit_sha === parent.merge_commit_sha && item.merge_base_sha === parent.merge_commit_sha &&
      item.behind_by === 0 && ['ahead', 'identical'].includes(item.status)));
  const currentCompare = snapshot && snapshot.current_base_to_target;
  const targetCompare = snapshot && snapshot.target_to_source;
  const references = [
    {
      evidence_id: 'ev-root-pr',
      reference: 'GitHub PR #' + (snapshot && snapshot.root_pr_number || 'unknown'),
      verified: !!root,
      source_urls: root ? [prUrl(root.number)] : [],
      details: root ? {
        state: root.state, merged: root.merged, base_ref: root.base_ref, base_sha: root.base_sha,
        head_ref: root.head_ref, head_sha: root.head_sha,
      } : null,
    },
    {
      evidence_id: 'ev-lineage',
      reference: 'GitHub PR base/head chain',
      verified: !!snapshot && snapshot.lineage_complete && (!snapshot.lineage_issues || snapshot.lineage_issues.length === 0),
      source_urls: chain.map(pr => prUrl(pr.number)).filter(Boolean),
      details: chain.map(pr => ({
        pr_number: pr.number, state: pr.state, merged: pr.merged,
        base_ref: pr.base_ref, base_sha: pr.base_sha,
        head_ref: pr.head_ref, head_sha: pr.head_sha,
        parent_pr_number: pr.parent_pr_number, base_relation_status: pr.base_relation_status,
        merge_commit_sha: pr.merge_commit_sha,
      })),
    },
    {
      evidence_id: 'ev-current-target-ancestry',
      reference: 'compare current base -> target base',
      verified: !!currentCompare && currentCompare.merge_base_sha === (snapshot && snapshot.current_base && snapshot.current_base.sha),
      source_urls: currentCompare ? [compareUrl(currentCompare.base_sha, currentCompare.head_sha)].filter(Boolean) : [],
      details: currentCompare ? {
        base_sha: currentCompare.base_sha, head_sha: currentCompare.head_sha,
        merge_base_sha: currentCompare.merge_base_sha, status: currentCompare.status,
        ahead_by: currentCompare.ahead_by, behind_by: currentCompare.behind_by,
      } : null,
    },
    {
      evidence_id: 'ev-target-head-ancestry',
      reference: 'compare target base -> source head',
      verified: !!targetCompare && targetCompare.merge_base_sha === (snapshot && snapshot.target_base_sha),
      source_urls: targetCompare ? [compareUrl(targetCompare.base_sha, targetCompare.head_sha)].filter(Boolean) : [],
      details: targetCompare ? {
        base_sha: targetCompare.base_sha, head_sha: targetCompare.head_sha,
        merge_base_sha: targetCompare.merge_base_sha, status: targetCompare.status,
        ahead_by: targetCompare.ahead_by, behind_by: targetCompare.behind_by,
      } : null,
    },
    {
      evidence_id: 'ev-parent-merges',
      reference: 'merged ancestor commits included in target base',
      verified: parentDependenciesVerified,
      source_urls: (snapshot && snapshot.merged_ancestor_checks || [])
        .map(item => compareUrl(item.merge_commit_sha, item.target_sha)).filter(Boolean),
      details: (snapshot && snapshot.merged_ancestor_checks || []).map(item => ({
        pr_number: item.pr_number, merge_commit_sha: item.merge_commit_sha,
        target_sha: item.target_sha, merge_base_sha: item.merge_base_sha,
        status: item.status, ahead_by: item.ahead_by, behind_by: item.behind_by,
      })),
    },
    {
      evidence_id: 'ev-paths',
      reference: 'complete changed-path audit',
      verified: !!snapshot && !!snapshot.path_audit && snapshot.path_audit.complete,
      source_urls: chain.map(pr => prUrl(pr.number)).filter(Boolean),
      details: {
        complete: !!(snapshot && snapshot.path_audit && snapshot.path_audit.complete),
        pull_requests: chain.map(pr => ({
          pr_number: pr.number, changed_path_count: Array.isArray(pr.changed_paths) ? pr.changed_paths.length : null,
          changed_paths_complete: pr.changed_paths_complete,
        })),
        shared_path_review: snapshot && snapshot.path_audit ? snapshot.path_audit.shared_path_review : [],
      },
    },
  ];
  const refs = references.filter(item => item.verified).map(item => item.evidence_id);
  const evidenceStatus = new Map(references.map(item => [item.evidence_id, item.verified]));
  const lineageVerified = evidenceStatus.get('ev-lineage') === true &&
    chain.length > 0 &&
    chain.every((pr, index) => index === chain.length - 1
      ? pr && (pr.parent_pr_number === null || pr.parent_pr_number === undefined) &&
        pr.base_ref === snapshot.target_base_ref && pr.base_relation_status === 'none'
      : pr && pr.base_relation_status === 'exact');
  const comparisonsVerified = evidenceStatus.get('ev-current-target-ancestry') === true &&
    evidenceStatus.get('ev-target-head-ancestry') === true &&
    evidenceStatus.get('ev-parent-merges') === true;
  const lineageText = chain.map(pr => '#' + pr.number + ' ' + pr.head_ref + '@' + pr.head_sha +
    ' -> ' + pr.base_ref + '@' + pr.base_sha).join(' | ');
  const comparisonText = [currentCompare, targetCompare].filter(Boolean).map(item =>
    item.base_sha + ' -> ' + item.head_sha + ' (merge-base ' + item.merge_base_sha +
    ', ' + item.status + ', ahead ' + item.ahead_by + ', behind ' + item.behind_by + ')').join('; ');
  const turns = [
    {
      persona: 'Raven', role: 'architecture', status: lineageVerified ? 'verified' : 'incomplete',
      report: lineageVerified
        ? 'Verified PR lineage: ' + lineageText + '. Every child base SHA matches its parent head SHA and the chain terminates at the requested target ref.'
        : 'The PR parent chain is partial or inconsistent; do not treat the observed ancestors as a complete graph. ' + (snapshot && snapshot.lineage_issues || []).join('; '),
      evidence_refs: ['ev-root-pr', 'ev-lineage'],
    },
    {
      persona: 'Lumen', role: 'evidence', status: comparisonsVerified ? 'verified' : 'incomplete',
      report: comparisonsVerified
        ? 'Exact GitHub comparisons: ' + comparisonText + '. Merged-parent inclusion comparisons are separately recorded with their exact SHAs and count/status evidence.'
        : 'One or more exact-SHA comparisons are absent, stale, internally inconsistent, or fail the expected ancestry relation; no ancestry claim is upgraded.',
      evidence_refs: ['ev-current-target-ancestry', 'ev-target-head-ancestry', 'ev-parent-merges'],
    },
    {
      persona: 'Vesper', role: 'delivery', status: evaluation.ready_to_retarget ? 'review_candidate' : 'blocked',
      report: evaluation.ready_to_retarget
        ? 'The graph is eligible for a human diff review; next steps: ' + evaluation.required_after_move.join('; ')
        : 'Do not retarget yet; resolve the listed blockers in parent-first order: ' + evaluation.blockers.join('; '),
      evidence_refs: ['ev-lineage', 'ev-paths'],
    },
    {
      persona: 'Kiro', role: 'adversarial', status: evaluation.blockers.length ? 'challenge' : 'review',
      report: evaluation.blockers.length
        ? 'Counterexample review found hard blockers: ' + evaluation.blockers.join('; ')
        : 'No hard ancestry blocker was found. Remaining review flags: ' + evaluation.review_flags.join('; ') +
          '. Old checks become stale after any base change.',
      evidence_refs: ['ev-root-pr', 'ev-parent-merges', 'ev-paths'],
    },
    {
      persona: 'NINO', role: 'synthesis', status: evaluation.decision,
      report: evaluation.decision + ': ' + evaluation.reason +
        '. Evidence timestamp: ' + (snapshot && snapshot.observed_at || 'unknown') +
        '; target: ' + (snapshot && snapshot.target_base_ref || 'unknown') +
        '@' + (snapshot && snapshot.target_base_sha || 'unknown') + '.',
      evidence_refs: refs,
    },
  ];
  return {
    schema_version: 1,
    execution_model: 'five deterministic evidence projections, not five independent model executions',
    repository: snapshot && snapshot.repository || null,
    root_pr_number: snapshot && snapshot.root_pr_number || null,
    target_base: snapshot && snapshot.target_base_ref || null,
    target_base_sha: snapshot && snapshot.target_base_sha || null,
    observed_at: snapshot && snapshot.observed_at || null,
    evidence: references,
    turns,
    synthesis: evaluation,
  };
}

module.exports = Object.freeze({ validateSnapshot, evaluateStackReadiness, buildFiveRoleReport, MAX_PRS });
