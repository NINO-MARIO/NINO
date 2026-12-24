#!/usr/bin/env node
/* ตรวจค่าและชื่อคีย์ในไฟล์ JSON ทั้งโปรเจกต์ ไม่ให้มีอักขระแปลกปลอม (ดูบันทึก L3)
   กติกา: ค่าภาษาไทยต้องมีเฉพาะอักขระไทย ละติน ตัวเลข และสัญลักษณ์พื้นฐาน
   ที่อนุญาต: ไทย (U+0E00-0E7F), ASCII ที่พิมพ์ได้และช่องว่าง, สัญลักษณ์ที่โปรเจกต์ใช้จริง (· ลูกศร และปุ่มนำทาง ≡ ▢ ◁ ของ Flux-Sim),
   เครื่องหมายวรรคตอนทั่วไป (U+2010-2027, U+2030-205E)
   อักขระอื่น เช่น จีน เกาหลี ซีริลลิก หรืออักขระไม่แสดงผล (U+200B-200F, U+FEFF) จะถูกจับ
   ข้าม node_modules และ .git
   รัน: node tools/lessons/lint-thai-json.js  (ออก 1 ถ้าพบ) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const SKIP = new Set(['node_modules', '.git']);
const ALLOWED = /^[฀-๿\\p{Script=Latin}\u0009\u000A\u000D -~ ·‐-‧‰-⁞←-↙≡▢◁]$/u;
const PICTOGRAPH = /^\\p{Extended_Pictographic}$/u;
const EMOJI_JOINER = /^[\\u200D\\uFE0E\\uFE0F]$/u;

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.json')) out.push(p);
  }
  return out;
}

// คืนรายการ { ch, at, text } ของอักขระที่ไม่อนุญาตในทุกค่าและชื่อคีย์ของ JSON.
// Latin Unicode ใช้ได้ตามนโยบาย L3; pictographs อนุญาตเฉพาะ Council reporting icon registry.
function badChars(value, found, rel) {
  const strings = [];
  (function collect(v, keys) {
    if (typeof v === 'string') {
      strings.push({ text: v, allowPictographs:
        rel === 'house/council-visual-registry.json' &&
        keys[0] === 'reporting_icons' && keys[1] === 'mapping' });
    } else if (Array.isArray(v)) v.forEach(x => collect(x, keys));
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        strings.push({ text: k, allowPictographs: false });
        collect(x, [...keys, k]);
      }
    }
  })(value, []);
  for (const item of strings) {
    for (const ch of item.text) {
      const allowed = ALLOWED.test(ch) ||
        (item.allowPictographs && (PICTOGRAPH.test(ch) || EMOJI_JOINER.test(ch)));
      if (!allowed) {
        const at = item.text.indexOf(ch);
        found.push({ ch, at: item.text.slice(Math.max(0, at - 12), at + 12) });
      }
    }
  }
  return found;
}

// Dependency-free regression cases: permit legitimate Unicode only in its intended context.
function selfTest() {
  const has = (value, rel, ch) => badChars(value, [], rel).some(x => x.ch === ch);
  if (badChars({ label: 'Repo Café reporting' }, [], 'tools/file-roles.json').length)
    throw new Error('L3 self-test: Latin-extended letters must be accepted');
  if (badChars({ reporting_icons: { mapping: { 'intj-raven': '🧭' } } }, [], 'house/council-visual-registry.json').length)
    throw new Error('L3 self-test: Council reporting pictograph must be accepted in its allowlisted field');
  if (!has({ label: 'icon 🧭' }, 'house/council-visual-registry.json', '🧭'))
    throw new Error('L3 self-test: pictographs outside reporting_icons.mapping must be rejected');
  if (!has({ reporting_icons: { mapping: { 'intj-raven': '🧭' } } }, 'other.json', '🧭'))
    throw new Error('L3 self-test: pictographs in other JSON files must be rejected');
  if (!has({ label: 'Ж' }, 'tools/file-roles.json', 'Ж'))
    throw new Error('L3 self-test: Cyrillic must remain rejected');
  if (!has({ label: '中' }, 'tools/file-roles.json', '中'))
    throw new Error('L3 self-test: CJK must remain rejected');
  if (!has({ label: 'hidden\\u200Bchar' }, 'tools/file-roles.json', '\\u200B'))
    throw new Error('L3 self-test: zero-width characters must remain rejected');
  if (!has({ reporting_icons: { mapping: { 'intj-raven': 'Ж' } } }, 'house/council-visual-registry.json', 'Ж'))
    throw new Error('L3 self-test: non-pictographic scripts must remain rejected in icon fields');
}
selfTest();

const files = walk(ROOT, []);
let bad = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  let data;
  try { data = JSON.parse(fs.readFileSync(f, 'utf8')); }
  catch (err) { bad++; console.log(rel + ': อ่าน JSON ไม่ได้ (' + err.message + ')'); continue; }
  const found = badChars(data, [], rel);
  if (found.length) {
    bad += found.length;
    for (const x of found.slice(0, 5))
      console.log(rel + ': อักขระ U+' + x.ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + ' ใน "' + x.at + '"');
  }
}
console.log('ตรวจ JSON ' + files.length + ' ไฟล์ · อักขระแปลกปลอม ' + bad + ' ตำแหน่ง');
if (bad) { console.log('ไม่ผ่าน'); process.exit(1); }
console.log('ผ่าน');
