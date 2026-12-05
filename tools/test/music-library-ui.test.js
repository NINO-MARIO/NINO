/* คลังเพลงและการเร่งเสียงในเบราว์เซอร์จริง (js/music-library.js + js/music-boost.js)
   Run: node tools/test/music-library-ui.test.js
   ไฟล์ WAV ทดสอบสร้างขึ้นในโค้ด ไม่มีไฟล์เพลงในรีโป
   1. เพิ่มไฟล์เข้าคลังได้ และยังอยู่หลังรีโหลดหน้า (IndexedDB)
   2. เล่นจากคลัง: ระดับออกเพิ่มประมาณ 6 dB เมื่อเร่งเสียง 6 dB
   3. ลดเสียงรบกวน: ไฟล์เสียงเบาถูกลดลงประมาณ 12 dB เมื่อตั้งลดเสียงรบกวน 100
   4. บันทึกเหตุการณ์และระดับเสียงลง ninoObs
   5. ลบจากคลังได้ และแผงไม่หลุดขอบบนจอแนวตั้ง 375×667 */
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

/* WAV 16 บิต โมโน 44.1 kHz จากตัวอย่าง Float (-1..1) */
function wav(samples, sr) {
    sr = sr || 44100;
    const n = samples.length, buf = Buffer.alloc(44 + n * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) {
        const v = Math.max(-1, Math.min(1, samples[i]));
        buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
    }
    return buf;
}
function toneWav() {
    const sr = 44100, n = sr * 4, s = new Float32Array(n);
    for (let i = 0; i < n; i++) s[i] = 0.1 * Math.sin(2 * Math.PI * 440 * i / sr); /* ประมาณ -23 dBFS */
    return wav(s, sr);
}
function noiseWav() {
    const sr = 44100, n = sr * 6, s = new Float32Array(n);
    let seed = 12345;
    for (let i = 0; i < n; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        s[i] = 0.001 * ((seed / 0x7fffffff) * 2 - 1); /* ประมาณ -65 dBFS ต่ำกว่าเกณฑ์ gate */
    }
    return wav(s, sr);
}

async function openApp(browser, base, viewport) {
    const c = await browser.newContext({ viewport: viewport || { width: 390, height: 844 } });
    await c.addInitScript(() => {
        try { localStorage.setItem('nino.local.welcome', '1'); } catch (e) { }
        window.__logs = [];
        window.ninoObs = { log: (lvl, tag, msg) => window.__logs.push({ lvl, tag, msg }) };
    });
    const page = await c.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e && e.message || e)));
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base + '/index.html', { waitUntil: 'load' }).catch(() => null);
    await page.waitForSelector('#boost-btn', { timeout: 15000 }).catch(() => null);
    return { c, page, errors };
}

/* ค่าเฉลี่ยระดับออกระหว่างรอ ms มิลลิวินาที (ข้ามค่าเงียบ -120) */
async function meanOut(page, ms) {
    const vals = [];
    const end = Date.now() + ms;
    while (Date.now() < end) {
        const st = await page.evaluate(() => window.ninoBoostState());
        if (st.outDb > -119) vals.push(st.outDb);
        await page.waitForTimeout(100);
    }
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : -120;
}

async function setSlider(page, id, value) {
    await page.evaluate(([id, value]) => {
        const el = document.getElementById(id);
        el.value = String(value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }, [id, value]);
}

(async () => {
    const { chromium } = require('playwright');
    const srv = serve();
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + srv.address().port;
    const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
    try {
        const s = await openApp(browser, base);
        const p = s.page;

        // 1. เพิ่มไฟล์เข้าคลัง และยังอยู่หลังรีโหลด
        await p.click('#boost-btn');
        await p.setInputFiles('#mlib-file', { name: 'tone.wav', mimeType: 'audio/wav', buffer: toneWav() });
        await p.waitForFunction(() => document.querySelectorAll('#mlib-list li button').length >= 2, null, { timeout: 15000 }).catch(() => null);
        const rows1 = await p.evaluate(() => [...document.querySelectorAll('#mlib-list li')].map(li => li.querySelector('.t').textContent));
        ok(rows1.length === 1 && rows1[0] === 'tone', 'track added to the library (got ' + JSON.stringify(rows1) + ')');
        await p.reload({ waitUntil: 'load' }).catch(() => null);
        await p.waitForSelector('#boost-btn', { timeout: 15000 }).catch(() => null);
        await p.click('#boost-btn');
        await p.waitForFunction(() => document.querySelectorAll('#mlib-list li').length >= 1, null, { timeout: 8000 }).catch(() => null);
        const rows2 = await p.evaluate(() => [...document.querySelectorAll('#mlib-list li')].map(li => li.querySelector('.t').textContent));
        ok(rows2.length === 1 && rows2[0] === 'tone', 'track survives a page reload (got ' + JSON.stringify(rows2) + ')');

        // 2. เล่นจากคลัง และเร่งเสียง 6 dB ต้องเพิ่มระดับออกประมาณ 6 dB
        await p.click('#mlib-list li button');
        await p.waitForFunction(() => { const st = window.ninoBoostState(); return st.mode === 'file' && st.time > 0.3; }, null, { timeout: 12000 }).catch(() => null);
        const playing = await p.evaluate(() => window.ninoBoostState());
        ok(playing.mode === 'file' && playing.time > 0, 'library track plays through the chain (mode=' + playing.mode + ')');
        await p.waitForTimeout(800);
        const base0 = await meanOut(p, 1500);
        await setSlider(p, 'boost-gain', 6);
        await p.waitForTimeout(800);
        const boost6 = await meanOut(p, 1500);
        const delta = boost6 - base0;
        ok(delta > 5 && delta < 7, 'gain +6 dB raises output by about 6 dB (base ' + base0.toFixed(1) + ' → ' + boost6.toFixed(1) + ' dB, delta ' + delta.toFixed(2) + ')');
        await setSlider(p, 'boost-gain', 0);

        // 3. ลดเสียงรบกวน: ไฟล์เสียงเบาถูกลดลงราว 12 dB
        await p.click('#mlib-add');
        await p.setInputFiles('#mlib-file', { name: 'hiss.wav', mimeType: 'audio/wav', buffer: noiseWav() });
        await p.waitForFunction(() => document.querySelectorAll('#mlib-list li').length >= 2, null, { timeout: 15000 }).catch(() => null);
        const hissRow = await p.evaluate(() => [...document.querySelectorAll('#mlib-list li')].findIndex(li => li.querySelector('.t').textContent === 'hiss'));
        await p.locator('#mlib-list li').nth(hissRow).locator('button', { hasText: 'เล่น' }).click();
        await p.waitForFunction(() => { const st = window.ninoBoostState(); return st.mode === 'file' && st.nowId && st.time > 0.3; }, null, { timeout: 12000 }).catch(() => null);
        await p.waitForTimeout(1200);
        const hissNr0 = await meanOut(p, 1500);
        await setSlider(p, 'boost-nr', 100);
        await p.waitForTimeout(1200);
        const hissNr100 = await meanOut(p, 1500);
        const nrDelta = hissNr100 - hissNr0;
        ok(nrDelta <= -8 && nrDelta >= -14, 'noise reduction 100 lowers quiet hiss by about 12 dB (' + hissNr0.toFixed(1) + ' → ' + hissNr100.toFixed(1) + ', delta ' + nrDelta.toFixed(2) + ')');
        await setSlider(p, 'boost-nr', 0);

        // 4. บันทึกลง ninoObs
        const logs = await p.evaluate(() => window.__logs.map(x => x.msg));
        ok(logs.some(m => /สายประมวลผลพร้อม/.test(m)), 'chain-ready event is logged');
        ok(logs.some(m => /เริ่มเล่นจากคลัง/.test(m)), 'library playback start is logged');
        ok(logs.some(m => /ระดับ · เข้า .* dB · ออก .* dB/.test(m)), 'level line is logged each second');
        ok(logs.some(m => /gate (เปิด|ปิด)/.test(m)), 'gate transitions are logged');
        ok(s.errors.length === 0, 'no page errors during library playback (' + s.errors.join(' | ') + ')');

        // 5. ลบจากคลัง และแผงไม่หลุดขอบจอแนวตั้ง
        await p.evaluate(() => window.ninoBoostState && 0);
        await p.locator('#mlib-list li').nth(0).locator('button', { hasText: 'ลบ' }).click();
        await p.waitForFunction(() => document.querySelectorAll('#mlib-list li').length === 1, null, { timeout: 8000 }).catch(() => null);
        ok(await p.evaluate(() => document.querySelectorAll('#mlib-list li').length) === 1, 'remove drops one track from the library');
        await s.c.close();

        const portrait = await openApp(browser, base, { width: 375, height: 667 });
        await portrait.page.click('#boost-btn');
        const box = await portrait.page.evaluate(() => {
            const r = document.getElementById('boost-panel').getBoundingClientRect();
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vh: innerHeight, vw: innerWidth };
        });
        ok(box.top >= 0 && box.bottom <= box.vh && box.left >= 0 && box.right <= box.vw, 'panel stays on screen at 375x667 (' + JSON.stringify(box) + ')');
        await portrait.c.close();
    } catch (e) {
        fail++; console.log('  FAIL: ' + (e && e.message || e));
    } finally {
        await browser.close();
        srv.close();
    }
    console.log('music-library-ui: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
})();
