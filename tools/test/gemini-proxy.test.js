'use strict';
/* Gemini ผ่าน proxy (js/gemini-proxy.js): Pool เขียว/แดง การค้นหาทีละตัว และการเรียกผ่าน proxy
   ไม่ใช้เครือข่ายจริง: fetch ถูกจำลองทั้งหมด
   รัน: node tools/test/gemini-proxy.test.js */
const fs = require('fs'), vm = require('vm');
const path = require('path');
const W = process.argv[2] || path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(W + '/' + f, 'utf8');
const code = read('js/config.js') + '\n' + read('js/llm-providers.js') + '\n' + read('js/gemini-proxy.js');

const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => store.delete(k) };
const fakeEl = () => new Proxy(function () { }, {
    get: (t, k) => (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'className' ? '' : (k === 'parentNode' ? null : (k === 'classList' ? { add() { }, remove() { }, toggle() { } } : () => fakeEl()))),
    set: () => true, apply: () => fakeEl()
});
const doc = { getElementById: () => fakeEl(), createElement: () => fakeEl(), querySelector: () => fakeEl(), querySelectorAll: () => [] };

let route = () => ({ status: 500, body: {} });
const calls = [];
function mockFetch(url, opt) {
    calls.push({ url: String(url), opt: opt || {} });
    const r = route(String(url), opt || {});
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

const textBody = t => ({ candidates: [{ content: { parts: [{ text: t }] } }] });
const modelsBody = { models: [
    { name: 'models/gemini-a', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-b', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/gemini-embed', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/other-x', supportedGenerationMethods: ['generateContent'] }
] };

(async () => {
    run(`setCfg({ ...getCfg(), gpUrl: 'https://nino-proxy-oregon.onrender.com/', gpToken: 'tok', gpModel: '', gpModels: [], gpBad: [] })`);

    // 1) ค้นหา: เฉพาะโมเดล gemini ที่ generateContent ได้ และแยกเขียว/แดง
    route = (url) => {
        if (url.indexOf('/v1beta/models?key=tok') >= 0) return { status: 200, body: modelsBody };
        if (url.indexOf('gemini-a:generateContent') >= 0) return { status: 200, body: textBody('ok') };
        if (url.indexOf('gemini-b:generateContent') >= 0) return { status: 429, body: { error: { message: 'quota' } } };
        return { status: 500, body: {} };
    };
    calls.length = 0;
    const r1 = await run(`gpDiscover()`);
    check('1 discover keeps only gemini generateContent models', r1.ok.concat(r1.bad).sort().join(',') === 'gemini-a,gemini-b', JSON.stringify(r1));
    check('1 green and red split', r1.ok.join() === 'gemini-a' && r1.bad.join() === 'gemini-b', JSON.stringify(r1));
    check('1 list call sends the proxy token, not a Google key', calls[0].url === 'https://nino-proxy-oregon.onrender.com/v1beta/models?key=tok', calls[0].url);

    // 2) ค้นหาซ้ำ: เขียวไม่ถูกทดสอบซ้ำ แดงถูกทดสอบทีละตัวใหม่
    route = (url) => {
        if (url.indexOf('/v1beta/models?key=tok') >= 0) return { status: 200, body: modelsBody };
        if (url.indexOf('gemini-a:generateContent') >= 0) return { status: 200, body: textBody('ok') };
        if (url.indexOf('gemini-b:generateContent') >= 0) return { status: 200, body: textBody('ok') };
        return { status: 500, body: {} };
    };
    calls.length = 0;
    const r2 = await run(`gpDiscover()`);
    const testedA = calls.filter(c => c.url.indexOf('gemini-a:generateContent') >= 0).length;
    const testedB = calls.filter(c => c.url.indexOf('gemini-b:generateContent') >= 0).length;
    check('2 green model is not retested', testedA === 0, 'tests of gemini-a: ' + testedA);
    check('2 red model is retested and moves to green', testedB === 1 && r2.ok.join() === 'gemini-a,gemini-b' && r2.bad.length === 0, JSON.stringify(r2));

    // 3) เรียกใช้: ใช้โมเดลเขียวตัวแรก และยิงไปที่ proxy พร้อมรหัส proxy
    route = (url) => {
        if (url.indexOf('gemini-a:generateContent') >= 0) return { status: 200, body: textBody('สวัสดี') };
        return { status: 500, body: {} };
    };
    calls.length = 0;
    const out = await run(`gpGenerate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })`);
    check('3 returns the answer', out === 'สวัสดี', out);
    check('3 calls the proxy generateContent with the token', calls[0].url === 'https://nino-proxy-oregon.onrender.com/v1beta/models/gemini-a:generateContent?key=tok', calls[0].url);

    // 4) โมเดลที่ใช้ไม่ได้ย้ายเป็นแดง แล้วใช้ตัวถัดไปแทน
    run(`setCfg({ ...getCfg(), gpModels: ['gemini-a', 'gemini-b'], gpBad: [] })`);
    route = (url) => {
        if (url.indexOf('gemini-a:generateContent') >= 0) return { status: 500, body: { error: { message: 'boom' } } };
        if (url.indexOf('gemini-b:generateContent') >= 0) return { status: 200, body: textBody('จาก b') };
        return { status: 500, body: {} };
    };
    const out4 = await run(`gpGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })`);
    const cfg4 = JSON.parse(run(`JSON.stringify({ g: getCfg().gpModels, b: getCfg().gpBad })`));
    check('4 falls back to the next green model', out4 === 'จาก b', out4);
    check('4 failed model moves to red', cfg4.g.join() === 'gemini-b' && cfg4.b.join() === 'gemini-a', JSON.stringify(cfg4));

    // 5) รหัส proxy ผิดไม่ใช่ปัญหาของโมเดล จึงไม่ย้ายเป็นแดง และแจ้งข้อความผิด
    run(`setCfg({ ...getCfg(), gpModels: ['gemini-b'], gpBad: [] })`);
    route = () => ({ status: 401, body: { error: { message: 'unauthorized' } } });
    let errMsg = '';
    try { await run(`gpGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`); }
    catch (e) { errMsg = String(e.message); }
    const cfg5 = JSON.parse(run(`JSON.stringify({ g: getCfg().gpModels, b: getCfg().gpBad })`));
    check('5 auth failure is reported and keeps the model green', errMsg.indexOf('Gemini proxy') === 0 && cfg5.g.join() === 'gemini-b' && cfg5.b.length === 0, errMsg + ' / ' + JSON.stringify(cfg5));

    // 6) ไม่มีโมเดลในพูลก็ไม่เรียกเครือข่าย
    run(`setCfg({ ...getCfg(), gpModels: [], gpBad: [] })`);
    calls.length = 0;
    let emptyErr = '';
    try { await run(`gpGenerate({ systemInstruction: '', contents: [] })`); }
    catch (e) { emptyErr = String(e.message); }
    check('6 empty pool throws without any request', emptyErr.indexOf('ยังไม่มีโมเดล') >= 0 && calls.length === 0, emptyErr);

    // 7) โมเดลที่ผู้ใช้เลือกไว้ถูกลองก่อน
    run(`setCfg({ ...getCfg(), gpModels: ['gemini-a', 'gemini-b'], gpBad: [], gpModel: 'gemini-b' })`);
    route = (url) => ({ status: 200, body: textBody(url.indexOf('gemini-b') >= 0 ? 'b' : 'a') });
    calls.length = 0;
    const out7 = await run(`gpGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`);
    check('7 preferred model is tried first', out7 === 'b' && calls[0].url.indexOf('gemini-b') >= 0, out7);

    // 8) URL เก่าที่ค้างในตั้งค่าถูกแทนด้วย URL ใหม่ตอนเรียกใช้
    run(`localStorage.setItem('nino-config-v3', JSON.stringify({ ...getCfg(), gpUrl: 'https://nino-claude-proxy.onrender.com', gpModels: ['gemini-a'], gpBad: [], gpModel: '' }))`);
    route = () => ({ status: 200, body: textBody('ok') });
    calls.length = 0;
    await run(`gpGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`);
    check('8 old saved URL is replaced by the new default', calls[0].url.indexOf('https://nino-proxy-oregon.onrender.com/v1beta/models/gemini-a') === 0, calls[0].url);

    // 9) ค้นหาแจ้งผลทีละโมเดลให้หน้าจอ: เขียวที่มีอยู่แล้วแจ้งก่อน แล้วโมเดลใหม่ตามลำดับ
    run(`setCfg({ ...getCfg(), gpUrl: 'https://nino-proxy-oregon.onrender.com', gpModels: ['gemini-a'], gpBad: [] })`);
    route = (url) => {
        if (url.indexOf('/v1beta/models?key=tok') >= 0) return { status: 200, body: modelsBody };
        if (url.indexOf('gemini-b:generateContent') >= 0) return { status: 429, body: { error: { message: 'quota' } } };
        return { status: 200, body: textBody('ok') };
    };
    await run(`gpDiscover(null, (m, good) => { globalThis.__r = (globalThis.__r || []).concat([m + ':' + good]); })`);
    const evts = run(`(globalThis.__r || []).join(',')`);
    check('9 results are reported per model, green first then new', evts === 'gemini-a:true,gemini-b:false', evts);

    // 10) โควตาเต็ม (429) ไม่ย้ายโมเดลเป็นแดง แต่ข้ามไปตัวถัดไป
    run(`setCfg({ ...getCfg(), gpUrl: 'https://nino-proxy-oregon.onrender.com', gpModels: ['gemini-a', 'gemini-b'], gpBad: [], gpModel: '' })`);
    route = (url) => {
        if (url.indexOf('gemini-a:generateContent') >= 0) return { status: 429, body: { error: { message: 'quota' } } };
        return { status: 200, body: textBody('จาก b') };
    };
    const out10 = await run(`gpGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`);
    const cfg10 = JSON.parse(run(`JSON.stringify({ g: getCfg().gpModels, b: getCfg().gpBad })`));
    check('10 quota error falls back without moving the model to red', out10 === 'จาก b' && cfg10.g.join() === 'gemini-a,gemini-b' && cfg10.b.length === 0, out10 + ' / ' + JSON.stringify(cfg10));

    // 11) เปิดแอป: ทดสอบเฉพาะโมเดลแดง โมเดลใหม่และโมเดลเขียวไม่ถูกทดสอบ
    run(`setCfg({ ...getCfg(), gpUrl: 'https://nino-proxy-oregon.onrender.com', gpModels: ['gemini-a'], gpBad: ['gemini-b'] })`);
    route = (url) => {
        if (url.indexOf('/v1beta/models?key=tok') >= 0) return { status: 200, body: modelsBody };
        return { status: 200, body: textBody('ok') };
    };
    calls.length = 0;
    const r11 = await run(`gpDiscover(null, null, { onlyRed: true })`);
    const tested11 = calls.filter(c => c.url.indexOf(':generateContent') >= 0).map(c => c.url.match(/models\/([^:]+):/)[1]);
    check('11 app open retests only red models', tested11.join() === 'gemini-b' && r11.ok.join() === 'gemini-a,gemini-b', tested11.join() + ' / ' + JSON.stringify(r11));

    // 12) URL เก่าที่บันทึกไว้ถูกอ่านเป็น URL ใหม่
    run(`localStorage.setItem('nino-config-v3', JSON.stringify({ ...getCfg(), gpUrl: 'https://nino-claude-proxy.onrender.com' }))`);
    const mig = run(`getCfg().gpUrl`);
    check('12 dead saved proxy URL is read as the live one', mig === 'https://nino-proxy-oregon.onrender.com', mig);

    // 13) URL proxy ที่ไม่อยู่ใน allowlist ต้องถูกปฏิเสธก่อน fetch แม้ config เก่าถูกแก้จาก localStorage
    run(`localStorage.setItem('nino-config-v3', JSON.stringify({ ...getCfg(), gpUrl: 'https://attacker.example', gpModels: ['gemini-a'] }))`);
    calls.length = 0;
    let blockedUrl = '';
    try { await run(`gpGenerate({ systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'x' }] }] })`); }
    catch (e) { blockedUrl = String(e.message); }
    check('13 unapproved proxy host is blocked before any network request', /รายการปลอดภัย/.test(blockedUrl) && calls.length === 0, blockedUrl + ' / calls=' + calls.length);

    const failed = R.filter(x => x.startsWith('FAIL'));
    R.forEach(x => console.log(x));
    console.log('gemini-proxy: ' + (R.length - failed.length) + ' passed, ' + failed.length + ' failed');
    process.exit(failed.length ? 1 : 0);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
