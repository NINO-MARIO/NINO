/* หน้าล็อบบี้ (index.html) → หน้าแชท (chat.html): 1) เข้า→คลิปตามลำดับ→หน้าแชทพร้อมแสง 2) กดข้าม
   3) ลดการเคลื่อนไหว → ไปหน้าแชทเลย ไม่แสดงแสง 4) คลิปเสียหาย → ไปหน้าแชทต่อได้ ไม่ค้าง
   รัน: node tools/test/intro-lobby.test.js */
'use strict';
const assert = require('assert');
const { start } = require('./harness');

const clipName = (u) => String(u).split('/').pop();
const dedupe = (a) => a.filter((x, i) => i === 0 || x !== a[i - 1]);

async function openLobby(h) {
  await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
  await h.page.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
}

(async () => {
  // 1) เส้นทางปกติ
  let h = await start({ intro: true });
  try {
    const srcs = [];
    const live = [];
    await h.page.exposeFunction('__clipReport', (src, isLive) => live.push([src, isLive]));
    await h.page.addInitScript(() => {
      document.addEventListener('playing', (e) => {
        if (e.target && e.target.id === 'nl-video' && window.__clipReport) {
          const v = e.target;
          setTimeout(() => window.__clipReport(String(v.currentSrc).split('/').pop(), v.classList.contains('nl-live')), 0);
        }
      }, true);
    });
    h.page.on('request', (r) => { if (/intro-.*\.mp4$/.test(r.url())) srcs.push(clipName(r.url())); });
    await openLobby(h);
    const canMp4 = await h.page.evaluate(() => !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
    await h.page.click('#nl-enter');
    await h.page.waitForURL(/chat\.html\?reveal=1/, { timeout: 45000 });
    await h.page.waitForFunction(() => {
      const n = document.getElementById('nino');
      return !!n && n.classList.contains('nino-reveal');
    }, null, { timeout: 8000 });
    assert.strictEqual(h.page.url().includes('chat.html'), true, 'ต้องไปหน้าแชท');
    if (canMp4) {
      assert.deepStrictEqual(dedupe(srcs), ['intro-first.mp4', 'intro-second.mp4'], 'ลำดับคลิปต้องเป็น first แล้ว second');
      assert.deepStrictEqual(live.map((x) => x[0]), ['intro-first.mp4', 'intro-second.mp4'], 'ทุกคลิปต้องเล่นจริงตามลำดับ');
      assert.ok(live.every((x) => x[1] === true), 'ทุกคลิปต้องโชว์เฉพาะตอน playing (nl-live)');
    }
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 1) ล็อบบี้→คลิป→หน้าแชทพร้อมแสง: คลิป=' + JSON.stringify(dedupe(srcs)) + ' · เบราว์เซอร์นี้เล่น mp4 ได้=' + canMp4);
  } finally { await h.close(); }

  // 2) กดข้าม
  h = await start({ intro: true });
  try {
    await openLobby(h);
    await h.page.click('#nl-enter');
    await h.page.waitForSelector('#nl-skip', { state: 'visible', timeout: 10000 });
    await h.page.click('#nl-skip');
    await h.page.waitForURL(/chat\.html/, { timeout: 5000 });
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 2) กดข้ามแล้วไปหน้าแชททันที');
  } finally { await h.close(); }

  // 3) ผู้ใช้ตั้งลดการเคลื่อนไหว
  h = await start({ intro: true });
  try {
    await h.page.emulateMedia({ reducedMotion: 'reduce' });
    await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForURL(/chat\.html$/, { timeout: 15000 });
    assert.strictEqual(/reveal=1/.test(h.page.url()), false, 'ลดการเคลื่อนไหวต้องไม่มีแสง');
    console.log('ผ่าน 3) ลดการเคลื่อนไหว: ไปหน้าแชทเลย ไม่มีแสง');
  } finally { await h.close(); }

  // 4) คลิปเสียหาย
  h = await start({ intro: true });
  try {
    await h.page.route('**/intro-first.mp4', (r) => r.abort());
    await openLobby(h);
    await h.page.click('#nl-enter');
    await h.page.waitForURL(/chat\.html/, { timeout: 20000 });
    console.log('ผ่าน 4) คลิปเสียหาย: ไปหน้าแชทต่อได้ ไม่ค้าง');
  } finally { await h.close(); }

  console.log('ผ่านทั้งหมด: หน้าล็อบบี้เปิดแอป 4 กรณี');
})().catch((e) => { console.error('ไม่ผ่าน:', e.message); process.exit(1); });
