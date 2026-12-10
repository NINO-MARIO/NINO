/* Browser test: เอฟเฟกต์กดปุ่มทั้งแอป บนมือถือ 390 px */
const { start } = require('./harness');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== เอฟเฟกต์กดปุ่มทั้งแอป 390 px');
  const h = await start();
  const { page } = h;
  await page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.ninoButtonFx, null, { timeout: 30000 });

  // ปุ่มทดสอบ: คลาสที่ใช้จริงในแอป + ปุ่มสร้างทีหลัง + ปุ่มปิดใช้งาน + ปุ่มใน data-nofx
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'fx-box';
    box.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;display:flex;gap:8px;flex-wrap:wrap;width:370px;background:#222;padding:8px';
    const mk = (id, cls, txt, extra) => { const b = document.createElement('button'); b.id = id; b.className = cls; b.textContent = txt; b.type = 'button'; if (extra) extra(b); box.appendChild(b); return b; };
    mk('t1', 'btn-tactile', 'tactile');
    mk('t2', 'nino-iconbtn', 'ic');
    mk('t3', 'np-b', 'np');
    mk('t4', 'mb', 'mb');
    mk('t5', '', 'dyn', b => { window.__clicks = 0; b.addEventListener('click', () => window.__clicks++); });
    mk('t6', 'btn-tactile', 'off', b => { b.disabled = true; });
    const w = document.createElement('div'); w.setAttribute('data-nofx', ''); const nb = document.createElement('button'); nb.id = 't7'; nb.textContent = 'nofx'; w.appendChild(nb); box.appendChild(w);
    document.body.appendChild(box);
  });
  const down = id => page.evaluate(i => { const e = document.getElementById(i); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }, id);
  const state = id => page.evaluate(i => { const e = document.getElementById(i); return { fx: e.classList.contains('nino-fx'), beams: e.querySelectorAll('.nino-fx-beam i').length, text: e.textContent, anim: getComputedStyle(e).animationName }; }, id);

  // 1) ทุกแบบของปุ่มมีเอฟเฟกต์ เส้น 3 เส้น และข้อความปุ่มไม่เปลี่ยน
  for (const [id, txt] of [['t1', 'tactile'], ['t2', 'ic'], ['t3', 'np'], ['t4', 'mb'], ['t5', 'dyn']]) {
    await down(id);
    const s = await state(id);
    ok(s.fx && s.beams === 3, id + ' ได้เอฟเฟกต์และเส้น 3 เส้น: ' + JSON.stringify(s));
    ok(s.text === txt, id + ' ข้อความปุ่มไม่เปลี่ยน');
    ok(/ninoFxBlink/.test(s.anim), id + ' กระพริบ (animation=' + s.anim + ')');
  }

  // 2) ปุ่มปิดใช้งานและ data-nofx ไม่มีเอฟเฟกต์
  await down('t6'); await down('t7');
  ok(!(await state('t6')).fx, 'ปุ่มที่ปิดใช้งานไม่มีเอฟเฟกต์');
  ok(!(await state('t7')).fx, 'ปุ่มใน data-nofx ไม่มีเอฟเฟกต์');

  // 3) ภาพกลางแอนิเมชัน (ตรวจด้วยตา)
  if (process.env.FX_SHOT) {
    await down('t3');
    await page.waitForTimeout(230);
    await page.screenshot({ path: process.env.FX_SHOT, clip: { x: 0, y: 0, width: 390, height: 120 } });
  }

  // 4) กดซ้ำเริ่มใหม่ ไม่ซ้อนเส้น และกดคลิกเดิมนับ 1 ครั้งต่อ 1 คลิก
  await down('t1'); await down('t1');
  ok((await state('t1')).beams === 3, 'กดซ้ำไม่ซ้อนเส้น');
  await page.evaluate(() => document.getElementById('t5').click());
  ok(await page.evaluate(() => window.__clicks) === 1, 'ตัวจัดการคลิกเดิมถูกเรียกครั้งเดียว');

  // 5) ความปลอดภัย: ไม่เกิน 3 ครั้งต่อวินาที
  const rate = await page.evaluate(() => window.ninoButtonFx.FLASHES / (window.ninoButtonFx.DURATION_MS / 1000));
  ok(rate <= 3, 'กระพริบ ' + rate + ' ครั้ง/วินาที (ต้องไม่เกิน 3)');

  // 6) เอฟเฟกต์จบแล้วถอดออกครบ
  await page.waitForTimeout(1300);
  const gone = await page.evaluate(() => document.querySelectorAll('.nino-fx,.nino-fx-beam,.nino-fx-rel').length);
  ok(gone === 0, 'เอฟเฟกต์ถูกถอดครบหลังจบ (เหลือ ' + gone + ')');

  // 7) reduced-motion: ไม่กระพริบ
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await down('t2');
  const rm = await state('t2');
  ok(rm.fx && rm.anim === 'none', 'reduced-motion ไม่กระพริบ (animation=' + rm.anim + ')');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow <= 0, 'ไม่มีแถบเลื่อนแนวนอน (เกิน ' + overflow + ' px)');
  const logs = h.errors.concat(h.logs.filter(t => !/ERR_FAILED|Failed to load resource|net::/.test(t)));
  ok(logs.length === 0, 'ไม่มีข้อผิดพลาดในคอนโซล: ' + logs.join(' | ').slice(0, 300));

  await h.close();
  console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
