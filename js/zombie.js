/* Zombie Warehouse: ปุ่มเปิดเกมในไอเฟรมเต็มจอ แยกต่างหากจาก 168ro (ไม่แตะ js/site168.js)
   ลำดับ: เว็บจริงก่อน ถ้าเข้าถึงได้ (มีห้องออนไลน์และกระดานคะแนน)
   ถ้าเข้าไม่ได้ ใช้สำเนาที่มากับแอป (games/zombie-warehouse/index.html = โหมดฝึกเล่นคนเดียว ไม่ต้องใช้เซิร์ฟเวอร์)
   ไม่มีระบบดาวน์โหลดสำเนาในเครื่อง */
(function(){
var URL_SITE='https://zombie-warehouse.onrender.com/';
var LOCAL='games/zombie-warehouse/index.html';
/* ปลุกเซิร์ฟเวอร์แบบฟรีใช้เวลาประมาณ 30 วินาที จึงรอ 45 วินาทีก่อนขึ้นว่าเปิดไม่ได้ */
var WAIT_MS=45000;
/* เวลาสูงสุดที่รอตรวจว่าเว็บจริงเข้าถึงได้ ถ้าเกินนี้ถือว่าเข้าไม่ได้ */
var PROBE_MS=4000;
var MSG_FIRST='กำลังโหลดเกม รอสักครู่...';
var MSG_FAIL='เปิดเกมไม่ได้ ตรวจการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่';
var CSS='#zombie-root{position:fixed;inset:0;z-index:2147483078;background:#0d0b14;color:#f1e9d8;display:none;flex-direction:column;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
+'#zombie-root.on{display:flex}'
+'#zombie-root.zw-full{padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}'
+'#zombie-root .zw-top{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:8px 12px;background:#14111a;border-bottom:1px solid #2b2437;font-size:14px}'
+'#zombie-root.zw-full .zw-top{display:none}'
+'#zombie-root .zw-title{font-weight:600;color:#ffe08a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
+'#zombie-root .zw-note{color:#a99bb8;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-left:auto;margin-right:8px}'
+'#zombie-root .zw-acts{display:flex;align-items:center;gap:8px;flex:none}'
+'#zombie-root button,#zombie-root .zw-link{background:#272030;border:1px solid #3a3145;color:#fbf7fd;border-radius:8px;padding:8px 12px;font-size:14px;min-height:44px;min-width:44px;flex:none;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}'
+'#zombie-root .zw-stage{position:relative;flex:1;min-height:0}'
+'#zombie-root iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#0d0b14}'
+'#zombie-root .zw-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#a99bb8;font-size:14px;pointer-events:none;text-align:center;padding:16px}'
+'#zombie-root .zw-msg.done{display:none}'
+'#zombie-root .zw-exit{display:none;position:absolute;z-index:3;top:calc(env(safe-area-inset-top,0px) + .5rem);left:calc(env(safe-area-inset-left,0px) + .5rem);width:44px;height:44px;padding:0;border-radius:50%;background:rgba(13,11,20,.6);border:1px solid rgba(241,233,216,.55);color:#fbf7fd;opacity:.8}'
+'#zombie-root.zw-full .zw-exit{display:flex}'
+'#zombie-root .zw-exit:hover,#zombie-root .zw-exit:focus,#zombie-root .zw-exit:active{opacity:1}';
var ICON_FULL='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
var ICON_EXIT='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
var ICON_DOCK='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3L19 19M21 3L5 19M5 9L9 5M15 5L19 9"/></svg>';

var root=null, frame=null, msg=null, watch=null;
var loaded=false, opened=false;
/* false once the native app refuses the "immersive" op (an APK older than bridge 3) */
var immersiveOk=true;

function $(i){return document.getElementById(i);}

function css(){
  if($('zombie-css'))return;
  var s=document.createElement('style');
  s.id='zombie-css';
  s.textContent=CSS;
  document.head.appendChild(s);
}

/* สร้างหน้าต่างครั้งเดียว ไม่ทำลายทิ้งตอนปิด */
function ensure(){
  if(root)return;
  css();
  root=document.createElement('div');
  root.id='zombie-root';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-label','Zombie Warehouse');
  root.innerHTML='<div class="zw-top"><span class="zw-title">Zombie Warehouse</span>'
    +'<span class="zw-note" id="zw-note">กำลังเตรียม...</span>'
    +'<span class="zw-acts">'
    +'<button id="zw-full" type="button" aria-label="เต็มจอ" aria-pressed="false" title="เต็มจอ">'+ICON_FULL+'</button>'
    +'<a class="zw-link" href="'+URL_SITE+'" target="_blank" rel="noopener noreferrer">เปิดในเบราว์เซอร์</a>'
    +'<button id="zw-close" type="button" aria-label="ซ่อนเกม">ปิด</button></span></div>'
    +'<div class="zw-stage"><div class="zw-msg" id="zw-msg">'+MSG_FIRST+'</div>'
    +'<iframe id="zw-frame" title="Zombie Warehouse" sandbox="allow-scripts allow-forms allow-popups" referrerpolicy="no-referrer" allow="fullscreen; autoplay"></iframe></div>'
    +'<button id="zw-exit" type="button" class="zw-exit" aria-label="ออกจากเต็มจอ" title="ออกจากเต็มจอ">'+ICON_EXIT+'</button>';
  document.body.appendChild(root);
  frame=$('zw-frame');
  frame.name='zw-frame';
  msg=$('zw-msg');
  frame.addEventListener('load',function(){
    /* โหลดครั้งแรกเสร็จแล้ว หลังจากนี้ไม่ตั้ง src ใหม่ */
    loaded=true;
    msg.classList.add('done');
    clearTimeout(watch);
  });
  $('zw-close').addEventListener('click',close);
  $('zw-full').addEventListener('click',toggleFull);
  $('zw-exit').addEventListener('click',function(){setFull(false);});
}

function setFull(on){
  if(!root)return;
  on=!!on;
  root.classList.toggle('zw-full',on);
  var b=$('zw-full');
  if(b)b.setAttribute('aria-pressed',on?'true':'false');
}

function toggleFull(){
  if(root)setFull(!root.classList.contains('zw-full'));
}

/* ส่งต่อไปยังแอป (ซ่อนแถบระบบ) ใช้ op เดียวกับเกม เพื่อให้ปุ่มย้อนกลับของ Android ถูกส่งมาที่หน้านี้ */
function nativeImmersive(on){
  var NN=window.ninoNative;
  if(!immersiveOk||!NN||typeof NN.call!=='function')return;
  try{
    var p=NN.call('immersive',{on:!!on});
    if(p&&typeof p.catch==='function')p.catch(function(){immersiveOk=false;});
  }catch(e){immersiveOk=false;}
}

function musicPause(){var m=window.ninoMusic;if(m&&typeof m.pauseForGame==='function')m.pauseForGame();}
function musicResume(){var m=window.ninoMusic;if(m&&typeof m.resumeAfterGame==='function')m.resumeAfterGame();}

function check(){
  if(loaded)return;
  msg.textContent=MSG_FAIL;
  msg.classList.remove('done');
}

/* เว็บจริงเข้าถึงได้หรือไม่ (ไม่ดูเนื้อหา แค่ดูว่าเครือข่ายตอบกลับภายในเวลาที่กำหนด) */
function reachable(){
  var ctl=typeof AbortController==='function'?new AbortController():null;
  var t=setTimeout(function(){if(ctl)ctl.abort();},PROBE_MS);
  return fetch(URL_SITE,{mode:'no-cors',cache:'no-store',signal:ctl?ctl.signal:undefined})
    .then(function(){clearTimeout(t);return true;})
    .catch(function(){clearTimeout(t);return false;});
}

/* เว็บจริงก่อน ถ้าเข้าไม่ได้ใช้สำเนาในแอป ถ้าไม่มีสำเนาก็ใช้เว็บจริงต่อไป (แล้วจะขึ้นว่าเปิดไม่ได้) */
function pickSrc(){
  return reachable().then(function(live){
    if(live)return URL_SITE;
    return fetch(LOCAL,{cache:'no-cache'}).then(function(r){return r.ok?LOCAL:URL_SITE;}).catch(function(){return URL_SITE;});
  });
}

function setNote(t){var n=$('zw-note');if(n)n.textContent=t;}

function startFrame(){
  pickSrc().then(function(src){
    setNote(src===LOCAL?'เปิดจากสำเนาที่มากับแอป':'เปิดจากเว็บจริง ต้องมีอินเทอร์เน็ต');
    frame.setAttribute('src',src);
    watch=setTimeout(check,WAIT_MS);
  });
}

function open(){
  ensure();
  setFull(false);
  if(!opened){
    /* ครั้งแรกเท่านั้นที่ตั้ง src และเริ่มนับเวลารอ */
    opened=true;
    startFrame();
  }
  root.classList.add('on');
  nativeImmersive(true);
  musicPause();
}

/* ซ่อนอย่างเดียว ไม่เปลี่ยน src ของไอเฟรม ความคืบหน้าในเกมยังอยู่ */
function close(){
  if(!root)return;
  root.classList.remove('on');
  setFull(false);
  nativeImmersive(false);
  musicResume();
}

function back(){
  if(!root||!root.classList.contains('on'))return false;
  if(root.classList.contains('zw-full')){setFull(false);return true;}
  close();
  return true;
}

function onKey(e){
  if(e.key!=='Escape')return;
  if(back()){e.preventDefault();e.stopImmediatePropagation();}
}

/* ต่อกับตัวจัดการปุ่มย้อนกลับของเกม: ให้หน้านี้จัดการก่อน ถ้าไม่ได้เปิดอยู่จึงส่งต่อให้เกมตามเดิม */
function chainGameBack(){
  var G=window.ninoOutlaw;
  if(!G||typeof G.back!=='function'||G.__zombieChained)return;
  var prev=G.back;
  G.back=function(){
    if(back())return true;
    return prev();
  };
  G.__zombieChained=true;
}

function dock(){
  if($('btn-zombie'))return;
  var anchor=$('btn-site168')||$('btn-outlaw')||$('btn-amongai')||$('btn-scenes');
  if(!anchor||!anchor.parentNode)return;
  var b=document.createElement('button');
  b.id='btn-zombie';
  b.type='button';
  b.className='nino-iconbtn';
  b.setAttribute('aria-label','เปิด Zombie Warehouse');
  b.innerHTML=ICON_DOCK;
  b.addEventListener('click',open);
  anchor.parentNode.insertBefore(b,anchor.nextSibling);
}

function run(){dock();chainGameBack();}
document.addEventListener('keydown',onKey);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
new MutationObserver(run).observe(document.documentElement,{childList:true,subtree:true});
window.ninoZombie={open:open,close:close,back:back,isLoaded:function(){return loaded;}};
})();
