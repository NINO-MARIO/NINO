// ทดสอบ Hybrid RRF ในเบราว์เซอร์จริง (ทดสอบผ่าน window.ninoWeb.localHits ซึ่งแชทและการวิจัยเรียกใช้):
//  - ปิด flag: ผลต้องตรง snapshot ของ baseline (tools/test/fixtures/rrf-baseline.json) ทุกไบต์
//  - เปิด flag: recall@4 และ MRR ต้องไม่แย่กว่า baseline บนชุดทดสอบที่กำหนดไว้ และคำทักทายต้องได้ผลว่าง
//  - เวลา: การสร้างดัชนีครั้งแรก ไม่เกิน 300 ms, การเรียกซ้ำเฉลี่ยไม่ช้ากว่า baseline
const path = require('path');
const H = require('./harness.js');
const fx = require('./fixtures/rrf-fixture.json');
const snap = require('./fixtures/rrf-baseline.json');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

function metrics(rows) {
  let n = 0, hit = 0, mrr = 0, negHits = 0;
  for (const r of rows) {
    if (!r.want) { if (r.hits.length) negHits++; continue; }
    n++;
    const i = r.hits.findIndex(h => h.title === r.want);
    if (i >= 0) { hit++; mrr += 1 / (i + 1); }
  }
  return { recallAt4: hit / n, mrr: mrr / n, negHits };
}

(async () => {
  const want = require(path.join(H.ROOT, 'skills/manifest.json')).filter(x => /\/Skill\.md$/.test(x)).length;
  const h = await H.start();
  try {
    const { page } = h;
    await page.goto(h.base + '/index.html');
    await page.waitForFunction(w => window.ninoWeb && window.ninoRRF && window.ninoLib && window.ninoLib.fs &&
      window.ninoLib.fs.keys().filter(k => /^skills\/[^/]+\/[^/]+\/[^/]+\/Skill\.md$/.test(k)).length >= w, want, { timeout: 120000 });

    const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return (h >>> 0).toString(16).padStart(8, '0') + ':' + s.length; };
    const run = async cases => (await page.evaluate(cs => cs.map(c => ({ q: c.q, want: c.want, hits: (window.ninoWeb.localHits(c.q) || []).map(x => ({ src: x.src, title: x.title, url: x.url, text: x.text })) })), cases))
      .map(r => ({ q: r.q, want: r.want, hits: r.hits.map(h => ({ src: h.src, title: h.title, url: h.url, text: fnv(h.text) })) }));
    const setFlag = on => page.evaluate(v => window.ninoRRF.setEnabled(v), on);

    // ปิด flag ต้องเท่ากับของเดิม
    ok((await page.evaluate(() => window.ninoRRF.enabled())) === false, 'flag ต้องปิดเป็นค่าเริ่มต้น');
    const off = await run(fx.cases);
    ok(JSON.stringify(off) === JSON.stringify(snap.rows), 'flag ปิดแล้วผลค้นต้องตรง baseline ทุกไบต์ (เทียบ hash ของข้อความ)');

    // เวลาการสร้างดัชนีครั้งแรก (เรียกครั้งแรกหลังเปิด flag)
    await setFlag(true);
    const cold = await page.evaluate(() => { const a = performance.now(); window.ninoWeb.localHits('reuse code'); return performance.now() - a; });
    ok(cold <= 300, 'การสร้างดัชนีครั้งแรกต้องไม่เกิน 300 ms แต่ได้ ' + cold.toFixed(1));

    // เปิด flag: คุณภาพ
    const on = await run(fx.cases);
    const mOn = metrics(on), mBase = metrics(snap.rows);
    ok(mOn.recallAt4 >= mBase.recallAt4, 'recall@4 ต้องไม่ต่ำกว่า baseline: ' + mOn.recallAt4 + ' < ' + mBase.recallAt4);
    ok(mOn.mrr >= mBase.mrr, 'MRR ต้องไม่ต่ำกว่า baseline: ' + mOn.mrr + ' < ' + mBase.mrr);
    ok(mOn.negHits === 0, 'คำทักทายต้องได้ผลว่างเมื่อเปิด flag');
    ok(on.every(r => r.hits.every(x => x.src && x.title && x.url && x.text)), 'ทุกผลต้องมี src, title, url, text');

    // เวลาการเรียกซ้ำ: ไม่ช้ากว่า baseline (ค่าเฉลี่ยมัธยฐานต่อคำค้น)
    const med = await page.evaluate(cs => {
      const ts = cs.map(c => { const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); window.ninoWeb.localHits(c.q); t.push(performance.now() - a); } t.sort((x, y) => x - y); return t[3]; });
      return ts.reduce((x, y) => x + y, 0) / ts.length;
    }, fx.cases);
    const baseMed = snap.medianMs.reduce((x, y) => x + y, 0) / snap.medianMs.length;
    ok(med <= baseMed, 'เวลาเฉลี่ยเมื่อเปิด flag (' + med.toFixed(2) + ' ms) ต้องไม่เกิน baseline (' + baseMed.toFixed(2) + ' ms)');

    // ปิด flag กลับมาต้องได้ของเดิม (ไม่มีสถานะค้าง)
    await setFlag(false);
    const back = await run(fx.cases);
    ok(JSON.stringify(back) === JSON.stringify(snap.rows), 'ปิด flag กลับแล้วต้องได้ผลตรง baseline อีกครั้ง');

    ok(h.errors.length === 0, 'ต้องไม่มี page error: ' + h.errors.slice(0, 2).join(' | '));
    console.log('  recall@4 base ' + mBase.recallAt4.toFixed(3) + ' → RRF ' + mOn.recallAt4.toFixed(3) + ', MRR ' + mBase.mrr.toFixed(3) + ' → ' + mOn.mrr.toFixed(3) + ', cold ' + cold.toFixed(1) + ' ms, warm ' + med.toFixed(2) + ' ms');
  } catch (e) {
    fail++; console.log('  FAIL: ' + (e && e.message || e));
  } finally {
    await h.close();
  }
  console.log('rrf-browser: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
})();
