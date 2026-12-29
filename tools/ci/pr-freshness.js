#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const MAX_PR_PAGES = 20;
const COMPARE_CONCURRENCY = 5;
// Read-only moving-base monitor. Every active PR is compared to the live main ref;
// historical PR identities and feature-branch parents are never authoritative.
function assessPullRequest({ eventBaseRef = 'main', eventBaseSha = null, eventHeadSha = null, liveBaseSha, comparison }) {
  if (!/^[0-9a-f]{40}$/i.test(String(liveBaseSha || ''))) throw new Error('live main SHA is missing or malformed');
  if (!comparison || !['ahead', 'behind', 'identical', 'diverged'].includes(comparison.status)) throw new Error('GitHub compare response is missing or malformed');
  const behindBy = Number(comparison.behind_by);
  if (!Number.isInteger(behindBy) || behindBy < 0) throw new Error('GitHub compare response has an invalid behind_by value');
  const compareBaseSha = comparison.base_commit && comparison.base_commit.sha;
  const mergeBaseSha = comparison.merge_base_commit && comparison.merge_base_commit.sha;
  const headSha = comparison.requested_head_sha;
  if (!/^[0-9a-f]{40}$/i.test(String(compareBaseSha || ''))) throw new Error('GitHub compare response has no verifiable base SHA');
  if (!/^[0-9a-f]{40}$/i.test(String(mergeBaseSha || ''))) throw new Error('GitHub compare response has no verifiable merge-base SHA');
  if (!/^[0-9a-f]{40}$/i.test(String(headSha || ''))) throw new Error('GitHub compare request is not bound to a verifiable exact head SHA');
  if (eventHeadSha && eventHeadSha !== headSha) throw new Error('GitHub compare request does not match the exact PR head SHA');

  const reasons = [];
  const baseSnapshotDrift = Boolean(eventBaseSha && eventBaseSha !== liveBaseSha);
  let state = 'current';
  let action = 'continue_normal_checks';
  if (eventBaseRef !== 'main') {
    state = 'base_mismatch';
    action = 'retarget_to_main_through_owner_lane';
    reasons.push('PR does not target the moving main base');
  } else if (compareBaseSha !== liveBaseSha) {
    state = 'comparison_unstable';
    action = 'retry_with_fresh_snapshot';
    reasons.push('GitHub comparison did not use the exact current main SHA');
  } else if (behindBy > 0 || mergeBaseSha !== liveBaseSha || comparison.status === 'behind' || comparison.status === 'diverged') {
    state = 'ancestry_stale';
    action = 'integrate_main_then_refresh_exact_head_checks';
    reasons.push('PR head does not descend from the exact current main base');
  } else if (comparison.status === 'identical') {
    state = 'no_diff';
    action = 'verify_pr_has_no_unintended_empty_change';
    reasons.push('PR head is identical to current main; no change is waiting to merge');
  }
  // Event base SHA is historical evidence. A live compare against the exact current main
  // is authoritative, so an old queued event must not create a false stale verdict.
  if (baseSnapshotDrift) reasons.push('event base snapshot was older than live main; live ancestry comparison supersedes it');
  return {
    stale: state === 'base_mismatch' || state === 'ancestry_stale',
    state, action, reasons, behindBy, status: comparison.status, mergeBaseSha,
    compareBaseSha, baseRef: eventBaseRef, eventBaseSha, liveBaseSha,
    baseSnapshotDrift, headSha,
  };
}
function apiUrl(repo, path) { return 'https://api.github.com/repos/' + repo + '/' + path; }
async function githubJson(url, token) {
  const response = await fetch(url, {headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'NINO-CI-Freshness-Watchdog'},signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error('GitHub API ' + response.status + ' for ' + url);
  return response.json();
}
function writeSummary(markdown) { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + '\n'); }
async function compareToMain(repo, headSha, token) {
  if(!/^[0-9a-f]{40}$/i.test(String(headSha||''))) throw new Error('Requested PR head SHA is malformed');
  const comparison=await githubJson(apiUrl(repo,'compare/main...'+encodeURIComponent(headSha)),token);
  // GitHub's Compare REST response has base_commit and merge_base_commit, but no top-level head_commit.
  // The requested head is anchored by the exact SHA in the compare URL and the caller's PR snapshot.
  return Object.assign({},comparison,{requested_head_sha:headSha});
}
async function readLiveMainSha(repo,token) {
  const branch=await githubJson(apiUrl(repo,'branches/main'),token);
  const sha=branch.commit&&branch.commit.sha;
  if(!/^[0-9a-f]{40}$/i.test(String(sha||''))) throw new Error('Live main ref did not return a valid commit SHA');
  return sha;
}
function inventoryFingerprint(prs) {
  return JSON.stringify(prs.map(pr=>({
    number:pr.number,baseRef:pr.base&&pr.base.ref,baseSha:pr.base&&pr.base.sha,
    headSha:pr.head&&pr.head.sha,state:pr.state
  })).sort((a,b)=>a.number-b.number));
}
async function listAllOpenPullRequests(repo, token) {
  const all = [];
  for (let page = 1; page <= MAX_PR_PAGES; page += 1) {
    const batch = await githubJson(apiUrl(repo,'pulls?state=open&per_page=100&page='+page),token);
    if (!Array.isArray(batch)) throw new Error('GitHub open-PR page is malformed');
    all.push(...batch);
    if (batch.length < 100) return all;
  }
  throw new Error('Open PR inventory exceeds the bounded pagination limit; scan is incomplete');
}
async function run() {
  const repo=process.env.GH_REPO, token=process.env.GH_TOKEN, eventName=process.env.GH_EVENT_NAME, eventPath=process.env.GH_EVENT_PATH;
  if(!repo||!token||!eventName||!eventPath) throw new Error('Required GitHub Actions environment is missing');
  const event=JSON.parse(fs.readFileSync(eventPath,'utf8'));
  const main=await githubJson(apiUrl(repo,'branches/main'),token);
  const liveMainSha=main.commit&&main.commit.sha;
  if(!/^[0-9a-f]{40}$/i.test(String(liveMainSha||''))) throw new Error('Live main ref did not return a valid commit SHA');
  if(eventName==='pull_request_target') {
    const pr=event.pull_request;
    if(!pr||!Number.isSafeInteger(pr.number)||!pr.base||!pr.head) throw new Error('pull_request_target payload is incomplete');
    const comparison=await compareToMain(repo,pr.head.sha,token);
    const result=assessPullRequest({eventBaseRef:pr.base.ref,eventBaseSha:pr.base.sha,eventHeadSha:pr.head.sha,liveBaseSha:liveMainSha,comparison});
    const [latestMainSha,latestPr]=await Promise.all([
      readLiveMainSha(repo,token),githubJson(apiUrl(repo,'pulls/'+pr.number),token)
    ]);
    if (!latestPr || latestPr.state !== 'open' || latestPr.merged_at) {
      writeSummary('## PR base freshness: no action\\n\\nPR #' + pr.number + ' was closed or merged during collection; no stale verdict is raised.');
      return;
    }
    if (latestMainSha !== liveMainSha || !latestPr.base || !latestPr.head ||
        latestPr.base.ref !== pr.base.ref || latestPr.head.sha !== pr.head.sha) {
      writeSummary('## PR base freshness: deferred\\n\\nMain or the exact PR head changed during collection. No stale verdict was published; the next event or scheduled scan will retry.');
      console.log('::warning::Freshness evidence changed during collection; deferring without blocking the PR.');
      return;
    }
    const lines=[
      result.stale?'## PR base freshness: attention recommended':(result.state==='comparison_unstable'?'## PR base freshness: deferred':'## PR base freshness: current'),
      '- PR: #'+pr.number,'- Event base: `'+pr.base.ref+'`','- Authoritative base: `main`',
      '- Event base SHA: `'+pr.base.sha+'`','- Current main SHA: `'+liveMainSha+'`',
      '- PR base SHA: `'+pr.base.sha+'`',
      '- Compare base SHA: `'+result.compareBaseSha+'`',
      '- Compare main...head: `'+result.status+'` (behind by '+result.behindBy+')',
      '- Ancestry classification: `'+result.state+'`',
      '- Merge-base SHA: `'+result.mergeBaseSha+'`',
      ...(result.reasons.length?result.reasons.map(x=>'- **'+x+'**'):['- PR descends from the live main base.']),
      '',result.stale?'Refresh/retarget through the owning work lane, resolve conflicts, push a new head, and rerun checks. This monitor never rebases, force-pushes, retargets, or merges.':'No base refresh is required at this checkpoint.'
    ];
    writeSummary(lines.join('\n'));
    if(result.stale){console.log('::warning title=PR base needs attention::'+result.reasons.join('; '));}
    return;
  }
  const prs=await listAllOpenPullRequests(repo,token), initialInventory=inventoryFingerprint(prs), rows=[];
  for(let offset=0;offset<prs.length;offset+=COMPARE_CONCURRENCY){
    const batch=prs.slice(offset,offset+COMPARE_CONCURRENCY);
    const assessed=await Promise.all(batch.map(async pr=>{
      if (pr.draft) return {number:pr.number, stale:false, state:'draft_deferred', reasons:['draft PRs are not freshness-gated']};
      const baseRef=pr.base&&pr.base.ref, headSha=pr.head&&pr.head.sha;
      if(!Number.isSafeInteger(pr.number)||!baseRef||!pr.base.sha||!headSha||!/^[0-9a-f]{40}$/i.test(pr.base.sha)||!/^[0-9a-f]{40}$/i.test(headSha)) throw new Error('Open PR inventory contains an incomplete base/head identity');
      const comparison=await compareToMain(repo,headSha,token);
      const result=assessPullRequest({eventBaseRef:baseRef,eventBaseSha:pr.base.sha,eventHeadSha:headSha,liveBaseSha:liveMainSha,comparison});
      return {number:pr.number,baseRef,baseSha:pr.base.sha,compareBaseSha:result.compareBaseSha,behindBy:result.behindBy,mergeBaseSha:result.mergeBaseSha,stale:result.stale,reasons:result.reasons};
    }));
    rows.push(...assessed);
  }
  const [latestMainSha,latestPrs]=await Promise.all([
    readLiveMainSha(repo,token),listAllOpenPullRequests(repo,token)
  ]);
  if (latestMainSha !== liveMainSha || inventoryFingerprint(latestPrs) !== initialInventory) {
    writeSummary('## NINO moving ancestral base scan\\n- Snapshot: deferred\\n- Main or the open-PR inventory changed during collection. No stale verdict was published; a later event or scheduled scan will retry.\\n- This advisory monitor does not block unrelated PRs.');
    console.log('::warning::Freshness scan deferred because the repository changed during collection.');
    return;
  }
  const stale=rows.filter(x=>x.stale), lines=[
    '## NINO moving ancestral base scan',
    '- Authoritative base: `main` @ `'+liveMainSha+'`',
    '- Open PRs inspected: '+rows.length,
    '- Current / no-diff: '+rows.filter(row=>row.state==='current'||row.state==='no_diff').length,
    '- Needs base migration/refresh: '+stale.length,''
  ];
  if(stale.length){
    lines.push('| PR | Existing base | PR base SHA | Compare base SHA | Behind | Merge-base SHA | Reason |','|---:|---|---|---|---:|---|---|');
    for(const pr of stale) lines.push('| #'+pr.number+' | '+pr.baseRef+' | `'+pr.baseSha+'` | `'+pr.compareBaseSha+'` | '+pr.behindBy+' | `'+pr.mergeBaseSha+'` | '+pr.reasons.join('; ')+' |');
    lines.push('','This scan is read-only. No PR is allowed to retain a retired ancestor as its permanent base. Reconcile each lane to live main; do not force-push or bypass checks.');
    console.log('::warning::'+stale.length+' open PR(s) are not reconciled with live main.');
  } else lines.push('All inspected open PRs descend from the live main base.');
  writeSummary(lines.join('\n'));
}
if(require.main===module) run().catch(error=>{console.error('::error title=CI freshness monitor failed::'+error.message);writeSummary('## CI freshness monitor could not complete\n'+error.message);process.exitCode=1;});
module.exports={assessPullRequest,listAllOpenPullRequests,run};
