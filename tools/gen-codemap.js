#!/usr/bin/env node
/* แผนที่โค้ดอัตโนมัติ → house/CODEMAP.md
   อ่านจากไฟล์จริงอย่างเดียว: บทบาท (tools/file-roles.json) จำนวนบรรทัด ชื่อระดับบนสุด
   ลำดับ <script> ใน index.html และ op ของสะพาน native (NativeBridge.kt)
   ไม่มีเวลาหรือค่าที่เปลี่ยนตามเครื่อง จึงได้ผลเหมือนเดิมทุกครั้งที่โค้ดเหมือนเดิม
   รัน: node tools/gen-codemap.js            (พิมพ์ออกหน้าจอ)
        node tools/gen-codemap.js --write    (เขียน house/CODEMAP.md)
   ด่าน tools/check.js เทียบไฟล์กับผลนี้ทุกครั้ง จึงต้องสร้างใหม่ทุกครั้งที่โค้ดเปลี่ยน */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT_DEFAULT = path.resolve(__dirname, '..');
const MAX_NAMES = 12;
const JS_RE = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:var|let|const)\s+([A-Za-z_$][\w$]*)/gm;
const KT_RE = /^ {0,4}(?:(?:private|internal|public|override|suspend|inline)\s+)*(?:fun|class|object)\s+([A-Za-z_]\w*)/gm;

function entries(root, dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function kotlinFiles(root, dir, out) {
  for (const e of entries(root, dir)) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) kotlinFiles(root, rel, out);
    else if (e.name.endsWith('.kt')) out.push(rel);
  }
  return out;
}

function collect(root) {
  const plain = (dir, keep) => entries(root, dir)
    .filter(e => e.isFile() && keep(e.name))
    .map(e => (dir === '.' ? '' : dir + '/') + e.name);
  return [
    ['หน้าแอป (ระดับบนสุด)', plain('.', n => n.endsWith('.js'))],
    ['js/ (ชั้นแอป)', plain('js', n => n.endsWith('.js'))],
    ['mim/ (มิ้ม ไม่รวมไฟล์น้ำหนัก)', plain('mim', n => n.endsWith('.js') && !/-weights\.js$/.test(n))],
    ['Kotlin (Android)', kotlinFiles(root, 'android/app/src/main/java', [])],
  ];
}

function roleOf(roles, f) {
  if (roles[f]) return roles[f];
  let best = null;
  for (const k of Object.keys(roles)) {
    if (k.endsWith('/') && f.startsWith(k) && (!best || k.length > best.length)) best = k;
  }
  return best ? roles[best] : null;
}

function topNames(src, re) {
  const seen = [];
  const r = new RegExp(re.source, re.flags);
  let m;
  while ((m = r.exec(src))) {
    const n = m[1] || m[2];
    if (n && !seen.includes(n)) seen.push(n);
  }
  const shown = seen.slice(0, MAX_NAMES).join(', ');
  return seen.length > MAX_NAMES ? shown + ' … (+' + (seen.length - MAX_NAMES) + ')' : shown;
}

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const countLines = src => (src.length ? src.replace(/\n$/, '').split('\n').length : 0);

function build(root) {
  const roles = JSON.parse(fs.readFileSync(path.join(root, 'tools/file-roles.json'), 'utf8'));
  const groups = collect(root);
  const out = [
    '# แผนที่โค้ด (สร้างอัตโนมัติ — ห้ามแก้มือ)', '',
    'สร้างด้วย `node tools/gen-codemap.js --write` · ด่าน `tools/check.js` เทียบทุกครั้ง · บทบาทมาจาก `tools/file-roles.json`', '',
  ];

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [];
  const sre = /<script\b[^>]*\bsrc="([^"]+)"/g;
  let m;
  while ((m = sre.exec(html))) scripts.push(m[1]);
  out.push('## ลำดับโหลดใน index.html — ' + scripts.length + ' รายการ', '');
  scripts.forEach((s, i) => out.push((i + 1) + '. `' + s + '`'));
  out.push('');

  let totalFiles = 0, totalLines = 0;
  for (const [title, list] of groups) {
    out.push('## ' + title + ' — ' + list.length + ' ไฟล์', '');
    out.push('| ไฟล์ | บทบาท | บรรทัด | ชื่อระดับบนสุด |', '|---|---|---:|---|');
    for (const f of list) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      const lines = countLines(src);
      const role = roleOf(roles, f);
      const names = topNames(src, f.endsWith('.kt') ? KT_RE : JS_RE);
      out.push('| `' + f + '` | ' + cell(role || '—') + ' | ' + lines + ' | ' + cell(names || '—') + ' |');
      totalFiles++;
      totalLines += lines;
    }
    out.push('');
  }

  const nbFile = groups.flatMap(g => g[1]).find(f => f.endsWith('NativeBridge.kt'));
  const ops = nbFile
    ? [...new Set([...fs.readFileSync(path.join(root, nbFile), 'utf8').matchAll(/^\s*"([\w.]+)"\s*->/gm)].map(x => x[1]))].sort()
    : [];
  out.push('## ops ของสะพาน native (NativeBridge.kt) — ' + ops.length + ' op', '');
  out.push(ops.map(o => '`' + o + '`').join(' · ') || '—', '');
  out.push('รวม ' + totalFiles + ' ไฟล์ · ' + totalLines + ' บรรทัด', '');
  return out.join('\n');
}

module.exports = { build };

if (require.main === module) {
  const out = build(ROOT_DEFAULT);
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(ROOT_DEFAULT, 'house/CODEMAP.md'), out);
    console.log('เขียน house/CODEMAP.md แล้ว (' + out.length + ' ตัวอักษร)');
  } else {
    process.stdout.write(out);
  }
}
