// มิ้ม | ทดสอบปุ่มตอบถูก/ไม่ถูกในเบราว์เซอร์จริง (ต้องใช้ playwright เหมือนชุดทดสอบอื่นของ NINO)
// ตรวจ: สอนคำถามแล้วถาม คำตอบจากความรู้มีปุ่มตอบถูก/ไม่ถูก, คำตอบจากการสอนของคำถามที่ตอบไม่ได้ไม่มีปุ่ม,
// กดแล้วปุ่มทั้งคู่ถูกล็อกและเปลี่ยนเป็นบันทึกแล้ว, ไม่มีข้อผิดพลาดของหน้า
// รัน: node mim/tests/feedback-ui-test.js
const H = require('../../tools/test/harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== มิ้ม ปุ่มตอบถูก/ไม่ถูกในหน้าจริง');
  const h = await H.start();
  const P = h.page;
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.click('#mode-mim');
  await sleep(300);

  // Browser smoke test: the real chat runtime must expose the adapter-first registry.
  const registry = await P.evaluate(() => {
    const r = window.NINO && window.NINO.BrainRegistry;
    const d = r && r.get('thai.primary');
    const k = r && r.get('keyboard.suggest');
    return {
      present: !!r,
      size: r ? r.size : 0,
      adapter: d ? { id: d.id, privacy: d.privacy, capabilities: d.capabilities } : null,
      keyboard: k ? { id: k.id, privacy: k.privacy, capabilities: k.capabilities } : null
    };
  });
  ok(registry.present, 'Brain Registry is present in the opened MiM runtime');
  ok(registry.size >= 2, 'the two explicitly registered adapters remain available alongside other specialists: ' + JSON.stringify(registry));
  ok(registry.adapter && registry.adapter.id === 'thai.primary' &&
    registry.adapter.privacy === 'local-only' &&
    registry.adapter.capabilities.indexOf('thai.primary.answer') >= 0,
    'Thai Primary adapter metadata and local-only boundary are present: ' + JSON.stringify(registry));
  ok(registry.keyboard && registry.keyboard.id === 'keyboard.suggest' &&
    registry.keyboard.privacy === 'local-only' &&
    registry.keyboard.capabilities.indexOf('keyboard.suggest') >= 0,
    'Keyboard suggestion adapter metadata and local-only boundary are present: ' + JSON.stringify(registry));

  // Exercise the adapter through the public Registry API in the actual chat page.
  const adapterResults = await P.evaluate(async () => {
    const r = window.NINO && window.NINO.BrainRegistry;
    if (!r) return null;
    const invoke = (requestId, text) => r.invoke('thai.primary', {
      requestId,
      task: 'thai.primary.answer',
      input: { text },
      contextRefs: [],
      policy: { network: 'local-only' }
    });
    const known = await invoke('browser-known-thai-primary', 'ก คืออะไร');
    const unknown = await invoke('browser-unknown-thai-primary', 'คำถามที่ไม่มีในตารางแน่นอน');
    const keyboard = await r.invoke('keyboard.suggest', {
      requestId: 'browser-keyboard-empty',
      task: 'keyboard.suggest',
      input: { text: '' },
      contextRefs: [],
      policy: { network: 'local-only' }
    });
    const punctuation = await r.invoke('keyboard.suggest', {
      requestId: 'browser-keyboard-punctuation',
      task: 'keyboard.suggest',
      input: { text: 'ภาษาไทย , ' },
      contextRefs: [],
      policy: { network: 'local-only' }
    });
    return {
      known: { status: known.status, value: known.value, evidence: known.evidence },
      unknown: { status: unknown.status, value: unknown.value },
      keyboard: { status: keyboard.status, value: keyboard.value },
      punctuation: { status: punctuation.status, value: punctuation.value }
    };
  });
  ok(adapterResults && adapterResults.known.status === 'ok' &&
    adapterResults.known.value && adapterResults.known.value.id === 'primary' &&
    typeof adapterResults.known.value.text === 'string' &&
    adapterResults.known.evidence.some(e => e.sourceId === 'mim/data/thai-primary.js'),
    'known Thai question returns grounded Registry answer and evidence: ' + JSON.stringify(adapterResults && adapterResults.known));
  ok(adapterResults && adapterResults.unknown.status === 'abstain' &&
    adapterResults.unknown.value === null,
    'unsupported Thai question safely abstains instead of guessing: ' + JSON.stringify(adapterResults && adapterResults.unknown));
  ok(adapterResults && adapterResults.keyboard.status === 'abstain' &&
    adapterResults.keyboard.value === null,
    'empty keyboard input safely abstains through the public Registry API: ' + JSON.stringify(adapterResults && adapterResults.keyboard));
  ok(adapterResults && adapterResults.punctuation.status === 'abstain' &&
    adapterResults.punctuation.value === null,
    'punctuation-only trailing context safely abstains through the public Registry API: ' + JSON.stringify(adapterResults && adapterResults.punctuation));

  // The ordinary MiM chat route is now the local conversational LLM, not the legacy teach/lexicon path.
  await P.evaluate(() => {
    const model = { id: 'gemma3_270m', name: 'Test Gemma', bytes: 1, repo: 'test/model', license: 'test-only' };
    window.NINOLocalLLM = {
      MODELS: [model],
      MODEL: model,
      enabled: () => true,
      canAutoLoadFor: () => true,
      isReady: () => true,
      ensureReady: () => Promise.resolve(true),
      generate: ({ contents }) => {
        const last = contents[contents.length - 1];
        const prompt = last && last.parts && last.parts[0] ? last.parts[0].text : '';
        return Promise.resolve('MiM local test answer: ' + prompt);
      }
    };
  });

  const send = async (t) => {
    await P.fill('#mim-input', t);
    await P.click('#mim-send');
    await P.waitForFunction((expected) => {
      const bubbles = Array.from(document.querySelectorAll('#mim-msgs .mim-bub-nino'));
      const last = bubbles[bubbles.length - 1];
      return !!last && last.textContent.includes('MiM local test answer: ' + expected);
    }, t, { timeout: 2500 });
  };

  const knownPrompt = 'ทดสอบเส้นทางสนทนา LLM';
  await send(knownPrompt);
  const knownReply = await P.locator('#mim-msgs .mim-bub-nino').last().textContent();
  ok(knownReply.includes('MiM local test answer: ' + knownPrompt),
    'ordinary MiM chat is generated by the local conversational LLM: ' + knownReply);
  ok(!knownReply.includes('จำคำตอบนี้') && !knownReply.includes('ตอบถูก') && !knownReply.includes('ไม่ถูก'),
    'ordinary LLM chat does not silently expose the legacy teach/knowledge feedback controls');

  const unknownPrompt = 'คำถามที่ไม่มีอยู่ในคลังความรู้ xyz';
  await send(unknownPrompt);
  const unknownReply = await P.locator('#mim-msgs .mim-bub-nino').last().textContent();
  ok(unknownReply.includes('MiM local test answer: ' + unknownPrompt),
    'unknown questions remain on the LLM route instead of falling back to the legacy knowledge table');

  ok(h.errors.length === 0, 'no page errors: ' + h.errors.join(' | '));
  await h.close();
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  FAIL: crashed: ' + e.message); process.exit(1); });
