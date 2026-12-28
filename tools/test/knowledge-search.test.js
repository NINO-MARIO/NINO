// ทดสอบดัชนีค้นคลังความรู้ทุกเล่ม (js/knowledge-search.js) ในโหนด: การจัดอันดับ หัวเรื่อง ตัวกรองเล่ม ขีดจำกัด
// การอัปเดตทีละหน้า (แก้ ลบ) การแคช และเวลาตอบ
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
    del: k => m.delete(k),
    keys: () => [...m.keys()]
  };
}

function setup() {
  const F = makeFs();
  const win = { console, setTimeout };
  win.window = win;
  win.ninoLib = { fs: F };
  const ctx = Object.assign({ console, setTimeout, Math, Number, String, Object, Array, Set, Map, Promise, RegExp, Error, JSON, isFinite, window: win }, {});
  vm.createContext(ctx);
  for (const f of ['js/hybrid-rrf.js', 'js/knowledge-search.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  // ctx.window ไม่ใช่ win เดิมเมื่อ vm คัดลอกค่า จึงผูกใหม่ผ่าน ctx.window
  return { F, S: ctx.window.ninoKnowledgeSearch, R: ctx.window.ninoRRF, win: ctx.window };
}

const A = 'skills/code/debug/debug-loop/';
const B = 'skills/code/web/css-grid/';
const C = 'skills/language/thai/ngon/';

function seed(F) {
  F.write(A + 'Skill.md', '# วนลูปแก้บั๊ก\nคำอธิบาย');
  F.write(A + 'pages/001.md', 'บันทึกทั่วไปเรื่องการดีบักโปรแกรม');
  F.write(A + 'pages/002.md', 'ตั้งเงื่อนไขหยุดให้วนลูปก่อนเสมอ เพราะลูปไม่มีที่สิ้นสุดจะค้าง ลูปที่ไม่หยุดคือสาเหตุหลัก');
  F.write(B + 'Skill.md', '# กริดของ CSS\nคำอธิบาย');
  F.write(B + 'pages/001.md', 'grid-template-columns กำหนดคอลัมน์ของกริด');
  F.write(C + 'Skill.md', '# ภาษาไทยพื้นฐาน\nคำอธิบาย');
  F.write(C + 'pages/001.md', 'คำสันธานใช้เชื่อมประโยค');
}

async function main() {
  // 1) การค้นพื้นฐาน: หน้าที่มีคำตรงได้อันดับต้น และข้อความตัวอย่างไม่เกินเพดาน
  {
    const { F, S } = setup();
    seed(F);
    const hits = await S.search('ลูปไม่หยุด');
    ok(hits.length >= 1 && hits[0].book === A && hits[0].page === 2, 'หน้าที่มีคำค้นต้องอยู่อันดับแรก: ' + JSON.stringify(hits.slice(0, 2)));
    ok(hits[0].snippet.length <= S.SNIP, 'ข้อความตัวอย่างต้องไม่เกิน ' + S.SNIP + ' ตัวอักษร');
    ok(typeof hits[0].title === 'string' && hits[0].title.indexOf('วนลูป') >= 0, 'ผลต้องมีชื่อเล่ม');
  }

  // 2) หัวเรื่องของเล่มช่วยดึงหน้าได้
  {
    const { F, S } = setup();
    seed(F);
    const hits = await S.search('กริด');
    ok(hits.length >= 1 && hits[0].book === B, 'คำที่อยู่ในชื่อเล่มต้องดึงหน้าของเล่มนั้น');
  }

  // 3) ตัวกรองเล่ม และขีดจำกัดผล
  {
    const { F, S } = setup();
    seed(F);
    for (let i = 3; i <= 9; i++) F.write(A + 'pages/' + String(i).padStart(3, '0') + '.md', 'วนลูปซ้ำ ' + i + ' ลูปอีก');
    const all = await S.search('ลูป', { limit: 50 });
    ok(all.length <= S.MAX_HITS && all.length === S.MAX_HITS, 'ขีดจำกัดต้องถูกบีบที่ ' + S.MAX_HITS + ' ผล: ' + all.length);
    const two = await S.search('ลูป', { limit: 2 });
    ok(two.length === 2, 'limit 2 ต้องได้ 2 ผล');
    const only = await S.search('ลูป', { book: B });
    ok(only.length === 0, 'ตัวกรองเล่มต้องไม่คืนหน้าจากเล่มอื่น');
    const onlyA = await S.search('ลูป', { book: A });
    ok(onlyA.length > 0 && onlyA.every(h => h.book === A), 'ตัวกรองเล่มต้องคืนเฉพาะเล่มที่ระบุ');
  }

  // 4) คำทักทาย และคำว่างต้องไม่คืนผล
  {
    const { F, S } = setup();
    seed(F);
    ok((await S.search('สวัสดี')).length === 0, 'คำทักทายต้องไม่คืนผล');
    ok((await S.search('   ')).length === 0, 'คำค้นว่างต้องไม่คืนผล');
  }

  // 5) อัปเดตทีละหน้า: แก้แล้วเห็นของใหม่ ลบแล้วหายไป
  {
    const { F, S } = setup();
    seed(F);
    ok((await S.search('คำสันธาน')).length === 1, 'เริ่มต้นต้องพบหน้าคำสันธาน');
    F.write(C + 'pages/001.md', 'เรื่องอื่นทั้งหมด');
    ok((await S.search('คำสันธาน')).length === 0, 'หลังแก้หน้า คำเดิมต้องหายไป');
    const newHit = await S.search('เรื่องอื่น');
    ok(newHit.length >= 1 && newHit[0].book === C && newHit[0].page === 1, 'หลังแก้หน้า คำใหม่ต้องค้นพบเป็นอันดับแรก');
    F.write(C + 'pages/002.md', 'ประโยคเชื่อมด้วยคำสันธาน');
    ok((await S.search('คำสันธาน')).length === 1, 'หน้าที่เพิ่มใหม่ต้องค้นพบทันที');
    F.del(C + 'pages/002.md');
    ok((await S.search('คำสันธาน')).length === 0, 'หน้าที่ถูกลบต้องหายจากผลค้น');
    ok(S.stats().pages === 4, 'สถิติต้องนับหน้าที่เหลือ 4 หน้า (ได้ ' + S.stats().pages + ')');
  }

  // 6) แคช: หน้าที่ไม่เปลี่ยนไม่ถูกตัดคำซ้ำ
  {
    const { F, S, R } = setup();
    seed(F);
    await S.search('ลูป'); // สร้างดัชนีครั้งแรก
    let calls = 0;
    const real = R.tokens;
    R.tokens = function (t) { calls++; return real(t); };
    await S.search('ลูป');
    ok(calls === 1, 'ค้นซ้ำโดยไม่มีอะไรเปลี่ยนต้องตัดคำแค่คำค้นเดียว (ได้ ' + calls + ')');
    calls = 0;
    F.write(A + 'pages/002.md', 'ข้อความใหม่ของหน้านี้');
    await S.search('ลูป');
    ok(calls === 2, 'เปลี่ยนหนึ่งหน้าต้องตัดคำหน้านั้นหนึ่งครั้งและคำค้นหนึ่งครั้ง (ได้ ' + calls + ')');
    R.tokens = real;
  }

  // 7) การค้นพร้อมกันกับการเขียน: ผลสอดคล้องกับคลังตอนเริ่มค้น ไม่โยน error
  {
    const { F, S } = setup();
    seed(F);
    const p1 = S.search('ลูป');
    F.write(C + 'pages/002.md', 'ลูปใหม่จากการเขียนพร้อมกัน');
    const p2 = S.search('ลูป');
    const [r1, r2] = await Promise.all([p1, p2]);
    ok(Array.isArray(r1) && Array.isArray(r2), 'การค้นพร้อมกันต้องคืนอาร์เรย์ทั้งคู่');
    const r3 = await S.search('ลูปใหม่จากการเขียนพร้อมกัน');
    ok(r3.length >= 1 && r3[0].book === C && r3[0].page === 2, 'หลังการเขียนพร้อมกัน หน้าใหม่ต้องค้นพบเป็นอันดับแรก');
  }

  // 8) เวลา: คลังขนาดกลาง (600 หน้า) — ตั้งขอบเขตกว้างกันเครื่องช้า, พิมพ์ตัวเลขจริงให้เทียบ
  {
    const { F, S } = setup();
    const syll = 'กขคงจชซดตถทนบปผพมยรลวสหอะาิีึืุู่้็'.split('');
    let seedN = 7; const rnd = () => (seedN = (seedN * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const vocab = []; for (let i = 0; i < 2000; i++) { let w = ''; const n = 2 + Math.floor(rnd() * 3); for (let j = 0; j < n; j++) w += syll[Math.floor(rnd() * 20)]; vocab.push(w); }
    const N = 600, books = 60;
    for (let b = 0; b < books; b++) {
      F.write('skills/perf/x/b' + b + '/Skill.md', '# เล่ม ' + b);
      for (let p = 1; p <= N / books; p++) {
        let s = ''; while (s.length < 3000) s += vocab[Math.floor(rnd() * vocab.length)] + ' ';
        F.write('skills/perf/x/b' + b + '/pages/' + String(p).padStart(3, '0') + '.md', s.slice(0, 3000));
      }
    }
    let t0 = Date.now();
    await S.search(vocab[5]);
    const cold = Date.now() - t0;
    let worst = 0, sum = 0;
    for (let i = 0; i < 20; i++) {
      const t1 = Date.now();
      await S.search(vocab[(i * 37) % vocab.length] + ' ' + vocab[(i * 91) % vocab.length]);
      const d = Date.now() - t1; worst = Math.max(worst, d); sum += d;
    }
    console.log('  เวลา (' + N + ' หน้า × 3000 ตัวอักษร): สร้างดัชนีครั้งแรก ' + cold + 'ms · ค้นเฉลี่ย ' + (sum / 20).toFixed(1) + 'ms · ค้นช้าสุด ' + worst + 'ms');
    ok(cold < 4000, 'สร้างดัชนีครั้งแรกต้องไม่เกิน 4 วินาทีที่ ' + N + ' หน้า (ได้ ' + cold + 'ms)');
    ok(sum / 20 < 40, 'การค้นเฉลี่ยต้องไม่เกิน 40ms (ได้ ' + (sum / 20).toFixed(1) + 'ms)');
  }

  console.log('knowledge-search: ' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
  if (fail) process.exit(1);
}

main().catch(e => { console.log('  FAIL: ข้อผิดพลาดที่ไม่คาดคิด ' + (e && e.stack || e)); process.exit(1); });
