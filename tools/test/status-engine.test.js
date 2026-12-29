'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStatusSession,renderStatusSession,cleanupStatusSession,validateSvg}=require('../status-engine');
const dashboard=require('../../house/status-dashboard-svg.js');
const gvsiSkill=fs.readFileSync(path.join(__dirname,'../../skills/system/repo-self/visual-situational-intelligence/Skill.md'),'utf8');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'nino-status-test-')),at='2026-12-27T12:00:00.000Z';
const source={source_id:'github-main',kind:'github',locator:'https://api.example.test/main?access_token=supersecret123',observed_at:at,revision:'abc123'};
const observation={observation_id:'main-sha',source_id:'github-main',observed_at:at,status:'Verified',subject:'main',summary:'Live main ref was read with Bearer abcdefghijklmnop',revision:'abc123',evidence_ref:'github:refs/heads/main'};
const model={title:'GIDEON\u202e STATUS',summary:'Evidence-backed sample.',items:[{id:'main',label:'Ma\u200bin <script>alert(1)</script>',status:'Verified',detail:'Current\u2060 main ref is available. 👩\u200D💻',evidence_ids:['main-sha']}],visualizations:[{type:'progress-ring',title:'Coverage',value:75},{type:'bar-chart',title:'Check outcomes',data:[{label:'Passed',value:4},{label:'Failed',value:1}]},{type:'system-map',title:'Flow',nodes:[{id:'a',label:'Source'},{id:'b',label:'Render'}],edges:[{from:'a',to:'b'}]}]};
try{
 assert.match(gvsiSkill,/four real stateful host controls/i);assert.match(gvsiSkill,/ภาพรวม[\s\S]*หลักฐาน[\s\S]*ความเชื่อมโยง[\s\S]*วงจรงาน/);assert.match(gvsiSkill,/repository SVG success is not chat-display proof/i);assert.match(gvsiSkill,/Do not paste raw SVG source as a substitute for the interactive report/i);
 assert.equal(validateSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>').valid,false);
 assert.equal(validateSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>').valid,true);
 assert.throws(()=>createStatusSession({tempRoot:root,sources:[source],observations:[observation],statusModel:{items:[{id:'x',label:'x',status:'Verified',detail:'',evidence_ids:['missing']}]}}),/unknown evidence/);
 assert.throws(()=>createStatusSession({tempRoot:root,sources:[source],observations:[observation],statusModel:{items:[],visualizations:[{type:'progress-ring',title:'bad',value:101}]}}),/invalid statusModel.visualizations/);
 const s=createStatusSession({tempRoot:root,sources:[source],observations:[observation],statusModel:model,causalGraph:{nodes:[{id:'main'}],edges:[]}});
 const stored=fs.readFileSync(path.join(s.sessionDir,'evidence','observations.jsonl'),'utf8')+fs.readFileSync(path.join(s.sessionDir,'evidence','source-index.json'),'utf8');assert.equal(stored.includes('supersecret123'),false);assert.equal(stored.includes('abcdefghijklmnop'),false);
 const r=renderStatusSession(s.sessionDir);
 assert.equal(r.report.image_generation_used,false);assert.match(r.svg,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.equal(validateSvg(r.svg).valid,true);assert.ok(r.svg.includes('GIDEON STATUS'));assert.ok(r.svg.includes('Coverage'));assert.ok(r.svg.includes('Check outcomes'));assert.ok(r.svg.includes('Flow'));assert.ok(r.svg.includes('nino-viz-pulse'));assert.ok(r.svg.includes('Main &lt;script&gt;'));assert.ok(!/[\u202e\u200b\u2060\u034f]/u.test(r.svg),'status session must strip bidi, zero-width, word-joiner and combining grapheme controls');assert.ok(r.svg.includes('👩\u200D💻'),'status sanitizer must preserve ZWJ in legitimate emoji sequences');
 const cleanDashboard=dashboard.renderDashboard({title:'NI\u202eNO\u200b status',metrics:[{label:'CI\u2060 gate',status:'passed',detail:'verified\u034f status'}]});assert.equal(cleanDashboard.ok,true);assert.ok(cleanDashboard.svg.includes('NINO status'));assert.ok(cleanDashboard.svg.includes('CI gate'));assert.ok(!/[\u202e\u200b\u2060\u034f]/u.test(cleanDashboard.svg),'CI dashboard must strip invisible formatting characters');
 assert.equal(cleanupStatusSession({sessionDir:s.sessionDir,tempRoot:root,displayed:false}).cleaned,false);assert.equal(fs.existsSync(path.join(s.sessionDir,'evidence','observations.jsonl')),true);
 const c=cleanupStatusSession({sessionDir:s.sessionDir,tempRoot:root,displayed:true});assert.equal(c.cleaned,true);assert.deepEqual(c.result.deleted_directories,['evidence','model','render']);
 for(const n of ['evidence','model','render'])assert.equal(fs.existsSync(path.join(s.sessionDir,n)),false);
 assert.equal(fs.existsSync(path.join(s.sessionDir,'session-manifest.json')),true);assert.equal(fs.existsSync(path.join(s.sessionDir,'lifecycle','cleanup-result.json')),true);
 console.log('status-engine: evidence binding, XML escaping, SVG safety, display-gated cleanup and audit retention passed');
}finally{fs.rmSync(root,{recursive:true,force:true});}
