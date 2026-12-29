'use strict';
(function attach(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.NINOStatusDashboard=api;})(typeof globalThis!=='undefined'?globalThis:this,function(root){
const visual=root&&root.NINOSvgVisualization||(typeof require==='function'?require('./svg-visualization.js'):null);
const ALLOWED_STATUS=new Set(['verified','passed','failed','blocked','running','unknown','proposed']),MAX_ITEMS=24,MAX_TEXT=240;
function isObject(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
function cleanText(v,f){return typeof v==='string'?v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g,'').replace(/\p{Cf}/gu,ch=>ch==='\u200C'||ch==='\u200D'?ch:'').replace(/[\u034f\u115f\u1160\u17b4\u17b5\u2800\u3164\uffa0]/gu,'').slice(0,MAX_TEXT):(f||'');}
function escapeXml(v){return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
function safeUrl(v){if(typeof v!=='string'||v.length>2048)return null;try{const u=new URL(v);return u.protocol==='https:'||u.protocol==='http:'?u.href:null;}catch(_){return null;}}
function normalizeItem(i,k){if(!isObject(i))return null;const label=cleanText(i.label||i.name,''),status=typeof i.status==='string'?i.status:'unknown';if(!label||!ALLOWED_STATUS.has(status))return null;return{label,status,detail:cleanText(i.detail||i.claim||''),href:safeUrl(i.url||i.href),kind:k};}
function validateModel(m){if(!isObject(m))return{ok:false,errors:['model_must_be_object']};const errors=[];for(const k of ['metrics','findings','evidence']){if(m[k]!==undefined&&(!Array.isArray(m[k])||m[k].length>MAX_ITEMS))errors.push(k+'_must_be_array_with_at_most_'+MAX_ITEMS+'_items');if(Array.isArray(m[k])&&m[k].some(x=>!normalizeItem(x,k)))errors.push(k+'_contains_invalid_item');}if(m.visualizations!==undefined){if(!visual)errors.push('visualization_engine_unavailable');else{const v=visual.validate(m.visualizations);if(!v.ok)errors.push(...v.errors);}}return{ok:errors.length===0,errors};}
function statusLabel(s){return s.replace(/_/g,' ').toUpperCase();}
function statusColor(s){return({passed:'#16794a',verified:'#16794a',failed:'#b42318',blocked:'#b54708',running:'#175cd3',proposed:'#6941c6',unknown:'#667085'})[s]||'#667085';}

function evidenceStatus(value){
 if(value==='Verified'||value==='verified'||value==='Observed')return 'verified';
 if(value==='Failed'||value==='failed'||value==='failure'||value==='error')return 'failed';
 if(value==='Stale'||value==='blocked')return 'blocked';
 if(value==='In progress'||value==='running')return 'running';
 if(value==='passed'||value==='success')return 'passed';
 return 'unknown';
}
function fromRepositoryIntelligence(snapshot){
 if(!isObject(snapshot)||typeof snapshot.snapshot_main_sha!=='string'||!isObject(snapshot.repository)||!isObject(snapshot.domains))return null;
 const domains=snapshot.domains,coverage=snapshot.coverage||{},consistency=snapshot.main_consistency||{},repo=snapshot.repository;
 const bugs=(snapshot.local_ledgers&&snapshot.local_ledgers.bugs_worms)||{};
 const pulls=snapshot.pull_requests||{},prItems=Array.isArray(pulls.data)?pulls.data:[];
 const main=snapshot.main_checks||{},checkRuns=Array.isArray(main.check_runs)?main.check_runs:[];
 const runtime=snapshot.agent_runtime||{};
 const workflowRuns=(snapshot.workflow_runs&&snapshot.workflow_runs.data&&Array.isArray(snapshot.workflow_runs.data.items))?snapshot.workflow_runs.data.items:[];
 const sha=snapshot.snapshot_main_sha,shortSha=sha.slice(0,12);
 const countText=v=>v===null||v===undefined?'unknown':String(v);
 const domain=key=>domains[key]||{status:'Unknown',count:null};
 const conclusions=checkRuns.map(x=>String(x.conclusion||x.status||'unknown').toLowerCase());
 const failed=conclusions.some(x=>['failure','failed','timed_out','action_required','startup_failure'].includes(x));
 const pending=conclusions.some(x=>['queued','in_progress','pending','requested','waiting'].includes(x));
 const mainCheckStatus=main.status!=='Verified'||!Array.isArray(main.check_runs)?'unknown':failed?'failed':pending?'running':checkRuns.length&&conclusions.every(x=>x==='success')?'passed':'unknown';
 const metrics=[
  {label:'Main revision',status:evidenceStatus(consistency.status),detail:shortSha+' · '+(consistency.stable===true?'start/end SHA match':'consistency not fully verified')},
  {label:'Evidence coverage',status:coverage.completeness==='Complete'?'verified':'unknown',detail:countText(coverage.verified_domains)+'/'+countText(coverage.total_domains)+' domains verified · '+String(coverage.completeness||'Unknown')},
  {label:'Open pull requests',status:pulls.status==='Verified'?'verified':'unknown',detail:countText(domain('pull_requests').count)+' open · inventory '+String(pulls.status||'Unknown')},
  {label:'Main CI checks',status:mainCheckStatus,detail:main.status==='Verified'&&Array.isArray(main.check_runs)?checkRuns.length+' check runs captured':'checks '+String(main.status||'Unknown')},
  {label:'Agent Runtime',status:runtime.status==='Partial'?'running':evidenceStatus(runtime.status),detail:'live instances '+countText(runtime.live_configured_agent_count)+' · complete inventory '+(runtime.inventory_complete===true?'yes':'no')+' · total active '+countText(runtime.active_count)}
 ];
 const bugStatus=s=>s==='resolved'?'passed':s==='fix_in_progress'?'running':s==='confirmed'||s==='open'?'blocked':s==='wont_fix'||s==='duplicate'?'proposed':'unknown';
 const findings=[];
 (Array.isArray(bugs.active)?bugs.active:[]).slice(0,16).forEach(item=>{
  findings.push({label:'['+String(item.type||'item').toUpperCase()+'] '+String(item.id||'unidentified'),status:bugStatus(item.status),detail:String(item.summary||'No summary')+(item.severity?' · '+item.severity:'')+(item.next_step?' · Next: '+item.next_step:'')});
 });
 prItems.slice(0,8).forEach(pr=>{
  const checks=pr.exact_head_checks||{};
  findings.push({label:'PR #'+String(pr.number),status:evidenceStatus(checks.status),detail:String(pr.title||'')+' · '+String(checks.status||'Unknown')+' · checks '+countText(checks.total)+' · ancestry '+String(pr.ancestry&&pr.ancestry.status||'Unknown')});
 });
 const evidence=[];
 const repoUrl=safeUrl(repo.html_url||(repo.full_name?'https://github.com/'+repo.full_name:''));
 if(repoUrl)evidence.push({label:'Main '+shortSha,status:evidenceStatus(consistency.status),detail:'snapshot '+String(snapshot.observed_at||'time unknown'),url:repoUrl.replace(/\/$/,'')+'/commit/'+encodeURIComponent(sha)});
 prItems.slice(0,6).forEach(pr=>{const url=safeUrl(pr.url);if(url)evidence.push({label:'PR #'+String(pr.number),status:evidenceStatus(pr.exact_head_checks&&pr.exact_head_checks.status),detail:String(pr.title||'Pull request'),url});});
 checkRuns.slice(0,8).forEach(item=>{const url=safeUrl(item.html_url||item.details_url);if(url)evidence.push({label:String(item.name||'Main check'),status:evidenceStatus(item.conclusion||item.status),detail:String(item.conclusion||item.status||'Unknown'),url});});
 workflowRuns.slice(0,8).forEach(item=>{const url=safeUrl(item.html_url||item.url);if(url)evidence.push({label:String(item.name||'Workflow run'),status:evidenceStatus(item.conclusion||item.status),detail:String(item.conclusion||item.status||'Unknown')+' · '+String(item.head_sha||'SHA unknown').slice(0,12),url});});
 const visualizations=[];const total=Number(coverage.total_domains),verified=Number(coverage.verified_domains);if(Number.isSafeInteger(total)&&total>0&&Number.isSafeInteger(verified)&&verified>=0&&verified<=total)visualizations.push({type:'progress-ring',title:'Verified evidence coverage',value:Math.round(verified/total*1000)/10});if(checkRuns.length){const counts={Passed:0,Failed:0,Running:0,Unknown:0};conclusions.forEach(x=>{if(x==='success')counts.Passed++;else if(['failure','failed','timed_out','action_required','startup_failure'].includes(x))counts.Failed++;else if(['queued','in_progress','pending','requested','waiting'].includes(x))counts.Running++;else counts.Unknown++;});visualizations.push({type:'bar-chart',title:'Main check outcomes',data:Object.keys(counts).map(label=>({label,value:counts[label]}))});}return{title:(repo.full_name||'NINO')+' Repository Intelligence',subtitle:'Observed '+String(snapshot.observed_at||'time unknown')+' · Main '+shortSha+' · coverage '+String(coverage.completeness||'Unknown'),revision:sha,metrics:metrics.slice(0,MAX_ITEMS),findings:findings.slice(0,MAX_ITEMS),evidence:evidence.slice(0,MAX_ITEMS),visualizations};
}

function renderDashboard(m){const v=validateModel(m);if(!v.ok)return{ok:false,errors:v.errors,svg:null};const title=cleanText(m.title,'Status dashboard')||'Status dashboard',subtitle=cleanText(m.subtitle,'Evidence-aware status summary'),revision=cleanText(m.revision,''),metrics=(m.metrics||[]).map(x=>normalizeItem(x,'metrics')),findings=(m.findings||[]).map(x=>normalizeItem(x,'findings')),evidence=(m.evidence||[]).map(x=>normalizeItem(x,'evidence')),visualizations=m.visualizations||[],width=960,rh=48,esc=escapeXml;
const text=(x,y,t,size,color,weight)=>'<text x="'+x+'" y="'+y+'" font-family="Inter,Arial,sans-serif" font-size="'+size+'" font-weight="'+(weight||400)+'" fill="'+color+'">'+esc(t)+'</text>',section=(t,y)=>text(32,y,t,15,'#344054',700);
const row=(i,y,c)=>{const color=statusColor(i.status),label=i.label+(i.detail?' — '+i.detail:''),node='<g><rect x="32" y="'+(y-22)+'" width="896" height="'+(c?30:40)+'" rx="8" fill="#f8fafc" stroke="#e4e7ec"/><circle cx="50" cy="'+(y-(c?7:2))+'" r="5" fill="'+color+'"/>'+text(66,y,label,c?12:13,'#344054',500)+text(900,y,statusLabel(i.status),10,color,700)+'</g>';return i.href?'<a href="'+esc(i.href)+'" target="_blank" rel="noopener noreferrer">'+node+'</a>':node;};
let y=142,body='';body+=section('KEY SIGNALS',y);y+=32;if(metrics.length)metrics.forEach(i=>{body+=row(i,y,false);y+=rh;});else{body+=text(40,y,'No metrics supplied',12,'#667085');y+=rh;}
if(visualizations.length){body+=section('VISUAL INTELLIGENCE',y+2);y+=18;const rendered=visual.renderVisualizations(visualizations,{x:32,y,width:896});if(!rendered.ok)return{ok:false,errors:rendered.errors,svg:null};body+=rendered.svg;y+=rendered.height+20;}
body+=section('FINDINGS',y+2);y+=34;if(findings.length)findings.forEach(i=>{body+=row(i,y,false);y+=rh;});else{body+=text(40,y,'No findings supplied',12,'#667085');y+=rh;}body+=section('EVIDENCE TRACE',y+2);y+=30;if(evidence.length)evidence.forEach(i=>{body+=row(i,y,true);y+=34;});else{body+=text(40,y,'No evidence references supplied',12,'#667085');y+=34;}
const height=y+30,svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" role="img" aria-labelledby="dashboard-title dashboard-desc"><title id="dashboard-title">'+esc(title)+'</title><desc id="dashboard-desc">Evidence-aware status summary. Status labels are explicit and not color-only.</desc><rect width="100%" height="100%" rx="18" fill="#ffffff"/><rect x="0" y="0" width="'+width+'" height="104" rx="18" fill="#101828"/>'+text(32,43,title,24,'#ffffff',700)+text(32,70,subtitle,12,'#d0d5dd',400)+text(928,70,revision?'REV '+revision.slice(0,12):'REVISION NOT PROVIDED',10,'#d0d5dd',600)+body+'<line x1="32" y1="'+(height-26)+'" x2="928" y2="'+(height-26)+'" stroke="#e4e7ec"/>'+text(32,height-10,'Generated from supplied model data • Missing evidence remains unknown',10,'#667085')+'</svg>';
const bytes=typeof TextEncoder!=='undefined'?new TextEncoder().encode(svg).length:(typeof Buffer!=='undefined'?Buffer.byteLength(svg,'utf8'):svg.length);return{ok:true,errors:[],svg,source_available:true,source_bytes:bytes,rendered_preview_requires_host:true};}
return Object.freeze({renderDashboard,validateModel,escapeXml,safeUrl,fromRepositoryIntelligence});});
