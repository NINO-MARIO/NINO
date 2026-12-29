// โมเดลในแอป Android (llama.cpp บนเครื่อง) ผ่าน ninoNative bridge 5 ในเบราว์เซอร์จริง (ตัวจำลองแอปใน native-mock.js)
// ตรวจ: เว็บเดิมไม่มีโมเดลในแอป, แอปที่รองรับ llm มีโมเดลในแอปเป็นค่าเริ่มต้น, ดาวน์โหลดแล้วโหลดเข้า llama.cpp,
// ตอบและส่งข้อความเป็นชิ้น, ส่งชื่อโมเดลที่ปักไว้ทุกครั้ง, ลบแล้วปิดโมเดล, ดาวน์โหลดผิดพลาดแสดงเป็นข้อความไทย
// ห้องเรียนขอคำตอบยาว (longOut 1536 โทเคน) เฉพาะเมื่อโมเดลในแอปพร้อมและไม่มีคีย์ API; ข้อความเกินเพดานต้องแจ้ง error ไม่ตัดเงียบ
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const FLOOR = 14;
const NATIVE_ID = 'native_qwen25_05b_q4km';

(async () => {
  console.log('== โมเดลในแอป Android (llama.cpp บนเครื่อง) ผ่าน ninoNative bridge 5');

  // 1) เว็บเดิม (แอปที่รองรับ bridge 2): ไม่มีโมเดลในแอป ค่าเริ่มต้นยังเป็น Gemma
  {
    const h = await H.start();
    const P = h.page;
    await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
    await sleep(1500);
    ok(await P.evaluate(() => NINOLocalLLM.status().models.length === 3), 'bridge 2 (web): three web models, no native model');
    ok(await P.evaluate(() => !NINOLocalLLM.MODELS.some(m => m.backend === 'native')), 'bridge 2 (web): native model not listed');
    ok(await P.evaluate(() => NINOLocalLLM.MODEL.id === 'gemma3_270m_iq3xxs'), 'bridge 2 (web): default stays Gemma');
    ok(await P.evaluate(() => !(window.ninoNative && window.ninoNative.llm)), 'bridge 2: llm flag not set');
    await h.close();
  }

  // 2) แอปที่รองรับ llm (bridge 5)
  const h = await H.start();
  await h.ctx.addInitScript(() => { window.__mockLLM = true; });
  const P = h.page;
  await P.goto(h.base + '/chat.html', { waitUntil: 'load' });
  await sleep(1500);
  ok(await P.evaluate(() => window.ninoNative && window.ninoNative.llm === true), 'bridge 5: llm flag set after info');
  ok(await P.evaluate((id) => NINOLocalLLM.status().models[0].id === id, NATIVE_ID), 'bridge 5: native model listed first');
  ok(await P.evaluate((id) => NINOLocalLLM.MODEL.id === id, NATIVE_ID), 'bridge 5: app default is the native model');
  ok(await P.evaluate(() => NINOLocalLLM.status().state === 'off'), 'bridge 5: starts off');
  ok(await P.evaluate(() => NINOLocalLLM.MODEL.repo === 'Qwen/Qwen2.5-0.5B-Instruct-GGUF' && NINOLocalLLM.MODEL.bytes === 491400032), 'native model repo and size match the Android pin');

  // โหลด: ดาวน์โหลดแล้วโหลดเข้า llama.cpp
  await P.evaluate(() => NINOLocalLLM.load().catch(() => 0));
  const st = await P.evaluate(() => NINOLocalLLM.status());
  ok(st.state === 'ready', 'load ends ready: ' + st.state + ' ' + st.error);
  const ops = await P.evaluate(() => (window.__llmCalls || []).map(c => c.op));
  const ops2 = ops.filter(o => o !== 'llm.status'); // llm.status คือการถามรุ่นของ APK ก่อนโหลด
  ok(ops2.slice(0, 2).join() === 'llm.download,llm.load', 'download then load: ' + ops.join());
  ok(ops2.slice(2).every(o => o === 'llm.chat'), 'only the hub warm-up (llm.chat) follows the load');
  ok(await P.evaluate((id) => (window.__llmCalls || []).every(c => c.model === id), NATIVE_ID), 'every llm call names the pinned model');

  // ตอบ: ข้อความจากชิ้นสตรีมรวมกัน และส่ง system + user พร้อม maxTokens
  const reply = await P.evaluate(() => NINOLocalLLM.generate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'สวัสดี' }] }], maxTokens: 100 }).then(t => 'ok:' + t, e => 'err:' + e.message));
  ok(reply === 'ok:ตอบจากแอป', 'generate joins streamed chunks: ' + reply);
  const chat = await P.evaluate(() => (window.__llmCalls || []).filter(c => c.op === 'llm.chat' && c.maxTokens === 100));
  ok(chat.length === 1 && chat[0].messages === 2, 'chat sends system + user with maxTokens: ' + JSON.stringify(chat));

  // Opt-in provisional stream: request-scoped events, private think block filtered, validated final replaces preview.
  const streamed = await P.evaluate(async () => {
    window.__llmReply = '<think>PRIVATE_INTERNAL_TEXT</think>```js\nconst answer = 1;\n```';
    const events = [];
    const result = await NINOLocalLLM.generate({
      systemInstruction: 'ระบบ',
      contents: [{ role: 'user', parts: [{ text: 'ทดสอบสตรีม' }] }],
      onStreamEvent: event => events.push(event)
    });
    return { result, events };
  });
  const eventTypes = streamed.events.map(e => e.type);
  ok(eventTypes[0] === 'answer.start' && eventTypes[eventTypes.length - 1] === 'answer.complete',
    'opt-in native stream has one start and one terminal completion: ' + eventTypes.join(','));
  ok(streamed.events.every((e, i) => e.seq === i + 1 && e.requestId === streamed.events[0].requestId),
    'stream events have stable request ID and contiguous sequence numbers');
  const preview = streamed.events.filter(e => e.type === 'answer.chunk').map(e => e.payload.text).join('');
  ok(preview.length > 0 && !/PRIVATE_INTERNAL_TEXT|<think>|<\/think>/.test(preview),
    'provisional chunks never expose private think blocks');
  const replacement = streamed.events.find(e => e.type === 'answer.replace');
  ok(replacement && replacement.payload.text === streamed.result && replacement.payload.reason === 'validated-final',
    'validated canonical answer explicitly replaces provisional preview');
  ok(eventTypes.filter(t => t === 'answer.complete').length === 1,
    'validated stream closes exactly once');

  // Provider seam: geminiGenerate forwards opt-in events to the ready local native model.
  const providerStream = await P.evaluate(async () => {
    const L = window.NINOLocalLLM, oldConfig = localStorage.getItem('nino-config-v3');
    const oldGetCfg = window.getCfg, oldEnabled = L.enabled, oldReady = L.isReady, oldGenerate = L.generate;
    let stubCalled = false, callbackPresent = false;
    try {
      localStorage.setItem('nino-config-v3', JSON.stringify({ apiKey: '', provider: 'gemini' }));
      window.getCfg = () => ({ apiKey: '', provider: 'gemini' });
      L.enabled = () => true;
      L.isReady = () => true;
      L.generate = async options => {
        stubCalled = true;
        callbackPresent = typeof options.onStreamEvent === 'function';
        const id = 'provider-seam';
        const events = [
          { requestId: id, seq: 1, type: 'answer.start', payload: { source: 'local-native', mode: 'provisional' } },
          { requestId: id, seq: 2, type: 'answer.chunk', payload: { text: 'คำตอบ' } },
          { requestId: id, seq: 3, type: 'answer.replace', payload: { text: 'คำตอบจาก Native', reason: 'validated-final' } },
          { requestId: id, seq: 4, type: 'answer.complete', payload: { finishReason: 'stop' } }
        ];
        events.forEach(event => options.onStreamEvent && options.onStreamEvent(event));
        if (options.onChunk) options.onChunk('คำตอบจาก Native');
        return 'คำตอบจาก Native';
      };
      const events = [], chunks = [];
      const result = await geminiGenerate({
        systemInstruction: 'ระบบ',
        contents: [{ role: 'user', parts: [{ text: 'ทดสอบ provider seam' }] }],
        localOk: true,
        onChunk: value => chunks.push(value),
        onStreamEvent: event => events.push(event)
      });
      return { result, events, chunks, stubCalled, callbackPresent, cfg: window.getCfg() };
    } finally {
      window.getCfg = oldGetCfg;
      L.enabled = oldEnabled;
      L.isReady = oldReady;
      L.generate = oldGenerate;
      if (oldConfig === null) localStorage.removeItem('nino-config-v3');
      else localStorage.setItem('nino-config-v3', oldConfig);
    }
  });
  ok(providerStream.events[0] && providerStream.events[0].type === 'answer.start' &&
    providerStream.events.some(e => e.type === 'answer.complete'),
    'geminiGenerate forwards opt-in native stream events: ' + JSON.stringify({ stubCalled: providerStream.stubCalled, callbackPresent: providerStream.callbackPresent, cfg: providerStream.cfg, eventTypes: providerStream.events.map(e => e.type) }));
  ok(providerStream.result === 'คำตอบจาก Native' &&
    providerStream.chunks.length === 1 && providerStream.chunks[0] === providerStream.result,
    'provider preserves the legacy one-shot onChunk result alongside native events');

  // Hub seam: the outer LLM Hub wrapper and runModel must preserve the opt-in event callback.
  const hubStream = await P.evaluate(async () => {
    const L = window.NINOLocalLLM, oldRoute = ninoLLMHub.route();
    const oldEnabled = L.enabled, oldReady = L.isReady, oldGenerate = L.generate;
    try {
      L.enabled = () => true;
      L.isReady = () => true;
      ninoLLMHub.setRoute('model');
      let callbackPresent = false, request = null;
      L.generate = async options => {
        request = options;
        callbackPresent = typeof options.onStreamEvent === 'function';
        const id = 'hub-seam';
        [
          { requestId: id, seq: 1, type: 'answer.start', payload: { source: 'local-native', mode: 'provisional' } },
          { requestId: id, seq: 2, type: 'answer.chunk', payload: { text: 'Hub ' } },
          { requestId: id, seq: 3, type: 'answer.replace', payload: { text: 'Hub ผ่าน', reason: 'validated-final' } },
          { requestId: id, seq: 4, type: 'answer.complete', payload: { finishReason: 'stop' } }
        ].forEach(event => options.onStreamEvent && options.onStreamEvent(event));
        if (options.onChunk) options.onChunk('Hub ผ่าน');
        return 'Hub ผ่าน';
      };
      const events = [], chunks = [];
      const result = await geminiGenerate({
        systemInstruction: 'ระบบ',
        contents: [{ role: 'user', parts: [{ text: 'ทดสอบ Hub seam' }] }],
        temperature: 0.7,
        onChunk: value => chunks.push(value),
        onStreamEvent: event => events.push(event)
      });
      return { result, events, chunks, callbackPresent, requestHasCallback: typeof request.onStreamEvent === 'function' };
    } finally {
      ninoLLMHub.setRoute(oldRoute);
      L.enabled = oldEnabled;
      L.isReady = oldReady;
      L.generate = oldGenerate;
    }
  });
  ok(hubStream.callbackPresent && hubStream.requestHasCallback &&
    hubStream.events[0] && hubStream.events[0].type === 'answer.start' &&
    hubStream.events.some(e => e.type === 'answer.complete'),
    'LLM Hub wrapper and runModel preserve opt-in native stream events: ' + JSON.stringify({ callbackPresent: hubStream.callbackPresent, requestHasCallback: hubStream.requestHasCallback, eventTypes: hubStream.events.map(e => e.type) }));
  ok(hubStream.result === 'Hub ผ่าน' && hubStream.chunks.length === 1 && hubStream.chunks[0] === hubStream.result,
    'LLM Hub preserves legacy one-shot onChunk alongside native stream events');

  // Failed code validation must close as error and never commit a final answer.
  const rejected = await P.evaluate(async () => {
    window.__llmReply = '```js\nconst broken = ;\n```';
    const events = [];
    const result = await NINOLocalLLM.generate({
      systemInstruction: 'ระบบ',
      contents: [{ role: 'user', parts: [{ text: 'ทดสอบผลไม่ผ่าน' }] }],
      onStreamEvent: event => events.push(event)
    }).then(() => 'unexpected-success', e => e.message);
    return { result, events };
  });
  ok(rejected.events.some(e => e.type === 'answer.chunk'), 'invalid output may appear only as provisional preview');
  ok(rejected.events.some(e => e.type === 'answer.error') && !rejected.events.some(e => e.type === 'answer.complete'),
    'failed validation discards preview with one error and never commits');
  ok(/ไม่ผ่านการตรวจ/.test(rejected.result), 'validation failure still rejects the legacy Promise');

  // Cancellation closes the same request stream once and never emits a commit.
  const cancelled = await P.evaluate(async () => {
    window.__llmReply = '```js\\nconst delayed = 42;\\n```';
    window.__llmDelay = 80;
    const events = [];
    const controller = new AbortController();
    const pending = NINOLocalLLM.generate({
      systemInstruction: 'ระบบ',
      contents: [{ role: 'user', parts: [{ text: 'ยกเลิกสตรีม' }] }],
      signal: controller.signal,
      onStreamEvent: event => events.push(event)
    }).then(() => 'unexpected-success', e => e.name);
    setTimeout(() => controller.abort(), 20);
    const result = await pending;
    window.__llmDelay = 0;
    return { result, events };
  });
  const cancelledTypes = cancelled.events.map(e => e.type);
  ok(cancelled.result === 'AbortError' && cancelledTypes.includes('answer.cancelled'),
    'abort reaches native request and closes the preview as cancelled');
  ok(!cancelledTypes.includes('answer.complete') && !cancelledTypes.includes('answer.replace') &&
    cancelledTypes.filter(t => t === 'answer.cancelled').length === 1,
    'cancelled stream never commits and emits exactly one terminal cancellation');

  // ลบ: ปิดโมเดลในแอปด้วย llm.unload
  await P.evaluate(() => NINOLocalLLM.forget());
  ok(await P.evaluate(() => (window.__llmCalls || []).some(c => c.op === 'llm.unload')), 'forget unloads the native model');
  ok(await P.evaluate(() => NINOLocalLLM.status().state === 'off'), 'after forget: off');

  // ดาวน์โหลดผิดพลาด: ข้อความไทยที่อ่านรู้เรื่อง
  await P.evaluate(() => { window.__llmFail = 'CHECKSUM'; });
  await P.evaluate(() => NINOLocalLLM.load().catch(() => 0));
  const err = await P.evaluate(() => NINOLocalLLM.status());
  ok(err.state === 'error' && err.error.indexOf('ไม่ตรงกับค่าตรวจสอบ') >= 0, 'checksum failure shows Thai text: ' + err.error);
  ok(await P.evaluate(() => sessionStorage.getItem('nino.llm.loading') === null), 'failed load clears the loading marker');

  // 3) ห้องเรียน (ninoResearch.llm) บนโมเดลในแอป: ก่อนพร้อมคงข้อความเดิม, พร้อมแล้วขอ 1536 โทเคน, เกินเพดานแจ้ง error
  {
    const h3 = await H.start();
    await h3.ctx.addInitScript(() => { window.__mockLLM = true; });
    const Q = h3.page;
    await Q.goto(h3.base + '/chat.html', { waitUntil: 'load' });
    await sleep(1500);
    const before = await Q.evaluate(() => window.ninoResearch.llm('ระบบ', 'ค้นหา').then(t => 'ok:' + t, e => 'err:' + e.message));
    ok(before.indexOf('err:') === 0 && before.indexOf('ยังไม่ได้ตั้งค่า API Key') >= 0, 'classroom before native is ready keeps the old error: ' + before);
    await Q.evaluate(() => NINOLocalLLM.load().catch(() => 0));
    ok(await Q.evaluate(() => NINOLocalLLM.isReady()), 'native model ready for the classroom test');
    const out = await Q.evaluate(() => window.ninoResearch.llm('ระบบ', 'ค้นหา').then(t => 'ok:' + t, e => 'err:' + e.message));
    ok(out === 'ok:ตอบจากแอป', 'classroom reply comes from the native model: ' + out);
    const longCalls = await Q.evaluate(() => (window.__llmCalls || []).filter(c => c.op === 'llm.chat' && c.maxTokens === 1536).length);
    ok(longCalls === 1, 'classroom asks for 1536 output tokens (longOut): ' + longCalls);
    const tooLong = await Q.evaluate(() => window.ninoResearch.llm('ระบบ', 'ก'.repeat(9000)).then(t => 'ok', e => 'err:' + e.message));
    ok(tooLong.indexOf('ข้อความยาวเกินบริบท') >= 0, 'over-long classroom prompt fails loudly, not silently cut: ' + tooLong);
    await Q.evaluate(() => NINOLocalLLM.generate({ systemInstruction: 'ระบบ', contents: [{ role: 'user', parts: [{ text: 'สวัสดี' }] }], maxTokens: 9999 }).catch(() => 0));
    const plain = await Q.evaluate(() => (window.__llmCalls || []).filter(c => c.op === 'llm.chat' && c.maxTokens === 512).length);
    ok(plain >= 1, 'normal chat is still capped at 512 tokens');
    await h3.close();
  }

  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed (ต้องผ่านอย่างน้อย ' + FLOOR + ')');
  process.exit(fail || pass < FLOOR ? 1 : 0);
})().catch(e => { console.log('  FAIL: crashed: ' + e.message); process.exit(1); });
