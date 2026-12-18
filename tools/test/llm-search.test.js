'use strict';
/* การจำแนกข้อผิดพลาด ข้อความเหตุผล และหัวข้อวินิจฉัยของการค้นหาโมเดล (js/llm-providers.js)
   ไม่ใช้เครือข่ายจริง: fetch ถูกจำลองทั้งหมด
   รัน: node tools/test/llm-search.test.js */
const fs = require('fs'), vm = require('vm');
const path = require('path');
const W = process.argv[2] || path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(W + '/' + f, 'utf8');
const code = read('js/config.js') + '\n' + read('js/context-manager.js') + '\n' + read('js/llm-providers.js');
const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const fakeEl = () => new Proxy(function () { }, {
  get: (t, k) => (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'className' ? '' : (k === 'parentNode' || k === 'firstChild' ? null : (k === 'classList' ? { add() { }, remove() { }, toggle() { } } : () => fakeEl()))),
  set: () => true, apply: () => fakeEl()
});
const doc = { getElementById: () => fakeEl(), createElement: () => fakeEl(), querySelector: () => fakeEl(), querySelectorAll: () => [] };
const mode = {};
const MODELS = ['gemini-4-hydrogen', 'gemini-A', 'gemini-B', 'gemini-C'];
const KEYERR = { status: 400, errStatus: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' };
function mockFetch(url) {
  if (/\/models(\?key=|$)/.test(url)) return Promise.resolve().then(() => ({ ok: true, json: async () => ({ models: MODELS.map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) }));
  const model = /\/models\/([^:/?]+):(?:stream)?[gG]enerateContent/.exec(url)[1];
  const st = mode[model] || mode.all || 'ok';
  return Promise.resolve().then(() => {
    if (st === 'net') throw new TypeError('fetch failed');
    if (st === 'ok') return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hi from ' + model }] }, finishReason: 'STOP' }] }) };
    if (st === 'key') return { ok: false, status: 400, json: async () => ({ error: KEYERR }) };
    if (st === 'quota') return { ok: false, status: 429, json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for metric' } }) };
    if (st === 'nf') return { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND', message: model + ' is not found for API version' } }) };
    if (st === 'busy') return { ok: false, status: 503, json: async () => ({ error: { status: 'UNAVAILABLE', message: 'overloaded' } }) };
  });
}
const ctx = { window: { addEventListener: () => {} }, localStorage: ls, document: doc, fetch: mockFetch, performance: { now: () => Date.now() }, console, setTimeout, clearTimeout, AbortController, Promise, Date, JSON, Math, Set, Map, Array, Object, String, Number, RegExp, Error, TypeError, encodeURIComponent };
vm.createContext(ctx); vm.runInContext(code, ctx);
vm.runInContext(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY', model: 'gemini-A', modelList: ['gemini-A', 'gemini-B'] })`, ctx);
const run = s => vm.runInContext(s, ctx);
const gen = () => run(`geminiGenerate({systemInstruction:'s', contents:[{role:'user',parts:[{text:'x'}]}]})`);
const R = []; const check = (n, ok, x) => R.push((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' :: ' + x : ''));
(async () => {
  // A) classifier table
  const cl = [[400, 'INVALID_ARGUMENT', 'API key not valid', 'key'], [429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for API key', 'quota'], [403, 'PERMISSION_DENIED', 'denied', 'key'], [404, 'NOT_FOUND', 'x is not found', 'notfound'], [503, 'UNAVAILABLE', 'busy', 'busy'], [0, '', 'The operation was aborted', 'network'], [0, '', 'fetch failed', 'network'], [400, 'INVALID_ARGUMENT', 'bad field', 'badreq'], [418, '', 'teapot', 'other']];
  for (const [s, es, m, want] of cl) { const got = run(`classifyErr(${s}, ${JSON.stringify(es)}, ${JSON.stringify(m)})`); check('A classify ' + s + ' ' + es + ' → ' + want, got === want, 'got=' + got); }
  // B) key error on every model: generate throws a reason that names the key
  mode.all = 'key';
  let msgB = ''; try { await gen(); } catch (e) { msgB = e.message; }
  const dB = run(`window.ninoDiagnose()`);
  check('B key error: thrown reason names the key', /คีย์/.test(msgB), msgB.slice(0, 120));
  check('B key error: diagnosis headline = key problem', /คีย์/.test(dB.headline) && dB.counts.key >= 1, dB.headline + ' counts=' + JSON.stringify(dB.counts));
  check('B status line shows the reason', /คีย์/.test(run(`window.ninoModelStatus()`)), run(`window.ninoModelStatus()`).slice(0, 120));
  // C) quota on every model: headline says quota
  mode.all = 'quota';
  await run(`discoverModelsUI('FAKE-KEY')`);
  const dC = run(`window.ninoDiagnose()`);
  check('C quota: headline says quota exhausted', /โควตา/.test(dC.headline), dC.headline);
  check('C quota: every row is quota', dC.rows.length > 0 && dC.rows.every(r => r.code === 'quota'), JSON.stringify(dC.counts));
  // D) network failure is recorded as network
  mode.all = 'net';
  await run(`discoverModelsUI('FAKE-KEY')`);
  const dD = run(`window.ninoDiagnose()`);
  check('D network: recorded as network', dD.counts.network >= 1, JSON.stringify(dD.counts));
  // E) not found and busy are recorded with their own codes
  mode['gemini-A'] = 'nf'; mode['gemini-B'] = 'busy'; mode['gemini-4-hydrogen'] = 'ok'; mode.all = undefined;
  await run(`discoverModelsUI('FAKE-KEY')`);
  const dE = run(`window.ninoDiagnose()`);
  const rowA = dE.rows.find(r => r.model === 'gemini-A'), rowB = dE.rows.find(r => r.model === 'gemini-B');
  check('E 404 → notfound and 503 → busy recorded', rowA && rowA.code === 'notfound' && rowB && rowB.code === 'busy', `A=${rowA && rowA.code} B=${rowB && rowB.code}`);
  // F) a success clears the stored error for that model
  check('F success clears stored error', run(`MODEL_ERR.has('gemini-4-hydrogen')`) === false && run(`OK_MODELS.has('gemini-4-hydrogen')`) === true);
  // G) discovery shows the reason on the failed row and a summary (container stub captures nothing; check reason builder)
  check('G failReason includes latest reason', /ล่าสุด:/.test(run(`window.ninoFailReason()`)), run(`window.ninoFailReason()`).slice(0, 120));
  // H) healthy path: no stale error headline
  mode.all = 'ok'; mode['gemini-A'] = 'ok'; mode['gemini-B'] = 'ok';
  await run(`discoverModelsUI('FAKE-KEY')`);
  const dH = run(`window.ninoDiagnose()`);
  check('H healthy: headline says models usable', /มีโมเดลใช้ได้/.test(dH.headline), dH.headline);
  // I) no key: clear message
  run(`setCfg({ ...getCfg(), apiKey: '' })`);
  check('I no key: headline asks for key', /ยังไม่ได้ใส่คีย์/.test(run(`window.ninoDiagnose()`).headline));
  // J) streaming path records the key error too
  run(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY' })`); mode.all = 'key'; run(`MODEL_ERR.clear()`);
  let msgJ = ''; try { await run(`geminiGenerate({systemInstruction:'s', contents:[{role:'user',parts:[{text:'x'}]}], onChunk: () => {}})`); } catch (e) { msgJ = e.message; }
  const hJ = run(`window.ninoDiagnose()`).headline;
  check('J stream key error recorded, reported, and stale OK cleared', /คีย์/.test(msgJ) && /คีย์/.test(hJ) && run(`OK_MODELS.size`) === 0, hJ);
  // K) a model found by search but NOT in the saved list becomes usable and is used when others are down
  run(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY', preferredModel: 'gemini-4-hydrogen', model: 'gemini-A', modelList: ['gemini-A', 'gemini-B'] })`); run(`OK_MODELS.clear(); BENCHED.clear(); MODEL_ERR.clear()`);
  mode.all = 'quota'; mode['gemini-C'] = 'ok'; mode['gemini-4-hydrogen'] = 'quota'; mode['gemini-A'] = 'quota'; mode['gemini-B'] = 'quota';
  await run(`discoverModelsUI('FAKE-KEY')`);
  const poolK = await run(`getModelPool()`);
  check('K searched model outside saved list is in the pool', poolK.includes('gemini-C'), 'pool=' + poolK.slice(0, 4).join(','));
  let txtK = ''; try { txtK = await gen(); } catch (e) { txtK = 'ERR ' + e.message; }
  check('K answered by the searched model when the others are exhausted', /gemini-C/.test(txtK), txtK.slice(0, 80));
  // L) search does not change the saved main model
  check('L search keeps the saved main model', (await run(`getCfg().model`)) === 'gemini-A', await run(`getCfg().model`));
  R.forEach(r => console.log(r));
  const allOk = R.every(r => r.startsWith('PASS'));
  console.log(allOk ? 'ALL PASS' : 'SOME FAILED');
  if (!allOk) process.exitCode = 1;
})().catch(e => { console.error('ERROR', e && e.stack || e); process.exit(1); });
