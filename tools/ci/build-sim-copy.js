#!/usr/bin/env node
/* Flux-Sim H1: สร้างสำเนาทดสอบของ NINO ลงโฟลเดอร์ DEST นอกต้นไม้รีโป
   1) เรียก prepare-web.sh (เหมือนที่ส่งจริง ไม่มี tools/ ไม่มี android/)
   2) คัดลอก native-mock.js และ sim-agent.js ไปไว้ที่ sim-tools/ ของสำเนาเท่านั้น
   3) แทรกแท็กสองอันหลัง <head> ของทุกไฟล์ .html ในสำเนา (เหมือน copy-server ของ ?sim=1)
   4) ตรวจว่าไม่มีรูปแบบคีย์จริงในสำเนา ถ้าพบจะหยุดการสร้าง
   usage: node tools/ci/build-sim-copy.js DEST */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');

const dest = process.argv[2];
if (!dest) { console.error('usage: node tools/ci/build-sim-copy.js DEST'); process.exit(2); }
const out = path.resolve(dest);

execFileSync('bash', [path.join(ROOT, 'tools', 'ci', 'prepare-web.sh'), out], { cwd: ROOT, stdio: 'inherit' });

const toolsOut = path.join(out, 'sim-tools');
fs.mkdirSync(toolsOut, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'tools', 'test', 'native-mock.js'), path.join(toolsOut, 'native-mock.js'));
fs.copyFileSync(path.join(ROOT, 'tools', 'sim', 'sim-agent.js'), path.join(toolsOut, 'sim-agent.js'));
const tags = '<script src="/sim-tools/native-mock.js"></script><script src="/sim-tools/sim-agent.js"></script>';

let injected = 0;
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { if (p !== toolsOut) walk(p); continue; }
    if (path.extname(name) !== '.html') continue;
    const src = fs.readFileSync(p, 'utf8');
    if (!/<head[^>]*>/i.test(src)) continue;
    fs.writeFileSync(p, src.replace(/<head[^>]*>/i, m => m + tags));
    injected++;
  }
})(out);

const KEY_RE = /AIza[0-9A-Za-z_-]{30,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}/;
let hits = 0;
(function scan(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { scan(p); continue; }
    if (!/\.(html|js|mjs|json|css|txt)$/.test(name)) continue;
    if (KEY_RE.test(fs.readFileSync(p, 'utf8'))) { hits++; console.error('::error::พบรูปแบบคีย์ใน ' + path.relative(out, p)); }
  }
})(out);
if (hits) { console.error('::error::สำเนามีคีย์ ' + hits + ' ไฟล์ หยุดการสร้าง'); process.exit(1); }
console.log('copy built:', out, 'html injected=' + injected, 'key-hits=0');
