'use strict';
const assert=require('assert');
const f=require('./script-filter.js');
const fs=require('fs'),os=require('os'),path=require('path'),{spawnSync}=require('child_process');
const liveRoot=fs.mkdtempSync(path.join(os.tmpdir(),'nino-live-main-test-'));
fs.writeFileSync(path.join(liveRoot,'seed.txt'),'base');
assert.strictEqual(spawnSync('git',['init','--quiet','-b','main'],{cwd:liveRoot,encoding:'utf8'}).status,0);
spawnSync('git',['config','user.email','nino-live-main@example.invalid'],{cwd:liveRoot,encoding:'utf8'});
spawnSync('git',['config','user.name','NINO Live Main Test'],{cwd:liveRoot,encoding:'utf8'});
spawnSync('git',['add','seed.txt'],{cwd:liveRoot,encoding:'utf8'});
assert.strictEqual(spawnSync('git',['commit','--quiet','-m','base'],{cwd:liveRoot,encoding:'utf8'}).status,0);
const liveSha=spawnSync('git',['rev-parse','HEAD'],{cwd:liveRoot,encoding:'utf8'}).stdout.trim();
spawnSync('git',['update-ref','refs/remotes/origin/main',liveSha],{cwd:liveRoot,encoding:'utf8'});
assert.strictEqual(f.verifyLiveMainBase(liveRoot,liveSha,liveRoot).ok,true,'the current main ref is the authoritative base');
assert.strictEqual(f.verifyLiveMainBase(liveRoot,'1'.repeat(40),liveRoot).ok,false,'a pinned historical SHA cannot replace live main');
assert.strictEqual(f.verifyLiveMainBase(liveRoot,liveSha,null).ok,true,'the live main ref can be verified without a separate workflow root');
const isolatedRoot=fs.mkdtempSync(path.join(os.tmpdir(),'nino-isolated-candidate-test-'));
assert.strictEqual(spawnSync('git',['init','--quiet','-b','candidate'],{cwd:isolatedRoot,encoding:'utf8'}).status,0);
spawnSync('git',['config','user.email','nino-candidate@example.invalid'],{cwd:isolatedRoot,encoding:'utf8'});
spawnSync('git',['config','user.name','NINO Candidate Test'],{cwd:isolatedRoot,encoding:'utf8'});
assert.strictEqual(spawnSync('git',['remote','add','trusted',liveRoot],{cwd:isolatedRoot,encoding:'utf8'}).status,0);
assert.strictEqual(spawnSync('git',['fetch','--quiet','trusted','main'],{cwd:isolatedRoot,encoding:'utf8'}).status,0);
assert.strictEqual(spawnSync('git',['switch','--quiet','--create','candidate','FETCH_HEAD'],{cwd:isolatedRoot,encoding:'utf8'}).status,0);
fs.writeFileSync(path.join(isolatedRoot,'candidate.txt'),'candidate descendant');
spawnSync('git',['add','candidate.txt'],{cwd:isolatedRoot,encoding:'utf8'});
assert.strictEqual(spawnSync('git',['commit','--quiet','-m','candidate'],{cwd:isolatedRoot,encoding:'utf8'}).status,0);
assert.notStrictEqual(spawnSync('git',['rev-parse','--verify','refs/remotes/origin/main'],{cwd:isolatedRoot,encoding:'utf8'}).status,0,'isolated candidate intentionally has no origin/main tracking ref');
assert.strictEqual(f.verifyLiveMainBase(isolatedRoot,liveSha,liveRoot).ok,true,'trusted-main checkout must verify an immutable candidate even without origin/main in the candidate clone');
fs.rmSync(isolatedRoot,{recursive:true,force:true});
fs.rmSync(liveRoot,{recursive:true,force:true});
assert.strictEqual(f.normalizeLocalScriptSrc('https://cdn.example.test/app.js').external,true);
assert.strictEqual(f.approvedExternalScript('https://cdn.tailwindcss.com'),true,'the exact existing Tailwind CDN dependency is explicitly allowlisted');
assert.strictEqual(f.approvedExternalScript('http://cdn.tailwindcss.com'),false,'remote scripts must use HTTPS');
assert.strictEqual(f.approvedExternalScript('https://cdn.tailwindcss.com.evil.example/payload.js'),false,'lookalike hosts must be rejected');
assert.strictEqual(f.approvedExternalScript('https://evil.example/payload.js'),false,'unknown remote script hosts must be rejected');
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
fs.writeFileSync(path.join(root,'tools/script-filter.test.js'),'// test marker');
fs.writeFileSync(path.join(root,'house','capability-test-map.json'),JSON.stringify({schema_version:1,kind:'nino-live-main-capability-map',base_ref:'main',policy:{live_main_authoritative:true},capabilities:[{id:'TEST-CAP',source_paths:['tools/existing.js'],status:'direct',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]}));
fs.writeFileSync(path.join(root,'index.html'),'<script src="tools/existing.js"></script><script src="tools/new-worker.js"></script>');
fs.writeFileSync(path.join(root,'tools/existing.js'),'function sharedPageSymbol(){ return 1; }');
fs.writeFileSync(path.join(root,'tools/new-worker.js'),'function sharedPageSymbol(){ return 2; }');
assert.strictEqual(f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]).ok,false,'page-global redeclaration must be rejected');
fs.writeFileSync(path.join(root,'tools/new-worker.js'),'function distinctPageSymbol(){ return 2; }');
assert.strictEqual(f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]).ok,true,'distinct page-global declaration must pass');
fs.writeFileSync(path.join(root,'index.html'),'<script src="https://evil.example/payload.js"></script><script src="tools/new-worker.js"></script>');
const unapprovedRemote=f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]);
assert.strictEqual(unapprovedRemote.ok,false,'unapproved external scripts must be rejected');
assert.ok(unapprovedRemote.errors.some(x=>x.includes('unapproved external script src')));
fs.writeFileSync(path.join(root,'index.html'),'<script src="https://cdn.tailwindcss.com"></script><script src="tools/new-worker.js"></script>');
assert.strictEqual(f.findGlobalCollisions(root,[{status:'A',path:'tools/new-worker.js'}]).ok,true,'the exact existing Tailwind CDN dependency remains explicitly admitted');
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
const admission={schema_version:1,policy_base_ref:'main',entries:[{path:'tools/new-worker.js',change:'A',purpose:'A distinct worker that validates a bounded contract.',rationale:'No current runtime module provides this validation behavior.',reuse_check:'Reviewed existing tools and tests; no current capability provides this exact behavior.',tests:['tools/script-filter.test.js']}]};
assert.strictEqual(f.validateAdmissions(root,changed,admission,roles).ok,true);
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,...admission.entries]},roles).ok,false);
const historical={path:'tools/existing.js',change:'M',purpose:'Preserve and maintain a previously admitted ancestor script.',rationale:'This record documents an earlier admission and is unchanged in the current candidate diff.',reuse_check:'The existing script is already tracked and its prior admission evidence remains in the ledger.',tests:['tools/script-filter.test.js']};
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,historical]},roles).ok,true,'unchanged historical admission records must be retained');
const retired={...historical,path:'tools/retired-worker.js',change:'D',retirement_reason:'The old worker was removed after its capability was superseded by a verified shared implementation.'};
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,retired]},roles).ok,true,'accepted historical retirements may remain in the ledger');
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[...admission.entries,{...historical,path:'tools/missing-worker.js'}]},roles).ok,false,'missing historical scripts require a retirement record');
assert.strictEqual(f.validateAdmissions(root,changed,{...admission,entries:[{...admission.entries[0],tests:['missing-test.js']}]},roles).ok,false);
const legacyChange=[{status:'M',path:'tools/existing.js'}],legacyRoles={'tools/existing.js':'An existing live-main module'};
const legacyEntry={path:'tools/existing.js',change:'M',purpose:'Preserve and improve the existing ancestor capability.',rationale:'A verified correction is needed for a behavior already present in the live-main system.',reuse_check:'The existing implementation is retained and improved rather than introducing a parallel implementation.',tests:['tools/script-filter.test.js'],preserves:['TEST-CAP']};
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...legacyEntry,preserves:[]}]},legacyRoles).ok,false,'live-main changes must declare stable capability IDs');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...legacyEntry,preserves:['UNKNOWN-CAP']}]},legacyRoles).ok,false,'unknown capability IDs must fail closed');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles).ok,true,'exact mapped capability ID, source path, and test anchor must pass');
const partialMap={schema_version:1,kind:'nino-live-main-capability-map',base_ref:'main',policy:{live_main_authoritative:true},capabilities:[{id:'TEST-CAP',source_paths:['tools/existing.js'],status:'partial',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]};
fs.writeFileSync(path.join(root,'house','capability-test-map.json'),JSON.stringify(partialMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles).ok,false,'partial capabilities cannot be claimed as preserved');
partialMap.capabilities[0].status='direct';partialMap.capabilities[0].tests[0].anchors=['missing anchor'];
fs.writeFileSync(path.join(root,'house','capability-test-map.json'),JSON.stringify(partialMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles).ok,false,'missing evidence anchors must fail closed');
partialMap.capabilities[0].tests[0].anchors=['test marker'];
fs.writeFileSync(path.join(root,'house','capability-test-map.json'),JSON.stringify(partialMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...legacyEntry,tests:[]}]},legacyRoles).ok,false,'mapped regression tests cannot be omitted from admission');
const trustedRoot=fs.mkdtempSync(path.join(os.tmpdir(),'nino-trusted-workflow-'));
fs.mkdirSync(path.join(trustedRoot,'.github','workflows'),{recursive:true});
fs.mkdirSync(path.join(trustedRoot,'house'),{recursive:true});
fs.mkdirSync(path.join(trustedRoot,'tools'),{recursive:true});
fs.writeFileSync(path.join(trustedRoot,'.github','workflows','ci.yml'),'run: node tools/script-filter.test.js');
fs.writeFileSync(path.join(trustedRoot,'tools','script-filter.test.js'),'// test marker');
fs.writeFileSync(path.join(trustedRoot,'tools','script-admission.json'),JSON.stringify({schema_version:1,policy_base_ref:'main',entries:[]}));
const trustedMap={schema_version:1,kind:'nino-live-main-capability-map',base_ref:'main',policy:{live_main_authoritative:true},capabilities:[{id:'TEST-CAP',source_paths:['tools/existing.js'],status:'direct',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]};
fs.writeFileSync(path.join(trustedRoot,'house','capability-test-map.json'),JSON.stringify(trustedMap));
fs.writeFileSync(path.join(root,'house','capability-test-map.json'),JSON.stringify({...trustedMap,capabilities:[{...trustedMap.capabilities[0],source_paths:['attacker/changed.js']}]}));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles,trustedRoot).ok,true,'trusted base capability map and tests must override PR-side replacements');
trustedMap.capabilities[0].status='partial';
fs.writeFileSync(path.join(trustedRoot,'house','capability-test-map.json'),JSON.stringify(trustedMap));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles,trustedRoot).ok,false,'PR-side capability map cannot upgrade a partial trusted capability');
fs.writeFileSync(path.join(trustedRoot,'house','capability-test-map.json'),JSON.stringify({...trustedMap,capabilities:[{...trustedMap.capabilities[0],status:'direct'}]}));
fs.writeFileSync(path.join(trustedRoot,'tools','script-filter.test.js'),'// trusted anchor missing');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[legacyEntry]},legacyRoles,trustedRoot).ok,false,'PR-side test contents cannot replace trusted evidence anchors');
fs.writeFileSync(path.join(trustedRoot,'tools','script-filter.test.js'),'// test marker');
fs.writeFileSync(path.join(trustedRoot,'.github','workflows','ci.yml'),'# test reference intentionally absent');
assert.strictEqual(f.validateAdmissions(root,changed,admission,roles,trustedRoot).ok,false,'PR-side workflow text cannot replace trusted base workflow wiring');
fs.writeFileSync(path.join(trustedRoot,'.github','workflows','ci.yml'),'run: node tools/script-filter.test.js');
const prior={path:'tools/old-admitted.js',change:'M',purpose:'Retain a previously admitted helper that remains part of the repository.',rationale:'Its prior admission evidence must not disappear during unrelated candidate changes.',reuse_check:'The existing helper remains in place and its current behavior is still covered by the established test workflow.',tests:['tools/script-filter.test.js']};
fs.writeFileSync(path.join(root,'tools','old-admitted.js'),'function oldAdmitted(){ return true; }');
fs.writeFileSync(path.join(trustedRoot,'tools','script-admission.json'),JSON.stringify({schema_version:1,policy_base_ref:'main',entries:[prior]}));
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
const currentExtensionMap={schema_version:1,kind:'nino-live-main-capability-map',base_ref:'main',policy:{live_main_authoritative:true},capabilities:[{id:'CURRENT-EXT-CAP',source_paths:['tools/existing.js'],status:'direct',origin:'current-main-extension',evidence_level:'current-main-direct',tests:[{path:'tools/script-filter.test.js',anchors:['test marker']}]}]};
fs.writeFileSync(path.join(trustedRoot,'house','capability-test-map.json'),JSON.stringify(currentExtensionMap));
const currentExtensionEntry={...legacyEntry,preserves:[],current_capabilities:['CURRENT-EXT-CAP']};
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[currentExtensionEntry,prior]},legacyRoles,trustedRoot).ok,true,'trusted current-main extension evidence is accepted as a live-main capability');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...currentExtensionEntry,current_capabilities:undefined},prior]},legacyRoles,trustedRoot).ok,false,'current-main extension IDs must be declared separately');
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[{...currentExtensionEntry,preserves:['CURRENT-EXT-CAP']},prior]},legacyRoles,trustedRoot).ok,false,'current-main extension IDs cannot be claimed as live-main capabilities');
const partialExtension={...currentExtensionMap,capabilities:[{...currentExtensionMap.capabilities[0],status:'partial'}]};
fs.writeFileSync(path.join(trustedRoot,'house','capability-test-map.json'),JSON.stringify(partialExtension));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[currentExtensionEntry,prior]},legacyRoles,trustedRoot).ok,false,'partial current-main extension evidence fails closed');
const weakExtension={...currentExtensionMap,capabilities:[{...currentExtensionMap.capabilities[0],evidence_level:'candidate-only'}]};
fs.writeFileSync(path.join(trustedRoot,'house','capability-test-map.json'),JSON.stringify(weakExtension));
assert.strictEqual(f.validateAdmissions(root,legacyChange,{...admission,entries:[currentExtensionEntry,prior]},legacyRoles,trustedRoot).ok,false,'candidate-only extension evidence cannot satisfy the trusted current-main boundary');

fs.rmSync(trustedRoot,{recursive:true,force:true});

fs.rmSync(root,{recursive:true,force:true});
console.log('script-filter tests passed');
require('./test/registry-shards.test.js');

// NINO Audit Intelligence: report validation remains offline and evidence-bound.
const audit = require('./audit-intelligence');
const auditSha = 'a'.repeat(40), auditHead = 'b'.repeat(40);
const auditReport = {
  schema_version: 1, audit_id: 'audit-test', created_at: '2026-12-30T16:00:00Z',
  target: { repository: 'NINO-MARIO/NINO', base_sha: auditSha, head_sha: auditHead },
  scope: 'Synthetic feature-verification fixture',
  evidence: [{ evidence_id: 'E-1', kind: 'unit-test', source: 'synthetic',
    revision_sha: auditHead, locator: 'fixture assertion', observed_at: '2026-12-30T16:01:00Z',
    summary: 'Synthetic fixture output was observed.' }],
  cases: [{ case_id: 'C-1', topic_id: 'ai-features', requirement: 'The adapter returns the configured result.',
    method: 'Run an isolated synthetic fixture.', expected: 'Configured result returned.',
    actual: 'Configured result returned.', status: 'PASS', evidence_ids: ['E-1'] }],
  findings: []
};
assert.deepStrictEqual(audit.validateReport(auditReport), []);
assert.strictEqual(audit.CATALOG.length, 26);
const auditNoEvidence = JSON.parse(JSON.stringify(auditReport));
auditNoEvidence.cases[0].evidence_ids = [];
assert(audit.validateReport(auditNoEvidence).some(x => x.includes('requires evidence_ids')));
const auditStale = JSON.parse(JSON.stringify(auditReport));
auditStale.evidence[0].revision_sha = auditSha;
assert(audit.validateReport(auditStale).some(x => x.includes('must bind to target.head_sha')));
const auditFail = JSON.parse(JSON.stringify(auditReport));
auditFail.cases[0].status = 'FAIL';
assert(audit.validateReport(auditFail).some(x => x.includes('requires at least one finding')));
const auditBlocked = JSON.parse(JSON.stringify(auditReport));
auditBlocked.cases[0].status = 'BLOCKED';
assert(audit.validateReport(auditBlocked).some(x => x.includes('requires reason')));
const auditSecret = JSON.parse(JSON.stringify(auditReport));
auditSecret.evidence[0].summary = 'ghp_abcdefghijklmnopqrstuvwxyz123456';
assert(audit.validateReport(auditSecret).some(x => x.includes('appears to contain a secret')));
const auditSecretLocator = JSON.parse(JSON.stringify(auditReport));
auditSecretLocator.evidence[0].locator = 'https://example.invalid/?token=ghp_abcdefghijklmnopqrstuvwxyz123456';
assert(audit.validateReport(auditSecretLocator).some(x => x.includes('appears to contain a secret')));

const auditFailWithFinding = JSON.parse(JSON.stringify(auditReport));
auditFailWithFinding.cases[0].status = 'FAIL';
auditFailWithFinding.findings = [{
  finding_id: 'F-1', case_id: 'C-1', severity: 'P1', title: 'Runtime path remains unverified',
  root_cause: 'Only a synthetic fixture has been exercised.', impact: 'Production model behavior remains unknown.',
  minimal_fix: 'Add an isolated integration test for the real adapter boundary.',
  verification: 'Run the integration test against the exact candidate revision.', evidence_ids: ['E-1']
}];
assert.deepStrictEqual(audit.validateReport(auditFailWithFinding), []);
const auditNoFinding = JSON.parse(JSON.stringify(auditFailWithFinding));
auditNoFinding.findings = [];
assert(audit.validateReport(auditNoFinding).some(x => x.includes('requires at least one finding')));
const auditRecheck = JSON.parse(JSON.stringify(auditReport));
auditRecheck.re_audit = {
  previous_audit_id: 'audit-previous', previous_head_sha: auditSha,
  results: [{ finding_id: 'F-OLD', status: 'VERIFIED_FIXED', evidence_ids: ['E-1'], notes: 'Comparable regression passed on the new revision.' }]
};
assert.deepStrictEqual(audit.validateReport(auditRecheck), []);
const auditStaleRecheck = JSON.parse(JSON.stringify(auditRecheck));
auditStaleRecheck.re_audit.previous_head_sha = auditHead;
assert(audit.validateReport(auditStaleRecheck).some(x => x.includes('different valid SHA')));
const auditNa = JSON.parse(JSON.stringify(auditReport));
auditNa.cases[0].status = 'N/A';
auditNa.cases[0].reason = 'This scope has no public web surface.';
assert.deepStrictEqual(audit.validateReport(auditNa), []);
const auditSameSha = JSON.parse(JSON.stringify(auditReport));
auditSameSha.target.base_sha = auditHead;
assert(audit.validateReport(auditSameSha).some(x => x.includes('must differ from target.base_sha')));



const repoIntelligenceTest=spawnSync(process.execPath,[path.join(__dirname,'test/repo-intelligence-collector.test.js')],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});
assert.strictEqual(repoIntelligenceTest.status,0,'repository intelligence collector regression tests must pass through the trusted Script Filter test entrypoint: '+(repoIntelligenceTest.stderr||repoIntelligenceTest.stdout||''));

const wasmBenchmarkTest=spawnSync(process.execPath,[path.join(__dirname,'test/wasm-benchmark.test.js')],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});
assert.strictEqual(wasmBenchmarkTest.status,0,'isolated WASM benchmark regression tests must pass through the trusted Script Filter test entrypoint: '+(wasmBenchmarkTest.stderr||wasmBenchmarkTest.stdout||''));
