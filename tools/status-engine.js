'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const STATUSES=Object.freeze(['Verified','Stale','Partial','Unknown','Failed']);
const visualization=require('../house/svg-visualization.js');
const COLORS=Object.freeze({Verified:'#2dd4bf',Stale:'#fbbf24',Partial:'#60a5fa',Unknown:'#94a3b8',Failed:'#fb7185'});
const assert=(v,m)=>{if(!v)throw new Error(m);};
const readJson=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const writeJson=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n',{encoding:'utf8',flag:'wx'});
const dateOk=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
function safeText(v){return String(v==null?'':v).replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').replace(/\p{Cf}/gu,ch=>ch==='\u200C'||ch==='\u200D'?ch:'').replace(/[\u034f\u115f\u1160\u17b4\u17b5\u2800\u3164\uffa0]/gu,'').replace(/(Bearer\s+)[A-Za-z0-9._~+/-]{8,}/gi,'$1[REDACTED]').replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_[A-Za-z0-9_]{8,}|sk-[A-Za-z0-9_-]{8,})\b/gi,'[REDACTED]').replace(/([?&](?:access_token|token|api_key|apikey|secret|password|client_secret)=)[^&#\s]*/gi,'$1[REDACTED]').replace(/(authorization\s*[:=]\s*)[^\s,;]+/gi,'$1[REDACTED]');}
function safeSources(list){return list.map(s=>({source_id:s.source_id,kind:s.kind,locator:safeText(s.locator),observed_at:s.observed_at,revision:safeText(s.revision)}));}
function safeObservations(list){return list.map(o=>({observation_id:o.observation_id,source_id:o.source_id,observed_at:o.observed_at,status:o.status,subject:safeText(o.subject),summary:safeText(o.summary),revision:safeText(o.revision),evidence_ref:safeText(o.evidence_ref)}));}
function safeVisualizations(items){if(!Array.isArray(items))return[];return items.map(c=>{const out={type:c.type,title:safeText(c.title)};if(c.type==='progress-ring')out.value=c.value;else if(['bar-chart','line-chart','pie-chart'].includes(c.type))out.data=c.data.map(x=>({label:safeText(x.label),value:x.value}));else if(c.type==='system-map'){out.nodes=c.nodes.map(n=>({id:safeText(n.id),label:safeText(n.label)}));out.edges=(c.edges||[]).map(e=>({from:safeText(e.from),to:safeText(e.to)}));}else if(c.type==='pixel-grid')out.pixels=c.pixels.map(row=>row.slice());return out;});}
function safeModel(model){const out={title:safeText(model.title||'GIDEON STATUS'),summary:safeText(model.summary||''),items:model.items.map(i=>({id:safeText(i.id),label:safeText(i.label),status:i.status,detail:safeText(i.detail),evidence_ids:i.evidence_ids.slice()}))};if(model.visualizations!==undefined)out.visualizations=safeVisualizations(model.visualizations);return out;}
function safeGraph(graph){const g=graph||{nodes:[],edges:[]};return{nodes:(Array.isArray(g.nodes)?g.nodes:[]).map(n=>({id:safeText(n.id),label:safeText(n.label||n.id),evidence_ids:Array.isArray(n.evidence_ids)?n.evidence_ids.slice():[]})),edges:(Array.isArray(g.edges)?g.edges:[]).map(x=>({from:safeText(x.from),to:safeText(x.to),relation:safeText(x.relation),epistemic_state:safeText(x.epistemic_state||'hypothesis'),evidence_ids:Array.isArray(x.evidence_ids)?x.evidence_ids.slice():[]}))};}
function validateInputs(sources,observations,model){
 assert(Array.isArray(sources)&&Array.isArray(observations),'sources and observations must be arrays');
 if(model.visualizations!==undefined){const result=visualization.validate(model.visualizations);assert(result.ok,'invalid statusModel.visualizations: '+result.errors.join(', '));}
 assert(model&&Array.isArray(model.items)&&model.items.length<=12,'statusModel.items must be an array of at most 12 cards');
 const sourceIds=new Set();
 for(const s of sources){assert(s&&typeof s.source_id==='string'&&s.source_id.trim(),'source_id required');assert(!sourceIds.has(s.source_id),'duplicate source_id');assert(typeof s.kind==='string'&&dateOk(s.observed_at),'source kind and timestamp required');sourceIds.add(s.source_id);}
 const ids=new Set();
 for(const o of observations){assert(o&&typeof o.observation_id==='string'&&o.observation_id.trim(),'observation_id required');assert(!ids.has(o.observation_id),'duplicate observation_id');assert(sourceIds.has(o.source_id),'observation references unknown source');assert(dateOk(o.observed_at)&&STATUSES.includes(o.status),'invalid observation timestamp/status');assert(typeof o.subject==='string'&&o.subject.trim()&&typeof o.summary==='string','observation subject/summary required');ids.add(o.observation_id);}
 for(const i of model.items){assert(i&&typeof i.id==='string'&&typeof i.label==='string','status item id/label required');assert(STATUSES.includes(i.status)&&typeof i.detail==='string','invalid status item');assert(Array.isArray(i.evidence_ids),'evidence_ids required');for(const id of i.evidence_ids)assert(ids.has(id),'status item references unknown evidence: '+id);if(i.status!=='Unknown')assert(i.evidence_ids.length>0,'non-Unknown status requires evidence_ids');}
}
function escapeXml(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
function validateSvg(svg){
 if(typeof svg!=='string'||!/^<svg\b/.test(svg.trim())||!/<\/svg>\s*$/.test(svg))return{valid:false,reason:'SVG root/closing element missing'};
 const denied=[/<!DOCTYPE|<!ENTITY/i,/<\s*(script|foreignObject|iframe|image|use)\b/i,/\bon[a-z]+\s*=/i,/\b(?:href|xlink:href)\s*=/i,/javascript\s*:/i,/url\s*\(/i,/<\?xml-stylesheet/i];
 if(denied.some(r=>r.test(svg)))return{valid:false,reason:'SVG contains active or external content'};
 if(!/\bxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg))return{valid:false,reason:'SVG namespace missing'};
 return{valid:true,reason:null};
}
function renderStatusSvg(model){
 const items=model.items.length?model.items:[{label:'No verified observations',status:'Unknown',detail:'No evidence-backed status items were supplied.',evidence_ids:[]}];
 const visualizations=model.visualizations||[],visualY=132+items.length*88+24,renderedVisuals=visualization.renderVisualizations(visualizations,{x:32,y:visualY,width:896});assert(renderedVisuals.ok,'invalid status visualizations: '+renderedVisuals.errors.join(', '));
 const height=visualizations.length?Math.max(300,visualY+renderedVisuals.height+58):180+items.length*88;
 const cards=items.map((i,n)=>{const y=132+n*88,c=COLORS[i.status];return '<g><rect x="32" y="'+y+'" width="896" height="70" rx="12" fill="#101e2c" stroke="#29465c"/><rect x="32" y="'+y+'" width="5" height="70" rx="2" fill="'+c+'"/><text x="56" y="'+(y+27)+'" fill="#e5f3ff" font-size="16" font-weight="600">'+escapeXml(i.label)+'</text><text x="56" y="'+(y+50)+'" fill="#9bb3c5" font-size="12">'+escapeXml(String(i.detail).slice(0,180))+'</text><text x="900" y="'+(y+27)+'" fill="'+c+'" font-size="12" text-anchor="end" font-weight="700">'+i.status.toUpperCase()+'</text><text x="900" y="'+(y+50)+'" fill="#7892a7" font-size="10" text-anchor="end">'+i.evidence_ids.length+' EVIDENCE</text></g>';}).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 '+height+'" role="img" aria-labelledby="status-title status-desc"><title id="status-title">'+escapeXml(model.title||'GIDEON STATUS')+'</title><desc id="status-desc">'+escapeXml(model.summary||'Evidence-first system overview')+'</desc><rect width="960" height="'+height+'" rx="18" fill="#08131f"/><path d="M32 92H928" stroke="#29465c"/><text x="32" y="42" fill="#8fb8d2" font-size="12" letter-spacing="3">GIDEON / VISUAL SITUATIONAL INTELLIGENCE</text><text x="32" y="72" fill="#e5f3ff" font-size="22" font-weight="700">'+escapeXml(model.title||'GIDEON STATUS')+'</text><text x="928" y="72" fill="#8fb8d2" font-size="11" text-anchor="end">EVIDENCE-BOUND VIEW</text><text x="32" y="116" fill="#9bb3c5" font-size="12">'+escapeXml(model.summary||'Evidence-first system overview')+'</text>'+cards+renderedVisuals.svg+'<text x="32" y="'+(height-20)+'" fill="#688399" font-size="10">Unknown is not success · Values derive from validated observations</text></svg>';
}
function createStatusSession(options={}){
 const tempRoot=path.resolve(options.tempRoot||os.tmpdir()),rawSources=options.sources||[],rawObservations=options.observations||[],rawModel=options.statusModel||{title:'GIDEON STATUS',summary:'No status data supplied',items:[]};
 validateInputs(rawSources,rawObservations,rawModel);const sources=safeSources(rawSources),observations=safeObservations(rawObservations),model=safeModel(rawModel),graph=safeGraph(options.causalGraph);validateInputs(sources,observations,model);fs.mkdirSync(tempRoot,{recursive:true});assert(!fs.lstatSync(tempRoot).isSymbolicLink(),'tempRoot cannot be symlink');
 const work=fs.mkdtempSync(path.join(tempRoot,'nino-status-')),dir=path.join(work,'status-session');fs.mkdirSync(dir);for(const n of ['evidence','model','render','lifecycle'])fs.mkdirSync(path.join(dir,n));
 const sessionId=crypto.randomUUID(),createdAt=new Date().toISOString();
 writeJson(path.join(dir,'session-manifest.json'),{schema_version:1,session_id:sessionId,created_at:createdAt,state:'evidence_ready',source_count:sources.length,evidence_count:observations.length,retention:'ephemeral_until_displayed'});
 fs.writeFileSync(path.join(dir,'evidence','observations.jsonl'),observations.map(x=>JSON.stringify(x)).join('\n')+(observations.length?'\n':''),{encoding:'utf8',flag:'wx'});
 writeJson(path.join(dir,'evidence','source-index.json'),{schema_version:1,sources});
 writeJson(path.join(dir,'evidence','validation.json'),{schema_version:1,checked_at:createdAt,schema_valid:true,source_authentication:safeText((options.validation||{}).source_authentication||'caller_responsibility'),checks:Array.isArray((options.validation||{}).checks)?options.validation.checks.map(safeText):[]});
 writeJson(path.join(dir,'model','status-model.json'),model);writeJson(path.join(dir,'model','causal-graph.json'),graph);
 writeJson(path.join(dir,'lifecycle','cleanup-policy.json'),{schema_version:1,mode:'ephemeral',cleanup_after_display_confirmation:true,delete_paths:['evidence','model','render'],preserve_paths:['session-manifest.json','lifecycle/cleanup-policy.json','lifecycle/cleanup-result.json'],never_delete_outside_session:true,preserve_evidence_on_render_failure:true});
 return{sessionId,sessionDir:dir,tempRoot};
}
function renderStatusSession(dir){
 const mp=path.join(dir,'session-manifest.json'),manifest=readJson(mp);assert(manifest&&/^[a-f0-9-]{36}$/i.test(manifest.session_id),'invalid session manifest');
 const obs=fs.readFileSync(path.join(dir,'evidence','observations.jsonl'),'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse),sources=readJson(path.join(dir,'evidence','source-index.json')).sources,model=readJson(path.join(dir,'model','status-model.json'));
 validateInputs(sources,obs,model);const svg=renderStatusSvg(model),check=validateSvg(svg);assert(check.valid,check.reason);
 const svgPath=path.join(dir,'render','dashboard.svg');fs.writeFileSync(svgPath,svg,{encoding:'utf8',flag:'wx'});
 const report={schema_version:1,rendered_at:new Date().toISOString(),session_id:manifest.session_id,item_count:model.items.length,evidence_count:obs.length,svg_sha256:crypto.createHash('sha256').update(svg).digest('hex'),svg_validation:check,image_generation_used:false};
 writeJson(path.join(dir,'render','render-report.json'),report);manifest.state='rendered_waiting_for_display';manifest.rendered_at=report.rendered_at;fs.writeFileSync(mp,JSON.stringify(manifest,null,2)+'\n');return{svg,report,svgPath};
}
function cleanupStatusSession(options={}){
 if(options.displayed!==true)return{cleaned:false,reason:'display_not_confirmed'};
 const dir=path.resolve(options.sessionDir||'');assert(path.basename(dir)==='status-session'&&/^nino-status-/.test(path.basename(path.dirname(dir))),'cleanup target outside generated workspace');
 assert(fs.existsSync(dir)&&!fs.lstatSync(dir).isSymbolicLink(),'session directory missing or unsafe');
 const mp=path.join(dir,'session-manifest.json'),manifest=readJson(mp);assert(manifest&&/^[a-f0-9-]{36}$/i.test(manifest.session_id),'invalid manifest');
 const policy=readJson(path.join(dir,'lifecycle','cleanup-policy.json'));assert(policy.cleanup_after_display_confirmation===true&&JSON.stringify(policy.delete_paths)===JSON.stringify(['evidence','model','render']),'cleanup policy mismatch; evidence retained');
 const report=readJson(path.join(dir,'render','render-report.json')),svg=fs.readFileSync(path.join(dir,'render','dashboard.svg'),'utf8'),digest=crypto.createHash('sha256').update(svg).digest('hex');assert(digest===report.svg_sha256,'render digest mismatch; evidence retained');
 const removed=[];for(const n of ['evidence','model','render']){const target=path.join(dir,n);if(fs.existsSync(target)){assert(!fs.lstatSync(target).isSymbolicLink(),'refusing symlink cleanup');fs.rmSync(target,{recursive:true,force:false});removed.push(n);}}
 const completedAt=new Date().toISOString();Object.assign(manifest,{state:'cleaned_after_display',cleaned_at:completedAt,evidence_count:report.evidence_count,render_sha256:digest,evidence_content_retained:false});fs.writeFileSync(mp,JSON.stringify(manifest,null,2)+'\n');
 const result={schema_version:1,session_id:manifest.session_id,completed_at:completedAt,success:true,deleted_directories:removed,evidence_records_discarded:report.evidence_count,render_sha256:digest,preserved:['session-manifest.json','lifecycle/cleanup-policy.json','lifecycle/cleanup-result.json']};writeJson(path.join(dir,'lifecycle','cleanup-result.json'),result);return{cleaned:true,result};
}
module.exports={STATUSES,createStatusSession,renderStatusSession,cleanupStatusSession,validateSvg,renderStatusSvg};
