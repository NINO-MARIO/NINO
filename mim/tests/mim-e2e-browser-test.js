// MiM browser regression: local conversational LLM, real visible streaming, and keyboard suggestions.
// Checks that ordinary chat stays on the local LLM route and exposes generated output, not private reasoning.
const H = require('../../tools/test/harness.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

(async () => {
  console.log('== มิ้ม: เดินตามผู้ใช้จริงในเบราว์เซอร์');
  const h = await H.start();
  const P = h.page;
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.click('#mode-mim');
  await sleep(600);
  const webUnitButton = P.locator('#mim-brain-toggle');
  ok(await webUnitButton.count() === 1, 'มีปุ่มเปิด Web Unit ในหน้ามิ้ม');
  await webUnitButton.click();
  await P.waitForFunction(() => {
    const panel = document.getElementById('mim-brain-panel');
    return !!panel && !panel.hidden && panel.querySelectorAll('.mim-brain-card').length >= 1;
  }, null, { timeout: 2500 });
  const webUnitInfo = await P.evaluate(() => {
    const panel = document.getElementById('mim-brain-panel');
    const snap = window.NINO && window.NINO.WebUnit && window.NINO.WebUnit.snapshot();
    return {
      visible: !!panel && !panel.hidden,
      brains: panel ? [...panel.querySelectorAll('.mim-brain-card-title')].map(x => x.textContent) : [],
      readOnly: !!(snap && snap.guarantees && snap.guarantees.readOnly),
      noNetwork: !!(snap && snap.guarantees && !snap.guarantees.networkAccessed),
      noMemoryRead: !!(snap && snap.guarantees && !snap.guarantees.personalMemoryRead),
      route: panel ? panel.querySelector('.mim-brain-runtime').textContent : ''
    };
  });
  ok(webUnitInfo.visible && webUnitInfo.brains.includes('fly.ranker') &&
    webUnitInfo.brains.includes('thai.primary') && webUnitInfo.brains.includes('keyboard.suggest'),
    'Web Unit แสดงทะเบียน Fly, Thai Primary และ Keyboard Brain จาก Registry จริง');
  ok(webUnitInfo.readOnly && webUnitInfo.noNetwork && webUnitInfo.noMemoryRead &&
    webUnitInfo.route.includes('ChatNode → Thinker'),
    'Web Unit เป็นแผงอ่านอย่างเดียว ไม่ใช้เครือข่ายหรืออ่าน MiM memory และแสดงเส้นทางแชตหลักตามจริง');
  await P.click('#mim-brain-close');
  ok(await P.locator('#mim-brain-panel').evaluate(node => node.hidden), 'ปิด Web Unit แล้วกลับสู่หน้าสนทนาได้');
  const cloudInfo = await P.evaluate(() => {
    const cloud = document.getElementById('mim-cloud');
    return {
      exists: !!cloud,
      vector: !!(cloud && cloud.querySelector('svg .mim-cloud-body')),
      eyes: !!(cloud && cloud.querySelectorAll('.mim-cloud-eye').length === 2),
      palette: cloud && cloud.getAttribute('data-palette')
    };
  });
  ok(cloudInfo.exists && cloudInfo.vector && cloudInfo.eyes, 'มิ้มใช้ตัวละครก้อนเมฆ SVG ที่วาดจากโค้ด มีดวงตาแยกชิ้น');
  const pixelInfo = await P.evaluate(() => ({
    layer: !!document.querySelector('#mim-cloud .mim-cloud-pixels'),
    pattern: !!document.querySelector('#mim-cloud #mim-pixel-grid rect'),
    magnetic: window.NINO_MIM.setCloudMood('happy') && document.getElementById('mim-cloud').getAttribute('data-magnetic')
  }));
  ok(pixelInfo.layer && pixelInfo.pattern && pixelInfo.magnetic === 'true', 'พื้นผิวพิกเซลเป็นกริดคมชัดและแรงแม่เหล็กเริ่มดึงรูปทรงกลับเมื่อเปลี่ยนอารมณ์');
  await P.waitForFunction(() => {
    const cloud = document.getElementById('mim-cloud');
    return cloud &&
      cloud.getAttribute('data-magnetic') === 'false' &&
      cloud.getAttribute('data-magnet-motion') === 'false';
  }, null, { timeout: 5000 });
  ok(true, 'แรงแม่เหล็กและการเคลื่อนที่กลับสู่สถานะสมดุลหลังการเปลี่ยนอารมณ์');
  await P.waitForFunction(() => {
    const cloud = document.getElementById('mim-cloud');
    return cloud &&
      !!cloud.getAttribute('data-magnet-target') &&
      cloud.getAttribute('data-magnet-motion') === 'true';
  }, null, { timeout: 5200 });
  const autonomousMagnet = await P.evaluate(() => {
    const cloud = document.getElementById('mim-cloud');
    const state = window.NINO_MIM.getCloudState();
    const x = parseFloat(cloud.style.left);
    const y = parseFloat(cloud.style.top);
    const match = /^c(\d+)-r(\d+)$/.exec(state.magneticTarget || '');
    return {
      target: state.magneticTarget,
      moving: cloud.getAttribute('data-magnet-motion') === 'true',
      grid: state.gridColumns === 11 && state.gridRows === 20 && state.gridPointCount === 220,
      indexMatches: !!match && Number(match[1]) === state.gridColumn && Number(match[2]) === state.gridRow,
      screenBounded: Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= window.innerWidth && y >= 0 && y <= window.innerHeight,
      invisible: cloud.getAttribute('data-magnet-grid') === 'true' && !document.querySelector('[data-mim-grid-point]')
    };
  });
  ok(autonomousMagnet.target && autonomousMagnet.moving && autonomousMagnet.grid &&
    autonomousMagnet.indexMatches && autonomousMagnet.screenBounded && autonomousMagnet.invisible,
    'YES/NO เลือก 1 ใน 220 จุดล่องหนบนกริด 11 x 20 และพาเมฆไปยังพิกัดในหน้าจอ');
  const gateInfo = await P.evaluate(() => {
    const before = window.NINO_MIM.getCloudState();
    const currentReject = window.NINO_MIM.evaluateCloudMagnetTarget(before.magneticTarget);
    let proposal = null;
    for (let index = 0; index < 220; index += 1) {
      const name = 'c' + (index % 11) + '-r' + Math.floor(index / 11);
      if (window.NINO_MIM.evaluateCloudMagnetTarget(name).decision === 'YES') {
        proposal = name;
        break;
      }
    }
    const moved = !!proposal && window.NINO_MIM.moveCloudByMagnet(proposal);
    const after = window.NINO_MIM.getCloudState();
    return {
      currentReject,
      proposal,
      moved,
      previousReject: window.NINO_MIM.evaluateCloudMagnetTarget(before.magneticTarget),
      currentAfterReject: window.NINO_MIM.evaluateCloudMagnetTarget(after.magneticTarget),
      unknownReject: window.NINO_MIM.evaluateCloudMagnetTarget('not-a-grid-point')
    };
  });
  ok(gateInfo.currentReject.decision === 'NO' && gateInfo.currentReject.reason === 'current-target',
    'YES/NO ปฏิเสธเป้าหมายปัจจุบันพร้อมเหตุผลที่ตรวจสอบได้');
  ok(gateInfo.moved && gateInfo.proposal && gateInfo.previousReject.decision === 'NO' &&
    gateInfo.previousReject.reason === 'previous-target' &&
    gateInfo.currentAfterReject.reason === 'current-target' &&
    gateInfo.unknownReject.reason === 'unknown-target',
    'YES/NO รับเป้าหมายที่ถูกต้อง และปฏิเสธเป้าหมายซ้ำ/ชื่อที่ไม่มีอยู่พร้อมเหตุผล');
  await P.waitForFunction(() => document.getElementById('mim-cloud').getAttribute('data-magnet-motion') === 'false', null, { timeout: 2200 });
  const settled = await P.evaluate(() => {
    const cloud = document.getElementById('mim-cloud');
    return !!cloud.getAttribute('data-magnet-target') &&
      cloud.getAttribute('data-magnet-grid') === 'true' &&
      cloud.getAttribute('data-magnet-motion') === 'false' &&
      !!cloud.style.left && !!cloud.style.top;
  });
  ok(settled, 'มิ้มพักนุ่ม ๆ ที่จุดหมาย ไม่ดีดกลับกลางทุกครั้ง');
  const gridState = await P.evaluate(() => window.NINO_MIM.getCloudState());
  ok(gridState.gridColumns === 11 && gridState.gridRows === 20 && gridState.gridPointCount === 220,
    'กริดล่องหนมี 11 คอลัมน์ 20 แถว รวม 220 จุด');
  const gridCoverage = await P.evaluate(() => {
    const accepted = new Set();
    for (let pass = 0; pass < 3 && accepted.size < 220; pass += 1) {
      for (let index = 0; index < 220; index += 1) {
        if (accepted.has(index)) continue;
        const column = index % 11;
        const row = Math.floor(index / 11);
        if (window.NINO_MIM.moveCloudByMagnet('c' + column + '-r' + row)) accepted.add(index);
      }
    }
    const current = window.NINO_MIM.getCloudState();
    return { accepted: accepted.size, pointCount: current.gridPointCount, target: current.magneticTarget };
  });
  ok(gridCoverage.accepted === 220 && gridCoverage.pointCount === 220 && !!gridCoverage.target,
    'YES/NO สามารถเลือกตำแหน่งครบทั้ง 220 จุด โดยไม่เลือกจุดปัจจุบัน/ก่อนหน้าซ้ำทันที');
  const originalViewport = await P.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  await P.setViewportSize({ width: 320, height: 640 });
  await sleep(80);
  const resizedGrid = await P.evaluate(() => {
    const cloud = document.getElementById('mim-cloud');
    return {
      x: parseFloat(cloud.style.left),
      y: parseFloat(cloud.style.top),
      bounded: parseFloat(cloud.style.left) >= 0 && parseFloat(cloud.style.left) <= window.innerWidth &&
        parseFloat(cloud.style.top) >= 0 && parseFloat(cloud.style.top) <= window.innerHeight
    };
  });
  ok(resizedGrid.bounded, 'พิกัดจุดหมายถูกคำนวณใหม่เมื่อเปลี่ยนขนาด viewport');
  await P.setViewportSize(originalViewport);
  await P.waitForFunction(() => document.getElementById('mim-cloud').getAttribute('data-magnet-motion') === 'false', null, { timeout: 2200 });
  const clickSurface = await P.evaluate(() => {
    const cloud = document.getElementById('mim-cloud');
    return {
      cloudRole: cloud && cloud.getAttribute('role'),
      cloudTabIndex: cloud && cloud.getAttribute('tabindex'),
      invisibleGridHitboxes: document.querySelectorAll('[data-mim-grid-point]').length
    };
  });
  ok(clickSurface.cloudRole === 'img' && clickSurface.cloudTabIndex === null &&
    clickSurface.invisibleGridHitboxes === 0,
    'เมฆเป็นภาพตกแต่ง ไม่ใช่ปุ่ม และกริดไม่มี hitbox ให้ Agent หรือผู้ใช้เผลอกด');
  const appearanceButton = P.getByRole('button', { name: 'รูปลักษณ์', exact: true });
  ok(await appearanceButton.count() === 1,
    'ปุ่มเปิดแผงรูปลักษณ์มี accessible name ที่ไม่กำกวม');
  await appearanceButton.click();
  const mintButton = P.getByRole('button', { name: 'สีมิ้นต์', exact: true });
  ok(await mintButton.count() === 1,
    'หลังเปิดแผงแล้ว Agent ค้นพบปุ่มสีที่มองเห็นได้ด้วย accessible name');
  await mintButton.click();
  const paletteInfo = await P.evaluate(() => ({
    palette: document.getElementById('mim-cloud').getAttribute('data-palette'),
    pressed: document.querySelector('[data-mim-palette="mint"]').getAttribute('aria-pressed'),
    saved: localStorage.getItem('nino_mim_appearance_v1'),
    fill: document.getElementById('mim-cloud').style.getPropertyValue('--mim-cloud-fill')
  }));
  ok(paletteInfo.palette === 'mint' && paletteInfo.pressed === 'true' && paletteInfo.saved === 'mint' && paletteInfo.fill === '#DDFBF1',
    'ปรับสีเมฆแบบเรียลไทม์และจำค่ารูปลักษณ์ที่เลือกได้: ' + JSON.stringify(paletteInfo));
  const boundedStyle = await P.evaluate(() => {
    const before = document.getElementById('mim-cloud').style.getPropertyValue('--mim-cloud-fill');
    const rejected = window.NINO_MIM.setAppearance('url(javascript:alert(1))');
    return { rejected, unchanged: before === document.getElementById('mim-cloud').style.getPropertyValue('--mim-cloud-fill') };
  });
  ok(boundedStyle.rejected === false && boundedStyle.unchanged, 'ระบบรูปลักษณ์ปฏิเสธค่าสีที่ไม่อยู่ใน allowlist');
  const agentControl = await P.evaluate(() => {
    const api = window.NINO_MIM.agent;
    const initial = api.inspect();
    const unsupported = api.evaluate({ type: 'shell', value: 'echo unsafe' });
    const extraField = api.evaluate({ type: 'set-mood', value: 'happy', command: 'echo unsafe' });
    const appearance = api.perform({ type: 'set-appearance', value: 'lilac' });
    const mood = api.perform({ type: 'set-mood', value: 'thinking' });
    let target = null;
    for (let index = 0; index < 220; index += 1) {
      const candidate = 'c' + (index % 11) + '-r' + Math.floor(index / 11);
      if (api.evaluate({ type: 'move-cloud', value: candidate }).decision === 'YES') {
        target = candidate;
        break;
      }
    }
    const movement = target ? api.perform({ type: 'move-cloud', value: target }) : null;
    const currentReject = target ? api.evaluate({ type: 'move-cloud', value: target }) : null;
    return {
      initial,
      unsupported,
      extraField,
      appearance,
      mood,
      movement,
      currentReject,
      palette: document.getElementById('mim-cloud').getAttribute('data-palette'),
      moodValue: document.getElementById('mim-cloud').getAttribute('data-mood')
    };
  });
  ok(agentControl.initial.open && agentControl.initial.cloudVisible &&
    agentControl.initial.capabilities.includes('mim.cloud.move') &&
    agentControl.initial.excluded.includes('shell') &&
    agentControl.initial.excluded.includes('filesystem') &&
    agentControl.initial.excluded.includes('network'),
    'Agent inspect เปิดเผยเฉพาะสถานะตัวละครและขอบเขตสิทธิ์ โดยไม่มี shell/filesystem/network');
  ok(agentControl.unsupported.decision === 'NO' && agentControl.unsupported.reason === 'unsupported-action' &&
    agentControl.extraField.decision === 'NO' && agentControl.extraField.reason === 'invalid-action-shape',
    'Agent ปฏิเสธคำสั่งนอก allowlist และ payload ที่แอบเพิ่ม field');
  ok(agentControl.appearance.completed && agentControl.palette === 'lilac' &&
    agentControl.mood.completed && agentControl.moodValue === 'thinking',
    'Agent ควบคุมสีและสีหน้าผ่านคำสั่งแบบ allowlist พร้อมตรวจ postcondition');
  ok(agentControl.movement && agentControl.movement.completed &&
    agentControl.currentReject.decision === 'NO' &&
    agentControl.currentReject.reason === 'current-target',
    'Agent เคลื่อนเมฆได้เฉพาะเป้าหมายที่ YES และปฏิเสธเป้าหมายปัจจุบันซ้ำ');

  const mood = await P.evaluate(() => window.NINO_MIM.setCloudMood('thinking') && document.getElementById('mim-cloud').getAttribute('data-mood'));
  ok(mood === 'thinking', 'มิ้มเปลี่ยนสีหน้าเป็นโหมดกำลังคิดได้');
  const blink = await P.evaluate(() => window.NINO_MIM.blink() && document.getElementById('mim-cloud').getAttribute('data-blink'));
  ok(blink === 'true', 'มิ้มสั่งกะพริบตาเองได้');
  await P.waitForFunction(() => document.getElementById('mim-cloud').getAttribute('data-blink') === 'false', null, { timeout: 1500 });
  await P.waitForFunction(() => document.getElementById('mim-cloud').getAttribute('data-blink') === 'true', null, { timeout: 6500 });
  ok(true, 'ตัวจับเวลากะพริบตาอัตโนมัติทำงานเอง');
  await P.evaluate(() => window.NINO_MIM.setCloudMood('idle'));
  await P.click('#mim-look-toggle');
  await P.click('#mim-enable');
  await sleep(800);
  await P.evaluate(() => {
    const model = { id: 'gemma3_270m', name: 'Test Gemma', bytes: 1, repo: 'test/model', license: 'test-only' };
    window.__llmVisibleFrames = [];
    window.__llmVisibleObserver = new MutationObserver(() => {
      const node = document.querySelector('#mim-msgs .mim-live-llm-text');
      if (node) window.__llmVisibleFrames.push(node.textContent || '');
    });
    window.__llmVisibleObserver.observe(document.getElementById('mim-msgs'), { childList: true, subtree: true, characterData: true });
    window.NINOLocalLLM = {
      MODELS: [model],
      MODEL: model,
      enabled: () => true,
      canAutoLoadFor: () => true,
      isReady: () => true,
      ensureReady: () => Promise.resolve(true),
      generate: async ({ contents, onStreamEvent }) => {
        const last = contents[contents.length - 1];
        const prompt = last && last.parts && last.parts[0] ? last.parts[0].text : '';
        const answer = 'MiM local test answer: ' + prompt;
        const requestId = 'browser-mim-' + Date.now();
        const emit = (seq, type, payload) => onStreamEvent({ requestId, seq, type, payload });
        emit(1, 'answer.start', { source: 'local-wllama', mode: 'provisional' });
        emit(2, 'answer.chunk', { text: 'MiM local ' });
        await new Promise(resolve => setTimeout(resolve, 220));
        emit(3, 'answer.chunk', { text: 'test answer: ' });
        await new Promise(resolve => setTimeout(resolve, 220));
        emit(4, 'answer.chunk', { text: prompt });
        await new Promise(resolve => setTimeout(resolve, 120));
        emit(5, 'answer.replace', { text: answer, reason: 'validated-final' });
        emit(6, 'answer.complete', { finishReason: 'stop' });
        return answer;
      }
    };
  });
  const send = async text => { await P.fill('#mim-input', text); await P.click('#mim-send'); };
  const awaitAnswer = async prompt => {
    await send(prompt);
    await P.waitForFunction(() => {
      const live = document.querySelector('#mim-msgs .mim-live-llm-text');
      return !!live && live.textContent.includes('MiM local');
    }, null, { timeout: 2500 });
    const partial = await P.locator('#mim-msgs .mim-live-llm-text').textContent();
    ok(partial.includes('MiM local'), 'ข้อความจากโมเดลเริ่มปรากฏใน DOM ก่อนจบคำตอบ');
    await P.waitForFunction(expected => [...document.querySelectorAll('#mim-msgs .mim-bub-nino')]
      .some(node => node.textContent.includes('MiM local test answer: ' + expected)), prompt, { timeout: 3500 });
    return P.locator('#mim-msgs .mim-bub-nino').last().textContent();
  };
  const firstPrompt = 'ทดสอบเส้นทางสนทนา LLM';
  const firstReply = await awaitAnswer(firstPrompt);
  ok(firstReply.includes('MiM local test answer: ' + firstPrompt),
    'แชตทั่วไปใช้คำตอบจาก local conversational LLM');
  const unknownPrompt = 'คำถามที่ไม่มีอยู่ในคลังความรู้ xyz';
  const unknownReply = await awaitAnswer(unknownPrompt);
  ok(unknownReply.includes('MiM local test answer: ' + unknownPrompt),
    'คำถามที่ไม่อยู่ในคลังยังคงใช้เส้นทาง LLM ไม่ย้อนกลับไปใช้ teach/knowledge chat');
  const streamInfo = await P.evaluate(() => {
    if (window.__llmVisibleObserver) window.__llmVisibleObserver.disconnect();
    const frames = (window.__llmVisibleFrames || []).filter(Boolean);
    return {
      distinctVisibleFrames: new Set(frames).size,
      liveLeft: document.querySelectorAll('#mim-msgs .mim-live').length,
      privateTraceNodes: document.querySelectorAll('#mim-msgs .mim-live-steps li, #mim-msgs .mim-live-draft').length,
      answer: [...document.querySelectorAll('#mim-msgs .mim-bub-nino')].map(node => node.textContent).join(' ')
    };
  });
  ok(streamInfo.distinctVisibleFrames >= 2,
    'ข้อความสตรีมจริงเปลี่ยนใน DOM หลายช่วงก่อนจบ: ' + JSON.stringify(streamInfo));
  ok(streamInfo.liveLeft === 0, 'กล่องสตรีมถูกปิดเมื่อคำตอบเสร็จ');
  ok(streamInfo.privateTraceNodes === 0 && !streamInfo.answer.includes('<think>'),
    'UI ไม่แสดง private chain-of-thought หรือร่องรอยภายใน');
  await P.fill('#mim-input', 'กระทั้ง ');
  await sleep(400);
  const strip = await P.evaluate(() => document.getElementById('mim-suggest-text').textContent);
  ok(strip === 'สะกดเป็น: กระทั่ง', 'แถบเสนอแก้คำผิด: ' + strip);
  // พิมพ์ต่อ: ข้อเสนอเก่าต้องซ่อนทันที (ไม่ให้กดรับข้อความที่ไม่ตรงแล้ว)
  await P.evaluate(() => { const i = document.getElementById('mim-input'); i.value = 'กระทั้ง ก'; i.dispatchEvent(new Event('input')); });
  const hiddenNow = await P.evaluate(() => document.getElementById('mim-suggest').hidden);
  ok(hiddenNow === true, 'พิมพ์ต่อ ซ่อนข้อเสนอเดิมทันที');
  await P.fill('#mim-input', 'เปิด ');
  await sleep(400);
  const hidden = await P.evaluate(() => document.getElementById('mim-suggest').hidden);
  const stripReal = await P.evaluate(() => document.getElementById('mim-suggest-text').textContent);
  ok(hidden || !/สะกดเป็น/.test(stripReal), 'คำจริง เปิด ไม่ถูกเสนอให้แก้');

  ok(h.errors.length === 0, 'ไม่มีข้อผิดพลาดของหน้า: ' + h.errors.slice(0, 2).join(' | '));
  await h.close();
  console.log('');
  console.log('passed ' + pass + ', failed ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + e.message); process.exit(1); });
