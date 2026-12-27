/* ตัวเล่นเกม NDS: ปุ่มคีย์บอร์ด/สัมผัส, หยุดชั่วคราว, เสียง, รูปถ่าย, การตั้งค่าที่จำไว้,
   รายการระบบรองรับของแกน, ปิดเกมด้วยปุ่มกลับห้องสมุด. ใช้แกนทดสอบ (ไม่ใช่เอนจินจริง). 
   Run: node tools/test/nds-rust-player.test.js */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function loadPlaywright() {
  for (const t of ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')]) {
    try { return require(t); } catch (e) { /* next */ }
  }
  throw new Error('playwright is not installed');
}
const MIMEA = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.txt': 'text/plain', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.md': 'text/plain' };
async function seedRom(page, meta, bytes) {
  const base64 = Buffer.from(bytes).toString('base64');
  await page.evaluate(async ({ meta, base64 }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('nds-library', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('kv');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('kv', 'readwrite');
      const store = transaction.objectStore('kv');
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      store.put([meta], 'roms');
      store.put(bytes.buffer, 'rom:' + meta.id);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    });
  }, { meta, base64 });
  await page.reload({ waitUntil: 'load' });
  await sleep(700);
}

function server() {
  return http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIMEA[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
}
/* แกนทดสอบ: นับเฟรม บันทึก mask และส่งเสียงปลอม. ฟังก์ชันเสริมจะถูกใส่หรือไม่ใส่ตามกรณี */
function testCore(withOptional) {
  const opt = withOptional
    ? `,setKeys:function(m){window.__mask=m;},audioBuffer:function(){window.__audioCalls=(window.__audioCalls||0)+1;var a=new Int16Array(2*546);for(var i=0;i<a.length;i++)a[i]=Math.round(Math.sin(i/12)*6000);return a;},reset:function(){window.__resets=(window.__resets||0)+1;}`
    : '';
  /* ฟังก์ชันเสริมชุดเซฟและจอสัมผัส */
  const state = withOptional ? `,saveState:function(){window.__stateSaves=(window.__stateSaves||0)+1;return new Uint8Array([9,8,7,6]);},loadState:function(b){window.__stateLoaded=Array.from(b);return true;}` : '';
  const save = withOptional
    ? `,setTouch:function(x,y,d){window.__touch=[x,y,d?1:0];},saveData:function(){window.__saveCalls=(window.__saveCalls||0)+1;var a=new Uint8Array(512);a[0]=(window.__frames||0)&255;a[1]=7;return a;},loadSaveData:function(b){window.__loaded=[b[0],b[1],b.length];}`
    : '';
  return `{version:'TEST-STUB',loadBios:function(k,b){return{ok:true};},loadRom:function(b){return{ok:true,title:'PLAYTEST',code:'PLTS',size:b.length};},runFrame:function(){window.__frames=(window.__frames||0)+1;},framebuffer:function(){return new Uint8Array(256*384*4);}${opt}${save}${state}}`;
}
const idbKv = (page, key) => page.evaluate((k) => new Promise((res, rej) => {
  const r = indexedDB.open('nds-library', 1);
  r.onsuccess = () => {
    const q = r.result.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => {
      const v = q.result;
      if (v === undefined) return res(undefined);
      res({ len: v.length, head: Array.from(v.slice(0, 2)) });
    };
    q.onerror = () => rej(String(q.error));
  };
  r.onerror = () => rej(String(r.error));
}), key);
async function testHomeNdsShortcut(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: false });
  await ctx.route(url => !url.href.startsWith('file:') && !url.href.startsWith('data:'), r => r.abort());
  await ctx.addInitScript(() => {
    window.__calls = [];
    window.__launched = [];
    window.NinoHome = {
      openNino() {},
      openNds() { window.__calls.push('openNds'); },
      openSettings() { window.__calls.push('openSettings'); },
      openStore() { window.__calls.push('openStore'); },
      openAgent(mode) { window.__calls.push('openAgent:' + mode); },
      listApps() { return '[]'; },
      launchApp(id) { window.__launched.push(id); },
      termOpen() { window.__calls.push('termOpen'); window.ninoHomeTerminalOpened('t-test'); },
      termWrite(sid, cmd) {
        window.__calls.push('termWrite:' + sid + ':' + cmd);
        window.ninoHomeTerminalOutput('mock: ' + cmd + '\\n');
        window.ninoHomeTerminalDone();
      },
      termKill(sid) { window.__calls.push('termKill:' + sid); }
    };
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  const homeUrl = pathToFileURL(path.join(ROOT, 'android/app/src/main/assets/home/index.html')).href;
  await page.goto(homeUrl, { waitUntil: 'load' });
  await sleep(250);
  await page.evaluate(() => window.ninoHomeGrid.setApps([{ id: 'com.example.game', label: 'เกม' }]));
  const homeNds = page.locator('#drawer-grid [data-app="nds"]');
  ok(await homeNds.count() === 1, 'NDS is in the Home app column');
  ok(await page.locator('#dock [data-app="nds"]').count() === 0, 'NDS is not duplicated in the quick dock');
  await page.locator('#drawer-open').click();
  await homeNds.waitFor({ state: 'visible', timeout: 3000 });
  await homeNds.click();
  ok(await page.evaluate(() => window.__calls.includes('openNds')), 'NDS tile calls its separate native app bridge');
  ok(errors.length === 0, 'NDS home launcher produces no page errors (' + errors.slice(0, 2).join(' | ') + ')');
  await ctx.close();
}

async function openRoomWithGame(browser, base, withOptional) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(url => !url.href.startsWith(base), r => r.abort());
  await ctx.addInitScript(() => {
    window.__pad = null;
    navigator.getGamepads = () => (window.__pad ? [window.__pad] : []);
    window.__clickGesture = false;
    document.addEventListener('click', () => {
      window.__clickGesture = true;
      setTimeout(() => { window.__clickGesture = false; }, 0);
    }, true);
    const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
    if (NativeAudioContext) {
      const WrappedAudioContext = function () {
        window.__audioCreatedDuringClick = window.__clickGesture;
        return new NativeAudioContext();
      };
      WrappedAudioContext.prototype = NativeAudioContext.prototype;
      window.AudioContext = WrappedAudioContext;
    }
  });
  await ctx.route('**/rust-core/nds_rust.js', r => r.fulfill({ contentType: 'text/javascript', body:
    'export default async function init(){}; export class NdsCore { constructor(){ Object.assign(this, (' + testCore(withOptional) + ')); } }' }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message || e)));
  await page.goto(base + '/games/nds/index.html', { waitUntil: 'load' });
  await sleep(1000);
  const hdr = Buffer.alloc(0x400); hdr.write('PLAYTEST', 0, 'ascii'); hdr.write('PLTS', 12, 'ascii');
  await seedRom(page, { id: 'playtest', title: 'PLAYTEST', code: 'PLTS', size: hdr.length, name: 'nino-player-test.nds' }, hdr);
  await page.click('#shelf [data-play]');
  await sleep(700);
  return { ctx, page, errs };
}

async function testRefreshRatePacing(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(url => !url.href.startsWith(base), r => r.abort());
  await ctx.addInitScript(() => {
    let now = 0, nextId = 0;
    const pending = new Map();
    window.requestAnimationFrame = cb => { const id = ++nextId; pending.set(id, cb); return id; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.__stepRaf = (count, stepMs) => {
      for (let i = 0; i < count; i++) {
        now += stepMs;
        const callbacks = Array.from(pending.values());
        pending.clear();
        callbacks.forEach(callback => callback(now));
      }
    };
  });
  const core = `{
    version:'NINO-CLOCK-TEST',
    loadBios:function(){return{ok:true};},
    loadRom:function(b){return{ok:true,title:'CLOCK TEST',code:'CLK1',size:b.length};},
    runFrame:function(){window.__clockFrames=(window.__clockFrames||0)+1;},
    framebuffer:function(){return new Uint8Array(256*384*4);},
    audioBuffer:function(){return new Int16Array(0);}
  }`;
  await ctx.route('**/rust-core/nds_rust.js', r => r.fulfill({
    contentType: 'text/javascript',
    body: 'export default async function init(){}; export class NdsCore { constructor(){ Object.assign(this, (' + core + ')); } }'
  }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  try {
    await page.goto(base + '/games/nds/index.html', { waitUntil: 'load' });
    await sleep(700);
    const rom = Buffer.alloc(0x400);
    rom.write('CLOCK TEST', 0, 'ascii');
    rom.write('CLK1', 12, 'ascii');
    await seedRom(page, { id: 'clock-test', title: 'CLOCK TEST', code: 'CLK1', size: rom.length, name: 'clock-test.nds' }, rom);
    await page.click('#shelf [data-play]');
    await sleep(500);
    ok(await page.$eval('#play', el => el.classList.contains('on')), 'the pacing test opens the NDS player');
    const afterOneSecond = await page.evaluate(() => {
      window.__stepRaf(120, 1000 / 120);
      return window.__clockFrames || 0;
    });
    ok(afterOneSecond >= 58 && afterOneSecond <= 60,
      `120 Hz display advances about 60 DS frames per second (got ${afterOneSecond})`);
    const afterTwoSeconds = await page.evaluate(() => {
      window.__stepRaf(120, 1000 / 120);
      return window.__clockFrames || 0;
    });
    ok(afterTwoSeconds >= 117 && afterTwoSeconds <= 120,
      `120 Hz display does not double game speed (got ${afterTwoSeconds} frames in 2 s)`);
    ok(errors.length === 0, 'no page errors during the refresh-rate pacing test (' + errors.slice(0, 2).join(' | ') + ')');
  } finally {
    await ctx.close();
  }
}

(async () => {
  const srv = server();
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const engineName = process.env.NINO_BROWSER || 'chromium';
  const browserType = loadPlaywright()[engineName];
  if (!browserType) throw new Error('Unsupported NINO_BROWSER: ' + engineName);
  const browser = await browserType.launch(engineName === 'chromium' ? { args: ['--no-sandbox'] } : {});
  try {
    console.log('== 0a. fixed Nintendo DS timing on a 120 Hz display');
    await testRefreshRatePacing(browser, base);
    console.log('== 0. Android home NDS app shortcut');
    await testHomeNdsShortcut(browser, base);
    console.log('== 1. keyboard and virtual buttons send the right bits');
    const a = await openRoomWithGame(browser, base, true);
    ok(await a.page.$eval('#play', el => el.classList.contains('on')), 'game page opens');
    ok(await a.page.evaluate(() => window.__audioCreatedDuringClick === true), 'Web Audio is unlocked synchronously during the cartridge tap');
    ok(await a.page.isVisible('#np-fullscreen'), 'fullscreen gameplay control is available');
    const overlay = await a.page.evaluate(() => {
      const game=document.getElementById('screen-top').getBoundingClientRect();
      const controls=document.querySelector('.np-console'), r=controls.getBoundingClientRect(), s=getComputedStyle(controls);
      return {game:{x:game.x,y:game.y,w:game.width,h:game.height},overlay:{x:r.x,y:r.y,w:r.width,h:r.height},background:s.backgroundColor,pointerEvents:s.pointerEvents};
    });
    ok(Math.abs(overlay.overlay.x-overlay.game.x)<2&&Math.abs(overlay.overlay.w-overlay.game.w)<2&&
       overlay.overlay.y<overlay.game.y+overlay.game.h*.25&&overlay.overlay.y+overlay.overlay.h>overlay.game.y+overlay.game.h*.75&&
       overlay.background==='rgba(0, 0, 0, 0)'&&overlay.pointerEvents==='none',
       'game display fills the area with transparent controls layered over it');
    ok(await a.page.isVisible('#screen-top') && !(await a.page.isVisible('#screen-bottom')) && await a.page.isVisible('.np-console'), 'controller page shows the main game with joystick/buttons while the touchscreen stays separate');
    await a.page.keyboard.down('ArrowRight');
    await a.page.keyboard.down('KeyX');
    await sleep(200);
    const kb = await a.page.evaluate(() => window.__mask);
    ok(kb === ((1 << 4) | (1 << 0)), `keyboard Right+X gives mask ${kb} (expect 17)`);
    await a.page.keyboard.up('ArrowRight');
    await a.page.keyboard.up('KeyX');
    await sleep(150);
    ok((await a.page.evaluate(() => window.__mask)) === 0, 'keys released clear the mask');
    await a.page.dispatchEvent('[data-key="B"]', 'pointerdown');
    await sleep(120);
    ok(((await a.page.evaluate(() => window.__mask)) & 2) === 2, 'touch B sets bit 1');
    await a.page.dispatchEvent('[data-key="B"]', 'pointerup');
    await sleep(120);
    ok(((await a.page.evaluate(() => window.__mask)) & 2) === 0, 'touch B release clears bit 1');
    // a key held on the keyboard must survive a touch press and release of the same button
    await a.page.keyboard.down('KeyZ');
    await sleep(100);
    await a.page.dispatchEvent('[data-key="B"]', 'pointerdown');
    await a.page.dispatchEvent('[data-key="B"]', 'pointerup');
    await a.page.dispatchEvent('[data-key="B"]', 'pointerleave');
    await sleep(120);
    ok(((await a.page.evaluate(() => window.__mask)) & 2) === 2, 'keyboard B survives touch B up then leave');
    await a.page.keyboard.up('KeyZ');
    await sleep(120);
    ok(((await a.page.evaluate(() => window.__mask)) & 2) === 0, 'keyboard B release clears bit 1');

    console.log('== 2. pause stops frames, resume starts them again');
    await a.page.click('#np-pause');
    await sleep(150);
    ok((await a.page.textContent('#fps')) === 'หยุดอยู่', 'fps label says paused while paused');
    const f1 = await a.page.evaluate(() => window.__frames);
    await sleep(500);
    const f2 = await a.page.evaluate(() => window.__frames);
    ok(f2 === f1, `frames stop while paused (${f1} -> ${f2})`);
    await a.page.click('#np-pause');
    await sleep(500);
    ok((await a.page.evaluate(() => window.__frames)) > f2, 'frames run again after resume');
    ok((await a.page.textContent('#fps')) === 'หยุดอยู่' || /FPS/.test(await a.page.textContent('#fps')), 'fps label is not stuck while paused');

    console.log('== 3. sound and screenshot');
    ok((await a.page.evaluate(() => window.__audioCalls || 0)) > 0, 'core audio is pulled every frame');
    ok((await a.page.evaluate(() => NDS_PLAYER.audioState())) !== 'none', 'audio context was created on play');
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.click('button:has-text("ถ่ายรูป")')]);
    ok(dl.suggestedFilename().startsWith('NINO-DS-') && dl.suggestedFilename().endsWith('.png'), `screenshot downloads as ${dl.suggestedFilename()}`);

    console.log('== 4. settings: volume is remembered, support list is shown');
    await a.page.click('button:has-text("ตั้งค่า")');
    await sleep(200);
    await a.page.evaluate(() => { const v = document.getElementById('np-volume'); v.value = '0.3'; v.dispatchEvent(new Event('input')); });
    await a.page.click('button:has-text("ตั้งค่า")');
    await sleep(120);
    ok(await a.page.locator('#play').evaluate(el => el.classList.contains('np-view-controller')) && await a.page.locator('#screen-top').isVisible(), 'page 1 is fullscreen with the main game display');
    ok(await a.page.locator('#screen-bottom').evaluate(el => getComputedStyle(el).display === 'none') && await a.page.locator('.np-console').isVisible(), 'page 1 contains joystick and ABXY controls, but hides the touch display');
    ok(await a.page.locator('#np-view-prev').isDisabled() && await a.page.locator('#np-view-next').isEnabled(), 'right arrow advances to page 2');
    await a.page.click('#np-view-next');
    ok(await a.page.locator('#play').evaluate(el => el.classList.contains('np-view-touch')) && await a.page.locator('#screen-top').evaluate(el => getComputedStyle(el).display === 'none'), 'page 2 is a separate touch fullscreen page');
    ok(await a.page.locator('#screen-bottom').isVisible() && await a.page.locator('.np-console').evaluate(el => getComputedStyle(el).display === 'none'), 'page 2 contains only the touchscreen and no controller overlay');
    ok(await a.page.locator('.np-bar').evaluate(el => getComputedStyle(el).display === 'none'), 'page 2 hides the secondary controller toolbar');
    ok(await a.page.locator('#np-view-label').textContent() === '2 / 2 · จอสัมผัส', 'page label identifies screen 2 of 2');
    const touchBox = await a.page.locator('#screen-bottom').boundingBox();
    const touchX = touchBox.x + touchBox.width * .75, touchY = touchBox.y + touchBox.height * .75;
    await a.page.mouse.move(touchX, touchY); await a.page.mouse.down();
    await a.page.waitForFunction(() => window.__touch && window.__touch[2] === 1, null, { timeout: 3000 });
    const touchSample = await a.page.evaluate(() => window.__touch);
    ok(touchSample[0] >= 185 && touchSample[1] >= 138, 'page 2 maps stylus coordinates to the touch API');
    const touchTarget = await a.page.evaluate(({x,y}) => { const target = document.elementFromPoint(x,y); return target && target.id; }, {x:touchX,y:touchY});
    ok(touchTarget === 'screen-bottom', 'page 2 touchscreen is not obscured by controller controls');
    await a.page.mouse.up();
    await a.page.click('#np-view-prev');
    ok(await a.page.locator('#play').evaluate(el => el.classList.contains('np-view-controller')) && await a.page.locator('.np-console').isVisible(), 'left arrow returns to the controller page');
    const supp = await a.page.textContent('#np-support');
    ok(/setKeys.*มี/.test(supp) && /audioBuffer.*มี/.test(supp) && /reset.*มี/.test(supp), 'support list shows the three optional functions as present');
    await a.page.reload({ waitUntil: 'load' });
    await sleep(1000);
    await a.page.click('#shelf [data-play]');
    await sleep(700);
    await a.page.click('button:has-text("ตั้งค่า")');
    await sleep(200);
    ok((await a.page.inputValue('#np-volume')) === '0.3', 'volume 0.3 is remembered after reload');
    await a.page.reload({ waitUntil: 'load' });
    await sleep(1000);
    await a.page.click('#shelf [data-play]');
    await sleep(700);
    await a.page.click('button:has-text("ตั้งค่า")');
    await sleep(200);
    ok((await a.page.inputValue('#np-volume')) === '0.3', 'volume 0.3 is remembered after reload');
    await a.page.click('button:has-text("ตั้งค่า")');
    await sleep(120);
    await a.page.click('#np-view-next');
    await sleep(180);
    await a.page.reload({ waitUntil: 'load' });
    await sleep(1000);
    await a.page.click('#shelf [data-play]');
    await sleep(700);
    ok(await a.page.locator('#play').evaluate(el => el.classList.contains('np-view-touch')), 'the independent touchscreen page is remembered after reload');
    ok(await a.page.locator('.np-console').evaluate(el => getComputedStyle(el).display === 'none') && await a.page.locator('.np-bar').evaluate(el => getComputedStyle(el).display === 'none'), 'saved page 2 restores without any controller overlay');
    await a.page.click('#np-view-prev');

    console.log('== 5. reset calls the core, Escape closes and clears the keys');
    await a.page.click('#np-reset');
    await sleep(150);
    ok((await a.page.evaluate(() => window.__resets || 0)) === 1, 'reset button calls core.reset once');
    await a.page.keyboard.down('KeyZ');
    await sleep(120);
    await a.page.click('button:has-text("ตั้งค่า")');
    await a.page.click('#np-exit-game');
    await sleep(200);
    ok(!(await a.page.$eval('#play', el => el.classList.contains('on'))), 'the exit button closes the game');
    ok((await a.page.evaluate(() => window.__mask)) === 0, 'closing clears the keys sent to the core');
    ok(a.errs.length === 0, 'no page errors (' + a.errs.slice(0, 2).join(' | ') + ')');
    await a.ctx.close();

    console.log('== 6a. saves: written on pause, loaded after a reload, removed with the cartridge');
    {
      const c = await openRoomWithGame(browser, base, true);
      c.page.on('dialog', d => d.accept());
      await sleep(1200);
      // Each game run shares saved player preferences; normalize to Page 1 first.
      if(!(await c.page.locator('#play').evaluate(el => el.classList.contains('np-view-controller')))) await c.page.click('#np-view-prev');
      // Page 2 is the exclusive touchscreen page; switch without restarting the emulator.
      await c.page.click('#np-view-next');
      ok(await c.page.locator('#screen-bottom').isVisible() && await c.page.locator('.np-console').evaluate(x => getComputedStyle(x).display === 'none'), 'Page 2 exposes only the lower touchscreen');
      // touch screen: tapping the lower DS display maps to (128, 96)
      await c.page.evaluate(() => document.getElementById('toast').classList.remove('on'));
      await c.page.locator('#screen-bottom').scrollIntoViewIfNeeded();
      await sleep(150);
      const box = await c.page.locator('#screen-bottom').boundingBox();
      await c.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await c.page.mouse.down();
      await sleep(120);
      const t1 = await c.page.evaluate(() => window.__touch);
      ok(t1 && t1[2] === 1 && Math.abs(t1[0] - 128) <= 3 && Math.abs(t1[1] - 96) <= 3, `touch centre maps to about (128, 96): ${JSON.stringify(t1)}`);
      ok(await c.page.$eval('#np-stylus-cursor', el => el.classList.contains('on')), 'stylus indicator appears while touching the lower screen');
      await c.page.mouse.up();
      await sleep(120);
      ok((await c.page.evaluate(() => window.__touch))[2] === 0, 'releasing the lower screen clears the stylus touch');
      ok(await c.page.$eval('#np-stylus-cursor', el => !el.classList.contains('on')), 'stylus indicator hides after release');
      await c.page.click('#np-view-prev');
      ok(await c.page.locator('#screen-top').isVisible() && await c.page.locator('.np-console').isVisible(), 'returning to Page 1 restores the controller without restarting the game');
      // pause saves the game
      await c.page.click('#np-pause');
      await sleep(300);
      const gameId = await c.page.getAttribute('#shelf [data-play]', 'data-play');
      const rec = await idbKv(c.page, 'save:' + gameId);
      const saved = rec ? [rec.head[0], rec.head[1], rec.len] : null;
      ok(saved && saved[1] === 7 && saved[2] === 512, `save written to IndexedDB (${JSON.stringify(saved)})`);
      await c.page.click('#np-pause');
      await c.page.reload({ waitUntil: 'load' });
      await sleep(1000);
      await c.page.click('#shelf [data-play]');
      await sleep(900);
      const loaded = await c.page.evaluate(() => window.__loaded);
      ok(loaded && saved && loaded[0] === saved[0] && loaded[1] === 7 && loaded[2] === 512, `save loaded after reload (${JSON.stringify(loaded)})`);
      await c.page.click('#np-exit-game');
      await sleep(200);
      const removedId = await c.page.getAttribute('#shelf [data-play]', 'data-play');
      await c.page.click('#shelf [data-del]');
      await sleep(700);
      ok((await idbKv(c.page, 'save:' + removedId)) === undefined, 'the removed cartridge save is deleted');
      ok((await idbKv(c.page, 'rom:' + removedId)) === undefined, 'the removed cartridge itself is deleted');
      ok(c.errs.length === 0, 'no page errors in the save and touch flow (' + c.errs.slice(0, 2).join(' | ') + ')');
      await c.ctx.close();
    }

    console.log('== 6b. gamepad: standard mapping and the left stick');
    {
      const c = await openRoomWithGame(browser, base, true);
      await c.page.evaluate(() => { window.__pad = { buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 1 })), axes: [0.9, 0] }; });
      await sleep(200);
      const m = await c.page.evaluate(() => window.__mask);
      ok((m & 1) === 1 && (m & (1 << 4)) === (1 << 4), `gamepad button 1 is A and the stick right is Right (mask ${m})`);
      await c.page.evaluate(() => { window.__pad = null; });
      await sleep(200);
      ok((await c.page.evaluate(() => window.__mask)) === 0, 'unplugging the pad clears its buttons');
      await c.page.click('button:has-text("ตั้งค่า")');
      await sleep(200);
      ok(/เสียงพร้อมใช้งาน/.test(await c.page.textContent('#np-set')), 'settings show that the test core returned audio samples');
      ok(/วิธีเล่น/.test(await c.page.textContent('#np-set')), 'how-to-play text is shown in the settings');
      await c.ctx.close();
    }

    console.log('== 6c. keyboard remap: rebind, visible cancel, remember, reset');
    {
      const c = await openRoomWithGame(browser, base, true);
      await c.page.click('button:has-text("ตั้งค่า")');
      await sleep(150);
      await c.page.click('[data-bind="A"]');
      await c.page.keyboard.press('KeyJ');
      await sleep(150);
      ok((await c.page.textContent('[data-bind="A"]')) === 'KeyJ', 'A is rebound to KeyJ');
      await c.page.keyboard.down('KeyJ');
      await sleep(120);
      ok(((await c.page.evaluate(() => window.__mask)) & 1) === 1, 'the new key sends A');
      await c.page.keyboard.up('KeyJ');
      await sleep(120);
      await c.page.keyboard.down('KeyX');
      await sleep(120);
      ok(((await c.page.evaluate(() => window.__mask)) & 1) === 0, 'the old key no longer sends A');
      await c.page.keyboard.up('KeyX');
      await c.page.click('[data-bind="B"]');
      await c.page.click('#np-bind-cancel');
      await sleep(150);
      ok((await c.page.textContent('[data-bind="B"]')) === 'KeyZ', 'the visible cancel button cancels the rebind');
      await c.page.reload({ waitUntil: 'load' });
      await sleep(900);
      await c.page.click('#shelf [data-play]');
      await sleep(700);
      await c.page.click('button:has-text("ตั้งค่า")');
      await sleep(150);
      ok((await c.page.textContent('[data-bind="A"]')) === 'KeyJ', 'the rebind is remembered after a reload');
      await c.page.click('#np-binds-reset');
      await sleep(150);
      ok((await c.page.textContent('[data-bind="A"]')) === 'KeyX', 'reset brings back the default A key');
      ok(c.errs.length === 0, 'no page errors in remap (' + c.errs.slice(0, 2).join(' | ') + ')');
      await c.ctx.close();
    }

    console.log('== 6d. suspend state: saved, loaded, disabled without the core, Enter on a button');
    {
      const c = await openRoomWithGame(browser, base, true);
      await c.page.click('#np-state-save');
      await sleep(300);
      const gameId = await c.page.getAttribute('#shelf [data-play]', 'data-play');
      const rec = await idbKv(c.page, 'state:' + gameId);
      ok(rec && rec.len === 4 && rec.head[0] === 9 && rec.head[1] === 8, `suspend state written to IndexedDB (${JSON.stringify(rec)})`);
      await c.page.click('#np-state-load');
      await sleep(200);
      ok(JSON.stringify(await c.page.evaluate(() => window.__stateLoaded)) === '[9,8,7,6]', 'load gives the core the saved bytes');
      await c.page.focus('#np-pause');
      await c.page.keyboard.press('Enter');
      await sleep(150);
      ok(((await c.page.evaluate(() => window.__mask)) & 8) === 0, 'Enter on a focused button does not press START in the game');
      ok((await c.page.textContent('#np-pause')) === 'เล่นต่อ', 'Enter on the focused pause button toggles pause (the button got the key)');
      ok(c.errs.length === 0, 'no page errors in suspend and focus (' + c.errs.slice(0, 2).join(' | ') + ')');
      await c.ctx.close();
    }
    {
      const d = await openRoomWithGame(browser, base, false);
      ok(await d.page.isDisabled('#np-state-save'), 'save state is disabled when the core has no saveState');
      ok(await d.page.isDisabled('#np-state-load'), 'load state is disabled when the core has no loadState');
      await d.ctx.close();
    }

    console.log('== 6e. screenshot inside the app goes through saveFile');
    {
      const c = await openRoomWithGame(browser, base, true);
      await c.page.evaluate(() => {
        window.__calls = [];
        window.ninoNative = { bridge: 4, call(op, p) { window.__calls.push({ op, name: p.name, mime: p.mime }); return Promise.resolve({ saved: true }); } };
      });
      let downloads = 0;
      c.page.on('download', () => { downloads++; });
      await c.page.click('button:has-text("ถ่ายรูป")');
      await sleep(500);
      const calls = await c.page.evaluate(() => window.__calls);
      ok(calls.length === 1 && calls[0].op === 'saveFile' && /^NINO-DS-.*\.png$/.test(calls[0].name) && calls[0].mime === 'image/png', `screenshot is saved through the app (${JSON.stringify(calls)})`);
      ok(downloads === 0, 'no browser download for the screenshot inside the app');
      await c.ctx.close();
    }

    console.log('== 6f. on-screen layout matches the DS: D-pad left, X top, Y left, A right, B bottom, L/R top corners');
    {
      const c = await openRoomWithGame(browser, base, true);
      await c.page.click('button:has-text("ตั้งค่า")');
      await c.page.locator('#np-control-mode').selectOption('dpad');
      await c.page.click('button:has-text("ตั้งค่า")');
      await c.page.evaluate(() => document.getElementById('np-controls') || 1);
      const box = async (k) => c.page.locator(`[data-key="${k}"]`).first().boundingBox();
      const [X, Y, A, B, U, D, L, R, LE, RI, SE, ST] = await Promise.all(['X','Y','A','B','UP','DOWN','L','R','LEFT','RIGHT','SELECT','START'].map(box));
      const cx = (b) => b.x + b.width / 2, cy = (b) => b.y + b.height / 2;
      const layoutDiag = await c.page.evaluate(() => Object.fromEntries(['play','np-console','np-shoulder','np-controls','np-dpad','np-face','np-mid'].map(id => { const e=document.getElementById(id)||document.querySelector('.'+id); if(!e)return [id,null]; const r=e.getBoundingClientRect(),s=getComputedStyle(e); return [id,{x:r.x,y:r.y,w:r.width,h:r.height,display:s.display,position:s.position,grid:s.gridTemplateColumns}]; })));
      console.log('NDS_LAYOUT_DIAG '+JSON.stringify({layoutDiag,L,R,U,D,A,B,LE,RI,SE,ST}));
      ok(cy(X) < cy(Y) - 10 && Math.abs(cx(X) - cx(B)) < 4 && cy(X) < cy(B), 'X is above, B is below, and they share a column');
      ok(Math.abs(cy(Y) - cy(A)) < 4 && cx(Y) < cx(A) - 20, 'Y is left of A on the same row');
      ok(cx(A) > cx(X) && cx(Y) < cx(X), 'face buttons form a diamond around the centre column');
      ok(cx(LE) < cx(U) && cx(RI) > cx(U) && Math.abs(cx(U) - cx(D)) < 4, 'D-pad cross: left and right outside, up and down in the same column');
      ok(cx(L) < cx(R) && cy(L) < cy(U) && cy(R) < cy(U), 'L and R sit above the controls, at the two ends');
      // L กว้างกว่าปุ่มทิศ จุดศูนย์กลางจึงอยู่ทางขวาของ LEFT แม้ขอบซ้ายจะตรงกันพอดี
      // มุมคือขอบ: ขอบซ้ายของ L ตรงขอบซ้ายของ LEFT และขอบขวาของ R ตรงขอบขวาของ A
      ok(L.x <= LE.x + 4 && R.x + R.width >= A.x + A.width - 4, 'L is the left corner and R the right corner (edges)');
      ok(cx(SE) < cx(ST) && Math.abs(cy(SE) - cy(ST)) < 4 && cy(SE) > cy(B), 'Select and Start sit together below the face buttons');
      const viewportWidth = await c.page.evaluate(() => document.documentElement.clientWidth);
      ok(cx(U) < viewportWidth / 2 && cx(X) > viewportWidth / 2,
        'the D-pad is in the left half and the face-button cluster is in the right half');
      await c.page.screenshot({ path: path.join(os.tmpdir(), 'layout-check.png'), fullPage: false });
      await c.ctx.close();
    }

    console.log('== 6g. background lifecycle pauses NDS, releases controls and requires an explicit resume');
    {
      const c = await openRoomWithGame(browser, base, true);
      await c.page.keyboard.down('ArrowRight');
      await sleep(120);
      ok((await c.page.evaluate(() => NDS_PLAYER.status())) === 'running', 'NDS starts in running state');
      await c.page.evaluate(() => window.dispatchEvent(new Event('nino:background')));
      await sleep(180);
      ok((await c.page.evaluate(() => NDS_PLAYER.status())) === 'paused', 'background event pauses NDS');
      ok((await c.page.evaluate(() => window.__mask)) === 0, 'background pause releases all held buttons');
      await c.page.evaluate(() => window.dispatchEvent(new Event('nino:foreground')));
      ok((await c.page.evaluate(() => NDS_PLAYER.status())) === 'paused', 'foreground does not unexpectedly resume gameplay');
      await c.page.click('#np-pause');
      ok((await c.page.evaluate(() => NDS_PLAYER.status())) === 'running', 'player resumes only after explicit user input');
      await c.ctx.close();
    }

    console.log('== 6. a core without the optional functions still plays');
    const b = await openRoomWithGame(browser, base, false);
    ok(await b.page.$eval('#play', el => el.classList.contains('on')), 'game page opens without optional functions');
    await b.page.click('button:has-text("ตั้งค่า")');
    await sleep(200);
    const sb = await b.page.textContent('#np-support');
    ok(/setKeys.*ยังไม่มี/.test(sb) && /audioBuffer.*ยังไม่มี/.test(sb), 'support list reports the missing functions honestly');
    ok(b.errs.length === 0, 'no page errors without optional functions (' + b.errs.slice(0, 2).join(' | ') + ')');
    await b.ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
