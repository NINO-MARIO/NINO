// ทดสอบปุ่ม RRF ในเบราว์เซอร์จริง: วางซ้ายของปุ่มตัวโน้ต, สถานะตรงกับ flag, กดสลับแล้วเก็บค่า, ปุ่มเร่งเสียงเดิมยังอยู่
const H = require('./harness.js');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

(async () => {
  const h = await H.start();
  try {
    const { page } = h;
    await page.goto(h.base + '/index.html');
    await page.waitForFunction(() => document.getElementById('rrf-btn') && document.getElementById('music-btn') && document.getElementById('boost-btn'), null, { timeout: 60000 });

    const layout = await page.evaluate(() => {
      const r = document.getElementById('rrf-btn').getBoundingClientRect();
      const m = document.getElementById('music-btn').getBoundingClientRect();
      const same = document.getElementById('rrf-btn').parentNode === document.getElementById('music-btn').parentNode;
      const nextIsMusic = document.getElementById('rrf-btn').nextElementSibling === document.getElementById('music-btn');
      const boost = document.getElementById('boost-btn').getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, mLeft: m.left, mTop: m.top, mRight: m.right, bLeft: boost.left, same, nextIsMusic, width: innerWidth, sw: document.documentElement.scrollWidth, pressed: document.getElementById('rrf-btn').getAttribute('aria-pressed') };
    });
    ok(layout.same && layout.nextIsMusic, 'ปุ่ม RRF ต้องอยู่แถวเดียวกับปุ่มตัวโน้ตและอยู่ก่อนปุ่มตัวโน้ตทันที');
    ok(layout.right <= layout.mLeft, 'ปุ่ม RRF ต้องอยู่ทางซ้ายของปุ่มตัวโน้ต (right ' + layout.right + ' ≤ left ' + layout.mLeft + ')');
    ok(Math.abs(layout.top - layout.mTop) < 2, 'ปุ่มต้องอยู่ระดับเดียวกัน');
    ok(layout.bLeft >= layout.mRight, 'ปุ่มเร่งเสียงเดิมต้องยังอยู่ทางขวาของปุ่มตัวโน้ต');
    ok(layout.sw <= layout.width, 'หน้าไม่ควรมีแถบเลื่อนแนวนอนที่ความกว้างมือถือ (' + layout.sw + ' > ' + layout.width + ')');
    ok(layout.pressed === 'false', 'เริ่มต้นต้องแสดงว่าปิด (aria-pressed=false)');

    // กดเปิด
    await page.click('#rrf-btn');
    const on = await page.evaluate(() => ({ flag: localStorage.getItem('nino.hybridRRF'), pressed: document.getElementById('rrf-btn').getAttribute('aria-pressed'), enabled: window.ninoRRF.enabled() }));
    ok(on.flag === '1' && on.pressed === 'true' && on.enabled === true, 'กดแล้วต้องเปิด flag และ aria-pressed=true: ' + JSON.stringify(on));

    // กดปิด
    await page.click('#rrf-btn');
    const off = await page.evaluate(() => ({ flag: localStorage.getItem('nino.hybridRRF'), pressed: document.getElementById('rrf-btn').getAttribute('aria-pressed'), enabled: window.ninoRRF.enabled() }));
    ok(off.flag === '0' && off.pressed === 'false' && off.enabled === false, 'กดอีกครั้งต้องปิดกลับ: ' + JSON.stringify(off));

    // ค่าที่เปิดค้างไว้ต้องแสดงถูกหลังโหลดใหม่
    await page.evaluate(() => window.ninoRRF.setEnabled(true));
    await page.reload();
    await page.waitForFunction(() => document.getElementById('rrf-btn'), null, { timeout: 60000 });
    const reload = await page.evaluate(() => document.getElementById('rrf-btn').getAttribute('aria-pressed'));
    ok(reload === 'true', 'หลังโหลดใหม่ปุ่มต้องแสดงสถานะที่เปิดค้างไว้');
    await page.evaluate(() => window.ninoRRF.setEnabled(false));

    // ไม่มีการใส่ปุ่มซ้ำ
    const count = await page.evaluate(() => document.querySelectorAll('#rrf-btn').length);
    ok(count === 1, 'ต้องมีปุ่ม RRF เพียงปุ่มเดียว แต่มี ' + count);

    // ตรวจทุกแท็บของแถบงาน: ปุ่มต้องอยู่ซ้ายของปุ่มตัวโน้ตในทุกแท็บที่มีปุ่มตัวโน้ต
    const tabs = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map(b => b.textContent.trim()).filter(t => ['Code', 'Roleplay', 'มิ้ม'].includes(t)));
    for (const name of tabs) {
      await page.evaluate(n => { const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.trim() === n); if (b) b.click(); }, name);
      await page.waitForTimeout(400);
      const t = await page.evaluate(() => {
        const r = document.getElementById('rrf-btn'), m = document.getElementById('music-btn');
        if (!r || !m) return { present: !!r, musicPresent: !!m };
        const a = r.getBoundingClientRect(), b = m.getBoundingClientRect();
        return { present: true, musicPresent: true, w: a.width, left: a.right <= b.left, rowOk: Math.abs(a.top - b.top) < 2 };
      });
      if (t.musicPresent) ok(t.present && t.w > 0 && t.left && t.rowOk, 'แท็บ ' + name + ': ปุ่ม RRF ต้องแสดงซ้ายของปุ่มตัวโน้ตในแถวเดียวกัน ' + JSON.stringify(t));
    }
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.trim() === 'Code'); if (b) b.click(); });

    ok(h.errors.length === 0, 'ต้องไม่มี page error: ' + h.errors.slice(0, 2).join(' | '));
  } catch (e) {
    fail++; console.log('  FAIL: ' + (e && e.message || e));
  } finally {
    await h.close();
  }
  console.log('rrf-toggle: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
})();
