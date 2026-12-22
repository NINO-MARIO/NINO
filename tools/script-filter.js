'use strict';
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const BASELINE_COMMIT='f562900cbbc67c802f9220d23c72e933d97a62ba';
const BASELINE_TREE='1411a64818a30b03f76e4046d2ce08611d40d972';
const BASELINE_COUNT=2349;
const SNAPSHOT='tools/baselines/pr205-tree.json';
const ADMISSION='tools/script-admission.json';
const CAPABILITY_MAP='house/pr205-capability-test-map.json';
const SCRIPT=/\.(js|mjs|cjs|py|sh|ps1|bat|cmd)$/i;
const SKIP=/^(third_party|tools\/nds-core|node_modules|\.git)\//;
function bad(m){return {ok:false,errors:[m]};}

function safeRepoRelativePath(value) {
 if(typeof value!=='string'||!value||value.includes('\\')||value.includes('\0')||value.startsWith('/'))return false;
 const parts=value.split('/');
 return parts.every(part=>part!==''&&part!=='.'&&part!=='..');
}
function resolveRepoFile(root,repoPath,rootReal) {
 if(!safeRepoRelativePath(repoPath))return {ok:false,missing:false,reason:'unsafe repository-relative path'};
 let base;
 try{base=rootReal||fs.realpathSync(root);}catch(e){return {ok:false,missing:false,reason:'repository root cannot be resolved: '+e.message};}
 const target=path.resolve(base,...repoPath.split('/'));
 const relative=path.relative(base,target);
 if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))return {ok:false,missing:false,reason:'path escapes repository root'};
 let stat;
 try{stat=fs.lstatSync(target);}catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return {ok:false,missing:true,reason:'file is missing'};return {ok:false,missing:false,reason:'cannot inspect file: '+e.message};}
 if(!stat.isFile()||stat.isSymbolicLink())return {ok:false,missing:false,reason:'path is not a regular non-symlink file'};
 let real;
 try{real=fs.realpathSync(target);}catch(e){return {ok:false,missing:false,reason:'cannot resolve file: '+e.message};}
 if(real!==target)return {ok:false,missing:false,reason:'path resolves through a symlink'};
 return {ok:true,missing:false,path:target};
}
function resolveRepoDir(root,repoPath,rootReal) {
 if(!safeRepoRelativePath(repoPath))return {ok:false,missing:false,reason:'unsafe repository-relative directory path'};
 let base;
 try{base=rootReal||fs.realpathSync(root);}catch(e){return {ok:false,missing:false,reason:'repository root cannot be resolved: '+e.message};}
 const target=path.resolve(base,...repoPath.split('/'));
 const relative=path.relative(base,target);
 if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))return {ok:false,missing:false,reason:'directory escapes repository root'};
 let stat;
 try{stat=fs.lstatSync(target);}catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return {ok:false,missing:true,reason:'directory is missing'};return {ok:false,missing:false,reason:'cannot inspect directory: '+e.message};}
 if(!stat.isDirectory()||stat.isSymbolicLink())return {ok:false,missing:false,reason:'path is not a regular non-symlink directory'};
 let real;
 try{real=fs.realpathSync(target);}catch(e){return {ok:false,missing:false,reason:'cannot resolve directory: '+e.message};}
 if(real!==target)return {ok:false,missing:false,reason:'directory resolves through a symlink'};
 return {ok:true,missing:false,path:target};
}
function normalizeLocalScriptSrc(raw) {
 const value=String(raw||'').trim();
 if(/^https?:\/\//i.test(value)||value.startsWith('//'))return {external:true};
 if(/^[a-z][a-z0-9+.-]*:/i.test(value))return {error:'unsupported script src scheme'};
 let source=value.split(/[?#]/)[0];
 try{source=decodeURIComponent(source);}catch(_){return {error:'invalid percent-encoding in script src'};}
 if(source.startsWith('/'))source=source.slice(1);
 if(source.startsWith('./'))source=source.slice(2);
 if(!source||source.includes('\\')||source.split('/').some(part=>part===''||part==='.'||part==='..'))return {error:'unsafe local script src path'};
 return {path:source};
}
function git(root,args){const r=spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});if(r.error)throw r.error;if(r.status!==0)throw new Error((r.stderr||r.stdout||'git failed').trim());return r.stdout;}
function validateSnapshot(s){
 if(!s||s.schema_version!==1||s.kind!=='immutable-git-tree-snapshot'||s.repository!=='NINO-MARIO/NINO')return bad('snapshot schema/repository invalid');
 if(!s.ancestor||s.ancestor.pull_request!==205||s.ancestor.merge_commit!==BASELINE_COMMIT||s.ancestor.tree_sha!==BASELINE_TREE)return bad('PR #205 commit/tree identity mismatch');
 if(!Array.isArray(s.files)||s.file_count!==BASELINE_COUNT||s.files.length!==BASELINE_COUNT)return bad('PR #205 snapshot file count mismatch');
 let prev='';const seen=new Set();
 for(const e of s.files){if(!e||!safeRepoRelativePath(e.path))return bad('unsafe snapshot path');
 if(!/^[0-9a-f]{40}$/.test(e.sha||'')||!/^[0-9]{6}$/.test(e.mode||''))return bad('invalid Git object entry: '+e.path);
 if(seen.has(e.path))return bad('duplicate snapshot path: '+e.path);
 if(prev&&prev.localeCompare(e.path)>0)return bad('snapshot paths are not sorted');prev=e.path;seen.add(e.path);}
 return {ok:true,errors:[],value:{count:seen.size}};
}
function verifyGitSnapshot(root,s){
 const v=validateSnapshot(s);if(!v.ok)return v;
 try{
  const tree=git(root,['rev-parse',BASELINE_COMMIT+'^{tree}']).trim();if(tree!==BASELINE_TREE)return bad('PR #205 commit resolves to a different tree');
  const archive=git(root,['rev-parse','refs/remotes/origin/archive/pr205-ancestor']).trim();if(archive!==BASELINE_COMMIT)return bad('archive/pr205-ancestor moved or is missing');
  const rows=git(root,['ls-tree','-r','-z',BASELINE_COMMIT]).split('\0').filter(Boolean);
  const actual=rows.map(row=>{const t=row.indexOf('\t'),m=row.slice(0,t).split(' ');return {mode:m[0],type:m[1],sha:m[2],path:row.slice(t+1)};}).filter(x=>x.type==='blob').map(x=>({path:x.path,mode:x.mode,sha:x.sha})).sort((a,b)=>a.path.localeCompare(b.path));
  if(actual.length!==s.files.length)return bad('Git tree file count differs from snapshot');
  for(let i=0;i<actual.length;i++)if(actual[i].path!==s.files[i].path||actual[i].mode!==s.files[i].mode||actual[i].sha!==s.files[i].sha)return bad('Git tree differs from snapshot at '+s.files[i].path);
  return {ok:true,errors:[],value:{tree:tree,files:actual.length}};
 }catch(e){return bad('cannot verify PR #205 Git tree: '+e.message);}
}
function parseNameStatus(raw){const p=raw.split('\0').filter(Boolean),out=[];for(let i=0;i<p.length;){const s=p[i++],f=p[i++];if(!f)break;out.push({status:s[0],path:f});}return out;}
function tokens(src,ext){
 const py=/\.(py|sh|ps1|bat|cmd)$/i.test(ext);
 const re=py?/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\r\n]*|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|===|!==|==|!=|=>|->|&&|\|\||\S/g:/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|===|!==|==|!=|=>|->|&&|\|\||\S/g;
 return (src.match(re)||[]).filter(x=>!x.startsWith('//')&&!x.startsWith('/*')&&!x.startsWith('#'));
}
function compare(a,b,ext){const x=tokens(a,ext),y=tokens(b,ext),sx=new Set(x),sy=new Set(y);let n=0;for(const t of sx)if(sy.has(t))n++;return {exact:x.length===y.length&&x.every((t,i)=>t===y[i]),similarity:sx.size+sy.size-n?n/(sx.size+sy.size-n):0,na:x.length,nb:y.length};}
function skipQuotedScope(src,i){
 const q=src[i],n=src.length;i++;
 while(i<n){
  const ch=src[i],code=src.charCodeAt(i);
  if(code===92){i+=2;continue;}
  if(q.charCodeAt(0)===96&&ch==='$'&&src[i+1]==='{'){const end=scanBraceScope(src,i+1,'{','}');if(end<0)return -1;i=end+1;continue;}
  if(ch===q)return i+1;
  if(q.charCodeAt(0)!==96&&code===10)return -1;
  i++;
 }
 return -1;
}
function scanBraceScope(src,i,open,close){
 let depth=0,prev='',n=src.length;
 while(i<n){
  const ch=src[i],nx=src[i+1],code=src.charCodeAt(i);
  if(ch==="'"||ch==='"'||code===96){const end=skipQuotedScope(src,i);if(end<0)return -1;i=end;prev='s';continue;}
  if(ch==='/'){
   if(nx==='/'){while(i<n&&src.charCodeAt(i)!==10)i++;continue;}
   if(nx==='*'){const end=src.indexOf('*/',i+2);if(end<0)return -1;i=end+2;continue;}
   if(prev===''||'(,=:[!&|?{};+-*%<>~^'.indexOf(prev)>=0){
    i++;let cls=false,closed=false;
    while(i<n){
     const rc=src[i],rcCode=src.charCodeAt(i);
     if(rcCode===92){i+=2;continue;}
     if(rcCode===10)break;
     if(rc==='[')cls=true;else if(rc===']')cls=false;else if(rc==='/'&&!cls){i++;closed=true;break;}
     i++;
    }
    if(!closed)return -1;
    while(i<n&&/[a-z]/i.test(src[i]))i++;
    prev='s';continue;
   }
  }
  if(ch===open)depth++;
  else if(ch===close){depth--;if(depth===0)return i;}
  if(/[A-Za-z_$]/.test(ch)){
   let j=i+1;while(j<n&&/[\w$]/.test(src[j]))j++;
   const word=src.slice(i,j);prev=/^(?:return|throw|case|delete|void|typeof|instanceof|in|of|yield|await)$/.test(word)?'=':'a';i=j;continue;
  }
  if(/[0-9]/.test(ch)){while(i<n&&/[\w.]/.test(src[i]))i++;prev='a';continue;}
  if(!/\s/.test(ch))prev=ch;
  i++;
 }
 return -1;
}
function skipTriviaScope(src,i){
 const n=src.length;
 while(i<n){
  if(/\s/.test(src[i])){i++;continue;}
  if(src[i]==='/'&&src[i+1]==='/'){while(i<n&&src.charCodeAt(i)!==10)i++;continue;}
  if(src[i]==='/'&&src[i+1]==='*'){const end=src.indexOf('*/',i+2);if(end<0)return n;i=end+2;continue;}
  break;
 }
 return i;
}
function isWholeFileFunctionIife(src){
 const text=String(src||''),start=/^\s*\(\s*(?:async\s+)?function(?:\s+[A-Za-z_$][\w$]*)?\s*\([^)]*\)\s*\{/.exec(text);
 if(!start)return false;
 const open=start[0].lastIndexOf('{'),close=scanBraceScope(text,open,'{','}');
 if(close<0)return false;
 let i=skipTriviaScope(text,close+1);
 if(text[i]!==')')return false;
 i=skipTriviaScope(text,i+1);
 if(text[i]!=='(')return false;
 i=skipTriviaScope(text,i+1);
 if(text[i]!==')')return false;
 i=skipTriviaScope(text,i+1);
 if(text[i]===';')i=skipTriviaScope(text,i+1);
 return i===text.length;
}
function topLevelNames(src){
 if(isWholeFileFunctionIife(src))return new Set();
 const re=/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:var|let|const|class)\s+([A-Za-z_$][\w$]*)/gm;
 const names=new Set();let m;while((m=re.exec(src)))names.add(m[1]||m[2]);return names;
}
function findGlobalCollisions(root,changed){
 const pages=['index.html','chat.html'],loaded=new Map(),errors=[];
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 for(const page of pages){
  const pageFile=resolveRepoFile(root,page,rootReal);
  if(pageFile.missing)continue;
  if(!pageFile.ok){errors.push('unsafe candidate page '+page+': '+pageFile.reason);continue;}
  const html=fs.readFileSync(pageFile.path,'utf8'),re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
  while((m=re.exec(html))){
   const normalized=normalizeLocalScriptSrc(m[1]);
   if(normalized.external)continue;
   if(normalized.error){errors.push('unsafe script src path in '+page+': '+m[1]+' ('+normalized.error+')');continue;}
   const script=resolveRepoFile(root,normalized.path,rootReal);
   if(script.missing)continue;
   if(!script.ok){errors.push('unsafe referenced script '+normalized.path+' in '+page+': '+script.reason);continue;}
   if(!loaded.has(normalized.path))loaded.set(normalized.path,{pages:new Set(),filePath:script.path});
   loaded.get(normalized.path).pages.add(page);
  }
 }
 if(errors.length)return {ok:false,errors};
 let checked=0;
 for(const c of changed.filter(x=>x.status!=='D'&&/\.js$/i.test(x.path)&&loaded.has(x.path))){
  const candidate=resolveRepoFile(root,c.path,rootReal);
  if(!candidate.ok)return bad('changed page script is not a regular non-symlink file: '+c.path+' ('+candidate.reason+')');
  const own=topLevelNames(fs.readFileSync(candidate.path,'utf8'));
  for(const [other,info] of loaded){
   if(other===c.path||![...loaded.get(c.path).pages].some(page=>info.pages.has(page)))continue;
   const theirs=topLevelNames(fs.readFileSync(info.filePath,'utf8'));
   for(const name of own)if(theirs.has(name))errors.push(c.path+' redeclares page-global "'+name+'" already declared by '+other);
  }
  checked++;
 }
 return errors.length?{ok:false,errors}:{ok:true,errors:[],value:{checked}};
}
function roleFor(roles,p){if(roles[p]!==undefined)return roles[p];let best=null;for(const k of Object.keys(roles))if(k.endsWith('/')&&p.startsWith(k)&&(!best||k.length>best.length))best=k;return best?roles[best]:null;}
function validateCapabilityPreservation(root,changed,entry,trustedRoot){
 const evidenceRoot=trustedRoot||root;
 let evidenceReal;
 try{evidenceReal=fs.realpathSync(evidenceRoot);}catch(e){return bad('trusted evidence root cannot be resolved: '+e.message);}
 const mapFile=resolveRepoFile(evidenceRoot,CAPABILITY_MAP,evidenceReal);
 if(!mapFile.ok)return bad('cannot read trusted PR #205 capability map: '+mapFile.reason);
 let matrix;
 try{matrix=JSON.parse(fs.readFileSync(mapFile.path,'utf8'));}catch(e){return bad('cannot parse PR #205 capability map: '+e.message);}
 if(!matrix||matrix.schema_version!==1||matrix.kind!=='pr205-capability-test-map'||!matrix.ancestor||matrix.ancestor.pull_request!==205||matrix.ancestor.merge_commit!==BASELINE_COMMIT||!Array.isArray(matrix.capabilities))return bad('PR #205 capability map schema/ancestor invalid');
 const expected=matrix.capabilities.filter(x=>x&&Array.isArray(x.source_paths)&&x.source_paths.includes(changed.path));
 if(!expected.length)return bad('no mapped PR #205 capability for changed ancestor script: '+changed.path);
 if(expected.some(x=>x.status!=='direct'))return bad('mapped capability lacks direct regression coverage; ancestor script remains quarantined: '+changed.path);
 const expectedIds=expected.map(x=>x.id).sort();
 if(expectedIds.some(x=>typeof x!=='string'||!x)||new Set(expectedIds).size!==expectedIds.length)return bad('capability map contains invalid or duplicate IDs');
 if(!Array.isArray(entry.preserves)||entry.preserves.some(x=>typeof x!=='string')||new Set(entry.preserves).size!==entry.preserves.length)return bad('PR #205-derived script must declare unique stable capability IDs: '+changed.path);
 const actual=entry.preserves.slice().sort();
 if(JSON.stringify(actual)!==JSON.stringify(expectedIds))return bad('preserves must exactly match mapped PR #205 capability IDs for '+changed.path+' (expected '+expectedIds.join(', ')+')');
 const requiredTests=new Set();
 for(const cap of expected){
  if(!Array.isArray(cap.tests)||!cap.tests.length)return bad('mapped capability has no regression test evidence: '+cap.id);
  for(const test of cap.tests){
   if(!test||typeof test.path!=='string'||!safeRepoRelativePath(test.path)||!Array.isArray(test.anchors)||!test.anchors.length)return bad('capability test evidence is malformed: '+cap.id);
   requiredTests.add(test.path);
   const file=resolveRepoFile(evidenceRoot,test.path,evidenceReal);
   if(!file.ok)return bad('trusted mapped capability regression test is missing or unsafe: '+test.path+' ('+file.reason+')');
   const source=fs.readFileSync(file.path,'utf8');
   for(const anchor of test.anchors)if(typeof anchor!=='string'||!anchor||!source.includes(anchor))return bad('mapped capability test anchor missing: '+cap.id+' -> '+test.path+' -> '+anchor);
  }
 }
 const declared=new Set(Array.isArray(entry.tests)?entry.tests:[]);
 for(const t of requiredTests)if(!declared.has(t))return bad('admission omits mapped capability regression test '+t+' for '+changed.path);
 return {ok:true,errors:[],value:{capabilities:expectedIds,tests:[...requiredTests]}};
}
function stableJson(value){
 if(Array.isArray(value))return '['+value.map(stableJson).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stableJson(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
function validateAdmissions(root,changed,ad,roles,workflowRoot){
 if(!ad||ad.schema_version!==1||ad.baseline_commit!==BASELINE_COMMIT||!Array.isArray(ad.entries))return bad('script-admission.json schema/baseline invalid');
 if(!roles||typeof roles!=='object'||Array.isArray(roles))return bad('file-roles.json schema invalid');
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 const map=new Map();
 for(const e of ad.entries){
  if(!e||!safeRepoRelativePath(e.path)||map.has(e.path))return bad('duplicate/invalid admission path');
  map.set(e.path,e);
 }
 const snapshotFile=resolveRepoFile(root,SNAPSHOT,rootReal);
 if(!snapshotFile.ok)return bad('candidate PR #205 snapshot is missing or unsafe: '+snapshotFile.reason);
 let snapshot;
 try{snapshot=JSON.parse(fs.readFileSync(snapshotFile.path,'utf8'));}catch(e){return bad('candidate PR #205 snapshot cannot be parsed: '+e.message);}
 if(!snapshot||!Array.isArray(snapshot.files)||snapshot.files.some(x=>!x||!safeRepoRelativePath(x.path)))return bad('candidate PR #205 snapshot schema/path invalid');
 const ancestorPaths=new Set(snapshot.files.map(x=>x.path));
 const scripts=changed.filter(x=>SCRIPT.test(x.path));
 const currentScriptPaths=new Set(scripts.map(x=>x.path));
 let evidenceRoot=workflowRoot||root,evidenceReal;
 try{evidenceReal=fs.realpathSync(evidenceRoot);}catch(e){return bad('workflow evidence root cannot be resolved: '+e.message);}
 const workflowDir=resolveRepoDir(evidenceRoot,'.github/workflows',evidenceReal);
 if(!workflowDir.ok)return bad('trusted workflow directory is missing or unsafe: '+workflowDir.reason);
 let workflowFiles=[];
 try{
  for(const name of fs.readdirSync(workflowDir.path).filter(x=>/\.ya?ml$/i.test(x))){
   const file=resolveRepoFile(evidenceRoot,'.github/workflows/'+name,evidenceReal);
   if(!file.ok)return bad('trusted workflow file is missing or unsafe: '+name+' ('+file.reason+')');
   workflowFiles.push(fs.readFileSync(file.path,'utf8'));
  }
 }catch(e){return bad('cannot read trusted workflow files: '+e.message);}
 if(workflowRoot){
  const trustedLedgerFile=resolveRepoFile(workflowRoot,ADMISSION,evidenceReal);
  if(!trustedLedgerFile.ok)return bad('trusted-base script admission ledger is missing or unsafe: '+trustedLedgerFile.reason);
  let trustedLedger;
  try{trustedLedger=JSON.parse(fs.readFileSync(trustedLedgerFile.path,'utf8'));}catch(e){return bad('trusted-base script admission ledger cannot be parsed: '+e.message);}
  if(!trustedLedger||trustedLedger.schema_version!==1||trustedLedger.baseline_commit!==BASELINE_COMMIT||!Array.isArray(trustedLedger.entries))return bad('trusted-base script admission ledger schema/baseline invalid');
  const trustedPaths=new Set();
  for(const entry of trustedLedger.entries){
   if(!entry||!safeRepoRelativePath(entry.path)||trustedPaths.has(entry.path))return bad('trusted-base script admission ledger has duplicate/invalid paths');
   trustedPaths.add(entry.path);
   const candidateEntry=map.get(entry.path);
   if(!candidateEntry)return bad('historical admission record removed from candidate ledger: '+entry.path);
   if(!currentScriptPaths.has(entry.path)&&stableJson(candidateEntry)!==stableJson(entry))return bad('unchanged historical admission record was modified: '+entry.path);
  }
 }
 for(const c of scripts){
  if(!safeRepoRelativePath(c.path))return bad('changed script path is unsafe: '+c.path);
  const e=map.get(c.path);
  if(!e)return bad('script quarantined: missing admission record for '+c.path);
  if(e.change!==c.status)return bad('admission status mismatch: '+c.path);
  if(c.status==='D'){
   if(typeof e.retirement_reason!=='string'||e.retirement_reason.trim().length<40)return bad('deleting a script requires a detailed retirement reason: '+c.path);
   const removed=resolveRepoFile(root,c.path,rootReal);
   if(removed.ok)return bad('deleted script still exists in the candidate worktree: '+c.path);
   if(!removed.missing)return bad('deleted script path is unsafe: '+c.path+' ('+removed.reason+')');
  }
  if(c.status!=='D'){
   const candidate=resolveRepoFile(root,c.path,rootReal);
   if(!candidate.ok)return bad('changed script is missing or unsafe: '+c.path+' ('+candidate.reason+')');
  }
  if(ancestorPaths.has(c.path)){
   const preserved=validateCapabilityPreservation(root,c,e,workflowRoot);
   if(!preserved.ok)return preserved;
  }
  if(typeof e.purpose!=='string'||e.purpose.trim().length<20)return bad('purpose missing/short: '+c.path);
  if(typeof e.rationale!=='string'||e.rationale.trim().length<30)return bad('rationale missing/short: '+c.path);
  if(typeof e.reuse_check!=='string'||e.reuse_check.trim().length<30)return bad('reuse check missing/short: '+c.path);
  if(!Array.isArray(e.tests)||!e.tests.length)return bad('regression tests required: '+c.path);
  for(const testPath of e.tests){
   if(!safeRepoRelativePath(testPath))return bad('unsafe regression test path: '+testPath);
   const testFile=resolveRepoFile(root,testPath,rootReal);
   if(!testFile.ok)return bad('regression test is missing or unsafe: '+testPath+' ('+testFile.reason+')');
   if(!workflowFiles.some(w=>w.includes(testPath)))return bad('regression test is not wired into a trusted GitHub Actions workflow: '+testPath);
  }
  if(c.status!=='D'&&(typeof roleFor(roles,c.path)!=='string'||roleFor(roles,c.path).trim().length<8))return bad('script lacks meaningful file role: '+c.path);
 }
 for(const [k,e] of map){
  if(scripts.some(x=>x.path===k))continue;
  if(e.change==='D'){
   if(typeof e.retirement_reason!=='string'||e.retirement_reason.trim().length<40)return bad('historical retirement record lacks a detailed reason: '+k);
   const retired=resolveRepoFile(root,k,rootReal);
   if(retired.ok)return bad('retired admission record still points to an existing file: '+k);
   if(!retired.missing)return bad('retired admission path is unsafe: '+k+' ('+retired.reason+')');
   continue;
  }
  const historical=resolveRepoFile(root,k,rootReal);
  if(!historical.ok)return bad('historical admission record points to a missing or unsafe script: '+k+' ('+historical.reason+')');
 }
 return {ok:true,errors:[],value:{scripts:scripts.length}};
}
function inspectDuplicates(root,changed){
 const candidates=changed.filter(x=>x.status!=='D'&&SCRIPT.test(x.path));
 if(!candidates.length)return {ok:true,errors:[],value:{compared:0,skippedUnsafe:0}};
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 let tracked;
 try{tracked=git(root,['ls-files','-z']).split('\0').filter(Boolean).filter(p=>SCRIPT.test(p)&&!SKIP.test(p));}
 catch(e){return bad('cannot enumerate scripts: '+e.message);}
 const errors=[];
 let compared=0,skippedUnsafe=0;
 for(const c of candidates){
  const candidate=resolveRepoFile(root,c.path,rootReal);
  if(!candidate.ok)return bad('changed script is not a regular non-symlink file inside the candidate worktree: '+c.path+' ('+candidate.reason+')');
  const src=fs.readFileSync(candidate.path,'utf8');
  for(const other of tracked){
   if(other===c.path)continue;
   const peerFile=resolveRepoFile(root,other,rootReal);
   if(!peerFile.ok){if(!peerFile.missing)skippedUnsafe++;continue;}
   const peer=fs.readFileSync(peerFile.path,'utf8'),similarity=compare(src,peer,path.extname(c.path));
   const close=Math.max(similarity.na,similarity.nb)>0&&Math.abs(similarity.na-similarity.nb)/Math.max(similarity.na,similarity.nb)<=0.03;
   if(similarity.exact||(similarity.na>=100&&similarity.nb>=100&&close&&similarity.similarity>=0.99))errors.push(c.path+' duplicates '+other+' (similarity '+similarity.similarity.toFixed(3)+')');
   compared++;
  }
 }
 return errors.length?{ok:false,errors}:{ok:true,errors:[],value:{compared,skippedUnsafe}};
}
function run(root,base,workflowRoot){
 const errors=[];
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return {ok:false,errors:['candidate root cannot be resolved: '+e.message],baseline:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};}
 const snapshotFile=resolveRepoFile(root,SNAPSHOT,rootReal);
 if(!snapshotFile.ok)return {ok:false,errors:['candidate snapshot is missing or unsafe: '+snapshotFile.reason],baseline:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};
 let snap;
 try{snap=JSON.parse(fs.readFileSync(snapshotFile.path,'utf8'));}catch(e){return {ok:false,errors:['candidate snapshot cannot be parsed: '+e.message],baseline:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};}
 const baseResult=verifyGitSnapshot(root,snap);
 if(!baseResult.ok)errors.push(...baseResult.errors);
 const ref=base||process.env.NINO_SCRIPT_FILTER_BASE||(process.env.GITHUB_BASE_REF?'origin/'+process.env.GITHUB_BASE_REF:'origin/main');
 let changed=[];
 try{git(root,['rev-parse','--verify',ref+'^{commit}']);changed=parseNameStatus(git(root,['diff','--name-status','--no-renames','-z',ref+'...HEAD']));}
 catch(e){errors.push('cannot determine exact diff against '+ref+': '+e.message);}
 const admissionFile=resolveRepoFile(root,ADMISSION,rootReal);
 const rolesFile=resolveRepoFile(root,'tools/file-roles.json',rootReal);
 let ad=null,roles=null;
 if(!admissionFile.ok)errors.push('candidate script admission ledger is missing or unsafe: '+admissionFile.reason);
 else try{ad=JSON.parse(fs.readFileSync(admissionFile.path,'utf8'));}catch(e){errors.push('candidate script admission ledger cannot be parsed: '+e.message);}
 if(!rolesFile.ok)errors.push('candidate file roles are missing or unsafe: '+rolesFile.reason);
 else try{roles=JSON.parse(fs.readFileSync(rolesFile.path,'utf8'));}catch(e){errors.push('candidate file roles cannot be parsed: '+e.message);}
 const admission=ad&&roles?validateAdmissions(root,changed,ad,roles,workflowRoot):bad('admission inputs unavailable');
 if(!admission.ok)errors.push(...admission.errors);
 const duplicate=inspectDuplicates(root,changed);if(!duplicate.ok)errors.push(...duplicate.errors);
 const globals=findGlobalCollisions(root,changed);if(!globals.ok)errors.push(...globals.errors);
 return {ok:errors.length===0,errors:errors,baseline:baseResult.value||null,changed:changed.length,scripts:admission.value?admission.value.scripts:null,duplicate:duplicate.value||null,globalDeclarations:globals.value||null};
}
module.exports={BASELINE_COMMIT,BASELINE_TREE,BASELINE_COUNT,validateSnapshot,verifyGitSnapshot,parseNameStatus,tokens,compare,validateAdmissions,inspectDuplicates,topLevelNames,findGlobalCollisions,roleFor,resolveRepoFile,resolveRepoDir,normalizeLocalScriptSrc,run};
if(require.main===module){const a=process.argv.find(x=>x.startsWith('--base=')),rootArg=process.argv.find(x=>x.startsWith('--root=')),trustedArg=process.argv.find(x=>x.startsWith('--trusted-workflow-root=')),root=rootArg?path.resolve(rootArg.slice(7)):path.resolve(__dirname,'..'),trustedRoot=trustedArg?path.resolve(trustedArg.slice(24)):null,r=run(root,a?a.slice(7):null,trustedRoot);
 console.log('== NINO Script Water Treatment ==');console.log('PR #205 baseline: '+(r.baseline?'verified ('+r.baseline.files+' files)':'NOT VERIFIED'));
 console.log('Changed files: '+r.changed+'; changed scripts: '+r.scripts);if(r.duplicate)console.log('Duplicate scan pairs: '+r.duplicate.compared);
 for(const e of r.errors)console.log('  FAIL '+e);if(!r.ok)process.exitCode=1;else console.log('PASS — no unadmitted or high-confidence duplicate scripts');}
&&src[i+1]==='{'){const end=scanBraceScope(src,i+1,'{','}');if(end<0)return -1;i=end+1;continue;}
  if(ch===q)return i+1;
  if(q!=='\x60'&&ch==='\n')return -1;
  i++;
 }
 return -1;
}
function scanBraceScope(src,i,open,close){
 let depth=0,prev='',n=src.length;
 while(i<n){
  const ch=src[i],nx=src[i+1];
  if(ch==="'"||ch==='"'||ch==='\x60'){const end=skipQuotedScope(src,i);if(end<0)return -1;i=end;prev='s';continue;}
  if(ch==='/'){
   if(nx==='/'){while(i<n&&src[i]!=='\n')i++;continue;}
   if(nx==='*'){const end=src.indexOf('*/',i+2);if(end<0)return -1;i=end+2;continue;}
   if(prev===''||'(,=:[!&|?{};+-*%<>~^'.indexOf(prev)>=0){
    i++;let cls=false,closed=false;
    while(i<n){const rc=src[i];if(rc==='\\\\'){i+=2;continue;}if(rc==='\n')break;if(rc==='[')cls=true;else if(rc===']')cls=false;else if(rc==='/'&&!cls){i++;closed=true;break;}i++;}
    if(!closed)return -1;
    while(i<n&&/[a-z]/i.test(src[i]))i++;
    prev='s';continue;
   }
  }
  if(ch===open)depth++;
  else if(ch===close){depth--;if(depth===0)return i;}
  if(/[A-Za-z_$]/.test(ch)){
   let j=i+1;while(j<n&&/[\w$]/.test(src[j]))j++;
   const word=src.slice(i,j);prev=/^(?:return|throw|case|delete|void|typeof|instanceof|in|of|yield|await)$/.test(word)?'=':'a';i=j;continue;
  }
  if(/[0-9]/.test(ch)){while(i<n&&/[\w.]/.test(src[i]))i++;prev='a';continue;}
  if(!/\s/.test(ch))prev=ch;
  i++;
 }
 return -1;
}
function skipTriviaScope(src,i){
 const n=src.length;
 while(i<n){
  if(/\s/.test(src[i])){i++;continue;}
  if(src[i]==='/'&&src[i+1]==='/'){while(i<n&&src[i]!=='\n')i++;continue;}
  if(src[i]==='/'&&src[i+1]==='*'){const end=src.indexOf('*/',i+2);if(end<0)return n;i=end+2;continue;}
  break;
 }
 return i;
}
function isWholeFileFunctionIife(src){
 const text=String(src||''),start=/^\s*\(\s*(?:async\s+)?function(?:\s+[A-Za-z_$][\w$]*)?\s*\([^)]*\)\s*\{/.exec(text);
 if(!start)return false;
 const open=start[0].lastIndexOf('{'),close=scanBraceScope(text,open,'{','}');
 if(close<0)return false;
 let i=skipTriviaScope(text,close+1);
 if(text[i]!==')')return false;
 i=skipTriviaScope(text,i+1);
 if(text[i]!=='(')return false;
 i=skipTriviaScope(text,i+1);
 if(text[i]!==')')return false;
 i=skipTriviaScope(text,i+1);
 if(text[i]===';')i=skipTriviaScope(text,i+1);
 return i===text.length;
}
function topLevelNames(src){
 if(isWholeFileFunctionIife(src))return new Set();
 const re=/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:var|let|const|class)\s+([A-Za-z_$][\w$]*)/gm;
 const names=new Set();let m;while((m=re.exec(src)))names.add(m[1]||m[2]);return names;
}
function findGlobalCollisions(root,changed){
 const pages=['index.html','chat.html'],loaded=new Map(),errors=[];
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 for(const page of pages){
  const pageFile=resolveRepoFile(root,page,rootReal);
  if(pageFile.missing)continue;
  if(!pageFile.ok){errors.push('unsafe candidate page '+page+': '+pageFile.reason);continue;}
  const html=fs.readFileSync(pageFile.path,'utf8'),re=/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;let m;
  while((m=re.exec(html))){
   const normalized=normalizeLocalScriptSrc(m[1]);
   if(normalized.external)continue;
   if(normalized.error){errors.push('unsafe script src path in '+page+': '+m[1]+' ('+normalized.error+')');continue;}
   const script=resolveRepoFile(root,normalized.path,rootReal);
   if(script.missing)continue;
   if(!script.ok){errors.push('unsafe referenced script '+normalized.path+' in '+page+': '+script.reason);continue;}
   if(!loaded.has(normalized.path))loaded.set(normalized.path,{pages:new Set(),filePath:script.path});
   loaded.get(normalized.path).pages.add(page);
  }
 }
 if(errors.length)return {ok:false,errors};
 let checked=0;
 for(const c of changed.filter(x=>x.status!=='D'&&/\.js$/i.test(x.path)&&loaded.has(x.path))){
  const candidate=resolveRepoFile(root,c.path,rootReal);
  if(!candidate.ok)return bad('changed page script is not a regular non-symlink file: '+c.path+' ('+candidate.reason+')');
  const own=topLevelNames(fs.readFileSync(candidate.path,'utf8'));
  for(const [other,info] of loaded){
   if(other===c.path||![...loaded.get(c.path).pages].some(page=>info.pages.has(page)))continue;
   const theirs=topLevelNames(fs.readFileSync(info.filePath,'utf8'));
   for(const name of own)if(theirs.has(name))errors.push(c.path+' redeclares page-global "'+name+'" already declared by '+other);
  }
  checked++;
 }
 return errors.length?{ok:false,errors}:{ok:true,errors:[],value:{checked}};
}
function roleFor(roles,p){if(roles[p]!==undefined)return roles[p];let best=null;for(const k of Object.keys(roles))if(k.endsWith('/')&&p.startsWith(k)&&(!best||k.length>best.length))best=k;return best?roles[best]:null;}
function validateCapabilityPreservation(root,changed,entry,trustedRoot){
 const evidenceRoot=trustedRoot||root;
 let evidenceReal;
 try{evidenceReal=fs.realpathSync(evidenceRoot);}catch(e){return bad('trusted evidence root cannot be resolved: '+e.message);}
 const mapFile=resolveRepoFile(evidenceRoot,CAPABILITY_MAP,evidenceReal);
 if(!mapFile.ok)return bad('cannot read trusted PR #205 capability map: '+mapFile.reason);
 let matrix;
 try{matrix=JSON.parse(fs.readFileSync(mapFile.path,'utf8'));}catch(e){return bad('cannot parse PR #205 capability map: '+e.message);}
 if(!matrix||matrix.schema_version!==1||matrix.kind!=='pr205-capability-test-map'||!matrix.ancestor||matrix.ancestor.pull_request!==205||matrix.ancestor.merge_commit!==BASELINE_COMMIT||!Array.isArray(matrix.capabilities))return bad('PR #205 capability map schema/ancestor invalid');
 const expected=matrix.capabilities.filter(x=>x&&Array.isArray(x.source_paths)&&x.source_paths.includes(changed.path));
 if(!expected.length)return bad('no mapped PR #205 capability for changed ancestor script: '+changed.path);
 if(expected.some(x=>x.status!=='direct'))return bad('mapped capability lacks direct regression coverage; ancestor script remains quarantined: '+changed.path);
 const expectedIds=expected.map(x=>x.id).sort();
 if(expectedIds.some(x=>typeof x!=='string'||!x)||new Set(expectedIds).size!==expectedIds.length)return bad('capability map contains invalid or duplicate IDs');
 if(!Array.isArray(entry.preserves)||entry.preserves.some(x=>typeof x!=='string')||new Set(entry.preserves).size!==entry.preserves.length)return bad('PR #205-derived script must declare unique stable capability IDs: '+changed.path);
 const actual=entry.preserves.slice().sort();
 if(JSON.stringify(actual)!==JSON.stringify(expectedIds))return bad('preserves must exactly match mapped PR #205 capability IDs for '+changed.path+' (expected '+expectedIds.join(', ')+')');
 const requiredTests=new Set();
 for(const cap of expected){
  if(!Array.isArray(cap.tests)||!cap.tests.length)return bad('mapped capability has no regression test evidence: '+cap.id);
  for(const test of cap.tests){
   if(!test||typeof test.path!=='string'||!safeRepoRelativePath(test.path)||!Array.isArray(test.anchors)||!test.anchors.length)return bad('capability test evidence is malformed: '+cap.id);
   requiredTests.add(test.path);
   const file=resolveRepoFile(evidenceRoot,test.path,evidenceReal);
   if(!file.ok)return bad('trusted mapped capability regression test is missing or unsafe: '+test.path+' ('+file.reason+')');
   const source=fs.readFileSync(file.path,'utf8');
   for(const anchor of test.anchors)if(typeof anchor!=='string'||!anchor||!source.includes(anchor))return bad('mapped capability test anchor missing: '+cap.id+' -> '+test.path+' -> '+anchor);
  }
 }
 const declared=new Set(Array.isArray(entry.tests)?entry.tests:[]);
 for(const t of requiredTests)if(!declared.has(t))return bad('admission omits mapped capability regression test '+t+' for '+changed.path);
 return {ok:true,errors:[],value:{capabilities:expectedIds,tests:[...requiredTests]}};
}
function stableJson(value){
 if(Array.isArray(value))return '['+value.map(stableJson).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stableJson(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
function validateAdmissions(root,changed,ad,roles,workflowRoot){
 if(!ad||ad.schema_version!==1||ad.baseline_commit!==BASELINE_COMMIT||!Array.isArray(ad.entries))return bad('script-admission.json schema/baseline invalid');
 if(!roles||typeof roles!=='object'||Array.isArray(roles))return bad('file-roles.json schema invalid');
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 const map=new Map();
 for(const e of ad.entries){
  if(!e||!safeRepoRelativePath(e.path)||map.has(e.path))return bad('duplicate/invalid admission path');
  map.set(e.path,e);
 }
 const snapshotFile=resolveRepoFile(root,SNAPSHOT,rootReal);
 if(!snapshotFile.ok)return bad('candidate PR #205 snapshot is missing or unsafe: '+snapshotFile.reason);
 let snapshot;
 try{snapshot=JSON.parse(fs.readFileSync(snapshotFile.path,'utf8'));}catch(e){return bad('candidate PR #205 snapshot cannot be parsed: '+e.message);}
 if(!snapshot||!Array.isArray(snapshot.files)||snapshot.files.some(x=>!x||!safeRepoRelativePath(x.path)))return bad('candidate PR #205 snapshot schema/path invalid');
 const ancestorPaths=new Set(snapshot.files.map(x=>x.path));
 const scripts=changed.filter(x=>SCRIPT.test(x.path));
 const currentScriptPaths=new Set(scripts.map(x=>x.path));
 let evidenceRoot=workflowRoot||root,evidenceReal;
 try{evidenceReal=fs.realpathSync(evidenceRoot);}catch(e){return bad('workflow evidence root cannot be resolved: '+e.message);}
 const workflowDir=resolveRepoDir(evidenceRoot,'.github/workflows',evidenceReal);
 if(!workflowDir.ok)return bad('trusted workflow directory is missing or unsafe: '+workflowDir.reason);
 let workflowFiles=[];
 try{
  for(const name of fs.readdirSync(workflowDir.path).filter(x=>/\.ya?ml$/i.test(x))){
   const file=resolveRepoFile(evidenceRoot,'.github/workflows/'+name,evidenceReal);
   if(!file.ok)return bad('trusted workflow file is missing or unsafe: '+name+' ('+file.reason+')');
   workflowFiles.push(fs.readFileSync(file.path,'utf8'));
  }
 }catch(e){return bad('cannot read trusted workflow files: '+e.message);}
 if(workflowRoot){
  const trustedLedgerFile=resolveRepoFile(workflowRoot,ADMISSION,evidenceReal);
  if(!trustedLedgerFile.ok)return bad('trusted-base script admission ledger is missing or unsafe: '+trustedLedgerFile.reason);
  let trustedLedger;
  try{trustedLedger=JSON.parse(fs.readFileSync(trustedLedgerFile.path,'utf8'));}catch(e){return bad('trusted-base script admission ledger cannot be parsed: '+e.message);}
  if(!trustedLedger||trustedLedger.schema_version!==1||trustedLedger.baseline_commit!==BASELINE_COMMIT||!Array.isArray(trustedLedger.entries))return bad('trusted-base script admission ledger schema/baseline invalid');
  const trustedPaths=new Set();
  for(const entry of trustedLedger.entries){
   if(!entry||!safeRepoRelativePath(entry.path)||trustedPaths.has(entry.path))return bad('trusted-base script admission ledger has duplicate/invalid paths');
   trustedPaths.add(entry.path);
   const candidateEntry=map.get(entry.path);
   if(!candidateEntry)return bad('historical admission record removed from candidate ledger: '+entry.path);
   if(!currentScriptPaths.has(entry.path)&&stableJson(candidateEntry)!==stableJson(entry))return bad('unchanged historical admission record was modified: '+entry.path);
  }
 }
 for(const c of scripts){
  if(!safeRepoRelativePath(c.path))return bad('changed script path is unsafe: '+c.path);
  const e=map.get(c.path);
  if(!e)return bad('script quarantined: missing admission record for '+c.path);
  if(e.change!==c.status)return bad('admission status mismatch: '+c.path);
  if(c.status==='D'){
   if(typeof e.retirement_reason!=='string'||e.retirement_reason.trim().length<40)return bad('deleting a script requires a detailed retirement reason: '+c.path);
   const removed=resolveRepoFile(root,c.path,rootReal);
   if(removed.ok)return bad('deleted script still exists in the candidate worktree: '+c.path);
   if(!removed.missing)return bad('deleted script path is unsafe: '+c.path+' ('+removed.reason+')');
  }
  if(c.status!=='D'){
   const candidate=resolveRepoFile(root,c.path,rootReal);
   if(!candidate.ok)return bad('changed script is missing or unsafe: '+c.path+' ('+candidate.reason+')');
  }
  if(ancestorPaths.has(c.path)){
   const preserved=validateCapabilityPreservation(root,c,e,workflowRoot);
   if(!preserved.ok)return preserved;
  }
  if(typeof e.purpose!=='string'||e.purpose.trim().length<20)return bad('purpose missing/short: '+c.path);
  if(typeof e.rationale!=='string'||e.rationale.trim().length<30)return bad('rationale missing/short: '+c.path);
  if(typeof e.reuse_check!=='string'||e.reuse_check.trim().length<30)return bad('reuse check missing/short: '+c.path);
  if(!Array.isArray(e.tests)||!e.tests.length)return bad('regression tests required: '+c.path);
  for(const testPath of e.tests){
   if(!safeRepoRelativePath(testPath))return bad('unsafe regression test path: '+testPath);
   const testFile=resolveRepoFile(root,testPath,rootReal);
   if(!testFile.ok)return bad('regression test is missing or unsafe: '+testPath+' ('+testFile.reason+')');
   if(!workflowFiles.some(w=>w.includes(testPath)))return bad('regression test is not wired into a trusted GitHub Actions workflow: '+testPath);
  }
  if(c.status!=='D'&&(typeof roleFor(roles,c.path)!=='string'||roleFor(roles,c.path).trim().length<8))return bad('script lacks meaningful file role: '+c.path);
 }
 for(const [k,e] of map){
  if(scripts.some(x=>x.path===k))continue;
  if(e.change==='D'){
   if(typeof e.retirement_reason!=='string'||e.retirement_reason.trim().length<40)return bad('historical retirement record lacks a detailed reason: '+k);
   const retired=resolveRepoFile(root,k,rootReal);
   if(retired.ok)return bad('retired admission record still points to an existing file: '+k);
   if(!retired.missing)return bad('retired admission path is unsafe: '+k+' ('+retired.reason+')');
   continue;
  }
  const historical=resolveRepoFile(root,k,rootReal);
  if(!historical.ok)return bad('historical admission record points to a missing or unsafe script: '+k+' ('+historical.reason+')');
 }
 return {ok:true,errors:[],value:{scripts:scripts.length}};
}
function inspectDuplicates(root,changed){
 const candidates=changed.filter(x=>x.status!=='D'&&SCRIPT.test(x.path));
 if(!candidates.length)return {ok:true,errors:[],value:{compared:0,skippedUnsafe:0}};
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 let tracked;
 try{tracked=git(root,['ls-files','-z']).split('\0').filter(Boolean).filter(p=>SCRIPT.test(p)&&!SKIP.test(p));}
 catch(e){return bad('cannot enumerate scripts: '+e.message);}
 const errors=[];
 let compared=0,skippedUnsafe=0;
 for(const c of candidates){
  const candidate=resolveRepoFile(root,c.path,rootReal);
  if(!candidate.ok)return bad('changed script is not a regular non-symlink file inside the candidate worktree: '+c.path+' ('+candidate.reason+')');
  const src=fs.readFileSync(candidate.path,'utf8');
  for(const other of tracked){
   if(other===c.path)continue;
   const peerFile=resolveRepoFile(root,other,rootReal);
   if(!peerFile.ok){if(!peerFile.missing)skippedUnsafe++;continue;}
   const peer=fs.readFileSync(peerFile.path,'utf8'),similarity=compare(src,peer,path.extname(c.path));
   const close=Math.max(similarity.na,similarity.nb)>0&&Math.abs(similarity.na-similarity.nb)/Math.max(similarity.na,similarity.nb)<=0.03;
   if(similarity.exact||(similarity.na>=100&&similarity.nb>=100&&close&&similarity.similarity>=0.99))errors.push(c.path+' duplicates '+other+' (similarity '+similarity.similarity.toFixed(3)+')');
   compared++;
  }
 }
 return errors.length?{ok:false,errors}:{ok:true,errors:[],value:{compared,skippedUnsafe}};
}
function run(root,base,workflowRoot){
 const errors=[];
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return {ok:false,errors:['candidate root cannot be resolved: '+e.message],baseline:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};}
 const snapshotFile=resolveRepoFile(root,SNAPSHOT,rootReal);
 if(!snapshotFile.ok)return {ok:false,errors:['candidate snapshot is missing or unsafe: '+snapshotFile.reason],baseline:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};
 let snap;
 try{snap=JSON.parse(fs.readFileSync(snapshotFile.path,'utf8'));}catch(e){return {ok:false,errors:['candidate snapshot cannot be parsed: '+e.message],baseline:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};}
 const baseResult=verifyGitSnapshot(root,snap);
 if(!baseResult.ok)errors.push(...baseResult.errors);
 const ref=base||process.env.NINO_SCRIPT_FILTER_BASE||(process.env.GITHUB_BASE_REF?'origin/'+process.env.GITHUB_BASE_REF:'origin/main');
 let changed=[];
 try{git(root,['rev-parse','--verify',ref+'^{commit}']);changed=parseNameStatus(git(root,['diff','--name-status','--no-renames','-z',ref+'...HEAD']));}
 catch(e){errors.push('cannot determine exact diff against '+ref+': '+e.message);}
 const admissionFile=resolveRepoFile(root,ADMISSION,rootReal);
 const rolesFile=resolveRepoFile(root,'tools/file-roles.json',rootReal);
 let ad=null,roles=null;
 if(!admissionFile.ok)errors.push('candidate script admission ledger is missing or unsafe: '+admissionFile.reason);
 else try{ad=JSON.parse(fs.readFileSync(admissionFile.path,'utf8'));}catch(e){errors.push('candidate script admission ledger cannot be parsed: '+e.message);}
 if(!rolesFile.ok)errors.push('candidate file roles are missing or unsafe: '+rolesFile.reason);
 else try{roles=JSON.parse(fs.readFileSync(rolesFile.path,'utf8'));}catch(e){errors.push('candidate file roles cannot be parsed: '+e.message);}
 const admission=ad&&roles?validateAdmissions(root,changed,ad,roles,workflowRoot):bad('admission inputs unavailable');
 if(!admission.ok)errors.push(...admission.errors);
 const duplicate=inspectDuplicates(root,changed);if(!duplicate.ok)errors.push(...duplicate.errors);
 const globals=findGlobalCollisions(root,changed);if(!globals.ok)errors.push(...globals.errors);
 return {ok:errors.length===0,errors:errors,baseline:baseResult.value||null,changed:changed.length,scripts:admission.value?admission.value.scripts:null,duplicate:duplicate.value||null,globalDeclarations:globals.value||null};
}
module.exports={BASELINE_COMMIT,BASELINE_TREE,BASELINE_COUNT,validateSnapshot,verifyGitSnapshot,parseNameStatus,tokens,compare,validateAdmissions,inspectDuplicates,topLevelNames,findGlobalCollisions,roleFor,resolveRepoFile,resolveRepoDir,normalizeLocalScriptSrc,run};
if(require.main===module){const a=process.argv.find(x=>x.startsWith('--base=')),rootArg=process.argv.find(x=>x.startsWith('--root=')),trustedArg=process.argv.find(x=>x.startsWith('--trusted-workflow-root=')),root=rootArg?path.resolve(rootArg.slice(7)):path.resolve(__dirname,'..'),trustedRoot=trustedArg?path.resolve(trustedArg.slice(24)):null,r=run(root,a?a.slice(7):null,trustedRoot);
 console.log('== NINO Script Water Treatment ==');console.log('PR #205 baseline: '+(r.baseline?'verified ('+r.baseline.files+' files)':'NOT VERIFIED'));
 console.log('Changed files: '+r.changed+'; changed scripts: '+r.scripts);if(r.duplicate)console.log('Duplicate scan pairs: '+r.duplicate.compared);
 for(const e of r.errors)console.log('  FAIL '+e);if(!r.ok)process.exitCode=1;else console.log('PASS — no unadmitted or high-confidence duplicate scripts');}
