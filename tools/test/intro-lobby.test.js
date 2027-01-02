/* หน้าล็อบบี้ (index.html) → หน้าแชท (chat.html): 1) เข้า→คลิปตามลำดับ→หน้าแชทพร้อมแสง 2) กดข้าม
   3) ลดการเคลื่อนไหว → ไปหน้าแชทเลย ไม่แสดงแสง 4) คลิปเสียหาย → ไปหน้าแชทต่อได้ ไม่ค้าง
   รัน: node tools/test/intro-lobby.test.js */
'use strict';
const assert = require('assert');
const { start } = require('./harness');
const sceneCore = require('../../game-foundry/scene-core.js');
const scenePreview = require('../../game-foundry/scene-preview.js');

const clipName = (u) => String(u).split('/').pop();
const dedupe = (a) => a.filter((x, i) => i === 0 || x !== a[i - 1]);

async function openLobby(h) {
  await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
  await h.page.waitForSelector('#nl-enter', { state: 'visible', timeout: 20000 });
}


function gfScene(extra) {
  return Object.assign({schemaVersion:1,projectId:'foundry-demo',sceneId:'main',revision:7,name:'Isometric Test',seed:42,settings:{upAxis:'Y',background:'#101522'},nodes:[]},extra||{});
}
function gfMesh(id,geometry,extra) {
  return Object.assign({id,name:id,kind:'mesh',transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]},geometry:geometry,material:{color:'#79a8c7',opacity:1}},extra||{});
}
function testGameFoundryRenderer() {
  const primitives=[
    gfMesh('box',{type:'box',width:1,height:1,depth:1}),
    gfMesh('sphere',{type:'sphere',radius:0.5},{transform:{position:[2,0,0],rotation:[0,0,0],scale:[1,1,1]}}),
    gfMesh('cylinder',{type:'cylinder',radius:0.5,height:1,segments:8},{transform:{position:[4,0,0],rotation:[0,0,0],scale:[1,1,1]}}),
    gfMesh('cone',{type:'cone',bottomRadius:0.5,topRadius:0,height:1,segments:8},{transform:{position:[6,0,0],rotation:[0,0,0],scale:[1,1,1]}}),
    gfMesh('plane',{type:'plane',width:2,depth:2},{transform:{position:[8,0,0],rotation:[0,0,0],scale:[1,1,1]}}),
    gfMesh('torus',{type:'torus',majorRadius:0.75,minorRadius:0.25,segments:8},{transform:{position:[10,0,0],rotation:[0,0,0],scale:[1,1,1]}})
  ];
  const sample=gfScene({nodes:primitives});
  assert.strictEqual(sceneCore.validateScene(sample).ok,true,'primitive fixture must satisfy Scene v1');
  const a=scenePreview.renderSvg(sample), b=scenePreview.renderSvg(sample);
  assert.strictEqual(a.ok,true,'all v1 primitives render');
  assert.strictEqual(a.svg,b.svg,'same scene revision renders deterministically');
  assert.ok(a.svg.startsWith('<svg') && a.svg.includes('xmlns="http://www.w3.org/2000/svg"'),'preview is a standalone SVG document');
  assert.ok(a.svg.includes('<polygon') && a.svg.includes('<ellipse') && a.svg.includes('<path'),'box, round primitives and torus have vector geometry');
  assert.strictEqual(a.sceneRevision,7,'preview reports its exact scene revision');
  assert.strictEqual(a.nodeCount,6,'preview reports source node count');
  assert.ok(a.renderedNodeCount>=6,'every supported primitive has a visible preview');
  assert.strictEqual(scenePreview.renderSvg(gfScene({settings:{upAxis:'Z'},nodes:[gfMesh('z-up',{type:'cylinder',radius:0.5,height:1})]})).ok,true,'Z-up scenes render without swapping vertical geometry');

  const hostile=gfScene({name:'<script>alert(1)</script>',nodes:[gfMesh('hostile',{type:'box',width:1,height:1,depth:1},{name:'"><img src=x onerror=1>'})]});
  const safe=scenePreview.renderSvg(hostile);
  assert.strictEqual(safe.ok,true,'hostile labels remain valid data');
  assert.ok(safe.svg.includes('&lt;script&gt;') && safe.svg.includes('&lt;img'),'XML text is escaped');
  const svgTags = (safe.svg.match(/<[^>]*>/g) || []).join(' ');
  assert.ok(!/<(?:script|foreignObject|img)\\b|\\s(?:href|onerror|onload)=|url\\s*\\(/i.test(svgTags),'renderer emits no executable or external SVG elements/attributes');
  assert.ok(!/<(?:script|foreignObject|img)\b|\s(?:href|onerror|onload)=|url\s*\(/i.test(svgTags),'renderer emits no executable or external SVG elements/attributes');
  assert.strictEqual(scenePreview.renderSvg(gfScene({schemaVersion:2})).ok,false,'unknown schema versions fail closed');
  assert.strictEqual(scenePreview.renderSvg(gfScene(),{width:120}).ok,false,'viewport below the supported minimum is rejected');
  const empty=scenePreview.renderSvg(gfScene());
  assert.strictEqual(empty.ok,true,'empty scenes show a safe empty-state preview');
  assert.ok(empty.svg.includes('Empty scene'),'empty state is visible');

  const graph=gfScene({nodes:[
    {id:'parent',name:'Parent',kind:'group',transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}},
    gfMesh('child',{type:'box',width:1,height:1,depth:2},{parentId:'parent',transform:{position:[1,0,0],rotation:[0,0,0],scale:[1,1,1]}}),
    gfMesh('anchor',{type:'box',width:0.5,height:0.5,depth:0.5},{transform:{position:[-2,0,0],rotation:[0,0,0],scale:[1,1,1]}})
  ]});
  const origin=scenePreview.renderSvg(graph).svg;
  graph.nodes[0].transform.position[0]=3;
  assert.notStrictEqual(scenePreview.renderSvg(graph).svg,origin,'parent transform changes the child world pose');
  graph.nodes[0].transform.position[0]=0;
  graph.nodes[1].transform.rotation[1]=Math.PI/2;
  assert.notStrictEqual(scenePreview.renderSvg(graph).svg,origin,'XYZ Euler rotation is applied in radians');

  const tooMany=gfScene({nodes:Array.from({length:513},(_,i)=>({id:'n'+i,name:'n'+i,kind:'group',transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}}))});
  assert.strictEqual(scenePreview.renderSvg(tooMany).ok,false,'scene node budget is enforced before rendering');
  console.log('ผ่าน: Game Foundry deterministic isometric renderer contract');
}
testGameFoundryRenderer();

(async () => {
  // 1) เส้นทางปกติ
  let h = await start({ intro: true });
  try {
    const srcs = [];
    const live = [];
    await h.page.exposeFunction('__clipReport', (src, isLive) => live.push([src, isLive]));
    await h.page.addInitScript(() => {
      document.addEventListener('playing', (e) => {
        if (e.target && e.target.id === 'nl-video' && window.__clipReport) {
          const v = e.target;
          setTimeout(() => window.__clipReport(String(v.currentSrc).split('/').pop(), v.classList.contains('nl-live')), 0);
        }
      }, true);
    });
    h.page.on('request', (r) => { if (/intro-.*\.mp4$/.test(r.url())) srcs.push(clipName(r.url())); });
    await openLobby(h);
    const canMp4 = await h.page.evaluate(() => !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
    await h.page.click('#nl-enter');
    await h.page.waitForURL(/chat\.html\?reveal=1/, { timeout: 45000 });
    await h.page.waitForFunction(() => {
      const n = document.getElementById('nino');
      return !!n && n.classList.contains('nino-reveal');
    }, null, { timeout: 8000 });
    assert.strictEqual(h.page.url().includes('chat.html'), true, 'ต้องไปหน้าแชท');
    if (canMp4) {
      assert.deepStrictEqual(dedupe(srcs), ['intro-first.mp4', 'intro-second.mp4'], 'ลำดับคลิปต้องเป็น first แล้ว second');
      assert.deepStrictEqual(live.map((x) => x[0]), ['intro-first.mp4', 'intro-second.mp4'], 'ทุกคลิปต้องเล่นจริงตามลำดับ');
      assert.ok(live.every((x) => x[1] === true), 'ทุกคลิปต้องโชว์เฉพาะตอน playing (nl-live)');
    }
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 1) ล็อบบี้→คลิป→หน้าแชทพร้อมแสง: คลิป=' + JSON.stringify(dedupe(srcs)) + ' · เบราว์เซอร์นี้เล่น mp4 ได้=' + canMp4);
  } finally { await h.close(); }

  // 2) กดข้าม
  h = await start({ intro: true });
  try {
    await openLobby(h);
    await h.page.click('#nl-enter');
    await h.page.waitForSelector('#nl-skip', { state: 'visible', timeout: 10000 });
    await h.page.click('#nl-skip');
    await h.page.waitForURL(/chat\.html/, { timeout: 5000 });
    assert.deepStrictEqual(h.errors, [], 'pageerror: ' + h.errors.slice(0, 3).join(' | '));
    console.log('ผ่าน 2) กดข้ามแล้วไปหน้าแชททันที');
  } finally { await h.close(); }

  // 3) ผู้ใช้ตั้งลดการเคลื่อนไหว
  h = await start({ intro: true });
  try {
    await h.page.emulateMedia({ reducedMotion: 'reduce' });
    await h.page.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await h.page.waitForURL(/chat\.html$/, { timeout: 15000 });
    assert.strictEqual(/reveal=1/.test(h.page.url()), false, 'ลดการเคลื่อนไหวต้องไม่มีแสง');
    console.log('ผ่าน 3) ลดการเคลื่อนไหว: ไปหน้าแชทเลย ไม่มีแสง');
  } finally { await h.close(); }

  // 4) คลิปเสียหาย
  h = await start({ intro: true });
  try {
    await h.page.route('**/intro-first.mp4', (r) => r.abort());
    await openLobby(h);
    await h.page.click('#nl-enter');
    await h.page.waitForURL(/chat\.html/, { timeout: 20000 });
    console.log('ผ่าน 4) คลิปเสียหาย: ไปหน้าแชทต่อได้ ไม่ค้าง');
  } finally { await h.close(); }


  // 5) Game Foundry: lobby launcher → offline preview → safe edits → back.
  {
    const h = await start({ intro: true });
    const P = h.page;
    const external = [];
    P.on('request', r => { if (!r.url().startsWith(h.base)) external.push(r.url()); });
    await P.setViewportSize({ width: 390, height: 844 });
    await P.goto(h.base + '/', { waitUntil: 'load', timeout: 60000 });
    await P.waitForSelector('#nl-foundry', { state: 'visible', timeout: 15000 });
    await P.click('#nl-foundry');
    await P.waitForURL(/index\.html\?game-foundry=1/);
    await P.waitForSelector('#gf-preview-app', { state: 'visible', timeout: 15000 });
    await P.waitForFunction(() => {
      const img=document.getElementById('gf-preview-image');
      return !!img && img.src.indexOf('blob:')===0 && img.naturalWidth>0;
    }, null, { timeout: 10000 });
    const layout = await P.evaluate(() => ({
      title: document.querySelector('#gf-preview-app h1')?.textContent,
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
      revision: document.getElementById('gf-revision')?.textContent,
      source: !!document.getElementById('gf-source'),
      preview: !!document.getElementById('gf-preview-image')
    }));
    assert.strictEqual(layout.title,'Game Foundry','preview screen has its own clear title');
    assert.ok(layout.width<=layout.viewport,'preview fits a 390 px phone without horizontal scrolling');
    assert.ok(/1/.test(layout.revision),'preview revision indicator is present');
    assert.ok(layout.source && layout.preview,'JSON editor and preview are visible');
    const svg = await P.evaluate(async () => await (await fetch(document.getElementById('gf-preview-image').src)).text());
    assert.ok(svg.includes('<svg') && svg.includes('<polygon'),'sample scene is rendered to an offline SVG Blob');
    await P.fill('#gf-source', JSON.stringify(gfScene({name:'<script>safe</script>',nodes:[gfMesh('safe',{type:'box',width:1,height:1,depth:1})]})));
    await P.click('#gf-render');
    await P.waitForFunction(() => document.getElementById('gf-status').textContent.includes('revision'));
    const edited = await P.evaluate(async () => await (await fetch(document.getElementById('gf-preview-image').src)).text());
    assert.ok(edited.includes('&lt;script&gt;') && !edited.includes('<script>'),'edited scene text is never injected as markup');
    await P.fill('#gf-source','{broken');
    await P.click('#gf-render');
    await P.waitForFunction(() => /JSON/i.test(document.getElementById('gf-status').textContent));
    assert.ok(await P.evaluate(() => document.getElementById('gf-preview-image').src.indexOf('blob:')===0),'invalid JSON keeps the last valid preview instead of crashing');
    const sw = await P.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { available: false, active: false };
      // The browser harness injects a native bridge mock, which intentionally suppresses boot.js SW registration.
      window.NinoNative = null;
      const registration = await navigator.serviceWorker.register('./service-worker.js');
      await navigator.serviceWorker.ready;
      return { available: true, active: !!registration.active };
    });
    assert.strictEqual(sw.available,true,'offline preview requires the existing service worker');
    assert.strictEqual(sw.active,true,'service worker installs for the app entrypoint');
    await P.reload({ waitUntil: 'load' });
    await P.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 10000 });
    await h.ctx.setOffline(true);
    try {
      await P.goto(h.base + '/index.html?game-foundry=1&offline-probe=1', { waitUntil: 'load', timeout: 20000 });
      await P.waitForSelector('#gf-preview-app', { state: 'visible', timeout: 10000 });
      const offline = await P.evaluate(() => ({
        query: location.search,
        image: !!document.getElementById('gf-preview-image') && document.getElementById('gf-preview-image').naturalWidth > 0
      }));
      assert.ok(offline.query.includes('offline-probe=1') && offline.image,'query-routed Game Foundry screen loads from the offline index cache');
    } finally { await h.ctx.setOffline(false); }
    assert.deepStrictEqual(external,[],'preview performs no external requests');
    await P.click('#gf-back');
    await P.waitForURL(/\/$/);
    await P.waitForSelector('#nl-enter');
    assert.deepStrictEqual(h.errors,[],'preview navigation has no page errors');
    await h.close();
    console.log('ผ่าน 5) Game Foundry: launcher, offline SVG preview, safe edit and return');
  }

  console.log('ผ่านทั้งหมด: หน้าล็อบบี้และ Game Foundry preview');
})().catch((e) => { console.error('ไม่ผ่าน:', e.message); process.exit(1); });
