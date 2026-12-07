// ทดสอบเครื่องมือคลังความรู้ในเบราว์เซอร์จริง: พรอมต์มีบล็อกคลังความรู้, dispatchTool ใช้เครื่องมือได้, ผู้เขียนหลังเรียนทำงานจากห้องเรียนจริง (โมเดลจำลอง)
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
    await page.waitForFunction(w => window.ninoKnowledgeTools && window.ninoKnowledgeWriter && window.ninoLib && window.ninoLib.fs &&
      window.ninoLib.fs.keys().filter(k => /^skills\/[^/]+\/[^/]+\/[^/]+\/Skill\.md$/.test(k)).length >= w, want, { timeout: 120000 });

    // 1) พรอมต์มีบล็อก และเล็กพอ
    const pr = await page.evaluate(() => ({
      sys: window.buildSystemPrompt(),
      role: window.buildRoleplaySystemPrompt((window.getActiveCharacter && window.getActiveCharacter()) || { name: 'NINO', persona: '' }, 'ทดสอบ'),
      block: window.ninoKnowledgeTools.promptBlock(window.ninoLib.fs)
    }));
    ok(pr.sys.indexOf('คลังความรู้') >= 0 && pr.role.indexOf('คลังความรู้') >= 0, 'พรอมต์ทั้งสองต้องมีบล็อกคลังความรู้');
    ok(pr.sys.endsWith(pr.block), 'บล็อกต้องอยู่ท้ายพรอมต์');
    ok(pr.block.length < 400, 'บล็อกต้องเล็กกว่า 400 ตัวอักษร (ได้ ' + pr.block.length + ')');

    // 2) dispatchTool: เขียนแล้วอ่านกลับได้ และเขียนลงไฟล์จริงของห้องสมุด
    const w1 = await page.evaluate(b => window.dispatchTool({ name: 'knowledge_write', args: { book: 'debug-loop', text: 'หน้าทดสอบ' } }), BOOK);
    ok(w1 && w1.ok && w1.result.pages.join() === '1', 'knowledge_write ผ่าน dispatchTool ต้องสำเร็จ: ' + JSON.stringify(w1));
    const r1 = await page.evaluate(() => window.dispatchTool({ name: 'knowledge_read', args: { book: 'debug-loop', page: 1 } }));
    ok(r1 && r1.ok && r1.result.text === 'หน้าทดสอบ', 'knowledge_read หน้า 1 ต้องได้ข้อความที่เขียน');
    const idx = await page.evaluate(() => window.dispatchTool({ name: 'knowledge_read', args: { book: 'debug-loop' } }));
    ok(idx && idx.ok && idx.result.count === 1, 'สารบัญต้องนับได้ 1 หน้า');
    const disk = await page.evaluate(b => window.ninoLib.fs.read(b + 'pages/001.md'), BOOK);
    ok(disk === 'หน้าทดสอบ', 'หน้าต้องถูกเก็บลงไฟล์จริง pages/001.md');
    const skillSame = await page.evaluate(b => window.ninoLib.fs.read(b + 'Skill.md') != null, BOOK);
    ok(skillSame, 'Skill.md ต้องยังอยู่');

    // 3) ห้องเรียนจริง: เริ่มเรียนผ่านปุ่ม โดยจำลองการค้นและโมเดล
    await page.evaluate(b => {
      window.ninoResearch.run = async function (topics, ev, sig, opts) {
        ev({ t: 'end', saved: 1 });
        return [b + 'Skill.md'];
      };
      window.ninoResearch.llm = async function () {
        return JSON.stringify({ text: 'วันนี้เรียนเรื่องวนลูปแก้บั๊ก\n\nต้องตั้งเงื่อนไขหยุดก่อนเสมอ' });
      };
    }, BOOK);
    await page.evaluate(() => window.ninoClassroom.openWith('วนลูปแก้บั๊ก'));
    await page.waitForFunction(b => (window.ninoLib.fs.read(b + 'pages/002.md') || '').indexOf('วันนี้เรียนเรื่อง') === 0, BOOK, { timeout: 15000 });
    const p2 = await page.evaluate(b => window.ninoLib.fs.read(b + 'pages/002.md'), BOOK);
    ok(p2 === 'วันนี้เรียนเรื่องวนลูปแก้บั๊ก\n\nต้องตั้งเงื่อนไขหยุดก่อนเสมอ', 'หลังห้องเรียนต้องเขียนหน้า 2 จากคำตอบ JSON: ' + JSON.stringify(p2));
    const stat = await page.evaluate(() => (document.getElementById('nc-stat') || {}).textContent || '');
    ok(/จดคลังความรู้แล้ว 1 หน้า/.test(stat), 'สถานะห้องเรียนต้องรายงานการจด: ' + stat);
    const skillAfter = await page.evaluate(b => window.ninoLib.fs.read(b + 'Skill.md'), BOOK);
    ok(skillAfter === before_skill_text(), 'ห้องเรียนต้องไม่แก้ Skill.md ของเล่มเดิม');

    // 4) ยกเลิกระหว่างเขียน: ไม่เรียกโมเดลและไม่เพิ่มหน้า
    const before3 = await page.evaluate(b => window.ninoKnowledgeTools.handle('knowledge_read', { book: b }).result.count, BOOK);
    const cancelled = await page.evaluate(async b => {
      let calls = 0;
      window.ninoResearch.llm = async function () { calls++; return '{"text":"x"}'; };
      const ac = new AbortController(); ac.abort();
      const r = await window.ninoKnowledgeWriter.afterLesson([b + 'Skill.md'], ac.signal);
      return { calls: calls, written: r.written };
    }, BOOK);
    const after3 = await page.evaluate(b => window.ninoKnowledgeTools.handle('knowledge_read', { book: b }).result.count, BOOK);
    ok(cancelled.calls === 0 && cancelled.written === 0 && after3 === before3, 'เมื่อยกเลิกต้องไม่เรียกโมเดลและไม่เพิ่มหน้า');

    // 5) เพดานการเขียนผ่านเครื่องมือจริง
    const big = await page.evaluate(b => window.dispatchTool({ name: 'knowledge_write', args: { book: b, text: 'ก'.repeat(6001) } }), BOOK);
    ok(big && !big.ok, 'เขียนเกินเพดานต้องถูกปฏิเสธในแอปจริง');

    ok(h.errors.length === 0, 'ต้องไม่มี page error: ' + h.errors.slice(0, 2).join(' | '));
  } catch (e) {
    fail++; console.log('  FAIL: ' + (e && e.message || e));
  } finally {
    await h.close();
  }
  console.log('knowledge-tools-browser: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
})();

// ค่า Skill.md เดิมของเล่มทดสอบ: อ่านจากไฟล์ใน repo เพื่อเทียบว่าไม่ถูกแก้
function before_skill_text() {
  return require('fs').readFileSync(path.join(H.ROOT, BOOK, 'Skill.md'), 'utf8');
}
