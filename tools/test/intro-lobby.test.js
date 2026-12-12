/* หน้าล็อบบี้เปิดแอป (เบราว์เซอร์): 1) เข้า→คลิปตามลำดับ→แสงเข้าแอป 2) กดข้าม 3) ลดการเคลื่อนไหว = ไม่แสดง 4) คลิปเสียหาย = เข้าแอปทันทีไม่ค้าง
   รัน: node tools/test/intro-lobby.test.js */
'use strict';
const assert = require('assert');
const { start } = require('./harness');

async function lobbyGone(page, ms) {
  await page.waitForFunction(() => !document.getElementById('nino-lobby'), null, { timeout: ms });
}

(async () => {
  // 1) เส้นทางปกติ
  let h = await start({ intro: true });
  try {
    await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
    const canMp4 = await h.page.evaluate(() => !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
    await h.page.evaluate(() => {
      window.__srcs = [];
      const v = document.getElementById('nl-video');
      v.addEventListener('loadstart', () => window.__srcs.push(String(v.currentSrc || v.src).split('/').pop()));
      // ทุกคลิปต้องแสดงเฉพาะตอนเล่นจริง (มีคลาส nl-live ตอน playing) ไม่โชว์ placeholder ตอนโหลด
      window.__liveAtPlaying = [];
      v.addEventListener('playing', () => window.__liveAtPlaying.push(v.classList.contains('nl-live')));
    });
    await h.page.click('#nl-enter');
    await lobbyGone(h.page, 30000);
    const after = await h.page.evaluate(() => ({
      srcs: window.__srcs,
      live: window.__liveAtPlaying,
      reveal: document.getElementById('nino').classList.contains('nino-reveal'),
      done: window.ninoLobby.finished(),
    }));
    assert.strictEqual(after.done, true, 'ล็อบบี้ต้องจบ');
    assert.strictEqual(after.reveal, true, 'ต้องมีแสงไซไฟตอนเข้าแอป');
    if (canMp4) assert.deepStrictEqual(after.srcs, ['intro-first.mp4', 'intro-second.mp4'], 'ลำดับคลิปต้องเป็น first แล้ว second');
    if (canMp4) assert.deepStrictEqual(after.live, [true, true], 'ทุกคลิปต้องโชว์เฉพาะตอน playing (nl-live)');
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 1) เข้า→คลิป→แอป: คลิป=' + JSON.stringify(after.srcs) + ' · เบราว์เซอร์นี้เล่น mp4 ได้=' + canMp4);
  } finally { await h.close(); }

  // 2) กดข้าม
  h = await start({ intro: true });
  try {
    await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
    await h.page.click('#nl-enter');
    await h.page.waitForSelector('#nl-skip', { state: 'visible', timeout: 5000 });
    await h.page.click('#nl-skip');
    await lobbyGone(h.page, 5000);
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 2) กดข้ามแล้วเข้าแอปทันที');
  } finally { await h.close(); }

  // 3) ผู้ใช้ตั้งลดการเคลื่อนไหว: ไม่แสดงล็อบบี้
  h = await start({ intro: true });
  try {
    await h.page.emulateMedia({ reducedMotion: 'reduce' });
    await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForFunction(() => !!document.getElementById('nino'), null, { timeout: 20000 });
    const r = await h.page.evaluate(() => ({
      lobby: !!document.getElementById('nino-lobby'),
      reveal: document.getElementById('nino').classList.contains('nino-reveal'),
      done: window.ninoLobby.finished(),
    }));
    assert.strictEqual(r.lobby, false, 'ต้องไม่แสดงล็อบบี้เมื่อลดการเคลื่อนไหว');
    assert.strictEqual(r.reveal, false, 'ต้องไม่มีแสงเมื่อลดการเคลื่อนไหว');
    assert.strictEqual(r.done, true, 'ต้องถือว่าจบแล้ว');
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 3) ลดการเคลื่อนไหว: ไม่แสดงล็อบบี้');
  } finally { await h.close(); }

  // 4) คลิปเสียหาย: ต้องเข้าแอปทันที ไม่ค้าง
  h = await start({ intro: true });
  try {
    await h.page.route('**/assets/intro/intro-first.mp4', r => r.abort());
    await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
    await h.page.click('#nl-enter');
    await lobbyGone(h.page, 15000);
    const r = await h.page.evaluate(() => window.ninoLobby.finished());
    assert.strictEqual(r, true, 'คลิปเสียหายต้องทำให้เข้าแอปได้');
    console.log('ผ่าน 4) คลิปเสียหาย: เข้าแอปต่อได้ ไม่ค้าง');
  } finally { await h.close(); }

  console.log('ผ่านทั้งหมด: หน้าล็อบบี้เปิดแอป 4 กรณี');
})().catch(e => { console.error('ไม่ผ่าน: ' + e.message); process.exit(1); });
