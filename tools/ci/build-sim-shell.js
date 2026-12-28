#!/usr/bin/env node
/* Flux-Sim H1: สร้างเปลือกตัวจำลอง (เชลล์) ลงโฟลเดอร์ DEST นอกต้นไม้รีโป
   คัดลอกเฉพาะ index.html, bus.js, manifest.js และเขียน apps.json จาก tools/sim/apps/*.json
   ไม่คัดลอกโค้ดแอปจริงและไม่มีคีย์ใดๆ ใช้ใน Render static site "nino-sim-shell"
   usage: node tools/ci/build-sim-shell.js DEST */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const { appsList } = require(path.join(ROOT, 'tools', 'sim', 'copy-server.js'));

const dest = process.argv[2];
if (!dest) { console.error('usage: node tools/ci/build-sim-shell.js DEST'); process.exit(2); }
const out = path.resolve(dest);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'bus.js', 'manifest.js']) {
  fs.copyFileSync(path.join(ROOT, 'tools', 'sim', f), path.join(out, f));
}
const list = appsList(path.join(ROOT, 'tools', 'sim', 'apps'));
if (!Array.isArray(list) || list.length === 0) { console.error('::error::ไม่พบแอปใน tools/sim/apps'); process.exit(1); }
fs.writeFileSync(path.join(out, 'apps.json'), JSON.stringify(list));
console.log('shell built:', out, 'apps=' + list.length);
