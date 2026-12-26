/* NDS Rust cartridge import regression: multi-file, drag/drop, ZIP and HLE without external BIOS.
   Run: node tools/test/nds-rust-import.test.js */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function loadPlaywright() {
  const tries = ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const t of tries) { try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright is not installed');
}
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.woff2':'font/woff2', '.png':'image/png', '.svg':'image/svg+xml', '.txt':'text/plain', '.md':'text/plain' };
function server() {
  return http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
}
function fakeNds(title, code) {
  const b = Buffer.alloc(0x400);
  b.write(title, 0, 'ascii'); b.write(code, 12, 'ascii');
  return b;
}
const tmp = name => path.join(os.tmpdir(), 'nino-rust-imp-' + name);
function makeZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const data = zlib.deflateRawSync(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(e.data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, data); centrals.push(ch, name);
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
async function openRoom(page, base) {
  await page.goto(base + '/games/nds/index.html', { waitUntil: 'load' });
  await sleep(900);
}
const shelfTitles = page => page.$$eval('#shelf [data-play]', els => els.map(e => e.textContent));
const toastText = page => page.textContent('#toast');
(async () => {
  const srv = server(); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const pickerHtml = fs.readFileSync(path.join(ROOT, 'games/nds/index.html'), 'utf8'), pickerInput = /<input\b[^>]*\bid="add"[^>]*>/i.exec(pickerHtml);
  ok(!!pickerInput && !/\saccept\s*=/.test(pickerInput[0]), 'Android ROM picker leaves provider MIME selection unfiltered');
  const base = 'http://127.0.0.1:' + srv.address().port;
  const engineName = process.env.NINO_BROWSER || 'chromium';
  const browser = await loadPlaywright()[engineName].launch({ headless: true });
  const romA = tmp('multi-a.nds'), romB = tmp('multi-b.nds'), zipPath = tmp('pack.zip'), small = tmp('small.nds'); const errors = [];
  try {
    fs.writeFileSync(romA, fakeNds('RUST MULTI', 'RMA1'));
    fs.writeFileSync(romB, fakeNds('RUST SECOND', 'RMA2'));
    fs.writeFileSync(zipPath, makeZip([
      { name:'zipcart.nds', data:fakeNds('RUST ZIP', 'RZP1') },
      { name:'readme.txt', data:Buffer.from('NINO Rust NDS import fixture') }
    ]));
    fs.writeFileSync(small, Buffer.alloc(100));
    const p1 = await browser.newPage();
    p1.on('pageerror', e => errors.push(String(e)));
    await openRoom(p1, base);
    await p1.setInputFiles('#add', [romA, romB]);
    await sleep(1300);
    const multiTitles = await shelfTitles(p1);
    ok(multiTitles.some(t => /RUST MULTI/.test(t)) && multiTitles.some(t => /RUST SECOND/.test(t)), 'one file selection imports multiple NDS cartridges');
    const dropBytes = fakeNds('RUST DROP', 'RDP1').toString('base64');
    await p1.evaluate(b64 => {
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const file = new File([bytes], 'drop.nds', { type:'application/octet-stream' });
      const dt = new DataTransfer(); dt.items.add(file);
      document.dispatchEvent(new DragEvent('drop', { dataTransfer:dt, bubbles:true, cancelable:true }));
    }, dropBytes);
    await sleep(850);
    ok((await shelfTitles(p1)).some(t => /RUST DROP/.test(t)), 'drag-and-drop imports a cartridge into the shelf');
    const p2 = await browser.newPage();
    p2.on('pageerror', e => errors.push(String(e)));
    await openRoom(p2, base);
    await p2.setInputFiles('#add', zipPath);
    await sleep(1300);
    ok((await shelfTitles(p2)).some(t => /RUST ZIP/.test(t)), 'ZIP import extracts and adds the contained NDS cartridge');
    await p2.setInputFiles('#add', small);
    await sleep(350);
    ok(/ไฟล์สั้นเกินไป/.test(await toastText(p2)), 'undersized cartridge files are rejected with a clear message');
    ok(await p2.locator('#bios').count() === 0 && await p2.locator('input[data-bios]').count() === 0, 'Rust HLE room exposes no external BIOS upload controls');
    ok(errors.length === 0, 'NDS import flows produce no uncaught page errors');
  } finally {
    await browser.close();
    await new Promise(resolve => srv.close(resolve));
    for (const f of [romA, romB, zipPath, small]) { try { fs.rmSync(f, { force:true }); } catch (e) {} }
  }
  console.log('NDS Rust import: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
