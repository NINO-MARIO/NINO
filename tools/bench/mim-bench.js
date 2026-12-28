// ฐานการวัดของมิ้ม: เวลาเริ่ม หน่วยความจำ และเวลาต่อการทำงานแต่ละเส้นทาง
// วิธีรัน: node tools/bench/mim-bench.js [รากรีโป]  (ไม่ใช้เครือข่าย วัดซ้ำได้)
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..');
const EVAL = fs.readFileSync(path.join(ROOT, 'mim/tests/eval-retrieval.js'), 'utf8');
const FILES = [...EVAL.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => 'mim/' + m[1]);
const DEV = eval(EVAL.match(/const DEV = (\[[\s\S]*?\n\]);/)[1]).map(r => r[0]);
const EXTRA = ['mim/engine/50-chat.js', 'mim/engine/55-spell.js', 'mim/engine/56-nextword.js', 'mim/engine/34-aliases.js',
  'mim/data/sources-th.js', 'mim/data/pack-th.js', 'mim/data/aliases-th.js', 'mim/data/spell-pairs-th.js',
  'mim/charlm-weights.js', 'mim/charlm-infer.js', 'mim/clustlm-weights.js', 'mim/clustlm-infer.js', 'mim/ngramlm-weights.js', 'mim/ngramlm-infer.js'];
function memStorage() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
const heap0 = process.memoryUsage().heapUsed;
const t0 = process.hrtime.bigint();
const ls = memStorage();
const sb = { console, localStorage: ls, setTimeout, clearTimeout, Date, atob, btoa };
sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
for (const f of [...FILES, ...EXTRA]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb, { filename: f });
const N = sb.NINO;
const store = new N.KnowledgeStore(ls).load();
if (store.ensureSeed(N.SEED_KNOWLEDGE)) store.save();
for (const [q, a] of sb.NINO_PACK_TH.entries) store.teach(q, a);
const bus = new N.Bus(), graph = new N.Graph();
const retrieval = graph.add(new N.RetrievalNode('retrieval', bus, store));
const language = graph.add(new N.LanguageNode('language', bus, store));
const thinker = new N.ThinkNode('thinker', bus, store, retrieval, language);
thinker.getGraph();
const bootMs = Number(process.hrtime.bigint() - t0) / 1e6;
const heapMB = (process.memoryUsage().heapUsed - heap0) / 1048576;
function time(n, fn) { const s = process.hrtime.bigint(); for (let i = 0; i < n; i++) fn(i); return Number(process.hrtime.bigint() - s) / 1e6 / n; }
function think(t) { const g = thinker.think(t); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
const lex = new N.Lexicon(N.BASE_WORDS);
const sp = new N.Speller(lex);
const nw = new N.NextWord(); nw.trainLines ? nw.trainLines(lex, sb.NINO_PACK_TH.entries.map(e => e[0] + ' ' + e[1])) : null;
const sample = DEV.slice(0, 40);
const res = {
  boot_ms: +bootMs.toFixed(1), heap_MB_after_boot: +heapMB.toFixed(1),
  retrieval_match_ms: +time(20, i => retrieval.match(sample[i % sample.length])).toFixed(3),
  think_ms: +time(3, () => sample.forEach(q => think(q))).toFixed(3),
  think_ms_per_question: 0,
  segment_ms: +time(200, i => lex.segment(sample[i % sample.length])).toFixed(4),
  speller_suggest_ms: +time(200, i => sp.suggest(sample[i % sample.length] + ' กระทั้ง ')).toFixed(4),
  charlm_complete_ms: +time(200, i => sb.MimCharLM.complete(sample[i % sample.length], 8, 0.1)).toFixed(4),
  ngram_complete_ms: +time(200, i => sb.MimNgramLM.complete(sample[i % sample.length], 8, 0.1)).toFixed(4),
  clust_complete_ms: +time(50, i => sb.MimClustLM.complete(sample[i % sample.length], 8, 0.1)).toFixed(4),
};
res.think_ms_per_question = +(res.think_ms / sample.length).toFixed(3);
res.think_ms = undefined;
console.log(JSON.stringify(res, null, 1));
