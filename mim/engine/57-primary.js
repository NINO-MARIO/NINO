/* มิ้ม | 57-primary
 * ตอบความรู้ภาษาไทยระดับประถมจากตารางที่ตรวจแล้ว (mim/data/thai-primary.js) แบบกฎตายตัว
 *   - "ก คืออะไร" / "ก ชื่ออะไร"           -> ชื่อและชั้นอักษรของพยัญชนะ
 *   - "ก ออกเสียงอย่างไร"                  -> เสียงของพยัญชนะ
 *   - "สระอา คืออะไร" / "สระอาออกเสียง..."  -> เสียงและตัวอย่างของสระ
 *   - "ไม้เอกคืออะไร"                       -> ชื่อและเสียงของวรรณยุกต์
 * ไม่เดา: ถ้าคำถามไม่ตรงรูปแบบหรือไม่อยู่ในตาราง คืน null ให้ชั้นอื่นตอบต่อ
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  const DATA = root.NINO_THAI_PRIMARY;

  const ASK_RE = /^(.+?)(คืออะไร|ชื่ออะไร|ออกเสียงยังไง|ออกเสียงอย่างไร|อ่านยังไง|อ่านอย่างไร|อ่านว่าอะไร)\??$/;
  const CONS_RE = /^พยัญชนะ?([ก-ฮ])$/;

  function consonantAnswer(c, i) {
    const pos = i + 1;
    const cls = c.cls === 'สูง' ? 'อักษรสูง' : c.cls === 'กลาง' ? 'อักษรกลาง' : 'อักษรต่ำ';
    return c.ch + ' เป็นพยัญชนะไทยตัวที่ ' + pos + ' ชื่อ ' + c.name.split(' ').slice(1).join(' ') + ' เป็น' + cls + ' ค่ะ';
  }

  function soundOf(c) {
    return 'พยัญชนะ ' + c.ch + ' ออกเสียง ' + c.sound + ' ค่ะ';
  }

  function vowelAnswer(v) {
    return v.name + ' ' + v.sound + ' ตัวอย่างคำเช่น ' + v.example + ' ค่ะ';
  }

  function toneAnswer(t) {
    return t.name + ' (' + t.mark + ') ทำให้วรรณยุกต์เป็น' + t.tone + ' ค่ะ';
  }

  // รับข้อความที่ normalize และตัดช่องว่างแล้ว (รูปแบบเดียวกับที่ 53-skills ส่งมา)
  function answer(c) {
    if (!DATA || !c) return null;
    const m = ASK_RE.exec(c);
    if (!m) return null;
    let key = m[1];
    const isSound = /ออกเสียง|อ่าน/.test(m[2]);
    const cm = CONS_RE.exec(key);
    if (cm) key = cm[1];

    if (key.length === 1) {
      const i = DATA.consonants.findIndex(function (x) { return x.ch === key; });
      if (i >= 0) return { id: 'primary', text: isSound ? soundOf(DATA.consonants[i]) : consonantAnswer(DATA.consonants[i], i) };
    }
    const v = DATA.vowels.find(function (x) { return x.name === key || x.name === 'สระ' + key; });
    if (v) return { id: 'primary', text: vowelAnswer(v) };
    const t = DATA.tones.find(function (x) { return x.name === key; });
    if (t) return { id: 'primary', text: toneAnswer(t) };
    return null;
  }

  NINO.Primary = { answer: answer };
})(typeof globalThis !== 'undefined' ? globalThis : this);
