// Browser regression for the Android Home character chat UI.
// The native LLM bridge is mocked; no model binary or network request is used.
const H = require('./harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(condition, name) {
  if (condition) pass++;
  else { fail++; console.log('  FAIL: ' + name); }
}

(async () => {
  const h = await H.start();
  const external = [];
  h.page.on('request', req => {
    if (!req.url().startsWith(h.base)) external.push(req.url());
  });

  await h.ctx.addInitScript(() => {
    const MODEL = 'native:qwen3-0.6b:q8_0';
    const state = { installed: false, loaded: false, calls: [] };
    window.__homeLlmMock = state;
    window.confirm = () => true;
    function snapshot() {
      return {
        model: MODEL,
        installed: state.installed,
        loaded: state.loaded,
        loadedModel: state.loaded ? MODEL : '',
        bytes: 639446688,
        libraryOk: true,
        models: [{ id: MODEL, installed: state.installed, bytes: 639446688 }]
      };
    }
    function done(id, operation, result) {
      setTimeout(() => window.ninoHomeLlmDone({ id, operation, result }), 10);
    }
    window.NinoHome = {
      listApps: () => '[]',
      sceneLog: () => {},
      llmStatus(id) {
        state.calls.push({ op: 'status' });
        setTimeout(() => window.ninoHomeLlmStatus({ id, result: { status: snapshot() } }), 10);
      },
      llmDownload(id, model) {
        state.calls.push({ op: 'download', model });
        setTimeout(() => {
          window.ninoHomeLlmProgress({ id, progress: 100 });
          state.installed = true;
          done(id, 'download', { status: snapshot() });
        }, 25);
      },
      llmLoad(id, model) {
        state.calls.push({ op: 'load', model });
        state.loaded = true;
        done(id, 'load', { loaded: true, status: snapshot() });
      },
      llmChat(id, model, messagesJson, maxTokens, temperature) {
        state.calls.push({ op: 'chat', model, messages: JSON.parse(messagesJson), maxTokens, temperature });
        setTimeout(() => {
          window.ninoHomeLlmChunk({ id, text: 'สวัสดีจากโมเดลในเครื่อง' });
          done(id, 'chat', { stats: [] });
        }, 25);
      },
      llmCancel(id) { state.calls.push({ op: 'cancel', id }); },
      llmUnload(id) { state.loaded = false; done(id, 'unload', { unloaded: true }); }
    };
  });

  try {
    await h.page.setViewportSize({ width: 360, height: 640 });
    await h.page.goto(h.base + '/android/app/src/main/assets/home/index.html', { waitUntil: 'load' });
    await h.page.waitForFunction(() => !!window.ninoHomeGrid && !!document.getElementById('home-chat-form'));
    await h.page.waitForFunction(() => /ยังไม่ได้ติดตั้งโมเดล/.test(document.getElementById('home-chat-status').textContent));

    ok(await h.page.locator('#hero').isVisible(), 'existing pixel character remains on Home');
    ok(await h.page.locator('#home-chat-bubble.show').isVisible(), 'character speech bubble appears');
    ok(await h.page.locator('#home-chat-input').isVisible(), 'Home composer is visible');
    ok(await h.page.locator('#home-chat-download').isVisible(), 'missing model exposes explicit download action');

    await h.page.click('#home-chat-download');
    await h.page.waitForFunction(() => document.getElementById('home-chat-download').hidden);
    ok(/ดาวน์โหลดและตรวจสอบไฟล์เรียบร้อยแล้ว/.test(await h.page.locator('#home-chat-status').textContent()), 'download completion refreshes model status');

    await h.page.fill('#home-chat-input', 'ทดสอบแชตหน้าโฮม');
    await h.page.press('#home-chat-input', 'Enter');
    await h.page.waitForFunction(() => document.getElementById('home-chat-bubble').textContent.includes('สวัสดีจากโมเดลในเครื่อง'));
    const calls = await h.page.evaluate(() => window.__homeLlmMock.calls);
    const chat = calls.find(x => x.op === 'chat');
    ok(calls.some(x => x.op === 'load'), 'installed model is loaded before first reply');
    ok(!!chat && chat.model === 'native:qwen3-0.6b:q8_0', 'Home calls the pinned native model');
    ok(!!chat && chat.messages.some(x => x.role === 'user' && x.content === 'ทดสอบแชตหน้าโฮม'), 'typed message reaches local model bridge');
    ok(!!chat && chat.maxTokens === 192, 'Home generation uses a bounded output budget');
    ok(external.length === 0, 'Home chat makes no external network requests');

    await h.page.focus('#home-chat-input');
    await h.page.setViewportSize({ width: 360, height: 360 });
    await sleep(100);
    const layout = await h.page.evaluate(() => {
      const box = document.getElementById('home-chat').getBoundingClientRect();
      return { bottom: box.bottom, height: window.innerHeight, doc: document.documentElement.scrollHeight };
    });
    ok(layout.bottom <= layout.height + 1 && layout.doc <= layout.height + 1, 'composer stays inside a resized small viewport');

    const errors = h.errors.filter(e => !/ResizeObserver/.test(e));
    ok(errors.length === 0, 'Home page has no uncaught JavaScript errors: ' + errors.slice(0, 2).join(' | '));
  } finally {
    await h.close();
  }

  console.log('Home offline chat: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.log('Home offline chat crashed: ' + (e && e.stack || e));
  process.exit(1);
});
