'use strict';
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const {loadFileRoles,loadScriptAdmissions}=require('./registry-shards.js');
const ADMISSION='tools/script-admission.json';
const CAPABILITY_MAP='house/capability-test-map.json';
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
 if(/^https?:\/\//i.test(value))return {external:true,url:value};
 if(value.startsWith('//'))return {external:true,url:'https:'+value};
 if(/^[a-z][a-z0-9+.-]*:/i.test(value))return {error:'unsupported script src scheme'};
 let source=value.split(/[?#]/)[0];
 try{source=decodeURIComponent(source);}catch(_){return {error:'invalid percent-encoding in script src'};}
 if(source.startsWith('/'))source=source.slice(1);
 if(source.startsWith('./'))source=source.slice(2);
 if(!source||source.includes('\\')||source.split('/').some(part=>part===''||part==='.'||part==='..'))return {error:'unsafe local script src path'};
 return {path:source};
}
function approvedExternalScript(raw){
 try{
  const u=new URL(String(raw||''));
  return u.protocol==='https:'&&u.hostname.toLowerCase()==='cdn.tailwindcss.com'&&
   (u.port===''||u.port==='443')&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password;
 }catch(_){return false;}
}
function git(root,args){const r=spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});if(r.error)throw r.error;if(r.status!==0)throw new Error((r.stderr||r.stdout||'git failed').trim());return r.stdout;}
function verifyLiveMainBase(root,base,workflowRoot){
 try{
  const requested=git(root,['rev-parse','--verify',String(base||'origin/main')+'^{commit}']).trim();
  // In trusted CI mode, the separate checkout is the live-main authority.
  // The candidate checkout may not have refs/remotes/origin/main because it was checked out by immutable SHA.
  const liveMain=workflowRoot
   ?git(workflowRoot,['rev-parse','--verify','HEAD^{commit}']).trim()
   :git(root,['rev-parse','--verify','refs/remotes/origin/main^{commit}']).trim();
  if(!/^[0-9a-f]{40}$/i.test(requested)||!/^[0-9a-f]{40}$/i.test(liveMain))return bad('live main base SHA is malformed');
  if(requested!==liveMain)return bad('requested base is not the current live main SHA');
  git(root,['merge-base','--is-ancestor',liveMain,'HEAD']);
  return {ok:true,errors:[],value:{ref:'main',sha:liveMain}};
 }catch(e){return bad('cannot prove exact live-main ancestry: '+e.message);}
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
   if(normalized.external){
    if(!approvedExternalScript(normalized.url))errors.push('unapproved external script src in '+page+': '+normalized.url);
    continue;
   }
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
 if(!mapFile.ok)return bad('trusted live-main capability map is missing or unsafe: '+mapFile.reason);
 let matrix;
 try{matrix=JSON.parse(fs.readFileSync(mapFile.path,'utf8'));}catch(e){return bad('cannot parse trusted live-main capability map: '+e.message);}
 const liveMap=matrix&&matrix.kind==='nino-live-main-capability-map'&&matrix.base_ref==='main'&&matrix.policy&&matrix.policy.live_main_authoritative===true;
 if(!matrix||matrix.schema_version!==1||!liveMap||!Array.isArray(matrix.capabilities))return bad('trusted live-main capability map schema/policy invalid');
 const mapped=matrix.capabilities.filter(x=>x&&Array.isArray(x.source_paths)&&x.source_paths.includes(changed.path));
 const legacy=mapped.filter(x=>!x.origin),current=mapped.filter(x=>x.origin==='current-main-extension'||x.origin==='live-main');
 const unsupported=mapped.filter(x=>x.origin&&!['current-main-extension','live-main'].includes(x.origin));
 if(unsupported.length)return bad('trusted capability map has an unsupported origin for '+changed.path);
 if(entry.preserves!==undefined&&!Array.isArray(entry.preserves))return bad('preserves must be an array: '+changed.path);
 if(entry.current_capabilities!==undefined&&!Array.isArray(entry.current_capabilities))return bad('current_capabilities must be an array: '+changed.path);
 const declaredLegacy=Array.isArray(entry.preserves)?entry.preserves:[];
 const declaredCurrent=Array.isArray(entry.current_capabilities)?entry.current_capabilities:[];
 const declared=[...declaredLegacy,...declaredCurrent];
 if(declared.some(x=>typeof x!=='string'||!x)||new Set(declared).size!==declared.length)return bad('capability declarations must be unique non-empty IDs: '+changed.path);
 if(!mapped.length){
  if(declared.length)return bad('script declares capabilities absent from the trusted live-main map: '+changed.path);
  return {ok:true,errors:[],value:{capabilities:[],tests:[]}};
 }
 if(mapped.some(x=>x.status!=='direct'))return bad('mapped live-main capability lacks direct regression coverage; script remains quarantined: '+changed.path);
 if(current.some(x=>x.evidence_level!=='current-main-direct'&&x.evidence_level!=='live-main-direct'))return bad('live-main capability extension lacks direct trusted regression coverage: '+changed.path);
 const expectedLegacy=legacy.map(x=>x.id).sort(),expectedCurrent=current.map(x=>x.id).sort();
 const validIds=ids=>ids.every(x=>typeof x==='string'&&x)&&new Set(ids).size===ids.length;
 if(!validIds(expectedLegacy)||!validIds(expectedCurrent)||new Set(expectedLegacy.concat(expectedCurrent)).size!==expectedLegacy.length+expectedCurrent.length)return bad('trusted capability map contains invalid or duplicate IDs');
 if(JSON.stringify(declaredLegacy.slice().sort())!==JSON.stringify(expectedLegacy))return bad('preserves must exactly match live-main capability IDs for '+changed.path+' (expected '+expectedLegacy.join(', ')+')');
 if(JSON.stringify(declaredCurrent.slice().sort())!==JSON.stringify(expectedCurrent))return bad('current_capabilities must exactly match live-main extension IDs for '+changed.path+' (expected '+expectedCurrent.join(', ')+')');
 const expected=expectedLegacy.concat(expectedCurrent).sort();
 const requiredTests=new Set();
 for(const cap of mapped){
  if(!Array.isArray(cap.tests)||!cap.tests.length)return bad('mapped live-main capability has no regression test evidence: '+cap.id);
  for(const test of cap.tests){
   if(!test||typeof test.path!=='string'||!safeRepoRelativePath(test.path)||!Array.isArray(test.anchors)||!test.anchors.length)return bad('capability test evidence is malformed: '+cap.id);
   requiredTests.add(test.path);
   const file=resolveRepoFile(evidenceRoot,test.path,evidenceReal);
   if(!file.ok)return bad('trusted mapped capability regression test is missing or unsafe: '+test.path+' ('+file.reason+')');
   const source=fs.readFileSync(file.path,'utf8');
   for(const anchor of test.anchors)if(typeof anchor!=='string'||!anchor||!source.includes(anchor))return bad('mapped capability test anchor missing: '+cap.id+' -> '+test.path+' -> '+anchor);
  }
 }
 const declaredTests=new Set(Array.isArray(entry.tests)?entry.tests:[]);
 for(const testPath of requiredTests)if(!declaredTests.has(testPath))return bad('admission omits mapped capability regression test '+testPath+' for '+changed.path);
 return {ok:true,errors:[],value:{capabilities:expected,tests:[...requiredTests]}};
}
function stableJson(value){
 if(Array.isArray(value))return '['+value.map(stableJson).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stableJson(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
function validateAdmissions(root,changed,ad,roles,workflowRoot){
 if(!ad||ad.schema_version!==1||ad.policy_base_ref!=='main'||!Array.isArray(ad.entries))return bad('script-admission.json must target the moving main ref');
 if(!roles||typeof roles!=='object'||Array.isArray(roles))return bad('file-roles.json schema invalid');
 let rootReal;
 try{rootReal=fs.realpathSync(root);}catch(e){return bad('candidate root cannot be resolved: '+e.message);}
 const map=new Map();
 for(const e of ad.entries){
  if(!e||!safeRepoRelativePath(e.path)||map.has(e.path))return bad('duplicate/invalid admission path');
  map.set(e.path,e);
 }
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
  try{trustedLedger=loadScriptAdmissions(workflowRoot);}catch(e){return bad('trusted-base script admission ledger cannot be parsed: '+e.message);}
  if(!trustedLedger||trustedLedger.schema_version!==1||trustedLedger.policy_base_ref!=='main'||!Array.isArray(trustedLedger.entries))return bad('trusted-base script admission ledger must target the moving main ref');
  const trustedPaths=new Set();
  for(const entry of trustedLedger.entries){
   if(!entry||!safeRepoRelativePath(entry.path)||trustedPaths.has(entry.path))return bad('trusted-base script admission ledger has duplicate/invalid paths');
   trustedPaths.add(entry.path);
   const candidateEntry=map.get(entry.path);
   if(!candidateEntry)return bad('trusted-base admission record removed from candidate ledger: '+entry.path);
   if(!currentScriptPaths.has(entry.path)&&stableJson(candidateEntry)!==stableJson(entry))return bad('unchanged trusted-base admission record was modified: '+entry.path);
  }
 }
 for(const item of scripts){
  if(!safeRepoRelativePath(item.path))return bad('changed script path is unsafe: '+item.path);
  const entry=map.get(item.path);
  if(!entry)return bad('script quarantined: missing admission record for '+item.path);
  if(entry.change!==item.status)return bad('admission status mismatch: '+item.path);
  if(item.status==='D'){
   if(typeof entry.retirement_reason!=='string'||entry.retirement_reason.trim().length<40)return bad('deleting a script requires a detailed retirement reason: '+item.path);
   const removed=resolveRepoFile(root,item.path,rootReal);
   if(removed.ok)return bad('deleted script still exists in the candidate worktree: '+item.path);
   if(!removed.missing)return bad('deleted script path is unsafe: '+item.path+' ('+removed.reason+')');
  }
  if(item.status!=='D'){
   const candidate=resolveRepoFile(root,item.path,rootReal);
   if(!candidate.ok)return bad('changed script is missing or unsafe: '+item.path+' ('+candidate.reason+')');
  }
  const capability=validateCapabilityPreservation(root,item,entry,workflowRoot);
  if(!capability.ok)return capability;
  if(typeof entry.purpose!=='string'||entry.purpose.trim().length<20)return bad('purpose missing/short: '+item.path);
  if(typeof entry.rationale!=='string'||entry.rationale.trim().length<30)return bad('rationale missing/short: '+item.path);
  if(typeof entry.reuse_check!=='string'||entry.reuse_check.trim().length<30)return bad('reuse check missing/short: '+item.path);
  if(!Array.isArray(entry.tests)||!entry.tests.length)return bad('regression tests required: '+item.path);
  for(const testPath of entry.tests){
   if(!safeRepoRelativePath(testPath))return bad('unsafe regression test path: '+testPath);
   const testFile=resolveRepoFile(root,testPath,rootReal);
   if(!testFile.ok)return bad('regression test is missing or unsafe: '+testPath+' ('+testFile.reason+')');
   if(!workflowFiles.some(w=>w.includes(testPath)))return bad('regression test is not wired into a trusted GitHub Actions workflow: '+testPath);
  }
  if(item.status!=='D'&&(typeof roleFor(roles,item.path)!=='string'||roleFor(roles,item.path).trim().length<8))return bad('script lacks meaningful file role: '+item.path);
 }
 for(const [key,entry] of map){
  if(scripts.some(x=>x.path===key))continue;
  if(entry.change==='D'){
   if(typeof entry.retirement_reason!=='string'||entry.retirement_reason.trim().length<40)return bad('historical retirement record lacks a detailed reason: '+key);
   const retired=resolveRepoFile(root,key,rootReal);
   if(retired.ok)return bad('retired admission record still points to an existing file: '+key);
   if(!retired.missing)return bad('retired admission path is unsafe: '+key+' ('+retired.reason+')');
   continue;
  }
  const historical=resolveRepoFile(root,key,rootReal);
  if(!historical.ok)return bad('historical admission record points to a missing or unsafe script: '+key+' ('+historical.reason+')');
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
 try{rootReal=fs.realpathSync(root);}catch(e){return {ok:false,errors:['candidate root cannot be resolved: '+e.message],base:null,changed:0,scripts:null,duplicate:null,globalDeclarations:null};}
 const ref=base||process.env.NINO_SCRIPT_FILTER_BASE||'origin/main';
 const baseResult=verifyLiveMainBase(root,ref,workflowRoot);
 if(!baseResult.ok)errors.push(...baseResult.errors);
 let changed=[];
 try{git(root,['rev-parse','--verify',ref+'^{commit}']);changed=parseNameStatus(git(root,['diff','--name-status','--no-renames','-z',ref+'...HEAD']));}
 catch(e){errors.push('cannot determine exact diff against live main '+ref+': '+e.message);}
 const admissionFile=resolveRepoFile(root,ADMISSION,rootReal);
 const rolesFile=resolveRepoFile(root,'tools/file-roles.json',rootReal);
 let ad=null,roles=null;
 if(!admissionFile.ok)errors.push('candidate script admission ledger is missing or unsafe: '+admissionFile.reason);
 else try{ad=loadScriptAdmissions(root);}catch(e){errors.push('candidate script admission ledger cannot be parsed: '+e.message);}
 if(!rolesFile.ok)errors.push('candidate file roles are missing or unsafe: '+rolesFile.reason);
 else try{roles=loadFileRoles(root);}catch(e){errors.push('candidate file roles cannot be parsed: '+e.message);}
 const admission=ad&&roles?validateAdmissions(root,changed,ad,roles,workflowRoot):bad('admission inputs unavailable');
 if(!admission.ok)errors.push(...admission.errors);
 const duplicate=inspectDuplicates(root,changed);if(!duplicate.ok)errors.push(...duplicate.errors);
 const globals=findGlobalCollisions(root,changed);if(!globals.ok)errors.push(...globals.errors);
 return {ok:errors.length===0,errors:errors,base:baseResult.value||null,changed:changed.length,scripts:admission.value?admission.value.scripts:null,duplicate:duplicate.value||null,globalDeclarations:globals.value||null};
}
module.exports={verifyLiveMainBase,parseNameStatus,tokens,compare,validateAdmissions,inspectDuplicates,topLevelNames,findGlobalCollisions,roleFor,resolveRepoFile,resolveRepoDir,normalizeLocalScriptSrc,approvedExternalScript,run};
if(require.main===module){const a=process.argv.find(x=>x.startsWith('--base=')),rootArg=process.argv.find(x=>x.startsWith('--root=')),trustedArg=process.argv.find(x=>x.startsWith('--trusted-workflow-root=')),root=rootArg?path.resolve(rootArg.slice(7)):path.resolve(__dirname,'..'),trustedRoot=trustedArg?path.resolve(trustedArg.slice(24)):null,r=run(root,a?a.slice(7):null,trustedRoot);
 console.log('== NINO Script Water Treatment ==');console.log('Live main base: '+(r.base?r.base.sha+' (verified)':'NOT VERIFIED'));
 console.log('Changed files: '+r.changed+'; changed scripts: '+r.scripts);if(r.duplicate)console.log('Duplicate scan pairs: '+r.duplicate.compared);
 for(const e of r.errors)console.log('  FAIL '+e);if(!r.ok)process.exitCode=1;else console.log('PASS — no unadmitted or high-confidence duplicate scripts');}
