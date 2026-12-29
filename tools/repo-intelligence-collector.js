'use strict';
const API=(process.env.GITHUB_API_URL||'https://api.github.com').replace(/\/$/,'');
const REPO=process.env.GITHUB_REPOSITORY||'';
const TOKEN=process.env.GITHUB_TOKEN||'';
const crypto=require('node:crypto');
const PAGE=100,MAX=10,DEFAULT_HISTORY_PAGE_CAP=5;
const stamp=()=>new Date().toISOString();
const status=(s,d,detail)=>({status:s,data:d===undefined?null:d,detail:detail||null});
const clean=e=>String(e&&e.message||e).replace(/Bearer\s+\S+/gi,'Bearer [REDACTED]').slice(0,300);
function client(o={}) {
 const fetcher=o.fetch||global.fetch,api=o.api||API,token=o.token===undefined?TOKEN:o.token;
 async function request(url){const r=await fetcher(url,{method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})}});if(!r.ok){const e=new Error('GitHub API '+r.status+' '+url);e.status=r.status;throw e;}return{body:await r.json(),link:r.headers&&r.headers.get('link')||''};}
 async function get(url){return(await request(url)).body;}
 async function pages(url,cap=MAX){let items=[],next=url,n=0;while(next&&n<cap){const x=await request(next),b=x.body;items.push(...(Array.isArray(b)?b:(b.items||b.workflow_runs||b.artifacts||b.workflows||b.jobs||b.check_runs||b.statuses||[])));const m=x.link.match(/<([^>]+)>;\s*rel="next"/);next=m?m[1]:null;n++;}return{items,complete:!next,pages:n};}
 return{get,pages,api};
}
async function attempt(fn){try{return status('Verified',await fn());}catch(e){return status(e.status===401||e.status===403||e.status===404?'Unknown':'Failed',null,clean(e));}}

function runtimeText(value,max=120){
 if(typeof value!=='string')return null;
 return value.replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
}
function runtimeList(value,max){
 if(!Array.isArray(value))return[];
 return value.filter(x=>typeof x==='string').slice(0,max).map(x=>runtimeText(x,120)).filter(Boolean);
}
function resolveEventActivity(current,previousSnapshot){
 return current||(previousSnapshot&&previousSnapshot.event_activity)||null;
}
function sanitizeRepositoryEvent(event){
 if(!event||typeof event!=='object'||!event.id||!event.type)return null;
 const p=event.payload&&typeof event.payload==='object'?event.payload:{};
 const issue=p.issue||null,pr=p.pull_request||null,comment=p.comment||null,review=p.review||null;
 const check=p.check_run||null,run=p.workflow_run||null,release=p.release||null;
 const deployment=p.deployment||null,deploymentStatus=p.deployment_status||null;
 const resourceId=(comment&&comment.id)||(review&&review.id)||(check&&check.id)||(run&&run.id)||(release&&release.id)||(deploymentStatus&&deploymentStatus.id)||(deployment&&deployment.id)||null;
 return {
  event_id:runtimeText(String(event.id),64),type:runtimeText(event.type,64),action:runtimeText(p.action,48),
  actor:runtimeText(event.actor&&event.actor.login,64),created_at:runtimeText(event.created_at,40),
  ref:runtimeText(p.ref,160),before:runtimeText(p.before,64),after:runtimeText(p.head||p.after,64),
  number:issue&&issue.number||pr&&pr.number||null,resource_id:resourceId,
  state:runtimeText(issue&&issue.state||check&&check.status||run&&run.status||deploymentStatus&&deploymentStatus.state||p.state,32),
  conclusion:runtimeText(check&&check.conclusion||run&&run.conclusion,32),
  head_sha:runtimeText(pr&&pr.head&&pr.head.sha||check&&check.head_sha||run&&run.head_sha||p.sha,64),
  tag:runtimeText(release&&release.tag_name,80),ref_type:runtimeText(p.ref_type,32),
  app_slug:runtimeText(check&&check.app&&check.app.slug,80),revision_at:runtimeText(event.created_at,40)
 };
}
function buildEventActivity(eventName,payload){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
 const activity={type:runtimeText(eventName,48),action:runtimeText(payload.action,48)};
 const actor=payload.sender&&payload.sender.login;
 if(actor)activity.actor=runtimeText(actor,64);
 const pr=payload.pull_request||(payload.issue&&payload.issue.pull_request?payload.issue:null);
 const issue=payload.issue||null;
 const review=payload.review||null;
 const comment=payload.comment||null;
 const check=payload.check_run||null;
 const run=payload.workflow_run||null;
 const deployment=payload.deployment||null;
 const deploymentStatus=payload.deployment_status||null;
 const release=payload.release||null;
 const rule=payload.rule||null;
 switch(eventName){
  case 'push':
   activity.ref=runtimeText(payload.ref,160);activity.before=runtimeText(payload.before,64);activity.after=runtimeText(payload.after,64);
   activity.created=!!payload.created;activity.deleted=!!payload.deleted;activity.forced=!!payload.forced;break;
  case 'pull_request_target':
   if(!pr)return null;activity.number=pr.number;activity.state=runtimeText(pr.state,24);activity.draft=!!pr.draft;
   activity.head_sha=pr.head&&runtimeText(pr.head.sha,64);activity.base_sha=pr.base&&runtimeText(pr.base.sha,64);activity.merged=!!pr.merged;
   activity.revision_at=runtimeText(pr.updated_at,40);break;
  case 'pull_request_review':
   if(!pr||!review)return null;activity.number=pr.number;activity.review_id=review.id;activity.review_state=runtimeText(review.state,32);
   activity.commit_id=runtimeText(review.commit_id,64);activity.revision_at=runtimeText(review.submitted_at||review.updated_at,40);break;
  case 'pull_request_review_comment':
   if(!pr||!comment)return null;activity.number=pr.number;activity.comment_id=comment.id;activity.path=runtimeText(comment.path,200);
   activity.commit_id=runtimeText(comment.commit_id,64);activity.revision_at=runtimeText(comment.updated_at||comment.created_at,40);break;
  case 'issues':
   if(!issue)return null;activity.number=issue.number;activity.issue_id=issue.id;activity.state=runtimeText(issue.state,24);
   activity.labels=Array.isArray(issue.labels)?issue.labels.slice(0,20).map(x=>runtimeText(x&&x.name,80)).filter(Boolean):[];
   activity.revision_at=runtimeText(issue.updated_at,40);break;
  case 'issue_comment':
   if(!issue||!comment)return null;activity.number=issue.number;activity.issue_id=issue.id;activity.comment_id=comment.id;
   activity.is_pull_request=!!issue.pull_request;activity.revision_at=runtimeText(comment.updated_at||comment.created_at,40);break;
  case 'check_run':
   if(!check)return null;activity.check_run_id=check.id;activity.name=runtimeText(check.name,120);activity.status=runtimeText(check.status,32);
   activity.conclusion=runtimeText(check.conclusion,32);activity.head_sha=runtimeText(check.head_sha,64);
   activity.app_slug=runtimeText(check.app&&check.app.slug,80);activity.revision_at=runtimeText(check.completed_at||check.started_at||check.created_at,40);break;
  case 'workflow_run':
   if(!run)return null;activity.run_id=run.id;activity.workflow_id=run.workflow_id;activity.name=runtimeText(run.name,120);
   activity.event=runtimeText(run.event,48);activity.status=runtimeText(run.status,32);activity.conclusion=runtimeText(run.conclusion,32);
   activity.head_sha=runtimeText(run.head_sha,64);activity.revision_at=runtimeText(run.updated_at||run.completed_at||run.created_at,40);break;
  case 'status':
   activity.sha=runtimeText(payload.sha,64);activity.state=runtimeText(payload.state,32);activity.context=runtimeText(payload.context,120);
   activity.revision_at=runtimeText(payload.updated_at||payload.created_at,40);break;
  case 'deployment':
   if(!deployment)return null;activity.deployment_id=deployment.id;activity.environment=runtimeText(deployment.environment,80);
   activity.ref=runtimeText(deployment.ref,160);activity.sha=runtimeText(deployment.sha,64);break;
  case 'deployment_status':
   if(!deployment||!deploymentStatus)return null;activity.deployment_id=deployment.id;activity.status_id=deploymentStatus.id;
   activity.state=runtimeText(deploymentStatus.state,32);activity.environment=runtimeText(deployment.environment,80);
   activity.revision_at=runtimeText(deploymentStatus.updated_at||deploymentStatus.created_at,40);break;
  case 'branch_protection_rule':
   if(!rule)return null;activity.rule_id=rule.id;activity.rule_name=runtimeText(rule.name,80);
   activity.rule_digest=crypto.createHash('sha256').update(JSON.stringify(rule)).digest('hex');break;
  case 'create':
  case 'delete':
   activity.ref_type=runtimeText(payload.ref_type,32);activity.ref=runtimeText(payload.ref,160);
   activity.master_branch=runtimeText(payload.master_branch,120);break;
  case 'release':
   if(!release)return null;activity.release_id=release.id;activity.tag=runtimeText(release.tag_name,80);
   activity.draft=!!release.draft;activity.prerelease=!!release.prerelease;
   activity.revision_at=runtimeText(release.updated_at||release.published_at||release.created_at,40);break;
  default:
   return null;
 }
 return activity;
}
async function collectAgentRuntime(options={}){
 const urlText=typeof options.url==='string'?options.url.trim():'';
 const token=typeof options.token==='string'?options.token:'';
 const unknown=(reason,access='Unknown')=>({
  status:'Unknown',registry_access_status:access,configured_agent_count:null,
  registered_agent_records:null,live_configured_agent_count:null,unconfirmed_configured_agent_count:null,
  active_count:null,inventory_complete:false,inventory_scope:'unknown',
  source:'optional-agent-sentinel-status-endpoint',observed_at:null,agents:[],detail:reason
 });
 if(!urlText&&!token)return unknown('Agent Sentinel status endpoint and operator credential are not configured.');
 if(!urlText||!token)return unknown('Agent Sentinel status endpoint and operator credential must be configured together.');
 let base;
 try{
  base=new URL(urlText);
  if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)
   return unknown('Agent Sentinel status URL must be an HTTPS origin without credentials, path, query or fragment.');
 }catch(_){return unknown('Agent Sentinel status URL is invalid.');}
 const fetcher=options.fetch||global.fetch;
 if(typeof fetcher!=='function')return unknown('Fetch is unavailable for Agent Sentinel status inspection.');
 const controller=new AbortController(),timeoutMs=options.timeoutMs===undefined?8000:options.timeoutMs;
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>30000)return unknown('Agent Sentinel timeout is outside the allowed range.');
 const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetcher(new URL('/v1/agents/status',base.origin),{
   method:'GET',headers:{Accept:'application/json',Authorization:'Bearer '+token},signal:controller.signal
  });
  if(!response.ok)return unknown('Agent Sentinel status endpoint returned HTTP '+response.status+'.');
  const raw=await response.text();
  if(Buffer.byteLength(raw,'utf8')>65536)return unknown('Agent Sentinel response exceeded 64 KiB.');
  let body;
  try{body=JSON.parse(raw);}catch(_){return unknown('Agent Sentinel returned invalid JSON.');}
  const registry=body&&body.registry;
  if(!registry||typeof registry!=='object'||Array.isArray(registry)||!Array.isArray(registry.agents))
   return unknown('Agent Sentinel response does not match the expected registry schema.');
  const agents=registry.agents.slice(0,256).filter(x=>x&&typeof x==='object'&&!Array.isArray(x)).map(x=>({
   agent_id:runtimeText(x.agent_id,64),
   status:x.status==='live'?'live':'unknown',
   identity_status:x.status==='live'&&x.identity_status==='key_authenticated'?'key_authenticated':null,
   capability_status:x.status==='live'&&x.capability_status==='within_configured_allowlist_self_report'?'within_configured_allowlist_self_report':null,
   provider:runtimeText(x.provider,80),
   model:runtimeText(x.model,80),
   runtime_version:runtimeText(x.runtime_version,80),
   capabilities:runtimeList(x.capabilities,64),
   context_classes:runtimeList(x.context_classes,16),
   egress_hosts:runtimeList(x.egress_hosts,64),
   received_at:runtimeText(x.received_at,40),
   expires_at:runtimeText(x.expires_at,40),
   reason:runtimeText(x.reason,160)
  }));
  const claimedConfigured=Number.isSafeInteger(registry.configured_agent_count)&&registry.configured_agent_count>=0?registry.configured_agent_count:null;
  const live=agents.filter(x=>x.status==='live').length;
  const complete=false;
  const listComplete=claimedConfigured===null||claimedConfigured===agents.length;
  return{
   status:live>0?'Partial':'Unknown',
   registry_access_status:'Verified',
   configured_agent_count:claimedConfigured,
   registered_agent_records:agents.length,
   live_configured_agent_count:live,
   unconfirmed_configured_agent_count:Math.max(0,(claimedConfigured===null?agents.length:claimedConfigured)-live),
   active_count:null,
   inventory_complete:complete,
   inventory_scope:runtimeText(registry.inventory_scope,80)||'configured_per_instance_keys_only',
   observed_at:runtimeText(registry.observed_at,40),
   list_complete:listComplete,
   source:'optional-agent-sentinel-status-endpoint',
   note:'A live heartbeat proves possession of a configured per-instance key. Runtime integrity and capability claims are not independently attested; unconfigured agents remain invisible.',
   agents
  };
 }catch(error){
  return unknown(controller.signal.aborted?'Agent Sentinel status request timed out.':'Agent Sentinel status endpoint is unreachable.');
 }finally{clearTimeout(timer);}
}
async function collect(o={}){
 const repo=o.repository||REPO;if(!repo.includes('/'))throw Error('GITHUB_REPOSITORY must be owner/name');
 const c=client(o),root=c.api+'/repos/'+repo,observed=stamp(),limitations=[];
 const requestedHistoryCap=o.historyPageCap===undefined?Number(process.env.NINO_STATUS_HISTORY_PAGE_CAP||DEFAULT_HISTORY_PAGE_CAP):o.historyPageCap;
 if(!Number.isSafeInteger(requestedHistoryCap)||requestedHistoryCap<3||requestedHistoryCap>20)throw Error('historyPageCap must be an integer from 3 to 20');
 const historyPageCap=requestedHistoryCap;
 const [meta,ref]=await Promise.all([attempt(()=>c.get(root)),attempt(()=>c.get(root+'/git/ref/heads/main'))]);
 const sha=ref.data&&ref.data.object&&ref.data.object.sha||null;
 if(!sha)limitations.push('Live main SHA unavailable.');
 const keys=['branches','pulls','issues','workflows','runs','artifacts','releases','rulesets','code_scanning','dependabot','secret_scanning','protection','main_status','main_checks','events'];
 const urls=[
 root+'/branches?per_page='+PAGE,root+'/pulls?state=open&sort=updated&direction=desc&per_page='+PAGE,
 root+'/issues?state=open&sort=updated&direction=desc&per_page='+PAGE,root+'/actions/workflows?per_page='+PAGE,
 root+'/actions/runs?per_page='+PAGE,root+'/actions/artifacts?per_page='+PAGE,root+'/releases?per_page='+PAGE,
 root+'/rulesets?per_page='+PAGE,root+'/code-scanning/alerts?state=open&per_page='+PAGE,
 root+'/dependabot/alerts?state=open&per_page='+PAGE,root+'/secret-scanning/alerts?state=open&per_page='+PAGE,
 root+'/branches/main/protection',root+'/commits/'+sha+'/status',root+'/commits/'+sha+'/check-runs?per_page='+PAGE,root+'/events?per_page='+PAGE
 ];
 const results=await Promise.all(urls.map((u,i)=>attempt(()=>i<=10?c.pages(u,i>=4&&i<=6?historyPageCap:MAX):(i===12||i===13)?c.pages(u,MAX):i===14?c.pages(u,3):c.get(u))));
 const d={};keys.forEach((k,i)=>d[k]=results[i]);
 for(const k of ['branches','pulls','issues','workflows','runs','artifacts','releases','rulesets','code_scanning','dependabot','secret_scanning','main_status','main_checks','events']) {
  if(d[k].status==='Verified'&&d[k].data&&!d[k].data.complete)d[k]=status('Partial',d[k].data,'Inventory exceeded the configured pagination cap.');
 }
 if(d.issues.status==='Verified'||d.issues.status==='Partial')d.issues=status(d.issues.data.complete?'Verified':'Partial',{...d.issues.data,items:d.issues.data.items.filter(x=>!x.pull_request)},d.issues.data.complete?null:'Issue inventory capped.');
 if(d.events.status==='Verified'||d.events.status==='Partial'){
  const items=(d.events.data.items||[]).map(sanitizeRepositoryEvent).filter(Boolean);
  d.events=status('Partial',{...d.events.data,items},'GitHub Events API exposes only a bounded recent-event window (maximum 300 records), not a complete archive.');
 }
 if(d.pulls.status==='Verified'||d.pulls.status==='Partial'){
  const prs=d.pulls.data.items.slice(0,50);
  const enriched=await Promise.all(prs.map(async p=>{
   const h=p.head&&p.head.sha;if(!h)return{number:p.number,title:p.title,head_sha:null,exact_head_checks:{status:'Unknown',total:0},ancestry:{status:'Unknown'},reviews:{total:0}};
   const baseSha=p.base&&p.base.ref===((meta.data&&meta.data.default_branch)||'main')&&sha?sha:p.base&&p.base.sha;
   const [cmp,checks,commitStatus,reviews]=await Promise.all([
    attempt(()=>c.get(root+'/compare/'+encodeURIComponent(baseSha)+'...'+encodeURIComponent(h))),
    attempt(()=>c.pages(root+'/commits/'+encodeURIComponent(h)+'/check-runs?per_page='+PAGE,MAX)),
    attempt(()=>c.pages(root+'/commits/'+encodeURIComponent(h)+'/status',MAX)),
    attempt(()=>c.pages(root+'/pulls/'+p.number+'/reviews?per_page='+PAGE))
   ]);
   const cr=checks.data&&checks.data.items||[],ss=commitStatus.data&&commitStatus.data.items||[];
   const newest=(items,keyOf,dateOf)=>{const map=new Map();for(const item of items){const key=keyOf(item),time=Date.parse(dateOf(item)||'')||0,old=map.get(key);if(!old||time>=old.time)map.set(key,{item,time});}return Array.from(map.values()).map(x=>x.item);};
   const currentCr=newest(cr,x=>(x.name||'')+':'+String(x.app&&(x.app.id||x.app.slug)||''),x=>x.created_at||x.started_at||x.completed_at);
   const currentSs=newest(ss,x=>x.context||'',x=>x.updated_at||x.created_at);
   const checkCoverage=checks.status==='Verified'&&commitStatus.status==='Verified'&&checks.data.complete&&commitStatus.data.complete?'Verified':'Partial';
   const states=currentCr.map(x=>x.conclusion||x.status).concat(currentSs.map(x=>x.state));
   const failStates=['failure','error','timed_out','action_required'];
   const incompleteStates=['cancelled','skipped','neutral'];
   const fail=states.some(x=>failStates.includes(String(x).toLowerCase()));
   const pending=states.some(x=>['queued','in_progress','pending','waiting'].includes(String(x).toLowerCase()));
   const incomplete=states.some(x=>incompleteStates.includes(String(x).toLowerCase()));
   const rv=reviews.data&&reviews.data.items||[],latest={};
   for(const x of rv)if(x.user&&x.user.login&&(!latest[x.user.login]||String(x.submitted_at)>String(latest[x.user.login].submitted_at)))latest[x.user.login]=x;
   return{number:p.number,title:p.title,url:p.html_url,state:p.state,draft:p.draft,base:p.base.ref,base_sha:baseSha,head:p.head.ref,head_sha:h,updated_at:p.updated_at,mergeable:p.mergeable,mergeable_state:p.mergeable_state,
    ancestry:cmp.data?{status:cmp.data.status,ahead_by:cmp.data.ahead_by,behind_by:cmp.data.behind_by,merge_base_sha:cmp.data.merge_base_commit&&cmp.data.merge_base_commit.sha}:{status:'Unknown',detail:cmp.detail},
    exact_head_checks:{head_sha:h,status:fail?'Failed':pending?'In progress':incomplete||checkCoverage==='Partial'?'Partial':states.length?'Observed':'Unknown',coverage:checkCoverage,pagination_complete:checkCoverage==='Verified',check_runs_total:checks.status==='Verified'?cr.length:null,statuses_total:commitStatus.status==='Verified'?ss.length:null,total:states.length,failed:states.filter(x=>failStates.includes(String(x).toLowerCase())).length,incomplete:states.filter(x=>incompleteStates.includes(String(x).toLowerCase())).length,check_runs:checks.status==='Verified'?currentCr:null,statuses:commitStatus.status==='Verified'?currentSs:null},
    reviews:{status:reviews.status,total:reviews.status==='Verified'?rv.length:null,latest_by_reviewer:Object.values(latest).map(x=>({reviewer:x.user.login,state:x.state,submitted_at:x.submitted_at})),approved:Object.values(latest).some(x=>x.state==='APPROVED'),changes_requested:Object.values(latest).some(x=>x.state==='CHANGES_REQUESTED')}};
  }));
  d.pulls=status(d.pulls.data.complete?'Verified':'Partial',enriched,d.pulls.data.complete?null:'PR inventory capped.');
  if(prs.length>50)limitations.push('Only first 50 open PRs have per-PR ancestry and exact-head check enrichment.');
 }
 if(d.runs.status==='Verified'||d.runs.status==='Partial') {
  const raw=d.runs.data.items;
  const latest=raw.slice(0,20);
  const withJobs=await Promise.all(latest.map(async run=>{
   const jobs=await attempt(()=>c.pages(root+'/actions/runs/'+run.id+'/jobs?per_page='+PAGE,3));
   return {id:run.id,name:run.name,workflow_id:run.workflow_id,head_branch:run.head_branch,head_sha:run.head_sha,event:run.event,status:run.status,conclusion:run.conclusion,created_at:run.created_at,updated_at:run.updated_at,html_url:run.html_url,run_attempt:run.run_attempt,actor:run.actor&&run.actor.login||null,jobs:{status:jobs.status,total:jobs.data?jobs.data.items.length:null,items:jobs.data?jobs.data.items.map(j=>({id:j.id,name:j.name,status:j.status,conclusion:j.conclusion,started_at:j.started_at,completed_at:j.completed_at,html_url:j.html_url})):[]}};
  }));
  d.runs=status(d.runs.status,{...d.runs.data,items:withJobs,observed_total:d.runs.data.items.length,detail_limit:20},d.runs.detail);
 }
 const agentRuntime=await collectAgentRuntime({
  url:o.agentStatusUrl===undefined?process.env.NINO_AGENT_STATUS_URL:o.agentStatusUrl,
  token:o.agentStatusToken===undefined?process.env.NINO_AGENT_STATUS_TOKEN:o.agentStatusToken,
  fetch:o.agentFetch
 });
 const finalRef=await attempt(()=>c.get(root+'/git/ref/heads/main'));
 const finalSha=finalRef.data&&finalRef.data.object&&finalRef.data.object.sha||null;
 const mainConsistency={status:sha&&finalSha===sha?'Verified':sha&&finalSha?'Stale':'Unknown',stable:!!sha&&sha===finalSha,initial_main_sha:sha,confirmed_main_sha:finalSha,confirmed_at:stamp()};
 if(!mainConsistency.stable)limitations.push(mainConsistency.status==='Stale'?'Main moved during collection; this snapshot is not canonical.':'Main SHA could not be re-confirmed after collection.');
 const ledger=o.ledger||null,bugs=ledger?{active_count:(ledger.active_bugs||[]).length+(ledger.active_worms||[]).length,resolved_count:(ledger.resolved_bugs||[]).length+(ledger.resolved_worms||[]).length,updated_on:ledger.updated_on||null,active:(ledger.active_bugs||[]).concat(ledger.active_worms||[]).map(x=>({id:x.id,type:x.type,status:x.status,severity:x.severity,summary:x.summary,next_step:x.next_step})),resolved:(ledger.resolved_bugs||[]).concat(ledger.resolved_worms||[]).map(x=>({id:x.id,type:x.type,status:x.status,resolved_at:x.resolved_at,summary:x.summary}))}:null;
 for(const k of ['rulesets','protection','code_scanning','dependabot','secret_scanning'])if(d[k].status!=='Verified')limitations.push(k+' is inaccessible or unavailable; count/state is Unknown, not zero.');
 for(const k of ['runs','artifacts','releases'])if(d[k].data&&!d[k].data.complete)limitations.push(k+' list capped at '+historyPageCap+' pages.');
 if(d.events.data)limitations.push('Repository event history is a bounded GitHub Events API window (maximum 300 records), not a complete archive.');
 const domains={};
 const add=(k,x,count)=>domains[k]={status:x.status,count:count===undefined?null:count,detail:x.detail||null};
 add('repository',meta,meta.data?1:null);add('main',ref,sha?1:null);
 for(const k of keys)add(k==='pulls'?'pull_requests':k,d[k],d[k].data?(k==='runs'&&d[k].data.observed_total!==undefined?d[k].data.observed_total:(Array.isArray(d[k].data)?d[k].data.length:(Array.isArray(d[k].data.items)?d[k].data.items.length:1))):null);
 add('bugs_worms',status(bugs?'Verified':'Unknown',bugs),bugs?bugs.active_count:null);
 add('main_consistency',status(mainConsistency.status,mainConsistency),mainConsistency.stable?1:null);
 add('agent_runtime',status(agentRuntime.status,agentRuntime,agentRuntime.detail),agentRuntime.configured_agent_count);
 const vals=Object.values(domains),verified=vals.filter(x=>x.status==='Verified').length;
 const snap={schema_version:1,collector:{name:'nino-repository-intelligence',version:'1.1.0',mode:'read-only'},pagination_policy:{page_size:PAGE,default_max_pages:MAX,history_max_pages:historyPageCap,history_domains:['runs','artifacts','releases'],event_history_max_pages:3,event_history_max_records:300,event_history_domains:['events']},
 repository:meta.data?{full_name:meta.data.full_name,default_branch:meta.data.default_branch,visibility:meta.data.visibility,html_url:meta.data.html_url}:{full_name:repo},
 observed_at:observed,snapshot_main_sha:sha,main_consistency:mainConsistency,coverage:{completeness:mainConsistency.stable?(verified===vals.length?'Complete':verified?'Partial':'Unknown'):'Partial',verified_domains:verified,total_domains:vals.length,limitations},
 domains,pull_requests:d.pulls,issues:d.issues,branches:d.branches,workflows:d.workflows,workflow_runs:d.runs,artifacts:d.artifacts,releases:d.releases,rulesets:d.rulesets,repository_events:d.events,
 branch_protection:d.protection,security:{code_scanning:d.code_scanning,dependabot_alerts:d.dependabot,secret_scanning_alerts:d.secret_scanning},
 main_checks:{head_sha:sha,status:d.main_checks.status,check_runs:d.main_checks.data?d.main_checks.data.items:null,statuses:d.main_status.data?d.main_status.data.items:null,pagination_complete:!!(d.main_checks.data&&d.main_checks.data.complete&&d.main_status.data&&d.main_status.data.complete)},
 local_ledgers:{bugs_worms:bugs,task_state:o.taskState?'Present':'Unknown',build_state:o.buildState?'Present':'Unknown',task_state_preview:o.taskState?String(o.taskState).split(/\r?\n/).slice(0,50).join('\n'):null,build_state_preview:o.buildState?String(o.buildState).split(/\r?\n/).slice(0,50).join('\n'):null},
 agent_runtime:agentRuntime,event_activity:o.eventActivity&&typeof o.eventActivity==='object'?o.eventActivity:null};
 const esc=x=>String(x==null?'—':x).replace(/\\/g,'\\\\').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
 const lines=['# NINO Repository Intelligence','', '- Repository: '+esc(snap.repository.full_name),'- Observed UTC: '+observed,'- Main SHA: '+(sha||'Unknown'),'- Main consistency: **'+mainConsistency.status+'** (initial '+(sha||'Unknown')+'; rechecked '+(finalSha||'Unknown')+')','- Coverage: **'+snap.coverage.completeness+'**','',
 '## Domain coverage','','| Domain | Status | Count |','|---|---|---:|'];
 for(const [k,v] of Object.entries(domains))lines.push('| '+k+' | **'+v.status+'**'+(v.detail?' — '+esc(v.detail):'')+' | '+(v.count==null?'—':v.count)+' |');
 lines.push('','## Open pull requests','');
 if(d.pulls.status!=='Verified'&&d.pulls.status!=='Partial')lines.push('- Inventory unavailable; not interpreted as zero.');
 else if(!d.pulls.data.length)lines.push('- No open PRs observed.');
 else for(const p of d.pulls.data)lines.push('- **#'+p.number+' '+esc(p.title)+'** — '+p.base+' → '+p.head+'; head '+(p.head_sha||'Unknown')+'; ancestry '+p.ancestry.status+' ('+(p.ancestry.ahead_by??'—')+' ahead / '+(p.ancestry.behind_by??'—')+' behind); exact-head checks **'+p.exact_head_checks.status+'** ('+p.exact_head_checks.total+'); reviews '+p.reviews.total+'. '+(p.url||''));
 lines.push('','## Issues and delivery','- Open issues excluding PRs: '+((d.issues.status==='Verified'||d.issues.status==='Partial')?d.issues.data.items.length+' ('+d.issues.status+')':'Unknown'));
 if(d.issues.data&&d.issues.data.items)for(const issue of d.issues.data.items.slice(0,30))lines.push('- Issue #'+issue.number+' '+esc(issue.title)+'; labels '+(issue.labels||[]).join(', ')+'; assignees '+(issue.assignees||[]).join(', ')+'. '+(issue.url||''));
 for(const k of ['runs','artifacts','releases','events','rulesets','protection','code_scanning','dependabot','secret_scanning'])lines.push('- '+k+': **'+d[k].status+'**'+(domains[k].count==null?'':' ('+domains[k].count+')'));
 lines.push('','## Recent workflow job details','');
 if(d.runs.data&&d.runs.data.items)for(const run of d.runs.data.items.slice(0,20)){const jobs=run.jobs&&run.jobs.items||[];const bad=jobs.filter(j=>j.conclusion&&j.conclusion!=='success');lines.push('- Run #'+run.id+' '+esc(run.name)+' ['+String(run.head_sha||'').slice(0,7)+']: '+run.status+'/'+(run.conclusion||'pending')+(bad.length?'; non-success jobs: '+bad.map(j=>esc(j.name)+'='+esc(j.conclusion)).join(', '):''));}
 if(d.artifacts.data&&d.artifacts.data.items)for(const artifact of d.artifacts.data.items.slice(0,20))lines.push('- Artifact '+esc(artifact.name)+'; '+artifact.size_in_bytes+' bytes; expired='+artifact.expired+'; digest '+esc(artifact.digest||'not supplied'));
 if(d.releases.data&&d.releases.data.items)for(const release of d.releases.data.items.slice(0,10))lines.push('- Release '+esc(release.tag_name)+' '+esc(release.name)+'; published '+esc(release.published_at||'not published')+'; assets '+((release.assets||[]).length));
 if(Array.isArray(snap.main_checks.check_runs))for(const check of snap.main_checks.check_runs)lines.push('- Main check '+esc(check.name)+': '+esc(check.status)+' / '+esc(check.conclusion||'pending'));
 lines.push('','## Recent repository event ledger');
 const recentEvents=d.events.data&&d.events.data.items||[];
 if(d.events.status==='Verified'||d.events.status==='Partial'){
  lines.push('- Event history: **'+d.events.status+'** · '+recentEvents.length+' redacted records (GitHub Events API window; no comment bodies or raw issue text).');
  for(const event of recentEvents.slice(0,30))lines.push('- '+esc(event.type)+' '+esc(event.action||'')+' · '+esc(event.actor||'Unknown')+' · '+esc(event.number||event.resource_id||event.ref||'Unknown')+' · '+esc(event.revision_at||'Unknown'));
 }else lines.push('- Event history: **'+d.events.status+'**; unavailable is not interpreted as no activity.');
 lines.push('','## Latest event observation');
 if(snap.event_activity)lines.push('- '+esc(snap.event_activity.type)+' / '+esc(snap.event_activity.action||'no action')+'; actor '+esc(snap.event_activity.actor||'Unknown')+'; resource '+esc(snap.event_activity.number||snap.event_activity.run_id||snap.event_activity.check_run_id||snap.event_activity.release_id||snap.event_activity.ref||'Unknown')+'; revision '+esc(snap.event_activity.revision_at||snap.event_activity.after||'Unknown'));
 else lines.push('- No event payload was available; retained event evidence is Unknown.');
 lines.push('','## Bugs, checkpoints, runtime','- Bugs & Worms: '+(bugs?bugs.active_count+' active / '+bugs.resolved_count+' resolved':'Unknown'),'- TASK_STATE.md: '+(o.taskState?'Present':'Unknown')+'; BUILD_STATE.md: '+(o.buildState?'Present':'Unknown'),
 ...(bugs?bugs.active.map(b=>'- ['+b.type+'/'+b.severity+'] '+b.id+' ('+b.status+'): '+esc(b.summary)+' Next: '+esc(b.next_step)):[]),
 '- Agent runtime inventory: **'+agentRuntime.status+'**; configured keys '+(agentRuntime.configured_agent_count==null?'Unknown':agentRuntime.configured_agent_count)+'; fresh key-authenticated instances '+(agentRuntime.live_configured_agent_count==null?'Unknown':agentRuntime.live_configured_agent_count)+'; complete inventory: **No**; active total: **Unknown**.',
 ...(agentRuntime.agents||[]).map(a=>'- Runtime '+esc(a.agent_id||'unidentified')+': '+a.status+'; identity '+esc(a.identity_status||'not authenticated')+'; capabilities '+(a.capabilities.join(', ')||'not reported')+'; expiry '+esc(a.expires_at||'Unknown')),
 ...(agentRuntime.detail?['- Agent Sentinel: '+esc(agentRuntime.detail)]:[]),
 '- Main snapshot consistency: **'+mainConsistency.status+'** — final read '+(finalSha||'Unknown')+'.','',
 '## Blind spots');for(const x of limitations)lines.push('- '+esc(x));
 lines.push('','## Guarantees','- All collection uses GET requests only.','- Exact-head checks are queried by the current PR head SHA.','- Inaccessible data is Unknown, not zero.','- No Issues, PRs, comments, commits, releases, settings, or deployments are changed.');
 return{snapshot:snap,markdown:lines.join('\n')+'\n'};
}
async function main(){
 const fs=require('node:fs');let ledger=null,task=null,build=null,previous=null;
 const readJson=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch(_){return null;}};
 try{ledger=readJson('house/bugs-worms.json');}catch(_){}
 try{task=fs.readFileSync('TASK_STATE.md','utf8');}catch(_){}
 try{build=fs.readFileSync('BUILD_STATE.md','utf8');}catch(_){}
 if(process.env.NINO_PREVIOUS_SNAPSHOT_PATH)previous=readJson(process.env.NINO_PREVIOUS_SNAPSHOT_PATH);
 let eventPayload=null;
 if(process.env.GITHUB_EVENT_PATH)eventPayload=readJson(process.env.GITHUB_EVENT_PATH);
 const currentEvent=buildEventActivity(process.env.GITHUB_EVENT_NAME,eventPayload);
 const eventActivity=resolveEventActivity(currentEvent,previous);
 const r=await collect({ledger,taskState:task,buildState:build,eventActivity});
 fs.writeFileSync('repo-intelligence.json',JSON.stringify(r.snapshot,null,2)+'\n');
 fs.writeFileSync('repo-intelligence.md',r.markdown);
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,r.markdown);
 process.stdout.write(r.markdown);
}
if(require.main===module)main().catch(e=>{process.stderr.write(clean(e)+'\n');process.exitCode=1;});
module.exports={collect,client,attempt,collectAgentRuntime,buildEventActivity,resolveEventActivity,sanitizeRepositoryEvent};
