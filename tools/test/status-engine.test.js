'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStatusSession,renderStatusSession,cleanupStatusSession,validateSvg}=require('../status-engine');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'nino-status-test-')),at='2026-12-27T12:00:00.000Z';
const source={source_id:'github-main',kind:'github',locator:'https://api.example.test/main?access_token=supersecret123',observed_at:at,revision:'abc123'};
const observation={observation_id:'main-sha',source_id:'github-main',observed_at:at,status:'Verified',subject:'main',summary:'Live main ref was read with Bearer abcdefghijklmnop',revision:'abc123',evidence_ref:'github:refs/heads/main'};
const model={title:'GIDEON STATUS',summary:'Evidence-backed sample.',items:[{id:'main',label:'Main <script>alert(1)</script>',status:'Verified',detail:'Current main ref is available.',evidence_ids:['main-sha']}]};
try{
 assert.equal(validateSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>').valid,false);
 assert.equal(validateSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>').valid,true);
 assert.throws(()=>createStatusSession({tempRoot:root,sources:[source],observations:[observation],statusModel:{items:[{id:'x',label:'x',status:'Verified',detail:'',evidence_ids:['missing']}]}}),/unknown evidence/);
 const s=createStatusSession({tempRoot:root,sources:[source],observations:[observation],statusModel:model,causalGraph:{nodes:[{id:'main'}],edges:[]}});
 const stored=fs.readFileSync(path.join(s.sessionDir,'evidence','observations.jsonl'),'utf8')+fs.readFileSync(path.join(s.sessionDir,'evidence','source-index.json'),'utf8');assert.equal(stored.includes('supersecret123'),false);assert.equal(stored.includes('abcdefghijklmnop'),false);
 const r=renderStatusSession(s.sessionDir);
 assert.equal(r.report.image_generation_used,false);assert.match(r.svg,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.equal(validateSvg(r.svg).valid,true);
 assert.equal(cleanupStatusSession({sessionDir:s.sessionDir,tempRoot:root,displayed:false}).cleaned,false);assert.equal(fs.existsSync(path.join(s.sessionDir,'evidence','observations.jsonl')),true);
 const c=cleanupStatusSession({sessionDir:s.sessionDir,tempRoot:root,displayed:true});assert.equal(c.cleaned,true);assert.deepEqual(c.result.deleted_directories,['evidence','model','render']);
 for(const n of ['evidence','model','render'])assert.equal(fs.existsSync(path.join(s.sessionDir,n)),false);
 assert.equal(fs.existsSync(path.join(s.sessionDir,'session-manifest.json')),true);assert.equal(fs.existsSync(path.join(s.sessionDir,'lifecycle','cleanup-result.json')),true);
 console.log('status-engine: evidence binding, XML escaping, SVG safety, display-gated cleanup and audit retention passed');
}finally{fs.rmSync(root,{recursive:true,force:true});}
