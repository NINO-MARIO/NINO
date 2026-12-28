'use strict';
/* งานค้นหาโมเดลพื้นหลัง: รอบเดียวต่อการเปิดแอป ลองใหม่เฉพาะโควตาหมด ทดสอบเฉพาะโมเดลที่ยังไม่รู้ผล และไม่เขียนทับรายการที่บันทึกไว้
   ไม่ใช้เครือข่ายจริง: fetch ถูกจำลองทั้งหมด
   รัน: node tools/test/llm-background.test.js */
const fs = require('fs'), vm = require('vm');
const path = require('path');
const W = process.argv[2] || path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(W + '/' + f, 'utf8');
const code = read('js/config.js') + '\n' + read('js/context-manager.js') + '\n' + read('js/llm-providers.js');
const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const fakeEl = () => new Proxy(function () { }, { get: (t, k) => (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'className' ? '' : (k === 'parentNode' || k === 'firstChild' ? null : (k === 'classList' ? { add() { }, remove() { }, toggle() { } } : () => fakeEl()))), set: () => true, apply: () => fakeEl() });
const doc = { getElementById: () => fakeEl(), createElement: () => fakeEl(), querySelector: () => fakeEl(), querySelectorAll: () => [] };
const MODELS = ['gemini-4-hydrogen', 'gemini-A', 'gemini-B', 'gemini-N', 'gemini-U'];
function makeCtx(modes, calls, extra = []) {
  const mockFetch = url => {
    calls.push(url);
    if (/\/models(\?key=|$)/.test(url)) return Promise.resolve().then(() => ({ ok: true, json: async () => ({ models: [...MODELS, ...extra].map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) }));
    const m = /\/(v1beta|v1)\/models\/([^:/?]+):(?:stream)?[gG]enerateContent/.exec(url);
    const ver = m[1], model = m[2];
    const st = modes[model] || 'ok';
    return Promise.resolve().then(() => {
      if (st === 'ok' || (st === 'v1only' && ver === 'v1')) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hi' }] } }] }) };
      if (st === 'v1only') return { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND', message: model + ' is not found for API version ' + ver } }) };
      if (st === 'quota') return { ok: false, status: 429, json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }) };
      return { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND', message: model + ' is not found' } }) };
    });
  };
  const ctx = { window: { addEventListener: () => {} }, localStorage: ls, document: doc, fetch: mockFetch, performance: { now: () => Date.now() }, console, setTimeout, clearTimeout, AbortController, Promise, Date, JSON, Math, Set, Map, Array, Object, String, Number, RegExp, Error, TypeError, encodeURIComponent };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  return ctx;
}
const R = []; const check = (n, ok, x) => R.push((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' :: ' + x : ''));
const cnt = (calls, m) => calls.filter(u => u.includes('/models/' + m + ':')).length;
(async () => {
  // P1) sequential: v1beta 404 then v1 OK = two calls, and the model is usable; quota stops at one version
  let calls = []; let ctx = makeCtx({ 'gemini-A': 'v1only', 'gemini-B': 'quota' }, calls);
  ctx.vm = undefined;
  vm.runInContext(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY' })`, ctx);
  const rA = await vm.runInContext(`testModel('FAKE-KEY','gemini-A')`, ctx);
  check('P1 v1-only model found on second version', rA.ok === true && cnt(calls, 'gemini-A') === 2, `ok=${rA.ok} calls=${cnt(calls, 'gemini-A')}`);
  calls.length = 0;
  await vm.runInContext(`testModel('FAKE-KEY','gemini-B')`, ctx);
  check('P1 quota stops after one version (no wasted second request)', cnt(calls, 'gemini-B') === 1, `calls=${cnt(calls, 'gemini-B')}`);
  // P2) persistence: verified and benched state survives a reload with zero requests for verified models
  calls = [];
  ctx = makeCtx({ 'gemini-B': 'quota', 'gemini-N': 'nf' }, calls);
  vm.runInContext(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY' })`, ctx);
  await vm.runInContext(`discoverModelsUI('FAKE-KEY')`, ctx);
  const savedOK = JSON.parse(store.get('nino-model-state-v2') || '{}');
  check('P2 state saved with verified and benched models', Object.keys(savedOK.ok || {}).length >= 1 && Object.keys(savedOK.red || {}).includes('gemini-B'), JSON.stringify({ ok: Object.keys(savedOK.ok || {}), red: Object.keys(savedOK.red || {}) }));
  // reload = new context reading the same storage
  calls = [];
  ctx = makeCtx({ 'gemini-B': 'quota', 'gemini-N': 'nf' }, calls);
  const okAfterReload = await vm.runInContext(`[...OK_MODELS.keys()]`, ctx);
  const redAfterReload = await vm.runInContext(`[...BENCHED]`, ctx);
  check('P2 reload restores verified models', okAfterReload.length >= 1, okAfterReload.join(','));
  check('P2 reload restores red models', redAfterReload.includes('gemini-B'), redAfterReload.join(','));
  // P3) background search on launch: quota model retried (now recovered), 404 model NOT retried, unknown model tested once, verified not re-called
  calls = [];
  ctx = makeCtx({ 'gemini-B': 'ok', 'gemini-N': 'nf', 'gemini-NEW': 'ok' }, calls, ['gemini-NEW']);
  vm.runInContext(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY', modelList: ['gemini-A','gemini-B'], model: 'gemini-A' })`, ctx);
  const listBefore = await vm.runInContext(`getCfg().modelList.join(',')`, ctx);
  await vm.runInContext(`ensureModelPool()`, ctx);
  check('P3 quota model retried in background and recovered', cnt(calls, 'gemini-B') >= 1 && (await vm.runInContext(`OK_MODELS.has('gemini-B')`, ctx)), `B calls=${cnt(calls, 'gemini-B')}`);
  check('P3 404 model not retried in background', cnt(calls, 'gemini-N') === 0, `N calls=${cnt(calls, 'gemini-N')}`);
  check('P3 verified model not re-called', cnt(calls, 'gemini-4-hydrogen') === 0 && cnt(calls, 'gemini-A') === 0, `H=${cnt(calls, 'gemini-4-hydrogen')} A=${cnt(calls, 'gemini-A')}`);
  check('P3 unknown model tested once', cnt(calls, 'gemini-NEW') === 1, `NEW calls=${cnt(calls, 'gemini-NEW')}`);
  // P4) runs once per key per launch
  const before = calls.length;
  await vm.runInContext(`ensureModelPool()`, ctx);
  check('P4 second call on the same key makes no requests', calls.length === before, `extra=${calls.length - before}`);
  // P5) background search never rewrites the saved list
  const listAfter = await vm.runInContext(`getCfg().modelList.join(',')`, ctx);
  check('P5 saved model list untouched by background search', listBefore === listAfter, `${listBefore} -> ${listAfter}`);
  R.forEach(r => console.log(r));
  const allOk = R.every(r => r.startsWith('PASS'));
  console.log(allOk ? 'ALL PASS' : 'SOME FAILED');
  if (!allOk) process.exitCode = 1;
})().catch(e => { console.error('ERROR', e && e.stack || e); process.exit(1); });
