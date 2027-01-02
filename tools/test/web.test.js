/* Pure-function tests for the web layer (no browser needed). Run: node tools/test/web.test.js */
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
function eq(a, b, n) { const s = JSON.stringify(a) === JSON.stringify(b); if (!s) console.log('    expected', JSON.stringify(b), 'got', JSON.stringify(a)); ok(s, n); }

(function gameFoundrySceneCoreTests() {
  console.log('== Game Foundry Scene Core v1');
  const core = require('../../game-foundry/scene-core.js');
  function scene(extra) { return Object.assign({schemaVersion:1,projectId:'foundry-demo',sceneId:'main',revision:1,name:'Untitled Scene',seed:42,nodes:[]},extra||{}); }
  function node(id,extra) { return Object.assign({id:id,name:id,kind:'group',transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}},extra||{}); }
  function apply(store,revision,key,operations) { return store.applyPatch({expectedRevision:revision,idempotencyKey:key,operations:operations}); }

  ok(core.validateScene(scene()).ok,'empty v1 scene is valid');
  ok(!core.validateScene(scene({schemaVersion:2})).ok,'unknown schema version is rejected');
  ok(!core.validateScene(scene({projectId:'../escape'})).ok,'project IDs are bounded');
  ok(!core.validateScene(scene({nodes:[node('a',{transform:{position:[0,NaN,0]}})]})).ok,'non-finite transforms are rejected');
  ok(!core.validateScene(scene({nodes:[node('a',{transform:{position:[0,0]}})]})).ok,'malformed vectors are rejected');
  ok(!core.validateScene(scene({nodes:[node('a',{kind:'mesh'})]})).ok,'mesh requires geometry');
  ok(!core.validateScene(scene({nodes:[node('a',{kind:'camera'})]})).ok,'camera requires settings');
  ok(!core.validateScene(scene({nodes:[node('a',{kind:'light'})]})).ok,'light requires settings');
  ok(!core.validateScene(scene({nodes:[node('a'),node('a')]})).ok,'duplicate IDs are rejected');
  ok(core.validateScene(scene({nodes:[node('a',{parentId:'missing'})]})).errors.some(x=>x.code==='PARENT_NOT_FOUND'),'missing parent is rejected');
  ok(core.validateScene(scene({nodes:[node('a',{parentId:'b'}),node('b',{parentId:'a'})]})).errors.some(x=>x.code==='HIERARCHY_CYCLE'),'parent cycles are rejected');
  ok(!core.validateScene(scene({nodes:[node('a',{kind:'mesh',geometry:{type:'box',width:10001}})]})).ok,'geometry bounds are enforced');
  ok(core.validateScene(scene({nodes:[node('a',{kind:'camera',camera:{near:10,far:1}})]})).errors.some(x=>x.code==='CAMERA_RANGE'),'camera clipping range is coherent');

  const many=[];for(let i=0;i<513;i++)many.push(node('n'+i));
  ok(core.validateScene(scene({nodes:many})).errors.some(x=>x.code==='NODE_LIMIT'),'scene node budget is enforced');
  ok(!core.validateScene(scene({animations:[{id:'walk',targetNodeId:'missing',property:'position',keyframes:[{time:0,value:[0,0,0]}]}]})).ok,'animation target must exist');
  ok(core.validateScene(scene({nodes:[node('a'),node('b')],joints:[{id:'j',kind:'fixed',parentNodeId:'a',childNodeId:'b',minimum:4,maximum:2}]})).errors.some(x=>x.code==='JOINT_RANGE'),'joint range is ordered');

  const store=core.createStore(scene());
  const addParts=[{type:'node.add',node:node('root')},{type:'node.add',node:node('cube',{kind:'mesh',parentId:'root',geometry:{type:'box',width:1,height:1,depth:1},material:{color:'#aabbcc'}})}];
  const first=apply(store,1,'add-parts-1',addParts);
  ok(first.ok&&first.revision===2&&first.snapshot.nodes.length===2,'multi-operation patch commits atomically');
  ok(apply(store,1,'add-parts-1',addParts).replayed,'identical request is idempotently replayed');
  eq(apply(store,1,'add-parts-1',[{type:'scene.update',changes:{name:'different'}}]).code,'IDEMPOTENCY_CONFLICT','same key cannot authorize a different patch');
  eq(apply(store,1,'stale-1',[{type:'scene.update',changes:{name:'stale'}}]).code,'REVISION_CONFLICT','stale revision is rejected');

  const before=store.getSnapshot();
  const rejected=apply(store,2,'atomic-fail',[{type:'node.add',node:node('temporary')},{type:'node.reparent',id:'temporary',parentId:'not-there'}]);
  ok(!rejected.ok&&store.getRevision()===2,'invalid patch is rejected without advancing revision');
  eq(store.getSnapshot(),before,'rejected patch leaves no partial changes');
  eq(apply(store,2,'rename-cube',[{type:'node.update',id:'cube',changes:{name:'Blue Cube'}}]).revision,3,'valid patch advances revision');
  eq(store.undo(3).revision,4,'undo revision remains monotonic');
  eq(store.getSnapshot().nodes[1].name,'cube','undo restores prior content');
  eq(store.redo(4).revision,5,'redo revision remains monotonic');
  eq(store.getSnapshot().nodes[1].name,'Blue Cube','redo restores edited content');
  const detached=store.getSnapshot();detached.nodes[0].name='outside mutation';
  eq(store.getSnapshot().nodes[0].name,'root','snapshots are defensive copies');
  eq(apply(store,5,'empty-update',[{type:'node.update',id:'cube',changes:{}}]).code,'PATCH_REJECTED','empty changes are rejected');
  eq(apply(store,5,'remove-root',[{type:'node.remove',id:'root'}]).code,'PATCH_REJECTED','parent with children cannot be removed');
  ok(apply(store,5,'remove-cube',[{type:'node.remove',id:'cube'}]).ok,'leaf node can be removed');
  ok(apply(store,6,'remove-root-now',[{type:'node.remove',id:'root'}]).ok,'parent can be removed after its child');

  const cyclic=core.createStore(scene({nodes:[node('a'),node('b',{parentId:'a'})]}));
  eq(apply(cyclic,1,'cycle',[{type:'node.reparent',id:'a',parentId:'b'}]).code,'VALIDATION_FAILED','reparent cannot create a cycle');
  eq(cyclic.getRevision(),1,'cycle rejection leaves revision unchanged');
  ok(apply(cyclic,1,'detach',[{type:'node.reparent',id:'b',parentId:null}]).ok,'reparent to root is supported');

  const linked=core.createStore(scene({nodes:[node('a'),node('b')]}));
  ok(apply(linked,1,'add-animation',[{type:'animation.add',animation:{id:'walk',targetNodeId:'a',property:'position',interpolation:'linear',keyframes:[{time:0,value:[0,0,0]},{time:1,value:[1,0,0]}]}}]).ok,'valid animation can be added');
  ok(apply(linked,2,'add-joint',[{type:'joint.add',joint:{id:'joint-1',kind:'fixed',parentNodeId:'a',childNodeId:'b',axis:[0,1,0]}}]).ok,'valid joint can be added');
  eq(apply(linked,3,'remove-linked-node',[{type:'node.remove',id:'a'}]).code,'PATCH_REJECTED','referenced nodes cannot be removed');
  ok(apply(linked,3,'remove-links',[{type:'animation.remove',id:'walk'},{type:'joint.remove',id:'joint-1'},{type:'node.remove',id:'a'}]).ok,'dependencies can be removed before their node atomically');

  const bounded=core.createStore(scene()),tooMany=[];
  for(let i=0;i<65;i++)tooMany.push({type:'node.add',node:node('x'+i)});
  eq(apply(bounded,1,'too-many',tooMany).code,'INVALID_REQUEST','operation count is bounded');
  const unsafe=JSON.parse('{"expectedRevision":1,"idempotencyKey":"unsafe","operations":[{"type":"scene.update","changes":{"__proto__":{"polluted":true}}}]}');
  eq(bounded.applyPatch(unsafe).code,'UNSAFE_KEY','prototype-sensitive keys are rejected with a specific fail-closed diagnostic');
  eq({}.polluted,undefined,'prototype was not modified');
  eq(bounded.applyPatch({expectedRevision:1,idempotencyKey:'extra',operations:[{type:'scene.update',changes:{name:'ok'}}],unexpected:true}).code,'INVALID_REQUEST','unknown request fields are rejected');
  eq(bounded.applyPatch({expectedRevision:1,idempotencyKey:'empty',operations:[{type:'scene.update',changes:{}}]}).code,'PATCH_REJECTED','empty scene changes are rejected');
  ok(core.canonicalStringify({z:1,a:{y:2,b:3}})===core.canonicalStringify({a:{b:3,y:2},z:1}),'canonical serialization sorts keys deterministically');
})();


// Bridge request IDs must be unique across page lifetimes: an old page's delayed cancel
// must not be able to target a new request after WebView reload.
function bridgePageIds(seed) {
  const sent = [];
  const win = {
    NinoNative: { postMessage(raw) { sent.push(JSON.parse(raw)); } },
    crypto: { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = (seed + i * 101) >>> 0; return a; } }
  };
  const ctx = { window: win, TextEncoder, Uint32Array, Date, Math, Object, Array, Promise, JSON, console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/native-bridge.js'), 'utf8'), ctx, { filename: 'js/native-bridge.js' });
  const request = win.ninoNative.call('probe');
  request.cancel();
  return { sent, request, native: win.NinoNative };
}
{
  const oldPage = bridgePageIds(100);
  const newPage = bridgePageIds(200);
  const oldTarget = oldPage.sent.find(m => m.op === 'probe').id;
  const newTarget = newPage.sent.find(m => m.op === 'probe').id;
  const oldCancel = oldPage.sent.find(m => m.op === 'cancel');
  ok(oldTarget !== newTarget, 'bridge request IDs differ across WebView page lifetimes');
  ok(oldCancel && oldCancel.target === oldTarget, 'cancel retains the exact originating page request ID');
  ok(newTarget.indexOf('n') === 0 && newTarget.indexOf('-') > 1, 'bridge request ID includes page nonce and per-page sequence');
  oldPage.request.cancel();
  ok(oldPage.sent.filter(m => m.op === 'cancel').length === 1, 'repeated cancel calls send only one native cancellation request');
  oldPage.native.onmessage({ data: JSON.stringify({ id: oldTarget, done: true }) });
  oldPage.request.cancel();
  ok(oldPage.sent.filter(m => m.op === 'cancel').length === 1, 'cancel after terminal completion is a no-op');
}


function load(file, extra) {
  const win = { addEventListener() {}, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} } };
  const ctx = Object.assign({ console: { error() {}, warn() {}, log() {} }, localStorage: win.localStorage, navigator: { onLine: true }, location: { href: 'x' }, self: {}, setTimeout, clearTimeout }, extra || {});
  ctx.window = ctx; ctx.addEventListener = () => {}; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
  if (file === 'skill-lib.js') vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/archive-library.js'), 'utf8'), ctx, { filename: 'js/archive-library.js' });
  return ctx;
}

console.log('== creator intent routing guard');
{
  const route = load('js/auto-route.js').ninoRoute;
  eq(route.decide('อัปเกรด ChatGPT ฟรี'), 'c', 'ChatGPT Free upgrade question stays in chat mode, not NINO code mode');
  eq(route.decide('How do I upgrade ChatGPT Free?'), 'c', 'English ChatGPT Free product question stays in chat mode');
  eq(route.decide('I want to upgrade ChatGPT Free, not NINO'), 'c', 'explicitly excluding NINO keeps the request out of NINO code mode');
  eq(route.decide('อัปเกรด NINO'), 'n', 'explicit NINO upgrade remains a NINO task');
  eq(route.decide('แก้ ChatGPT integration ใน NINO'), 'n', 'explicit ChatGPT integration work inside NINO remains a NINO task');
  eq(route.decide('Implement ChatGPT Tools Lane in NINO'), 'n', 'explicit ChatGPT Tools lane work inside NINO remains a NINO task');
}

console.log('== terminal helpers');
const term = load('js/term.js').ninoTerm;
console.log('== terminal: ตัวแยกแถบสถานะ (exit code + โฟลเดอร์) และเติมคำอัตโนมัติ');
{
  const M = '\x1b]9;NINO_DONE:0:/home/a b\x07';
  const one = term._splitOsc('', 'hi\n' + M);
  eq(one.text, 'hi\n', 'OSC ถูกตัดออกจากข้อความที่แสดง');
  eq(one.events, [{ code: 0, cwd: '/home/a b' }], 'OSC ให้ exit code และ cwd');
  const p1 = term._splitOsc('', 'out\x1b]9;NINO_DO');
  eq(p1.text, 'out', 'เศษลำดับที่ยังไม่จบถูกเก็บไว้');
  const p2 = term._splitOsc(p1.carry, 'NE:127:/x\x07tail');
  eq(p2.text, 'tail', 'เศษที่ต่อกันทีหลังถูกประกอบแล้วตัดได้');
  eq(p2.events, [{ code: 127, cwd: '/x' }], 'ได้ exit code 127 จากลำดับที่ถูกตัดคร่อม');
  eq(term._commonPrefix(['nino status', 'nino snap']), 'nino s', 'คำนำหน้าร่วมของตัวเลือก');
  ok(term._completions('nino e', []).indexOf('nino env') >= 0, 'เติม nino env ได้');
  ok(term._completions('nino', ['nino lib']).indexOf('nino lib') >= 0, 'ประวัติคำสั่งก็ถูกเสนอ');
  eq(term._completions('zzz', []), [], 'ไม่มีตัวเลือกเมื่อไม่ตรง');
}

eq(term._ansi('\x1b[31mred\x1b[0m plain'), '<span style="color:#ff7b72">red</span> plain', 'SGR red -> span');
eq(term._ansi('<b>x</b> & "y"'), '&lt;b&gt;x&lt;/b&gt; &amp; "y"', 'HTML is escaped');
eq(term._ansi('\x1b[1;32mok\x1b[0m'), '<span style="color:#8FD3B0;font-weight:700">ok</span>', 'bold + green');
eq(term._ansi('a\x1b[2Kb\x1b[?25lc\x1b]0;title\x07d'), 'abcd', 'cursor/OSC sequences are dropped');
eq(term._ansi('\x1b[38;5;196mhi\x1b[0m'), 'hi', '256-colour params are skipped without garbage');
eq(term._ansi('\x1b[31mx'), '<span style="color:#ff7b72">x</span>', 'open span is closed');
eq(term._strip('\x1b[31mred\x1b[0m'), 'red', 'stripAnsi');
eq(term._words('ls -la "my dir" \'a b\' x'), ['ls', '-la', 'my dir', 'a b', 'x'], 'word splitting honours quotes');
eq(term._words('echo ""'), ['echo', ''], 'empty quoted arg kept');
ok(/nino build/.test(term._help) && /nino back/.test(term._help), 'help text lists build/back');

console.log('== godview diff');
const gv = load('js/godview.js').ninoGodview;
function img(w, h, f) { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y), p = (y * w + x) * 4; a[p] = c[0]; a[p + 1] = c[1]; a[p + 2] = c[2]; a[p + 3] = 255; } return a; }
const W = 80, Hh = 140, base = img(W, Hh, () => [10, 10, 10]);
let d = gv._diff(base, base, W, Hh);
eq(d.changedPct, 0, 'identical images: 0% changed'); ok(d.bbox === null, 'identical: no bbox');
const half = img(W, Hh, (x, y) => (y < Hh / 2 ? [250, 250, 250] : [10, 10, 10]));
d = gv._diff(base, half, W, Hh);
ok(Math.abs(d.changedPct - 50) < 1, 'top half changed = ~50% (' + d.changedPct.toFixed(1) + ')');
ok(d.bbox && d.bbox.y === 0 && d.bbox.h > 0.45 && d.bbox.h < 0.55, 'bbox covers the top half');
const rg = gv.regions(d);
ok(rg.length >= 2 && /บน/.test(rg[0].name) && !/ล่าง/.test(rg[0].name), 'regions say the TOP changed: ' + JSON.stringify(rg.slice(0, 2)));
const tiny = img(W, Hh, (x, y) => (x < 2 && y < 2 ? [250, 250, 250] : [10, 10, 10]));
d = gv._diff(base, tiny, W, Hh);
ok(d.changedPct > 0 && d.changedPct < 0.2, 'tiny change is tiny (' + d.changedPct.toFixed(3) + '%)');
const slight = img(W, Hh, () => [20, 20, 20]);
eq(gv._diff(base, slight, W, Hh).changedPct, 0, 'tiny colour noise under threshold is ignored');

console.log('== godview dom diff + wording');
const A = { elements: 100, labels: ['Chat', 'Files'], issues: [{ type: 'tiny-tap', sel: 'button#a', detail: '10x10px' }], version: '2.9.0', bundle: 'builtin' };
const B = { elements: 110, labels: ['Chat', 'Build'], issues: [{ type: 'tiny-tap', sel: 'button#a', detail: '10x10px' }, { type: 'overflow-x', sel: 'div.x', detail: '900>390' }], version: '2.9.1', bundle: 'web-1' };
const dd = gv._domDiff(A, B);
eq(dd.added, ['Build'], 'added labels'); eq(dd.removed, ['Files'], 'removed labels');
eq(dd.newIssues.map(i => i.type), ['overflow-x'], 'only the NEW issue is reported (the old one is not)');
eq(dd.fixedIssues, [], 'nothing fixed'); eq(dd.elementsDelta, 10, 'element delta');
eq(dd.versionChanged, '2.9.0 → 2.9.1', 'version change'); eq(dd.bundleChanged, 'builtin → web-1', 'bundle change');
let txt = gv._describeCompare({ id: 'a', label: 'ก่อน' }, { id: 'b', label: 'หลัง' }, { changedPct: 12.34, heat: new Array(112).fill(0), gw: 8, gh: 14 }, dd);
ok(/12\.3%/.test(txt) && /ปัญหาใหม่ \(1\)/.test(txt) && /ควรตรวจก่อนใช้ต่อ/.test(txt), 'verdict flags new issue');
txt = gv._describeCompare({ id: 'a' }, { id: 'b' }, { changedPct: 0.05, heat: new Array(112).fill(0), gw: 8, gh: 14 }, gv._domDiff(A, A));
ok(/แทบไม่ต่าง/.test(txt) && /ไม่พบปัญหาใหม่/.test(txt), 'clean verdict when nothing changed');
txt = gv._describeCompare({ id: 'a' }, { id: 'b' }, null, gv._domDiff(A, A));
ok(/ไม่มีภาพหน้าจอ/.test(txt), 'works without screenshots');
ok(/ปัญหาที่พบ \(1\)/.test(gv._describeSnap({ id: 's1', label: 'x', t: 0, dom: { viewport: { w: 390, h: 800 }, elements: 5, labels: [], issues: [{ type: 'tiny-tap', sel: 'b', detail: '' }] } })), 'describeSnap lists issues');

console.log('== OTA update detection');
const ota = load('js/ota.js').ninoOta;
ok(ota._isNewer({ run: 51 }, { run: 50 }), 'higher run is newer');
ok(!ota._isNewer({ run: 50 }, { run: 50 }), 'same run is not newer');
ok(!ota._isNewer({ run: 49 }, { run: 50 }), 'lower run is not newer (no silent downgrade)');
ok(!ota._isNewer(null, { run: 1 }), 'no pointer -> nothing to install');
ok(ota._isNewer({ run: 5, commit: 'a' }, { run: 0, commit: 'b' }), 'unknown running run + different commit -> offer');
ok(!ota._isNewer({ run: 5, commit: 'a' }, { run: 0, commit: 'a' }), 'same commit -> nothing to do');

console.log('== diagnostic report');
const obs = load('js/obs.js', { NINO_VERSION: '2.9.0' }).ninoObs;
const rep = obs._format({ at: '2026-11-06T00:00:00Z', app: { version: '2.9.0', build: 1, bundle: 'web-1', native: 'yes' }, page: { url: 'u', vw: 390, vh: 800, online: true, uptime: 5 },
  errors: [{ t: 0, tag: 'window', msg: 'boom\nstack' }], metrics: { uptimeSec: 9, activeBundle: 'web-1', counters: { b: 2, a: 1 } }, nativeLog: [{ l: 'E', tag: 'ota', msg: 'bad' }], crash: 'kind: x\nfoo' });
ok(/bundle web-1/.test(rep) && /page errors \(1\)/.test(rep) && /counters: a=1 b=2/.test(rep) && /E\/ota: bad/.test(rep) && /last native crash/.test(rep), 'report has all sections');
ok(!/stack/.test(rep.split('page errors')[1].split('native metrics')[0].split('\n')[1] || ''), 'only first line of each error');
ok(/none/.test(obs._format({ page: {}, app: {} })), 'empty report says none');

console.log('== system tools');
const sys = load('js/nino-sys.js', { toast() {} });
const S = sys.ninoSys;
['app_status', 'app_versions', 'app_build', 'app_rollback', 'app_logs', 'app_diag', 'term_exec', 'godview_snap', 'godview_compare', 'godview_dom', 'godview_list'].forEach(n => ok(S.TOOLS.test(n), 'tool registered: ' + n));
['gh_commit', 'sh', 'app_build_now', 'xapp_status'].forEach(n => ok(!S.TOOLS.test(n), 'not hijacked: ' + n));
ok(S.BLOCK.length < 1700, 'prompt block stays small (' + S.BLOCK.length + ' chars)');
const c2 = load('js/nino-sys.js', { toast() {}, NINO: { ToolCapabilityGateway: { runtimeInstalled: true } } });
let calls = [];
c2.dispatchTool = async (c) => { calls.push(c.name); return { ok: true, result: 'orig' }; };
c2.buildSystemPrompt = () => 'BASE';
c2.ninoSys._hook();
(async () => {
  const r1 = await c2.dispatchTool({ name: 'gh_status', args: {} });
  eq(r1.result, 'orig', 'foreign tools reach the original dispatcher');
  const r2 = await c2.dispatchTool({ name: 'app_status', args: {} });
  ok(r2.ok && /NINO v/.test(r2.result) && calls.length === 1, 'own tools are handled without the original');
  ok(/^BASE/.test(c2.buildSystemPrompt()) && /app_build/.test(c2.buildSystemPrompt()), 'prompt gets the block appended');
  c2.ninoSys._hook();
  eq((c2.buildSystemPrompt().match(/ระบบแอปจริง/g) || []).length, 1, 'hook is idempotent (block appended once)');
  const r3 = await c2.dispatchTool({ name: 'app_versions' });
  ok(r3.ok === false && /APK/.test(r3.error), 'native-only tools explain themselves in the browser');
  const c3 = load('js/nino-sys.js', { toast() {} });
  c3.dispatchTool = async () => ({ ok: true, result: 'must not dispatch without gateway' });
  c3.ninoSys._hook();
  const blockedWithoutGateway = await c3.dispatchTool({ name: 'gh_status', args: {} });
  ok(blockedWithoutGateway.ok === false && blockedWithoutGateway.error === 'TOOL_GATEWAY_UNAVAILABLE',
    'system wrapper fails closed when the trusted gateway is unavailable');

  // ---- Tool gateway runtime must not bypass authorization when providers are missing ----
  {
    const authorized = [], dispatched = [];
    const fallback = load('js/tool-gateway-runtime.js', {
      NINO: { ToolCapabilityGateway: { authorizeAndConsume: async call => { authorized.push(call.name); return { ok: true }; } } },
      ninoGH: { run: async () => ({ ok: true, result: 'github' }) },
      dispatchTool: async call => { dispatched.push(call.name); return { ok: true, result: 'fallback' }; }
    });
    await fallback.dispatchTool({ name: 'app_status', args: {} });
    await fallback.dispatchTool({ name: 'knowledge_read', args: {} });
    ok(authorized.includes('app_status') && authorized.includes('knowledge_read'),
      'missing direct system/knowledge providers fall back through the global gateway');
    ok(dispatched.length === 2, 'authorized fallback routes reach the original dispatcher');
  }
  {
    const dispatched = [];
    const noGateway = load('js/tool-gateway-runtime.js', {
      NINO: {},
      ninoGH: { run: async () => ({ ok: true }) },
      dispatchTool: async call => { dispatched.push(call.name); return { ok: true }; }
    });
    const denied = await noGateway.dispatchTool({ name: 'skill_read', args: {} });
    ok(denied.ok === false && /TOOL_GATEWAY_UNAVAILABLE/.test(denied.error) && dispatched.length === 0,
      'missing capability gateway blocks global dispatch instead of leaving it unwrapped');
  }
  {
    const authorized = [], dispatched = [];
    const noGitHubProvider = load('js/tool-gateway-runtime.js', {
      NINO: { ToolCapabilityGateway: { authorizeAndConsume: async call => { authorized.push(call.name); return { ok: true }; } } },
      dispatchTool: async call => { dispatched.push(call.name); return { ok: true, result: 'fallback' }; }
    });
    await noGitHubProvider.dispatchTool({ name: 'gh_tree', args: {} });
    ok(authorized.includes('gh_tree') && dispatched.includes('gh_tree'),
      'missing direct GitHub provider does not bypass global authorization');
    ok(noGitHubProvider.NINO.ToolCapabilityGateway.runtimeInstalled === false,
      'runtime is not reported installed when the direct GitHub provider is missing');
  }

  // ---- Skill Intelligence: deterministic suggestions with gate/pointer provenance ----
  // NDS Rust room entrypoint and player UX contract. These assertions run
  // before the suite reports its result and exits.
  const ndsRoom = fs.readFileSync(path.join(ROOT, 'games/nds/app.js'), 'utf8');
  const ndsHtml = fs.readFileSync(path.join(ROOT, 'games/nds/index.html'), 'utf8');
  const ndsPlayer = fs.readFileSync(path.join(ROOT, 'games/nds/player.js'), 'utf8');
  const ndsCss = fs.readFileSync(path.join(ROOT, 'games/nds/player.css'), 'utf8');
  const ndsOverlay = fs.readFileSync(path.join(ROOT, 'js/nds.js'), 'utf8');
  const mainActivity = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/MainActivity.kt'), 'utf8');
  const ndsHomeHtml = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/home/index.html'), 'utf8');
  const ndsHomeActivity = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/HomeActivity.kt'), 'utf8');
  ok(ndsOverlay.includes('window.ninoNds={open:open,close:close,back:back};'), 'NDS overlay exposes one reusable open/close/back API');
  const ndsActivity = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/NdsActivity.kt'), 'utf8');
  ok(ndsActivity.includes('NDS_URL = "${MainActivity.ORIGIN}/app/games/nds/index.html"') && ndsActivity.includes('LiveBundleHandler(this, NinoApp.instance.store)') && ndsActivity.includes('hideSystemBars()'), 'NDS has its own immersive activity and loads the live NDS app directly without NINO chat');
  ok(ndsHomeHtml.includes("var SYSTEM_NDS = { id: 'nds', label: 'NDS', kind: 'nds' }") && ndsHomeHtml.includes("ndsShortcut.id = 'home-nds-shortcut'") && ndsHomeHtml.includes("nino.appendChild(ndsShortcut)") && !ndsHomeHtml.includes('HAS_NDS_HOME_APP'), 'NDS is always restored as a permanent Home tile beside NINO');
  const drawerStart = ndsHomeHtml.indexOf('var DRAWER_SYSTEM = [');
  const drawerEnd = drawerStart < 0 ? -1 : ndsHomeHtml.indexOf('];', drawerStart);
  const drawerSystem = drawerEnd < 0 ? '' : ndsHomeHtml.slice(drawerStart, drawerEnd);
  ok(drawerStart >= 0 && drawerEnd > drawerStart && !drawerSystem.includes("kind: 'nds'"), 'NDS is not duplicated in the system drawer');
  ok(!ndsOverlay.includes('btn-nds') && !ndsOverlay.includes('function dock()'), 'NDS is no longer injected as a duplicate chat-toolbar button');
  ok(ndsOverlay.includes("frame.allow='fullscreen'") && ndsOverlay.includes("frame.setAttribute('allowfullscreen','')"), 'existing NDS iframe is allowed to request fullscreen');
  ok(ndsOverlay.includes("setNativeImmersive(true)") && ndsOverlay.includes("setNativeImmersive(false)") && ndsOverlay.includes("native.call('immersive'"), 'opening NDS hides native system bars and closing it restores them');
  ok(ndsOverlay.includes('nds-playing') && ndsOverlay.includes('MutationObserver'), 'NDS removes the outer library header while the game occupies the app viewport');
  ok(ndsHomeActivity.includes('fun openNds()') && ndsHomeActivity.includes('Intent(this@HomeActivity, NdsActivity::class.java)') && !ndsHomeActivity.includes('openMainActivity(openNds = true)'), 'NINO Home opens the standalone NDS activity directly');
  ok(mainActivity.includes('ShortcutManagerCompat.requestPinShortcut') && mainActivity.includes('EXTRA_OPEN_NDS') && mainActivity.includes('"nino-nds"'), 'normal NINO app launch requests an Android home-screen shortcut with user approval');
  ok(mainActivity.includes('Intent(this, NdsActivity::class.java)') && ndsActivity.includes('SCREEN_ORIENTATION_SENSOR_LANDSCAPE'), 'Android NDS home shortcut opens the standalone landscape activity rather than MainActivity');
  ok(ndsRoom.includes("import('./rust-core/nds_rust.js')"), 'NDS browser adapter imports the Rust WASM module');
  const validateCore = ndsRoom.indexOf('var chk=NDS_CORE.check(core);');
  const setAudioRate = ndsRoom.indexOf('NDS_CORE.AUDIO_RATE = 48000;');
  const activateCore = ndsRoom.indexOf('S.core=core;S.coreTest=chk.isTest;window.ndsCore=core;');
  ok(validateCore >= 0, 'NDS browser adapter validates the newly constructed Rust core');
  ok(setAudioRate > validateCore && activateCore > setAudioRate, 'NDS runtime aligns the dsemu 48 kHz audio rate after validation and before activation');
  ok(activateCore > validateCore, 'NDS browser adapter exposes the core only after contract validation');
  ok(ndsHtml.includes('id="screen-top"') && ndsHtml.includes('id="screen-bottom"'), 'NDS room exposes both DS displays');
  ok(ndsPlayer.includes("touchScreen.addEventListener('pointerdown'"), 'NDS lower display is the real stylus input surface');
  ok(ndsPlayer.includes('navigator.getGamepads'), 'NDS player accepts standard Gamepad API input');
  ok(ndsPlayer.includes('core.saveState()') && ndsPlayer.includes('core.loadState'), 'NDS player exposes savestate save and restore');
  ok(ndsPlayer.includes("screenView: 'controller'") && ndsPlayer.includes("settings.screenView === 'touch'"), 'NDS exposes exactly two persisted pages: controller and touch');
  ok(!ndsPlayer.includes('np-view-prev') && !ndsPlayer.includes('np-view-next') && ndsPlayer.includes("touchScreen.addEventListener('pointerdown'"), 'NDS switches displays by tapping the small opposite screen');
  ok(ndsPlayer.includes("pair.classList.toggle('np-view-controller'") && ndsPlayer.includes("pair.classList.toggle('np-view-touch'") && ndsPlayer.includes("settings.showPreview"), 'NDS player supports persistent dual-screen layout');
  ok(ndsPlayer.includes("settings.showPreview") && ndsPlayer.includes("iconButton('np-preview-toggle'"), 'NDS preview visibility is controlled independently from the selected main display');
  ok(ndsPlayer.includes("iconButton('np-preview-toggle'") && !ndsPlayer.includes('np-screen-swap'), 'NDS keeps preview visibility but removes the redundant screen-swap button');
  ok(ndsPlayer.includes("iconButton('np-menu-toggle'") && ndsPlayer.includes("settings.toolbarExpanded") && ndsPlayer.includes('np-toolbar-collapsed') && ndsCss.includes('#play.on.np-toolbar-collapsed .np-console>#np-mid'), 'NDS dock handle also collapses the three middle controls');
  ok(ndsCss.includes('#play.on{') && ndsCss.includes('height:100dvh!important;') && ndsCss.includes('#play.on #np-screen-pair') && ndsCss.includes('inset:0!important;') && ndsCss.includes('#play.on #np-screen-pair .np-screen-canvas.np-main-screen') && ndsCss.includes('width:min(100vw,calc(100dvh * 1.333333))!important;') && ndsCss.includes('aspect-ratio:4/3!important;'), 'NDS gameplay surface fills the viewport and maximizes the active native 4:3 display without stretching it');
  ok(ndsCss.includes('#play.on #np-dpad::before') && ndsCss.includes('#play.on #np-dpad::after') && ndsCss.includes('width:clamp(104px,14vw,150px)!important;'), 'NDS reference D-pad is one connected cross and side controls stay compact');
  ok(ndsPlayer.includes("eye: '<path") && ndsPlayer.includes("iconSvg('eye')") && ndsCss.includes('#play.on .np-preview-toggle svg{width:24px;height:24px;fill:none!important;stroke:currentColor;'), 'small-screen preview uses the outlined eye icon from the reference and not a fallback monitor');
  ok(ndsPlayer.includes("iconSvg('tape'") && ndsPlayer.includes("iconButton('np-control-toggle'") && ndsPlayer.includes("iconSvg('stick'") && ndsPlayer.includes('np-reset-needle'), 'NDS dock uses the tape retract, flower mode switch and spinning reset needle');
  ok(ndsPlayer.includes('AUDIO_BATCH_SAMPLES') && ndsPlayer.includes('queueAudio(samples)'), 'NDS batches Web Audio allocation across emulated frames');
  ok(ndsRoom.includes('function displayContext(canvas)') && ndsRoom.includes("{alpha:false,desynchronized:true}") && ndsRoom.includes("if(st==='paused'){S.raf=0;return;}"), 'NDS uses a low-latency canvas hint and stops idle animation frames while paused');
  ok(ndsPlayer.includes("iconButton('np-play'") && ndsPlayer.includes("iconButton('np-pause'"), 'NDS play and pause are distinct controls');
  ok(!ndsPlayer.includes("{ value: 'dual'") && !ndsPlayer.includes("id = 'np-screen-view'"), 'NDS has no combined dual-screen or third mode');
  ok(ndsPlayer.includes("var panel = $('np-set'); if (panel) panel.hidden = true;"), 'switching pages dismisses the settings overlay');
  ok(ndsPlayer.includes('controls.appendChild(stickZone)'), 'NDS joystick touch region is confined to the D-pad control area, away from the stylus canvas');
  ok(!ndsPlayer.includes('np-exit-game'), 'NDS player has no redundant library-return control inside the game settings');
  ok(ndsPlayer.includes("controlMode: 'dpad'") && ndsPlayer.includes("v.controlMode === 'stick'") && ndsPlayer.includes("v.controlMode === 'dpad'"), 'NDS defaults to the reference D-pad while keeping the optional stick mode');
  ok(ndsPlayer.includes('var migrateControlMode = !v || v.controlModeVersion !== 2') && ndsPlayer.includes("if (migrateControlMode) { settings.controlMode = 'dpad'; saveSettings(); }") && ndsPlayer.includes('controlModeVersion: 2'), 'NDS upgrades older saved stick-first preferences to D-pad once and preserves future user choice');
  ok(ndsPlayer.includes('function bindStick') && ndsPlayer.includes('stickHideTimer'), 'NDS virtual stick follows finger and auto-hides after idle');
  ok(ndsPlayer.includes("orientation.lock('landscape')") && ndsPlayer.includes('requestFullscreen'), 'NDS requests landscape orientation and fullscreen when supported');
  ok(ndsPlayer.includes("settings.graphics === 'performance'") && ndsPlayer.includes("settings.graphics === 'smooth'"), 'NDS exposes selectable presentation quality profiles');
  ok(ndsRoom.includes('if(stepped){') && ndsRoom.includes('S.ctx.putImageData(S.img,0,0);') && ndsRoom.indexOf('S.ctx.putImageData(S.img,0,0);') > ndsRoom.indexOf('if(stepped){'), 'NDS canvas uploads occur only when the emulated core advances a frame');
  const ndsBuild = fs.readFileSync(path.join(ROOT, 'tools/ci/build-nds.sh'), 'utf8');
  const webPrepare = fs.readFileSync(path.join(ROOT, 'tools/ci/prepare-web.sh'), 'utf8');
  const rustBuild = fs.readFileSync(path.join(ROOT, 'tools/nds-rust/build-web.sh'), 'utf8');
  const wasmSmoke = fs.readFileSync(path.join(ROOT, 'tools/nds-rust/wasm-smoke.mjs'), 'utf8');
  ok(ndsBuild.includes('tools/nds-rust/build-web.sh'), 'NDS build helper selects the Rust WASM builder');
  ok(webPrepare.includes('bash "$REPO/tools/ci/build-nds.sh" "$DEST"') && webPrepare.includes('make-manifests.py') && webPrepare.includes('RUST_GLUE'), 'web packager builds Rust WASM and regenerates offline manifests');
  ok(rustBuild.includes('cargo build') && rustBuild.includes('wasm-bindgen'), 'Rust WASM builder compiles and binds the emulator');
  ok(wasmSmoke.includes('core.runFrame()') && wasmSmoke.includes('core.saveState()') && wasmSmoke.includes('core.framebuffer()'), 'Rust WASM smoke covers frame, savestate and framebuffer output');
  const serviceWorkerText = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
  ok(serviceWorkerText.includes('./mim/rust-core/mim_rust.mjs') && serviceWorkerText.includes('./mim/rust-core/mim_rust_bg.wasm'), 'offline service worker precaches the packaged MiM Rust loader and WASM binary');
  ok(fs.existsSync(path.join(ROOT, 'tools/nds-core/ndsemu.go')) && !ndsBuild.includes('tools/nds-core'), 'legacy Go NDS source remains archival and is not built');
  const ndsRoomWorkflow = fs.readFileSync(path.join(ROOT, '.github/workflows/nds-room-tests.yml'), 'utf8');
  ok(!ndsRoomWorkflow.includes('tools/nds-core') && !ndsRoomWorkflow.includes('gofront'), 'NDS CI no longer runs the legacy Go detective');
  ok(webPrepare.includes('--exclude=./tools'), 'archival Go sources are excluded from the packaged web bundle');
  ok(!fs.existsSync(path.join(ROOT, 'games/nds/bios-free')), 'external FreeBIOS assets are not shipped');
  // Keep the Rust HLE cartridge-import regression in the blocking browser matrix.
  const rustImportWorkflowText = fs.readFileSync(path.join(ROOT, '.github/workflows/nds-room-tests.yml'), 'utf8');
  const rustImportSuiteText = fs.readFileSync(path.join(ROOT, 'tools/test/nds-rust-import.test.js'), 'utf8');
  ok(rustImportWorkflowText.includes('rust-import') && rustImportSuiteText.includes('NDS Rust cartridge import regression'), 'NDS Rust import regression is wired into the browser workflow');
  console.log('== skill intelligence candidates');
  {
const chatArchiveOrder = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
ok(/<script src="\.\/skill-lib\.js" defer><\/script>\s*<script src="\.\/js\/archive-library\.js" defer><\/script>/.test(chatArchiveOrder), 'chat loads the isolated archive runtime immediately after the protected Skill core');
const archiveRegistry = JSON.parse(fs.readFileSync(path.join(ROOT, 'skills/_archive.json'), 'utf8'));
const skillManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'skills/manifest.json'), 'utf8'));
const homeManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'home.json'), 'utf8'));
const aiManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'ai/manifest.json'), 'utf8'));
ok(!skillManifest.includes('js/archive-library.js') && homeManifest.includes('js/archive-library.js') && aiManifest.files.some(x => x.path === 'js/archive-library.js'), 'archive runtime is loaded by chat and shipped through app manifests, not mixed into the Skill inventory');
  }
  {
    const manifest = ['skills/_archive.json', 'skills/_gates.md', 'skills/code/debug/debug-loop/Skill.md', 'skills/code/web-files/html-workbench/Skill.md'];
    const files = {
      './skills/manifest.json': manifest,
      './skills/_archive.json': JSON.stringify({ schema_version: 1, collections: [{ collection_id: 'nino.collection.demo', title: 'Demo Collection', description: 'Two related books.', book_ids: ['nino.book.demo.debug', 'nino.book.demo.html'] }, { collection_id: 'nino.collection.debug-specialist', title: 'Debug Specialist Shelf', description: 'Cross-cutting debugging references.', book_ids: ['nino.book.demo.debug'] }], books: [{ book_id: 'nino.book.demo.debug', path: 'skills/code/debug/debug-loop', title: 'Debug Book', collection_id: 'nino.collection.demo' }, { book_id: 'nino.book.demo.html', path: 'skills/code/web-files/html-workbench', title: 'HTML Book', collection_id: 'nino.collection.demo' }], series: [{ series_id: 'nino.series.demo', title: 'Demo Series', summary: 'One coherent topic split into chapters.', collection_id: 'nino.collection.demo', shared_invariants: ['Keep context across volumes.'], volumes: [{ order: 1, book_id: 'nino.book.demo.debug', title: 'Debug Chapter', summary: 'First chapter.' }, { order: 2, book_id: 'nino.book.demo.html', title: 'HTML Chapter', summary: 'Second chapter.' }] }] }),
      './skills/_gates.md': '# Gates\nหาบั๊ก | ผล error/อาการทำซ้ำได้ในโค้ดหรือเครื่องมือของ NINO → debug-loop ; ทำซ้ำไม่ได้ สาเหตุไม่ชัด → debug-mantra\nแก้หน้าเว็บ | ผู้ใช้ขอสร้างหรือแก้หน้า html → html-workbench\n',
      './skills/code/debug/debug-loop/Skill.md': '# debug-loop\nเมื่อผล error หรืออาการทำซ้ำได้: ตรวจหลักฐานและไล่สาเหตุทีละจุด\n',
      './skills/code/web-files/html-workbench/Skill.md': '# html-workbench\nเมื่อผู้ใช้ขอสร้างหรือแก้หน้า html: ตรวจไฟล์เดิมก่อนลงมือ\n'
    };
    const stored = {};
    const ls = { getItem: k => stored[k] === undefined ? null : stored[k], setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; } };
    let delegated = 0;
    const c = load('skill-lib.js', {
      localStorage: ls,
      fetch: async url => { const value = files[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; },
      dispatchTool: async () => { delegated++; return { ok: true, result: 'delegated' }; },
      buildSystemPrompt: () => 'BASE'
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    const before = ls.getItem('nino.lib.v1');
    const found = await c.dispatchTool({ name: 'skill_match', args: { query: 'ผล error ทำซ้ำได้', limit: 3 } });
    const result = JSON.parse(found.result);
    const debug = result.candidates.find(x => x.name === 'debug-loop');
    ok(found.ok && result.status === 'suggestions_only', 'skill_match returns suggestion-only results');
    ok(debug && debug.evidence.some(e => e.path === 'skills/_gates.md' && e.line === 2 && e.kind === 'explicit_gate'), 'candidate cites the exact explicit gate line');
    ok(debug && debug.evidence.some(e => e.path === debug.path && e.line === 2 && e.kind === 'skill_pointer'), 'candidate cites the Skill.md pointer line');
    const named = await c.dispatchTool({ name: 'skill_match', args: { query: 'debug-loop' } });
    const namedResult = JSON.parse(named.result);
    const namedCandidate = namedResult.candidates.find(x => x.name === 'debug-loop');
    ok(namedCandidate && namedCandidate.evidence.some(e => e.path === namedCandidate.path && e.line === 1 && e.kind === 'skill_title'), 'skill name matches the actual Skill.md title line');
    const miss = await c.dispatchTool({ name: 'skill_match', args: { query: 'ทำขนมปัง' } });
    const noMatch = JSON.parse(miss.result);
    ok(noMatch.status === 'no_match' && noMatch.candidates.length === 0, 'no explicit evidence produces no candidate');
    ok(ls.getItem('nino.lib.v1') === before && delegated === 0, 'candidate lookup does not mutate the library or delegate execution');
    ok(/skill_match/.test(c.buildSystemPrompt()) && /ไม่ execute/.test(c.buildSystemPrompt()), 'system prompt documents the non-executing candidate workflow');
    const tooLong = await c.dispatchTool({ name: 'skill_match', args: { query: 'x'.repeat(241) } });
    ok(tooLong.ok === false && /240/.test(tooLong.error), 'skill_match bounds query size');
    ok(/ทะเบียนหอสมุด/.test(c.buildSystemPrompt()) && !/Debug Book/.test(c.buildSystemPrompt()), 'root prompt keeps only a bounded archive summary and loads topic-specific index on demand');
    ok(c.buildSystemPrompt().includes('part: all|skill|notebook') && c.buildSystemPrompt().includes('offset?'), 'root prompt documents separated and paginated book reading');

    ok(/0 legacy books/.test(c.buildSystemPrompt()), 'archive summary counts only unregistered Skill books as legacy');
    const archiveIndex = await c.dispatchTool({ name: 'skill_index', args: {} });
    ok(/nino.series.demo/.test(archiveIndex.result) && /Demo Series/.test(archiveIndex.result), 'skill_index exposes registered archive series');
    const collectionToc = await c.dispatchTool({ name: 'skill_read', args: { collection_id: 'nino.collection.demo' } });
    ok(collectionToc.ok && /Debug Book/.test(collectionToc.result) && /HTML Book/.test(collectionToc.result), 'collection read returns its virtual shelf of books');
    const collectionTocPage = await c.dispatchTool({ name: 'skill_read', args: { collection_id: 'nino.collection.demo', limit: 1 } });
    ok(collectionTocPage.ok && /next_offset: 1/.test(collectionTocPage.result), 'Collection table of contents is paginated for large shelves');
    const collectionBook = await c.dispatchTool({ name: 'skill_read', args: { collection_id: 'nino.collection.demo', book_id: 'nino.book.demo.html' } });
    ok(collectionBook.ok && /html-workbench/.test(collectionBook.result), 'collection can open one stable Book ID');
    const seriesToc = await c.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.demo' } });
    ok(seriesToc.ok && /Debug Chapter/.test(seriesToc.result) && /HTML Chapter/.test(seriesToc.result), 'series read returns a coherent ordered table of contents');
    const seriesTocPage = await c.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.demo', limit: 1 } });
    ok(seriesTocPage.ok && /next_offset: 1/.test(seriesTocPage.result), 'Series table of contents is paginated while preserving shared story context');
    const seriesVolume = await c.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.demo', volume: 2 } });
    ok(seriesVolume.ok && /HTML Chapter/.test(seriesVolume.result) && /html-workbench/.test(seriesVolume.result) && /Debug Chapter/.test(seriesVolume.result), 'series volume includes shared context, current book, and previous-volume continuity');
    const directBook = await c.dispatchTool({ name: 'skill_read', args: { book_id: 'nino.book.demo.html' } });
    ok(directBook.ok && /html-workbench/.test(directBook.result), 'stable Book ID resolves to its current path');
    ok(/สมุดจดคู่เล่ม/.test(directBook.result), 'default all mode preserves the legacy Skill.md plus notebook response');

    const skillOnly = await c.dispatchTool({ name: 'skill_read', args: { book_id: 'nino.book.demo.html', part: 'skill' } });
    ok(skillOnly.ok && /html-workbench/.test(skillOnly.result) && !/สมุดจดคู่เล่ม/.test(skillOnly.result), 'skill part reads only the Skill.md entry point');
    const notebookOnly = await c.dispatchTool({ name: 'skill_read', args: { book_id: 'nino.book.demo.html', part: 'notebook' } });
    ok(notebookOnly.ok && /สมุดจด/.test(notebookOnly.result) && !/เมื่อผู้ใช้ขอสร้างหรือแก้หน้า html/.test(notebookOnly.result), 'notebook part reads only the companion notebook');
    const pagedSkill = await c.dispatchTool({ name: 'skill_read', args: { name: 'html-workbench', part: 'skill', offset: 0, limit: 1 } });
    ok(pagedSkill.ok && /บรรทัด: 1-1 \/ 2/.test(pagedSkill.result) && /next_offset: 1/.test(pagedSkill.result), 'skill content supports bounded line pagination with a resumable offset');
    const resumedSkill = await c.dispatchTool({ name: 'skill_read', args: { name: 'html-workbench', part: 'skill', offset: 1, limit: 1 } });
    ok(resumedSkill.ok && /next_offset: ไม่มี/.test(resumedSkill.result) && /ผู้ใช้ขอสร้างหรือแก้หน้า html/.test(resumedSkill.result), 'paged reading resumes at the exact next line');
    const pagedSeriesVolume = await c.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.demo', volume: 2, part: 'skill', offset: 0, limit: 1 } });
    ok(pagedSeriesVolume.ok && /กติกากลาง/.test(pagedSeriesVolume.result) && /next_offset: 1/.test(pagedSeriesVolume.result) && /เล่มก่อนหน้า/.test(pagedSeriesVolume.result), 'series volume pagination retains shared invariants and adjacent-volume context');
    const invalidPart = await c.dispatchTool({ name: 'skill_read', args: { book_id: 'nino.book.demo.html', part: 'pages' } });
    ok(invalidPart.ok === false, 'unknown reading parts fail closed');
    const pastEnd = await c.dispatchTool({ name: 'skill_read', args: { name: 'html-workbench', part: 'skill', offset: 999, limit: 1 } });
    ok(pastEnd.ok && /บรรทัด: ไม่มี \/ 2/.test(pastEnd.result) && /next_offset: ไม่มี/.test(pastEnd.result), 'out-of-range pagination returns an explicit empty page without a false line range');
    const unknownVolume = await c.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.demo', volume: 9 } });
    ok(unknownVolume.ok === false, 'unknown volume fails closed');
    const traversalSkill = await c.dispatchTool({ name: 'skill_read', args: { name: '../html-workbench' } });
    const nestedTraversalSkill = await c.dispatchTool({ name: 'skill_read', args: { name: 'skills/code/debug/../web-files/html-workbench' } });
    const absoluteSkill = await c.dispatchTool({ name: 'skill_read', args: { name: '/skills/code/web-files/html-workbench' } });
    const backslashSkill = await c.dispatchTool({ name: 'skill_read', args: { name: 'skills\\code\\web-files\\html-workbench' } });
    ok([traversalSkill, nestedTraversalSkill, absoluteSkill, backslashSkill].every(x => x.ok === false), 'archive skill lookup rejects traversal, absolute, and backslash paths instead of silently rewriting them');
    const multiCollection = await c.dispatchTool({ name: 'skill_read', args: { collection_id: 'nino.collection.debug-specialist' } });
    ok(multiCollection.ok && /Debug Book/.test(multiCollection.result), 'one Book ID may be listed in a second independent Collection');
    const adaptive = JSON.parse((await c.dispatchTool({ name: 'skill_index', args: { limit: 1 } })).result);
    const topicIndex = JSON.parse((await c.dispatchTool({ name: 'skill_index', args: { query: 'debug', limit: 4 } })).result);
    ok(topicIndex.collections.some(x => x.collection_id === 'nino.collection.demo') && topicIndex.series.some(x => x.series_id === 'nino.series.demo'), 'Adaptive Index routes a topic through book content to its Collection and Series');
    const thaiFiles = Object.assign({}, files, { './skills/code/debug/debug-loop/Skill.md': '# debug-loop\\nระบบหอสมุดจัดการหนังสือหลายเล่มโดยรักษาความต่อเนื่องของความรู้\\n' });
    const thaiStorage = {}, thaiLs = { getItem: k => thaiStorage[k] === undefined ? null : thaiStorage[k], setItem: (k, v) => { thaiStorage[k] = String(v); } };
    const thaiCtx = load('skill-lib.js', { localStorage: thaiLs, fetch: async url => { const value = thaiFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const thaiIndex = JSON.parse((await thaiCtx.dispatchTool({ name: 'skill_index', args: { query: 'หอสมุด', limit: 4 } })).result);
    ok(thaiIndex.books.some(x => x.book_id === 'nino.book.demo.debug' && x.score > 0.5), 'Adaptive Index matches a Thai query inside a longer Thai phrase without spaces and scores query coverage');
    ok(adaptive.total === 2 && adaptive.books.length === 1 && adaptive.next_offset === 1, 'adaptive index paginates without loading every book into one response');
    ok(adaptive.collection_total === 2 && adaptive.collections.length === 1 && adaptive.next_collection_offset === 1, 'adaptive index paginates Collection navigation independently');
    const collectionPage = JSON.parse((await c.dispatchTool({ name: 'skill_index', args: { collection_offset: 1, limit: 1 } })).result);
    ok(collectionPage.collection_total === 2 && collectionPage.collections.length === 1 && collectionPage.next_collection_offset === null, 'Collection pagination resumes independently from its own offset');
    const seriesPage = JSON.parse((await c.dispatchTool({ name: 'skill_index', args: { series_offset: 1, limit: 1 } })).result);
    ok(seriesPage.series_total === 1 && seriesPage.series.length === 0 && seriesPage.next_series_offset === null, 'Series navigation has an independent bounded offset');
    const continuity = JSON.parse((await c.dispatchTool({ name: 'skill_continuity', args: { book_id: 'nino.book.demo.debug' } })).result);
    ok(continuity.collections.length === 2 && continuity.series[0].next.book_id === 'nino.book.demo.html', 'continuity preserves multi-collection membership and adjacent-volume links');
    const librarian = JSON.parse((await c.dispatchTool({ name: 'skill_auto_librarian', args: { topic: 'debug' } })).result);
    ok(librarian.status === 'suggestions_only' && librarian.collections.length > 0, 'Auto Librarian suggests relevant collections without mutating the registry');
    const duplicates = JSON.parse((await c.dispatchTool({ name: 'skill_duplicates', args: { threshold: 1 } })).result);
    ok(duplicates.status === 'review_required' && /Never delete/.test(duplicates.policy) && duplicates.compared_books === 2 && duplicates.book_scan_truncated === false, 'duplicate intelligence reports its bounded scan and remains review-only');
    const duplicateFiles = Object.assign({}, files, {
      './skills/manifest.json': ['skills/_archive.json', 'skills/_gates.md', 'skills/code/debug/debug-loop/Skill.md', 'skills/code/web-files/html-workbench/Skill.md'],
      './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'nino.book.duplicate.primary', path: 'skills/code/debug/debug-loop', title: 'Same Book', summary: 'same reusable knowledge', canonical: true }, { book_id: 'nino.book.duplicate.copy', path: 'skills/code/web-files/html-workbench', title: 'Same Book', summary: 'same reusable knowledge' }], collections: [{ collection_id: 'nino.collection.duplicate', book_ids: ['nino.book.duplicate.primary', 'nino.book.duplicate.copy'] }], series: [] }),
      './skills/code/web-files/html-workbench/Skill.md': files['./skills/code/debug/debug-loop/Skill.md']
    });
    const duplicateStorage = {}, duplicateLs = { getItem: k => duplicateStorage[k] === undefined ? null : duplicateStorage[k], setItem: (k, v) => { duplicateStorage[k] = String(v); } };
    const duplicateCtx = load('skill-lib.js', { localStorage: duplicateLs, fetch: async url => { const value = duplicateFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const duplicatePair = JSON.parse((await duplicateCtx.dispatchTool({ name: 'skill_duplicates', args: { threshold: 0.99 } })).result);
    ok(duplicatePair.pair_count === 1 && duplicatePair.pairs[0].preferred_source === 'nino.book.duplicate.primary', 'duplicate scoring precomputes token sets and ranks an explicit canonical source deterministically');
    const tieFiles = Object.assign({}, duplicateFiles, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'nino.book.tie.z', path: 'skills/code/web-files/html-workbench', title: 'Same Book', summary: 'same reusable knowledge' }, { book_id: 'nino.book.tie.a', path: 'skills/code/debug/debug-loop', title: 'Same Book', summary: 'same reusable knowledge' }], collections: [{ collection_id: 'nino.collection.tie', book_ids: ['nino.book.tie.z', 'nino.book.tie.a'] }], series: [] }) });
    const tieStorage = {}, tieLs = { getItem: k => tieStorage[k] === undefined ? null : tieStorage[k], setItem: (k, v) => { tieStorage[k] = String(v); } };
    const tieCtx = load('skill-lib.js', { localStorage: tieLs, fetch: async url => { const value = tieFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const tiePair = JSON.parse((await tieCtx.dispatchTool({ name: 'skill_duplicates', args: { threshold: 0.99 } })).result);
    ok(tiePair.pairs[0].preferred_source === 'nino.book.tie.a', 'duplicate source ranking breaks equal-evidence ties by stable Book ID, not registry order');
    const repair = JSON.parse((await c.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    ok(repair.mutated === false && Array.isArray(repair.issues), 'archive self-healing emits a read-only repair plan');
    const malformedFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [null, { book_id: 'invalid-book-id', path: 'skills/code/debug/debug-loop' }], collections: [null, { collection_id: 'invalid-collection-id', book_ids: 'not-an-array' }], series: [null, { series_id: 'invalid-series-id', volumes: [null] }] }) });
    const malformedStorage = {}, malformedLs = { getItem: k => malformedStorage[k] === undefined ? null : malformedStorage[k], setItem: (k, v) => { malformedStorage[k] = String(v); } };
    const malformedCtx = load('skill-lib.js', { localStorage: malformedLs, fetch: async url => { const value = malformedFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const malformedPlan = JSON.parse((await malformedCtx.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    const malformedKinds = malformedPlan.issues.map(x => x.kind);
    ok(malformedPlan.mutated === false && ['invalid_book_record', 'invalid_book_id', 'invalid_collection_record', 'invalid_collection_id', 'invalid_collection_books', 'invalid_series_record', 'invalid_series_id', 'invalid_volume_record'].every(x => malformedKinds.includes(x)), 'repair planner diagnoses malformed records and arrays without crashing or mutating the archive');
    const malformedIndex = JSON.parse((await malformedCtx.dispatchTool({ name: 'skill_index', args: { query: 'debug' } })).result);
    const malformedLibrarian = JSON.parse((await malformedCtx.dispatchTool({ name: 'skill_auto_librarian', args: { topic: 'debug' } })).result);
    const malformedDuplicates = JSON.parse((await malformedCtx.dispatchTool({ name: 'skill_duplicates', args: {} })).result);
    const malformedContinuity = await malformedCtx.dispatchTool({ name: 'skill_continuity', args: { book_id: 'invalid-book-id' } });
    const malformedCollectionRead = await malformedCtx.dispatchTool({ name: 'skill_read', args: { collection_id: 'invalid-collection-id' } });
    const malformedSeriesRead = await malformedCtx.dispatchTool({ name: 'skill_read', args: { series_id: 'invalid-series-id' } });
    ok(malformedIndex.status === 'ok' && malformedIndex.books.length === 1 && malformedIndex.books[0].legacy && malformedLibrarian.status === 'suggestions_only' && malformedLibrarian.collections.length === 0, 'Adaptive Index skips malformed registrations but preserves readable legacy Skills');
    ok(malformedDuplicates.status === 'review_required' && malformedDuplicates.compared_books === 0 && malformedDuplicates.invalid_book_records_skipped === 2, 'Duplicate Intelligence skips malformed book records and reports the skipped count');
    ok(malformedContinuity.ok === false && malformedCollectionRead.ok === false && malformedSeriesRead.ok === false, 'Continuity and collection/series readers fail closed on malformed records');
    const invalidReferenceFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'bad id', path: 'skills/code/debug/debug-loop' }], collections: [{ collection_id: 'nino.collection.valid', book_ids: ['bad id'] }], series: [{ series_id: 'nino.series.valid', volumes: [{ order: 1, book_id: 'bad id' }] }] }) });
    const invalidReferenceStorage = {}, invalidReferenceLs = { getItem: k => invalidReferenceStorage[k] === undefined ? null : invalidReferenceStorage[k], setItem: (k, v) => { invalidReferenceStorage[k] = String(v); } };
    const invalidReferenceCtx = load('skill-lib.js', { localStorage: invalidReferenceLs, fetch: async url => { const value = invalidReferenceFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const invalidReferencePlan = JSON.parse((await invalidReferenceCtx.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    const invalidReferenceKinds = invalidReferencePlan.issues.map(x => x.kind);
    ok(invalidReferenceKinds.includes('invalid_book_id') && invalidReferenceKinds.includes('dangling_collection_reference') && invalidReferenceKinds.includes('dangling_volume'), 'invalid Book IDs cannot satisfy Collection or Series references in a repair plan');
    const unsafeIdentityFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'nino.book.pr123', path: 'skills/code/debug/debug-loop' }, { book_id: 'nino.book.path-safe', path: 'skills/code/../debug-loop' }], collections: [{ collection_id: 'nino.collection.safe', book_ids: ['nino.book.pr123'] }], series: [{ series_id: 'nino.series.safe', volumes: [{ order: 1, book_id: 'nino.book.pr123' }] }] }) });
    const unsafeIdentityStorage = {}, unsafeIdentityLs = { getItem: k => unsafeIdentityStorage[k] === undefined ? null : unsafeIdentityStorage[k], setItem: (k, v) => { unsafeIdentityStorage[k] = String(v); } };
    const unsafeIdentityCtx = load('skill-lib.js', { localStorage: unsafeIdentityLs, fetch: async url => { const value = unsafeIdentityFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const unsafeIdentityIndex = JSON.parse((await unsafeIdentityCtx.dispatchTool({ name: 'skill_index', args: {} })).result);
    const unsafeIdentityCollection = await unsafeIdentityCtx.dispatchTool({ name: 'skill_read', args: { collection_id: 'nino.collection.safe' } });
    const unsafeIdentitySeries = await unsafeIdentityCtx.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.safe' } });
    ok(unsafeIdentityIndex.books.length > 0 && unsafeIdentityIndex.books.every(x => x.legacy && !/pr[-_ ]?123/i.test(x.book_id) && !x.path.split('/').some(p => p === '.' || p === '..')) && unsafeIdentityCollection.ok === false && unsafeIdentitySeries.ok === false, 'archive readers reject PR-like Book IDs and path traversal while retaining safe legacy Skills');
    const unsafeIdentityPlan = JSON.parse((await unsafeIdentityCtx.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    ok(unsafeIdentityPlan.issues.some(x => x.kind === 'invalid_book_path' && x.path === 'skills/code/../debug-loop'), 'Archive Self-Healing explicitly flags dot-segment paths instead of silently treating them as ordinary missing books');
    const invalidOrderFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'nino.book.order.demo', path: 'skills/code/debug/debug-loop' }], collections: [], series: [{ series_id: 'nino.series.order-demo', volumes: [{ order: 1.5, book_id: 'nino.book.order.demo' }] }] }) });
    const invalidOrderStorage = {}, invalidOrderLs = { getItem: k => invalidOrderStorage[k] === undefined ? null : invalidOrderStorage[k], setItem: (k, v) => { invalidOrderStorage[k] = String(v); } };
    const invalidOrderCtx = load('skill-lib.js', { localStorage: invalidOrderLs, fetch: async url => { const value = invalidOrderFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const invalidOrderPlan = JSON.parse((await invalidOrderCtx.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    const invalidOrderIndex = JSON.parse((await invalidOrderCtx.dispatchTool({ name: 'skill_index', args: {} })).result);
    ok(invalidOrderPlan.issues.some(x => x.kind === 'invalid_volume_order' && x.order === 1.5) && invalidOrderIndex.series.length === 0, 'Series readers reject fractional volume order while repair planning reports the exact invalid value');
    const shapeFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'nino.book.shape.debug', path: 'skills/code/debug/debug-loop' }, { book_id: 'nino.book.shape.html', path: 'skills/code/web-files/html-workbench' }], collections: [{ collection_id: 'nino.collection.shape-duplicate', book_ids: ['nino.book.shape.debug', 'nino.book.shape.debug'] }], series: [{ series_id: 'nino.series.shape-gap', volumes: [{ order: 1, book_id: 'nino.book.shape.debug' }, { order: 3, book_id: 'nino.book.shape.html' }] }, { series_id: 'nino.series.shape-duplicate', volumes: [{ order: 1, book_id: 'nino.book.shape.debug' }, { order: 2, book_id: 'nino.book.shape.debug' }] }, { series_id: 'nino.series.shape-string', volumes: [{ order: '1', book_id: 'nino.book.shape.debug' }] }] }) });
    const shapeStorage = {}, shapeLs = { getItem: k => shapeStorage[k] === undefined ? null : shapeStorage[k], setItem: (k, v) => { shapeStorage[k] = String(v); } };
    const shapeCtx = load('skill-lib.js', { localStorage: shapeLs, fetch: async url => { const value = shapeFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const shapeCollection = await shapeCtx.dispatchTool({ name: 'skill_read', args: { collection_id: 'nino.collection.shape-duplicate' } });
    const shapeGap = await shapeCtx.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.shape-gap' } });
    const shapeDuplicate = await shapeCtx.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.shape-duplicate' } });
    const shapeString = await shapeCtx.dispatchTool({ name: 'skill_read', args: { series_id: 'nino.series.shape-string' } });
    const shapePlan = JSON.parse((await shapeCtx.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    const shapeKinds = shapePlan.issues.map(x => x.kind);
    ok([shapeCollection, shapeGap, shapeDuplicate, shapeString].every(x => x.ok === false), 'archive readers reject duplicate Collection members, duplicate volume books, missing order numbers, and string volume numbers');
    ok(['duplicate_membership', 'volume_order_gap', 'duplicate_volume_book', 'invalid_volume_order'].every(x => shapeKinds.includes(x)), 'read-only repair plan reports each rejected Collection and Series invariant');
    const malformedRegistrationFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'invalid-book-id', path: 'skills/code/debug/debug-loop' }], collections: [], series: [] }) });
    const malformedRegistrationStorage = {}, malformedRegistrationLs = { getItem: k => malformedRegistrationStorage[k] === undefined ? null : malformedRegistrationStorage[k], setItem: (k, v) => { malformedRegistrationStorage[k] = String(v); } };
    const malformedRegistrationCtx = load('skill-lib.js', { localStorage: malformedRegistrationLs, fetch: async url => { const value = malformedRegistrationFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const malformedRegistrationIndex = JSON.parse((await malformedRegistrationCtx.dispatchTool({ name: 'skill_index', args: {} })).result);
    ok(malformedRegistrationIndex.books.some(x => x.legacy && x.path === 'skills/code/debug/debug-loop'), 'an invalid archive record cannot hide an otherwise readable legacy Skill from the index');
    const oversizedFiles = Object.assign({}, files, { './skills/_archive.json': JSON.stringify({ schema_version: 1, books: [{ book_id: 'nino.book.demo.debug', path: 'skills/code/debug/debug-loop' }], collections: [{ collection_id: 'nino.collection.oversized', book_ids: Array(13).fill('nino.book.demo.debug') }], series: [] }) });
    const oversizedStorage = {}, oversizedLs = { getItem: k => oversizedStorage[k] === undefined ? null : oversizedStorage[k], setItem: (k, v) => { oversizedStorage[k] = String(v); } };
    const oversizedCtx = load('skill-lib.js', { localStorage: oversizedLs, fetch: async url => { const value = oversizedFiles[url]; return { ok: value !== undefined, json: async () => value, text: async () => value }; }, dispatchTool: async () => ({ ok: true, result: 'delegated' }), buildSystemPrompt: () => 'BASE' });
    await new Promise(resolve => setTimeout(resolve, 0));
    const oversizedPlan = JSON.parse((await oversizedCtx.dispatchTool({ name: 'skill_repair_plan', args: {} })).result);
    ok(oversizedPlan.issues.some(x => x.kind === 'oversized_collection' && x.recommended_max === 12) && oversizedPlan.mutated === false, 'Archive Self-Healing flags an oversized Collection without rewriting memberships');

  }
  // ---- ไม่มีตัวกันลูปเครื่องมือแล้ว: เรียกซ้ำกี่ครั้งก็ไม่หยุดและไม่มีคำใบ้ ----
  console.log('== no tool loop guard');
  function lg(handler) {
    const c = load('js/loop-guard.js', { session: { files: {}, currentFile: 'app.js' }, orchestratorState: {}, orchestratorRun() {}, dispatchTool: handler });
    c.orchestratorRun();
    return c;
  }
  const tree = lg(async () => ({ ok: true, result: '[repo] app.js' }));
  let last;
  for (let i = 1; i <= 12; i++) last = await tree.dispatchTool({ name: 'gh_tree', args: {} });
  ok(!last.pause && !last.loop_warning && last.result === '[repo] app.js', 'gh_tree เรียกซ้ำ 12 ครั้งยังได้ผลปกติ ไม่หยุด ไม่มีคำใบ้');
  const bad = lg(async () => ({ ok: false, error: 'ไม่พบไฟล์' }));
  let rb; for (let i = 1; i <= 10; i++) rb = await bad.dispatchTool({ name: 'gh_read', args: { path: 'p' + i } });
  ok(!rb.pause && rb.error === 'ไม่พบไฟล์', 'ล้มเหลวติดกันไม่มีเบรกของตัวกันลูป');
  // ---- delegate: ฝากงานเล็กให้โมเดลถูก (skills/code/delegate/qwen-agent) ----
  console.log('== delegate');
  function dg(cfg, files, reply) {
    const calls = [];
    const c = load('js/delegate.js', {
      session: { files: files || {} }, getCfg: () => cfg, AbortController,
      compatProfile: x => ({ label: '9arm', base: 'https://gw.example/v1', key: x.ninearmApiKey, models: ['qwen-x'] }),
      // เลียนแบบ keyedFetch ของ config.js เมื่อค่าไม่ใช่ตัวแทนตู้นิรภัย (ทางเดิม)
      keyedFetch: (url, opts, value, how) => { const h = Object.assign({}, opts.headers || {}); if (how.bearer) h.Authorization = 'Bearer ' + value; return c.fetch(url, Object.assign({}, opts, { headers: h })); },
      dispatchTool: async () => ({ ok: true, result: 'passthrough' }), buildSystemPrompt: () => 'BASE',
      fetch: async (url, opt) => { calls.push({ url, opt, body: JSON.parse(opt.body) }); return reply || { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '<think>hmm</think>ผลลัพธ์' }, finish_reason: 'stop' }], usage: { completion_tokens: 7 } }) }; }
    });
    c.calls = calls; return c;
  }
  const nokey = dg({});
  let d = await nokey.dispatchTool({ name: 'delegate', args: { task: 'x' } });
  ok(d.ok === false && /คีย์/.test(d.error) && !nokey.calls.length, 'ไม่มีคีย์ → บอกให้ทำเอง ไม่ยิงเครือข่าย');
  ok(nokey.buildSystemPrompt() === 'BASE', 'ไม่มีคีย์ → ไม่โฆษณาเครื่องมือในพรอมต์');
  const a9 = dg({ ninearmApiKey: 'k9' }, { 'api.js': 'const A=1;' });
  d = await a9.dispatchTool({ name: 'delegate', args: { task: 'จัดไฟล์', files: ['api.js'] } });
  ok(d.ok && /ผลลัพธ์/.test(d.result) && !/hmm/.test(d.result), 'ตัดบล็อก <think> ออกจากผล');
  ok(/ตรวจผลเอง/.test(d.result), 'ผลทุกครั้งมีคำเตือนให้ตรวจเอง');
  const q = a9.calls[0];
  ok(q.url === 'https://gw.example/v1/chat/completions' && q.opt.headers.Authorization === 'Bearer k9' && q.body.model === 'qwen-x', 'ใช้ 9arm ด้วยคีย์และโมเดลของ 9arm');
  ok(/const A=1;/.test(q.body.messages[1].content) && /FILE: api\.js/.test(q.body.messages[1].content), 'แนบเนื้อไฟล์จากแท็บ Files เข้า prompt');
  ok(a9.buildSystemPrompt().indexOf('delegate {task') > 0, 'มีคีย์ → พรอมต์มีเครื่องมือ delegate');
  ok((await a9.dispatchTool({ name: 'other' })).result === 'passthrough', 'เครื่องมืออื่นผ่านต่อไปตามเดิม');
  const th = dg({ ninearmApiKey: 'k' });
  d = await th.dispatchTool({ name: 'delegate', args: { task: 'ก'.repeat(150000) } });
  ok(d.ok === false && /ใหญ่เกิน/.test(d.error) && !th.calls.length, 'ภาษาไทย 150k ตัวอักษรเกินเพดานบริบท (นับหนักกว่าอังกฤษ)');
  d = await th.dispatchTool({ name: 'delegate', args: { task: 'a'.repeat(150000) } });
  ok(d.ok === true, 'อังกฤษ 150k ตัวอักษรยังพอดี (~37k โทเคน)');
  d = await th.dispatchTool({ name: 'delegate', args: { task: 'ใช้คีย์ ' + 'gh' + 'p_' + 'a'.repeat(36) } });
  ok(d.ok === false && /token|คีย์/.test(d.error), 'พบรูปแบบ token ในงาน → ไม่ส่งออกนอกเครื่อง');
  d = await th.dispatchTool({ name: 'delegate', args: { task: 'x', files: ['none.js'] } });
  ok(d.ok === false && /ไม่พบไฟล์/.test(d.error), 'ไฟล์ที่ไม่มีในแท็บ Files → บอกชัด');
  d = await th.dispatchTool({ name: 'delegate', args: { task: 'x', files: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] } });
  ok(d.ok === false && /ไม่เกิน 8/.test(d.error), 'แนบเกิน 8 ไฟล์ถูกปฏิเสธ');
  const e401 = dg({ ninearmApiKey: 'k' }, {}, { ok: false, status: 401, json: async () => ({ error: { message: 'bad key' } }) });
  d = await e401.dispatchTool({ name: 'delegate', args: { task: 'x' } });
  ok(d.ok === false && /คีย์ไม่ผ่าน/.test(d.error), '401 → บอกว่าคีย์ไม่ผ่าน');
  const e429 = dg({ ninearmApiKey: 'k' }, {}, { ok: false, status: 429, json: async () => ({}) });
  d = await e429.dispatchTool({ name: 'delegate', args: { task: 'x' } });
  ok(d.ok === false && /โควต้า/.test(d.error), '429 → บอกว่าติดโควต้า');

  // ---- Skill.md ในเครื่องต้องรับฉบับใหม่จากรีโป (rev) โดยไม่ทับของที่ใหม่กว่า ----
  console.log('== skill refresh');
  {
    const src = fs.readFileSync(path.join(ROOT, 'js/modes-session.js'), 'utf8');
    const code = src.slice(src.indexOf('window.ninoSkillRefresh = async function'));
    const st = {}, ls = { getItem: k => (st[k] === undefined ? null : st[k]), setItem: (k, v) => { st[k] = String(v); } };
    let skill = 'old', toasts = 0, remote = '# Skill.md\nrev: 2.11.0 x\nbody';
    const c = { localStorage: ls, toast() { toasts++; }, NINO_VERSION: '2.11.0', NINO_BUILD: 1, ninoAgent: { skill: { get: () => skill, set: t => { skill = t; } } }, ninoGH: { configured: () => true, readText: async () => remote } };
    c.window = c; c.self = c; vm.createContext(c); vm.runInContext(code, c);
    ok(await c.ninoSkillRefresh() === true && skill === remote && st['nino-skill-bak'] === 'old' && toasts === 1, 'ฉบับในเครื่องไม่มี rev → ดึงจากรีโป สำรองของเดิมไว้');
    ok(await c.ninoSkillRefresh() === false, 'เลขเวอร์ชัน/build เดิมแล้ว ไม่ยิง GitHub ซ้ำ');
    st['nino-skill-chk'] = ''; skill = '# x\nrev: 2.12.0';
    ok(await c.ninoSkillRefresh() === false && skill === '# x\nrev: 2.12.0', 'ในเครื่องใหม่กว่า → ไม่ทับ');
  }

  // ---- สุขภาพหอสมุด: แดง/เหลือง/เขียว + pointer + ประตูตัดสินใจ ----
  console.log('== library health');
  const LH = load('js/lib-health.js').ninoLibHealth;
  const fx = m => ({ keys: () => Object.keys(m), read: k => (m[k] === undefined ? null : m[k]) });
  const bk = (n, l2, body, sh) => ({ ['skills/c/' + (sh || 's') + '/' + n + '/Skill.md']: '# ' + n + '\n' + l2 + '\n' + (body || ''), ['skills/c/' + (sh || 's') + '/' + n + '/notebook.md']: '# สมุด\n' });
  const GOOD = 'ก่อนแก้ไฟล์ที่ยาวเกิน 300 บรรทัด: แบ่งเป็นช่วงแล้วแก้ทีละช่วง';
  const iss = (m, o) => LH.audit(fx(m), o).issues;
  const has = (m, lvl, re, o) => iss(m, o).some(i => i.level === lvl && re.test(i.msg));
  ok(iss(bk('ok', GOOD)).length === 0, 'เล่มปกติ = สีเขียว ไม่มีข้อติ');
  ok(has(bk('big', GOOD, 'x\n'.repeat(500)), 'red', /ยาว 5\d\d บรรทัด/), 'Skill.md เกิน 500 บรรทัด = สีแดง');
  ok(!has(bk('edge', GOOD, 'x\n'.repeat(497)), 'red', /ยาว/), 'ไม่เกิน 500 บรรทัด ไม่แดง');
  ok(has(bk('mid', GOOD, 'x\n'.repeat(250)), 'yellow', /ยาว 2\d\d บรรทัด/), 'เกิน 200 บรรทัด = สีเหลือง');
  { const m = bk('nonb', GOOD); delete m['skills/c/s/nonb/notebook.md']; ok(has(m, 'red', /ไม่มีสมุดจด/), 'ไม่มี notebook.md = สีแดง'); }
  ok(has(bk('e', ''), 'red', /ว่าง/), 'pointer ว่าง = สีแดง');
  for (const [d, re, why] of [
    ['ปัญหาเดิม: AI สร้างไฟล์ซ้ำไม่รู้จบและผู้ใช้มองไม่เห็นไฟล์', /คำนามกว้าง/, 'ขึ้นต้นด้วยคำนามกว้าง'],
    ['วิธีทำงานกับไฟล์ต่างๆ ให้ถูกต้องและรวดเร็วขึ้นมาก', /คลุมเครือ/, 'คำคลุมเครือ'],
    ['ทำให้ไฟล์ดีขึ้นนิดหน่อยในบางกรณีที่ผู้ใช้อยากได้ผลลัพธ์ที่ถูกต้องและรวดเร็ว ก่อนส่ง', /ท้ายประโยค/, 'ตัวกระตุ้นอยู่ท้ายประโยค'],
    ['เมื่อ' + 'ก'.repeat(150), /ยาว 1\d\d ตัวอักษร/, 'ยาวเกินสารบัญ'],
    ['แก้ไฟล์ (ที่มา 9arm)', /ป้ายที่มา/, 'มีป้ายที่มา']
  ]) ok(has(bk('w', d), 'yellow', re), 'pointer อ่อน → สีเหลือง: ' + why);
  ok(has(bk('d1', GOOD, 'ดู skill_read ghost-book ต่อ'), 'red', /ชี้ไปเล่มที่ไม่มี: ghost-book/), 'สกิลชี้ไปเล่มที่ไม่มี = สีแดง');
  ok(!has(bk('d2', GOOD, 'skill_read {name}'), 'red', /ชี้ไปเล่ม/), 'ตัวแทน {name} ไม่นับ');
  ok(has(bk('d3', GOOD, 'รัน skills/c/s/d3/scripts/x.js'), 'red', /ชี้ไฟล์ที่ไม่มีจริง/), 'path ที่ไม่มีจริง = สีแดง');
  const two = Object.assign({}, bk('aa', GOOD), bk('bb', 'เมื่อผล error ขึ้นเลข 500: เปิดเล่มนี้เพื่อดูข้อความ'));
  ok(has(two, 'yellow', /ไม่มีประตูตัดสินใจ/), 'ชั้นที่มี 2 เล่มแต่ไม่มีประตู = สีเหลือง');
  const gated = Object.assign({ 'skills/_gates.md': '# x\nแก้ไฟล์ | ผล error ขึ้นเลข 500 ในแอป → bb ; แก้หลายจุดในไฟล์เดียว → aa\n' }, two);
  ok(iss(gated).length === 0, 'มีประตูครอบทุกเล่มในชั้น → เขียว');
  ok(has(Object.assign({ 'skills/_gates.md': 'เรื่อง | แก้ไฟล์ใหญ่หลายจุด → aa ; ผล error ขึ้นเลข 500 → nope\n' }, two), 'red', /ชี้เล่มที่ไม่มี: nope/), 'ประตูชี้เล่มที่ไม่มี = สีแดง');
  ok(has(Object.assign({ 'skills/_gates.md': 'เรื่อง | แก้ → aa ; ผล error ขึ้นเลข 500 → bb\n' }, two), 'yellow', /ไม่มีเงื่อนไขที่ชัด/), 'ทางเลือกในประตูไม่มีเงื่อนไขชัด = สีเหลือง');
  ok(has(bk('r', GOOD), 'red', /เกิน 6000/, { root: 'ก'.repeat(6001) }), 'Skill.md ราก > 6000 ตัวอักษร = สีแดง');
  ok(has(bk('r', GOOD), 'yellow', /คลุมเครือ "ตรงเรื่อง"/, { root: '1. เมื่อเริ่ม: มีสกิลตรงเรื่อง → skill_read ก่อนลงมือ' }), 'pointer ใน Skill.md ราก ที่คลุมเครือ = สีเหลือง');
  const rr = LH.audit(fx(bk('big2', GOOD, 'x\n'.repeat(600))));
  const ap = LH.format(rr, { ansi: true }), pl = LH.format(rr, { ansi: false });
  ok(/\x1b\[31m● สีแดง\x1b\[0m/.test(ap), 'โหมดเทอร์มินัล: ผู้ใช้เห็นสีแดง (ANSI 31)');
  ok(/● สีแดง/.test(pl) && !/\x1b/.test(pl), 'โหมดเครื่องมือ: NINO เห็นคำว่า สีแดง ไม่มีรหัสสี');
  { const real = fs.readdirSync(path.join(ROOT, 'skills')); ok(real.length > 0, 'มี skills/ ในรีโปให้ตรวจ'); }

  // ---- ผู้ใช้เรียกสกิลเอง /ชื่อเล่ม ----
  console.log('== user-invoked skill');
  {
    const seen = [], inp = { value: '' }, toasts = [];
    const chr = { mode: 'code' };
    const store = { 'skills/code/debug/debug-mantra/Skill.md': '# debug-mantra\nเมื่อบั๊กทำซ้ำไม่ได้: ท่อง mantra\nCONTENT-MARK\n' };
    const c = load('js/lib-health.js', {
      document: { getElementById: () => inp }, toast: m => toasts.push(m),
      currentCharacter: chr, dispatchTool: async () => ({ ok: true, result: 'passthrough' }),
      ninoLib: { fs: { keys: () => Object.keys(store), read: k => store[k] } },
      handleUserSend: function () { seen.push(inp.value); return Promise.resolve(); }, buildSystemPrompt: () => 'BASE'
    });
    inp.value = '/debug-mantra ช่วยหาบั๊กนี้'; await c.handleUserSend();
    ok(seen[0] === 'ช่วยหาบั๊กนี้' && toasts.length === 1, 'ตัด /ชื่อเล่ม ออกก่อนส่ง และแจ้งผู้ใช้');
    ok(/## SKILL ที่ผู้ใช้เรียกเอง \(\/debug-mantra\)[\s\S]*CONTENT-MARK/.test(c.buildSystemPrompt()), 'เนื้อเล่มถูกแนบเข้าพรอมต์ของงานนี้');
    inp.value = 'ข้อความธรรมดา'; await c.handleUserSend();
    ok(c.buildSystemPrompt().indexOf('CONTENT-MARK') < 0, 'ข้อความถัดไปที่ไม่ใช่ /เล่ม ล้างการแนบ');
    inp.value = '/usr/bin/env ทำอะไร'; await c.handleUserSend();
    ok(seen[2] === '/usr/bin/env ทำอะไร', 'ขึ้นต้นด้วย / แต่ไม่ใช่ชื่อเล่ม → ปล่อยข้อความตามเดิม');
    inp.value = '/debug-mantra'; await c.handleUserSend();
    ok(seen[3] === '(ใช้สกิล debug-mantra)', 'พิมพ์แค่ /ชื่อเล่ม ก็ส่งได้');
    chr.mode = 'roleplay'; inp.value = '/debug-mantra คุยเล่น'; await c.handleUserSend();
    ok(seen[4] === '/debug-mantra คุยเล่น' && c.buildSystemPrompt().indexOf('CONTENT-MARK') < 0, 'โหมดโรลเพลย์ไม่ตีความ /เล่ม');
    const hs = await c.dispatchTool({ name: 'lib_health', args: {} }).catch(e => ({ ok: false, error: String(e) }));
    ok(hs && hs.ok === true && /หอสมุดสกิล/.test(hs.result), 'lib_health ลงทะเบียนในสายเครื่องมือและตอบเป็นข้อความ');
  }

  // ---- แคชพรีฟิกซ์: ส่วนนิ่งบน ส่วนเปลี่ยนทุกรอบท้าย ----
  console.log('== prompt cache');
  {
    const mk = v => 'HEAD static\n## TIER\nT0 act direct.\n\n## X\nstatic X\n\nFACTS:\n' + v.f + '\nEVENTS:\n(none)\nSUMMARIES:\n(none)\nRAG RECALL:\n(none)\nFILES:\nindex.html (' + v.n + ' chars)\n[CURRENT: ' + v.n + ' / TARGET: 0]\nGH rules static\nREPO: ' + v.r + '\nSTAGED: ' + v.s + '\n\n## SKILL.md (ตัวเองเขียน — แนบติดตัว)\n' + v.sk + '\n\n## JOURNAL (สมุดจดงานค้าง — อัปเดต 0 นาทีก่อน)\nงาน: ' + v.j + '\nเสร็จแล้ว: -\nค้าง: -\nโน้ต: -\n\n## TOOLS เพิ่มเติม (static)\nskill index static\nFILES ตอนนี้ (' + v.n + '): ' + v.fl + ' — ห้ามสร้าง\n## แผนที่โค้ด (x)\n- a.js (1 บรรทัด): ' + v.m + '\nทางลัด: edit_batch · undo\n\nstatic tail line';
    const A = { f: 'k=v', n: 10, r: 'ยังไม่โหลด', s: '(none)', sk: '# Skill.md\nrev: 1.0.0\n\n## กฎ\n- a', j: 'งาน A', fl: 'index.html', m: '-' };
    const B = { f: 'k=v2 | x=y', n: 99999, r: '3 โฟลเดอร์', s: 'a.js', sk: A.sk, j: 'งาน B', fl: 'index.html, a.js', m: 'fn1' };
    let PROMPT = '', cfg = { provider: 'gemini', model: 'm1' };
    const toasts = [];
    const pc = load('js/prompt-cache.js', { dispatchTool: async () => ({ ok: true, result: 'passthrough' }), buildSystemPrompt: () => PROMPT, getCfg: () => cfg, toast: m => toasts.push(m), document: { addEventListener() { } } });
    const P = pc.ninoPC;
    const ra = P.arrange(mk(A)), rb = P.arrange(mk(B));
    ok(ra.head === rb.head, 'ค่าที่เปลี่ยนทุกรอบเปลี่ยนไป แต่ส่วนนิ่ง (head) เหมือนเดิมทุกตัวอักษร');
    ok(['facts', 'repo', 'staged', 'journal', 'files', 'codemap', 'skillmd'].every(k => ra.moved[k] === 1), 'จับบล็อกครบ 7 แบบ: ' + Object.keys(ra.moved));
    ok(ra.text.indexOf('static tail line') < ra.text.indexOf(P.tailHead) && ra.text.indexOf('REPO:') > ra.text.indexOf(P.tailHead), 'ข้อความนิ่งอยู่ก่อนหัว CURRENT STATE และ REPO อยู่หลัง');
    ok(ra.text.indexOf('## SKILL.md') < ra.text.indexOf(P.tailHead) && ra.text.indexOf('## SKILL.md') > ra.text.indexOf('static tail line'), 'Skill.md อยู่ชั้นกึ่งนิ่ง (หลังส่วนนิ่ง ก่อนส่วนเปลี่ยนทุกรอบ)');
    ok(P.arrange(ra.text).text === ra.text, 'จัดซ้ำซ้อนสองรอบได้ผลเดิม (ไม่ซ้ำหัว)');
    ok(P.arrange('ไม่มีบล็อกที่รู้จักเลย').text === 'ไม่มีบล็อกที่รู้จักเลย', 'พรอมต์ที่ไม่มีบล็อกให้จับ → คืนตามเดิม ไม่พัง');
    P._reset();
    PROMPT = mk(A); pc.buildSystemPrompt(); PROMPT = mk(B); pc.buildSystemPrompt();
    ok(P.stats().bust === 0 && P.stats().calls === 2, 'เปลี่ยนเฉพาะส่วนเปลี่ยนทุกรอบ → ไม่นับว่าล้างแคช');
    PROMPT = mk(B).replace('static X', 'static Y'); cfg = { provider: 'gemini', model: 'm2' }; pc.buildSystemPrompt();
    const st = P.stats();
    ok(st.bust === 1 && /สลับโมเดล gemini\/m1 → gemini\/m2/.test(st.lastBust.why) && /เปลี่ยนที่ "## X"/.test(st.lastBust.why), 'ส่วนนิ่งเปลี่ยน → นับ 1 ครั้ง พร้อมเหตุผล (สลับโมเดล + หัวข้อที่เปลี่ยน)');
    ok(toasts.some(m => /แคชพรีฟิกซ์ถูกล้าง/.test(m)), 'เตือนผู้ใช้ด้วย toast เมื่อส่วนนิ่งถูกล้าง');
    P._reset();
    PROMPT = mk(A);
    pc.buildSystemPrompt(); P.usage({ promptTokenCount: 100, cachedContentTokenCount: 10, candidatesTokenCount: 5 }); P.usage({ promptTokenCount: 1000, cachedContentTokenCount: 800, candidatesTokenCount: 50 });
    pc.buildSystemPrompt(); P.usage({ prompt_tokens: 500, prompt_tokens_details: { cached_tokens: 400 }, completion_tokens: 10 });
    pc.buildSystemPrompt(); P.usage({ prompt_tokens: 300, prompt_cache_hit_tokens: 250, completion_tokens: 7 });
    pc.buildSystemPrompt(); P.usage({ prompt_tokens: 40, completion_tokens: 1 });
    const us = P.stats().usage;
    ok(us.n === 4 && us.prompt === 1840 && us.cached === 1450 && us.out === 68 && us.silent === 1, 'รวมโทเคนของผู้ให้บริการ 3 รูปแบบ (Gemini/OpenAI/DeepSeek) นับแค่ค่าสุดท้ายของสตรีมต่อครั้ง: ' + JSON.stringify(us));
    ok(/ผู้ให้บริการรายงาน 4 ครั้ง/.test(P.report()) && /79%/.test(P.report()), 'cache_report สรุปเปอร์เซ็นต์แคชจากที่ผู้ให้บริการรายงาน');
    { const cr = await pc.dispatchTool({ name: 'cache_report' }); ok(cr.ok === true && cr.result !== 'passthrough', 'cache_report ลงทะเบียนในสายเครื่องมือ'); }
    P._reset();
    ok(/ไม่มีการเรียกโมเดล/.test(P.report()), 'ยังไม่มีการเรียก → บอกตรงๆ ไม่แต่งตัวเลข');
  }

  // ---- askUser ต้อง fail closed: ไม่มีการยืนยันจริง → ปฏิเสธ ----
  {
    const gaLine = fs.readFileSync(path.join(ROOT, 'github-agent.js'), 'utf8').split('\n').find(l => /^function askUser\(/.test(l));
    const mk = (hcfg) => { const c = { H: hcfg, confirm: undefined }; vm.createContext(c); vm.runInContext(gaLine, c); return c; };
    const noCb = mk({});
    ok(noCb.askUser('x') === false, 'askUser ไม่มี userConfirm และไม่มี confirm → ปฏิเสธ (fail closed)');
    const throws = mk({ userConfirm: () => { throw new Error('boom'); } });
    ok(throws.askUser('x') === false, 'askUser ที่ userConfirm โยน error → ปฏิเสธ');
    const yes = mk({ userConfirm: () => true });
    ok(yes.askUser('x') === true, 'askUser ที่ผู้ใช้ยืนยัน → อนุญาต');
  }
  // ---- ด่านอนุมัติ: ไฟล์ป้องกันมีที่เดียว ----
  console.log('== protected files');
  const gh = load('github-agent.js').ninoGH;
  for (const f of ['android/signing/nino.jks.enc']) ok(gh.isProtected(f) === true, 'ป้องกัน: ' + f);
  for (const f of ['js/ui-render.js', 'Skill.md', 'tools/file-roles.json', 'skills/code/debug/debug-mantra/Skill.md', 'tools/check.js', 'tools/test/web.test.js', 'github-agent.js', '.github/workflows/android.yml']) ok(gh.isProtected(f) === false, 'ไม่ใช่ runtime protected path: ' + f);
  ok(gh.isProtected('./android/signing/nino.jks.enc') === true, 'ตัด ./ นำหน้าก่อนเทียบ');

  // ---- NOW.md: สร้างจากโค้ด ไม่เก่า ----
  console.log('== NOW.md');
  const mn = require(path.join(ROOT, 'tools', 'make-now.js'));
  eq(mn.roleFor({ 'a.js': 'x', 'tools/': 'T', 'tools/ci/': 'CI' }, 'tools/ci/s.sh'), 'CI', 'บทบาทของแฟ้มย่อยที่ลึกกว่าชนะ');
  eq(mn.roleFor({ 'a.js': 'x' }, 'b.js'), null, 'ไฟล์ไม่มีบทบาท = null');
  const nowTxt = mn.build(ROOT);
  ok(nowTxt === mn.build(ROOT), 'สร้างซ้ำได้ผลเดิมทุกไบต์');
  ok(!/ยังไม่มีบทบาท/.test(nowTxt), 'ทุกไฟล์มีบทบาท');
  ok(/gh_commit/.test(nowTxt) && /delegate/.test(nowTxt) && /skill_pull|skill_sync/.test(nowTxt), 'รายการเครื่องมืออ่านจากโค้ดจริง');
  ok(/debug-mantra/.test(nowTxt) && /management-talk/.test(nowTxt), 'สารบัญสกิลอยู่ใน NOW.md');
  ok(/path ที่ตรงกับ PROT/.test(nowTxt) && /critical\/unknown/.test(nowTxt) && /tools\/file-guardrails\.json/.test(nowTxt), 'NOW แยก runtime PROT จาก File Guardrails');
  ok(!/tools\/check\.js, tools\/test\//.test(nowTxt), 'NOW ไม่เหมารวม tools/test/ เป็น protected');
  ok(/exact-head diff-review evidence/.test(nowTxt) && /independent human\/AI review เป็นข้อมูลประกอบ ไม่ใช่ merge gate บังคับ/.test(nowTxt), 'NOW สะท้อนนโยบาย review ที่อนุมัติแล้ว');
  const guardPolicy = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'file-guardrails.json'), 'utf8'));
  ok(/exact-head diff-review evidence/.test(guardPolicy.review_rules.critical) && /not a mandatory merge gate/.test(guardPolicy.review_rules.critical), 'File Guardrails critical review ไม่บังคับ independent review');
  const guardDoc = fs.readFileSync(path.join(ROOT, 'docs', 'FILE_GUARDRAILS.md'), 'utf8');
  ok(/independent human\/AI review เป็นข้อมูลประกอบ ไม่ใช่ merge gate บังคับ/.test(guardDoc) && /not a mandatory merge gate/.test(guardDoc), 'เอกสาร File Guardrails ตรงกับนโยบาย admission');
  const fgModule = require('../file-guardrails.js');
  const fgLoaded = fgModule.load(ROOT);
  const criticalAction = fgModule.classify(fgLoaded.policy, ['tools/test/web.test.js'])[0];
  ok(criticalAction.class === 'critical' && criticalAction.action === 'narrow-diff-tests-exact-head-review-evidence', 'critical classifier uses exact-head review evidence, not independent-review gate');
  ok(fs.readFileSync(path.join(ROOT, 'NOW.md'), 'utf8') === nowTxt, 'NOW.md ในรีโปตรงกับโค้ด (ถ้าไม่ตรงรัน node tools/make-now.js)');

  // ---- ด่านตรวจต้องล้มจริงเมื่อมีคนถอดกลไกความปลอดภัย (mutation) ----
  console.log('== gate mutations');
  {
    const cp = require('child_process'), os = require('os');
    function trial(mut, extra) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-gate-'));
      for (const e of fs.readdirSync(ROOT)) { if (/^(\.git|node_modules|__pycache__|\.pytest_cache|\.mypy_cache|\.ruff_cache)$/.test(e)) continue; fs.cpSync(path.join(ROOT, e), path.join(dir, e), { recursive: true }); }
      const edit = (f, fn) => { const p = path.join(dir, f); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); };
      if (mut) mut(edit, dir);
      const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'check.js'), '--root', dir].concat(extra || ['--strict']), { encoding: 'utf8' });
      fs.rmSync(dir, { recursive: true, force: true });
      return { code: r.status, out: r.stdout };
    }
    const diagnostics = out => out.split(/\r?\n/).filter(line =>
      /✗|NOW\.md|แมนิเฟสต์ไม่ตรง|ไม่มีบทบาท|สารบัญสกิล|CODEMAP|file-roles|protected/.test(line)
    ).join('\n');
    const base = trial(null);
    ok(base.code === 0, 'ต้นฉบับผ่านด่านแบบ --strict' + (base.code ? '\n' + diagnostics(base.out) : ''));
    let r = trial(edit => edit('github-agent.js', s => s.replace('android\\/signing\\/', 'x\\/')));
    ok(r.code === 1 && /หลุดจาก PROT/.test(r.out), 'ถอด android/signing ออกจากไฟล์ป้องกัน → ด่านล้ม');
    r = trial(edit => edit('github-agent.js', s => s.replace("askUser('NINO ขอ commit", "noop('NINO ขอ commit")));
    ok(r.code === 1 && /ด่านอนุมัติ/.test(r.out), 'ถอดกล่องถามผู้ใช้ตอน commit → ด่านล้ม');
    r = trial((edit, dir) => fs.writeFileSync(path.join(dir, 'js', 'zzz-new.js'), 'var zzz=1;'));
    ok(r.code === 1 && /ไม่มีบทบาท/.test(r.out), 'เพิ่มไฟล์ใหม่โดยไม่ลงบทบาท → ด่านล้ม');
    r = trial(edit => edit('Skill.md', s => s + '\nส่ง approved:true ได้'));
    ok(r.code === 1 && /approved:true/.test(r.out), 'Skill.md กลับไปใช้คำอนุมัติเก่า → ด่านล้ม');
    r = trial(edit => edit('Skill.md', s => s + '\n' + 'ก'.repeat(3000)));
    ok(r.code === 1 && /ถูกตัด/.test(r.out), 'Skill.md ยาวเกินที่แนบพรอมต์ได้ → ด่านล้ม');
    r = trial(edit => edit('Skill.md', s => s.replace(/^rev:.*$/m, 'x')));
    ok(r.code === 1 && /rev/.test(r.out), 'Skill.md ไม่มีเลข rev → ด่านล้ม');
    r = trial(edit => edit('self-upgrade.js', s => s.replace("repo: 'NINO'", "repo: 'other'")));
    ok(r.code === 1 && /repo เริ่มต้นไม่ตรง/.test(r.out), 'repo เริ่มต้นสองไฟล์ไม่ตรงกัน → ด่านล้ม');
    r = trial(edit => edit('skills/code/debug/debug-loop/Skill.md', s => s + '\nsh run skills/self-upgrade/scripts/check_syntax.js'));
    ok(r.code === 1 && /อ้างไฟล์ที่ไม่มีจริง/.test(r.out), 'สกิลอ้าง path ที่ไม่มี → ด่านล้ม');
    r = trial(edit => edit('NOW.md', s => s + 'แก้มือ\n'));
    ok(r.code === 1 && /NOW\.md ไม่ตรงกับโค้ด/.test(r.out), 'แก้ NOW.md ด้วยมือ → ด่านแบบ --strict ล้ม');
    r = trial(edit => edit('NOW.md', s => s + 'แก้มือ\n'), []);
    ok(r.code === 0 && /เก่ากว่าโค้ด/.test(r.out),
      'แบบปกติ (CI) NOW.md เก่าแค่เตือน ไม่ทำให้ pipeline ล้ม' + (r.code ? '\n' + diagnostics(r.out) : ''));
    r = trial((edit, dir) => fs.rmSync(path.join(dir, 'skills', 'code', 'debug', 'debug-mantra', 'notebook.md')));
    ok(r.code === 1 && /notebook\.md/.test(r.out), 'เล่มสกิลไม่มีสมุดจดคู่ → ด่านล้ม');
  }

  console.log('== chat memory retention (latest 10 + long-range recall)');
  const memoryTest = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'chat-memory.test.js')], { cwd: ROOT, encoding: 'utf8' });
  if (memoryTest.status !== 0) console.log((memoryTest.stdout || '') + (memoryTest.stderr || ''));
  ok(memoryTest.status === 0, 'chat-memory regression suite passes (latest-10 window, long-range recall, and prompt budget)');

  console.log('== Home character offline chat contract');
  const homeHtml = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/home/index.html'), 'utf8');
  const homeKt = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/app/nino/HomeActivity.kt'), 'utf8');
  const homeManifest = fs.readFileSync(path.join(ROOT, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  ok(/id="home-chat-bubble"/.test(homeHtml), 'Home has the character speech bubble');
  ok(/id="home-chat-input"/.test(homeHtml) && /id="home-chat-send"/.test(homeHtml), 'Home has a keyboard composer and send action');
  ok(/function sendHomeChat/.test(homeHtml) && /function startHomeModelDownload/.test(homeHtml), 'Home routes messages and explicit model downloads');
  ok(/fun llmStatus\(/.test(homeKt) && /fun llmDownload\(/.test(homeKt) && /fun llmLoad\(/.test(homeKt) && /fun llmChat\(/.test(homeKt), 'HomeActivity exposes the existing native LLM operations');
  ok(/android:windowSoftInputMode="adjustResize"/.test(homeManifest), 'Android Home resizes above the software keyboard');
  ok(/frame-src 'none'/.test(homeHtml), 'Home WebView blocks untrusted frames from reaching the native bridge');

  // Browser workflow installs Playwright + Chromium; other runners keep this suite dependency-free.
  let browserReady = false;
  const playwrightCandidates = ['playwright', '/opt/npm-tools/node_modules/playwright',
    path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')];
  for (const candidate of playwrightCandidates) {
    try {
      const pw = require(candidate);
      if (pw.chromium && fs.existsSync(pw.chromium.executablePath())) { browserReady = true; break; }
    } catch (e) { /* Playwright is optional outside the browser CI runner. */ }
  }
  if (browserReady) {
    console.log('== Home character chat browser regression');
    const homeBrowser = require('child_process').spawnSync(process.execPath,
      [path.join(__dirname, 'home-chat.test.js')], { cwd: ROOT, encoding: 'utf8' });
    if (homeBrowser.status !== 0) console.log((homeBrowser.stdout || '') + (homeBrowser.stderr || ''));
    ok(homeBrowser.status === 0, 'Home offline chat browser flow passes (download → load → streamed local reply)');
  } else {
    console.log('  (skip: Playwright/Chromium not installed in this runner)');
  }


  console.log('== NINO machine-readable System Map');
  {
    const mapGen = require('../gen-codemap');
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'nino-system-map-'));
    const put = (p, s) => { const target = path.join(tmp, p); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, s); };
    put('tools/file-roles.json', JSON.stringify({ 'js/': 'app code', 'tools/': 'tooling' }));
    put('tools/lanes.json', JSON.stringify({ lanes: { app: { owner: 'ChatGPT', paths: ['js/**'] }, ci: { owner: 'Claude', paths: ['.github/workflows/**'] } } }));
    put('index.html', '<script src="js/a.js"></script><script src="js/b.js"></script>');
    put('js/a.js', 'function alpha() {}');
    put('js/b.js', "const alpha = require('./a');\nfunction beta() {}");
    put('skills/manifest.json', JSON.stringify(['skills/code/demo/Skill.md', 'skills/code/demo/notebook.md', 'skills/code/demo/docs.md']));
    put('skills/_gates.md', 'demo | use demo skill');
    put('skill-lib.js', "async function seed(){var r=await fetch('./skills/manifest.json');}");
    put('js/lib-health.js', 'function audit(fs){var books=fs.keys();}');
    put('.git/objects/ignored.js', 'function shouldNotIndexGit() {}');
    put('node_modules/pkg/index.js', 'function shouldNotIndexDependency() {}');
    put('build/generated.js', 'function shouldNotIndexBuild() {}');
    put('skills/code/demo/Skill.md', '# demo\nUse for tests.');
    put('skills/code/demo/notebook.md', '# notes');
    put('skills/code/demo/docs.md', '# reference');
    const graph = mapGen.buildGraph(tmp);
    ok(graph && graph.schema_version === 1, 'System Map declares schema version 1');
    ok(graph.nodes.some(n => n.id === 'skill:skills/code/demo/Skill.md'), 'System Map indexes Skill books from skills manifest');
    ok(graph.edges.some(e => e.type === 'has_notebook' && e.from === 'skill:skills/code/demo/Skill.md' && e.to === 'artifact:skills/code/demo/notebook.md'), 'System Map links each Skill to its notebook');
    ok(graph.edges.some(e => e.type === 'routes_to' && e.from === 'skill-router:skills/_gates.md' && e.to === 'skill:skills/code/demo/Skill.md'), 'System Map turns explicit skill gate mentions into evidence-linked routing edges');
    ok(graph.nodes.some(n => n.id === 'artifact:skills/manifest.json' && n.entries === 3), 'System Map models the manifest as a bounded inventory source');
    ok(graph.edges.some(e => e.type === 'seeds_from' && e.from === 'file:skill-lib.js' && e.to === 'artifact:skills/manifest.json'), 'System Map connects the existing Skill runtime to its manifest');
    ok(graph.edges.some(e => e.type === 'loads_from_manifest' && e.from === 'file:skill-lib.js' && e.to === 'skill:skills/code/demo/Skill.md'), 'System Map links Skill runtime loading to manifest-listed books');
    ok(graph.edges.some(e => e.type === 'audits_skill' && e.from === 'file:js/lib-health.js' && e.to === 'skill:skills/code/demo/Skill.md'), 'System Map links the existing library health audit to Skill books');
    ok(graph.edges.some(e => e.type === 'loads_before' && e.from === 'file:js/a.js' && e.to === 'file:js/b.js'), 'System Map records observed index.html script load order');
    ok(graph.edges.some(e => e.type === 'requires' && e.from === 'file:js/b.js' && e.to === 'file:js/a.js' && e.evidence.specifier === './a'), 'System Map resolves static relative CommonJS module dependencies');
    const a = graph.nodes.find(n => n.id === 'file:js/a.js');
    ok(a && a.role === 'app code' && a.lane && a.lane.owner === 'ChatGPT', 'System Map attaches file role and declared lane metadata');
    ok(graph.limitations.some(s => /Static CommonJS require\(\), ESM import\/export, unique Kotlin imports, and HTML script references/i.test(s) && /not proof of runtime execution/i.test(s)), 'System Map explicitly distinguishes static CommonJS/ESM/Kotlin/HTML references from runtime execution');
    eq(JSON.stringify(graph), JSON.stringify(mapGen.buildGraph(tmp)), 'System Map output is deterministic for identical source files');
    const graphIds = new Set(graph.nodes.map(n => n.id));
    ok(graph.edges.every(e => graphIds.has(e.from) && graphIds.has(e.to)), 'System Map edges always reference existing nodes');
    ok(!graph.nodes.some(n => /\.git\/|node_modules\/|build\//.test(n.path || '')), 'System Map excludes VCS, dependency, and generated build trees');
    fs.rmSync(tmp, { recursive: true, force: true });
    const live = mapGen.buildGraph(ROOT);
    const liveSkills = live.nodes.filter(n => n.type === 'skill');
    const currentManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'skills/manifest.json'), 'utf8'));
    const currentSkillCount = currentManifest.filter(p => p.endsWith('/Skill.md') && p.split('/').length === 5).length;
    ok(liveSkills.length === currentSkillCount, 'live System Map indexes every current Skill book from the current manifest');
    const ninoEntpPath = 'skills/system/repo-self/nino-entp/Skill.md';
    ok(liveSkills.some(n => n.id === 'skill:' + ninoEntpPath), 'live System Map indexes the new NINO-ENTP Skill book');
    const gideonPath = 'skills/system/repo-self/gideon-mirror-entp/Skill.md';
    ok(liveSkills.some(n => n.id === 'skill:' + gideonPath), 'live System Map indexes the separate Gideon Mirror ENTP Skill book');
    ok(live.edges.some(e => e.type === 'routes_to' && e.to === 'skill:' + gideonPath),
      'live System Map routes reflective thinking requests to Gideon Mirror ENTP');
    ok(live.edges.some(e => e.type === 'routes_to' && e.to === 'skill:' + ninoEntpPath),
      'live System Map routes product strategy tasks to NINO-ENTP');
    ok(!live.nodes.some(n => n.type === 'integrity_warning'), 'live System Map finds all paired Skill notebooks');
    ok(live.nodes.some(n => n.id === 'file:skill-lib.js') && live.nodes.some(n => n.id === 'file:js/lib-health.js'),
      'live System Map reuses the existing Skill loader and health checker');
    ok(live.nodes.some(n => n.id === 'file:house/coordinator.js') &&
      live.nodes.some(n => n.id === 'file:house/conversation-bus.js') &&
      live.nodes.some(n => n.id === 'file:mim/engine/02-brain-registry.js') &&
      live.nodes.some(n => n.id === 'file:android/app/src/main/java/app/nino/BridgeRequestRegistry.kt'),
      'live System Map includes the merged PR #205 House, Multi-Brain and Android safety foundations');
    ok(live.edges.some(e => e.type === 'routes_to'), 'live System Map exposes existing skill gate routes');
    ok(live.edges.some(e => e.type === 'seeds_from' && e.from === 'file:skill-lib.js'), 'live System Map connects the actual Skill loader');
    ok(live.edges.some(e => e.type === 'audits_skill' && e.from === 'file:js/lib-health.js'), 'live System Map connects the actual Skill health checker');
    ok(live.edges.some(e => e.type === 'requires' && e.from === 'file:house/coordinator.js' && e.to === 'file:house/coordination-model.js'), 'live System Map exposes House coordinator task-contract dependency');
  }


  console.log('== same-task collaboration invariants');
  {
    const laneConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/lanes.json'), 'utf8'));
    const collaboration = laneConfig.collaboration || {};
    const peers = new Set(collaboration.participants || []);
    for (const peer of ['ChatGPT', 'Claude', 'Terminal Agent', 'PR #205-native systems']) {
      ok(peers.has(peer), 'same-task peer registry preserves first-class participant: ' + peer);
    }
    ok(/ระดับเดียวกัน/.test(collaboration.participant_policy || '') && /ห้ามอนุมานสิทธิ์/.test(collaboration.participant_policy || ''),
      'participant policy preserves equal standing without trusting shared GitHub login');
    const requiredContract = ['task_id', 'objective', 'acceptance_criteria', 'base_sha', 'target_branch'];
    for (const key of requiredContract) {
      ok((collaboration.task_contract || []).includes(key), 'same-task contract retains required field: ' + key);
    }
    ok(/same task|objective เดียวกัน/i.test(collaboration.objective_policy || '') &&
      /ห้ามแยก/.test(collaboration.objective_policy || ''),
      'collaboration policy forbids splitting one objective into separate tasks');
    ok(/งานเดียวกัน/.test(collaboration.parallel_policy || '') &&
      /ตรวจทาน/.test(collaboration.parallel_policy || ''),
      'parallel policy requires shared-objective cross-review');
    ok(/exact same head SHA/.test(collaboration.verification_policy || ''),
      'verification policy binds all evidence to the exact same head SHA');
    const lifecycle = ['posted', 'fetched', 'injected', 'acknowledged', 'completed'];
    ok(lifecycle.every(state => (collaboration.shared_transport || '').includes(state)),
      'shared transport distinguishes every delivery lifecycle state');
    for (const [name, lane] of Object.entries(laneConfig.lanes || {})) {
      const description = lane.collaborators || '';
      ok(['ChatGPT', 'Claude', 'Terminal Agent', 'PR #205-native systems'].every(peer => description.includes(peer)),
        'technical path group ' + name + ' keeps every peer at equal standing');
      ok(description.includes('ไม่ใช่เจ้าของ task'),
        'technical path group ' + name + ' cannot become task ownership');
      ok(Array.isArray(lane.paths) && lane.paths.length > 0,
        'technical path group ' + name + ' has explicit path patterns');
    }
  }


  console.log('== orchestrator creator intent ingress guard');
  {
    let orch, routed = '', capturedIntent = null, ghTouches = 0;
    const gh = {
      wantsGH() { ghTouches++; return true; },
      resetTurn() {},
      setActive() {},
      ensureTree: async function () {},
      setHooks() {}
    };
    orch = load('js/orchestrator-tools.js', {
      ninoGH: gh,
      ninoFocusChat: {
        chatTurn: async function (text) {
          routed = text;
          capturedIntent = orch.ninoCreatorIntent;
          return { reply: 'handled by chat path', done: true };
        }
      }
    });
    const result = await orch.orchestratorRun('How do I upgrade ChatGPT Free?');
    eq(routed, 'How do I upgrade ChatGPT Free?', 'orchestrator hands product-only request to the chat handler');
    eq(ghTouches, 0, 'product-only request is stopped before GitHub routing or tree access');
    eq(capturedIntent && capturedIntent.target, 'CHATGPT_PRODUCT', 'temporary intent envelope identifies the product target');
    eq(capturedIntent && capturedIntent.mutationAllowed, false, 'product-only request explicitly denies NINO mutation');
    eq(orch.ninoCreatorIntent, null, 'temporary intent envelope is cleared after chat handoff');
    eq(result.reply, 'handled by chat path', 'orchestrator returns the chat handler result');
  }
  
    console.log('== pull-request merge readiness');
  {
    const mergeGuard = require('../merge-guard.js');
    const baseSha = 'a'.repeat(40);
    const valid = { state: 'open', draft: false, changed_files: 2, ahead_by: 1, behind_by: 0, base_sha: baseSha, merge_base_sha: baseSha };
    ok(mergeGuard.judgePullRequest(valid).ok, 'open, ready PR passes only when current base is proven as its merge ancestor');
    ok(!mergeGuard.judgePullRequest(Object.assign({}, valid, { draft: true })).ok, 'draft PR cannot pass merge metadata gate');
    ok(!mergeGuard.judgePullRequest(Object.assign({}, valid, { state: 'closed' })).ok, 'closed PR cannot pass merge metadata gate');
    ok(!mergeGuard.judgePullRequest(Object.assign({}, valid, { changed_files: 0 })).ok, 'empty PR cannot pass merge metadata gate');
    ok(!mergeGuard.judgePullRequest(Object.assign({}, valid, { changed_files: null })).ok, 'unknown changed-file count fails closed');
    ok(!mergeGuard.judgePullRequest(Object.assign({}, valid, { behind_by: 1 })).ok, 'PR behind its current base cannot pass merge readiness');
    ok(!mergeGuard.judgePullRequest(Object.assign({}, valid, { merge_base_sha: 'b'.repeat(40) })).ok, 'diverged ancestry cannot pass merge readiness');
    ok(mergeGuard.REQUIRED_CHECKS.includes('Android APK') && !mergeGuard.OPTIONAL_CHECKS.has('Android APK'), 'production APK remains required');
    ok(mergeGuard.OPTIONAL_CHECKS.has('OTA web bundle'), 'OTA publication remains advisory');
    const guardShell = fs.readFileSync(path.join(ROOT, 'tools/merge-guard.sh'), 'utf8');
    ok(guardShell.includes('compare/$BASE...$SHA') && guardShell.includes('--merge-base-sha="$MERGE_BASE_SHA"') && guardShell.includes('--paginate --slurp'),
      'merge guard proves current-base ancestry and fetches every exact-head check page');
    ok(!guardShell.includes('PR" = "291') && !guardShell.includes('js/*|'),
      'merge guard has no historical PR bypass and does not make every JS-only change wait for emulator diagnostics');
  }

  await require('./claude-session-bridge.test.js').run();

  // Repository-work Council contracts run in the existing trusted browser test lane.
  require('../../house/clone-thinking-personas.test.js');
  require('../../house/clone-thinking-adapter.test.js');
  require('../../house/clone-thinking-bus-adapter.test.js');
  require('../../house/repo-work-council.test.js');

  console.log('== spam and gambling promotion guard');
  {
    const guard = require(path.join(ROOT, 'js/spam-guard.js'));
    const singleKeyword = guard.classify({ src: 'DuckDuckGo', title: 'โบนัสทั่วไป', text: 'คำอธิบายทั่วไป', url: 'https://example.org/info' }, 'ค้นข้อมูล');
    ok(singleKeyword.quarantine === false, 'one gambling-adjacent phrase is not sufficient to quarantine');
    const promo = guard.classify({
      src: 'DuckDuckGo', title: 'เว็บพนัน รับโบนัสทั่วไป โบนัสฝากแรก',
      text: 'สมัครเลย คลิกที่นี่ ฝากเงินวันนี้', url: 'https://promo.example.invalid/?aff_id=123'
    }, 'ค้นหา');
    ok(promo.category === 'gambling_promotion' && promo.quarantine === true,
      'multi-family gambling promotion with CTA and affiliate link is quarantined');
    const highConfidence = guard.classify({
      src: 'AdNetwork', title: 'Sponsored bonus offer',
      text: 'Exclusive offer. Claim bonus now, click here, sign up, limited time only. Affiliate partner.',
      url: 'https://promo.example.invalid/?aff_id=234'
    }, 'product information');
    ok(highConfidence.category === 'high_confidence_spam' && highConfidence.quarantine === true,
      'high classifier score is not mislabeled as a confirmed source-level incident');
    const research = guard.classify({
      src: 'Wikipedia', title: 'รายงานวิจัยปัญหาการพนันออนไลน์',
      text: 'การป้องกัน ผลกระทบทางสาธารณสุข และแนวทางบำบัดผู้มีปัญหาการพนัน',
      url: 'https://example.org/research'
    }, 'วิจัยการป้องกันการพนัน');
    ok(research.quarantine === false && research.educational_context === true,
      'anti-gambling and public-health research is preserved');
    const queryEvasion = guard.classify({
      src: 'Unknown', title: 'Casino welcome bonus',
      text: 'Sign up now, deposit today, claim your free casino credits',
      url: 'https://promo.example.invalid/?aff_id=123'
    }, 'academic research about gambling prevention');
    ok(queryEvasion.quarantine === true && queryEvasion.category === 'gambling_promotion',
      'educational wording in the query cannot whitelist an unrelated promotional result');
    const ordinary = guard.classify({
      src: 'Example', title: 'คู่มือความปลอดภัยเว็บ',
      text: 'บทความให้ความรู้ ไม่มีลิงก์สมัครหรือคำชักชวน', url: 'https://example.org'
    }, 'ความปลอดภัย');
    ok(ordinary.quarantine === false, 'ordinary informational result is preserved');
    const filtered = guard.filter([
      { src: 'A', title: 'คาสิโน สมัครเลย', text: 'ฝากเงิน รับโบนัส', url: 'https://casino.example.invalid/?ref=abc' },
      { src: 'B', title: 'กฎหมายป้องกันการพนัน', text: 'รายงานเพื่อการศึกษา', url: 'https://law.example.org' }
    ], 'ข่าวกฎหมาย');
    ok(filtered.items.length === 1 && filtered.quarantined.length === 1 &&
      filtered.items[0].src === 'B', 'filter returns only safe items and a redacted quarantine record');
    ok(JSON.stringify(filtered.quarantined).indexOf('casino.example') < 0,
      'quarantine telemetry does not expose the suspicious destination URL');
  }

  console.log('== external build dependency integrity');
  {
    const build = fs.readFileSync(path.join(ROOT, 'tools/ci/prepare-web.sh'), 'utf8');
    const start = build.indexOf('# Tailwind is a pinned build-time dependency.');
    const end = build.indexOf('bash "$REPO/tools/ci/build-nds.sh"', start);
    const block = start >= 0 && end > start ? build.slice(start, end) : '';
    ok(block.includes('TW_SHA256="7d24f7fa191d2193b78cd5f5a42a6093e14409521908529f42d80b11fde1f1d4"') &&
      block.includes('sha256sum --check --status'), 'Tailwind binary uses a pinned SHA-256 verified before execution');
    ok(block.indexOf('sha256sum --check --status') >= 0 && block.indexOf('sha256sum --check --status') < block.indexOf('chmod 0555'),
      'downloaded binary is verified before executable permission is granted');
    ok(block.includes('--proto-redir') && block.includes('--max-filesize 60000000'),
      'download enforces HTTPS redirects and a bounded artifact size');
    ok(!block.includes('keeping the CDN') && !block.includes('|| true'),
      'download or CSS generation failures cannot silently fall back to a remote runtime script');
    ok(block.includes('runtime Tailwind CDN reference remains') && block.includes('exit 1'),
      'packaged web tree fails if any runtime CDN script reference remains');
  }

  console.log('== third-party frame and mirror boundaries');
  {
    const site168 = fs.readFileSync(path.join(ROOT, 'js/site168.js'), 'utf8');
    const zombie = fs.readFileSync(path.join(ROOT, 'js/zombie.js'), 'utf8');
    ok(site168.includes('sandbox="allow-scripts"') &&
      site168.includes("frame.setAttribute('sandbox','allow-scripts allow-forms allow-popups')") &&
      !site168.includes("removeAttribute('sandbox')"),
      '168ro remote content never removes its iframe sandbox');
    ok(zombie.includes('sandbox="allow-scripts allow-forms allow-popups"') &&
      !zombie.includes('allow-same-origin') && !zombie.includes('clipboard-write'),
      'Zombie Warehouse runs without same-origin or clipboard access to the app');
    for (const [file, host] of [
      ['tools/mirror-168ro.sh', '168ro.online'],
      ['tools/mirror-zombie.sh', 'zombie-warehouse.onrender.com']
    ]) {
      const mirror = fs.readFileSync(path.join(ROOT, file), 'utf8');
      ok(mirror.includes('HOST="' + host + '"') && mirror.includes('--https-only') &&
        mirror.includes('--max-redirect=0') && mirror.includes('--quota=250m'),
        file + ' pins the HTTPS host, blocks redirects and caps the mirror size');
      ok(!/wget .*\|\| echo/.test(mirror) && mirror.includes('existing mirror remains untouched'),
        file + ' fails closed on download errors without replacing the previous copy');
    }
  }

  console.log('== classifier phrase redaction');
  {
    const needle = String.fromCodePoint(0x0e40, 0x0e04, 0x0e23, 0x0e14, 0x0e34, 0x0e15, 0x0e1f, 0x0e23, 0x0e35);
    const sources = [
      'js/spam-guard.js',
      'house/spam-indicators.json',
      'house/security-threats.json',
      'tools/test/web.test.js'
    ].map(p => fs.readFileSync(path.join(ROOT, p), 'utf8'));
    ok(sources.every(s => !s.includes(needle)), 'raw classifier phrases stay out of source and diagnostic fixtures');
    const data = ['house/spam-indicators.json', 'house/security-threats.json']
      .map(p => JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))));
    ok(data.some(s => s.includes(needle)), 'JSON Unicode escapes preserve the original classifier values at runtime');
  }

  console.log('== shared spam guard is loaded before the web search pipeline');
  {
    const html = fs.readFileSync(path.join(ROOT, 'chat.html'), 'utf8');
    ok(html.indexOf('./js/spam-guard.js') >= 0 &&
      html.indexOf('./js/spam-guard.js') < html.indexOf('./js/research.js') &&
      html.indexOf('./js/spam-guard.js') < html.indexOf('./js/web-search.js'),
      'chat loads the spam guard before research and web-search consumers');
  }

  console.log('\npassed ' + pass + ', failed ' + fail);
  process.exit(fail ? 1 : 0);
})();

