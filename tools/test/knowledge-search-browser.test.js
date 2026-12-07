// ทดสอบการค้นคลังความรู้ทั้งแอปในเบราว์เซอร์จริง (เฟส C): เขียนหน้าด้วยเครื่องมือ แล้วค้นผ่าน dispatchTool
// ตรวจว่าเจอหน้าถูก ตัวกรองเล่มทำงาน ผลถูกจำกัด พรอมต์บอกการค้น และการค้นหลังมีหน้าเยอะยังเร็ว
const path = require('path');
const H = require('./harness.js');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

const A = 'skills/code/debug/debug-loop/';
const B = 'skills/code/analysis/reuse-first/';

(async () => {
  const want = require(path.join(H.ROOT, 'skills/manifest.json')).filter(x => /\/Skill\.md$/.test(x)).length;
  const h = await H.start();
  try {
    const { page } = h;
    await page.goto(h.base + '/index.html');
    await page.waitForFunction(w => window.ninoKnowledgeSearch && window.ninoKnowledgeTools && window.ninoLib && window.ninoLib.fs &&
      window.ninoLib.fs.keys().filter(k => /^skills\/[^/]+\/[^/]+\/[^/]+\/Skill\.md$/.test(k)).length >= w, want, { timeout: 120000 });

    const call = (name, args) => page.evaluate(([n, a]) => window.dispatchTool({ name: n, args: a }), [name, args]);

    // 1) เขียนหน้าด้วยเครื่องมือแล้วค้นเจอ (ผ่านเส้นทาง dispatchTool จริง)
    const w1 = await call('knowledge_write', { book: 'debug-loop', text: 'ตั้งเงื่อนไขหยุดให้วนลูปก่อนเสมอ ลูปไม่หยุดคือสาเหตุหลักของการค้าง' });
    const w2 = await call('knowledge_write', { book: 'reuse-first', text: 'ใช้ของเดิมก่อนสร้างใหม่ เพราะของเดิมผ่านการทดสอบแล้ว' });
    ok(w1 && w1.ok && w2 && w2.ok, 'เขียนหน้าทดสอบทั้งสองเล่มต้องสำเร็จ: ' + JSON.stringify([w1, w2]).slice(0, 200));
    const s1 = await call('knowledge_search', { query: 'ลูปไม่หยุด' });
    ok(s1 && s1.ok && s1.result.hits.length >= 1 && s1.result.hits[0].book === A && s1.result.hits[0].page === 1,
      'ค้นต้องได้หน้าของ debug-loop เป็นอันดับแรก: ' + JSON.stringify(s1).slice(0, 200));
    ok(s1.result.hits.every(x => x.snippet.length <= 160), 'ข้อความตัวอย่างต้องไม่เกิน 160 ตัวอักษร');

    // 2) ตัวกรองเล่มทำงานในแอปจริง
    const s2 = await call('knowledge_search', { query: 'ของเดิม', book: 'reuse-first' });
    ok(s2 && s2.ok && s2.result.hits.length >= 1 && s2.result.hits.every(x => x.book === B), 'ตัวกรองเล่มต้องคืนเฉพาะเล่มที่ระบุ: ' + JSON.stringify(s2).slice(0, 200));

    // 3) ผลจำกัดจำนวน แม้ขอมาก
    for (let i = 2; i <= 12; i++) await call('knowledge_write', { book: 'debug-loop', text: 'บันทึกลูปครั้งที่ ' + i + ' ลูปซ้ำ' });
    const s3 = await call('knowledge_search', { query: 'ลูป', limit: 50 });
    ok(s3 && s3.ok && s3.result.count <= 5, 'ผลต้องไม่เกิน 5 รายการแม้ขอ 50: ' + (s3 && s3.result && s3.result.count));

    // 4) พรอมต์บอกการค้น และยังเล็ก
    const prompt = await page.evaluate(() => ({
      sys: window.buildSystemPrompt(),
      block: window.ninoKnowledgeTools.promptBlock(window.ninoLib.fs)
    }));
    ok(prompt.sys.indexOf('knowledge_search') >= 0, 'buildSystemPrompt ต้องบอกให้ใช้ knowledge_search');
    ok(prompt.block.length < 400, 'บล็อกพรอมต์ต้องเล็กกว่า 400 ตัวอักษร (ได้ ' + prompt.block.length + ')');

    // 5) เวลา: เติมให้มีหน้าประมาณ 100 แล้ววัดการค้นหลังดัชนีพร้อม
    const bulk = await page.evaluate(async () => {
      const F = window.ninoLib.fs;
      const words = ['ลูป', 'กริด', 'คำสันธาน', 'ประโยค', 'บั๊ก', 'เงื่อนไข', 'หยุด', 'ตรวจ', 'คอลัมน์', 'สาเหตุ'];
      for (let b = 0; b < 10; b++) {
        const dir = 'skills/perf/bulk/b' + b + '/';
        F.write(dir + 'Skill.md', '# เล่มทดสอบ ' + b + '\nคำอธิบาย');
        for (let p = 1; p <= 10; p++) {
          let t = '';
          for (let k = 0; t.length < 2500; k++) t += words[(b * 7 + p * 3 + k * 5) % words.length] + ' ';
          F.write(dir + 'pages/' + String(p).padStart(3, '0') + '.md', t.slice(0, 2500));
        }
      }
      const S = window.ninoKnowledgeSearch;
      const t0 = performance.now();
      await S.search('ลูป');                       // สร้างดัชนีครั้งแรก
      const cold = performance.now() - t0;
      const t1 = performance.now();
      for (let i = 0; i < 10; i++) await S.search(words[i] + ' ' + words[(i + 3) % 10]);
      const warm = (performance.now() - t1) / 10;
      return { cold: Math.round(cold), warm: Math.round(warm * 10) / 10, pages: S.stats().pages };
    });
    console.log('  เวลาในแอปจริง: หน้า ' + bulk.pages + ' · สร้างดัชนีครั้งแรก ' + bulk.cold + 'ms · ค้นเฉลี่ย ' + bulk.warm + 'ms');
    ok(bulk.pages >= 100, 'ต้องมีหน้าอย่างน้อย 100 สำหรับการวัดเวลา (ได้ ' + bulk.pages + ')');
    ok(bulk.warm < 60, 'การค้นเฉลี่ยในแอปจริงต้องไม่เกิน 60ms (ได้ ' + bulk.warm + 'ms)');

    ok(h.errors.length === 0, 'ต้องไม่มี page error: ' + h.errors.slice(0, 2).join(' | '));
  } catch (e) {
    fail++; console.log('  FAIL: ' + (e && e.message || e));
  } finally {
    await h.close();
  }
  console.log('knowledge-search-browser: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
})();
