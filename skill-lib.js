(function(){
var K='nino.lib.v1',store={},TOOLS=/^(sh|skill_index|skill_read|skill_note|skill_new|self_patch|self_reset)$/;
try{store=JSON.parse(localStorage.getItem(K)||'{}');}catch(e){store={};}
function save(){try{localStorage.setItem(K,JSON.stringify(store));}catch(e){}}
function S(){return typeof session!=='undefined'?session:null;}
function norm(p){return String(p||'').replace(/^\.?\/+/,'').replace(/\/{2,}/g,'/').replace(/\.\.+\/?/g,'').slice(0,160);}
function isLib(p){return p.indexOf('skills/')===0;}
function ok(r){return{ok:true,result:r,error:null};}
function bad(e){return{ok:false,result:null,error:e};}
var fs={
read:function(p){p=norm(p);return isLib(p)?store[p]:(S()?S().files[p]:undefined);},
write:function(p,t){p=norm(p);t=String(t==null?'':t);if(isLib(p)){store[p]=t;if(/\/Skill\.md$/.test(p)){var nb=p.slice(0,-8)+'notebook.md';if(store[nb]===undefined)store[nb]='# สมุดจดของ '+p.split('/').slice(-2,-1)[0]+'\n';}save();}else if(S()){S().files[p]=t;S().currentFile=p;if(typeof persistSession==='function')persistSession();}},
rm:function(p){p=norm(p);if(isLib(p)){var n=0;Object.keys(store).forEach(function(k){if(k===p||k.indexOf(p+'/')===0){delete store[k];n++;}});save();return n;}if(S()&&S().files[p]!==undefined){delete S().files[p];if(typeof persistSession==='function')persistSession();return 1;}return 0;},
keys:function(){return Object.keys(store).concat(S()?Object.keys(S().files):[]);},
ls:function(d){d=norm(d).replace(/\/$/,'');var pre=d?d+'/':'',seen={};fs.keys().forEach(function(k){if(k.indexOf(pre)!==0)return;var r=k.slice(pre.length),i=r.indexOf('/');seen[i<0?r:r.slice(0,i)+'/']=1;});return Object.keys(seen).sort();}
};
function toks(l){var o=[],m,re=/"([^"]*)"|(\S+)/g;while((m=re.exec(l)))o.push(m[1]!==undefined?m[1]:m[2]);return o;}
async function run(p,args){var c=fs.read(p);if(c==null)throw new Error('ไม่พบสคริปต์ '+p);var out=[],idx=index,F=Object.getPrototypeOf(async function(){}).constructor;var r=await new F('ctx',c)({index:idx,args:args,fs:fs,session:S(),log:function(){out.push([].map.call(arguments,String).join(' '));}});if(r!==undefined)out.push(typeof r==='string'?r:JSON.stringify(r));return out.join('\n')||'(เสร็จ ไม่มีผลลัพธ์)';}
async function sh(cmd,body){var outs=[],lines=String(cmd||'').split(/\n|&&/);for(var i=0;i<lines.length;i++){var t=toks(lines[i].trim());if(!t.length)continue;var c=t[0],a=t.slice(1),r;
try{if(c==='ls')r=fs.ls(a[0]||'').join('\n')||'(ว่าง)';
else if(c==='cat'){var x=fs.read(a[0]);r=x==null?'ไม่พบ '+a[0]:x;}
else if(c==='write'||c==='append'){var b=body!=null?body:a.slice(1).join(' ');fs.write(a[0],c==='append'?(fs.read(a[0])||'')+b:b);r='เขียน '+norm(a[0])+' แล้ว';}
else if(c==='rm')r='ลบ '+fs.rm(a[0])+' รายการ';
else if(c==='mv'){var y=fs.read(a[0]);if(y==null)r='ไม่พบ '+a[0];else{fs.write(a[1],y);fs.rm(a[0]);r='ย้ายแล้ว';}}
else if(c==='mkdir')r='ok (แฟ้มเกิดเองเมื่อมีไฟล์)';
else if(c==='grep'){var q=a[0],d=norm(a[1]||''),h=[];fs.keys().forEach(function(k){if(k.indexOf(d)!==0)return;(fs.read(k)||'').split('\n').forEach(function(l,n){if(l.indexOf(q)>=0&&h.length<40)h.push(k+':'+(n+1)+': '+l.trim().slice(0,100));});});r=h.join('\n')||'ไม่พบ';}
else if(c==='run')r=await run(a[0],a.slice(1));
else if(c==='skills')r=index();
else r='คำสั่งที่มี: ls cat write append rm mv mkdir grep run skills';}
catch(e){r='ผิดพลาด: '+(e&&e.message||e);}outs.push('$ '+lines[i].trim()+'\n'+r);}
return outs.join('\n').slice(0,6000);}
function slug(x){return String(x||'').toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'');}
function title(p,d){var v=store[p];return v?String(v).split('\n')[0].trim()||d:d;}
function index(){var bs=Object.keys(store).filter(function(k){return /^skills\/[^\/]+\/[^\/]+\/[^\/]+\/Skill\.md$/.test(k);}).sort(),o=[],lc='',ls='';bs.forEach(function(k){var p=k.split('/'),c=p[1],s=p[2];if(c!==lc){o.push('## '+c+' · '+title('skills/'+c+'/_title.md',c));lc=c;ls='';}if(s!==ls){o.push('### '+s+' · '+title('skills/'+c+'/'+s+'/_title.md',s));ls=s;}o.push('- '+p[3]+' — '+(store[k].split('\n')[1]||'').trim());});var gt=(store['skills/_gates.md']||'').split('\n').filter(function(l){return l.trim()&&l.charAt(0)!=='#'&&l.indexOf('|')>0;});if(gt.length){o.push('## ประตูตัดสินใจ — หลายเล่มคล้ายกัน ใช้เงื่อนไขแรกที่ตรง');gt.forEach(function(l){o.push('- '+l.trim());});}return o.join('\n')||'(ว่าง)';}
function find(n){n=norm(n).replace(/^skills\//,'').replace(/\/$/,'');if(store['skills/'+n+'/Skill.md']!==undefined)return 'skills/'+n+'/';var l=n.split('/').pop(),h=Object.keys(store).filter(function(k){var p=k.split('/');return p.length===5&&p[4]==='Skill.md'&&p[3]===l;});return h.length?h[0].slice(0,-8):null;}
function readSkill(n){var b=find(n);if(!b)return null;var fl=Object.keys(store).filter(function(k){return k.indexOf(b)===0&&k!==b+'Skill.md'&&k!==b+'notebook.md';}).map(function(k){return k.slice(b.length);}),e=store[b+'notebook.md']||'';return store[b+'Skill.md']+'\n\n[ไฟล์อื่นในเล่ม — เปิดด้วย sh cat '+b+'ชื่อ: '+(fl.join(', ')||'ไม่มี')+']\n\n## สมุดจดคู่เล่ม ('+b+'notebook.md)\n'+(e.length>1800?'…'+e.slice(-1800):e||'(ยังไม่มี)')+'\n\n→ จบงานแล้วจดสมุด: skill_note {name,text,kind?}';}
var MAP={'skill-writer':'library/make','notebook-keeping':'library/keep','library-audit':'library/keep','html-workbench':'code/web-files','ui-fix-mobile':'code/web-files','debug-loop':'code/debug','self-upgrade':'system/repo-self','github-ops':'system/repo-self','plan-and-budget':'system/budget-plan','thai-text':'lang/thai'};
function migrate(){delete store['skills/INDEX.md'];Object.keys(store).forEach(function(k){var m=k.match(/^skills\/([^\/]+)\/Skill\.md$/);if(!m)return;var x=m[1],pre='skills/'+x+'/';Object.keys(store).filter(function(q){return q.indexOf(pre)===0;}).forEach(function(q){var r=q.slice(pre.length),nr=r==='experience.md'?'notebook.md':r,d='skills/'+(MAP[x]||'general/misc')+'/'+x+'/'+nr;if(MAP[x]&&nr!=='notebook.md'){delete store[q];return;}if(store[d]===undefined)store[d]=store[q];else if(nr==='notebook.md')store[d]+=store[q].split('\n').slice(1).join('\n');delete store[q];});});}
function pairs(){Object.keys(store).forEach(function(k){if(/^skills\/.+\/Skill\.md$/.test(k)){var nb=k.slice(0,-8)+'notebook.md';if(store[nb]===undefined)store[nb]='# สมุดจดของ '+k.split('/').slice(-2,-1)[0]+'\n';}});save();}
async function selfPatch(a){if(window.NinoNative)return bad('ในแอป Android แก้ UI ผ่าน GitHub แล้วบิลด์ APK ใหม่ (self_patch ใช้ไม่ได้ในแอปจริง)');if(!(window.ninoLock&&await window.ninoLock.ask()))return bad('ผู้ใช้ไม่ได้กรอกรหัส — แก้ตัวเองไม่ได้ (อย่าถามรหัส ให้ผู้ใช้กรอกในหน้าต่างที่เด้งขึ้น)');var p=norm(a.path);if(!/\.(js|css)$/.test(p)||p==='service-worker.js')return bad('แก้ได้เฉพาะ .js/.css (ไม่รวม service-worker.js) — index.html ใช้ GitHub');if(!window.caches)return bad('เบราว์เซอร์ไม่รองรับ Cache API');var c=await caches.open('nino-ovr'),u=new URL(p,location.href).href,r=await c.match(u);if(!r){r=await fetch(u+'?r='+Date.now());if(!r.ok)return bad('ไม่พบไฟล์ '+p);}var t=await r.text();if(a.content!=null)t=String(a.content);else{var ops=a.ops||[];if(!ops.length)return bad('ต้องมี ops หรือ content');for(var i=0;i<ops.length;i++){var f=String(ops[i].find||''),n=f?t.split(f).length-1:0;if(n!==1)return bad('op '+i+': find เจอ '+n+' จุด (ต้อง 1)');t=t.replace(f,function(){return String(ops[i].replace==null?'':ops[i].replace);});}}if(/\.js$/.test(p)){try{new Function(t);}catch(e){return bad('syntax ผิด ไม่บันทึก: '+e.message);}}await c.put(u,new Response(t,{headers:{'Content-Type':/\.css$/.test(p)?'text/css':'application/javascript'}}));return ok('แก้ '+p+' ในเครื่องแล้ว — ให้ผู้ใช้รีโหลดแอป (เปิดไม่ขึ้น: ต่อ ?safe=1)');}
async function selfReset(a){if(!(window.ninoLock&&await window.ninoLock.ask()))return bad('ผู้ใช้ไม่ได้กรอกรหัส');if(a.path){var c=await caches.open('nino-ovr');return ok((await c.delete(new URL(norm(a.path),location.href).href))?'ล้างการแก้ '+a.path+' แล้ว':'ไม่มีการแก้ไฟล์นี้');}await caches.delete('nino-ovr');return ok('ล้างการแก้ทั้งหมดแล้ว รีโหลดแอป');}
async function dispatch(call){var a=call.args||{},n=call.name;try{
if(n==='sh')return ok(await sh(a.cmd||a.command,a.body!=null?a.body:a.content));
if(n==='skill_index')return ok(index());
if(n==='skill_read'){var r=readSkill(a.name);return r==null?bad('ไม่พบสกิล '+a.name+' — ดู skill_index'):ok(r);}
if(n==='skill_note'){var b=find(a.name);if(!b)return bad('ไม่พบเล่ม '+a.name+' — ดู skill_index หรือสร้างด้วย skill_new แล้วจด');store[b+'notebook.md']=(store[b+'notebook.md']||'# สมุดจด\n')+'- ['+new Date().toISOString().slice(0,10)+']'+(a.kind?'['+String(a.kind).slice(0,12)+']':'')+' '+String(a.text||'').slice(0,600)+'\n';save();return ok('จดลงสมุดคู่เล่ม '+b+'notebook.md แล้ว');}
if(n==='skill_new'){var nm=slug(String(a.name||'').split('/').pop());if(!nm)return bad('ต้องมี name (อังกฤษ ตัวเล็ก ขีดกลาง)');var cat=slug(a.cat)||'general',sf=slug(a.shelf)||'misc',m=await run('skills/library/make/skill-writer/scripts/new_skill.js',[cat,sf,nm,a.desc||a.description||'']);if(a.body)fs.write('skills/'+cat+'/'+sf+'/'+nm+'/Skill.md',a.body);return ok(m);}
if(n==='self_patch')return await selfPatch(a);
if(n==='self_reset')return await selfReset(a);}catch(e){return bad(String(e&&e.message||e));}return bad('unknown tool');}
async function ow(){try{var o=await (await fetch('./skills/_overwrite.json',{cache:'no-cache'})).json();if(localStorage.getItem('nino.lib.ow')===o.v)return;for(var j=0;j<o.files.length;j++){var f=await fetch('./'+o.files[j],{cache:'no-cache'});if(f.ok)store[o.files[j]]=await f.text();}localStorage.setItem('nino.lib.ow',o.v);save();}catch(e){}}
async function seed(){try{var r=await fetch('./skills/manifest.json',{cache:'no-cache'});if(!r.ok)return;migrate();var m=await r.json(),ch=0;for(var i=0;i<m.length;i++){if(store[m[i]]!==undefined)continue;var f=await fetch('./'+m[i],{cache:'no-cache'});if(f.ok){store[m[i]]=await f.text();ch=1;}}await ow();pairs();}catch(e){}}
function block(){var f=S()?Object.keys(S().files):[];return '\n\n## หอสมุดสกิล (หมวด › ชั้น › เล่ม — ทุกเล่มมีสมุดจด notebook.md คู่กันเสมอ)\n'+index().slice(0,6200)+'\nวงจร: skill_read {name} (ได้เล่ม+สมุดจด) → ลงมือ → skill_note {name,text,kind:ผิด|ได้ผล|เคล็ดลับ} จดทุกครั้งที่ได้บทเรียน · ไม่มีเล่มที่ตรง → skill_new {cat,shelf,name,desc,body} (body บรรทัด 2 = คำอธิบาย) · เลือกชั้นเดิมก่อนสร้างชั้นใหม่\nsh {cmd,body?}: ls cat write append rm mv mkdir grep run skills — path ขึ้นต้น skills/ = หอสมุด, อื่นๆ = ไฟล์โปรเจกต์ในแท็บ Files · run <สคริปต์.js> <args> (งานซ้ำให้โค้ดทำ งานต้องคิดให้ตัวเองทำ)\nself_patch {path,ops:[{find,replace}]|content} / self_reset {path?}: แก้แอปตัวเองในเครื่อง (ผู้ใช้กรอกรหัสเอง)\nFILES ตอนนี้ ('+f.length+'): '+(f.join(', ')||'(ว่าง)')+' — ห้ามสร้าง html ใหม่ซ้ำ แก้ไฟล์เดิม\n';}
var dt=window.dispatchTool,bp=window.buildSystemPrompt;
if(typeof dt==='function')window.dispatchTool=async function(call){if(TOOLS.test(String(call&&call.name||'')))return dispatch(call);var a=(call&&call.args)||{},s=S();
if(s&&call.name==='write_file'){var p=String(a.path||'index.html').replace(/^\/+/,''),ks=Object.keys(s.files),h=ks.filter(function(x){return /\.html?$/i.test(x);});if(s.files[p]===undefined&&((/\.html?$/i.test(p)&&h.length&&!/ไฟล์ใหม่|new file/i.test(String(s.memory&&s.memory.lastQuery||'')))||ks.length>=15))return bad('ห้ามสร้างไฟล์ใหม่ ['+p+'] — มีไฟล์อยู่แล้ว: '+ks.join(', ')+' แก้ไฟล์เดิมแทน (ผู้ใช้ต้องพิมพ์ "ไฟล์ใหม่" ถึงจะสร้างได้)');}
var r=await dt.apply(this,arguments);return r;};
if(typeof bp==='function')window.buildSystemPrompt=function(){return bp.apply(this,arguments)+block();};
window.ninoLib={fs:fs,run:run,sh:sh,seed:seed,index:index,patch:selfPatch};seed();
})();
