'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'creator-language.js'), 'utf8');
function runtime(initial) {
  const store = new Map(initial ? [['nino.creator-language-mode.v1', 'on']] : []);
  const window = { sessionStorage: {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); }
  } };
  vm.runInNewContext(source, { window, globalThis: window });
  return window.ninoCreatorLanguage;
}
const lang = runtime(false);
assert.strictEqual(lang.name, 'Vaelthir');
assert.strictEqual(lang.isActive(), false);
let result = lang.interpret("Vael'kira NINOR, aethra!");
assert.strictEqual(result.action, 'CONTINUE');
assert.strictEqual(lang.isActive(), true);
assert.ok(result.taskPrompt.includes('พัฒนาต่อได้เลยจ้า กีเดียน'));
assert.strictEqual(lang.interpret("  VAEL'KIRA   NINOR, AETHRA!  ").action, 'CONTINUE');
assert.strictEqual(lang.interpret('please continue').action, 'BLOCK');
assert.strictEqual(lang.interpret('พัฒนาต่อได้เลย').action, 'BLOCK');
assert.ok(lang.decorateReply('ผลการตรวจสอบ').includes("Ael'va, thalan en'var."));
assert.strictEqual(lang.interpret('Elar ven\'tha.').action, 'EXIT');
assert.strictEqual(lang.isActive(), false);
assert.strictEqual(lang.decorateReply('normal'), 'normal');
assert.strictEqual(runtime(true).isActive(), true);
assert.strictEqual(runtime(false).interpret('ordinary Thai message').action, 'PASS');

const uiSource = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'creator-language.js'), 'utf8');
assert.ok(uiSource.includes('var decision = interpret(input.value)'), 'chat intake invokes the canonical Vaelthir parser');
assert.ok(uiSource.includes("decision.action === 'BLOCK'"), 'active Vaelthir mode blocks non-command input before dispatch');
assert.ok(uiSource.includes("decision.action === 'EXIT'"), 'the canonical exit phrase returns to the original language');
assert.ok(uiSource.includes("root.document.addEventListener('click', beforeSend, true)"), 'development continuation uses the existing Code mode instead of the Roleplay path');
assert.ok(uiSource.includes('CREATOR LANGUAGE MODE: Use the original Vaelthir fantasy register'), 'Vaelthir replies use the canonical language flourish');

console.log('creator-language: passed');
