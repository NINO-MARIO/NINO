'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {buildRepositoryIntelligenceDashboard}=require('../repo-intelligence-dashboard');
const dashboard=require('../../house/status-dashboard-svg.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'nino-repo-dashboard-test-'));
try{
 const snapshot={schema_version:1,repository:{full_name:'NINO-MARIO/NINO',html_url:'https://github.com/NINO-MARIO/NINO'},observed_at:'2026-12-29T04:45:00Z',snapshot_main_sha:'a'.repeat(40),main_consistency:{status:'Verified',stable:true},coverage:{completeness:'Partial',verified_domains:13,total_domains:19},domains:{pull_requests:{status:'Verified',count:1}},pull_requests:{status:'Verified',data:[{number:531,title:'Repository Intelligence',url:'https://github.com/NINO-MARIO/NINO/pull/531',ancestry:{status:'ahead',ahead_by:73,behind_by:0},exact_head_checks:{status:'In progress',total:21}}]},main_checks:{status:'Verified',check_runs:[{name:'CI',status:'completed',conclusion:'success',html_url:'https://github.com/NINO-MARIO/NINO/actions/runs/1'}]},workflow_runs:{status:'Verified',data:{items:[]}},local_ledgers:{bugs_worms:{active:[{id:'BUG-STATUS-001',type:'bug',status:'fix_in_progress',summary:'Dashboard issue </script><script>alert(1)</script>'}]}},agent_runtime:{status:'Unknown',live_configured_agent_count:null,active_count:null,inventory_complete:false}};
 const result=buildRepositoryIntelligenceDashboard(snapshot,{outputDir:root});
 assert.ok(fs.existsSync(result.htmlPath));assert.ok(fs.existsSync(result.svgPath));
 assert.ok(result.svg.startsWith('<svg '));
 const html=fs.readFileSync(result.htmlPath,'utf8');
 assert.match(html,/window\.NINO_REPO_INTELLIGENCE=/);
 assert.match(html,/render\(window\.NINO_REPO_INTELLIGENCE\|\|empty\)/);
 assert.doesNotMatch(html,/script src="\.\//,'generated dashboard must be self-contained');
 assert.ok(!html.includes('alert(1)'),'untrusted report text must be base64-embedded, not executable HTML');
 assert.ok(result.svg.includes('&lt;/script&gt;'));
 assert.ok(result.model.metrics.some(x=>x.label==='Agent Runtime'&&x.status==='unknown'));
 assert.ok(result.model.metrics.some(x=>x.label==='Evidence coverage'&&x.status==='unknown'));
 assert.ok(result.model.findings.some(x=>x.label==='[BUG] BUG-STATUS-001'));
 assert.ok(result.model.findings.some(x=>x.label==='PR #531'&&x.status==='running'));
 assert.ok(result.model.visualizations.some(x=>x.type==='progress-ring'&&x.title==='Verified evidence coverage'));
 assert.ok(result.model.visualizations.some(x=>x.type==='bar-chart'&&x.title==='Main check outcomes'));
 assert.match(html,/root\.NINOSvgVisualization=api/,'self-contained HTML must embed the shared visualization library');
 assert.match(result.svg,/VISUAL INTELLIGENCE/,'rendered SVG must include the visualization section');
 assert.throws(()=>buildRepositoryIntelligenceDashboard({repository:{},domains:{}},{outputDir:root}),/not a repository-intelligence snapshot/);
 console.log('repo-intelligence-dashboard: self-contained HTML, base64-safe snapshot, evidence mapping, SVG preview and fail-closed Unknown states passed');
}finally{fs.rmSync(root,{recursive:true,force:true});}
