/* ปุ่มเร่งเสียงข้างปุ่มตัวโน้ต (js/music-boost.js) ในเบราว์เซอร์จริง
   Run: node tools/test/music-boost-ui.test.js
   1. ปุ่มติดข้างปุ่มตัวโน้ต และยังมีปุ่มตัวโน้ตเดิม
   2. ค่าเริ่มต้นของตัวเลื่อนทุกตัวเป็น 0 และแสดงผลถูก
   3. เปิดแผงด้วยปุ่ม ปิดด้วย Escape
   4. เบราว์เซอร์ไม่รองรับการจับเสียงแท็บ: แสดงข้อความแทนที่จะพัง
   5. เริ่มและหยุดการจับเสียง (ใช้แท็บจำลองที่ส่งเสียงออสซิลเลเตอร์) สถานะและปุ่มเปลี่ยนตามลำดับ
   6. ตัวเลื่อนระหว่างทำงานไม่ทำให้หน้าพัง และค่าถูกบันทึกไว้
   ไม่มีการเรียกเครือข่ายภายนอก (ทุกคำขอนอกเครื่องถูกปิด) */
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
function serve() {
    return http.createServer((req, res) => {
        const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        const f = path.join(ROOT, p === '/' ? 'index.html' : p);
        if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
        res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        fs.createReadStream(f).pipe(res);
    });
}

// แท็บจำลอง: ไม่มีวิดีโอ มีเสียงออสซิลเลเตอร์ 440 Hz
const STUB_CAPTURE = `
  (() => {
    const md = { getDisplayMedia: async () => {
      const ac = new AudioContext();
      const o = ac.createOscillator(); o.frequency.value = 440;
      const d = ac.createMediaStreamDestination();
      o.connect(d); o.start();
      window.__stubCtx = ac;
      return d.stream;
    } };
    Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true });
  })();`;
const NO_CAPTURE = `Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true });`;

async function openApp(browser, base, initScript) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript(() => { try { localStorage.setItem('nino.local.welcome', '1'); } catch (e) { } });
    if (initScript) await c.addInitScript(initScript);
    const page = await c.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e && e.message || e)));
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base + '/index.html', { waitUntil: 'load' }).catch(() => null);
    await page.waitForSelector('#boost-btn', { timeout: 15000 }).catch(() => null);
    return { c, page, errors };
}

(async () => {
    const { chromium } = require('playwright');
    const srv = serve();
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + srv.address().port;
    const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    try {
        // 1-3, 6
        let s = await openApp(browser, base, STUB_CAPTURE);
        const p = s.page;
        const dock = await p.evaluate(() => {
            const b = document.getElementById('boost-btn'), m = document.getElementById('music-btn');
            return { boost: !!b, music: !!m, after: !!(b && m && m.nextElementSibling === b) };
        });
        ok(dock.music, 'the existing note button is still there');
        ok(dock.boost, 'boost button is mounted');
        ok(dock.after, 'boost button sits right after the note button');

        const defaults = await p.evaluate(() => ({
            gain: document.getElementById('boost-gain').value,
            level: document.getElementById('boost-level').value,
            nr: document.getElementById('boost-nr').value,
            label: document.getElementById('boost-gain-v').textContent
        }));
        ok(defaults.gain === '0' && defaults.level === '0' && defaults.nr === '0', 'all sliders start at 0 (got ' + JSON.stringify(defaults) + ')');
        ok(defaults.label === '0 dB', 'gain label shows 0 dB');

        await p.click('#boost-btn');
        ok(await p.evaluate(() => document.getElementById('boost-panel').classList.contains('show')), 'button opens the panel');
        await p.keyboard.press('Escape');
        ok(!(await p.evaluate(() => document.getElementById('boost-panel').classList.contains('show'))), 'Escape closes the panel');

        // 5: เริ่มและหยุด
        await p.click('#boost-btn');
        await p.click('#boost-go');
        await p.waitForFunction(() => /กำลังทำงาน/.test(document.getElementById('boost-status').textContent), null, { timeout: 8000 }).catch(() => null);
        const running = await p.evaluate(() => ({
            status: document.getElementById('boost-status').textContent,
            go: document.getElementById('boost-go').textContent
        }));
        ok(/กำลังทำงาน/.test(running.status), 'status shows running (got "' + running.status + '")');
        ok(running.go === 'หยุดจับเสียงแท็บ', 'go button switches to stop');

        // 6: ตัวเลื่อนระหว่างทำงาน และการบันทึกค่า
        await p.evaluate(() => {
            const el = document.getElementById('boost-gain');
            el.value = '6';
            el.dispatchEvent(new Event('input', { bubbles: true }));
        });
        const saved = await p.evaluate(() => {
            try { return JSON.parse(localStorage.getItem('nino.boost.opt') || '{}'); } catch (e) { return null; }
        });
        ok(saved && saved.gain === 6, 'slider value is saved while running');
        ok(await p.evaluate(() => document.getElementById('boost-gain-v').textContent) === '6 dB', 'gain label follows the slider');

        await p.click('#boost-go');
        await p.waitForFunction(() => /หยุดแล้ว/.test(document.getElementById('boost-status').textContent), null, { timeout: 5000 }).catch(() => null);
        const stopped = await p.evaluate(() => ({
            status: document.getElementById('boost-status').textContent,
            go: document.getElementById('boost-go').textContent
        }));
        ok(/หยุดแล้ว/.test(stopped.status), 'status shows stopped');
        ok(stopped.go === 'เริ่มจับเสียงแท็บ', 'go button switches back to start');
        ok(s.errors.length === 0, 'no page errors while using the feature (' + s.errors.join(' | ') + ')');
        await s.c.close();

        // 4: เบราว์เซอร์ไม่รองรับ
        s = await openApp(browser, base, NO_CAPTURE);
        await s.page.click('#boost-btn');
        await s.page.click('#boost-go');
        const msg = await s.page.evaluate(() => document.getElementById('boost-status').textContent);
        ok(/ยังไม่รองรับ/.test(msg), 'unsupported browser shows a message (got "' + msg + '")');
        ok(s.errors.length === 0, 'unsupported path throws no page error');
        await s.c.close();
    } catch (e) {
        fail++; console.log('  FAIL: ' + (e && e.message || e));
    } finally {
        await browser.close();
        srv.close();
    }
    console.log('music-boost-ui: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
})();
