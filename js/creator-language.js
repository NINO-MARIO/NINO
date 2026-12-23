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
  function notify(message) {
    if (typeof root.toast === 'function') root.toast(message, 'warn');
    else if (root.console && typeof root.console.warn === 'function') root.console.warn(message);
  }
  function beforeSend(event) {
    var target = event.target;
    var sendClick = event.type === 'click' && target && target.closest && target.closest('#btn-send');
    var sendShortcut = event.type === 'keydown' && target && target.id === 'prompt-input' &&
      event.key === 'Enter' && (event.ctrlKey || event.metaKey);
    if (!sendClick && !sendShortcut) return;
    var input = root.document && root.document.getElementById('prompt-input');
    if (!input) return;
    var decision = interpret(input.value);
    if (decision.action === 'PASS') return;
    if (decision.action === 'BLOCK') {
      event.preventDefault();
      event.stopImmediatePropagation();
      notify("Vaelthir mode: ใช้ได้เฉพาะ '" + ENTER + "' เพื่อดำเนินงานต่อ หรือ '" + EXIT + "' เพื่อกลับภาษาเดิม");
      return;
    }
    if (decision.action === 'EXIT') {
      event.preventDefault();
      event.stopImmediatePropagation();
      input.value = '';
      input.dispatchEvent(new root.Event('input', { bubbles: true }));
      notify("Elar ven'tha. กลับสู่ภาษาเดิมแล้ว");
      return;
    }
    if (decision.action === 'CONTINUE') {
      input.value = decision.taskPrompt;
      input.dispatchEvent(new root.Event('input', { bubbles: true }));
      if (typeof currentCharacter !== 'undefined' && currentCharacter.mode === 'roleplay' &&
          typeof setMode === 'function' && typeof handleUserSend === 'function') {
        event.preventDefault();
        event.stopImmediatePropagation();
        Promise.resolve(setMode('code', true)).then(function () {
          handleUserSend();
        }).catch(function () {
          notify('Vaelthir: ไม่สามารถเปลี่ยนไปยัง Code mode ได้ จึงหยุดคำสั่งไว้ก่อน');
        });
      }
    }
  }
  if (root.document && typeof root.document.addEventListener === 'function') {
    root.document.addEventListener('click', beforeSend, true);
    root.document.addEventListener('keydown', beforeSend, true);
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
