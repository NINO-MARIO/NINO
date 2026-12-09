// มิ้ม | เทสต์ความรู้ภาษาไทยระดับประถม ช่วงที่ 1 (พยัญชนะ สระ วรรณยุกต์)
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['mim/data/thai-primary.js', 'mim/engine/57-primary.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const D = ctx.NINO_THAI_PRIMARY, P = ctx.NINO.Primary;
let ok = 0, bad = 0;
function check(name, fn) {
  try { fn(); ok++; console.log('  ok  ' + name); }
  catch (e) { bad++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('== มิ้ม ความรู้ภาษาไทยระดับประถม ช่วงที่ 1');
check('พยัญชนะ 44 ตัว เรียงตามลำดับ ก ถึง ฮ', () => {
  assert.strictEqual(D.consonants.length, 44);
  assert.strictEqual(D.consonants[0].ch, 'ก');
  assert.strictEqual(D.consonants[43].ch, 'ฮ');
  assert.strictEqual(D.consonants[43].name, 'ฮ นกฮูก');
});
check('พยัญชนะ ก ตอบชื่อและลำดับ', () => {
  const r = P.answer('กคืออะไร');
  assert.ok(r && r.text.includes('ตัวที่ 1') && r.text.includes('ไก่'), r && r.text);
});
check('พยัญชนะ ฮ ตอบชื่อนกฮูก', () => {
  const r = P.answer('ฮชื่ออะไร');
  assert.ok(r && r.text.includes('นกฮูก') && r.text.includes('ตัวที่ 44'), r && r.text);
});
check('ถามเสียงของพยัญชนะ', () => {
  const r = P.answer('กออกเสียงยังไง');
  assert.ok(r && r.text.startsWith('พยัญชนะ ก ออกเสียง'), r && r.text);
});
check('สระอา ตอบเสียงยาวและตัวอย่างกา', () => {
  const r = P.answer('สระอาคืออะไร');
  assert.ok(r && r.text.includes('เสียงยาว') && r.text.includes('กา'), r && r.text);
});
check('ทุกสระที่มีในตารางต้องมีตัวอย่างและเสียง', () => {
  for (const v of D.vowels) {
    assert.ok(v.sound && v.example, v.name);
  }
});
check('วรรณยุกต์ 4 รูปพร้อมชื่อ', () => {
  assert.strictEqual(D.tones.length, 4);
  const r = P.answer('ไม้เอกคืออะไร');
  assert.ok(r && r.text.includes('ไม้เอก'), r && r.text);
});
check('ไม่เดาเมื่อไม่อยู่ในตาราง', () => {
  assert.strictEqual(P.answer('กินคืออะไร'), null);
  assert.strictEqual(P.answer('ก็อปคืออะไร'), null);
});
console.log('\nผ่าน ' + ok + ' ไม่ผ่าน ' + bad);
process.exit(bad ? 1 : 0);
