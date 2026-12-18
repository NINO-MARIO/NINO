'use strict';
/* ลำดับตัวหลักใน pool การพักโมเดล และการตอบจากตัวถัดไปเมื่อโควตาหมด (js/llm-providers.js)
   ไม่ใช้เครือข่ายจริง: fetch ถูกจำลองทั้งหมด
   รัน: node tools/test/llm-pool.test.js */
const fs = require('fs'), vm = require('vm');
const path = require('path');
const W = process.argv[2] || path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(W + '/' + f, 'utf8');
const code = read('js/config.js') + '\n' + read('js/context-manager.js') + '\n' + read('js/llm-providers.js');
const store = new Map(); const lsWrites = [];
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); lsWrites.push(k); }, removeItem: k => store.delete(k) };
const fakeEl = () => new Proxy(function () { }, {
  get: (t, k) => (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'className' ? '' : (k === 'parentNode' ? null : (k === 'classList' ? { add() { }, remove() { }, toggle() { } } : () => fakeEl()))),
  set: () => true, apply: () => fakeEl()
});
const doc = { getElementById: () => fakeEl(), createElement: () => fakeEl(), querySelector: () => fakeEl(), querySelectorAll: () => [] };
const calls = []; const mode = {};
const MODELS = ['gemini-4-hydrogen', 'gemini-A', 'gemini-B', 'gemini-C'];
function mockFetch(url) {
  calls.push(url);
  if (/\/models(\?key=|$)/.test(url)) return Promise.resolve().then(() => ({ ok: true, json: async () => ({ models: MODELS.map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) }));
  const model = /\/models\/([^:/?]+):generateContent/.exec(url)[1];
  const st = mode[model] || 'ok';
  return Promise.resolve().then(() => {
    if (st === 'ok') return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hi from ' + model }] }, finishReason: 'STOP' }] }) };
    if (st === 429) return { ok: false, status: 429, json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'quota' } }) };
    if (st === 503) return { ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE', message: 'busy' } }) };
    return { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND', message: model + ' is not found' } }) };
  });
}
const ctx = { window: { addEventListener: () => {} }, localStorage: ls, document: doc, fetch: mockFetch, performance: { now: () => Date.now() }, console, setTimeout, clearTimeout, AbortController, Promise, Date, JSON, Math, Set, Map, Array, Object, String, Number, RegExp, Error, encodeURIComponent };
vm.createContext(ctx); vm.runInContext(code, ctx);
vm.runInContext(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY', preferredModel: 'gemini-4-hydrogen', model: 'gemini-A', modelList: ['gemini-A', 'gemini-B'] })`, ctx);
const writesAfterSetup = lsWrites.length;
const R = []; const check = (n, ok, x) => R.push((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' :: ' + x : ''));
const cnt = m => calls.filter(u => u.includes('/models/' + m + ':generateContent')).length;
const run = s => vm.runInContext(s, ctx);
const gen = () => run(`geminiGenerate({systemInstruction:'s', contents:[{role:'user',parts:[{text:'x'}]}]})`);
(async () => {
  // 1) hero is first in the pool from a clean state
  let pool = await run(`getModelPool()`);
  check('1 ตัวหลักอยู่อันดับแรกของ pool', pool[0] === 'gemini-4-hydrogen', 'pool=' + pool.slice(0, 3).join(','));
  // 2) normal use goes to hero
  calls.length = 0;
  let txt = await gen();
  check('2 การเรียกปกติเริ่มที่ตัวหลัก', cnt('gemini-4-hydrogen') === 1 && /gemini-4-hydrogen/.test(txt), 'reply=' + txt);
  // 3) quota exhausted during real use -> answered by next model, hero benched
  mode['gemini-4-hydrogen'] = 429; calls.length = 0;
  txt = await gen();
  const benched3 = await run(`BENCHED.has('gemini-4-hydrogen')`);
  check('3 หมดโควตาระหว่างใช้งาน: ตอบจากตัวถัดไปและพักตัวหลัก', benched3 && /gemini-A/.test(txt), `benched=${benched3} reply=${txt} H-calls=${cnt('gemini-4-hydrogen')}`);
  // 4) while benched, hero gets ZERO requests
  calls.length = 0;
  txt = await gen();
  check('4 ตัวที่พักแล้วไม่ถูกเรียกซ้ำ', cnt('gemini-4-hydrogen') === 0, `H-calls=${cnt('gemini-4-hydrogen')}`);
  // 5) search while still exhausted: re-tested, still benched
  calls.length = 0;
  await run(`discoverModelsUI('FAKE-KEY')`);
  check('5 ค้นหาตอนยังหมดโควตา: ทดสอบซ้ำแล้วยังพัก', cnt('gemini-4-hydrogen') > 0 && await run(`BENCHED.has('gemini-4-hydrogen')`), `H-calls=${cnt('gemini-4-hydrogen')}`);
  // 6) search after quota returns: hero back in the pool and first
  mode['gemini-4-hydrogen'] = 'ok'; calls.length = 0;
  await run(`discoverModelsUI('FAKE-KEY')`);
  pool = await run(`getModelPool()`);
  check('6 ค้นหาแล้วผ่าน: ตัวหลักกลับมาอันดับแรก', pool[0] === 'gemini-4-hydrogen' && !(await run(`BENCHED.has('gemini-4-hydrogen')`)), 'pool=' + pool.slice(0, 2).join(','));
  // 7) verified OK models are not re-called by the search button
  calls.length = 0;
  await run(`discoverModelsUI('FAKE-KEY')`);
  check('7 [OK] ไม่ถูกเรียกซ้ำตอนค้นหา', cnt('gemini-4-hydrogen') === 0 && cnt('gemini-A') === 0, `H=${cnt('gemini-4-hydrogen')} A=${cnt('gemini-A')}`);
  // 8) 404 is a hard fail: benched
  mode['gemini-4-hydrogen'] = 404; calls.length = 0;
  txt = await gen();
  check('8 404 พักโมเดล', await run(`BENCHED.has('gemini-4-hydrogen')`), `reply=${txt}`);
  calls.length = 0; await gen();
  check('8b หลัง 404 ตัวนั้นถูกข้าม', cnt('gemini-4-hydrogen') === 0, `H-calls=${cnt('gemini-4-hydrogen')}`);
  // 9) transient 503 must NOT bench the model
  mode['gemini-4-hydrogen'] = 'ok'; await run(`discoverModelsUI('FAKE-KEY')`);
  mode['gemini-4-hydrogen'] = 503; await gen();
  check('9 503 ชั่วคราวไม่พักโมเดล', !(await run(`BENCHED.has('gemini-4-hydrogen')`)));
  mode['gemini-4-hydrogen'] = 'ok';
  // 10) switching never writes the saved config (main model unchanged)
  const cfgWrites = lsWrites.slice(writesAfterSetup).filter(k => k === 'nino-config-v3').length;
  const savedModel = await run(`getCfg().model`);
  check('10 การสลับไม่เขียน cfg.model ลงเครื่อง', cfgWrites === 0 && savedModel === 'gemini-A', `config writes=${cfgWrites} saved model=${savedModel}`);
  // 11) nothing persisted as a ban
  check('11 ไม่มีการเขียนคีย์แบน', !lsWrites.some(k => /invalid|bench/i.test(k)));
  // 12) all models benched -> clear message, no silent fallback
  await run(`['gemini-4-hydrogen','gemini-A','gemini-B','gemini-C'].forEach(m => BENCHED.add(m))`);
  let msg12 = ''; try { await gen(); } catch (e) { msg12 = e.message; }
  check('12 ทุกโมเดลถูกพัก: แจ้งให้กดค้นหา', msg12.includes('กดค้นหา'), msg12);
  R.forEach(r => console.log(r));
  const allOk = R.every(r => r.startsWith('PASS'));
  console.log(allOk ? 'ALL PASS' : 'SOME FAILED');
  if (!allOk) process.exitCode = 1;
})().catch(e => { console.error('ERROR', e && e.stack || e); process.exit(1); });
