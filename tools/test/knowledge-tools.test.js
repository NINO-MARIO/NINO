// ทดสอบเครื่องมือคลังความรู้และผู้เขียนหลังเรียน (js/knowledge-tools.js)
// จำลอง ninoLib.fs, dispatchTool, buildSystemPrompt, getActiveCharacter และ ninoResearch.llm (ที่ตั้งโหมด JSON เสมอ)
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

function makeFs() {
  const m = new Map();
  return {
    m,
    read: k => (m.has(k) ? m.get(k) : undefined),
    write: (k, v) => { m.set(k, String(v)); },
    keys: () => [...m.keys()]
  };
}

const BOOK = 'skills/code/debug/debug-loop/';
const SKILL_TXT = '# debug-loop\nคำอธิบาย';

function setup(extraWin) {
  const F = makeFs();
  F.write(BOOK + 'Skill.md', SKILL_TXT);
  F.write(BOOK + 'notebook.md', '# สมุด');
  const calls = { base: 0, llm: [] };
  const win = Object.assign({
    ninoLib: { fs: F },
    dispatchTool: async function (c) { calls.base++; return { ok: true, result: 'base:' + c.name }; },
    buildSystemPrompt: function () { return 'SYSTEM'; },
    buildRoleplaySystemPrompt: function () { return 'ROLE'; },
    ninoResearch: {
      llm: async (sys, usr, sig) => {
        calls.llm.push({ sys, usr });
        return JSON.stringify({ text: 'บทเรียนแรกของฉัน\n\nบทที่สองของฉัน' });
      }
    },
    getActiveCharacter: () => ({ name: 'มิ้ม', persona: 'ผู้ช่วยขี้สงสัย' })
  }, extraWin || {});
  const ctx = { console, Math, Number, String, Object, Array, isFinite, Promise, RegExp, Map, Set, Error, JSON, setTimeout, window: win };
  vm.createContext(ctx);
  for (const f of ['js/hybrid-rrf.js', 'js/knowledge-pages.js', 'js/knowledge-search.js', 'js/knowledge-tools.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return { F, win, calls, T: win.ninoKnowledgeTools, W: win.ninoKnowledgeWriter };
}

async function main() {
  // 1) splitPages
  {
    const { T } = setup();
    ok(T.splitPages('', 10).length === 0, 'ข้อความว่างต้องได้ชิ้นว่าง');
    ok(T.splitPages('สั้น', 100).join() === 'สั้น', 'ข้อความสั้นต้องเป็นชิ้นเดียว');
    const para = 'ก'.repeat(50);
    const parts = T.splitPages([para, para, para].join('\n\n'), 120);
    ok(parts.length === 2 && parts.every(p => p.length <= 120), 'ต้องแบ่งตามย่อหน้าและไม่เกินเพดาน: ' + parts.map(p => p.length).join(','));
    const long = 'ข'.repeat(250);
    const pieces = T.splitPages(long, 100);
    ok(pieces.length === 3 && pieces.every(p => p.length <= 100) && pieces.join('') === long, 'ย่อหน้ายาวต้องถูกตัดเป็นชิ้นไม่เกินเพดานและไม่สูญหาย');
  }

  // 2) resolveBook
  {
    const { T } = setup();
    ok(T.resolveBook('debug-loop') === BOOK, 'ชื่อสั้นต้องหาเล่มได้');
    ok(T.resolveBook(BOOK) === BOOK, 'พาธเต็มต้องใช้ได้');
    ok(T.resolveBook('no-such-book') === null, 'ชื่อที่ไม่มีต้องได้ null');
    ok(T.resolveBook('../etc') === null && T.resolveBook('a b') === null, 'ชื่อแปลกต้องถูกปฏิเสธ');
  }

  // 3) เขียนและอ่าน
  {
    const { T } = setup();
    let r = T.handle('knowledge_write', { book: 'debug-loop', text: 'บันทึกแรก' });
    ok(r.ok && r.result.pages.join() === '1' && r.result.count === 1, 'เขียนต่อท้ายต้องได้หน้า 1: ' + JSON.stringify(r));
    r = T.handle('knowledge_read', { book: 'debug-loop', page: 1 });
    ok(r.ok && r.result.text === 'บันทึกแรก' && r.result.truncated === false, 'อ่านหน้า 1 ต้องได้ข้อความเดิม');
    r = T.handle('knowledge_read', { book: 'debug-loop' });
    ok(r.ok && r.result.count === 1 && r.result.pages[0].head === 'บันทึกแรก', 'สารบัญต้องแสดงหน้าและหัวข้อสั้น');
    r = T.handle('knowledge_write', { book: 'debug-loop', page: 1, text: 'เขียนทับ' });
    ok(r.ok, 'เขียนทับหน้าเดิมต้องได้');
    r = T.handle('knowledge_read', { book: 'debug-loop', page: 1 });
    ok(r.result.text === 'เขียนทับ', 'หลังเขียนทับต้องเห็นข้อความใหม่');
    r = T.handle('knowledge_write', { book: 'debug-loop', page: 5, text: 'ข้าม' });
    ok(!r.ok, 'ห้ามเขียนข้ามช่องว่าง');
  }

  // 4) เพดาน: อ่านตัดที่ MAX_READ, เขียนเกิน MAX_WRITE ถูกปฏิเสธ
  {
    const { T } = setup();
    T.handle('knowledge_write', { book: 'debug-loop', text: 'ก'.repeat(5000) });
    const r = T.handle('knowledge_read', { book: 'debug-loop', page: 1 });
    ok(r.ok && r.result.text.length === T.MAX_READ && r.result.truncated === true, 'การอ่านต้องตัดที่ ' + T.MAX_READ + ' ตัวอักษรและบอกว่าตัดแล้ว');
    const big = T.handle('knowledge_write', { book: 'debug-loop', text: 'ก'.repeat(T.MAX_WRITE + 1) });
    ok(!big.ok && /ไม่เกิน/.test(big.error), 'เขียนเกินเพดานต้องถูกปฏิเสธพร้อมข้อความ');
    ok(!T.handle('knowledge_write', { book: 'debug-loop', text: '   ' }).ok, 'ข้อความว่างต้องถูกปฏิเสธ');
    ok(!T.handle('knowledge_read', { book: 'ไม่มี' }).ok, 'เล่มที่ไม่มีต้องถูกปฏิเสธ');
    ok(!T.handle('knowledge_read', { book: 'debug-loop', page: 9 }).ok, 'หน้าที่ไม่มีต้องถูกปฏิเสธ');
  }

  // 5) เครื่องมือที่ไม่รู้จัก
  {
    const { T } = setup();
    const r = T.handle('knowledge_drop', {});
    ok(!r.ok && /ไม่รู้จัก/.test(r.error), 'ชื่อเครื่องมือที่ไม่รู้จักต้องถูกปฏิเสธ');
  }

  // 6) บล็อกในพรอมต์: เล็ก คงที่ และนับหน้าได้
  {
    const { T, F, win } = setup();
    T.handle('knowledge_write', { book: 'debug-loop', text: 'หนึ่ง' });
    const b = T.promptBlock(F);
    ok(/มี 1 หน้าใน 1 เล่ม/.test(b), 'บล็อกต้องนับหน้าได้: ' + b.slice(0, 80));
    ok(b.length < 400, 'บล็อกต้องสั้นกว่า 400 ตัวอักษร (ได้ ' + b.length + ')');
    const p = win.buildSystemPrompt();
    ok(p.indexOf('คลังความรู้') >= 0 && p.indexOf('SYSTEM') === 0, 'buildSystemPrompt ต้องต่อบล็อกท้ายพรอมต์เดิม');
    const rp = win.buildRoleplaySystemPrompt();
    ok(rp.indexOf('คลังความรู้') >= 0 && rp.indexOf('ROLE') === 0, 'buildRoleplaySystemPrompt ต้องต่อบล็อกด้วย');
  }

  // 7) dispatchTool: ของเราจัดการเฉพาะชื่อของเรา ที่เหลือส่งต่อของเดิม
  {
    const { win, calls } = setup();
    const w = await win.dispatchTool({ name: 'knowledge_write', args: { book: 'debug-loop', text: 'ทดสอบเส้นทาง' } });
    ok(w.ok && calls.base === 0, 'knowledge_write ต้องถูกจัดการโดยเรา');
    const o = await win.dispatchTool({ name: 'web_search', args: {} });
    ok(o.result === 'base:web_search' && calls.base === 1, 'เครื่องมืออื่นต้องส่งต่อให้ของเดิม');
  }

  // 8) โหลดซ้ำต้องไม่ต่อบล็อกซ้ำ
  {
    const { win } = setup();
    const once = win.buildSystemPrompt();
    const ctx2 = { console, Math, Number, String, Object, Array, isFinite, Promise, RegExp, Map, Set, Error, JSON, window: win };
    vm.createContext(ctx2);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/knowledge-tools.js'), 'utf8'), ctx2, { filename: 'knowledge-tools.js' });
    ok(win.buildSystemPrompt() === once, 'โหลดซ้ำต้องไม่ต่อบล็อกซ้ำ');
  }

  // 9) knowledge_search ผ่านเครื่องมือ: ผลถูกจำกัด ตัวกรองเล่ม ข้อผิดพลาดชัด และพรอมต์บอกการค้น
  {
    const { T, win, F } = setup();
    T.handle('knowledge_write', { book: 'debug-loop', text: 'ตั้งเงื่อนไขหยุดให้วนลูปก่อนเสมอ' });
    T.handle('knowledge_write', { book: 'debug-loop', text: 'ลูปไม่หยุดคือสาเหตุหลักของการค้าง' });
    const s1 = await T.handleAsync('knowledge_search', { query: 'ลูปหยุด' });
    ok(s1.ok && s1.result.count >= 1 && s1.result.hits[0].book === BOOK, 'knowledge_search ต้องพบหน้าที่เขียนไว้: ' + JSON.stringify(s1).slice(0, 160));
    ok(s1.result.hits.every(h => h.snippet.length <= 160), 'ข้อความตัวอย่างในผลต้องไม่เกิน 160 ตัวอักษร');
    const s2 = await T.handleAsync('knowledge_search', { query: 'ลูป', limit: 99 });
    ok(s2.ok && s2.result.count <= 5, 'limit ต้องถูกบีบไม่เกิน 5 ผล');
    const s3 = await T.handleAsync('knowledge_search', { query: 'ลูป', book: 'debug-loop' });
    ok(s3.ok && s3.result.hits.every(h => h.book === BOOK), 'ตัวกรองเล่มด้วยชื่อสั้นต้องใช้ได้');
    const s4 = await T.handleAsync('knowledge_search', { query: 'ลูป', book: 'ไม่มีเล่มนี้' });
    ok(!s4.ok && /ไม่พบเล่ม/.test(s4.error), 'เล่มที่ไม่มีต้องได้ข้อผิดพลาดชัด');
    const s5 = await T.handleAsync('knowledge_search', { query: '   ' });
    ok(!s5.ok, 'คำค้นว่างต้องถูกปฏิเสธ');
    const s6 = await win.dispatchTool({ name: 'knowledge_search', args: { query: 'ลูป' } });
    ok(s6 && s6.ok, 'dispatchTool ต้องส่ง knowledge_search มาที่ตัวค้น');
    ok(T.promptBlock(F).indexOf('knowledge_search') >= 0, 'บล็อกพรอมต์ต้องบอกให้ใช้ knowledge_search');
    ok(T.promptBlock(F).length < 400, 'บล็อกพรอมต์ยังต้องเล็กกว่า 400 ตัวอักษร');
  }

  // 10) ผู้เขียนหลังเรียน
  {
    const { W, F, calls } = setup();
    const r = await W.afterLesson([BOOK + 'Skill.md'], null);
    ok(r.written === 1 && r.errors.length === 0, 'ต้องเขียนได้ 1 หน้า: ' + JSON.stringify(r));
    ok(F.read(BOOK + 'pages/001.md') === 'บทเรียนแรกของฉัน\n\nบทที่สองของฉัน', 'หน้าที่เขียนต้องเป็น text จาก JSON');
    ok(calls.llm.length === 1 && calls.llm[0].sys.indexOf('คุณคือ มิ้ม') === 0, 'พรอมต์ต้องใช้ชื่อตัวละครที่ใช้งานอยู่');
    ok(calls.llm[0].sys.indexOf('{"text"') >= 0, 'พรอมต์ต้องขอคำตอบเป็น JSON รูปแบบ text');
    ok(calls.llm[0].usr.indexOf('สรุปบทเรียนที่ตรวจแล้ว') >= 0, 'พรอมต์ต้องอิงสรุปบทเรียนที่ตรวจแล้ว');
    ok(F.read(BOOK + 'Skill.md') === SKILL_TXT && F.read(BOOK + 'notebook.md') === '# สมุด', 'Skill.md และ notebook.md ต้องไม่ถูกแก้');
  }
  {
    const { W, F } = setup({ ninoResearch: { llm: async () => 'ข้อความธรรมดาไม่มี JSON' } });
    const r = await W.afterLesson([BOOK + 'Skill.md'], null);
    ok(r.written === 1 && F.read(BOOK + 'pages/001.md') === 'ข้อความธรรมดาไม่มี JSON', 'คำตอบที่ไม่ใช่ JSON แต่เป็นข้อความต้องรับได้');
  }
  {
    const { W, F } = setup({ ninoResearch: { llm: async () => '{"text":' } });
    const r = await W.afterLesson([BOOK + 'Skill.md'], null);
    ok(r.written === 0 && r.errors.length === 1 && F.read(BOOK + 'pages/001.md') === undefined, 'JSON ที่อ่านไม่ได้ต้องถูกปฏิเสธและไม่บันทึกดิบ');
  }
  {
    const { W, F } = setup({ ninoResearch: { llm: async () => JSON.stringify({ text: 42 }) } });
    const r = await W.afterLesson([BOOK + 'Skill.md'], null);
    ok(r.written === 0 && F.read(BOOK + 'pages/001.md') === undefined, 'JSON ที่ text ไม่ใช่ข้อความต้องถูกปฏิเสธ');
  }
  {
    const { W, calls } = setup();
    const r = await W.afterLesson([BOOK + 'Skill.md'], { aborted: true });
    ok(r.written === 0 && calls.llm.length === 0, 'เมื่อยกเลิกแล้วต้องไม่เรียกโมเดล');
  }
  {
    const { W, F } = setup({ ninoResearch: { llm: async () => { throw new Error('เน็ตหลุด'); } } });
    const r = await W.afterLesson([BOOK + 'Skill.md'], null);
    ok(r.written === 0 && r.errors.length === 1 && F.read(BOOK + 'pages/001.md') === undefined, 'เมื่อโมเดลล้มเหลวต้องรายงานข้อผิดพลาดและไม่สร้างหน้า');
  }
  {
    const { W, calls } = setup();
    const r = await W.afterLesson(['skills/none/none/none/Skill.md'], null);
    ok(r.written === 0 && calls.llm.length === 0, 'เส้นทางที่ไม่ใช่เล่มต้องถูกข้าม');
  }
  {
    const { W, F } = setup({ getActiveCharacter: () => null });
    await W.afterLesson([BOOK + 'Skill.md'], null);
    ok(F.read(BOOK + 'pages/001.md') !== undefined, 'เมื่อไม่มีตัวละครใช้งานต้องยังเขียนได้ด้วยเสียงเริ่มต้น');
  }

  console.log('knowledge-tools: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
}

main().catch(e => { console.log('  FAIL: ข้อผิดพลาดที่ไม่คาดคิด ' + (e && e.stack || e)); process.exit(1); });
