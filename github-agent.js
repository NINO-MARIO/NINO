(function(){
'use strict';
var KEY='nino-gh-config',SKEY='nino-gh-stage',API='https://api.github.com',TOKEN_PH='••••(ตู้นิรภัย)',TOKEN_VAULT='github_token';
var LIM={win:220,chars:12000,result:14000,lineCap:10000,turnRead:999999999,fileMax:400000,grepFiles:60,createMax:200000,keep:0.5,seen:3};
var BIN=/\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|jar|apk|aab|jks|keystore|woff2?|ttf|otf|mp3|mp4|wav|ogg|webm|so|dex|class)$/i;
var PROT=/^(android\/signing\/)/;
var RUNTIME=/^(app\.js|js\/[\w.-]+\.js|index\.html|style\.css|version\.js|update-notifier\.js|revive\.js|github-agent\.js|nino-agent\.js|service-worker\.js|self-upgrade\.js|code-brain\.js|roleplay-callback\.js|trash\.js)$/;
var SECRET=/ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[0-9A-Za-z_\-]{35}|sk-[A-Za-z0-9]{32,}/;
var S={tree:null,treeAt:0,treeKey:'',treeCommitSha:'',treeEpoch:0,staged:{},blobs:{},scopes:{},turn:{read:0,seen:{}},active:false,rate:null};
var H={};
var T={};
function cfg(){try{var c=JSON.parse(localStorage.getItem(KEY)||'{}');return{owner:String(c.owner||'').trim(),repo:String(c.repo||'NINO').trim(),branch:String(c.branch||'main').trim(),token:String(c.token||'').trim()};}catch(e){return{owner:'',repo:'nino-app',branch:'main',token:''};}}
function configured(){var c=cfg();return !!(c.owner&&c.repo&&c.token);}
function nativeVaultReady(){return !!(window.ninoNative&&window.ninoNative.keyVault&&window.ninoNative.bridgeLevel>=9&&window.ninoNative.vaultSet&&window.ninoNative.vaultHas&&window.ninoFetch);}
async function secureToken(c){
if(!nativeVaultReady())return c;
var raw;
try{raw=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){throw new Error('อ่าน GitHub Config ไม่สำเร็จ — ไม่แตะต้อง Token');}
var stored=String(raw.token||'').trim();
if(c.token===TOKEN_PH){
if(stored!==TOKEN_PH)throw new Error('GitHub Config เปลี่ยนระหว่างเตรียมใช้ตู้นิรภัย — กรุณาอ่านใหม่');
if(!(await window.ninoNative.vaultHas(TOKEN_VAULT)))throw new Error('ไม่พบ GitHub Token ในตู้นิรภัยของ Android — กรุณาบันทึก Token ใหม่');
var latestPlaceholder;try{latestPlaceholder=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){throw new Error('อ่าน GitHub Config หลังตรวจตู้นิรภัยไม่สำเร็จ');}
if(String(latestPlaceholder.owner||'').trim()!==String(raw.owner||'').trim()||String(latestPlaceholder.repo||'NINO').trim()!==String(raw.repo||'NINO').trim()||String(latestPlaceholder.branch||'main').trim()!==String(raw.branch||'main').trim()||String(latestPlaceholder.token||'').trim()!==TOKEN_PH)throw new Error('GitHub Config/Repository/Branch เปลี่ยนระหว่างตรวจตู้นิรภัย — ยกเลิกคำขอเก่า');
return c;
}
if(stored!==c.token)throw new Error('GitHub Config เปลี่ยนระหว่างเตรียมคำขอ — ยกเลิกเพื่อป้องกันการใช้ Token เก่า');
if(!stored){
try{await window.ninoNative.vaultDel(TOKEN_VAULT);}catch(e){}
return c;
}
await window.ninoNative.vaultSet(TOKEN_VAULT,stored);
if(!(await window.ninoNative.vaultHas(TOKEN_VAULT)))throw new Error('บันทึก GitHub Token ลงตู้นิรภัยไม่สำเร็จ — เก็บค่าเดิมไว้');
var latest;
try{latest=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){throw new Error('อ่าน GitHub Config หลังบันทึกตู้นิรภัยไม่สำเร็จ');}
if(String(latest.token||'').trim()!==stored||String(latest.owner||'').trim()!==String(raw.owner||'').trim()||String(latest.repo||'NINO').trim()!==String(raw.repo||'NINO').trim()||String(latest.branch||'main').trim()!==String(raw.branch||'main').trim())throw new Error('GitHub Config/Repository/Branch เปลี่ยนระหว่างบันทึกตู้นิรภัย — ยกเลิกคำขอ');
latest.token=TOKEN_PH;
localStorage.setItem(KEY,JSON.stringify(latest));
c.token=TOKEN_PH;
return c;
}
async function migrateTokenToVault(){
if(!nativeVaultReady())return;
var c=cfg();
if(!c.token||c.token===TOKEN_PH){if(!c.token)try{await window.ninoNative.vaultDel(TOKEN_VAULT);}catch(e){}return;}
try{await secureToken(c);}catch(e){if(window.console&&console.warn)console.warn('GitHub Token vault migration skipped:',String(e&&e.message||e));}
}
window.addEventListener('ninoKeyVault',migrateTokenToVault);
if(nativeVaultReady())migrateTokenToVault();
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function encPath(p){return String(p).split('/').map(encodeURIComponent).join('/');}
function fail(m){return{ok:false,result:null,error:m};}
function good(r,x){var o={ok:true,result:r,error:null};if(x)Object.keys(x).forEach(function(k){o[k]=x[k];});return o;}
function extOf(p){var m=/\.([A-Za-z0-9]+)$/.exec(p);return m?m[1].toLowerCase():'';}
function isRoot(p){return p==null||/^(\.|\.\/|\/|)$/.test(String(p).trim());}
function norm(p){var s=String(p||'').trim().replace(/\\/g,'/').replace(/^(\.\/)+/,'').replace(/^\/+/,'');if(!s||/(^|\/)\.\.(\/|$)/.test(s)||s.length>200)throw new Error('path ไม่ถูกต้อง: '+p);return s;}
function esc(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function grepRegex(pattern,flags){
var p=String(pattern||'');
if(p.length>128)throw new Error('pattern ยาวเกิน 128 ตัวอักษร — แบ่งคำค้นให้สั้นลง');
var escaped=false,inClass=false,quantifiers=0,previous='';
for(var i=0;i<p.length;i++){
var ch=p.charAt(i);
if(escaped){if(/[1-9]/.test(ch))throw new Error('ไม่อนุญาต backreference ใน gh_grep');escaped=false;previous='escaped';continue;}
if(ch==='\\'){escaped=true;previous=ch;continue;}
if(ch==='['&&!inClass){inClass=true;previous=ch;continue;}
if(ch===']'&&inClass){inClass=false;previous=ch;continue;}
if(inClass){previous=ch;continue;}
if(ch==='('||ch===')'||ch==='{'||ch==='}')throw new Error('gh_grep รองรับ regex แบบแบนเท่านั้น — ไม่อนุญาตกลุ่มหรือ quantifier แบบช่วง');
if(ch==='*'||ch==='+'||ch==='?'){
quantifiers++;
if(quantifiers>1)throw new Error('gh_grep จำกัด quantifier ไว้ไม่เกิน 1 ตัวต่อ pattern เพื่อป้องกัน regex ใช้เวลามากเกินไป');
if(previous==='.')throw new Error('ไม่อนุญาต wildcard ที่ทำซ้ำ (.* หรือ .+) ใน gh_grep');
}
previous=ch;
}
if(escaped||inClass)throw new Error('pattern มี escape หรือ character class ที่ปิดไม่ครบ');
try{return new RegExp(p,flags);}catch(e){return new RegExp(esc(p),flags);}
}
function clip(s,n){s=String(s);return s.length>n?s.slice(0,n)+'…':s;}
function lineAt(t,i){var n=1;for(var k=0;k<i&&k<t.length;k++)if(t.charCodeAt(k)===10)n++;return n;}
function occ(t,f){var r=[],i=0;while((i=t.indexOf(f,i))!==-1){r.push(i);i+=f.length;if(r.length>500)break;}return r;}
async function mapLimit(items,n,fn){var out=new Array(items.length),i=0;async function w(){while(i<items.length){var k=i++;out[k]=await fn(items[k],k);}}var ws=[];for(var k=0;k<Math.min(n,items.length);k++)ws.push(w());await Promise.all(ws);return out;}
async function errText(res){
var message=res.statusText||'GitHub API error',j=null;
try{j=await res.json();if(j&&j.message)message=String(j.message);}catch(e){}
var remaining=res.headers&&res.headers.get('x-ratelimit-remaining'),reset=res.headers&&res.headers.get('x-ratelimit-reset');
if(res.status===401)return 'GitHub ปฏิเสธการยืนยันตัวตน (401): Token อาจหมดอายุหรือไม่ถูกต้อง — ตรวจการตั้งค่า Token โดยไม่เปิดเผยค่า Token';
if(res.status===403&&(remaining==='0'||/rate limit/i.test(message)))return 'GitHub Rate Limit เต็ม (403).'+(reset?' สามารถลองใหม่หลังเวลา Unix '+reset+'.':' รอสักครู่แล้วลองใหม่.')+' '+message;
if(res.status===403)return 'GitHub ปฏิเสธสิทธิ์ (403): ตรวจสิทธิ์ของ Token และการเข้าถึง Repository — '+message;
if(res.status===404)return 'GitHub ไม่พบ Repository, Branch, ไฟล์ หรือ Object ที่ร้องขอ (404); ตรวจ owner/repo/branch/path และสิทธิ์การมองเห็น — '+message;
if(res.status===429)return 'GitHub จำกัดคำขอชั่วคราว (429); รอสักครู่แล้วลองใหม่ — '+message;
return res.status+' '+message;
}
async function api(method,path,body,accept,configOverride){
var nativeHost=!!window.NINO_NATIVE;
if(nativeHost&&(!window.ninoNative||typeof window.ninoNative.bridgeLevel!=='number'))throw new Error('Android Native Bridge กำลังเริ่มระบบตู้นิรภัย — กรุณาลองอ่าน Repository อีกครั้ง');
if(nativeHost&&window.ninoNative.bridgeLevel>=9&&!nativeVaultReady())throw new Error('Android Native Vault ของ Bridge API 9 ยังไม่พร้อมหรือไม่สมบูรณ์ — ปฏิเสธการส่ง Token ผ่าน JavaScript และยกเลิกคำขอ');
var live=cfg(),scope=function(x){return JSON.stringify([x.owner,x.repo,x.branch]);},scopeAtStart=scope(live),c=configOverride||live;
if(scope(c)!==scopeAtStart)throw new Error('GitHub Config/Repository/Branch เปลี่ยนก่อนส่งคำขอ — กรุณาอ่านใหม่');
if(!nativeHost||window.ninoNative.bridgeLevel>=9)c=await secureToken(c);
if(scope(cfg())!==scopeAtStart)throw new Error('GitHub Config/Repository/Branch เปลี่ยนระหว่างเตรียม Token — ยกเลิกคำขอเก่า');
if(!c.owner||!c.repo||!c.token)throw new Error('ยังไม่ได้ตั้งค่า GitHub — กดปุ่ม ใส่ owner/repo/token');
var url=API+'/repos/'+encodeURIComponent(c.owner)+'/'+encodeURIComponent(c.repo)+path,res;
var vaulted=c.token===TOKEN_PH;
if(vaulted&&!nativeVaultReady())throw new Error('GitHub Token อยู่ในตู้นิรภัยของ Android แต่ Native Bridge ยังไม่พร้อม — เปิดแอปใหม่แล้วลองอีกครั้ง');
for(var i=0;i<2;i++){
var h={'Accept':accept||'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
if(body)h['Content-Type']='application/json';
if(!vaulted)h['Authorization']='Bearer '+c.token;
try{
var opts={method:method,headers:h,body:body?JSON.stringify(body):undefined,cache:'no-store'};
res=vaulted?await window.ninoFetch(url,Object.assign(opts,{authVault:TOKEN_VAULT})):await fetch(url,opts);
}catch(e){
var detail=String(e&&e.message||e||'network error');
if((method==='GET'||method==='HEAD')&&i===0){await sleep(700);continue;}
if(method==='GET'||method==='HEAD')throw new Error('เชื่อมต่อ GitHub ไม่สำเร็จหลังลองใหม่: '+detail+' — ตรวจเครือข่ายแล้วลองอ่านอีกครั้ง');
throw new Error('การเชื่อมต่อขาดระหว่างส่งคำขอ '+method+' ไป GitHub; ยังยืนยันผลจากเซิร์ฟเวอร์ไม่ได้ ห้ามส่งซ้ำทันทีจนกว่าจะตรวจสถานะปลายทาง: '+detail);
}
var rem=res.headers&&res.headers.get?res.headers.get('x-ratelimit-remaining'):null;
if(rem!==null&&rem!==undefined)S.rate=+rem;
if(res.status>=500&&i===0&&(method==='GET'||method==='HEAD')){await sleep(700);continue;}
break;
}
return res;
}
function stageStorageKey(c){c=c||cfg();return SKEY+':'+c.owner+'/'+c.repo+'@'+c.branch;}
function treeScopeKey(c){c=c||cfg();return c.owner+'/'+c.repo+'@'+c.branch;}
function syncStageScope(){
var key=stageStorageKey();
if(S.stageKey===key)return;
if(S.stageKey){try{localStorage.setItem(S.stageKey,JSON.stringify(S.staged));}catch(e){throw new Error('บันทึก Staging ของ Repository เดิมไม่สำเร็จ — ยังคงข้อมูลเดิมไว้: '+e.message);}}
var raw=null,legacy=null;
try{raw=localStorage.getItem(key);}catch(e){throw new Error('อ่าน Staging ของ Repository นี้ไม่สำเร็จ: '+e.message);}
if(raw===null&&!S.stageKey){
try{legacy=localStorage.getItem(SKEY);}catch(e){throw new Error('ตรวจข้อมูล Staging รุ่นเก่าไม่สำเร็จ: '+e.message);}
if(legacy!==null){
try{localStorage.setItem(key,legacy);}catch(e){throw new Error('ย้ายข้อมูล Staging รุ่นเก่าไม่สำเร็จ — เก็บข้อมูลต้นฉบับไว้: '+e.message);}
raw=legacy;
try{localStorage.removeItem(SKEY);}catch(e){}
}
}
var j={};
if(raw!==null){try{j=JSON.parse(raw);}catch(e){throw new Error('ข้อมูล Staging ของ '+key+' เสียหาย — ไม่เขียนทับหรือลบทิ้ง: '+e.message);}}
if(!j||typeof j!=='object'||Array.isArray(j))throw new Error('รูปแบบข้อมูล Staging ของ '+key+' ไม่ถูกต้อง — เก็บข้อมูลต้นฉบับไว้');
S.staged=j;
S.stageKey=key;
}
function save(){if(!S.stageKey||S.stageKey!==stageStorageKey())throw new Error('Repository/Branch เปลี่ยนก่อนบันทึก Staging');try{localStorage.setItem(S.stageKey,JSON.stringify(S.staged));}catch(e){throw new Error('บันทึก Staging ไม่สำเร็จ — เก็บข้อมูลเดิมไว้: '+e.message);}}
function restore(){S.stageKey='';syncStageScope();}
async function loadTree(force){
var c=cfg(),key=treeScopeKey(c),configStamp=JSON.stringify(c);
if(force||S.treeKey!==key){
S.tree=null;S.treeAt=0;S.treeCommitSha='';S.scopes={};S.blobs={};S.treeKey=key;
}
/* ตรวจ Branch HEAD ทุกครั้ง; ใช้ cache ได้เมื่อ Commit SHA ตรงกันเท่านั้น */
var epoch=++S.treeEpoch;
var refRes=await api('GET','/commits/'+encPath(c.branch),null,undefined,c);
if(!refRes.ok)throw new Error(await errText(refRes));
if(epoch!==S.treeEpoch||S.treeKey!==key||JSON.stringify(cfg())!==configStamp)throw new Error('GitHub Config หรือคำขอ Tree เปลี่ยนระหว่างตรวจ Branch — กรุณาลองใหม่');
var commit=await refRes.json(),commitSha=String(commit.sha||''),treeSha=String(commit.commit&&commit.commit.tree&&commit.commit.tree.sha||'');
if(!commitSha||!treeSha)throw new Error('GitHub ไม่ส่ง Commit/Tree SHA ที่ถูกต้องสำหรับ Branch นี้');
if(epoch!==S.treeEpoch||S.treeKey!==key||JSON.stringify(cfg())!==configStamp)throw new Error('GitHub Config เปลี่ยนระหว่างแปลผล Branch — กรุณาลองใหม่');
if(!force&&S.tree&&S.treeCommitSha===commitSha){
S.treeAt=Date.now();
return S.tree;
}
var res=await api('GET','/git/trees/'+encodeURIComponent(treeSha)+'?recursive=1',null,undefined,c);
if(!res.ok)throw new Error(await errText(res));
if(epoch!==S.treeEpoch||S.treeKey!==key||JSON.stringify(cfg())!==configStamp)throw new Error('GitHub Config หรือคำขอ Tree เปลี่ยนระหว่างโหลด — กรุณาลองใหม่');
var j=await res.json(),map={};
if(epoch!==S.treeEpoch||S.treeKey!==key||JSON.stringify(cfg())!==configStamp)throw new Error('GitHub Config เปลี่ยนระหว่างแปลผล Tree — กรุณาลองใหม่');
(j.tree||[]).forEach(function(e){if(e.type==='blob')map[e.path]={sha:e.sha,size:e.size||0,mode:e.mode||'100644'};});
S.tree={sha:j.sha,map:map,truncated:!!j.truncated};
S.treeCommitSha=commitSha;
S.scopes={};
S.treeAt=Date.now();
return S.tree;
}
async function loadScopedTree(prefix){
var key=norm(prefix),c=cfg(),configStamp=JSON.stringify(c),root=await loadTree(false),cached=S.scopes[key];
function scopeValid(){return JSON.stringify(cfg())===configStamp&&S.tree===root&&S.treeKey===treeScopeKey(c);}
if(!scopeValid())throw new Error('GitHub Config เปลี่ยนระหว่างเตรียม subtree — กรุณาลองใหม่');
if(cached&&cached.rootSha===root.sha)return cached;
if(cached)delete S.scopes[key];
var parts=key.split('/'),sha=root.sha;
for(var i=0;i<parts.length;i++){
var res=await api('GET','/git/trees/'+encodeURIComponent(sha),null,undefined,c);
if(!scopeValid())throw new Error('GitHub Config เปลี่ยนระหว่างสำรวจ subtree — กรุณาลองใหม่');
if(!res.ok)throw new Error(await errText(res));
var node=await res.json();if(!scopeValid())throw new Error('GitHub Config เปลี่ยนระหว่างแปลผล subtree — กรุณาลองใหม่');var entry=(node.tree||[]).filter(function(e){return e.path===parts[i];})[0];
if(!entry)throw new Error('ไม่พบ path ใน Git tree: '+prefix);
if(entry.type==='blob'){
if(i!==parts.length-1)throw new Error('path ไม่ใช่โฟลเดอร์: '+parts.slice(0,i+1).join('/'));
S.tree.map[key]={sha:entry.sha,size:entry.size||0,mode:entry.mode||'100644'};
S.scopes[key]={added:1,truncated:false,file:true,rootSha:root.sha};
return S.scopes[key];
}
if(entry.type!=='tree')throw new Error('ชนิด path ไม่รองรับ: '+prefix);
sha=entry.sha;
}
var res=await api('GET','/git/trees/'+encodeURIComponent(sha)+'?recursive=1',null,undefined,c);
if(!scopeValid())throw new Error('GitHub Config เปลี่ยนระหว่างโหลด subtree — กรุณาลองใหม่');
if(!res.ok)throw new Error(await errText(res));
var tree=await res.json(),added=0;if(!scopeValid())throw new Error('GitHub Config เปลี่ยนระหว่างแปลผล subtree — กรุณาลองใหม่');
(tree.tree||[]).forEach(function(e){if(e.type==='blob'){S.tree.map[parts.join('/')+'/'+e.path]={sha:e.sha,size:e.size||0,mode:e.mode||'100644'};added++;}});
S.scopes[key]={added:added,truncated:!!tree.truncated,rootSha:root.sha};
return S.scopes[key];
}
async function blob(sha){
if(S.blobs[sha]!==undefined)return S.blobs[sha];
var res=await api('GET','/git/blobs/'+sha,null,'application/vnd.github.raw+json');
if(!res.ok)throw new Error(await errText(res));
var t=await res.text();
if(Object.keys(S.blobs).length>150)S.blobs={};
S.blobs[sha]=t;
return t;
}
async function getText(p){
var s=S.staged[p];
if(s)return s.del?null:s.text;
var t=await loadTree(false),e=t.map[p];
if(!e)return null;
if(BIN.test(p))throw new Error('ไฟล์ไบนารี อ่านไม่ได้: '+p);
if(e.size>LIM.fileMax)throw new Error('ไฟล์ใหญ่เกิน '+LIM.fileMax+' bytes: '+p+' — ใช้ gh_grep ช่วย');
var text=await blob(e.sha);
if(S.tree!==t||S.treeKey!==treeScopeKey(cfg()))throw new Error('Repository/Branch เปลี่ยนระหว่างอ่าน Blob — กรุณาอ่านไฟล์ใหม่');
return text.replace(/\r\n/g,'\n');
}
function crlfOf(p){var s=S.staged[p];if(s)return !!s.crlf;var e=S.tree&&S.tree.map[p];return !!(e&&S.blobs[e.sha]&&/\r\n/.test(S.blobs[e.sha]));}
function rev(p){return S.staged[p]?S.staged[p].rev:0;}
function stageStamp(){return JSON.stringify(Object.keys(S.staged).sort().map(function(p){var x=S.staged[p];return[p,x.rev,!!x.del,x.text.length];}));}
function put(p,text,base,baseSha,crlf,del){
var c=S.staged[p],next={text:text,base:c?c.base:base,baseSha:c?c.baseSha:baseSha,crlf:c?c.crlf:!!crlf,rev:(c?c.rev:0)+1,del:!!del};
S.staged[p]=next;try{save();}catch(e){if(c)S.staged[p]=c;else delete S.staged[p];throw e;}
}
function allPaths(){var m={};if(S.tree)Object.keys(S.tree.map).forEach(function(k){m[k]=1;});Object.keys(S.staged).forEach(function(k){if(S.staged[k].del)delete m[k];else m[k]=1;});return Object.keys(m).sort();}
function sizeOf(p){var s=S.staged[p];if(s&&!s.del)return s.text.length;var e=S.tree&&S.tree.map[p];return e?e.size:0;}
function span(a,b){var i=0,n=Math.min(a.length,b.length);while(i<n&&a[i]===b[i])i++;var j=0;while(j<n-i&&a[a.length-1-j]===b[b.length-1-j])j++;return{i:i,ja:a.length-j,jb:b.length-j};}
function numRange(ls,s,e,cap){var o=[];for(var i=s;i<=e;i++)o.push(i+': '+clip(ls[i-1],cap||200));return o;}
function windowTxt(ls,s,e){var n=e-s+1;if(n<=40)return numRange(ls,s,e).join('\n');return numRange(ls,s,s+19).concat(['…(ข้าม '+(n-35)+' บรรทัด)'],numRange(ls,e-14,e)).join('\n');}
function tidy(str,ext,raw){
if(raw||typeof str!=='string')return{t:str,n:0};
var js=/^(js|mjs|cjs|ts|jsx|tsx|html|htm)$/.test(ext),css=ext==='css';
if(!js&&!css)return{t:str,n:0};
var out=[],n=0,blk=false,ls=str.split('\n');
ls.forEach(function(l){
var s=l.trim();
if(blk){n++;if(s.indexOf('*/')>=0)blk=false;return;}
if(!s&&ls.length>1){n++;return;}
if(js&&/^\/\/(?!#)/.test(s)){n++;return;}
if(/^\/\*(?!!)/.test(s)){if(s.indexOf('*/')<0)blk=true;n++;return;}
if(ext.indexOf('htm')===0&&/^<!--.*-->$/.test(s)){n++;return;}
out.push(l);
});
return{t:out.join('\n'),n:n};
}
function jsErr(t){if(/^\s*(import|export)\s/m.test(t))return null;try{new Function(t);return null;}catch(e){return e.name+': '+e.message;}}
function cssErr(t){var s=t.replace(/\/\*[\s\S]*?\*\//g,'').replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,'');var o=(s.match(/\{/g)||[]).length,c=(s.match(/\}/g)||[]).length;return o===c?null:'วงเล็บปีกกา CSS ไม่สมดุล { '+o+' } '+c;}
function htmlErr(t){var re=/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,m,k=0;while((m=re.exec(t))){k++;if(/\bsrc\s*=/.test(m[1])||/type\s*=\s*["'](?!text\/javascript)/i.test(m[1]))continue;var e=jsErr(m[2]);if(e)return 'inline <script> #'+k+' JavaScript syntax: '+e;}var so=(t.match(/<script\b/gi)||[]).length,sc=(t.match(/<\/script>/gi)||[]).length;return so===sc?null:'<script> ปิดไม่ครบ';}
function iifeRest(t){var m=/^\s*(?:(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)\s*)*(?:['"]use strict['"];?\s*)?(\(\s*function\b)/.exec(t);if(!m)return null;var open=t.indexOf('(',m.index+m[0].length-m[1].length),close=scan(t,open,'(',')');if(close<0)return-1;return t.slice(close+1).replace(/^\s*(\(\s*\))?\s*;?/,'').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,'').trim().length;}
function dupNames(t){var re=declRe(''),m,c={},d=0;while((m=re.exec(t))){var n=m[2]||m[3]||m[4];c[n]=(c[n]||0)+1;if(c[n]===2)d++;}return d;}
function integrity(p,oldT,newT){if(!/\.(js|mjs)$/.test(p))return null;var a=iifeRest(oldT||''),b=iifeRest(newT);if(b===-1&&a!==-1)return'IIFE ปิดไม่ครบ';if(b>0&&!(a>0))return'มีโค้ด '+b+' ตัวอักษรอยู่นอก IIFE — ต้องแทรกก่อนบรรทัดปิด })(); เท่านั้น';if(dupNames(newT)>dupNames(oldT||''))return'ประกาศชื่อ function/const ซ้ำเพิ่ม — ใช้ op block แทนที่ของเดิม ห้ามตั้งชื่อใหม่ซ้ำ';return null;}
function askUser(msg){try{return H.userConfirm?!!H.userConfirm(msg):(typeof confirm==='function'?confirm(msg):false);}catch(e){return false;}}
function check(p,t){
var ext=extOf(p);
if(ext==='json'){try{JSON.parse(t);}catch(e){return e.message;}return null;}
if(/^(js|mjs|cjs)$/.test(ext))return jsErr(t);
if(ext==='css')return cssErr(t);
if(ext==='html'||ext==='htm')return htmlErr(t);
return null;
}
function skipStr(t,i){var q=t[i],n=t.length;i++;while(i<n){var c=t[i];if(c==='\\'){i+=2;continue;}if(q==='`'&&c==='$'&&t[i+1]==='{'){var e=scan(t,i+1,'{','}');if(e<0)return n;i=e+1;continue;}if(c===q)return i+1;if(q!=='`'&&c==='\n')return i;i++;}return n;}
function scan(t,i,o,c){
var d=0,n=t.length,prev='';
while(i<n){
var ch=t[i];
if(ch==='\''||ch==='"'||ch==='`'){i=skipStr(t,i);prev='s';continue;}
if(ch==='/'){
var nx=t[i+1];
if(nx==='/'){while(i<n&&t[i]!=='\n')i++;continue;}
if(nx==='*'){var e=t.indexOf('*/',i+2);i=e<0?n:e+2;continue;}
if(prev===''||'(,=:[!&|?{};+-*%<>~^'.indexOf(prev)>=0){
i++;var cls=false;
while(i<n){var r=t[i];if(r==='\\'){i+=2;continue;}if(r==='\n')break;if(r==='[')cls=true;else if(r===']')cls=false;else if(r==='/'&&!cls){i++;break;}i++;}
while(i<n&&/[a-z]/i.test(t[i]))i++;
prev='s';continue;
}
}
if(ch===o)d++;
else if(ch===c){d--;if(d===0)return i;}
if(/[\w$]/.test(ch))prev='a';else if(!/\s/.test(ch))prev=ch;
i++;
}
return -1;
}
function maskCode(t){
var a=t.split(''),n=t.length,i=0,prev='';
function hide(x,y){for(var z=x;z<y&&z<n;z++){var cc=t.charCodeAt(z);if(cc!==10&&cc!==13)a[z]=' ';}}
while(i<n){
var ch=t[i],nx=t[i+1],code=t.charCodeAt(i);
if(ch==="'"||ch==='"'||code===96){var e=skipStr(t,i);hide(i,e);i=e;prev='s';continue;}
if(ch==='/'){
if(nx==='/'){var e2=i+2;while(e2<n&&t.charCodeAt(e2)!==10)e2++;hide(i,e2);i=e2;continue;}
if(nx==='*'){var e3=t.indexOf('*/',i+2);e3=e3<0?n:e3+2;hide(i,e3);i=e3;continue;}
if(prev===''||'(,=:[!&|?{};+-*%<>~^'.indexOf(prev)>=0){
var e4=i+1,cls=false,closed=false;
while(e4<n){var rc=t[e4];if(rc.charCodeAt(0)===92){e4+=2;continue;}if(rc.charCodeAt(0)===10)break;if(rc==='[')cls=true;else if(rc===']')cls=false;else if(rc==='/'&&!cls){e4++;closed=true;break;}e4++;}
if(closed){while(e4<n&&/[a-z]/i.test(t[e4]))e4++;hide(i,e4);i=e4;prev='s';continue;}
}
}
if(/[A-Za-z0-9_$]/.test(ch))prev='a';else if(ch!==' '&&code!==9&&code!==10&&code!==13)prev=ch;
i++;
}
return a.join('');
}
function declEnd(t,k,kind){
var p=k,open=-1,q;
if(kind==='class'){open=t.indexOf('{',k);}
else if(kind==='function'){var pe=scan(t,t.indexOf('(',k-1),'(',')');if(pe<0)return null;open=t.indexOf('{',pe);}
else{
while(/\s/.test(t[p]))p++;
if(t.startsWith('async',p)&&/\s|\(/.test(t[p+5]))p+=5;
while(/\s/.test(t[p]))p++;
if(t.startsWith('function',p)){var pe2=scan(t,t.indexOf('(',p),'(',')');if(pe2<0)return null;open=t.indexOf('{',pe2);}
else if(t[p]==='('){var pe3=scan(t,p,'(',')');if(pe3<0)return null;q=pe3+1;while(/\s/.test(t[q]))q++;if(t.substr(q,2)!=='=>')return null;q+=2;while(/\s/.test(t[q]))q++;if(t[q]!=='{')return null;open=q;}
else if(t[p]==='{'||t[p]==='[')open=p;
else{var am=/^[\w$]+\s*=>\s*/.exec(t.slice(p,p+80));if(!am||t[p+am[0].length]!=='{')return null;open=p+am[0].length;}
}
if(open<0)return null;
var cl=scan(t,open,t[open]==='['?'[':'{',t[open]==='['?']':'}');
if(cl<0)return null;
var end=cl+1;
if(t[end]===';')end++;
return{open:open,end:end};
}
function declRe(ind){return new RegExp('^'+ind+'((?:async\\s+)?function\\s*\\*?\\s+([\\w$]+)\\s*\\(|class\\s+([\\w$]+)\\b|(?:const|let|var)\\s+([\\w$]+)\\s*=)','gm');}
function declKind(g){return /function/.test(g)?'function':/^class/.test(g)?'class':'const';}
function findBlock(t,name){
var nm=String(name||'').replace(/[^\w$]/g,'');
if(!nm)return null;
var inds=['','[ \\t]{1,8}'];
for(var q=0;q<inds.length;q++){
var masked=maskCode(t),re=declRe(inds[q]),m;
while((m=re.exec(masked))){
if((m[2]||m[3]||m[4])!==nm)continue;
var st=m.index+m[0].length-m[1].length,k=st+m[1].length,d=declEnd(t,k,declKind(m[1]));
if(d)return{start:st,end:d.end};
}
}
return null;
}
function jsSymbols(t,ind){
ind=ind||'';
var masked=maskCode(t),re=declRe(ind),m,o=[],cnt={},line=1,last=0;
while((m=re.exec(masked))){
var nm=m[2]||m[3]||m[4],st=m.index+m[0].length-m[1].length,k=st+m[1].length;
for(;last<st;last++)if(t.charCodeAt(last)===10)line++;
var d=declEnd(t,k,declKind(m[1]));
cnt[nm]=(cnt[nm]||0)+1;
o.push({line:line,kind:declKind(m[1]),name:nm,size:d?d.end-st:0});
}
if(o.length<3&&!ind)return jsSymbols(t,'[ \\t]{0,8}');
return o.map(function(s){return 'L'+s.line+' '+s.kind+' '+s.name+(s.size?' ('+s.size+'c)':'')+(cnt[s.name]>1?' DUP':'');});
}
function build(text,ops,ext,raw){
var lines=text.split('\n'),total=lines.length,lo=[],to=[],tn=0;
function T2(s){var r=tidy(s,ext,raw);tn+=r.n;return r.t;}
function err(m){return{err:m};}
for(var i=0;i<ops.length;i++){
var o=ops[i]||{},k=o.op,tag='op#'+(i+1)+' '+k,nl;
if(k==='lines'||k==='delete'){
var s=+o.start,e=+(o.end||o.start);
if(!(s>=1&&e>=s&&e<=total))return err(tag+': ช่วงบรรทัด '+o.start+'-'+(o.end||o.start)+' ไม่ถูกต้อง (ไฟล์มี '+total+' บรรทัด)');
if(k==='delete'||o.text===''||o.text==null)nl=[];
else{var tt=T2(String(o.text));nl=tt===''?[]:tt.split('\n');if(!nl.length&&String(o.text).trim())return err(tag+': เนื้อหาว่างหลังกรองคอมเมนต์/บรรทัดว่าง');}
lo.push({s:s,e:e,n:nl,i:i});
}else if(k==='insert'){
var at=o.after!=null?+o.after:+o.before-1;
if(!(at>=0&&at<=total)||isNaN(at))return err(tag+': ตำแหน่ง insert ไม่ถูกต้อง');
var t2=T2(String(o.text==null?'':o.text));
if(t2==='')return err(tag+': text ว่างหลังกรองคอมเมนต์/บรรทัดว่าง');
lo.push({s:at+1,e:at,n:t2.split('\n'),i:i});
}else if(k==='replace'||k==='block'||k==='append'||k==='prepend')to.push({o:o,tag:tag});
else return err(tag+': op ไม่รู้จัก (ใช้ replace|lines|delete|insert|block|append|prepend)');
}
lo.sort(function(a,b){return a.s-b.s||a.e-b.e||a.i-b.i;});
for(var q=0;q<lo.length-1;q++){var X=lo[q],Y=lo[q+1];if(X.e>=Y.s&&!(X.e<X.s&&Y.e<Y.s))return err('ops เลขบรรทัดซ้อนกัน (op#'+(X.i+1)+' กับ op#'+(Y.i+1)+')');}
for(var j=lo.length-1;j>=0;j--)lines.splice.apply(lines,[lo[j].s-1,Math.max(0,lo[j].e-lo[j].s+1)].concat(lo[j].n));
var out=lines.join('\n');
for(var z=0;z<to.length;z++){
var op=to[z].o,tg=to[z].tag;
if(op.op==='replace'){
var f=String(op.find==null?'':op.find);
if(!f)return err(tg+': find ว่าง');
var pos=occ(out,f);
if(!pos.length)return err(tg+': ไม่พบข้อความ "'+clip(f,60)+'" — ตรวจด้วย gh_read/gh_grep ก่อน');
if(pos.length>1&&!op.all&&!op.occurrence)return err(tg+': พบ '+pos.length+' ที่ (บรรทัด '+pos.slice(0,6).map(function(x){return lineAt(out,x);}).join(',')+') — ระบุ occurrence:N หรือ all:true');
var w=T2(String(op.with==null?'':op.with));
if(w===''&&String(op.with||'').trim())return err(tg+': with ว่างหลังกรองคอมเมนต์');
if(op.all)out=out.split(f).join(w);
else{var at2=pos[(+op.occurrence||1)-1];if(at2===undefined)return err(tg+': occurrence เกินจำนวนที่พบ ('+pos.length+')');out=out.slice(0,at2)+w+out.slice(at2+f.length);}
}else if(op.op==='block'){
var b=findBlock(out,op.name),viaH=false;
if(!b&&H.findTopLevelBlock){b=H.findTopLevelBlock(out,op.name);viaH=true;}
if(!b)return err(tg+': ไม่พบ function/class/const "'+op.name+'" (ต้องอยู่ต้นบรรทัด) — ใช้ gh_outline ตรวจชื่อ หรือใช้ op replace/lines');
var st=b.start;
if(viaH&&out.slice(st-6,st)==='async ')st-=6;
var cd=T2(String(op.code||'')).trim();
if(!cd)return err(tg+': code ว่าง');
out=out.slice(0,st)+cd+out.slice(b.end);
}else if(op.op==='append'){
var ta=T2(String(op.text||''));
if(!ta)return err(tg+': text ว่าง');
var nlA=/\n$/.test(out);
out=out.replace(/\n+$/,'')+'\n'+ta+(nlA?'\n':'');
}else{
var tp=T2(String(op.text||''));
if(!tp)return err(tg+': text ว่าง');
out=tp+'\n'+out;
}
}
return{text:out,tidy:tn};
}
function listing(prefix,depth){
var p=prefix?prefix.replace(/\/+$/,''):'',dirs={},files=[];
allPaths().forEach(function(k){
if(p&&k.indexOf(p+'/')!==0&&k!==p)return;
var rel=p?k.slice(p.length+1):k,parts=rel.split('/');
if(parts.length>depth){var dn=(p?p+'/':'')+parts.slice(0,depth).join('/')+'/';dirs[dn]=(dirs[dn]||0)+1;}
else files.push(k);
});
var o=files.map(function(k){return k+' ('+sizeOf(k)+'B)'+(S.staged[k]?' *':'');});
Object.keys(dirs).forEach(function(d){o.push(d+' ('+dirs[d]+' ไฟล์)');});
return o;
}
function outline(path,t){
var ext=extOf(path),ls=t.split('\n'),o=[];
if(/^(js|mjs|cjs|ts|jsx|tsx)$/.test(ext)){o=jsSymbols(t);}
else if(ext==='html'||ext==='htm'){ls.forEach(function(l,i){var m;if(/<(script|style)\b/i.test(l))o.push('L'+(i+1)+' '+clip(l.trim(),70));else if((m=l.match(/\bid=["']([^"']+)["']/)))o.push('L'+(i+1)+' #'+m[1]);});}
else if(ext==='css'){ls.forEach(function(l,i){if(/^[^\s}\/][^{]*\{/.test(l))o.push('L'+(i+1)+' '+clip(l.split('{')[0].trim(),60));});}
else if(ext==='md'){ls.forEach(function(l,i){if(/^#{1,4}\s/.test(l))o.push('L'+(i+1)+' '+clip(l,70));});}
else if(ext==='json'){ls.forEach(function(l,i){var m=l.match(/^\s{0,2}"([^"]+)"\s*:/);if(m)o.push('L'+(i+1)+' '+m[1]);});}
var n=o.length;
if(n>360)o=o.slice(0,360).concat(['…+'+(n-360)+' รายการ']);
return o;
}
T.gh_tree=async function(a){
var c=cfg(),stamp=JSON.stringify(c),scope=stageStorageKey();
await loadTree(!!a.refresh);
var tree=S.tree,key=S.treeKey;
function valid(){return stamp===JSON.stringify(cfg())&&scope===stageStorageKey()&&tree===S.tree&&key===S.treeKey&&key===treeScopeKey(c);}
if(!valid())return fail('GitHub Config/Repository/Branch เปลี่ยนระหว่างโหลด Tree — กรุณาลองใหม่');
var p=isRoot(a.path)?'':norm(a.path),scopeInfo=null;
if(p&&(tree.truncated||!tree.map[p]))scopeInfo=await loadScopedTree(p);
if(!valid())return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนระหว่างสำรวจ path — กรุณาลองใหม่');
var d=Math.max(1,+a.depth||(p?3:2)),o=listing(p,d),total=allPaths().length;
if(!valid())return fail('GitHub Tree เปลี่ยนระหว่างสร้างรายการ — กรุณาลองใหม่');
if(!o.length)return fail('ไม่พบ path: '+(p||'/'));
var n=o.length;
if(n>200)o=o.slice(0,200).concat(['…+'+(n-200)+' รายการ — ระบุ path']);
var body=o.join('\n'),outputLimit=body.length>LIM.result;
if(outputLimit)body=body.slice(0,LIM.result)+'\n…[OUTPUT_LIMIT รายการถูกตัด; ระบุ path ที่แคบลงเพื่อสำรวจต่อ]';
if(!valid())return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนก่อนส่งรายการ — กรุณาลองใหม่');
return good('['+c.owner+'/'+c.repo+'@'+c.branch+' '+total+' ไฟล์'+(tree.truncated?' (root tree ถูกตัด)':'')+(scopeInfo?' [โหลด subtree '+p+': '+scopeInfo.added+' ไฟล์'+(scopeInfo.truncated?'; TREE_LIMIT subtree ถูกตัด':'')+']':'')+(outputLimit?' — OUTPUT_LIMIT':'')+']\n'+body);
};
T.gh_outline=async function(a){
if(isRoot(a.path))return T.gh_tree({depth:1});
await loadTree(false);
var p=norm(a.path),stamp=JSON.stringify(cfg()),scope=stageStorageKey(),tree=S.tree,key=S.treeKey,t=await getText(p);
if(stamp!==JSON.stringify(cfg())||scope!==stageStorageKey()||tree!==S.tree||key!==S.treeKey)return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนระหว่างสร้าง Outline — กรุณาลองใหม่');
if(t===null)return fail('ไม่พบไฟล์ '+p);
var o=outline(p,t),body=o.length?o.join('\n'):'(ไม่มีโครงสร้างที่ตรวจพบ — ใช้ gh_read/gh_grep)',outputLimit=body.length>LIM.result;
if(outputLimit)body=body.slice(0,LIM.result)+'\n…[OUTPUT_LIMIT โครงสร้างถูกตัด; ระบุช่วงหรือค้นชื่อฟังก์ชันต่อ]';
if(stamp!==JSON.stringify(cfg())||scope!==stageStorageKey()||tree!==S.tree||key!==S.treeKey)return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนก่อนส่ง Outline — กรุณาลองใหม่');
return good('[OUTLINE '+p+' '+t.split('\n').length+' บรรทัด rev='+rev(p)+(outputLimit?' — OUTPUT_LIMIT':'')+']\n'+body);
};
T.gh_read=async function(a){
var p=norm(a.path),configStamp=JSON.stringify(cfg()),scope=stageStorageKey(),startRev=rev(p),startRaw=a.startLine==null?1:Number(a.startLine),endRaw=a.endLine==null?null:Number(a.endLine);
if(!Number.isSafeInteger(startRaw)||startRaw<1)return fail('startLine ต้องเป็นเลขจำนวนเต็มตั้งแต่ 1 ขึ้นไป');
if(endRaw!==null&&(!Number.isSafeInteger(endRaw)||endRaw<startRaw))return fail('endLine ต้องเป็นเลขจำนวนเต็มและไม่น้อยกว่า startLine');
var t=await getText(p);
if(configStamp!==JSON.stringify(cfg())||scope!==stageStorageKey()||S.stageKey!==scope||startRev!==rev(p))return fail('GitHub Config/Repository/Branch หรือไฟล์ Stage เปลี่ยนระหว่างอ่าน — กรุณาอ่านใหม่');
if(t===null)return fail('ไม่พบไฟล์ '+p);
var ls=t.split('\n'),total=ls.length,s=startRaw;
if(s>total)return fail('ช่วงบรรทัดไม่ถูกต้อง (ไฟล์มี '+total+' บรรทัด)');
var e=Math.min(total,s+LIM.win-1,endRaw===null?total:endRaw);
var key=p+'|'+s+'|'+e+'|'+rev(p)+'|'+t.length;
S.turn.seen[key]=(S.turn.seen[key]||0)+1;
if(S.turn.seen[key]>LIM.seen)return fail('อ่านช่วงนี้ซ้ำเกิน '+LIM.seen+' ครั้งแล้ว — ใช้ผลใน [HISTORY] หรือ gh_edit ได้เลย');
var c0=a.startCol==null?0:Number(a.startCol),c1=a.endCol==null?null:Number(a.endCol);
if(!Number.isSafeInteger(c0)||c0<0||(c1!==null&&(!Number.isSafeInteger(c1)||c1<=c0)))return fail('startCol/endCol ต้องเป็นเลขจำนวนเต็มที่ถูกต้อง และ endCol ต้องมากกว่า startCol');
var body=[],chars=0,i,clippedLines=[];
for(i=s;i<=e;i++){
var raw=ls[i-1],seg=c1===null?raw.slice(c0):raw.slice(c0,c1);
var wasClipped=seg.length>LIM.lineCap;
if(wasClipped){var omitted=seg.length-LIM.lineCap;seg=seg.slice(0,LIM.lineCap)+'…[+'+omitted+' chars — ใช้ startCol/endCol หรือ gh_grep]';}
var ln=i+': '+seg;
if(chars+ln.length>LIM.chars&&i>s)break;
body.push(ln);chars+=ln.length+1;
if(wasClipped)clippedLines.push(i);
}
S.turn.read+=chars;
if(S.turn.read>LIM.turnRead)return fail('อ่านต่อเทิร์นเกินขีด ('+LIM.turnRead+' chars) — สรุปงาน commit แล้วค่อยทำต่อในเทิร์นถัดไป');
var last=s+body.length-1,more=last<total,notes=[];
if(more)notes.push('[next: startLine='+(last+1)+']');
else notes.push('[EOF]');
if(clippedLines.length)notes.push('[LINE_CONTENT_TRUNCATED lines='+clippedLines.join(',')+' nextStartCol='+(c0+LIM.lineCap)+': มีอักขระในบรรทัดที่ยังอ่านไม่ครบ; อ่านซ้ำช่วงเดิมด้วย startCol ที่ระบุ]');
return good('[GH '+p+' lines '+s+'-'+last+'/'+total+' rev='+rev(p)+' '+t.length+'B]\n'+body.join('\n')+'\n'+notes.join('\n'));
};
T.gh_grep=async function(a){
var pat=String(a.pattern||'');
if(!pat)return fail('pattern required');
var fl=a.ignoreCase?'i':'',re;
try{re=grepRegex(pat,fl);}catch(e){return fail(String(e&&e.message||e));}
var initialConfig=cfg(),initialStamp=JSON.stringify(initialConfig),initialScope=stageStorageKey();
await loadTree(false);
var pre=a.path?[].concat(a.path).map(function(x){return norm(x).replace(/\/$/,'');}):null,scopeTruncated=false;
if(initialStamp!==JSON.stringify(cfg())||initialScope!==stageStorageKey())return fail('GitHub Config/Repository/Branch เปลี่ยนก่อนเริ่มค้นหา — กรุณาลองใหม่');
var initialTree=S.tree,initialTreeKey=S.treeKey;
if(pre)for(var pi=0;pi<pre.length;pi++){if(S.tree.truncated||!S.tree.map[pre[pi]]){var si=await loadScopedTree(pre[pi]);if(si.truncated)scopeTruncated=true;if(initialStamp!==JSON.stringify(cfg())||initialScope!==stageStorageKey()||initialTree!==S.tree||initialTreeKey!==S.treeKey)return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนระหว่างเตรียมค้นหา — กรุณาลองใหม่');}}
var exts=a.ext?[].concat(a.ext).map(function(x){return String(x).replace(/^\./,'').toLowerCase();}):null,excludedBinary=0,excludedLarge=0;
var paths=allPaths().filter(function(p){
if(pre&&!pre.some(function(x){return p===x||p.indexOf(x+'/')===0;}))return false;
if(exts&&exts.indexOf(extOf(p))<0)return false;
if(BIN.test(p)){excludedBinary++;return false;}
if(sizeOf(p)>LIM.fileMax){excludedLarge++;return false;}
return true;
});
function hot(p){if(S.staged[p])return 1;var e=S.tree.map[p];return e&&S.blobs[e.sha]!==undefined?1:0;}
paths.sort(function(x,y){return hot(y)-hot(x);});
var scan=paths.slice(0,LIM.grepFiles),skipped=paths.length-scan.length;
var rootTree=S.tree,rootKey=treeScopeKey(cfg()),configStamp=JSON.stringify(cfg()),stageSnapshot=stageStamp();
if(initialStamp!==configStamp||initialScope!==stageStorageKey()||initialTree!==rootTree||initialTreeKey!==S.treeKey)return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนก่อนเริ่มสแกน — กรุณาลองใหม่');
/* getText() ตรวจ Branch HEAD และอัปเดต tree epoch ทุกครั้ง จึงต้องอ่านตามลำดับเพื่อไม่ให้คำขอขนานยกเลิกกันเอง */
var scanResults=await mapLimit(scan,1,async function(p){try{var text=await getText(p);return{text:text,error:text===null?'ไม่พบไฟล์ใน tree ที่โหลดไว้ (อาจเป็น tree เก่าหรือสถานะเปลี่ยน)':null};}catch(e){return{text:null,error:String(e&&e.message||e)};}});
if(S.tree!==rootTree||S.treeKey!==rootKey||JSON.stringify(cfg())!==configStamp||stageStamp()!==stageSnapshot)return fail('GitHub Repository/Branch/Config หรือ Staging เปลี่ยนระหว่างค้นหา — ยกเลิกผลลัพธ์ชุดนี้ กรุณาค้นใหม่');
var failed=scanResults.map(function(r,k){return r.text===null?scan[k]+' ('+r.error+')':null;}).filter(Boolean),failedNote=failed.length?' — READ_FAILED '+failed.slice(0,8).join('; ')+(failed.length>8?' และอีก '+(failed.length-8)+' ไฟล์':''):'';
var limitNote=skipped>0?' — SCAN_LIMIT ข้าม '+skipped+' ไฟล์':'';
var fileLimitNote=excludedBinary||excludedLarge?' — FILE_LIMIT ข้ามไบนารี '+excludedBinary+' และไฟล์ใหญ่ '+excludedLarge+' ไฟล์':'';
var treeNote=(S.tree.truncated&&!pre||scopeTruncated)?' — TREE_LIMIT โครงสร้าง Git tree ยังถูกตัด ต้องแบ่ง path ย่อยเพิ่ม':'';
var ctx=Math.max(0,Math.min(3,+a.context||0)),max=Math.max(1,Math.min(60,+a.max||30)),out=[],cnt=0;
function snip(l,idx,len){return l.length<=180?l:'…'+l.slice(Math.max(0,idx-70),idx+len+70)+'…';}
var hitLimit=false;
scan.forEach(function(p,k){
var t=scanResults[k].text;
if(t==null)return;
var ls=t.split('\n');
for(var i=0;i<ls.length;i++){
var m=re.exec(ls[i]);
if(!m)continue;
if(cnt>=max){hitLimit=true;break;}
cnt++;
for(var b=Math.max(0,i-ctx);b<i;b++)out.push(p+':'+(b+1)+'- '+clip(ls[b],160));
out.push(p+':'+(i+1)+': '+snip(ls[i],m.index,m[0].length));
for(var f=i+1;f<=Math.min(ls.length-1,i+ctx);f++)out.push(p+':'+(f+1)+'- '+clip(ls[f],160));
}
});
var txt=out.join('\n'),hitNote=hitLimit?' — HIT_LIMIT มีผลลัพธ์เพิ่มเติม จำกัดที่ '+max+' hits':'',outputLimit=txt.length>LIM.result;
if(outputLimit)txt=txt.slice(0,LIM.result)+'\n…[OUTPUT_LIMIT ผลลัพธ์ถูกตัดที่ '+LIM.result+' ตัวอักษร; แบ่ง path หรือปรับ pattern เพื่ออ่านต่อ]';
if(S.tree!==rootTree||S.treeKey!==rootKey||JSON.stringify(cfg())!==configStamp||stageStamp()!==stageSnapshot)return fail('GitHub Repository/Branch/Config หรือ Staging เปลี่ยนก่อนส่งผลค้นหา — กรุณาค้นใหม่');
S.turn.read+=txt.length;
return good('[grep /'+pat+'/ hits='+cnt+' ไฟล์ที่ค้น '+scan.length+'/'+paths.length+failedNote+limitNote+fileLimitNote+treeNote+hitNote+(outputLimit?' — OUTPUT_LIMIT':'')+']\n'+(txt||'(ไม่พบ)'));
};
async function guardPath(p,operation,approve){
var clean=norm(p),scope=stageStorageKey(),stamp=JSON.stringify(cfg()),tree=await loadTree(false);
if(scope!==stageStorageKey()||S.stageKey!==scope||JSON.stringify(cfg())!==stamp||tree!==S.tree)throw new Error('Repository/Branch เปลี่ยนระหว่างตรวจ File Guardrails — ยกเลิก '+operation);
var entry=tree.map['tools/file-guardrails.json'];
if(!entry)throw new Error('ไม่พบ committed tools/file-guardrails.json — ปฏิเสธ '+operation+' แบบ fail-closed');
var raw=await blob(entry.sha);
if(scope!==stageStorageKey()||S.stageKey!==scope||JSON.stringify(cfg())!==stamp||tree!==S.tree)throw new Error('Repository/Branch หรือ Guardrails เปลี่ยนระหว่างตรวจ — ยกเลิก '+operation);
var policy;
try{policy=JSON.parse(raw);}catch(e){throw new Error('File Guardrails JSON เสียหาย — ปฏิเสธ '+operation);}
var groups=['protected_paths','immutable_paths','critical_paths','generated_paths'];
var ruleKeys=['protected','immutable','critical','generated','unknown'];if(!policy||policy.schema_version!==1||policy.default!=='review-required'||!policy.principles||policy.principles.fail_closed!==true||policy.principles.never_auto_approve!==true||policy.principles.preserve_existing_behavior!==true||policy.principles.unknown_paths_require_review!==true||policy.principles.generated_files_are_not_hand_edited!==true||groups.some(function(k){return !Array.isArray(policy[k]);})||!policy.protected_paths.includes('android/signing/')||!policy.immutable_paths.includes('house/CAPABILITIES-LOCKED.md')||!policy.review_rules||ruleKeys.some(function(k){return typeof policy.review_rules[k]!=='string';}))throw new Error('File Guardrails policy ไม่ครบหรืออ่อนกว่าข้อบังคับ — ปฏิเสธ '+operation);
function matches(rule){return rule.endsWith('/')?clean.indexOf(rule)===0:clean===rule;}
var kind='unknown';
for(var i=0;i<groups.length;i++){if(policy[groups[i]].some(matches)){kind=['protected','immutable','critical','generated'][i];break;}}
if(kind==='protected'&&!PROT.test(clean))throw new Error('Protected policy ไม่ตรงกับ PROT เดิม — ปฏิเสธ '+operation);
if(kind==='immutable')throw new Error('ไฟล์ immutable ห้ามแก้ไข: '+clean);
if(kind==='generated')throw new Error('ไฟล์ generated ห้ามแก้ด้วย GitHub Agent; ให้ใช้ generator หลัง source integration: '+clean);
if(approve&&(kind==='critical'||kind==='unknown')){
var label=kind==='critical'?'ไฟล์สำคัญ':'ไฟล์ไม่รู้จัก';
if(!askUser('File Guardrails: '+label+' '+clean+' ('+operation+') ต้องการดำเนินการต่อหรือไม่?'))throw new Error('ไม่ได้รับการยืนยันสำหรับ '+clean+' — ไม่มีการเขียนไฟล์');
}
return kind;
}
async function guardStagePath(p,operation){return guardPath(p,operation,true);}
T.gh_edit=async function(a){
var p=norm(a.path),ops=a.ops,scope=stageStorageKey(),startRev=rev(p);
 await guardStagePath(p,'stage edit');
if(!Array.isArray(ops)||!ops.length)return fail('ops ว่าง');
if(ops.length>40)return fail('ops เกิน 40 รายการ แยกเป็นหลายคำสั่ง');
var cur=await getText(p);
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างเตรียมแก้ไฟล์ — กรุณาอ่านใหม่');
if(rev(p)!==startRev)return fail('ไฟล์ '+p+' ถูก Stage เปลี่ยนระหว่างอ่าน — กรุณาอ่านใหม่แล้วลองอีกครั้ง');
if(cur===null)return fail('ไม่พบไฟล์ '+p+' (ไฟล์ใหม่ใช้ gh_create)');
if(a.rev!=null&&+a.rev!==rev(p))return fail('rev ไม่ตรง (ปัจจุบัน rev='+rev(p)+') — gh_read ช่วงที่เกี่ยวข้องใหม่');
var r=build(cur,ops,extOf(p),!!a.raw);
if(r.err)return fail(r.err);
if(r.text===cur)return fail('ไม่มีการเปลี่ยนแปลง');
if(!a.allowShrink&&cur.length>500&&r.text.length<cur.length*LIM.keep)return fail('ลบเกินครึ่งไฟล์ — ยืนยันด้วย allowShrink:true');
var ve=check(p,r.text);
if(ve&&!check(p,cur))return fail('ไวยากรณ์ผิด ไม่ได้ stage: '+ve);
var ie=integrity(p,cur,r.text);
if(ie)return fail('โครงสร้างผิด ไม่ได้ stage: '+ie);
var e0=S.tree&&S.tree.map[p];
put(p,r.text,cur,e0?e0.sha:null,crlfOf(p));
var A=cur.split('\n'),B=r.text.split('\n'),d=span(A,B),s=Math.max(1,d.i),e=Math.min(B.length,Math.max(d.jb+2,s));
var dl=r.text.length-cur.length;
return good('OK '+p+' rev='+rev(p)+' Δ'+(dl>=0?'+':'')+dl+' chars '+A.length+'→'+B.length+' บรรทัด (stage แล้ว ยังไม่ commit)'+(r.tidy?' tidy-'+r.tidy+' บรรทัด':'')+'\n'+windowTxt(B,s,e));
};
T.gh_create=async function(a){
var p=norm(a.path),c=String(a.content==null?'':a.content),scope=stageStorageKey(),startRev=rev(p);
 await guardStagePath(p,'stage create');
if(!c)return fail('content ว่าง');
if(c.length>LIM.createMax)return fail('content ใหญ่เกิน '+LIM.createMax+' chars แยกสร้างเป็นหลายไฟล์/ใช้ gh_edit append');
var ex=await getText(p);
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างเตรียมสร้างไฟล์ — กรุณาลองใหม่');
if(rev(p)!==startRev)return fail('ไฟล์ '+p+' ถูก Stage เปลี่ยนระหว่างตรวจ — กรุณาอ่านใหม่แล้วลองอีกครั้ง');
if(ex!==null){
if(!a.overwrite)return fail('ไฟล์มีอยู่แล้ว — ใช้ gh_edit');
if(ex.length>2000&&!a.force)return fail('ห้ามเขียนทับทั้งไฟล์ใหญ่ — ใช้ gh_edit เฉพาะจุด');
}
var t=tidy(c,extOf(p),!!a.raw).t,ve=check(p,t);
if(ve)return fail('ไวยากรณ์ผิด ไม่ได้ stage: '+ve);
var ie=integrity(p,ex||'',t);
if(ie)return fail('โครงสร้างผิด ไม่ได้ stage: '+ie);
var e0=S.tree&&S.tree.map[p];
put(p,t,ex,e0?e0.sha:null,false);
return good('OK '+(ex===null?'สร้าง ':'เขียนทับ ')+p+' '+t.split('\n').length+' บรรทัด '+t.length+' chars rev='+rev(p)+' (stage แล้ว)');
};
T.gh_mkdir=async function(a){
var dir=norm(a.path).replace(/\/+$/,'');
if(!dir)return fail('path required');
var marker=dir+'/.gitkeep',r=await T.gh_create({path:marker,content:'\n'});
if(!r.ok)return r;
return good('OK สร้างโฟลเดอร์ '+dir+' (stage '+marker+')');
};
T.gh_delete=async function(a){
var p=norm(a.path),scope=stageStorageKey(),startRev=rev(p),ex=await getText(p);
 await guardStagePath(p,'stage delete');
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างเตรียมลบไฟล์ — กรุณาลองใหม่');
if(rev(p)!==startRev)return fail('ไฟล์ '+p+' ถูก Stage เปลี่ยนระหว่างอ่าน — กรุณาอ่านใหม่แล้วลองอีกครั้ง');
if(ex===null)return fail('ไม่พบไฟล์ '+p);
var s=S.staged[p];
if(s&&s.baseSha==null){delete S.staged[p];try{save();}catch(e){S.staged[p]=s;throw e;}return good('ยกเลิกไฟล์ใหม่ที่ stage ไว้ '+p);}
var e0=S.tree&&S.tree.map[p];
put(p,'',ex,e0?e0.sha:null,crlfOf(p),true);
return good('OK ลบ '+p+' (stage แล้ว)');
};
T.gh_move=async function(a){
var f=norm(a.from),t=norm(a.to),scope=stageStorageKey(),fromRev=rev(f),toRev=rev(t),src=await getText(f);
 await guardStagePath(f,'stage move source');
 await guardStagePath(t,'stage move destination');
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างเตรียมย้ายไฟล์ — กรุณาลองใหม่');
if(rev(f)!==fromRev||rev(t)!==toRev)return fail('ไฟล์ต้นทางหรือปลายทางถูก Stage เปลี่ยนระหว่างเตรียมย้าย — กรุณาอ่านใหม่');
if(f===t)return fail('ต้นทางและปลายทางเป็นไฟล์เดียวกัน');
if(src===null)return fail('ไม่พบไฟล์ '+f);
var dst=await getText(t);
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างตรวจปลายทาง — กรุณาลองใหม่');
if(rev(f)!==fromRev||rev(t)!==toRev)return fail('ไฟล์ต้นทางหรือปลายทางถูก Stage เปลี่ยนระหว่างตรวจ — กรุณาอ่านใหม่');
if(dst!==null)return fail('ปลายทางมีอยู่แล้ว '+t);
var oldFrom=S.staged[f],oldTo=S.staged[t],treeFrom=S.tree&&S.tree.map[f],cr=crlfOf(f);
if(oldFrom&&oldFrom.baseSha==null)delete S.staged[f];
else S.staged[f]={text:'',base:oldFrom?oldFrom.base:src,baseSha:oldFrom?oldFrom.baseSha:(treeFrom?treeFrom.sha:null),crlf:oldFrom?oldFrom.crlf:cr,rev:fromRev+1,del:true};
S.staged[t]={text:src,base:oldTo?oldTo.base:null,baseSha:oldTo?oldTo.baseSha:null,crlf:oldTo?oldTo.crlf:cr,rev:toRev+1,del:false};
try{save();}catch(e){if(oldFrom)S.staged[f]=oldFrom;else delete S.staged[f];if(oldTo)S.staged[t]=oldTo;else delete S.staged[t];throw e;}
return good('OK ย้าย '+f+' → '+t+' (stage แบบ atomic แล้ว)');
};
function diffOf(p){
var s=S.staged[p];
if(s.del)return '--- '+p+' (ลบ '+(s.base?s.base.split('\n').length:0)+' บรรทัด)';
if(s.base==null)return '+++ '+p+' (ไฟล์ใหม่ '+s.text.split('\n').length+' บรรทัด)';
var A=s.base.split('\n'),B=s.text.split('\n'),d=span(A,B),o=['@@ '+p+' -'+(d.i+1)+','+(d.ja-d.i)+' +'+(d.i+1)+','+(d.jb-d.i)+' @@'];
var rm=A.slice(d.i,d.ja),ad=B.slice(d.i,d.jb);
rm.slice(0,30).forEach(function(l,k){o.push('-'+(d.i+1+k)+': '+clip(l,160));});
if(rm.length>30)o.push('…-'+(rm.length-30)+' บรรทัด');
ad.slice(0,30).forEach(function(l,k){o.push('+'+(d.i+1+k)+': '+clip(l,160));});
if(ad.length>30)o.push('…+'+(ad.length-30)+' บรรทัด');
return o.join('\n');
}
T.gh_diff=async function(a){
var ps=a.path?[norm(a.path)]:Object.keys(S.staged);
ps=ps.filter(function(p){return S.staged[p];});
if(!ps.length)return good('(ไม่มีไฟล์ staged)');
return good(ps.map(diffOf).join('\n'));
};
T.gh_status=async function(){
var c=cfg(),ps=Object.keys(S.staged),o=[c.owner+'/'+c.repo+'@'+c.branch+' rate='+(S.rate===null?'?':S.rate)+' อ่านเทิร์นนี้='+S.turn.read+'/'+LIM.turnRead];
ps.forEach(function(p){var s=S.staged[p];o.push((s.del?'D ':s.base==null?'A ':'M ')+p+' rev='+s.rev+' '+(s.del?0:s.text.length)+'B');});
if(!ps.length)o.push('(ไม่มีไฟล์ staged)');
return good(o.join('\n'));
};
T.gh_discard=async function(a){
if(a.path){var p=norm(a.path),prev=S.staged[p];if(!prev)return fail('ไม่ได้ stage '+p);delete S.staged[p];try{save();}catch(e){S.staged[p]=prev;throw e;}return good('ยกเลิก '+p);}
var old=S.staged,n=Object.keys(old).length;S.staged={};try{save();}catch(e){S.staged=old;throw e;}return good('ยกเลิกทั้งหมด '+n+' ไฟล์');
};
/* เวอร์ชันคงที่ 1.0.0: ไม่ bump อัตโนมัติทุก commit (กติกาของเจ้าของ) */
var AUTO_BUMP=false;
async function bumpVersion(msg){
var p='version.js',cur=await getText(p);
if(cur===null)return null;
var re=/NINO_VERSION='(\d+)\.(\d+)\.(\d+)'/,m=re.exec(cur);
if(!m)return null;
var st=S.staged[p];
if(st&&st.base!=null){var b=re.exec(st.base);if(b&&b[0]!==m[0])return{from:b[1]+'.'+b[2]+'.'+b[3],to:m[1]+'.'+m[2]+'.'+m[3],auto:false};}
var feat=/^(feat|feature)/i.test(msg),n=[+m[1],feat?+m[2]+1:+m[2],feat?0:+m[3]+1].join('.');
var d=new Date(),y=d.getFullYear(),mo=('0'+(d.getMonth()+1)).slice(-2),da=('0'+d.getDate()).slice(-2);
var note=String(msg).split('\n')[0].replace(/['"\\]/g,'').slice(0,120);
var t=cur.replace(re,"NINO_VERSION='"+n+"'").replace(/NINO_BUILD=\d+/,'NINO_BUILD='+y+mo+da);
var head='NINO_CHANGES=[\n',at=t.indexOf(head);
if(at<0)return null;
at+=head.length;
t=t.slice(0,at)+"{v:'"+n+"',d:'"+y+'-'+mo+'-'+da+"',c:'"+note+"'},\n"+t.slice(at);
if(check(p,t))return null;
var e0=S.tree&&S.tree.map[p];
put(p,t,cur,e0?e0.sha:null,crlfOf(p));
return{from:m[1]+'.'+m[2]+'.'+m[3],to:n,auto:true};
}
function workTarget(a,c){
var n=a&&a.branch?String(a.branch).trim():'';
if(!n)return{name:c.branch};
if(!/^nino\/[A-Za-z0-9._\/-]{1,80}$/.test(n)||/\.\.|\/\/|\/$/.test(n))return{error:'branch ต้องขึ้นต้นด้วย nino/ และใช้ได้เฉพาะตัวอักษร ตัวเลข . _ - /'};
return{name:n};
}
T.gh_commit=async function(a){
var c=cfg(),scopeKey=stageStorageKey(c),configStamp=JSON.stringify(c),ps=Object.keys(S.staged),snapshot={};
function commitApi(method,path,body,accept){return api(method,path,body,accept,c);}
ps.forEach(function(p){var x=S.staged[p];snapshot[p]={text:x.text,base:x.base,baseSha:x.baseSha,crlf:x.crlf,rev:x.rev,del:x.del};});
function commitStateValid(){if(JSON.stringify(cfg())!==configStamp||stageStorageKey(cfg())!==scopeKey||S.stageKey!==scopeKey)return false;return Object.keys(snapshot).every(function(p){return S.staged[p]&&S.staged[p].rev===snapshot[p].rev;});}
if(a.paths){var want=[].concat(a.paths).map(norm);ps=ps.filter(function(p){return want.indexOf(p)>=0;});}
if(!ps.length)return fail('ไม่มีไฟล์ staged ให้ commit');
var msg=String(a.message||'').trim();
if(!msg)return fail('message required');
var bump=null;
if(AUTO_BUMP&&!a.noBump&&ps.some(function(p){return RUNTIME.test(p)&&p!=='version.js';})){try{bump=await bumpVersion(msg);}catch(e){bump=null;}if(!commitStateValid())return fail('การตั้งค่า GitHub หรือ Staged Changes เปลี่ยนระหว่างเตรียม version bump — ยกเลิก commit');if(bump&&ps.indexOf('version.js')<0){var vs=S.staged['version.js'];if(vs){snapshot['version.js']={text:vs.text,base:vs.base,baseSha:vs.baseSha,crlf:vs.crlf,rev:vs.rev,del:vs.del};ps.push('version.js');}else bump=null;}}
var bumpSkipped=AUTO_BUMP&&!a.noBump&&!bump&&ps.some(function(p){return RUNTIME.test(p)&&p!=='version.js';});
var guardClasses={},guardErrors=[];
for(var gi=0;gi<ps.length;gi++){
try{guardClasses[ps[gi]]=await guardPath(ps[gi],'commit',false);}
catch(ge){guardErrors.push(String(ge&&ge.message||ge));}
}
if(guardErrors.length)return fail('File Guardrails ปฏิเสธ commit: '+guardErrors.join('; '));
var reviewPaths=ps.filter(function(p){return guardClasses[p]==='critical'||guardClasses[p]==='unknown';});
if(reviewPaths.length&&!askUser('File Guardrails ต้องตรวจยืนยันไฟล์สำคัญ/ไม่รู้จักก่อน commit: '+reviewPaths.join(', ')+'. ยืนยันให้ดำเนินการต่อหรือไม่?'))return fail('ไม่ได้รับการยืนยันจากผู้ใช้ — ไม่มีการ commit');
var pr=ps.filter(function(p){return PROT.test(p);});
var big=ps.filter(function(p){var s=snapshot[p];if(s.del||s.base==null)return false;var g=s.text.length-s.base.length;return g>40000||(s.base.length>20000&&g>s.base.length*0.25);});
if(pr.length||big.length){var why=(pr.length?'แตะไฟล์ระบบ: '+pr.join(', ')+'. ':'')+(big.length?'ไฟล์โตผิดปกติ: '+big.join(', ')+'. ':'');if(!(a.confirm||a.approved))return fail(why+'ต้องส่ง confirm:true และผู้ใช้ต้องกดอนุมัติ');if(!askUser('NINO ขอ commit — '+why+'อนุมัติไหม?'))return fail('ผู้ใช้ไม่อนุมัติ');}
for(var i=0;i<ps.length;i++){var s=snapshot[ps[i]];if(!s.del&&SECRET.test(s.text)&&!(s.base&&SECRET.test(s.base)))return fail('พบรูปแบบ token/API key ใน '+ps[i]+' — ไม่ commit');}
if(!commitStateValid())return fail('การตั้งค่า GitHub หรือ Staged Changes เปลี่ยนระหว่างเตรียม commit — ยกเลิก');
var t=await loadTree(true),bad=[];
if(!commitStateValid())return fail('Repository/Branch หรือ Staged Changes เปลี่ยนระหว่างเตรียม commit — กรุณาลองใหม่');
ps.forEach(function(p){var cur=t.map[p]?t.map[p].sha:null;if(cur!==snapshot[p].baseSha)bad.push(p);});
if(bad.length)return fail('ไฟล์ถูกแก้บน GitHub ไปแล้ว: '+bad.join(', ')+' — gh_discard แล้วอ่านใหม่');
var r=await commitApi('GET','/git/ref/heads/'+encPath(c.branch));
if(!r.ok)return fail(await errText(r));
var head=(await r.json()).object.sha;
if(!commitStateValid())return fail('Staged Changes เปลี่ยนระหว่างตรวจ branch — ไม่มีการ commit');
var target=workTarget(a,c);
if(target.error)return fail(target.error);
var parent=head,targetExists=target.name===c.branch;
if(target.name!==c.branch){
var rt=await commitApi('GET','/git/ref/heads/'+encPath(target.name));
if(rt.ok){parent=(await rt.json()).object.sha;targetExists=true;}
else{
var targetErr=await errText(rt);
if(!/404|Not Found/i.test(targetErr))return fail('ตรวจ branch '+target.name+' ไม่สำเร็จ: '+targetErr);
targetExists=false;
}
}
r=await commitApi('GET','/git/commits/'+parent);
if(!r.ok)return fail(await errText(r));
var base=(await r.json()).tree.sha,items=[],err=null;
if(targetExists&&target.name!==c.branch){
var conflicts=[];
await mapLimit(ps,4,async function(p){
var checkRes=await commitApi('GET','/contents/'+encPath(p)+'?ref='+encodeURIComponent(target.name));
var remoteSha=null;
if(checkRes.ok){var remoteFile=await checkRes.json();remoteSha=remoteFile&&remoteFile.sha||null;}
else{
var checkErr=await errText(checkRes);
if(!/404|Not Found/i.test(checkErr)){err='ตรวจไฟล์ '+p+' บน branch '+target.name+' ไม่สำเร็จ: '+checkErr;return;}
}
if(remoteSha!==snapshot[p].baseSha)conflicts.push(p);
});
if(err)return fail(err);
if(conflicts.length)return fail('ไฟล์บน branch '+target.name+' แตกต่างจากฐานที่ stage ไว้: '+conflicts.join(', ')+' — ไม่ commit เพื่อป้องกันเขียนทับ; ให้ตรวจ branch นี้และ stage ใหม่');
if(!commitStateValid())return fail('Staged Changes หรือ Repository เปลี่ยนระหว่างตรวจไฟล์บน target branch — ยกเลิก commit');
}
await mapLimit(ps,4,async function(p){
var s=snapshot[p],mode=t.map[p]?t.map[p].mode:'100644';
if(s.del){items.push({path:p,mode:mode,type:'blob',sha:null});return;}
var rb=await commitApi('POST','/git/blobs',{content:s.crlf?s.text.replace(/\n/g,'\r\n'):s.text,encoding:'utf-8'});
if(!rb.ok){err=await errText(rb);return;}
items.push({path:p,mode:mode,type:'blob',sha:(await rb.json()).sha});
});
if(err)return fail('สร้าง blob ไม่สำเร็จ: '+err);
if(!commitStateValid())return fail('Staged Changes หรือ Repository เปลี่ยนระหว่างสร้าง Blob — ยกเลิกก่อนสร้าง commit');
r=await commitApi('POST','/git/trees',{base_tree:base,tree:items});
if(!r.ok)return fail('สร้าง tree ไม่สำเร็จ: '+await errText(r));
if(!commitStateValid())return fail('Staged Changes หรือ Repository เปลี่ยนระหว่างสร้าง Tree — ยกเลิกก่อนสร้าง commit');
var tree=(await r.json()).sha;
r=await commitApi('POST','/git/commits',{message:msg,tree:tree,parents:[parent]});
if(!r.ok)return fail('สร้าง commit ไม่สำเร็จ: '+await errText(r));
var cm=await r.json();
if(!commitStateValid())return fail('Staged Changes หรือ Repository เปลี่ยนหลังสร้าง Commit — ยังไม่อัปเดต branch');
if(targetExists){
var latestRef=await commitApi('GET','/git/ref/heads/'+encPath(target.name));
if(!latestRef.ok)return fail('สร้าง Commit '+cm.sha+' แล้ว แต่ตรวจ branch ก่อนอัปเดตไม่สำเร็จ: '+await errText(latestRef)+' — Commit ยังไม่ถูกเชื่อมกับ branch');
if((await latestRef.json()).object.sha!==parent)return fail('สร้าง Commit '+cm.sha+' แล้ว แต่ Branch '+target.name+' เปลี่ยนระหว่าง commit — ไม่อัปเดต branch เพื่อป้องกันเขียนทับ');
}
var refWriteError=null;
try{
if(targetExists)r=await commitApi('PATCH','/git/refs/heads/'+encPath(target.name),{sha:cm.sha,force:false});
else r=await commitApi('POST','/git/refs',{ref:'refs/heads/'+target.name,sha:cm.sha});
if(!r.ok)refWriteError=await errText(r);
}catch(writeErr){refWriteError=writeErr.message||String(writeErr);}
var verifyRef;
try{verifyRef=await commitApi('GET','/git/ref/heads/'+encPath(target.name));}
catch(verifyErr){return fail('สร้าง Commit '+cm.sha+' แล้ว แต่ตรวจสอบผลการเชื่อม branch '+target.name+' ไม่ได้: '+(verifyErr.message||verifyErr)+' — คง Staging ไว้ ห้าม commit ซ้ำจนกว่าจะตรวจ branch');}
if(!verifyRef.ok)return fail('สร้าง Commit '+cm.sha+' แล้ว แต่ตรวจสอบผลการเชื่อม branch '+target.name+' ไม่สำเร็จ: '+await errText(verifyRef)+' — คง Staging ไว้และตรวจ branch ก่อนทำซ้ำ');
var observedHead=(await verifyRef.json()).object.sha;
if(observedHead!==cm.sha)return fail('สร้าง Commit '+cm.sha+' แล้ว แต่ branch '+target.name+' ชี้ไปที่ '+observedHead+' ไม่ใช่ commit นี้'+(refWriteError?' (API แจ้ง: '+refWriteError+')':'')+' — คง Staging ไว้เพื่อป้องกันข้อมูลสูญหาย');
var cleared={};ps.forEach(function(p){if(S.staged[p]&&S.staged[p].rev===snapshot[p].rev){cleared[p]=S.staged[p];delete S.staged[p];}});
var storageWarning='';try{save();}catch(e){Object.keys(cleared).forEach(function(p){S.staged[p]=cleared[p];});storageWarning='\\nCommit สำเร็จแล้ว แต่ล้าง Staging ลง Local Storage ไม่สำเร็จ — เก็บรายการไว้เพื่อป้องกันข้อมูลสูญหาย; เมื่ออ่าน Repository ใหม่ ระบบจะตรวจ Base SHA ก่อน commit ซ้ำ';}S.tree=null;
var direct=target.name===c.branch;if(!direct)S.workBranch=target.name;
var rf=ps.filter(function(p){return RUNTIME.test(p);});
if(direct&&rf.length){try{localStorage.setItem('nino-canary',JSON.stringify({sha:cm.sha,parent:head,files:rf,at:Date.now()}));}catch(e){}}
if(direct)try{window.dispatchEvent(new CustomEvent('nino:committed',{detail:{sha:cm.sha,files:ps.slice(),runtime:rf.length>0,version:bump?bump.to:null,message:msg}}));}catch(e){}
var rr=good('COMMIT '+cm.sha.slice(0,7)+' '+ps.length+' ไฟล์'+(direct?'':' บน branch '+target.name+' (ยังไม่เข้า '+c.branch+' — เรียก gh_pr เปิด PR)')+': '+ps.join(', ')+'\nhttps://github.com/'+c.owner+'/'+c.repo+'/commit/'+cm.sha+''+(bump?'\nเวอร์ชัน v'+bump.from+' → v'+bump.to+(bump.auto?' (ระบบ bump ให้เอง)':''):'')+(rf.length?'\nแอปขึ้นแบนเนอร์ให้ผู้ใช้กดรีเฟรชเองแล้ว — บอกผู้ใช้สั้นๆ ว่ารอ GitHub Pages deploy ประมาณ 1 นาทีแล้วกดรีเฟรช':''),{sha:cm.sha,version:bump?bump.to:null});
if(storageWarning)rr.result+=storageWarning;if(bumpSkipped&&rr.ok)rr.result+='\nเตือน: ไม่ได้ bump เวอร์ชัน (version.js ไม่มีบล็อก NINO_CHANGES หรือไม่ผ่านการตรวจ) — เวอร์ชันไม่เปลี่ยนในคอมมิตนี้';return rr;
};
T.gh_pr=async function(a){
var c=cfg(),head=String((a&&a.branch)||S.workBranch||'').trim();
if(!head||head===c.branch||!/^nino\//.test(head))return fail('gh_pr ต้องใช้ branch ที่ขึ้นต้นด้วย nino/ (ไม่ใช่ '+c.branch+')');
var title=String((a&&a.title)||'').trim().slice(0,200);
if(!title)return fail('title required');
var r=await api('POST','/pulls',{title:title,head:head,base:c.branch,body:String((a&&a.body)||'').slice(0,4000)+'\n\n(เปิดโดย NINO ผ่าน gh_pr)'});
if(!r.ok)return fail('เปิด PR ไม่สำเร็จ: '+await errText(r));
var j=await r.json();
return good('PR #'+j.number+' '+j.html_url);
};
T.gh_history=async function(a){
var c=cfg(),stamp=JSON.stringify(c),scope=stageStorageKey(),q='?sha='+encodeURIComponent(c.branch)+'&per_page='+Math.max(1,Math.min(20,+a.limit||8))+(a.path?'&path='+encodeURIComponent(norm(a.path)):'');
var r=await api('GET','/commits'+q,null,null,c);
if(JSON.stringify(cfg())!==stamp||stageStorageKey()!==scope)return fail('GitHub Config/Repository/Branch เปลี่ยนระหว่างอ่านประวัติ — ยกเลิกผลลัพธ์ชุดนี้');
if(!r.ok)return fail(await errText(r));
var j=await r.json();
if(JSON.stringify(cfg())!==stamp||stageStorageKey()!==scope)return fail('GitHub Config/Repository/Branch เปลี่ยนก่อนส่งประวัติ — กรุณาอ่านใหม่');
if(!Array.isArray(j))return fail('GitHub ส่งรูปแบบประวัติที่ไม่ถูกต้อง');
return good(j.map(function(x){return String(x.sha||'').slice(0,7)+' '+String(x.commit&&x.commit.author&&x.commit.author.date||'').slice(0,10)+' '+clip(String(x.commit&&x.commit.message||'').split('\n')[0],80);}).join('\n')||'(ไม่มี commit)');
};
T.gh_restore=async function(a){
var p=norm(a.path),ref=String(a.ref||'').trim(),scope=stageStorageKey(),startRev=rev(p);
await guardStagePath(p,'stage restore');
if(!ref)return fail('ref required (sha จาก gh_history)');
var r=await api('GET','/contents/'+encPath(p)+'?ref='+encodeURIComponent(ref),null,'application/vnd.github.raw+json');
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างเรียกคืนไฟล์ — กรุณาลองใหม่');
if(rev(p)!==startRev)return fail('ไฟล์ '+p+' ถูก Stage เปลี่ยนระหว่างเรียกคืน — กรุณาอ่านใหม่');
if(!r.ok)return fail(await errText(r));
var txt=(await r.text()).replace(/\r\n/g,'\n'),cur=await getText(p);
if(scope!==stageStorageKey()||S.stageKey!==scope)return fail('Repository/Branch เปลี่ยนระหว่างอ่านไฟล์ปลายทาง — กรุณาลองใหม่');
if(rev(p)!==startRev)return fail('ไฟล์ '+p+' ถูก Stage เปลี่ยนระหว่างอ่าน — กรุณาอ่านใหม่');
var ve=check(p,txt);
if(ve)return fail('ไวยากรณ์ผิด: '+ve);
var e0=S.tree&&S.tree.map[p];
put(p,txt,cur,e0?e0.sha:null,crlfOf(p));
return good('OK คืน '+p+' จาก '+ref.slice(0,7)+' rev='+rev(p)+' (stage แล้ว)');
};
T.gh_multi_read=async function(a){
var secs=a.sections||[],scope=stageStorageKey(),configStamp=JSON.stringify(cfg()),rootTree=null,rootKey='';
if(!Array.isArray(secs)||!secs.length)return fail('sections required: [{path,startLine?,endLine?}] max 5');
if(secs.length>5)return fail('max 5 sections');
await loadTree(false);
if(scope!==stageStorageKey()||S.stageKey!==scope||JSON.stringify(cfg())!==configStamp)return fail('GitHub Config/Repository/Branch เปลี่ยนก่อนอ่านหลายไฟล์ — กรุณาลองใหม่');
var rootTree=S.tree,rootKey=S.treeKey,stageSnapshot=stageStamp(),out=[],totalChars=0;
for(var i=0;i<secs.length;i++){
var sec=secs[i]||{},p=norm(sec.path),stRaw=sec.startLine==null?1:Number(sec.startLine),enRaw=sec.endLine==null?null:Number(sec.endLine),startRev=rev(p);
if(!Number.isSafeInteger(stRaw)||stRaw<1)return fail('startLine ต้องเป็นเลขจำนวนเต็มตั้งแต่ 1 ขึ้นไปสำหรับ '+p);
if(enRaw!==null&&(!Number.isSafeInteger(enRaw)||enRaw<stRaw))return fail('endLine ต้องเป็นเลขจำนวนเต็มและไม่น้อยกว่า startLine สำหรับ '+p);
var t=await getText(p);
if(scope!==stageStorageKey()||S.stageKey!==scope||JSON.stringify(cfg())!==configStamp||S.tree!==rootTree||S.treeKey!==rootKey||stageStamp()!==stageSnapshot||rev(p)!==startRev)return fail('GitHub Config/Repository/Branch, Git tree หรือ Staging เปลี่ยนระหว่างอ่านหลายไฟล์ — ยกเลิกผลลัพธ์ชุดนี้');
if(t===null)return fail('ไม่พบไฟล์ '+p+' ใน sections ลำดับ '+(i+1)+' — ยกเลิกผลลัพธ์เพื่อไม่ให้เข้าใจว่าการอ่านครบ');
var ls=t.split('\n'),tot=ls.length,st=stRaw;
if(st>tot)return fail('ช่วงบรรทัดไม่ถูกต้องสำหรับ '+p+' (ไฟล์มี '+tot+' บรรทัด)');
var en=Math.min(tot,st+LIM.win-1,enRaw===null?tot:enRaw);
var body=ls.slice(st-1,en).map(function(l,j){return(st+j)+': '+l;}).join('\n');
var nextLine=en<tot?'\n[next: startLine='+(en+1)+']':'\n[EOF]';
var section='['+p+'] L'+st+'-'+en+'/'+tot+':\n'+body+nextLine;
totalChars+=section.length;
if(totalChars>LIM.result-500)return fail('multi_read เกิน OUTPUT_LIMIT — แบ่ง sections หรือช่วงบรรทัดให้แคบลง; ไม่มีการส่งผลลัพธ์ที่ถูกตัด');
out.push(section);
}
if(scope!==stageStorageKey()||S.stageKey!==scope||JSON.stringify(cfg())!==configStamp||S.tree!==rootTree||S.treeKey!==rootKey||stageStamp()!==stageSnapshot)return fail('GitHub Config, Tree, Repository หรือ Staging เปลี่ยนก่อนส่งผลหลายไฟล์ — กรุณาอ่านใหม่');
return good('multi_read '+secs.length+'/5:\n'+out.join('\n---\n'));
};
T.gh_read_func=async function(a){
await loadTree(false);
var p=norm(a.path),fn=String(a.name||'').trim();
if(!fn)return fail('name required');
var configStamp=JSON.stringify(cfg()),stageScope=stageStorageKey(),tree=S.tree,treeKey=S.treeKey,txt=await getText(p);
if(configStamp!==JSON.stringify(cfg())||stageScope!==stageStorageKey()||tree!==S.tree||treeKey!==S.treeKey)return fail('GitHub Config หรือ Tree เปลี่ยนระหว่างอ่านไฟล์ — กรุณาลองใหม่');
if(txt===null)return fail('ไม่พบไฟล์ '+p);
var masked=maskCode(txt),re=declRe(''),m,found=null;
while((m=re.exec(masked))){
var name=m[2]||m[3]||m[4];
if(name!==fn)continue;
var st=m.index+m[0].length-m[1].length,k=st+m[1].length,d=declEnd(txt,k,declKind(m[1]));
if(d){found={start:st,end:d.end};break;}
}
if(JSON.stringify(cfg())!==configStamp||stageStorageKey()!==stageScope||S.tree!==tree||S.treeKey!==treeKey)return fail('GitHub Config/Repository/Branch หรือ Tree เปลี่ยนระหว่างค้นหา function — กรุณาลองใหม่');
if(!found)return fail('ไม่พบ declaration ของ '+fn+' ใน '+p+' (รองรับ function/class/const/let/var ที่ประกาศชื่อชัดเจน)');
var L=txt.split('\n'),startLine=lineAt(txt,found.start),endLine=lineAt(txt,Math.max(found.start,found.end-1));
var body=txt.slice(found.start,found.end),lines=body.split('\n');
if(body.length>LIM.result)return fail('function '+fn+' มีขนาดเกิน OUTPUT_LIMIT — ใช้ gh_read พร้อม startLine/endLine เพื่ออ่านเป็นช่วง');
return good('['+p+'] '+fn+' L'+startLine+'-'+endLine+'/'+L.length+':\n'+lines.map(function(l,j){return(startLine+j)+': '+l;}).join('\n'));
};
var MUTATING_GH_TOOLS={gh_edit:1,gh_create:1,gh_delete:1,gh_move:1,gh_commit:1,gh_pr:1,gh_restore:1,gh_discard:1,gh_push:1,gh_mkdir:1};
var NON_MUTATING_GH_TOOLS={gh_tree:1,gh_outline:1,gh_read:1,gh_grep:1,gh_diff:1,gh_status:1,gh_history:1,gh_pull:1,gh_multi_read:1,gh_read_func:1,gh_diagnose:1};
function authorizeMutation(name,intent){
if(Object.prototype.hasOwnProperty.call(NON_MUTATING_GH_TOOLS,name))return{allowed:true,reason:'non-mutating'};
if(!Object.prototype.hasOwnProperty.call(MUTATING_GH_TOOLS,name))return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: เครื่องมือ GitHub ยังไม่ถูกจัดประเภท '+name};
var c=cfg(),target=intent&&intent.target,binding=intent&&intent.approvalBinding;
if(!intent||intent.schemaVersion!==1||intent.source!=='orchestrator-user-turn')return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: ไม่มี intent envelope ที่มาจากคำสั่งผู้ใช้รอบนี้'};
if(intent.intentClass!=='TASK'||intent.mutationAllowed!==true||intent.authorization!=='explicit-current-turn')return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: คำสั่งนี้ไม่มีสิทธิ์แก้ไขรีโป (QUESTION/PROPOSAL/EXPLORE เป็น read-only)'};
if(!String(intent.instructionRaw||'').trim())return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: ไม่มีคำสั่งต้นฉบับจากผู้ใช้'};
var repository=(c.owner+'/'+c.repo).toLowerCase();
if(!target||target.type!=='NINO_PROJECT'||String(target.repository||'').toLowerCase()!==repository||target.branch!==c.branch)return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: target repository/branch ไม่ตรงกับ GitHub Config ปัจจุบัน'};
if(!binding||binding.repository!==repository||binding.branch!==c.branch||binding.instructionRaw!==intent.instructionRaw||!Array.isArray(binding.allowedActions))return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: approval binding ไม่ตรงกับคำสั่งและ target ปัจจุบัน'};
if(!Array.isArray(intent.allowedActions)||new Set(intent.allowedActions).size!==intent.allowedActions.length||intent.allowedActions.length!==binding.allowedActions.length||new Set(binding.allowedActions).size!==binding.allowedActions.length||binding.allowedActions.some(function(action,index){return action!==intent.allowedActions[index];})||intent.allowedActions.indexOf(name)<0||binding.allowedActions.indexOf(name)<0)return{allowed:false,reason:'CIP ปฏิเสธการเปลี่ยนแปลง: action ไม่ตรงกับ approval binding หรือไม่ได้รับอนุญาต '+name};
return{allowed:true,reason:'authorized for current NINO task'};
}
async function run(name,a){
try{
var gate=authorizeMutation(name,window.ninoCreatorIntent);
if(!gate.allowed)return fail(gate.reason);
syncStageScope();
var fn=T[name];
if(!fn)return fail('ไม่รู้จักเครื่องมือ: '+name);
var r=await fn(a||{});
if(r.ok&&typeof r.result==='string'&&r.result.length>LIM.result)r.result=r.result.slice(0,LIM.result)+'\n…[ตัด '+(r.result.length-LIM.result)+' chars]';
return r;
}catch(e){return fail(String(e&&e.message||e));}
}
var RULES=[
'tool_call.name → args:',
'gh_tree {path?,depth?,refresh?} | gh_outline {path} แผนที่ function/id/section+เลขบรรทัด (เรียกก่อนอ่านไฟล์ใหญ่)',
'gh_read {path,startLine?,endLine?,startCol?,endCol?} อ่าน "N: text" ทีละ ≤220 บรรทัด ดู [next] ท้ายผล | gh_grep {pattern,path?,ext?,context?,max?,ignoreCase?} ค้นทุกไฟล์',
'gh_edit {path,rev?,ops:[...]} แก้เฉพาะจุดแล้ว stage (ยังไม่ commit) ops:',
'  {op:"replace",find,with,occurrence?,all?} {op:"lines",start,end,text} {op:"delete",start,end} {op:"insert",after|before:N,text} {op:"block",name,code} {op:"append",text} {op:"prepend",text}',
'  เลขบรรทัดของทุก op อ้างไฟล์ก่อนเริ่มคำสั่งนั้น; op แบบข้อความทำหลังสุด; ผลลัพธ์คืนบรรทัดใหม่พร้อมเลข',
'gh_create {path,content} | gh_delete {path} | gh_move {from,to} | gh_diff {path?} | gh_status | gh_discard {path?}',
'gh_pr {title,body?,branch?} เปิด PR จาก branch nino/* ที่ commit ไว้เข้า main (ผู้ใช้เป็นคนกด merge) | gh_commit {message,paths?,confirm?,branch?} commit ทุกไฟล์ที่ stage เป็น 1 commit; branch ว่างคือ main, NINO ใช้ branch nino/* อัตโนมัติ (commit ไฟล์รันไทม์แล้วระบบ bump version.js ให้เอง ห้ามแก้ version.js เอง; แอปแจ้งผู้ใช้รีเฟรชเอง) (confirm:true เมื่อแตะไฟล์ป้องกัน รายชื่ออยู่ใน NOW.md · ผู้ใช้ต้องกดอนุมัติเองอีกชั้น)',
'gh_history {path?,limit?} | gh_restore {path,ref} คืนไฟล์จาก commit เก่า',
'gh_pull {path} โหลดไฟล์ repo เข้าที่เก็บของ NINO | gh_push {path} ส่งไฟล์จากที่เก็บของ NINO เข้า stage',
'gh_multi_read sections:[{path,startLine?,endLine?}] อ่าน ≤5 ช่วงไฟล์ในคำสั่่งเดียว | gh_read_func {path,name} อ่าน function เดียวโดย brace-matching | gh_diagnose {path} ตรวจ brace/paren/bracket + IIFE + script-block',
'กฎ: (1) gh_outline/gh_grep → gh_read ช่วงแคบ → gh_edit → gh_diff → gh_commit (2) ห้ามเขียนไฟล์ทั้งไฟล์ทับของเดิม ใช้ ops เฉพาะจุดเท่านั้น (3) ห้ามเขียนคอมเมนต์/คำอธิบายลงในโค้ด ห้ามเว้นบรรทัดว่างโดยไม่จำเป็น (4) หลาย op ในไฟล์เดียวรวมใน gh_edit เดียว (5) ผลที่อ่านแล้วอยู่ใน [HISTORY] อย่าอ่านซ้ำ เลขบรรทัดเปลี่ยนหลัง gh_edit ให้ใช้เลขจากผลลัพธ์ล่าสุด (6) commit แล้วรายงาน sha และบอกให้รีโหลดแอป (7) ห้ามใส่ token/API key ในไฟล์ (8) ห้ามแทรกโค้ดหลัง })(); ของ IIFE และห้ามประกาศชื่อซ้ำ ระบบจะปฏิเสธ — แก้ฟังก์ชันเดิมด้วย op block (9) commit ไฟล์รันไทม์ (app.js/index.html/*.js) แล้วต้องรอผู้ใช้รีโหลดยืนยันก่อนแก้ซ้ำ ถ้าบูตไม่ผ่านระบบจะคืนชีพเอง'
].join('\n');
function promptBlock(){
if(!configured())return '';
var c=cfg(),ps=Object.keys(S.staged),o=['## GITHUB AGENT — '+c.owner+'/'+c.repo+'@'+c.branch+' (ใช้เมื่อผู้ใช้ให้แก้ไฟล์ใน repo/แอป NINO เอง; ใช้แทน self_upgrade)',RULES];
if(S.tree){var l=listing('',allPaths().length>80?1:3);o.push('REPO ('+allPaths().length+' ไฟล์): '+clip(l.join(' | '),3000));}
else o.push('REPO: ยังไม่โหลด — เรียก gh_tree');
o.push('STAGED: '+(ps.length?ps.map(function(p){return p+'#'+S.staged[p].rev;}).join(', '):'(none)'));
return o.join('\n');
}
function wantsGH(text){return configured()&&/github|repo\b|รีโป|commit|คอมมิท|gh_|\bpr\b|pull request|แก้แอป|ตัวแอป|nino.*(แก้|อัป|พัฒนา|project|repo|code)|(?:พัฒนา|แก้|อัป|implement|develop|build|fix|edit|update|add).*nino|nino.*(?:project|repo|code)|อัป(เกรด|เดต)ตัวเอง|อัพ(เกรด|เดต)ตัวเอง|แก้(โค้ด)?ตัวเอง|โค้ดตัวเอง/i.test(String(text||''));}
function setHooks(h){Object.keys(h||{}).forEach(function(k){H[k]=h[k];});}
function ensureTree(){return configured()?loadTree(false).catch(function(){return null;}):Promise.resolve(null);}
function stageText(p,text){var gate=authorizeMutation('gh_push',window.ninoCreatorIntent);if(!gate.allowed)throw new Error(gate.reason);syncStageScope();var pp=norm(p),scope=stageStorageKey(),startRev=rev(pp);return guardStagePath(pp,'stage text').then(function(){return getText(pp);}).then(function(cur){if(scope!==stageStorageKey()||S.stageKey!==scope)throw new Error('Repository/Branch เปลี่ยนระหว่างเตรียม stage — กรุณาลองใหม่');if(rev(pp)!==startRev)throw new Error('ไฟล์ '+pp+' ถูก stage เปลี่ยนระหว่างเตรียม — กรุณาอ่านใหม่แล้วลองอีกครั้ง');var e0=S.tree&&S.tree.map[pp];put(pp,text,cur,e0?e0.sha:null,crlfOf(pp));return rev(pp);});}
function readText(p){return getText(norm(p));}
T.gh_diagnose=async function(a){
var p=norm(a.path),scope=stageStorageKey(),stamp=JSON.stringify(cfg()),txt=await getText(p);
if(scope!==stageStorageKey()||JSON.stringify(cfg())!==stamp)return fail('GitHub Config/Repository/Branch เปลี่ยนระหว่างวิเคราะห์ — ยกเลิกผลลัพธ์');
if(txt===null)return fail('not found '+p);
var ext=extOf(p),L=txt.split('\n'),iss=[],stack=[],i=0,prev='',n=txt.length,templateMode=false;
function issue(x){if(iss.indexOf(x)<0)iss.push(x);}
if(ext!=='html'&&ext!=='htm')while(i<n){
var ch=txt[i],nx=txt[i+1];
if(templateMode){
if(ch==='\\'){i+=2;continue;}
if(ch==='\x60'){templateMode=false;i++;prev='s';continue;}
if(ch.charCodeAt(0)===36&&nx.charCodeAt(0)===123){stack.push({ch:'{',line:lineAt(txt,i),interpolation:true});templateMode=false;i+=2;prev='';continue;}
i++;continue;
}
if(ch==='\x60'){templateMode=true;i++;prev='s';continue;}
if(ch==='\''||ch==='"'){i=skipStr(txt,i);prev='s';continue;}
if(ch==='/'){
if(nx==='/'){while(i<n&&txt[i]!=='\n')i++;continue;}
if(nx==='*'){var ce=txt.indexOf('*/',i+2);if(ce<0){issue('unterminated block comment');break;}i=ce+2;continue;}
if(prev===''||'(,=:[!&|?{};+-*%<>~^'.indexOf(prev)>=0){
i++;var cls=false,closed=false;
while(i<n){var rc=txt[i];if(rc==='\\'){i+=2;continue;}if(rc==='\n')break;if(rc==='[')cls=true;else if(rc===']')cls=false;else if(rc==='/'&&!cls){i++;closed=true;break;}i++;}
if(!closed)issue('unterminated regular-expression literal');
while(i<n&&/[a-z]/i.test(txt[i]))i++;
prev='s';continue;
}
}
if(ch==='{'||ch==='('||ch==='[')stack.push({ch:ch,line:lineAt(txt,i)});
else if(ch==='}'||ch===')'||ch===']'){
var want=ch==='}'?'{':ch===')'?'(': '[';
if(ch==='}'&&stack.length&&stack[stack.length-1].interpolation){stack.pop();templateMode=true;i++;prev='s';continue;}
if(!stack.length||stack[stack.length-1].ch!==want)issue('unmatched '+ch+' at line '+lineAt(txt,i));
else stack.pop();
}
if(/[\w$]/.test(ch))prev='a';else if(!/\s/.test(ch))prev=ch;
i++;
}
if(ext!=='html'&&ext!=='htm'){
if(templateMode)issue('unterminated template literal');
stack.forEach(function(x){issue(x.interpolation?'unclosed template interpolation from line '+x.line:'unclosed '+x.ch+' from line '+x.line);});
}
var moduleLike=/^\s*(import|export)\s/m.test(txt),syntax=null;
if(ext==='js'||ext==='cjs')syntax=jsErr(txt);
if(syntax)issue('JavaScript syntax: '+syntax);
if(ext==='html'||ext==='htm'){var htmlSyntax=htmlErr(txt);if(htmlSyntax)issue('HTML: '+htmlSyntax);}
if(ext!=='html'&&ext!=='htm'){
var sy=jsSymbols(txt),dups=sy.filter(function(x){return / DUP$/.test(x);});
dups.forEach(function(x){issue('duplicate declaration: '+x.replace(/ DUP$/,''));});
}
if(JSON.stringify(cfg())!==stamp||stageStorageKey()!==scope)return fail('GitHub Config/Repository/Branch เปลี่ยนก่อนส่งผลวิเคราะห์ — กรุณาลองใหม่');
return good('['+p+'] '+L.length+' lines '+(iss.length?'ISSUES: '+iss.join('; '):'OK (lexical delimiter scan'+(moduleLike?'; module syntax not parsed':(ext==='js'||ext==='cjs'?'+ script syntax check':''))+'; not a full JavaScript parser)'));
};
restore();
window.ninoGH={paths:function(){syncStageScope();return allPaths();},check:check,configured:configured,wantsGH:wantsGH,run:run,promptBlock:promptBlock,ensureTree:function(){syncStageScope();return ensureTree.apply(null,arguments);},setHooks:setHooks,stageText:stageText,readText:function(p){syncStageScope();return readText(p);},scope:function(){var c=cfg();return{owner:c.owner,repo:c.repo,branch:c.branch};},authorizeMutation:authorizeMutation,stagedList:function(){syncStageScope();return Object.keys(S.staged);},setActive:function(v){S.active=!!v;},active:function(){return S.active;},resetTurn:function(){S.turn={read:0,seen:{}};},isProtected:function(p){return PROT.test(String(p||'').replace(/^\.?\/+/,''));},tools:Object.keys(T)};
})();
