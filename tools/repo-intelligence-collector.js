'use strict';
const API=(process.env.GITHUB_API_URL||'https://api.github.com').replace(/\/$/,'');
const REPO=process.env.GITHUB_REPOSITORY||'';
const TOKEN=process.env.GITHUB_TOKEN||'';
const PAGE=100,MAX=10;
const stamp=()=>new Date().toISOString();
const status=(s,d,detail)=>({status:s,data:d===undefined?null:d,detail:detail||null});
const clean=e=>String(e&&e.message||e).replace(/Bearer\s+\S+/gi,'Bearer [REDACTED]').slice(0,300);
function client(o={}) {
 const fetcher=o.fetch||global.fetch,api=o.api||API,token=o.token===undefined?TOKEN:o.token;
 async function request(url){const r=await fetcher(url,{method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})}});if(!r.ok){const e=new Error('GitHub API '+r.status+' '+url);e.status=r.status;throw e;}return{body:await r.json(),link:r.headers&&r.headers.get('link')||''};}
 async function get(url){return(await request(url)).body;}
 async function pages(url,cap=MAX){let items=[],next=url,n=0;while(next&&n<cap){const x=await request(next),b=x.body;items.push(...(Array.isArray(b)?b:(b.items||b.workflow_runs||b.artifacts||b.workflows||b.jobs||[])));const m=x.link.match(/<([^>]+)>;\s*rel="next"/);next=m?m[1]:null;n++;}return{items,complete:!next,pages:n};}
 return{get,pages,api};
}
async function attempt(fn){try{return status('Verified',await fn());}catch(e){return status(e.status===403||e.status===404?'Unknown':'Failed',null,clean(e));}}
async function collect(o={}){
 const repo=o.repository||REPO;if(!repo.includes('/'))throw Error('GITHUB_REPOSITORY must be owner/name');
 const c=client(o),root=c.api+'/repos/'+repo,observed=stamp(),limitations=[];
 const [meta,ref]=await Promise.all([attempt(()=>c.get(root)),attempt(()=>c.get(root+'/git/ref/heads/main'))]);
 const sha=ref.data&&ref.data.object&&ref.data.object.sha||null;
 if(!sha)limitations.push('Live main SHA unavailable.');
 const keys=['branches','pulls','issues','workflows','runs','artifacts','releases','rulesets','code_scanning','dependabot','secret_scanning','protection','main_status','main_checks'];
 const urls=[
 root+'/branches?per_page='+PAGE,root+'/pulls?state=open&sort=updated&direction=desc&per_page='+PAGE,
 root+'/issues?state=open&sort=updated&direction=desc&per_page='+PAGE,root+'/actions/workflows?per_page='+PAGE,
 root+'/actions/runs?per_page='+PAGE,root+'/actions/artifacts?per_page='+PAGE,root+'/releases?per_page='+PAGE,
 root+'/rulesets?per_page='+PAGE,root+'/code-scanning/alerts?state=open&per_page='+PAGE,
 root+'/dependabot/alerts?state=open&per_page='+PAGE,root+'/secret-scanning/alerts?state=open&per_page='+PAGE,
 root+'/branches/main/protection',root+'/commits/'+sha+'/status',root+'/commits/'+sha+'/check-runs?per_page='+PAGE
 ];
 const results=await Promise.all(urls.map((u,i)=>attempt(()=>i===0||i===1||i===2||i===3||i===4||i===5||i===6||i===7||i===8||i===9||i===10?c.pages(u,i>=4&&i<=6?3:MAX):c.get(u))));
 const d={};keys.forEach((k,i)=>d[k]=results[i]);
 for(const k of ['branches','pulls','issues','workflows','runs','artifacts','releases','rulesets','code_scanning','dependabot','secret_scanning']) {
  if(d[k].status==='Verified'&&d[k].data&&!d[k].data.complete)d[k]=status('Partial',d[k].data,'Inventory exceeded the configured pagination cap.');
 }
 if(d.issues.status==='Verified'||d.issues.status==='Partial')d.issues=status(d.issues.data.complete?'Verified':'Partial',{...d.issues.data,items:d.issues.data.items.filter(x=>!x.pull_request)},d.issues.data.complete?null:'Issue inventory capped.');
 if(d.pulls.status==='Verified'||d.pulls.status==='Partial'){
  const prs=d.pulls.data.items.slice(0,50);
  const enriched=await Promise.all(prs.map(async p=>{
   const h=p.head&&p.head.sha;if(!h)return{number:p.number,title:p.title,head_sha:null,exact_head_checks:{status:'Unknown',total:0},ancestry:{status:'Unknown'},reviews:{total:0}};
   const baseSha=p.base&&p.base.ref===((meta.data&&meta.data.default_branch)||'main')&&sha?sha:p.base&&p.base.sha;
   const [cmp,checks,commitStatus,reviews]=await Promise.all([
    attempt(()=>c.get(root+'/compare/'+encodeURIComponent(baseSha)+'...'+encodeURIComponent(h))),
    attempt(()=>c.get(root+'/commits/'+encodeURIComponent(h)+'/check-runs?per_page='+PAGE)),
    attempt(()=>c.get(root+'/commits/'+encodeURIComponent(h)+'/status')),
    attempt(()=>c.pages(root+'/pulls/'+p.number+'/reviews?per_page='+PAGE))
   ]);
   const cr=checks.data&&checks.data.check_runs||[],ss=commitStatus.data&&commitStatus.data.statuses||[];
   const newest=(items,keyOf,dateOf)=>{const map=new Map();for(const item of items){const key=keyOf(item),time=Date.parse(dateOf(item)||'')||0,old=map.get(key);if(!old||time>=old.time)map.set(key,{item,time});}return Array.from(map.values()).map(x=>x.item);};
   const currentCr=newest(cr,x=>(x.name||'')+':'+String(x.app&&(x.app.id||x.app.slug)||''),x=>x.created_at||x.started_at||x.completed_at);
   const currentSs=newest(ss,x=>x.context||'',x=>x.updated_at||x.created_at);
   const checkCoverage=checks.status==='Verified'&&commitStatus.status==='Verified'?'Verified':'Partial';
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
    exact_head_checks:{head_sha:h,status:fail?'Failed':pending?'In progress':incomplete||checkCoverage==='Partial'?'Partial':states.length?'Observed':'Unknown',coverage:checkCoverage,total:states.length,failed:states.filter(x=>failStates.includes(String(x).toLowerCase())).length,incomplete:states.filter(x=>incompleteStates.includes(String(x).toLowerCase())).length,check_runs:currentCr,statuses:currentSs},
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
 const ledger=o.ledger||null,bugs=ledger?{active_count:(ledger.active_bugs||[]).length+(ledger.active_worms||[]).length,resolved_count:(ledger.resolved_bugs||[]).length+(ledger.resolved_worms||[]).length,updated_on:ledger.updated_on||null,active:(ledger.active_bugs||[]).concat(ledger.active_worms||[]).map(x=>({id:x.id,type:x.type,status:x.status,severity:x.severity,summary:x.summary,next_step:x.next_step})),resolved:(ledger.resolved_bugs||[]).concat(ledger.resolved_worms||[]).map(x=>({id:x.id,type:x.type,status:x.status,resolved_at:x.resolved_at,summary:x.summary}))}:null;
 for(const k of ['rulesets','protection','code_scanning','dependabot','secret_scanning'])if(d[k].status!=='Verified')limitations.push(k+' is inaccessible or unavailable; count/state is Unknown, not zero.');
 for(const k of ['runs','artifacts','releases'])if(d[k].data&&!d[k].data.complete)limitations.push(k+' list capped at three pages.');
 const domains={};
 const add=(k,x,count)=>domains[k]={status:x.status,count:count===undefined?null:count,detail:x.detail||null};
 add('repository',meta,meta.data?1:null);add('main',ref,sha?1:null);
 for(const k of keys)add(k==='pulls'?'pull_requests':k,d[k],d[k].data?(k==='runs'&&d[k].data.observed_total!==undefined?d[k].data.observed_total:(Array.isArray(d[k].data)?d[k].data.length:(Array.isArray(d[k].data.items)?d[k].data.items.length:1))):null);
 add('bugs_worms',status(bugs?'Verified':'Unknown',bugs),bugs?bugs.active_count:null);
 const vals=Object.values(domains),verified=vals.filter(x=>x.status==='Verified').length;
 const snap={schema_version:1,collector:{name:'nino-repository-intelligence',version:'1.0.0',mode:'read-only'},
 repository:meta.data?{full_name:meta.data.full_name,default_branch:meta.data.default_branch,visibility:meta.data.visibility,html_url:meta.data.html_url}:{full_name:repo},
 observed_at:observed,snapshot_main_sha:sha,coverage:{completeness:verified===vals.length?'Complete':verified?'Partial':'Unknown',verified_domains:verified,total_domains:vals.length,limitations},
 domains,pull_requests:d.pulls,issues:d.issues,branches:d.branches,workflows:d.workflows,workflow_runs:d.runs,artifacts:d.artifacts,releases:d.releases,rulesets:d.rulesets,
 branch_protection:d.protection,security:{code_scanning:d.code_scanning,dependabot_alerts:d.dependabot,secret_scanning_alerts:d.secret_scanning},
 main_checks:{head_sha:sha,status:d.main_checks.status,check_runs:d.main_checks.data&&d.main_checks.data.check_runs||[],statuses:d.main_status.data&&d.main_status.data.statuses||[]},
 local_ledgers:{bugs_worms:bugs,task_state:o.taskState?'Present':'Unknown',build_state:o.buildState?'Present':'Unknown',task_state_preview:o.taskState?String(o.taskState).split(/\r?\n/).slice(0,50).join('\n'):null,build_state_preview:o.buildState?String(o.buildState).split(/\r?\n/).slice(0,50).join('\n'):null},
 agent_runtime:{status:'Unknown',active_count:null,source:'no-authenticated-live-heartbeat',detail:'Configured agents are not proof of active processes.'}};
 const esc=x=>String(x==null?'—':x).replace(/\\/g,'\\\\').replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
 const lines=['# NINO Repository Intelligence','', '- Repository: '+esc(snap.repository.full_name),'- Observed UTC: '+observed,'- Main SHA: '+(sha||'Unknown'),'- Coverage: **'+snap.coverage.completeness+'**','',
 '## Domain coverage','','| Domain | Status | Count |','|---|---|---:|'];
 for(const [k,v] of Object.entries(domains))lines.push('| '+k+' | **'+v.status+'**'+(v.detail?' — '+esc(v.detail):'')+' | '+(v.count==null?'—':v.count)+' |');
 lines.push('','## Open pull requests','');
 if(d.pulls.status!=='Verified'&&d.pulls.status!=='Partial')lines.push('- Inventory unavailable; not interpreted as zero.');
 else if(!d.pulls.data.length)lines.push('- No open PRs observed.');
 else for(const p of d.pulls.data)lines.push('- **#'+p.number+' '+esc(p.title)+'** — '+p.base+' → '+p.head+'; head '+(p.head_sha||'Unknown')+'; ancestry '+p.ancestry.status+' ('+(p.ancestry.ahead_by??'—')+' ahead / '+(p.ancestry.behind_by??'—')+' behind); exact-head checks **'+p.exact_head_checks.status+'** ('+p.exact_head_checks.total+'); reviews '+p.reviews.total+'. '+(p.url||''));
 lines.push('','## Issues and delivery','- Open issues excluding PRs: '+((d.issues.status==='Verified'||d.issues.status==='Partial')?d.issues.data.items.length+' ('+d.issues.status+')':'Unknown'));
 if(d.issues.data&&d.issues.data.items)for(const issue of d.issues.data.items.slice(0,30))lines.push('- Issue #'+issue.number+' '+esc(issue.title)+'; labels '+(issue.labels||[]).join(', ')+'; assignees '+(issue.assignees||[]).join(', ')+'. '+(issue.url||''));
 for(const k of ['runs','artifacts','releases','rulesets','protection','code_scanning','dependabot','secret_scanning'])lines.push('- '+k+': **'+d[k].status+'**'+(domains[k].count==null?'':' ('+domains[k].count+')'));
 lines.push('','## Recent workflow job details','');
 if(d.runs.data&&d.runs.data.items)for(const run of d.runs.data.items.slice(0,20)){const jobs=run.jobs&&run.jobs.items||[];const bad=jobs.filter(j=>j.conclusion&&j.conclusion!=='success');lines.push('- Run #'+run.id+' '+esc(run.name)+' ['+String(run.head_sha||'').slice(0,7)+']: '+run.status+'/'+(run.conclusion||'pending')+(bad.length?'; non-success jobs: '+bad.map(j=>esc(j.name)+'='+esc(j.conclusion)).join(', '):''));}
 if(d.artifacts.data&&d.artifacts.data.items)for(const artifact of d.artifacts.data.items.slice(0,20))lines.push('- Artifact '+esc(artifact.name)+'; '+artifact.size_in_bytes+' bytes; expired='+artifact.expired+'; digest '+esc(artifact.digest||'not supplied'));
 if(d.releases.data&&d.releases.data.items)for(const release of d.releases.data.items.slice(0,10))lines.push('- Release '+esc(release.tag_name)+' '+esc(release.name)+'; published '+esc(release.published_at||'not published')+'; assets '+((release.assets||[]).length));
 if(snap.main_checks.check_runs.length)for(const check of snap.main_checks.check_runs)lines.push('- Main check '+esc(check.name)+': '+esc(check.status)+' / '+esc(check.conclusion||'pending'));
 lines.push('','## Bugs, checkpoints, runtime','- Bugs & Worms: '+(bugs?bugs.active_count+' active / '+bugs.resolved_count+' resolved':'Unknown'),'- TASK_STATE.md: '+(o.taskState?'Present':'Unknown')+'; BUILD_STATE.md: '+(o.buildState?'Present':'Unknown'),
 ...(bugs?bugs.active.map(b=>'- ['+b.type+'/'+b.severity+'] '+b.id+' ('+b.status+'): '+esc(b.summary)+' Next: '+esc(b.next_step)):[]),
 '- Agent runtime: **Unknown** — no authenticated heartbeat registry.','',
 '## Blind spots');for(const x of limitations)lines.push('- '+esc(x));
 lines.push('','## Guarantees','- All collection uses GET requests only.','- Exact-head checks are queried by the current PR head SHA.','- Inaccessible data is Unknown, not zero.','- No Issues, PRs, comments, commits, releases, settings, or deployments are changed.');
 return{snapshot:snap,markdown:lines.join('\n')+'\n'};
}
async function main(){const fs=require('node:fs');let ledger=null,task=null,build=null;try{ledger=JSON.parse(fs.readFileSync('house/bugs-worms.json','utf8'));}catch(_){}try{task=fs.readFileSync('TASK_STATE.md','utf8');}catch(_){}try{build=fs.readFileSync('BUILD_STATE.md','utf8');}catch(_){}const r=await collect({ledger,taskState:task,buildState:build});fs.writeFileSync('repo-intelligence.json',JSON.stringify(r.snapshot,null,2)+'\n');fs.writeFileSync('repo-intelligence.md',r.markdown);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,r.markdown);process.stdout.write(r.markdown);}
if(require.main===module)main().catch(e=>{process.stderr.write(clean(e)+'\n');process.exitCode=1;});
module.exports={collect,client,attempt};
