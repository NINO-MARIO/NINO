(function(){
var SRC='games/nds/index.html';
var CSS='#nds-root{position:fixed;inset:0;z-index:2147483070;background:#14111a;display:none;flex-direction:column;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
+'#nds-root.on{display:flex}'
+'#nds-root .nds-bar{flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;background:#1d1824;border-bottom:2px solid #3a3145;font-size:14px;color:#e9e2ee}'
+'#nds-root .nds-bar button{background:#272030;border:1px solid #3a3145;color:#fbf7fd;border-radius:8px;padding:6px 12px;min-height:36px}'
+'#nds-root iframe{flex:1;width:100%;min-height:0;border:0;background:#14111a}'
+'#nds-root.nds-playing{padding:0!important;background:#f5f0ff}'
+'#nds-root.nds-playing .nds-bar{display:none!important}'
+'#nds-root.nds-playing iframe{position:absolute;inset:0;width:100%;height:100%;min-height:0;flex:none}';
var root=null,frame=null,ext=null,playObserver=null,immersiveDesired=false,immersiveRequest=0;

function setNativeImmersive(on){
  immersiveDesired=!!on;
  var token=++immersiveRequest;
  var native=window.ninoNative;
  if(!native||typeof native.call!=='function')return;
  function apply(info){
    if(token!==immersiveRequest||immersiveDesired!==!!on)return;
    var level=Number(native.bridgeLevel||(info&&info.bridge)||0);
    if(level<3)return;
    try{
      var request=native.call('immersive',{on:!!on});
      if(request&&typeof request.catch==='function')request.catch(function(){});
    }catch(e){}
  }
  if(Number(native.bridgeLevel||0)>=3){apply({});return;}
  if(typeof native.info==='function')native.info().then(apply).catch(function(){});
}

function css(){
  if(document.getElementById('nds-css'))return;
  var s=document.createElement('style');
  s.id='nds-css';
  s.textContent=CSS;
  document.head.appendChild(s);
}

function ensure(){
  if(root)return;
  css();
  root=document.createElement('div');
  root.id='nds-root';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-label','ห้องสมุด NDS');
  root.innerHTML='<div class="nds-bar"><span>ห้องสมุด NDS</span><button type="button" id="nds-close">ปิด</button></div>';
  frame=document.createElement('iframe');
  frame.title='ห้องสมุด NDS';
  frame.allow='fullscreen';
  frame.setAttribute('allowfullscreen','');
  frame.addEventListener('load',watchPlayer);
  root.appendChild(frame);
  document.body.appendChild(root);
  root.querySelector('#nds-close').addEventListener('click',close);
}

function watchPlayer(){
  if(playObserver){playObserver.disconnect();playObserver=null;}
  try{
    var page=frame&&frame.contentDocument;
    var play=page&&page.getElementById('play');
    if(!play){if(root)root.classList.remove('nds-playing');return;}
    function sync(){if(root)root.classList.toggle('nds-playing',play.classList.contains('on'));}
    sync();
    if(typeof window.MutationObserver==='function'){
      playObserver=new window.MutationObserver(sync);
      playObserver.observe(play,{attributes:true,attributeFilter:['class']});
    }
  }catch(e){if(root)root.classList.remove('nds-playing');}
}

function open(){
  ensure();
  if(!frame.getAttribute('src')||frame.getAttribute('src')==='about:blank')frame.setAttribute('src',SRC);
  root.classList.add('on');
  setNativeImmersive(true);
  var m=window.ninoMusic;
  if(m&&typeof m.pauseForGame==='function')m.pauseForGame();
}

function close(){
  if(!root)return;
  root.classList.remove('on');
  root.classList.remove('nds-playing');
  if(playObserver){playObserver.disconnect();playObserver=null;}
  setNativeImmersive(false);
  if(frame)frame.setAttribute('src','about:blank');
  var m=window.ninoMusic;
  if(m&&typeof m.resumeAfterGame==='function')m.resumeAfterGame();
}

function back(){
  if(!root||!root.classList.contains('on'))return false;
  try{
    var w=frame&&frame.contentWindow;
    if(w&&typeof w.ndsBack==='function'&&w.ndsBack())return true;
  }catch(e){}
  close();
  return true;
}

if(window.ninoOutlaw&&typeof window.ninoOutlaw.back==='function'){
  ext=window.ninoOutlaw.back;
  window.ninoOutlaw.back=function(){
    if(back())return true;
    return ext.apply(this,arguments);
  };
}
window.ninoNds={open:open,close:close,back:back};
})();
