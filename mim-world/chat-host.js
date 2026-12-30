/* Lightweight host adapter for the owner-authored MiM Language Brain bridge. */
(function(root){
  'use strict';
  const NINO=root.NINO||(root.NINO={});
  if(!NINO.ChatNode){
    function ChatNode(){}
    ChatNode.prototype.handleLive=function(){return Promise.resolve();};
    NINO.ChatNode=ChatNode;
  }
  const node=Object.create(NINO.ChatNode.prototype);
  const listeners=new Map();
  const history=[];
  node._cancel=false;
  node.bus={
    on(topic,fn){
      if(!listeners.has(topic))listeners.set(topic,new Set());
      listeners.get(topic).add(fn);
      return ()=>{const set=listeners.get(topic);if(set)set.delete(fn);};
    },
    emit(topic,payload){
      const set=listeners.get(topic);
      if(set)Array.from(set).forEach(fn=>{try{fn(payload);}catch(_){}});
    }
  };
  node.recentTurns=()=>history.slice(-8);
  node.send=(topic,payload)=>{
    if(topic==='chat.llm.stream'&&node._ui&&node._ui.turn===node._mimLanguageTurn){
      try{node._ui.onStream(payload);}catch(_){}
    }
  };
  node.reply=(kind,value,status)=>{
    let finalKind=kind,finalText=String(value==null?'':value),finalStatus=status||'MiM';
    if(kind==='answer'){
      const result=root.MiMAnswerValidator&&root.MiMAnswerValidator.validate(finalText);
      if(!result||!result.ok){
        finalKind='error';
        finalText='คำตอบยังไม่ผ่านตัวตรวจภาษาและนโยบาย ('+(result&&result.code||'VALIDATOR_UNAVAILABLE')+') จึงงดตอบค่ะ';
        finalStatus='Answer Validator · fail-closed';
      }else{
        finalText=result.text;
        finalStatus+=' · ผ่านตัวตรวจภาษา/นโยบาย';
      }
    }
    history.push({asked:String(node._asked||''),text:finalText,kind:finalKind});
    if(history.length>24)history.splice(0,history.length-24);
    if(node._ui&&node._ui.turn===node._mimLanguageTurn){
      try{node._ui.onReply(finalKind,finalText,finalStatus);}catch(_){}
    }
  };
  function preflight(text){
    if(/(?:ใช่หรือไม่|จริงหรือไม่|ถูกหรือไม่|ผิดหรือไม่|ใช่ไหม|จริงไหม|ถูกไหม|ผิดไหม|หรือเปล่า|รึเปล่า|ได้ไหม|มีไหม)\s*[?？]?$/u.test(text))return {
      kind:'decision',
      message:'ยังสรุปว่าใช่หรือไม่ใช่ไม่ได้ค่ะ เพราะ Decision Brain ยังไม่เชื่อมกับโมเดลที่ฝึกและตรวจสอบแล้ว มิ้มจะไม่เดาคำตอบแทนหลักฐาน'
    };
    if(/\d+(?:\.\d+)?\s*[+\-×÷*\/]\s*\d+/u.test(text)||['คำนวณ','ผลบวก','ผลลบ','คูณ','หาร'].some(term=>text.includes(term)))return {
      kind:'math',
      message:'Math Brain ยังไม่เชื่อมกับตัวคำนวณที่ตรวจสอบได้ จึงขอไม่เดาผลคำนวณค่ะ'
    };
    return null;
  }
  root.MiMChatHost=Object.freeze({
    send(text,callbacks){
      const input=String(text==null?'':text).trim();
      if(!input)return Promise.resolve();
      const special=preflight(input);
      if(special){
        if(NINO.MiMLanguageBrain&&typeof NINO.MiMLanguageBrain.supersede==='function')NINO.MiMLanguageBrain.supersede(node);
        node._mimLanguageTurn=(node._mimLanguageTurn||0)+1;
        node._asked=input;
        node._ui={turn:node._mimLanguageTurn,onReply:callbacks&&callbacks.onReply||function(){},onStream:callbacks&&callbacks.onStream||function(){}};
        node.reply('skill',special.message,special.kind==='decision'?'Decision Brain · UNKNOWN':'Math Brain · abstain');
        return Promise.resolve();
      }
      const expected=(node._mimLanguageTurn||0)+1;
      node._ui={turn:expected,onReply:callbacks&&callbacks.onReply||function(){},onStream:callbacks&&callbacks.onStream||function(){}};
      return Promise.resolve(node.handleLive(input));
    },
    cancel(){node.bus.emit('chat.cancel');},
    history(){return node.recentTurns();}
  });
})(typeof globalThis!=='undefined'?globalThis:this);
