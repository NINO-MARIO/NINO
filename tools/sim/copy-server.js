/* Flux-Sim: เซิร์ฟเวอร์สำเนาทดสอบ (test copy) สำหรับเชลล์และแอป
   - CSP เป็น response header ของสำเนาทดสอบเท่านั้น ไม่อยู่ในไฟล์ของแอปจริง (แผนหัวข้อ 14 ข้อ 5)
   - ?sim=1 ฉีด native-mock.js และ sim-agent.js ให้หน้าแอปเท่านั้น
   - ALLOW_HOSTS คือโฮสต์ภายนอกที่แอปโหลดเองจากโค้ด (ยืนยันแล้วในเทส P4) */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };
const ALLOW_HOSTS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// CSP ของสำเนาทดสอบ (ไม่ใช่ของแอปจริง): ไม่มีโฮสต์ API ภายนอกใน connect-src
const CSP_SHELL = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src http://127.0.0.1:*; object-src 'none'; base-uri 'self'; form-action 'self'";
const CSP_APP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.tailwindcss.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors http://127.0.0.1:*; object-src 'none'; base-uri 'self'";

function appsList(dir) {
  const list = [];
  if (fs.existsSync(dir)) fs.readdirSync(dir).filter(n => n.endsWith('.json')).sort().forEach(n => {
    try { list.push(JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))); } catch (e) { /* ข้าม */ }
  });
  return list;
}

function serve(isApp, opts) {
  const appsDir = (opts && opts.appsDir) || path.join(ROOT, 'tools', 'sim', 'apps');
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const u = decodeURIComponent(url.pathname);
    if (u === '/tools/sim/apps.json') {
      // รายการ manifest ดิบ (ตัวตรวจอยู่ฝั่งเชลล์) ไฟล์ JSON ที่อ่านไม่ได้จะถูกข้าม
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(appsList(appsDir)));
    }
    if (isApp && u === '/build-info.json') { res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ commit: 'sim', run: 0, version: 'sim' })); }
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const ext = path.extname(f);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
    if (ext === '.html') {
      if (!isApp) headers['Content-Security-Policy'] = CSP_SHELL;
      else if (url.searchParams.get('sim') === '1') headers['Content-Security-Policy'] = CSP_APP;
    }
    if (isApp && ext === '.html' && url.searchParams.get('sim') === '1') {
      const tags = '<script src="/tools/test/native-mock.js"></script><script src="/tools/sim/sim-agent.js"></script>';
      res.writeHead(200, headers);
      return res.end(fs.readFileSync(f, 'utf8').replace(/<head[^>]*>/i, m => m + tags));
    }
    res.writeHead(200, headers);
    fs.createReadStream(f).pipe(res);
  });
}


module.exports = { serve, appsList, ROOT, ALLOW_HOSTS, CSP_SHELL, CSP_APP };
