'use strict';

// Pure topology planner. It proposes branch/PR structure; it never mutates Git refs.
const SHA = /^[a-f0-9]{40}$/i;

function fail(message) { throw new TypeError(message); }
function fullSha(value, label) {
  if (typeof value !== 'string' || !SHA.test(value)) fail(label + ' must be a full 40-character SHA-1');
}
function stableWorkId(value, label) {
  if (typeof value !== 'string' || !value.trim() || /^#?\\d+$/.test(value.trim()) || /^https?:\\/\\//i.test(value.trim())) fail((label || 'workId') + ' must be a stable work ID, not a PR number or URL');
  return value.trim();
}
function cleanPath(value) {
  if (typeof value !== 'string' || !value.trim()) fail('changed paths must be non-empty strings');
  const path = value.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/\/+/g, '/');
  if (path.startsWith('/') || path.split('/').some(part => part === '..')) fail('unsafe repository path: ' + value);
  const normalized = path.replace(/\/$/, '');
  if (!normalized) fail('changed path normalizes to an empty repository path');
  return normalized;
}
function overlaps(a, b) {
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/');
}
function pairKey(a, b) { return [a, b].sort().join('::'); }

function planRepositoryTopology(items) {
  if (!Array.isArray(items) || items.length === 0) fail('work items must be a non-empty array');
  const byId = new Map();
  for (const raw of items) {
    if (!raw) fail('work item is required');
    stableWorkId(raw.id, 'work item id');
    if (byId.has(raw.id)) fail('duplicate work item: ' + raw.id);
    if (!Array.isArray(raw.paths) || !Array.isArray(raw.dependsOn || [])) fail('paths and dependsOn must be arrays');
    const paths = [...new Set(raw.paths.map(cleanPath))].sort();
    const dependsOn = [...new Set(raw.dependsOn || [])];
    for (const dependencyId of dependsOn) stableWorkId(dependencyId, 'dependency ID');
    byId.set(raw.id, { ...raw, paths, dependsOn });
  }

  const missingDependencies = [];
  const children = new Map();
  const indegree = new Map();
  for (const [id, item] of byId) {
    let degree = 0;
    for (const parent of item.dependsOn) {
      if (!byId.has(parent)) {
        missingDependencies.push({ itemId: id, dependencyId: parent });
        continue;
      }
      degree += 1;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(id);
    }
    indegree.set(id, degree);
  }

  const ready = [...byId.keys()].filter(id => indegree.get(id) === 0).sort();
  const order = [];
  while (ready.length) {
    const id = ready.shift();
    order.push(id);
    for (const child of children.get(id) || []) {
      indegree.set(child, indegree.get(child) - 1);
      if (indegree.get(child) === 0) {
        ready.push(child);
        ready.sort();
      }
    }
  }
  // Identify actual cycle members separately from descendants blocked by a cycle.
  const color = new Map();
  const visitStack = [];
  const cycleSet = new Set();
  function visit(id) {
    color.set(id, 1);
    visitStack.push(id);
    for (const parent of byId.get(id).dependsOn) {
      if (!byId.has(parent)) continue;
      const state = color.get(parent) || 0;
      if (state === 0) visit(parent);
      else if (state === 1) {
        const start = visitStack.lastIndexOf(parent);
        for (const member of visitStack.slice(start)) cycleSet.add(member);
      }
    }
    visitStack.pop();
    color.set(id, 2);
  }
  for (const id of byId.keys()) if (!color.has(id)) visit(id);
  const cycleNodes = [...cycleSet].sort();

  const collisions = [];
  const ids = [...byId.keys()].sort();
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const left = byId.get(ids[i]), right = byId.get(ids[j]);
      const shared = [];
      for (const a of left.paths) for (const b of right.paths) if (overlaps(a, b)) shared.push([a, b]);
      if (!shared.length) continue;
      const orderedByDependency = left.dependsOn.includes(right.id) || right.dependsOn.includes(left.id) ||
        hasAncestor(byId, left.id, right.id) || hasAncestor(byId, right.id, left.id);
      collisions.push({
        items: [left.id, right.id],
        sharedPaths: shared,
        orderedByDependency,
        action: orderedByDependency ? 'serialize_in_dependency_order' : 'reserve_path_and_serialize',
      });
    }
  }

    const orderedIds = new Set(order);
  const placementOrder = [...order, ...[...byId.keys()].filter(id => !orderedIds.has(id)).sort()];
  const placements = [];
  for (const id of placementOrder) {
    const item = byId.get(id);
    const parents = item.dependsOn.filter(parent => byId.has(parent));
    const itemCollisions = collisions.filter(c => c.items.includes(id));
    let strategy = 'parallel';
    let base = 'main';
    let reason = 'independent concern with no shared-path collision';
    if (parents.length) {
      strategy = parents.length === 1 ? 'dependency_wait' : 'integration_wait';
      base = 'main';
      reason = 'prerequisites must land on the moving main base before dependent work proceeds; persistent stacked PR bases are forbidden';
    } else if (itemCollisions.length) {
      strategy = 'serialize';
      reason = 'shared path ownership requires a write reservation and ordered integration';
    }

    const foldPeers = [...byId.values()].filter(other =>
      other.id !== id && other.concernKey && other.concernKey === item.concernKey &&
      item.foldable === true && other.foldable === true && other.dependsOn.length === 0 &&
      item.dependsOn.length === 0 && !collisions.some(c => c.items.includes(id) && c.items.includes(other.id))
    ).map(other => other.id).sort();
    if (foldPeers.length && strategy === 'parallel') {
      strategy = 'fold_candidate';
      reason = 'same declared concern, both explicitly foldable, and no shared-path collision';
    }
    placements.push({
      id,
      strategy,
      base,
      reason,
      dependencies: parents,
      sharedPathCollisions: itemCollisions.map(c => c.items),
      foldPeers: [...new Set(foldPeers)],
      mutationAllowed: false,
    });
  }

  const blockedSet = new Set([...cycleNodes, ...missingDependencies.map(x => x.itemId)]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [id, item] of byId) {
      if (blockedSet.has(id)) continue;
      if (item.dependsOn.some(parent => blockedSet.has(parent))) {
        blockedSet.add(id);
        grew = true;
      }
    }
  }
  const blockedItems = [...blockedSet].sort();
  const missingItemIds = new Set(missingDependencies.map(item => item.itemId));
  for (const placement of placements) {
    if (!blockedSet.has(placement.id)) continue;
    placement.strategy = 'blocked';
    placement.reason = cycleSet.has(placement.id)
      ? 'dependency cycle prevents this lane from advancing'
      : missingItemIds.has(placement.id)
        ? 'one or more declared dependencies are missing'
        : 'a prerequisite is blocked or depends on an unresolved prerequisite';
  }
  return {
    ok: missingDependencies.length === 0 && cycleNodes.length === 0,
    order,
    cycleNodes,
    missingDependencies,
    collisions,
    placements,
    blockedItems,
    semantics: {
      parallel: 'independent branches may progress concurrently',
      dependency_wait: 'dependent work waits for its prerequisite to land on live main; its PR base remains main',
      integration_wait: 'multiple prerequisites must land on live main before dependent work proceeds; no permanent integration-parent PR is created',
      serialize: 'shared paths are reserved and writes are ordered',
      fold_candidate: 'suggested consolidation only; review the combined diff before creating one PR',
    },
  };
}

function hasAncestor(byId, candidate, ancestor, seen) {
  const visited = seen || new Set();
  if (visited.has(candidate)) return false;
  visited.add(candidate);
  const item = byId.get(candidate);
  if (!item) return false;
  for (const parent of item.dependsOn) {
    if (parent === ancestor || hasAncestor(byId, parent, ancestor, visited)) return true;
  }
  return false;
}

function evaluateBaseMigration(input) {
  if (!input || typeof input !== 'object') fail('migration input is required');
  fullSha(input.sourceHeadSha, 'sourceHeadSha');
  fullSha(input.currentBaseSha, 'currentBaseSha');
  fullSha(input.targetBaseSha, 'targetBaseSha');
  if (input.mergeBaseSha != null) fullSha(input.mergeBaseSha, 'mergeBaseSha');
  if (input.currentBaseTargetMergeBaseSha != null) {
    fullSha(input.currentBaseTargetMergeBaseSha, 'currentBaseTargetMergeBaseSha');
  }

  if (input.currentBaseSha === input.targetBaseSha) {
    return {
      decision: 'keep_base',
      safeToRetarget: false,
      reason: 'source already targets the requested base',
      invalidatesEvidence: false,
      requiredAfterMove: [],
    };
  }
  const blockers = [];
  if (input.dependencySatisfied !== true) blockers.push('target base dependency is not verified');
  if (input.currentBaseTargetMergeBaseSha !== input.currentBaseSha) {
    blockers.push('current base is not proven as an ancestor of the target base');
  }
  if (input.mergeBaseSha !== input.targetBaseSha) blockers.push('target base is not proven as an ancestor of the source head');
  if (!Array.isArray(input.pathConflicts) || input.pathConflicts.length) blockers.push('changed-path conflicts are present or unknown');
  if (input.sourceHeadSha === input.targetBaseSha) blockers.push('source head and target base are identical; no candidate diff exists');
  if (blockers.length) {
    return {
      decision: 'blocked',
      safeToRetarget: false,
      reason: 'base migration preconditions are not satisfied',
      blockers,
      invalidatesEvidence: true,
      requiredAfterMove: [],
    };
  }
  return {
    decision: 'retarget_candidate',
    safeToRetarget: true,
    reason: 'ancestry and dependency preconditions are proven; this is a proposal, not a branch mutation',
    invalidatesEvidence: true,
    requiredAfterMove: [
      're-fetch source head and target base SHAs',
      'recompute the PR diff and changed-path ownership',
      're-run static, security, regression and trusted-admission checks on the new exact head/base',
      're-evaluate reviews and unresolved conversations',
      're-run Merge Guard and all required status checks',
      'verify the final PR base and head before any merge decision',
    ],
  };
}


/**
 * Reconcile delivery records against the live moving main base.
 * Stable workId and exact SHAs are authoritative; PR numbers are lookup metadata only.
 * This is a read-only classifier; it never retargets or rewrites branches.
 */
function reconcileMovingAncestralBase(input) {
  if (!input || typeof input !== 'object') fail('moving-base input is required');
  fullSha(input.currentMainSha, 'currentMainSha');
  if (input.previousMainSha != null) fullSha(input.previousMainSha, 'previousMainSha');
  if (!Array.isArray(input.pullRequests)) fail('pullRequests must be an array');
  const mainMoved = input.previousMainSha != null && input.previousMainSha !== input.currentMainSha;
  const seen = new Set();
  const pullRequests = input.pullRequests.map(pr => {
    if (!pr || typeof pr.workId !== 'string' || !pr.workId.trim()) fail('each delivery record needs a stable workId; PR numbers are lookup metadata only');
    if (seen.has(pr.workId)) fail('duplicate workId: ' + pr.workId);
    seen.add(pr.workId);
    if (pr.pullRequestNumber != null && (!Number.isSafeInteger(pr.pullRequestNumber) || pr.pullRequestNumber < 1)) fail(pr.workId + '.pullRequestNumber must be a positive integer when supplied');
    if (typeof pr.baseRef !== 'string' || !pr.baseRef.trim()) fail(pr.workId + ': baseRef is required');
    fullSha(pr.baseSha, pr.workId + '.baseSha'); fullSha(pr.headSha, pr.workId + '.headSha'); fullSha(pr.mergeBaseSha, pr.workId + '.mergeBaseSha'); fullSha(pr.compareBaseSha, pr.workId + '.compareBaseSha');
    if (!['ahead', 'behind', 'identical', 'diverged'].includes(pr.compareStatus)) fail(pr.workId + '.compareStatus is invalid');
    if (!Number.isInteger(pr.behindBy) || pr.behindBy < 0) fail(pr.workId + '.behindBy must be a non-negative integer');
    const blockers = []; let state = 'current_ancestry'; let action = 'revalidate_exact_head_checks';
    if (pr.baseRef !== 'main') { state = 'base_mismatch'; action = 'plan_retarget_to_live_main'; blockers.push('delivery record does not target the moving main base'); }
    else if (pr.compareBaseSha !== input.currentMainSha) { state = 'compare_base_stale'; action = 'repeat_compare_against_live_main'; blockers.push('GitHub comparison did not use the exact current main SHA'); }
    else if (pr.baseSha !== input.currentMainSha) { state = 'stale_base_snapshot'; action = 'refresh_live_delivery_and_main_snapshot'; blockers.push('delivery base snapshot does not match current main'); }
    else if (pr.behindBy !== 0 || pr.mergeBaseSha !== input.currentMainSha || pr.compareStatus === 'diverged' || pr.compareStatus === 'behind') { state = 'ancestry_stale'; action = 'integrate_current_main_then_rerun_evidence'; blockers.push('delivery head does not descend from the exact current main base'); }
    const requiresEvidenceRefresh = mainMoved || state !== 'current_ancestry';
    return { workId: pr.workId, pullRequestNumber: pr.pullRequestNumber == null ? null : pr.pullRequestNumber, state, action, blockers, baseRef: pr.baseRef, baseSha: pr.baseSha, headSha: pr.headSha, mergeBaseSha: pr.mergeBaseSha, compareBaseSha: pr.compareBaseSha, compareStatus: pr.compareStatus, behindBy: pr.behindBy, requiresEvidenceRefresh, mergeEligibleFromAncestry: state === 'current_ancestry' && !mainMoved };
  });
  return { ok: pullRequests.every(pr => pr.state === 'current_ancestry') && !mainMoved, currentMainSha: input.currentMainSha, previousMainSha: input.previousMainSha || null, mainMoved, invalidateAllPriorEvidence: mainMoved, pullRequests, policy: 'main SHA and stable workId are authoritative; PR numbers are lookup metadata only', mutationAllowed: false };
}

function scheduleIndependentLanes(items, topology, options = {}) {
  if (!Array.isArray(items)) fail('work items must be an array');
  if (!topology || !Array.isArray(topology.placements) || !Array.isArray(topology.blockedItems)) {
    fail('a complete topology plan is required');
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) fail('scheduler options must be an object');
  const currentMainSha = options.currentMainSha;
  if (currentMainSha != null) fullSha(currentMainSha, 'currentMainSha');
  const byId = new Map();
  for (const item of items) {
    if (!item) fail('each work item needs an id');
    stableWorkId(item.id, 'work item id');
    if (byId.has(item.id)) fail('duplicate work item: ' + item.id);
    byId.set(item.id, item);
  }
  const placementById = new Map(topology.placements.map(item => [item.id, item]));
  const blockedIds = new Set(topology.blockedItems);
  const runnable = [];
  const waiting = [];
  const blocked = [];
  for (const item of items) {
    const placement = placementById.get(item.id);
    if (!placement || blockedIds.has(item.id) || placement.strategy === 'blocked' || item.state === 'blocked') {
      blocked.push(item.id);
      continue;
    }
    const pendingDependencies = (placement.dependencies || []).filter(id => {
      const dependency = byId.get(id);
      return !dependency ||
        dependency.state !== 'merged_and_verified' ||
        !SHA.test(dependency.mergeSha || '') ||
        !SHA.test(dependency.mainSha || '') ||
        dependency.mainSha !== currentMainSha ||
        typeof dependency.evidenceRef !== 'string' || !dependency.evidenceRef.trim();
    });
    if (item.state === 'ready' && pendingDependencies.length) {
      waiting.push({ id: item.id, reason: 'wait for prerequisites to be merged and verified on the exact current main SHA: ' + pendingDependencies.join(', ') });
    } else if (item.state === 'ready' && placement.strategy === 'serialize') {
      waiting.push({ id: item.id, reason: 'shared-path reservation must be acquired before writing' });
    } else if (item.state === 'ready') {
      runnable.push(item.id);
    } else {
      waiting.push({ id: item.id, reason: 'work item is not ready' });
    }
  }
  return { runnable: runnable.sort(), waiting, blocked: blocked.sort() };
}

module.exports = { planRepositoryTopology, evaluateBaseMigration, reconcileMovingAncestralBase, scheduleIndependentLanes, cleanPath, overlaps };
