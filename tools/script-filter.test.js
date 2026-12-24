'use strict';
const assert=require('assert');
const f=require('./script-filter.js');
const fs=require('fs'),os=require('os'),path=require('path'),{spawnSync}=require('child_process');
const snapshot={schema_version:1,kind:'immutable-git-tree-snapshot',repository:'NINO-MARIO/NINO',ancestor:{pull_request:205,merge_commit:f.BASELINE_COMMIT,tree_sha:f.BASELINE_TREE},file_count:f.BASELINE_COUNT,files:Array.from({length:f.BASELINE_COUNT},(_,i)=>({path:'file-'+String(i).padStart(4,'0')+'.js',mode:'100644',sha:'a'.repeat(40)}))};
assert.strictEqual(f.validateSnapshot(snapshot).ok,true);
assert.strictEqual(f.validateSnapshot({...snapshot,ancestor:{...snapshot.ancestor,merge_commit:'0'.repeat(40)}}).ok,false);
assert.strictEqual(f.validateSnapshot({...snapshot,file_count:1}).ok,false);
assert.strictEqual(f.validateSnapshot({...snapshot,files:[snapshot.files[0],snapshot.files[0],...snapshot.files.slice(2)]}).ok,false);
assert.strictEqual(f.validateSnapshot({...snapshot,files:[{...snapshot.files[0],path:'../outside.js'},...snapshot.files.slice(1)]}).ok,false);
assert.strictEqual(f.normalizeLocalScriptSrc('https://cdn.example.test/app.js').external,true);
assert.strictEqual(f.normalizeLocalScriptSrc('/tools/app.js').path,'tools/app.js');
assert.ok(f.normalizeLocalScriptSrc('../outside.js').error);
assert.deepStrictEqual(f.parseNameStatus('A\0new.js\0M\0old.py\0D\0gone.sh\0'),[{status:'A',path:'new.js'},{status:'M',path:'old.py'},{status:'D',path:'gone.sh'}]);
const a='function alpha(x) { return x + 1; }\n', b='// other comment\nfunction alpha ( x ){return x+1;}\n', c='function beta(y) { return y * 9; }\n';
assert.strictEqual(f.compare(a,b,'.js').exact,true);
assert.strictEqual(f.compare(a,c,'.js').exact,false);
const privateIife = `(function(){\nvar privateState = 1;\nfunction privateRunner() {}\n})();\n`;
assert.strictEqual(f.topLevelNames(privateIife).size, 0, 'declarations inside a whole-file IIFE are not page globals');
const complexPrivateIife = [
  '(function(){',
  'var matcher = /[{}]/;',
  'var interpolated = `value ${(() => ({ ok: true }))()}`;',
  'function privateRunner() {}',
  '})();'
].join('\n');
assert.strictEqual(f.topLevelNames(complexPrivateIife).size, 0, 'IIFE scope detection handles regex literals and template interpolation');
const githubAgentPath = path.join(__dirname, '..', 'github-agent.js');
if (fs.existsSync(githubAgentPath)) {
  const githubAgentSource = fs.readFileSync(githubAgentPath, 'utf8');
  assert.strictEqual(f.topLevelNames(githubAgentSource).size, 0, 'the real GitHub Agent IIFE must not be reported as page-global declarations');
}
const ordinaryPageScript = 'var pageGlobal = 1;\nfunction pageRunner() {}\n';
assert.deepStrictEqual([...f.topLevelNames(ordinaryPageScript)], ['pageGlobal', 'pageRunner'], 'ordinary page-global declarations remain visible to the collision scanner');
const mixedScript = '(function(){\nvar privateState = 1;\n})();\nvar pageGlobalAfterIife = 2;\n';
assert.ok(f.topLevelNames(mixedScript).has('pageGlobalAfterIife'), 'a file with top-level code outside an IIFE must not be skipped');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'nino-filter-test-'));
fs.mkdirSync(path.join(root,'tools','baselines'),{recursive:true});
fs.mkdirSync(path.join(root,'house'),{recursive:true});
fs.mkdirSync(path.join(root,'.github','workflows'),{recursive:true});
fs.writeFileSync(path.join(root,'.github','workflows','ci.yml'),'run: node tools/script-filter.test.js');
fs.writeFileSync(path.join(root,'tools/new-worker.js'),'function newWorker(){ return true; }');
fs.writeFileSync(path.join(root,'tools/existing.js'),'function existing(){ return true; }');
fs.writeFileSync(path.join(root,'tools','baselines','pr205-tree.json'),JSON.stringify({files:[{path:'tools/existing.js'}]}));
fs.writeFileSync(path.join(root,'tools/script-filter.test.js'),'// test marker');
fs.writeFileSync(path.join(root,'house','pr205-capability-test-map.json'),JSON.stringify({schema_version:1,kind:'pr205-capability-test-map',ancestor:{pull_request:205,merge_commit:f.BASELINE_COMMIT},capabilities:[{id:'TEST-CAP',source_paths:['tools/existing.js'],status:'direct',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]}));
fs.writeFileSync(path.join(root,'index.html'),'<script src="tools/existing.js"></script><script src="tools/new-worker.js"></script>');
fs.writeFileSync(path.join(root,'tools/existing.js'),'function sharedPageSymbol(){ return 1; }');
fs.writeFileSync(path.join(root,'tools/new-worker.js'),'function sharedPageSymbol(){ return 2; }');
assert.strictEqual(f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]).ok,false,'page-global redeclaration must be rejected');
fs.writeFileSync(path.join(root,'tools/new-worker.js'),'function distinctPageSymbol(){ return 2; }');
assert.strictEqual(f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]).ok,true,'distinct page-global declaration must pass');
fs.writeFileSync(path.join(root,'index.html'),'<script src="tools/new-worker.js"></script>');
fs.writeFileSync(path.join(root,'chat.html'),'<script src="tools/existing.js"></script>');
fs.writeFileSync(path.join(root,'tools/existing.js'),'function distinctPageSymbol(){ return 1; }');
fs.writeFileSync(path.join(root,'tools/new-worker.js'),'function distinctPageSymbol(){ return 2; }');
assert.strictEqual(f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]).ok,true,'separate pages must not be treated as a shared global scope');

const outside=path.join(os.tmpdir(),'nino-filter-outside-'+process.pid+'.js');
fs.writeFileSync(outside,'function outsideRunnerSymbol(){ return 1; }');
fs.writeFileSync(path.join(root,'index.html'),'<script src="../'+path.basename(outside)+'"></script>');
const traversal=f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]);
assert.strictEqual(traversal.ok,false,'candidate HTML traversal paths must be rejected');
assert.ok(traversal.errors.some(x=>x.includes('unsafe script src path')));
const escapePath=path.join(root,'tools','escape.js');
fs.symlinkSync(outside,escapePath);
fs.writeFileSync(path.join(root,'index.html'),'<script src="tools/escape.js"></script>');
const symlinkReference=f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]);
assert.strictEqual(symlinkReference.ok,false,'candidate HTML must not make the trusted scanner follow symlinks');
assert.strictEqual(f.resolveRepoFile(root,'tools/escape.js').ok,false);
const init=spawnSync('git',['init','--quiet'],{cwd:root,encoding:'utf8'});
assert.strictEqual(init.status,0,'temporary fixture git init must succeed');
spawnSync('git',['config','user.email','nino-filter-test@example.invalid'],{cwd:root,encoding:'utf8'});
spawnSync('git',['config','user.name','NINO Filter Test'],{cwd:root,encoding:'utf8'});
spawnSync('git',['add','-A'],{cwd:root,encoding:'utf8'});
const peerSymlink=f.inspectDuplicates(root,[{status:'M',path:'tools/new-worker.js'}]);
assert.strictEqual(peerSymlink.ok,true,'duplicate scanner must skip unsafe peer symlinks without following them');
assert.ok(peerSymlink.value.skippedUnsafe>=1);
assert.strictEqual(f.inspectDuplicates(root,[{status:'A',path:'tools/escape.js'}]).ok,false,'a changed script symlink must be rejected');
fs.rmSync(outside,{force:true});
const changed=[{status:'A',path:'tools/new-worker.js'}],roles={'tools/new-worker.js':'A distinct useful worker module for validation'};
const admission={schema_version:1,baseline_commit:f.BASELINE_COMMIT,entries:[{path:'tools/new-worker.js',change:'A',purpose:'A distinct worker that validates a bounded contract.',rationale:'No current runtime module provides this validation behavior.',reuse_check:'Reviewed existing tools and tests; no current capability provides this exact behavior.',tests:['tools/script-filter.test.js']}]};
assert.strictEqual(f.validateAdmissions(root,changed,admission,roles).ok,true);
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,...admission.entries]},roles).ok,false);
const historical={path:'tools/existing.js',change:'M',purpose:'Preserve and maintain a previously admitted ancestor script.',rationale:'This record documents an earlier admission and is unchanged in the current candidate diff.',reuse_check:'The existing script is already tracked and its prior admission evidence remains in the ledger.',tests:['tools/script-filter.test.js']};
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,historical]},roles).ok,true,'unchanged historical admission records must be retained');
const retired={...historical,path:'tools/retired-worker.js',change:'D',retirement_reason:'The old worker was removed after its capability was superseded by a verified shared implementation.'};
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,retired]},roles).ok,true,'accepted historical retirements may remain in the ledger');
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,{...historical,path:'tools/missing-worker.js'}]},roles).ok,false,'missing historical scripts require a retirement record');
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[{...admission.entries[0],tests:['missing-test.js']}]},roles).ok,false);
const legacyChange=[{status:'M',path:'tools/existing.js'}],legacyRoles={'tools/existing.js':'An existing PR205-derived module'};
const legacyEntry={path:'tools/existing.js',change:'M',purpose:'Preserve and improve the existing ancestor capability.',rationale:'A verified correction is needed for a behavior already present in the PR205 ancestor.',reuse_check:'The existing implementation is retained and improved rather than introducing a parallel implementation.',tests:['tools/script-filter.test.js'],preserves:['TEST-CAP']};
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...legacyEntry,preserves:[]}]},legacyRoles).ok,false,'PR205-derived changes must declare stable capability IDs');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...legacyEntry,preserves:['UNKNOWN-CAP']}]},legacyRoles).ok,false,'unknown capability IDs must fail closed');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles).ok,true,'exact mapped capability ID, source path, and test anchor must pass');
const partialMap={schema_version:1,kind:'pr205-capability-test-map',ancestor:{pull_request:205,merge_commit:f.BASELINE_COMMIT},capabilities:[{id:'TEST-CAP',source_paths:['tools/existing.js'],status:'partial',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]};
fs.writeFileSync(path.join(root,'house','pr205-capability-test-map.json'),JSON.stringify(partialMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles).ok,false,'partial capabilities cannot be claimed as preserved');
partialMap.capabilities[0].status='direct';partialMap.capabilities[0].tests[0].anchors=['missing anchor'];
fs.writeFileSync(path.join(root,'house','pr205-capability-test-map.json'),JSON.stringify(partialMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles).ok,false,'missing evidence anchors must fail closed');
partialMap.capabilities[0].tests[0].anchors=['test marker'];
fs.writeFileSync(path.join(root,'house','pr205-capability-test-map.json'),JSON.stringify(partialMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...legacyEntry,tests:[]}]},legacyRoles).ok,false,'mapped regression tests cannot be omitted from admission');
const trustedRoot=fs.mkdtempSync(path.join(os.tmpdir(),'nino-trusted-workflow-'));
fs.mkdirSync(path.join(trustedRoot,'.github','workflows'),{recursive:true});
fs.mkdirSync(path.join(trustedRoot,'house'),{recursive:true});
fs.mkdirSync(path.join(trustedRoot,'tools'),{recursive:true});
fs.writeFileSync(path.join(trustedRoot,'.github','workflows','ci.yml'),'run: node tools/script-filter.test.js');
fs.writeFileSync(path.join(trustedRoot,'tools','script-filter.test.js'),'// test marker');
fs.writeFileSync(path.join(trustedRoot,'tools','script-admission.json'),JSON.stringify({schema_version:1,baseline_commit:f.BASELINE_COMMIT,entries:[]}));
const trustedMap={schema_version:1,kind:'pr205-capability-test-map',ancestor:{pull_request:205,merge_commit:f.BASELINE_COMMIT},capabilities:[{id:'TEST-CAP',source_paths:['tools/existing.js'],status:'direct',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]};
fs.writeFileSync(path.join(trustedRoot,'house','pr205-capability-test-map.json'),JSON.stringify(trustedMap));
fs.writeFileSync(path.join(root,'house','pr205-capability-test-map.json'),JSON.stringify({...trustedMap,capabilities:[{...trustedMap.capabilities[0],source_paths:['attacker/changed.js']}]}));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles,trustedRoot).ok,true,'trusted base capability map and tests must override PR-side replacements');
trustedMap.capabilities[0].status='partial';
fs.writeFileSync(path.join(trustedRoot,'house','pr205-capability-test-map.json'),JSON.stringify(trustedMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles,trustedRoot).ok,false,'PR-side capability map cannot upgrade a partial trusted capability');
fs.writeFileSync(path.join(trustedRoot,'house','pr205-capability-test-map.json'),JSON.stringify({...trustedMap,capabilities:[{...trustedMap.capabilities[0],status:'direct'}]}));
fs.writeFileSync(path.join(trustedRoot,'tools','script-filter.test.js'),'// trusted anchor missing');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles,trustedRoot).ok,false,'PR-side test contents cannot replace trusted evidence anchors');
fs.writeFileSync(path.join(trustedRoot,'tools','script-filter.test.js'),'// test marker');
fs.writeFileSync(path.join(trustedRoot,'.github','workflows','ci.yml'),'# test reference intentionally absent');
assert.strictEqual(f.validateAdmissions(root,changed,admission,roles,trustedRoot).ok,false,'PR-side workflow text cannot replace trusted base workflow wiring');
fs.writeFileSync(path.join(trustedRoot,'.github','workflows','ci.yml'),'run: node tools/script-filter.test.js');
const prior={path:'tools/old-admitted.js',change:'M',purpose:'Retain a previously admitted helper that remains part of the repository.',rationale:'Its prior admission evidence must not disappear during unrelated candidate changes.',reuse_check:'The existing helper remains in place and its current behavior is still covered by the established test workflow.',tests:['tools/script-filter.test.js']};
fs.writeFileSync(path.join(root,'tools','old-admitted.js'),'function oldAdmitted(){ return true; }');
fs.writeFileSync(path.join(trustedRoot,'tools','script-admission.json'),JSON.stringify({schema_version:1,baseline_commit:f.BASELINE_COMMIT,entries:[prior]}));
const retained={...admission,entries:[...admission.entries,prior]};
assert.strictEqual(f.validateAdmissions(root,changed,retained,roles,trustedRoot).ok,true,'candidate must preserve every trusted-base admission record');
assert.strictEqual(f.validateAdmissions(root,changed,admission,roles,trustedRoot).ok,false,'removing a historical trusted-base admission record must fail');
const retiredPrior={...prior,change:'D',retirement_reason:'The old helper was retired only after its behavior was superseded by a verified shared implementation.'};
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,retiredPrior]},roles,trustedRoot).ok,false,'an unchanged historical admission record cannot be rewritten as retired');
const deletionChange=[...changed,{status:'D',path:'tools/old-admitted.js'}];
assert.strictEqual(f.validateAdmissions(root,deletionChange,{...admission,entries:[...admission.entries,retiredPrior]},roles,trustedRoot).ok,false,'a deleted-script record cannot pass while its file still exists');
fs.rmSync(path.join(root,'tools','old-admitted.js'));
assert.strictEqual(f.validateAdmissions(root,deletionChange,{...admission,entries:[...admission.entries,retiredPrior]},roles,trustedRoot).ok,true,'an explicit retirement record may remain after its file is absent');

fs.writeFileSync(path.join(root,'tools','old-admitted.js'),'function oldAdmitted(){ return true; }');
const currentExtensionMap={schema_version:1,kind:'pr205-capability-test-map',ancestor:{pull_request:205,merge_commit:f.BASELINE_COMMIT},capabilities:[{id:'CURRENT-EXT-CAP',source_paths:['tools/existing.js'],status:'direct',origin:'current-main-extension',evidence_level:'current-main-direct',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]};
fs.writeFileSync(path.join(trustedRoot,'house','pr205-capability-test-map.json'),JSON.stringify(currentExtensionMap));
const currentExtensionEntry={...legacyEntry,preserves:[],current_capabilities:['CURRENT-EXT-CAP']};
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[currentExtensionEntry,prior]},legacyRoles,trustedRoot).ok,true,'trusted current-main extension evidence is accepted without attributing it to PR205');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...currentExtensionEntry,current_capabilities:undefined},prior]},legacyRoles,trustedRoot).ok,false,'current-main extension IDs must be declared separately');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...currentExtensionEntry,preserves:['CURRENT-EXT-CAP']},prior]},legacyRoles,trustedRoot).ok,false,'current-main extension IDs cannot be claimed as PR205 preserved capabilities');
const partialExtension={...currentExtensionMap,capabilities:[{...currentExtensionMap.capabilities[0],status:'partial'}]};
fs.writeFileSync(path.join(trustedRoot,'house','pr205-capability-test-map.json'),JSON.stringify(partialExtension));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[currentExtensionEntry,prior]},legacyRoles,trustedRoot).ok,false,'partial current-main extension evidence fails closed');
const weakExtension={...currentExtensionMap,capabilities:[{...currentExtensionMap.capabilities[0],evidence_level:'candidate-only'}]};
fs.writeFileSync(path.join(trustedRoot,'house','pr205-capability-test-map.json'),JSON.stringify(weakExtension));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[currentExtensionEntry,prior]},legacyRoles,trustedRoot).ok,false,'candidate-only extension evidence cannot satisfy the trusted current-main boundary');

// Guard the known Skill.md path-reference ambiguity in the protected static checker.
// tools/check.js is a critical path; this regression guard avoids reintroducing the
// .json prefix false positive without editing or bypassing that protected checker.
const checkerSource=fs.readFileSync(path.join(__dirname,'check.js'),'utf8');
const checkerAnchor='const refs = [...rd(b).matchAll(';
const checkerAnchorAt=checkerSource.indexOf(checkerAnchor);
assert.notStrictEqual(checkerAnchorAt,-1,'tools/check.js skill-reference matcher must remain discoverable');
const checkerRegexStart=checkerAnchorAt+checkerAnchor.length;
const checkerRegexEnd=checkerSource.indexOf(')].map',checkerRegexStart);
assert.ok(checkerRegexEnd>checkerRegexStart,'tools/check.js skill-reference matcher must have a complete regex literal');
const checkerRegexLiteral=checkerSource.slice(checkerRegexStart,checkerRegexEnd).trim();
const checkerRegexParts=/^\/([\s\S]*)\/([a-z]*)$/.exec(checkerRegexLiteral);
assert.ok(checkerRegexParts,'tools/check.js skill-reference matcher must remain a regex literal');
const checkerPathRegex=new RegExp(checkerRegexParts[1],checkerRegexParts[2]);
function checkerPathMatch(value){
  checkerPathRegex.lastIndex=0;
  const match=checkerPathRegex.exec(value);
  return match?match[0]:null;
}
assert.strictEqual(checkerPathMatch('skills/example.js'),'skills/example.js','ordinary .js references must remain complete');
assert.strictEqual(checkerPathMatch('skills/example.md'),'skills/example.md','ordinary .md references must remain complete');
const jsonProbe=checkerPathMatch('skills/manifest.json');
const checkerSupportsJsonPaths=jsonProbe==='skills/manifest.json';
if(!checkerSupportsJsonPaths){
  assert.strictEqual(jsonProbe,'skills/manifest.js','unexpected .json matcher behavior; inspect the protected checker before updating this guard');
}
function collectSkillDocs(dir,out=[]){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    if(entry.isDirectory())collectSkillDocs(full,out);
    else if(entry.isFile()&&entry.name==='Skill.md')out.push(full);
  }
  return out;
}
const skillRoot=path.join(__dirname,'..','skills');
const skillPathCandidate=/skills\/[a-z0-9_\-\/]+\.(?:json|js|md)\b/g;
for(const file of collectSkillDocs(skillRoot)){
  const source=fs.readFileSync(file,'utf8');
  const rel=path.relative(path.join(__dirname,'..'),file).split(path.sep).join('/');
  for(const candidate of source.matchAll(skillPathCandidate)){
    const ref=candidate[0];
    assert.strictEqual(checkerPathMatch(ref),ref,
      rel+': reference "'+ref+'" is truncated or misread by tools/check.js; keep the reference out until the protected checker receives an owner-approved fix');
  }
}
console.log(checkerSupportsJsonPaths
  ? 'skill path reference guard: .js/.md/.json references are complete'
  : 'skill path reference guard: known .json prefix ambiguity is contained; no affected Skill.md references found');

fs.rmSync(trustedRoot,{recursive:true,force:true});

fs.rmSync(root,{recursive:true,force:true});
console.log('script-filter tests passed');
