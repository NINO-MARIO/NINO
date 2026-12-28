/* บอร์ดค้นหาโมเดลและการจัดการ 429 (js/llm-providers.js) ไม่ใช้เครือข่ายจริง: fetch ถูกจำลองทั้งหมด
   รัน: node tools/test/llm-board.test.js */
'use strict';
// ทดสอบรอบ 429: ชนิดโควตา (รายวัน/รายนาที/เป็น 0), retryDelay ของ Google, และการ์ดบอร์ดแบบใหม่
const fs = require('fs'), vm = require('vm');
const path = require('path');
const W = process.argv[2] || path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(W + '/' + f, 'utf8');
const code = read('js/config.js') + '\n' + read('js/context-manager.js') + '\n' + read('js/llm-providers.js');
const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
class El {
  constructor(tag) { this.tag = tag || 'div'; this.children = []; this.style = {}; this.className = ''; this.parentNode = null; this._innerHTML = ''; this.value = ''; }
  appendChild(c) { if (c.parentNode) c.parentNode.children = c.parentNode.children.filter(x => x !== c); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c) { if (c.parentNode) c.parentNode.children = c.parentNode.children.filter(x => x !== c); c.parentNode = this; this.children.unshift(c); return c; }
  set textContent(v) { this.children.forEach(c => c.parentNode = null); this.children = []; this._text = String(v); }
  get textContent() { return this._text || ''; }
  set innerHTML(v) { this.children.forEach(c => c.parentNode = null); this.children = []; this._innerHTML = v; }
  get innerHTML() { return this._innerHTML; }
  get firstChild() { return this.children[0] || null; }
  get classList() { const self = this; return { contains: c => self.className.split(' ').includes(c), add() { }, remove() { }, toggle() { } }; }
}
const els = { 'model-list-container': new El('div'), 'cfg-model': new El('input'), 'cfg-model-list': new El('textarea'), 'status-dot': new El(), 'status-indicator': new El() };
const doc = { getElementById: id => els[id] || null, createElement: t => new El(t), querySelector: () => new El(), querySelectorAll: () => [] };
const mode = {};
let calls = [];
const MODELS = ['gemini-4-hydrogen', 'gemini-A', 'gemini-B', 'gemini-C', 'gemini-D'];
function mockFetch(url) {
  if (/\/models(\?key=|$)/.test(url)) return Promise.resolve().then(() => ({ ok: true, json: async () => ({ models: MODELS.map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) }));
  const m = /\/(v1beta|v1)\/models\/([^:/?]+):(?:stream)?[gG]enerateContent/.exec(url);
  const ver = m[1], model = m[2];
  calls.push(model + '@' + ver);
  const st = mode[model] || 'ok';
  return Promise.resolve().then(() => {
    if (st === 'ok') return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hi from ' + model }] }, finishReason: 'STOP' }] }) };
    if (st === 'nf') return { ok: false, status: 404, json: async () => ({ error: { status: 'NOT_FOUND', message: model + ' is not found' } }) };
    return { ok: false, status: st.status, json: async () => ({ error: { status: st.errStatus, message: st.message, details: st.details } }) };
  });
}
const DAY = { status: 429, errStatus: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota', details: [
  { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '250' }] },
  { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '1s' }] };
const ZERO = { status: 429, errStatus: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded', details: [
  { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'x', quotaId: 'GenerateContentPerMinutePerProjectPerModel-FreeTier', quotaValue: '0' }] }] };
const MINUTE = { status: 429, errStatus: 'RESOURCE_EXHAUSTED', message: 'Too many requests', details: [
  { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'x', quotaId: 'GenerateContentPerMinutePerProjectPerModel-FreeTier', quotaValue: '10' }] },
  { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12s' }] };
const NODETAIL = { status: 429, errStatus: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' };
const ctx = { window: { addEventListener: () => {} }, localStorage: ls, document: doc, fetch: mockFetch, performance: { now: () => Date.now() }, console, setTimeout, clearTimeout, AbortController, Promise, Date, JSON, Math, Set, Map, Array, Object, String, Number, RegExp, Error, TypeError, encodeURIComponent, isFinite, parseFloat };
vm.createContext(ctx); vm.runInContext(code, ctx);
const run = s => vm.runInContext(s, ctx);
run(`setCfg({ ...getCfg(), apiKey: 'FAKE-KEY', model: 'gemini-A', modelList: ['gemini-A','gemini-B'] })`);
const R = []; const check = (n, ok, x) => R.push((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' :: ' + x : ''));
const cnt = name => calls.filter(c => c.startsWith(name + '@')).length;
(async () => {
  // Q1) ชนิดรายวัน: พักจนรีเซ็ต, เรียกครั้งเดียว (ไม่ลองซ้ำและไม่ลองเวอร์ชันอื่น)
  mode['gemini-A'] = DAY; calls = [];
  const rA = await run(`testModel('FAKE-KEY','gemini-A')`);
  check('Q1 day quota: model benched', run(`BENCHED.has('gemini-A')`) === true && rA.quota === true);
  check('Q1 day quota: one request per version tested, stops after quota', cnt('gemini-A') === 1, `calls=${cnt('gemini-A')}`);
  check('Q1 day quota: qk/retryMs parsed', run(`MODEL_ERR.get('gemini-A').qk`) === 'day' && run(`MODEL_ERR.get('gemini-A').retryMs`) === 1000);
  // Q2) โควตาเป็น 0: พัก และ qk = zero
  mode['gemini-B'] = ZERO; calls = [];
  await run(`testModel('FAKE-KEY','gemini-B')`);
  check('Q2 zero quota: benched and qk=zero', run(`BENCHED.has('gemini-B')`) === true && run(`MODEL_ERR.get('gemini-B').qk`) === 'zero');
  // Q3) รายนาทีที่มี retryDelay: ไม่พัก, อยู่ในช่วงรอ, ไม่อยู่ใน pool
  run("setCfg({ ...getCfg(), modelList: ['gemini-A','gemini-B','gemini-C'] })");
  mode['gemini-C'] = MINUTE; calls = [];
  const rC = await run(`testModel('FAKE-KEY','gemini-C')`);
  check('Q3 minute quota: not benched, in retry window', rC.quota === true && run(`BENCHED.has('gemini-C')`) === false && run(`inRetryWindow('gemini-C')`) === true);
  check('Q3 minute quota: left out of the pool while waiting', !run(`getModelPool()`).includes('gemini-C'));
  // Q4) งานพื้นหลังในช่วงรอ: ไม่เรียกโมเดลนั้น
  run(`_bgSearchKey = null`); calls = [];
  await run(`ensureModelPool()`);
  check('Q4 background search makes no request to a model in its Google wait', cnt('gemini-C') === 0, `calls=${cnt('gemini-C')}`);
  // Q5) หมดช่วงรอ: กลับเข้า pool เอง
  run(`RETRY_UNTIL.set('gemini-C', Date.now() - 1)`);
  check('Q5 after the Google delay passes the model returns to the pool', run(`getModelPool()`).includes('gemini-C'));
  // Q6) ไม่มีรายละเอียด: พฤติกรรมเดิม (พัก)
  mode['gemini-D'] = NODETAIL; calls = []; run("OK_MODELS.delete('gemini-D')");
  await run(`testModel('FAKE-KEY','gemini-D')`);
  check('Q6 unknown kind keeps old behaviour: benched', run(`BENCHED.has('gemini-D')`) === true && run(`MODEL_ERR.get('gemini-D').qk`) === '');
  // Q7) การเรียกจริง: ข้ามโมเดลในช่วงรอ และโควตารายวันไม่ลองซ้ำ
  mode['gemini-A'] = DAY; mode['gemini-B'] = 'ok'; mode['gemini-C'] = MINUTE; mode['gemini-D'] = 'ok';
  run(`BENCHED.clear(); RETRY_UNTIL.clear(); OK_MODELS.clear(); MODEL_ERR.clear()`);
  run(`setCfg({ ...getCfg(), model: 'gemini-A', preferredModel: 'gemini-A', modelList: ['gemini-A','gemini-B','gemini-C'] })`);
  await run(`testModel('FAKE-KEY','gemini-C')`);
  calls = [];
  const out = await run(`geminiGenerate({ systemInstruction: 's', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })`);
  check('Q7 real call answers from a usable model', typeof out === 'string' && out.includes('gemini-B') || out.includes('gemini-D'), 'out=' + String(out).slice(0, 60));
  check('Q7 day-quota model: one request, not repeated across versions or attempts', cnt('gemini-A') <= 1, calls.join(' '));
  check('Q7 minute-window model: never requested', cnt('gemini-C') === 0, calls.join(' '));
  // Q8) งานพื้นหลัง: โควตาเป็น 0 ไม่ถูกลองซ้ำ, โควตารายวันถูกลองซ้ำได้
  run(`BENCHED.clear(); RETRY_UNTIL.clear(); OK_MODELS.clear(); MODEL_ERR.clear(); _bgSearchKey = null`);
  mode['gemini-A'] = DAY; mode['gemini-B'] = ZERO;
  await run(`testModel('FAKE-KEY','gemini-A')`); await run(`testModel('FAKE-KEY','gemini-B')`);
  mode['gemini-A'] = 'ok'; mode['gemini-B'] = ZERO; calls = [];
  await run(`ensureModelPool()`);
  check('Q8 background retries day-quota model, and it recovers', cnt('gemini-A') >= 1 && run(`OK_MODELS.has('gemini-A')`) === true);
  check('Q8 background does not retry zero-quota model', cnt('gemini-B') === 0 && run(`BENCHED.has('gemini-B')`) === true, `calls=${cnt('gemini-B')}`);
  // Q9) หัวข้อสรุป เมื่อโควตาเป็น 0 ทุกโมเดล
  run(`BENCHED.clear(); RETRY_UNTIL.clear(); OK_MODELS.clear(); MODEL_ERR.clear(); _bgSearchKey = null`);
  for (const m of MODELS) mode[m] = ZERO;
  await run(`discoverModelsUI('FAKE-KEY')`);
  const head = run(`diagnoseModels().headline`);
  check('Q9 all-zero headline names billing/project', /โควตาเป็น 0 ทุกโมเดล/.test(head), head);
  // Q10) บอร์ด: การ์ดเขียว/แดง, เหตุผล, ปุ่มทดสอบอีกครั้ง, ปุ่มทดสอบแดงทั้งหมด
  run(`BENCHED.clear(); RETRY_UNTIL.clear(); OK_MODELS.clear(); MODEL_ERR.clear(); _bgSearchKey = null`);
  mode['gemini-A'] = 'ok'; mode['gemini-B'] = DAY; mode['gemini-C'] = MINUTE; mode['gemini-D'] = 'nf'; mode['gemini-4-hydrogen'] = 'ok';
  await run(`discoverModelsUI('FAKE-KEY')`);
  const container = els['model-list-container'];
  const board = container.children.find(c => c.className === 'nmb');
  check('Q10 board wrapper exists', !!board);
  const find = (el, pred, out = []) => { if (pred(el)) out.push(el); el.children.forEach(c => find(c, pred, out)); return out; };
  const green = board && board.children[0], red = board && board.children[1];
const hasCls = (e, c) => (e.className || '').split(' ').includes(c);
  const gN = green ? find(green, el => hasCls(el, 'nmb-card') && hasCls(el, 'ok')).map(e => e._model) : [];
  const rN = red ? find(red, el => hasCls(el, 'nmb-card') && hasCls(el, 'fail')).map(e => e._model) : [];
  check('Q10 green has OK models', gN.includes('gemini-A') && gN.includes('gemini-4-hydrogen'), gN.join(','));
  check('Q10 red has failing models', rN.includes('gemini-B') && rN.includes('gemini-D'), rN.join(','));
  const whyEl = red ? find(red, el => el._model === 'gemini-C')[0] : null;
  const why = whyEl ? whyEl.children.find(c => c.className === 'nmb-why') : null;
  check('Q10 minute card shows the wait reason', !!why && /เรียกถี่เกินต่อนาที รอ 12 วินาที/.test(why.textContent), why && why.textContent);
  const retryCard = red ? find(red, el => el._model === 'gemini-B')[0] : null;
  const retry = retryCard ? retryCard.children.find(c => c.textContent === 'ทดสอบอีกครั้ง') : null;
  check('Q10 red card has retest button', !!retry);
  check('Q10 red-all button exists', !!red && red.children.some(c => c.textContent === 'ทดสอบแดงทั้งหมด'));
  // Q11) ปุ่มทดสอบอีกครั้ง: โมเดลที่หายโควตา ย้ายไปเขียว
  mode['gemini-B'] = 'ok';
  await retry.onclick({});
  check('Q11 retest success moves card to green', find(green, el => el._model === 'gemini-B' && hasCls(el, 'ok')).length === 1);
  // Q12) คลิกการ์ดเขียว: เลือกโมเดลและเติมช่องโมเดลหลัก (การกระทำของผู้ใช้เอง)
  const card = find(green, el => el._model === 'gemini-A' && el.className.startsWith('nmb-card ok'))[0];
  card.onclick();
  check('Q12 clicking an OK card selects it', card.className.includes('sel') && els['cfg-model'].value === 'gemini-A', card.className);
  // Q13) ค้นหาไม่เขียนโมเดลหลัก
  check('Q13 search keeps saved main model', run(`getCfg().model`) === 'gemini-A');
  // Q14) การ์ดเขียวรับคีย์บอร์ด และการ์ดแดงไม่รับ
  const okCard = find(green, el => el._model === 'gemini-A' && (el.className || '').split(' ').includes('ok'))[0];
  check('Q14 ok card is keyboard-activatable', !!okCard && typeof okCard.onkeydown === 'function');
  const failCard = find(red, el => el._model === 'gemini-C')[0];
  check('Q14 fail card does not keep the keyboard handler', !!failCard && failCard.onkeydown === null);
  // Q15) ตัวนับเรียลไทม์: ข้อความเปลี่ยนตามเวลาที่เหลือ และเป็นพร้อมเมื่อหมดช่วงรอ
  const cCard = find(red, el => el._model === 'gemini-C')[0];
  const waitTxtOf = () => cCard ? cCard.children.find(c => c.className === 'nmb-why') : null;
  run("RETRY_UNTIL.set('gemini-C', Date.now() + 3000)");
  await run("tickRings()");
  check('Q15 live countdown text while waiting', !!waitTxtOf() && /รอ \d+ วินาที/.test(waitTxtOf().textContent), waitTxtOf() && waitTxtOf().textContent);
  run("RETRY_UNTIL.set('gemini-C', Date.now() - 1)");
  await run("tickRings()");
  check('Q15 after the wait the card says it can be retried', !!waitTxtOf() && /พ้นช่วงรอ/.test(waitTxtOf().textContent), waitTxtOf() && waitTxtOf().textContent);
  // Q16) ข้อความ error ของการเรียกบอกเวลารอที่เร็วที่สุด
  run("RETRY_UNTIL.set('gemini-C', Date.now() + 20000)");
  const hint = run("nextRetryHint()");
  check('Q16 error hint names the soonest wait', /โมเดลที่เร็วที่สุดจะพร้อมใน \d+ วินาที/.test(hint), hint);
  R.forEach(r => console.log(r));
  const allOk = R.every(r => r.startsWith('PASS'));
  console.log(allOk ? 'ALL PASS' : 'SOME FAILED');
  if (!allOk) process.exitCode = 1;
})().catch(e => { console.error('ERROR', e && e.stack || e); process.exit(1); });
