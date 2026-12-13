(function(){var N=window.ninoLocal,LS=localStorage;
function rnd(){return N.endpoint.newKey();}
function key(){var k=LS.getItem('nino.local.key');if(!k){k=rnd();LS.setItem('nino.local.key',k);}return k;}
function isOn(){try{return getCfg().provider==='local';}catch(e){return false;}}
function lm(){return isOn()||LS.getItem('nino.focus')==='l';}
function enable(){var c=getCfg();if(c.provider!=='local')LS.setItem('nino.local.prev',c.provider||'gemini');c.provider='local';c.localApiKey=key();c.localModel=N.endpoint.cfg().model||'';setCfg(c);if(typeof setStatus==='function')setStatus('on','พร้อม (Local AI)');}
function disable(){var c=getCfg(),p=LS.getItem('nino.local.prev')||'gemini';c.provider=p==='local'?'gemini':p;setCfg(c);if(typeof setStatus==='function')setStatus('','ใช้คลาวด์');}
function regen(){LS.setItem('nino.local.key',rnd());if(isOn()){var c=getCfg();c.localApiKey=key();setCfg(c);}return key();}
var ALLOW=/^(write_file|read_file|find_text|list_files|list_functions|get_diagnostics|replace_function|update_memory|stream_append|ask_user|skill_index|skill_read|skill_note|skill_new|sh|edit_batch|multi|outline|grep_files|read_range|undo|progress_check)$/,PROT=/(^|\s)(write|append|rm|mv)\s[^\n]*(home\/|skills\/system\/)/;
var dt=window.dispatchTool;window.dispatchTool=async function(c){if(isOn()){var n=String(c&&c.name||''),a=(c&&c.args)||{};if(!ALLOW.test(n)||(n==='sh'&&PROT.test(String(a.cmd||a.command||''))))return{ok:false,result:null,error:'โหมด Local AI: ไม่อนุญาต '+n+' — พื้นที่ระบบของแอปถูกล็อกกันโมเดลเล็กทำระบบรวน งานแก้ระบบให้สลับไปใช้คลาวด์'};}return dt.apply(this,arguments);};
var phk=window.providerHasKey;if(typeof phk==='function')window.providerHasKey=function(c){return lm()?true:phk.apply(this,arguments);};
var hc=window.healthCheck;if(typeof hc==='function')window.healthCheck=async function(){if(lm()){if(typeof setStatus==='function')setStatus('on','พร้อม (Local AI)');return true;}return hc.apply(this,arguments);};
var em=window.ensureModelPool;if(typeof em==='function')window.ensureModelPool=async function(){if(lm())return;return em.apply(this,arguments);};
N.key={get:key,enable:enable,disable:disable,regen:regen,isOn:isOn};})();
