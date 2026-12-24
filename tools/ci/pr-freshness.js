#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { assessKnowledgeImpact } = require('./knowledge-drift');
// Read-only PR freshness monitor. Safe for pull_request_target: it reads PR metadata only.
function assessPullRequest({ eventBaseSha = null, liveBaseSha, comparison }) {
  if (!/^[0-9a-f]{40}$/i.test(String(liveBaseSha || ''))) throw new Error('live base SHA is missing or malformed');
  const reasons = [];
  if (eventBaseSha && eventBaseSha !== liveBaseSha) reasons.push('base branch moved after the PR event was created');
  if (!comparison || !['ahead','behind','identical','diverged'].includes(comparison.status)) throw new Error('GitHub compare response is missing or malformed');
  const behindBy = Number(comparison.behind_by);
  if (!Number.isInteger(behindBy) || behindBy < 0) throw new Error('GitHub compare response has an invalid behind_by value');
  if (behindBy > 0) reasons.push('PR head is behind the current base by ' + behindBy + ' commit(s)');
  if (comparison.status === 'diverged') reasons.push('PR head and current base have diverged');
  return { stale: reasons.length > 0, reasons, behindBy, status: comparison.status };
}
function assessDocsImpact({ files, body = '' }) {
  if (!Array.isArray(files) || files.length === 0 || files.some(file => typeof file !== 'string' || !file.trim())) {
    throw new Error('changed file list is missing or malformed');
  }
  if (typeof body !== 'string') throw new Error('pull request body is malformed');
  const docsChanged = files.some(file =>
    /^(docs\/|README(?:\.[^/]+)?$|NOW\.md$|ARCHITECTURE\.md$|DECISIONS\.md$|PROJECT_MAP\.md$|SKILLS\.md$|TASK_STATE\.md$|BUILD_STATE\.md$|.*\.md$)/i.test(file)
  );
  if (docsChanged) return { status: 'docs-changed', reason: 'At least one documentation or generated-state file changed.', docsChanged: true };
  const marker = /<!--\s*nino-docs:\s*none\s*\|\s*reason:\s*([^>]+?)\s*-->/i.exec(body);
  const reason = marker && marker[1] ? marker[1].trim() : '';
  if (reason.length >= 12) return { status: 'not-needed', reason, docsChanged: false };
  return { status: 'review-required', reason: 'No documentation file changed and no explicit no-documentation reason was declared.', docsChanged: false };
}
function summarizeWorkflowRun({ run }) {
  if (!run || !Number.isInteger(run.id) || !/^[0-9a-f]{40}$/i.test(String(run.head_sha || ''))) {
    throw new Error('workflow run identity or head SHA is missing or malformed');
  }
  if (typeof run.conclusion !== 'string' || !run.conclusion.trim()) {
    throw new Error('completed workflow conclusion is missing or malformed');
  }
  const pullRequests = Array.isArray(run.pull_requests) ? run.pull_requests
    .filter(pr => pr && Number.isInteger(pr.number))
    .map(pr => ({ number: pr.number, headSha: pr.head && pr.head.sha || null, baseRef: pr.base && pr.base.ref || null })) : [];
  return {
    runId: run.id, name: run.name || 'unnamed workflow', conclusion: run.conclusion,
    headSha: run.head_sha, branch: run.head_branch || null, event: run.event || null,
    url: run.html_url || null, pullRequests, needsAttention: run.conclusion !== 'success'
  };
}
async function pullRequestFiles(repo, number, token) {
  const files = [];
  for (let page = 1; page <= 30; page += 1) {
    const batch = await githubJson(apiUrl(repo, 'pulls/' + number + '/files?per_page=100&page=' + page), token);
    if (!Array.isArray(batch)) throw new Error('GitHub changed-file response is malformed');
    if (batch.some(item => !item || typeof item.filename !== 'string' || !item.filename.trim())) throw new Error('GitHub changed-file item is malformed');
    files.push(...batch.map(item => item.filename));
    if (batch.length < 100) return files;
  }
  throw new Error('PR changed-file list exceeded the safe pagination limit');
}
function apiUrl(repo, path) { return 'https://api.github.com/repos/' + repo + '/' + path; }
async function githubJson(url, token) {
  const response = await fetch(url, {headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'NINO-CI-Freshness-Watchdog'},signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error('GitHub API ' + response.status + ' for ' + url);
  return response.json();
}
function writeSummary(markdown) { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + '\n'); }
async function compareRefs(repo, baseRef, headSha, token) {
  return githubJson(apiUrl(repo,'compare/'+encodeURIComponent(baseRef)+'...'+encodeURIComponent(headSha)),token);
}
async function run() {
  const repo=process.env.GH_REPO, token=process.env.GH_TOKEN, eventName=process.env.GH_EVENT_NAME, eventPath=process.env.GH_EVENT_PATH;
  if(!repo||!token||!eventName||!eventPath) throw new Error('Required GitHub Actions environment is missing');
  const event=JSON.parse(fs.readFileSync(eventPath,'utf8'));
  if(eventName==='workflow_run') {
    const run=event.workflow_run;
    if(!run||!Number.isInteger(run.id)) throw new Error('workflow_run payload is incomplete');
    const report=summarizeWorkflowRun({run});
    const lines=[
      report.needsAttention?'## NINO CI completion report: action required':'## NINO CI completion report',
      '- Workflow: **'+report.name+'**',
      '- Run: #'+report.runId+' · conclusion: `'+report.conclusion+'`',
      '- Event/branch: `'+(report.event||'unknown')+'` / `'+(report.branch||'unknown')+'`',
      '- Workflow run SHA: `'+report.headSha+'`',
      '- Associated PRs: '+(report.pullRequests.length?report.pullRequests.map(pr=>'#'+pr.number+(pr.baseRef?' → '+pr.baseRef:'')+(pr.headSha?' · PR head `'+pr.headSha+'`':'')).join(', '):'not included in GitHub event payload'),
      '- Run details: '+(report.url||'URL unavailable'),
      '- Job/step details: open the source run above; this notifier uses only the completion event payload and does not query job APIs.'
    ];
    if(report.needsAttention) {
      lines.push('','Action: inspect the linked source run and identify the failed, cancelled, skipped, or otherwise non-success jobs. This reporter does not query job APIs, rerun, merge, or alter the source PR.');
      console.error('::error title=Upstream workflow did not succeed::'+report.name+' '+report.conclusion+' at '+report.headSha);
    } else {
      lines.push('','The workflow-level conclusion is success. This does not imply every optional job ran; inspect the source run for skipped jobs and artifact details.');
    }
    writeSummary(lines.join('\n'));
    if(report.needsAttention) process.exitCode=1;
    return;
  }
  if(eventName==='pull_request_target') {
    const pr=event.pull_request;
    if(!pr||!pr.base||!pr.head) throw new Error('pull_request_target payload is incomplete');
    const baseRef=pr.base.ref;
    const [branch,comparison]=await Promise.all([
      githubJson(apiUrl(repo,'branches/'+encodeURIComponent(baseRef)),token),
      compareRefs(repo,baseRef,pr.head.sha,token)
    ]);
    const result=assessPullRequest({eventBaseSha:pr.base.sha,liveBaseSha:branch.commit&&branch.commit.sha,comparison});
    const lines=[
      result.stale?'## PR base freshness: action required':'## PR base freshness: current',
      '- PR: #'+pr.number,'- Base: `'+baseRef+'`','- Event base SHA: `'+pr.base.sha+'`',
      '- Current base SHA: `'+branch.commit.sha+'`','- Compare: `'+result.status+'` (behind by '+result.behindBy+')',
      ...(result.reasons.length?result.reasons.map(x=>'- **'+x+'**'):['- PR is current against the live base.']),
      '',result.stale?'Refresh the branch through its owning work lane, resolve conflicts, push a new head, and rerun checks. This monitor never rebases, force-pushes, or merges.':'No branch refresh is required at this checkpoint.'
    ];
    let docsImpact;
    let changedFiles = null;
    try {
      changedFiles = await pullRequestFiles(repo, pr.number, token);
      docsImpact = assessDocsImpact({ files: changedFiles, body: pr.body || '' });
    } catch (error) {
      docsImpact = { status: 'unknown', reason: 'Could not inspect PR documentation impact: ' + error.message };
    }
    lines.push('', docsImpact.status === 'docs-changed' ? '## Documentation impact: documentation files changed' :
      docsImpact.status === 'not-needed' ? '## Documentation impact: declared not needed' :
      docsImpact.status === 'unknown' ? '## Documentation impact: unknown' :
      '## Documentation impact: review required');
    lines.push('- ' + docsImpact.reason);
    if (docsImpact.status === 'review-required') {
      lines.push('- Action: update relevant documentation, or add this explicit PR-body declaration: `<!-- nino-docs: none | reason: explain why documentation is unnecessary -->`.');
      console.log('::warning title=Documentation impact not declared::Review whether this PR needs documentation updates; this is advisory and does not block merging.');
    } else if (docsImpact.status === 'unknown') {
      console.log('::warning title=Documentation impact could not be inspected::Check the PR changed-file list manually.');
    }
    let knowledgeImpact;
    try {
      const knowledgeMap = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/knowledge-map.json'), 'utf8'));
      knowledgeImpact = assessKnowledgeImpact({ files: changedFiles, map: knowledgeMap });
    } catch (error) {
      knowledgeImpact = { status: 'unknown', reason: 'Knowledge map could not be loaded: ' + error.message, impacts: [] };
    }
    lines.push('', knowledgeImpact.status === 'update-required' ? '## Knowledge synchronization: update required' :
      knowledgeImpact.status === 'knowledge-updated' ? '## Knowledge synchronization: mapped documents changed' :
      knowledgeImpact.status === 'unknown' ? '## Knowledge synchronization: unknown' :
      '## Knowledge synchronization: no mapped impact');
    lines.push('- ' + knowledgeImpact.reason);
    for (const impact of knowledgeImpact.impacts) {
      lines.push('- Relationship `' + impact.id + '` (' + impact.ownerLane + '): source changed: ' + impact.changedSources.join(', ') + '; expected knowledge: ' + impact.expectedKnowledge.join(', ') + '; changed knowledge: ' + (impact.changedKnowledge.join(', ') || 'none'));
    }
    if (knowledgeImpact.status === 'update-required') console.log('::warning title=Knowledge synchronization needs review::One or more mapped source changes lack a corresponding knowledge-file change.');
    if (knowledgeImpact.status === 'unknown') console.log('::warning title=Knowledge synchronization could not be assessed::Check the knowledge map and changed-file evidence.');
    writeSummary(lines.join('\n'));
    if(result.stale){console.error('::error title=PR base is stale::'+result.reasons.join('; '));process.exitCode=1;}
    return;
  }
  const prs=await githubJson(apiUrl(repo,'pulls?state=open&per_page=100'),token);
  const baseCache=new Map(), rows=[];
  for(const pr of prs){
    const baseRef=pr.base&&pr.base.ref, headSha=pr.head&&pr.head.sha;
    if(!baseRef||!headSha) continue;
    if(!baseCache.has(baseRef)) baseCache.set(baseRef,githubJson(apiUrl(repo,'branches/'+encodeURIComponent(baseRef)),token));
    const branch=await baseCache.get(baseRef), comparison=await compareRefs(repo,baseRef,headSha,token);
    const result=assessPullRequest({liveBaseSha:branch.commit&&branch.commit.sha,comparison});
    rows.push({number:pr.number,baseRef,behindBy:result.behindBy,stale:result.stale,reasons:result.reasons});
  }
  const stale=rows.filter(x=>x.stale), lines=['## NINO CI freshness scan','- Open PRs inspected: '+rows.length,'- Current: '+(rows.length-stale.length),'- Needs refresh: '+stale.length,''];
  if(stale.length){
    lines.push('| PR | Base | Behind | Reason |','|---:|---|---:|---|');
    for(const pr of stale) lines.push('| #'+pr.number+' | '+pr.baseRef+' | '+pr.behindBy+' | '+pr.reasons.join('; ')+' |');
    lines.push('','This scan is advisory and does not modify branches. Refresh each PR through its owning work lane.');
    console.log('::warning::'+stale.length+' open PR(s) need a base refresh.');
  } else lines.push('All inspected open PRs are current with their base branches.');
  writeSummary(lines.join('\n'));
}
if(require.main===module) run().catch(error=>{console.error('::error title=CI freshness monitor failed::'+error.message);writeSummary('## CI freshness monitor could not complete\n'+error.message);process.exitCode=1;});
module.exports={assessPullRequest,assessDocsImpact,summarizeWorkflowRun,assessKnowledgeImpact};
