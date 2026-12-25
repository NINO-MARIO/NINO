// มิ้ม | เทสต์เบราว์เซอร์แบบผู้ใช้จริง: เปิดมิ้ม สอน ถามคำถามที่พิมพ์ผิด และแถบคำแนะนำ
// ตรวจ: คำตอบหลังสอนถูก, คำถามที่พิมพ์ผิดได้คำตอบถูกพร้อมหมายเหตุการแก้, แถบเสนอสะกดคำผิด, ไม่มีข้อผิดพลาดของหน้า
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
  await P.waitForFunction(() => document.getElementById('mim-cloud').getAttribute('data-magnetic') === 'false', null, { timeout: 1200 });
  ok(true, 'แรงแม่เหล็กคืนรูปทรงพิกเซลสู่ตำแหน่งสมดุลหลังการเปลี่ยนอารมณ์');
  await P.waitForFunction(() => !!document.getElementById('mim-cloud').getAttribute('data-magnet-target'), null, { timeout: 5200 });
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
  const send = async (t, wait = 1500) => { await P.fill('#mim-input', t); await P.click('#mim-send'); await sleep(wait); };
  const lastBubble = () => P.evaluate(() => {
    const kids = [...document.querySelectorAll('#mim-msgs > *')];
    const b = kids[kids.length - 1];
    return b ? b.innerText.replace(/\s+/g, ' ').trim() : '';
  });
  await send('ช่วยคำนวณ 12 × 3 เท่าไหร่', 500);
  const mathBubble = await lastBubble();
  ok(mathBubble.includes('36') && mathBubble.includes('Math Brain'), 'แชตเรียก Math Brain จริงและแสดงผลคำนวณจากสมองเฉพาะทาง');
  await send('ข่าวนี้จริงไหม', 300);
  const evidenceBubble = await lastBubble();
  ok(evidenceBubble.includes('ต้องมีหลักฐานประกอบ') && evidenceBubble.includes('ยังไม่สรุป'), 'แชตใช้ evidence gate และไม่สร้าง YES/NO เมื่อไม่มีหลักฐาน');
  await send('สอน มิ้มคืออะไร | มิ้มคือผู้ช่วยตอบคำถามที่ทำงานในเครื่องของคุณค่ะ', 1800);
  ok((await lastBubble()).includes('มิ้มคือผู้ช่วยตอบคำถามที่ทำงานในเครื่องของคุณค่ะ'), 'หลังสอนมิ้มตอบคำที่สอนได้');
  await send('มิ้มคืออะรไร', 1800);
  const typoAns = await lastBubble();
  ok(typoAns.includes('มิ้มคือผู้ช่วยตอบคำถามที่ทำงานในเครื่องของคุณค่ะ'), 'คำถามที่พิมพ์ผิดได้คำตอบที่สอนไว้');
  ok(typoAns.includes('แก้คำพิมพ์: อะรไร → อะไร'), 'มีหมายเหตุการแก้คำพิมพ์ในข้อความ');
  // ขั้นคิดแสดงทีละขั้นระหว่างเอนจินคิดจริง: จำนวนขั้นในกล่องกำลังคิดต้องเปลี่ยนหลายครั้งก่อนคำตอบมา
  await P.evaluate(() => {
    window.__liveSeen = new Set();
    window.__liveObs = new MutationObserver(() => { window.__liveSeen.add(document.querySelectorAll('#mim-msgs .mim-live-steps li').length); });
    window.__liveObs.observe(document.getElementById('mim-msgs'), { childList: true, subtree: true });
  });
  await send('มิ้มคืออะไร', 1500);
  const liveSeen = await P.evaluate(() => { window.__liveObs.disconnect(); return [...window.__liveSeen].filter(n => n > 0); });
  ok(liveSeen.length >= 2, 'ขั้นคิดปรากฏทีละขั้นระหว่างคิด (จำนวนที่เห็น ' + JSON.stringify(liveSeen) + ')');
  // คำตอบพิมพ์แบบสตรีมในฟองเดียวกัน: มีหน่วยอักขระ ข้อความเต็มอยู่ใน DOM และจบแล้วไม่มีตัวชี้กระพริบค้าง
  const streamInfo = await P.evaluate(() => {
    const kids = [...document.querySelectorAll('#mim-msgs > *')];
    const b = kids[kids.length - 1];
    const tx = b && b.querySelector('.mim-bub-text');
    const steps = b && b.querySelector('.mim-steps');
    return {
      toks: tx ? tx.querySelectorAll('.mim-tok').length : -1,
      full: tx ? tx.textContent.includes('มิ้มคือผู้ช่วยตอบคำถามที่ทำงานในเครื่องของคุณค่ะ') : false,
      // ข้อความต้องอยู่เหนือขั้นตอนคิดและ LOG ไม่ใช่อยู่ใต้
      aboveSteps: !steps || !!(tx && (tx.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING)),
    };
  });
  ok(streamInfo.toks > 0 && streamInfo.full, 'คำตอบมีหน่วยสตรีมและข้อความเต็มใน DOM: ' + JSON.stringify(streamInfo));
  ok(streamInfo.aboveSteps, 'ข้อความคำตอบอยู่เหนือขั้นตอนคิดและ LOG');
  // กล่องกำลังคิดต้องถูกแทนที่ด้วยคำตอบเมื่อจบ ไม่ค้างบนหน้าจอ
  const liveLeft = await P.evaluate(() => document.querySelectorAll('#mim-msgs .mim-live').length);
  ok(liveLeft === 0, 'กล่องกำลังคิดถูกแทนที่เมื่อคำตอบมาถึง: ' + liveLeft);
  await sleep(2800);
  const stillStreaming = await P.evaluate(() => document.querySelectorAll('#mim-msgs .mim-streaming').length);
  ok(stillStreaming === 0, 'การพิมพ์สตรีมจบแล้วไม่ค้าง: ' + stillStreaming);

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
