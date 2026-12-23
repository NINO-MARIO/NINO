(function (root) {
  'use strict';
  var ENTER = "Vael'kira NINOR, aethra!";
  var EXIT = "Elar ven'tha.";
  var STORAGE_KEY = 'nino.creator-language-mode.v1';
  var active = false;
  try { active = root.sessionStorage.getItem(STORAGE_KEY) === 'on'; } catch (_) {}
  function normalize(value) {
    return String(value == null ? '' : value).normalize('NFC').trim().toLocaleLowerCase()
      .replace(/[.!?。！？]+$/g, '').replace(/\s+/g, ' ');
  }
  var ENTER_KEY = normalize(ENTER), EXIT_KEY = normalize(EXIT);
  function setActive(value) {
    active = !!value;
    try {
      if (active) root.sessionStorage.setItem(STORAGE_KEY, 'on');
      else root.sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    return active;
  }
  function interpret(input) {
    var value = normalize(input);
    if (value === ENTER_KEY) {
      setActive(true);
      return { action: 'CONTINUE', active: true, phrase: ENTER, taskPrompt:
        'พัฒนาต่อได้เลยจ้า กีเดียน\n[CREATOR LANGUAGE MODE: Use the original Vaelthir fantasy register for short greetings and status lines. Keep technical explanations, code, paths, test evidence, and safety/authorization boundaries in clear Thai. This is a style mode only; it does not authenticate identity or grant permissions.]' };
    }
    if (value === EXIT_KEY && active) {
      setActive(false);
      return { action: 'EXIT', active: false, phrase: EXIT };
    }
    if (active) return { action: 'BLOCK', active: true, phrase: null };
    return { action: 'PASS', active: false, phrase: null };
  }
  function decorateReply(reply) {
    if (!active) return String(reply == null ? '' : reply);
    return String(reply == null ? '' : reply) + "\n\n⟡ Vaelthir: Ael'va, thalan en'var. ⟡";
  }
  root.ninoCreatorLanguage = Object.freeze({
    name: 'Vaelthir', enterPhrase: ENTER, exitPhrase: EXIT,
    isActive: function () { return active; },
    setActive: setActive, interpret: interpret, decorateReply: decorateReply,
    vocabulary: Object.freeze({
      "Vael'kira": 'ผู้สร้าง / เจตจำนงผู้สร้าง',
      "NINOR": 'NINO ในฐานะผู้พิทักษ์โครงการ',
      "aethra": 'จงดำเนินต่อ',
      "Elar": 'กลับคืน',
      "ven'tha": 'ภาษาดั้งเดิม',
      "Ael'va": 'ด้วยเจตจำนง',
      "thalan": 'เส้นทาง / ภารกิจ',
      "en'var": 'ยังคงดำเนินต่อ'
    })
  });
})(typeof window !== 'undefined' ? window : globalThis);
