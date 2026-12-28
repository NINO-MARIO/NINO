(function(){
'use strict';
var W=256,H=384,DB='nds-library',ST='kv',MAX_ZIP=64*1024*1024;
var SPINE=['#f28ab2','#7fe7ff','#8fd3b0','#f2c275','#c9a8f5','#f26d78','#79c0ff'];
/* Nintendo DS runs at ~59.826 Hz; do not tie emulation speed to a 90/120 Hz display. */
var NDS_FRAME_MS=1000/59.826098, NDS_MAX_FRAME_STEPS=3;
var S={roms:[],core:null,coreErr:'',raf:0,fpsAt:0,fpsN:0,fps:0,ctx:null,img:null,topCtx:null,bottomCtx:null,topCanvas:null,bottomCanvas:null,playId:null,frameAt:null,frameDebt:0,opening:false,openToken:0};
function $(i){return document.getElementById(i);}
/* Low-latency opaque contexts are optional hints; browsers that ignore them still use the same 2D path. */
function displayContext(canvas){
  if(!canvas)return null;
  var ctx=null;
  try{ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});}catch(e){}
  if(!ctx){try{ctx=canvas.getContext('2d');}catch(e){}}
  if(ctx)ctx.imageSmoothingEnabled=false;
  return ctx;
}
function ensureFrameLoop(){if(S.playId&&!S.raf)S.raf=requestAnimationFrame(tick);}
window.addEventListener('nds:resume',ensureFrameLoop);
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function hash(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h;}
function mb(n){return (n/1048576).toFixed(n>=10485760?0:1);}
function toast(t){var el=$('toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(function(){el.classList.remove('on');},2600);}

var dbp=null;
function db(){
  if(!dbp)dbp=new Promise(function(res,rej){
    var r=indexedDB.open(DB,1);
    r.onupgradeneeded=function(){r.result.createObjectStore(ST);};
    r.onsuccess=function(){res(r.result);};
    r.onerror=function(){rej(r.error);};
  });
  return dbp;
}
function run(mode,fn){
  return db().then(function(d){return new Promise(function(res,rej){
    var t=d.transaction(ST,mode),q=fn(t.objectStore(ST));
    t.oncomplete=function(){res(q?q.result:undefined);};
    t.onerror=function(){rej(t.error);};
    t.onabort=function(){rej(t.error);};
  });});
}
function get(k){return run('readonly',function(s){return s.get(k);});}
function put(k,v){return run('readwrite',function(s){return s.put(v,k);});}
function del(k){return run('readwrite',function(s){return s.delete(k);});}
function saveRoms(){return put('roms',S.roms);}

function render(){
  var c=$('core');
  c.className='core '+(S.core?'ok':'no');
  c.textContent=S.core?'แกนจำลอง: พร้อม ('+S.core.version+')':'แกนจำลอง: ยังไม่พร้อม'+(S.coreErr?' · '+S.coreErr:'');
  var tn=$('testnote');
  if(tn)tn.hidden=!(S.core&&S.coreTest);
  $('shelf').innerHTML=S.roms.length
    ?S.roms.map(function(r){
        var col=SPINE[hash(r.id)%SPINE.length];
        return '<div class="cart" style="--c:'+col+'"><button class="cart-play" type="button" data-play="'+esc(r.id)+'">'
          +'<span class="cart-t">'+esc(r.title)+'</span><span class="cart-m">'+esc(r.code||'----')+' · '+mb(r.size)+' MB</span></button>'
          +'<button class="cart-del" type="button" data-del="'+esc(r.id)+'">เอาออก</button></div>';
      }).join('')
    :'<div class="empty">ชั้นนี้ยังว่างค่ะ<br>ใส่ไฟล์ .nds หรือซิปที่มีตลับได้เลย</div>';
}

function loadRoms(){
  return get('roms').then(function(v){S.roms=Array.isArray(v)?v:[];});
}
function startCore(){
  return import('./rust-core/nds_rust.js').then(function(mod){
    return mod.default().then(function(){
      var core=new mod.NdsCore();
      var chk=NDS_CORE.check(core);
      if(!chk.ok){
        S.core=null;S.coreTest=false;
        S.coreErr='แกน Rust ไม่ครบตามสัญญา: ขาด '+chk.missing.join(', ');
        return;
      }
      // dsemu-core emits interleaved stereo samples at 48 kHz; align the existing Web Audio player.
      NDS_CORE.AUDIO_RATE = 48000;
      S.core=core;S.coreTest=chk.isTest;window.ndsCore=core;
    });
  }).catch(function(e){
    S.core=null;
    S.coreErr=(e&&e.message)?e.message:String(e);
  });
}

function addRom(file){
  return file.arrayBuffer().then(function(buf){return addRomBuf(file.name,buf);});
}
function addRomBuf(fname,buf){
  return Promise.resolve(buf).then(function(buf){
    var u=new Uint8Array(buf);
    if(u.length<0x200){toast('ไฟล์สั้นเกินไปสำหรับตลับ DS ค่ะ');return;}
    var title='',code='';
    for(var i=0;i<12&&u[i];i++)if(u[i]>=0x20&&u[i]<0x7f)title+=String.fromCharCode(u[i]);
    for(var j=12;j<16&&u[j];j++)if(u[j]>=0x20&&u[j]<0x7f)code+=String.fromCharCode(u[j]);
    var id='r'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36);
    return put('rom:'+id,buf).then(function(){
      S.roms.push({id:id,title:title.trim()||fname,code:code.trim(),size:u.length,name:fname});
      return saveRoms();
    }).then(function(){render();toast('ใส่ตลับ '+(title.trim()||fname)+' แล้วค่ะ');});
  }).catch(function(e){toast('บันทึกไม่สำเร็จ: '+e.message);});
}

/* วางไฟล์ทั้งหมดในครั้งเดียว: แยกตลับ .nds และซิปที่มีตลับ */
function routeFiles(files){
  var list=Array.prototype.slice.call(files||[]);
  return Promise.all(list.map(function(f){
    var n=f.name||'';
    if(/\.zip$/i.test(n)){
      return f.arrayBuffer().then(readZip).then(function(entries){
        if(!entries.length){toast('ซิปนี้ไม่มีตลับ .nds ที่ใช้ได้ค่ะ');return;}
        return Promise.all(entries.map(function(en){return routeOne(en.name,en.data.buffer);}));
      }).catch(function(e){toast('เปิดซิปไม่ได้: '+e.message);});
    }
    return f.arrayBuffer().then(function(buf){return routeOne(n,buf);});
  }));
}
function routeOne(name,buf){
  var base=String(name).split(/[\\\/]/).pop();
  if(/\.nds$/i.test(base))return addRomBuf(base,buf);
  toast('ไฟล์ '+base+' ไม่ใช่ตลับ .nds ที่รองรับค่ะ');
  return Promise.resolve(false);
}

/* อ่านเฉพาะตลับ .nds ในซิปด้วย DecompressionStream ของเบราว์เซอร์ ไม่ต้องใช้ไลบรารี */
function readZip(buf){
  var u=new Uint8Array(buf), dv=new DataView(buf);
  var eocd=-1;
  for(var i=u.length-22;i>=Math.max(0,u.length-22-65557);i--){
    if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}
  }
  if(eocd<0)return Promise.reject(new Error('ไม่พบข้อมูลไฟล์ซิป'));
  var count=dv.getUint16(eocd+10,true), p=dv.getUint32(eocd+16,true);
  var metas=[];
  for(var n=0;n<count;n++){
    if(p+46>u.length||dv.getUint32(p,true)!==0x02014b50)break;
    var nlen=dv.getUint16(p+28,true), xlen=dv.getUint16(p+30,true), clen=dv.getUint16(p+32,true);
    metas.push({
      name:new TextDecoder('utf-8').decode(u.subarray(p+46,p+46+nlen)),
      method:dv.getUint16(p+10,true),
      csize:dv.getUint32(p+20,true),
      loff:dv.getUint32(p+42,true)
    });
    p+=46+nlen+xlen+clen;
  }
  var out=[], total=0, chain=Promise.resolve();
  metas.forEach(function(m){
    chain=chain.then(function(){
      if(/\/$/.test(m.name)||/(^|\/)__MACOSX\//.test(m.name)||m.name.indexOf('..')>=0)return;
      if(!/\.nds$/i.test(m.name))return;
      var lp=m.loff;
      if(lp+30>u.length||dv.getUint32(lp,true)!==0x04034b50)throw new Error('ซิปเสียหาย');
      var start=lp+30+dv.getUint16(lp+26,true)+dv.getUint16(lp+28,true);
      var raw=u.subarray(start,start+m.csize);
      var p2;
      if(m.method===0)p2=Promise.resolve(raw.slice());
      else if(m.method===8)p2=inflateRaw(raw);
      else throw new Error('ซิปนี้ใช้การบีบอัดที่ยังไม่รองรับ');
      return p2.then(function(data){
        total+=data.length;
        if(total>MAX_ZIP)throw new Error('ไฟล์ในซิปใหญ่เกินไป');
        out.push({name:m.name,data:data});
      });
    });
  });
  return chain.then(function(){return out;});
}
function inflateRaw(u8){
  if(typeof DecompressionStream!=='function')return Promise.reject(new Error('เครื่องนี้แตกซิปไม่ได้ ใส่ไฟล์ .nds โดยตรงแทนค่ะ'));
  var s=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(s).arrayBuffer().then(function(b){return new Uint8Array(b);});
}

function tick(t){
  var st=NDS_PLAYER.status();
  if(st!=='running'){
    /* Reset the clock on pause/loading/background so returning never fast-forwards the game. */
    S.frameAt=null;S.frameDebt=0;
    S.fpsAt=0;S.fpsN=0;
    $('fps').textContent=st==='paused'?'หยุดอยู่':st==='loading'?'กำลังโหลดเซฟ':'FPS --';
  }else if(S.frameAt===null){
    S.frameAt=t;
  }else{
    /* rAF is only the presentation clock. Accumulate elapsed time and step the DS at its own rate. */
    var elapsed=Math.max(0,Math.min(t-S.frameAt,NDS_FRAME_MS*NDS_MAX_FRAME_STEPS));
    S.frameAt=t;
    S.frameDebt+=elapsed;
    var stepped=0;
    while(S.frameDebt+0.001>=NDS_FRAME_MS&&stepped<NDS_MAX_FRAME_STEPS){
      NDS_PLAYER.beforeFrame();
      S.core.runFrame();
      NDS_PLAYER.afterFrame();
      S.frameDebt-=NDS_FRAME_MS;
      stepped++;
    }
    /* Drop excess backlog after a slow/hidden frame; never accelerate to catch up. */
    if(stepped===NDS_MAX_FRAME_STEPS&&S.frameDebt>=NDS_FRAME_MS)S.frameDebt%=NDS_FRAME_MS;
    if(stepped){
      S.img.data.set(S.core.framebuffer());
      /* Upload and split only when the DS core produced a new emulated frame. */
      S.ctx.putImageData(S.img,0,0);
      /* Draw the main display and, when enabled, its opposite-screen preview.
         A hidden preview is marked inactive so it receives no canvas upload. */
      if(S.topCtx&&S.topCanvas&&S.topCanvas.getAttribute('data-nds-active')==='true'){
        S.topCtx.drawImage(S.ctx.canvas,0,0,W,H/2,0,0,W,H/2);
      }
      if(S.bottomCtx&&S.bottomCanvas&&S.bottomCanvas.getAttribute('data-nds-active')==='true'){
        S.bottomCtx.drawImage(S.ctx.canvas,0,H/2,W,H/2,0,0,W,H/2);
      }
    }
    S.fpsN+=stepped;
    if(!S.fpsAt)S.fpsAt=t;
    if(t-S.fpsAt>=1000){
      S.fps=Math.round(S.fpsN*1000/(t-S.fpsAt));
      S.fpsN=0;S.fpsAt=t;
      $('fps').textContent='FPS '+S.fps;
    }
  }
  if(st==='paused'){S.raf=0;return;}
  S.raf=requestAnimationFrame(tick);
}

function openPlay(r){
  S.opening=false;
  S.playId=r.id;
  $('play-title').textContent=r.title;
  $('fps').textContent='FPS --';
  $('play').classList.add('on');
  NDS_PLAYER.start(S.core,r.title,r.id);
  S.fpsAt=0;S.fpsN=0;S.frameAt=null;S.frameDebt=0;
  cancelAnimationFrame(S.raf);
  S.raf=requestAnimationFrame(tick);
}

function closePlay(){
  if(!$('play').classList.contains('on'))return false;
  S.openToken++;S.opening=false;
  cancelAnimationFrame(S.raf);
  S.raf=0;S.frameAt=null;S.frameDebt=0;
  $('play').classList.remove('on');
  NDS_PLAYER.stop();
  S.playId=null;
  return true;
}

function play(id){
  var r=S.roms.filter(function(x){return x.id===id;})[0];
  if(!r || S.opening)return;
  if(!S.core){toast('แกนจำลองยังไม่พร้อม ฉันเปิดให้ไม่ได้ค่ะ');return;}
  S.opening=true;
  var token=++S.openToken;
  // Request fullscreen and unlock audio synchronously in the original game-card tap.
  if(NDS_PLAYER&&typeof NDS_PLAYER.unlockAudio==='function')NDS_PLAYER.unlockAudio();
  if(NDS_PLAYER&&typeof NDS_PLAYER.enterFullscreenFromGesture==='function')NDS_PLAYER.enterFullscreenFromGesture();
  else $('play').classList.add('on');
  get('rom:'+id).then(function(buf){
    if(token!==S.openToken)return;
    if(!buf){S.opening=false;closePlay();toast('ไม่พบข้อมูลของตลับนี้ค่ะ');return;}
    var res=S.core.loadRom(new Uint8Array(buf));
    if(!res.ok){S.opening=false;closePlay();toast(res.msg);return;}
    openPlay(r);
  }).catch(function(e){
    if(token!==S.openToken)return;
    S.opening=false;closePlay();
    toast('อ่านตลับไม่สำเร็จ: '+(e&&e.message?e.message:'เกิดข้อผิดพลาด'));
  });
}

function remove(id){
  if(!confirm('เอาตลับนี้ออกจากชั้นเลยไหมคะ?'))return;
  var keep=S.roms.filter(function(x){return x.id!==id;});
  Promise.all([del('rom:'+id),del('save:'+id),del('state:'+id)]).then(function(){
    S.roms=keep;
    return saveRoms();
  }).then(function(){render();toast('เอาออกแล้วค่ะ');})
    .catch(function(e){toast('ลบไม่สำเร็จ: '+e.message);});
}

/* ---------- คลังตลับ: ส่งออก/นำเข้าเป็นไฟล์ JSON (ตลับ + เซฟ + สถานะ + การตั้งค่า) ---------- */
var LIB_ID=/^[a-z0-9]{1,40}$/, LIB_MAX_ROM=128*1024*1024;
function bytesToB64(buf){
  var u=new Uint8Array(buf), parts=[], CH=0x8000;
  for(var i=0;i<u.length;i+=CH) parts.push(String.fromCharCode.apply(null,u.subarray(i,i+CH)));
  return btoa(parts.join(''));
}
function b64ToU8(s){
  var bin=atob(s), u=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  return u;
}
function exportLibraryText(){
  return Promise.all(S.roms.map(function(r){
    return Promise.all([get('rom:'+r.id),get('save:'+r.id),get('state:'+r.id)]).then(function(v){
      if(!v[0]) throw new Error('ไม่พบไฟล์ตลับ '+r.title);
      return {meta:r,rom:bytesToB64(v[0]),save:v[1]?bytesToB64(v[1]):null,state:v[2]?bytesToB64(v[2]):null};
    });
  })).then(function(items){
    return get('nds:settings').then(function(st){
      var out={format:'nino-nds-library',v:1,exportedAt:Date.now(),roms:items,settings:st||null};
      return JSON.stringify(out);
    });
  });
}
function exportLibrary(){
  return exportLibraryText().then(function(text){
    return new Blob([text],{type:'application/json'});
  });
}
function importLibrary(file){
  return file.text().then(function(t){
    var obj=JSON.parse(t);
    if(!obj||obj.format!=='nino-nds-library'||!Array.isArray(obj.roms)) throw new Error('ไฟล์นี้ไม่ใช่คลังตลับของ NINO');
    obj.roms.forEach(function(it){
      if(!it||!it.meta||!LIB_ID.test(String(it.meta.id))) throw new Error('รหัสตลับในไฟล์ไม่ถูกต้อง');
      if(typeof it.rom!=='string') throw new Error('ไฟล์ตลับ '+it.meta.id+' เสียหาย');
    });
    var jobs=obj.roms.map(function(it){
      var rom=b64ToU8(it.rom);
      if(rom.length>LIB_MAX_ROM) throw new Error('ตลับใหญ่เกินไป');
      return put('rom:'+it.meta.id,rom.buffer)
        .then(function(){return it.save?put('save:'+it.meta.id,b64ToU8(it.save)):null;})
        .then(function(){return it.state?put('state:'+it.meta.id,b64ToU8(it.state)):null;});
    });
    return Promise.all(jobs).then(function(){
      var byId={};
      S.roms.forEach(function(r){byId[r.id]=r;});
      obj.roms.forEach(function(it){byId[it.meta.id]={id:it.meta.id,title:String(it.meta.title||it.meta.id),code:String(it.meta.code||''),size:Number(it.meta.size)||0,name:String(it.meta.name||'')};});
      S.roms=Object.keys(byId).map(function(k){return byId[k];});
      return saveRoms();
    }).then(function(){
      return obj.settings?put('nds:settings',obj.settings):null;
    }).then(function(){
      render();
      toast('นำเข้าคลังตลับแล้วค่ะ ('+obj.roms.length+' เกม)');
      return obj.roms.length;
    });
  });
}
function inNativeApp(){return NDS_NATIVE.inApp();}
function exportLib(){
  if(inNativeApp()&&!NDS_NATIVE.supported()){toast('แอปรุ่นนี้ยังบันทึกไฟล์ไม่ได้ค่ะ อัปเดตแอปก่อนนะคะ');return;}
  if(inNativeApp()){
    exportLibraryText().then(function(text){
      var n=NDS_NATIVE.saveText('NINO-nds-library.json','application/json',text);
      if(!n){toast('แอปรุ่นนี้ยังบันทึกไฟล์ไม่ได้ค่ะ อัปเดตแอปก่อนนะคะ');return;}
      return n.then(function(r){toast(r.saved?'บันทึกคลังตลับแล้วค่ะ':'ยังไม่ได้บันทึก: '+r.why);});
    }).catch(function(e){toast('ส่งออกไม่สำเร็จ: '+e.message);});
    return;
  }
  exportLibrary().then(function(blob){
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download='NINO-nds-library.json';
    document.body.appendChild(a); a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1000);
    toast('ส่งออกคลังตลับแล้วค่ะ');
  }).catch(function(e){toast('ส่งออกไม่สำเร็จ: '+e.message);});
}
window.NDS_LIBRARY={exportLibrary:exportLibrary,importLibrary:importLibrary};

function bind(){
  document.addEventListener('click',function(e){
    var t=e.target;
    if(t.closest&&t.closest('#lib-export')){exportLib();return;}
    var p=t.closest&&t.closest('[data-play]');
    if(p){play(p.getAttribute('data-play'));return;}
    var d=t.closest&&t.closest('[data-del]');
    if(d){remove(d.getAttribute('data-del'));return;}
    var o=t.closest&&t.closest('[data-act="out"]');
    if(o){closePlay();return;}
  });
  document.addEventListener('change',function(e){
    var t=e.target;
    if(!t.files||!t.files.length)return;
    var files=Array.prototype.slice.call(t.files);
    t.value='';
    if(t.id==='add'){routeFiles(files);return;}
    if(t.id==='lib-file'){importLibrary(files[0]).catch(function(e){toast('นำเข้าไม่สำเร็จ: '+e.message);});return;}
  });
  /* ลากไฟล์ตลับหรือซิปมาวางได้ทั้งหน้า */
  document.addEventListener('dragover',function(e){
    if(e.dataTransfer&&Array.prototype.indexOf.call(e.dataTransfer.types||[],'Files')>=0)e.preventDefault();
  });
  document.addEventListener('drop',function(e){
    if(!e.dataTransfer||!e.dataTransfer.files||!e.dataTransfer.files.length)return;
    e.preventDefault();
    routeFiles(e.dataTransfer.files);
  });
  document.addEventListener('visibilitychange',function(){if(document.hidden)closePlay();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&closePlay())e.preventDefault();});
}

window.ndsBack=function(){return closePlay();};

function init(){
  var cv=$('screen');
  cv.width=W;cv.height=H;
  S.ctx=displayContext(cv);
  if(!S.ctx)throw new Error('Canvas 2D is unavailable');
  S.img=S.ctx.createImageData(W,H);
  var top=$('screen-top'),bottom=$('screen-bottom');
  S.topCanvas=top;S.bottomCanvas=bottom;
  S.topCtx=displayContext(top);
  S.bottomCtx=displayContext(bottom);
  bind();
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});
  Promise.all([loadRoms(),NDS_PLAYER.init({get:get,put:put,toast:toast})]).then(function(){render();return startCore();}).then(function(){render();}).catch(function(e){
    S.coreErr=e&&e.message?e.message:String(e);
    render();
  });
}
init();
})();
