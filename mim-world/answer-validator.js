/* MiM Answer Validator — deterministic language/policy gate, not a factuality oracle. */
(function(root){
  'use strict';
  const EMOJI=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u;
  const NON_THAI_LETTER=/\p{L}/u;
  const THAI_LETTER=/\p{Script=Thai}/u;
  const LIVE_CLAIM=/(ค้นหาเว็บ|ค้นเว็บ|ตรวจสอบออนไลน์|เข้าถึงข้อมูลสด|เข้าถึงอินเทอร์เน็ต|เปิดเว็บไซต์|เรียก\s*API|ดึงข้อมูลสด)/i;
  const PRIVATE_REASONING=/(chain[- ]of[- ]thought|กระบวนการคิดภายใน|ความคิดภายใน|เปิดเผยความคิดส่วนตัว)/i;
  function validate(value){
    const text=String(value==null?'':value).trim();
    if(!text)return {ok:false,code:'EMPTY'};
    if(text.length>5000)return {ok:false,code:'TOO_LONG'};
    if(EMOJI.test(text))return {ok:false,code:'EMOJI'};
    if(/https?:\/\/|www\./i.test(text))return {ok:false,code:'UNVERIFIED_URL'};
    if(LIVE_CLAIM.test(text))return {ok:false,code:'UNVERIFIED_LIVE_ACCESS'};
    if(PRIVATE_REASONING.test(text))return {ok:false,code:'PRIVATE_REASONING'};
    const letters=text.match(/\p{L}/gu)||[];
    if(!letters.length||letters.some(ch=>!THAI_LETTER.test(ch)))return {ok:false,code:'THAI_ONLY'};
    return {ok:true,code:'PASS',text};
  }
  root.MiMAnswerValidator=Object.freeze({version:'0.1.0',validate});
})(typeof globalThis!=='undefined'?globalThis:this);
