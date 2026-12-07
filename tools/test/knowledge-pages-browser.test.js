// ทดสอบคลังความรู้ในเบราว์เซอร์จริง: ปุ่มในหน้าเล่ม, ลูกศรที่ขอบ, พลิกพร้อมแอนิเมชัน, เขียนและบันทึก, เก็บค่าหลังโหลดใหม่, ไฟล์เดิมไม่เปลี่ยน
const os = require('os');
const path = require('path');
const H = require('./harness.js');

const BOOK = 'skills/code/debug/debug-loop/';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

(async () => {
  const want = require(path.join(H.ROOT, 'skills/manifest.json')).filter(x => /\/Skill\.md$/.test(x)).length;
  const h = await H.start();
  try {
    const { page } = h;
    await page.goto(h.base + '/index.html');
    await page.waitForFunction(w => window.ninoShelf && window.ninoPages && window.ninoLib && window.ninoLib.fs &&
      window.ninoLib.fs.keys().filter(k => /^skills\/[^/]+\/[^/]+\/[^/]+\/Skill\.md$/.test(k)).length >= w, want, { timeout: 120000 });

    const before = await page.evaluate(b => ({ skill: window.ninoLib.fs.read(b + 'Skill.md'), nb: window.ninoLib.fs.read(b + 'notebook.md') }), BOOK);

    // เปิดเล่มแล้วกดปุ่มคลังความรู้
    await page.evaluate(b => window.ninoShelf.openBook(b, 'skill'), BOOK);
    await page.click('#sh-kp');
    await page.waitForSelector('#nino-pages .kp-spread', { timeout: 5000 });

    // ลูกศรอยู่ขอบกระดาษ และไม่มีการเลื่อนแนวนอน
    const geo = await page.evaluate(() => {
      const sp = document.getElementById('kp-spread').getBoundingClientRect();
      const l = document.querySelector('#nino-pages [data-act="prev"]').getBoundingClientRect();
      const r = document.querySelector('#nino-pages [data-act="next"]').getBoundingClientRect();
      return { spL: sp.left, spR: sp.right, lL: l.left, rR: r.right, sw: document.documentElement.scrollWidth, iw: innerWidth };
    });
    ok(geo.lL - geo.spL < 16 && geo.spR - geo.rR < 16, 'ลูกศรซ้ายขวาต้องอยู่ที่ขอบกระดาษ: ' + JSON.stringify(geo));
    ok(geo.sw <= geo.iw, 'หน้าต้องไม่มีแถบเลื่อนแนวนอนที่ความกว้างมือถือ (' + geo.sw + ' > ' + geo.iw + ')');

    // ยังไม่มีหน้า: เห็นปุ่มสร้างหน้า 1
    let st = await page.evaluate(() => ({ count: window.ninoPages.count('skills/code/debug/debug-loop/'), add1: !!document.querySelector('[data-act="add"]'), label: document.querySelector('[data-act="add"]') && document.querySelector('[data-act="add"]').textContent }));
    ok(st.count === 0 && st.add1 && /หน้า 1/.test(st.label), 'เล่มใหม่ต้องมีปุ่ม "สร้างหน้า 1": ' + JSON.stringify(st));

    // สร้างหน้า 1 แล้วเขียน
    await page.click('[data-act="add"]');
    await page.waitForSelector('#nino-pages .kp-ta[data-n="1"]');
    await page.fill('#nino-pages .kp-ta[data-n="1"]', 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด');
    await page.click('#nino-pages .kp-title'); // เสียโฟกัส = บันทึก
    await page.waitForTimeout(150);
    const saved1 = await page.evaluate(b => window.ninoLib.fs.read(b + 'pages/001.md'), BOOK);
    ok(saved1 === 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด', 'เมื่อเสียโฟกัสต้องบันทึกหน้า 1: ' + JSON.stringify(saved1));

    // สร้างหน้า 2 จากขวา
    await page.click('[data-act="add"]');
    await page.waitForFunction(() => window.ninoPages.count('skills/code/debug/debug-loop/') === 2, null, { timeout: 5000 });
    ok(true, 'สร้างหน้า 2 แล้ว');

    // พลิกไปหน้า 3-4 ต้องมีแอนิเมชัน และหน้า 3 เป็นหน้าสร้างใหม่
    await page.click('#nino-pages [data-act="next"]');
    const turnClass = await page.evaluate(() => document.getElementById('kp-spread').className);
    ok(/kp-next/.test(turnClass), 'ตอนพลิกไปหน้าถัดไปต้องมีคลาสแอนิเมชัน kp-next: ' + turnClass);
    await page.waitForSelector('#nino-pages [data-act="add"]');
    st = await page.evaluate(() => document.querySelector('#nino-pages .kp-pno') && document.querySelector('#nino-pages .kp-meta').textContent);
    ok(/ดูหน้า 3–4/.test(st), 'หลังพลิกต้องเห็นหน้า 3–4: ' + st);

    // พลิกกลับด้วยลูกศรซ้าย แล้วเห็นข้อความเดิม
    await page.click('#nino-pages [data-act="prev"]');
    await page.waitForSelector('#nino-pages .kp-ta[data-n="1"]');
    const back = await page.inputValue('#nino-pages .kp-ta[data-n="1"]');
    ok(back === 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด', 'พลิกกลับแล้วต้องเห็นเนื้อหาหน้า 1 เดิม');

    // คีย์ลูกศรขวาบนคีย์บอร์ด (ไม่อยู่ในช่องพิมพ์)
    await page.click('#nino-pages .kp-title');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    const afterKey = await page.evaluate(() => document.querySelector('#nino-pages .kp-meta').textContent);
    ok(/ดูหน้า 3–4/.test(afterKey), 'กดลูกศรขวาบนคีย์บอร์ดต้องพลิกไปหน้า 3–4: ' + afterKey);
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(100);

    // ปิดด้วย Escape แล้วไฟล์เดิมต้องไม่เปลี่ยน
    await page.keyboard.press('Escape');
    const gone = await page.evaluate(() => !document.getElementById('nino-pages'));
    ok(gone, 'Escape ต้องปิดคลังความรู้');
    const after = await page.evaluate(b => ({ skill: window.ninoLib.fs.read(b + 'Skill.md'), nb: window.ninoLib.fs.read(b + 'notebook.md') }), BOOK);
    ok(after.skill === before.skill && after.nb === before.nb, 'Skill.md และ notebook.md ต้องไม่เปลี่ยนหลังใช้คลังความรู้');

    // โหลดใหม่แล้วเนื้อหายังอยู่
    await page.reload();
    await page.waitForFunction(() => window.ninoPages && window.ninoLib && window.ninoLib.fs, null, { timeout: 60000 });
    const persisted = await page.evaluate(b => ({ n: window.ninoPages.count(b), t: window.ninoLib.fs.read(b + 'pages/001.md') }), BOOK);
    ok(persisted.n === 2 && persisted.t === 'บทเรียนแรก: วนซ้ำต้องมีจุดหยุด', 'หลังโหลดใหม่ต้องยังมี 2 หน้าและข้อความเดิม: ' + JSON.stringify(persisted));

    // เพดาน 100 หน้า: ต้องปฏิเสธหน้าที่ 101
    const cap = await page.evaluate(() => {
      const S = window.ninoPages.store();
      let last = null;
      while (S.count('skills/code/debug/debug-loop/') < 100) last = S.add('skills/code/debug/debug-loop/');
      const over = S.add('skills/code/debug/debug-loop/');
      return { lastOk: last.ok, count: S.count('skills/code/debug/debug-loop/'), overOk: over.ok, overErr: over.error || '' };
    });
    ok(cap.lastOk && cap.count === 100 && !cap.overOk && /100/.test(cap.overErr), 'เพดาน 100 หน้าต้องทำงาน: ' + JSON.stringify(cap));

    // ภาพจริงที่ความกว้างมือถือ เพื่อตรวจด้วยตา
    await page.evaluate(b => window.ninoShelf.openBook(b, 'skill'), BOOK);
    await page.click('#sh-kp');
    await page.waitForSelector('#nino-pages .kp-spread');
    await page.waitForTimeout(300);
    const shot = process.env.KP_SHOT || path.join(os.tmpdir(), 'knowledge-pages.png');
    await page.screenshot({ path: shot });

    ok(h.errors.length === 0, 'ต้องไม่มี page error: ' + h.errors.slice(0, 2).join(' | '));
  } catch (e) {
    fail++; console.log('  FAIL: ' + (e && e.message || e));
  } finally {
    await h.close();
  }
  console.log('knowledge-pages-browser: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
})();
