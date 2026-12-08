// มิ้ม | เทสต์การแก้คำพิมพ์ในเส้นทางตอบ (node, ไม่ใช้เครือข่าย)
// ตรวจ: คำถามที่พิมพ์ผิดเล็กน้อยได้คำตอบเดียวกับคำถามที่ถูกและมีหมายเหตุการแก้,
//       คำถามที่ถูกทั้งชุดพัฒนาไม่ถูกแก้เลย, และข้อความที่ผู้ใช้พิมพ์ยังถูกบันทึกตามเดิม
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const EVAL = fs.readFileSync(path.join(ROOT, 'mim/tests/eval-retrieval.js'), 'utf8');
const FILES = [...EVAL.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => 'mim/' + m[1]);
const DEV = eval(EVAL.match(/const DEV = (\[[\s\S]*?\n\]);/)[1]).map(r => r[0]);

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}

function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
const ls = memStorage();
const sb = { console, localStorage: ls, setTimeout, clearTimeout, Date, atob: globalThis.atob, btoa: globalThis.btoa };
sb.window = sb; sb.globalThis = sb;
vm.createContext(sb);
for (const f of [...FILES, 'mim/engine/50-chat.js', 'mim/engine/55-spell.js', 'mim/engine/56-nextword.js',
  'mim/engine/34-aliases.js', 'mim/data/sources-th.js', 'mim/data/pack-th.js', 'mim/data/aliases-th.js',
  'mim/data/spell-pairs-th.js', 'mim/data/known-words-th.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
}
const N = sb.NINO;
const store = new N.KnowledgeStore(ls).load();
if (store.ensureSeed(N.SEED_KNOWLEDGE)) store.save();
for (const [q, a] of sb.NINO_PACK_TH.entries) store.teach(q, a);
store.settings.enabled = true;
const bus = new N.Bus(), graph = new N.Graph();
const retrieval = graph.add(new N.RetrievalNode('retrieval', bus, store));
const language = graph.add(new N.LanguageNode('language', bus, store));
const thinker = new N.ThinkNode('thinker', bus, store, retrieval, language);
thinker.getGraph();
const chat = new N.ChatNode('chat', bus, store, thinker);
let last = null;
bus.on('chat.out', m => { last = m; });
function ask(q) { last = null; chat.handle(q); return last; }

console.log('== มิ้ม: แก้คำพิมพ์ในเส้นทางตอบ');
const clean = ask('มิ้มคืออะไรเหรอ');
const typo = ask('มิ้มคืออะรไร');
ok(clean && clean.kind === 'answer', 'คำถามที่ถูกได้คำตอบ');
ok(typo && typo.kind === 'answer' && typo.text === clean.text, 'คำถามที่พิมพ์ผิดได้คำตอบเดียวกับคำถามที่ถูก');
ok(typo && /แก้คำพิมพ์: อะรไร → อะไร/.test(typo.meta || ''), 'มีหมายเหตุการแก้ในข้อความ: ' + (typo && typo.meta));

let changed = 0;
for (const q of DEV) if (N.typoFix(q).changes.length) changed++;
ok(changed === 0, 'คำถามที่ถูกในชุดพัฒนา ' + DEV.length + ' ข้อ ไม่ถูกแก้เลย (แก้ ' + changed + ')');

const real = N.typoFix('ผู้ใหญ่นอนกี่ชั่วโมงดี');
ok(real.text === 'ผู้ใหญ่นอนกี่ชั่วโมงดี' && real.changes.length === 0, 'คำถามจริงไม่ถูกแก้');

console.log('');
console.log('ผ่าน ' + pass + ' ไม่ผ่าน ' + fail);
process.exit(fail ? 1 : 0);
