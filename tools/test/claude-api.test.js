'use strict';
/* Claude เป็น API ของ NINO (js/claude-api.js): ปลดล็อก การแปลงข้อความ และการเรียกผ่าน proxy
   ไม่ใช้เครือข่ายจริง: fetch ถูกจำลองทั้งหมด
   รัน: node tools/test/claude-api.test.js */
const fs = require('fs'), vm = require('vm');
const path = require('path');
const W = process.argv[2] || path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(W + '/' + f, 'utf8');
const code = read('js/config.js') + '\n' + read('js/llm-providers.js') + '\n' + read('js/claude-api.js');

const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => store.delete(k) };
const fakeEl = () => new Proxy(function () { }, {
    get: (t, k) => (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'className' ? '' : (k === 'parentNode' ? null : (k === 'classList' ? { add() { }, remove() { }, toggle() { } } : () => fakeEl()))),
    set: () => true, apply: () => fakeEl()
});
const doc = { getElementById: () => fakeEl(), createElement: () => fakeEl(), querySelector: () => fakeEl(), querySelectorAll: () => [] };
const calls = [];
let next = { status: 200, body: { content: [{ type: 'text', text: 'สวัสดี' }], stop_reason: 'end_turn', usage: { output_tokens: 3 } } };
function mockFetch(url, opt) {
    calls.push({ url, opt, body: JSON.parse(opt.body) });
    const r = next;
    return Promise.resolve({ ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body, text: async () => JSON.stringify(r.body) });
}
const ctx = {
    window: { addEventListener: () => {} }, localStorage: ls, document: doc, fetch: mockFetch, performance: { now: () => Date.now() }, console, setTimeout, clearTimeout, AbortController, Promise, Date, URL, JSON, Math, Set, Map, Array, Object, Number, String, Error, isFinite
};
vm.createContext(ctx);
vm.runInContext(code, ctx);
const run = s => vm.runInContext(s, ctx);
const R = [];
const check = (n, c, x) => R.push((c ? 'PASS ' : 'FAIL ') + n + (x ? ' :: ' + x : ''));

(async () => {
    // 1) ปลดล็อกด้วยรหัสที่ถูกต้องเท่านั้น และจำไว้ในเครื่อง
    check('1 wrong code does not unlock', run(`claudeTryUnlock('0000')`) === false && run(`claudeIsUnlocked()`) === false);
    check('1 right code unlocks and is remembered', run(`claudeTryUnlock(' 4869 ')`) === true && run(`claudeIsUnlocked()`) === true);

    // 2) provider claude ต้องมี URL และรหัส proxy จึงจะถือว่ามีคีย์
    run(`setCfg({ ...getCfg(), provider: 'claude', claudeProxyUrl: '', claudeProxyToken: '' })`);
    check('2 claude without proxy URL has no key', run(`providerHasKey(getCfg())`) === false);
    run(`setCfg({ ...getCfg(), claudeProxyUrl: 'https://nino-proxy-oregon.onrender.com/', claudeProxyToken: 'tok' })`);
    check('2 claude with URL and token has a key', run(`providerHasKey(getCfg())`) === true);
    let blockedClaudeHost = false;
    try { run(`setCfg({ ...getCfg(), claudeProxyUrl: 'https://attacker.example' })`); } catch (_) { blockedClaudeHost = true; }
    check('2 custom Claude proxy host is rejected before config persistence', blockedClaudeHost && run(`getCfg().claudeProxyUrl`) === 'https://nino-proxy-oregon.onrender.com/');
    check('2 claude label and default model', run(`providerLabel('claude')`) === 'Claude' && run(`activeModelName(getCfg())`) === 'claude-haiku-5-5');

    // 3) การแปลงข้อความ: รวม role ติดกัน ไม่เอาข้อความว่าง และเริ่มด้วย user
    const msgs = run(`JSON.stringify(claudeMessages([
      { role: 'model', parts: [{ text: 'ก่อนหน้า' }] },
      { role: 'user', parts: [{ text: 'a' }] }, { role: 'user', parts: [{ text: 'b' }] },
      { role: 'model', parts: [{ text: '' }] }, { role: 'model', parts: [{ text: 'ตอบ' }] }
    ]))`);
    const m = JSON.parse(msgs);
    check('3 starts with user', m[0].role === 'user' && m[0].content[0].text === '(เริ่มบทสนทนา)', JSON.stringify(m[0]));
    check('3 merges same-role neighbours', m.length === 4 && m[2].role === 'user' && m[2].content.length === 2 && m[3].role === 'assistant' && m[3].content.length === 1, msgs.slice(0, 200));

    // 4) การเรียกจริงผ่าน proxy: URL, รหัส, body
    calls.length = 0;
    next = { status: 200, body: { content: [{ type: 'text', text: 'สวัสดี' }], stop_reason: 'end_turn', usage: { output_tokens: 3 } } };
    const out = await run(`claudeGenerate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'hi' }] }], temperature: 2 })`);
    const c = calls[0] || { url: '', opt: { headers: {} }, body: {} };
    check('4 posts to the proxy /v1/messages', c.url === 'https://nino-proxy-oregon.onrender.com/v1/messages', c.url);
    check('4 sends the app token as bearer', c.opt.headers.Authorization === 'Bearer tok', JSON.stringify(c.opt.headers));
    check('4 body has system, model, capped temperature', c.body.system === 'ระบบ' && c.body.model === 'claude-haiku-5-5' && c.body.temperature === 1 && c.body.max_tokens === 8192, JSON.stringify(c.body));
    check('4 returns the answer text', out === 'สวัสดี', out);

    // 5) jsonMode ต่อท้ายคำสั่งในระบบ และ onChunk รับคำตอบเต็มครั้งเดียว
    calls.length = 0;
    let chunks = [];
    await run(`claudeGenerate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'x' }] }], jsonMode: true })`);
    check('5 jsonMode is added to the system text', /JSON/.test(calls[0].body.system));
    await vm.runInContext(`claudeGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }], onChunk: t => __chunks.push(t) })`, Object.assign(ctx, { __chunks: chunks }));
    check('5 onChunk gets the full answer once', chunks.length === 1 && chunks[0] === 'สวัสดี', JSON.stringify(chunks));

    // 6) ข้อผิดพลาดจาก proxy ถูกส่งต่อเป็นข้อความที่อ่านได้
    next = { status: 401, body: { error: { message: 'unauthorized' } } };
    let errMsg = '';
    try { await run(`claudeGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`); }
    catch (e) { errMsg = String(e.message); }
    check('6 proxy error surfaces as Claude error', errMsg.indexOf('Claude:') === 0 && errMsg.indexOf('unauthorized') >= 0, errMsg);

    // 7) ไม่ตั้งค่า proxy ก็ไม่เรียกเครือข่าย
    run(`setCfg({ ...getCfg(), claudeProxyUrl: '' })`);
    calls.length = 0;
    let noCfgErr = '';
    try { await run(`claudeGenerate({ systemInstruction: '', contents: [] })`); }
    catch (e) { noCfgErr = String(e.message); }
    check('7 no proxy URL throws before any request', noCfgErr.indexOf('Claude proxy') >= 0 && calls.length === 0, noCfgErr);

    // 8) config เก่าที่ถูกแก้ให้ชี้ host อื่นต้องถูกปฏิเสธก่อนส่ง Bearer
    run(`localStorage.setItem('nino-config-v3', JSON.stringify({ ...getCfg(), claudeProxyUrl: 'https://attacker.example', claudeProxyToken: 'TEST-ONLY' }))`);
    calls.length = 0;
    let blockedUrlErr = '';
    try { await run(`claudeGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`); }
    catch (e) { blockedUrlErr = String(e.message); }
    check('8 unapproved Claude host is blocked before any network request', /รายการปลอดภัย/.test(blockedUrlErr) && calls.length === 0, blockedUrlErr + ' / calls=' + calls.length);

    const failed = R.filter(x => x.startsWith('FAIL'));
    R.forEach(x => console.log(x));
    console.log('claude-api: ' + (R.length - failed.length) + ' passed, ' + failed.length + ' failed');
    process.exit(failed.length ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
