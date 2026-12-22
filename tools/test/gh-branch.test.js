/* กติกา branch ของ NINO (github-agent.js): gh_commit ใช้ branch nino/* ได้เท่านั้น และ gh_pr ปฏิเสธ main
   ไม่ใช้เครือข่ายจริง: เทสต์เฉพาะเส้นทางที่ตรวจชื่อ branch ก่อนเรียก API
   รัน: node tools/test/gh-branch.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const SRC = path.resolve(__dirname, '../../github-agent.js');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

const store = {};
const ctx = {
  console,
  setTimeout, clearTimeout,
  Promise, JSON, Math, Date, Object, Array, String, Number, RegExp, Error,
  encodeURIComponent, decodeURIComponent,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
  },
  window: {},
  addEventListener: () => {},
  removeEventListener: () => {},
};
ctx.window = ctx;
vm.createContext(ctx);
// github-agent.js อยู่ใน IIFE: เทสต์เติมบรรทัดเปิดเผย T และ workTarget ก่อนปิด IIFE (ในสำเนาในหน่วยความจำเท่านั้น)
const src = fs.readFileSync(SRC, 'utf8');
const cut = src.lastIndexOf('})();');
if (cut < 0) throw new Error('ไม่พบจุดปิด IIFE ของ github-agent.js');
vm.runInContext(src.slice(0, cut) + 'window.__t = { T: T, workTarget: workTarget, authorizeMutation: authorizeMutation };' + src.slice(cut), ctx, { filename: 'github-agent.js' });
const t = ctx.window.__t;
store['nino-gh-config'] = JSON.stringify({ owner: 'NINO-MARIO', repo: 'NINO', branch: 'main', token: 'test-only' });

// CIP mutation authorization is independent of model-generated tool arguments.
const validIntent = {
  schemaVersion: 1, source: 'orchestrator-user-turn', instructionRaw: 'Implement CIP guard in NINO',
  intentClass: 'TASK', mutationAllowed: true, authorization: 'explicit-current-turn',
  target: { type: 'NINO_PROJECT', repository: 'nino-mario/nino', branch: 'main' },
  allowedActions: ['gh_edit', 'gh_commit'],
  approvalBinding: { repository: 'nino-mario/nino', branch: 'main', instructionRaw: 'Implement CIP guard in NINO', allowedActions: ['gh_edit', 'gh_commit'] }
};
ok(t.authorizeMutation('gh_tree', null).allowed === true, 'read-only GitHub tools do not require mutation authorization');
ok(t.authorizeMutation('gh_unclassified_future_tool', null).allowed === false, 'unclassified GitHub tools fail closed instead of inheriting read-only access');
ok(t.authorizeMutation('toString', null).allowed === false, 'inherited Object prototype names are not treated as read-only tools');
ok(t.authorizeMutation('__proto__', null).allowed === false, 'prototype keys cannot bypass the GitHub tool classification');
ok(t.authorizeMutation('gh_edit', null).allowed === false, 'write tool fails closed without creator intent');
ok(t.authorizeMutation('gh_edit', validIntent).allowed === true, 'current-turn NINO task permits explicitly listed action');
ok(t.authorizeMutation('gh_edit', { ...validIntent, approvalBinding: { ...validIntent.approvalBinding, allowedActions: ['gh_edit'] } }).allowed === false, 'mismatched intent and approval allowlists are denied');
ok(t.authorizeMutation('gh_edit', { ...validIntent, allowedActions: ['gh_edit', 'gh_edit', 'gh_commit'], approvalBinding: { ...validIntent.approvalBinding, allowedActions: ['gh_edit', 'gh_edit', 'gh_commit'] } }).allowed === false, 'duplicate action allowlist entries are denied');
ok(t.authorizeMutation('gh_delete', validIntent).allowed === false, 'tool not listed in creator scope is denied');
ok(t.authorizeMutation('gh_edit', { ...validIntent, target: { type: 'NINO_PROJECT', repository: 'other/repo', branch: 'main' } }).allowed === false, 'different repository target is denied');
ok(t.authorizeMutation('gh_edit', { ...validIntent, target: { type: 'NINO_PROJECT', repository: 'nino-mario/nino', branch: 'feature' } }).allowed === false, 'different base branch target is denied');
ok(t.authorizeMutation('gh_commit', { ...validIntent, intentClass: 'PROPOSAL' }).allowed === false, 'proposal cannot authorize a commit');
ok(t.authorizeMutation('gh_commit', { ...validIntent, authorization: 'none' }).allowed === false, 'missing explicit authorization is denied');
ok(t.authorizeMutation('gh_push', validIntent).allowed === false, 'staging permission must be listed separately');
let directStageDenied = false;
try { ctx.window.ninoGH.stageText('README.md', 'test'); } catch (e) { directStageDenied = /CIP/.test(String(e.message)); }
ok(directStageDenied, 'direct stageText call without a current-turn envelope is denied');

// ตั้งค่า GitHub ในตัวจำลอง (ไม่ใส่ token จริง)
const c = { owner: 'NINO-MARIO', repo: 'NINO', branch: 'main', token: 'test-only' };

// 1) workTarget: ค่าว่าง = main, nino/* ผ่าน, อย่างอื่นไม่ผ่าน
ok(t.workTarget(undefined, c).name === 'main', 'ค่าว่างคือ main');
ok(t.workTarget({}, c).name === 'main', 'ไม่มี branch คือ main');
ok(t.workTarget({ branch: 'nino/fix-header-1a' }, c).name === 'nino/fix-header-1a', 'nino/* ผ่าน');
ok(t.workTarget({ branch: 'nino/a/b.c_d-1' }, c).name === 'nino/a/b.c_d-1', 'nino/* ที่มี / . _ - ผ่าน');
ok(!!t.workTarget({ branch: 'main' }, c).error, 'main ตรง ๆ ต้องถูกปฏิเสธ');
ok(!!t.workTarget({ branch: 'feature/x' }, c).error, 'branch ที่ไม่ขึ้นต้น nino/ ต้องถูกปฏิเสธ');
ok(!!t.workTarget({ branch: 'nino/../main' }, c).error, 'path traversal ต้องถูกปฏิเสธ');
ok(!!t.workTarget({ branch: 'nino/a//b' }, c).error, 'ทับซ้อนสองตัวต้องถูกปฏิเสธ');
ok(!!t.workTarget({ branch: 'nino/a/' }, c).error, 'ลงท้ายด้วย / ต้องถูกปฏิเสธ');
ok(!!t.workTarget({ branch: 'nino/ตัวอักษรไทย' }, c).error, 'อักขระนอกชุดต้องถูกปฏิเสธ');
ok(!!t.workTarget({ branch: 'nino/' + 'x'.repeat(90) }, c).error, 'ชื่อยาวเกิน 80 ต้องถูกปฏิเสธ');

// 2) gh_pr ต้องปฏิเสธก่อนเรียก API: branch เป็น main, ว่าง, ไม่ใช่ nino/, หรือไม่มี title
function pr(args) { return t.T.gh_pr(args); }
store['nino-gh-config'] = JSON.stringify(c);
(async () => {
  const r1 = await pr({ branch: 'main', title: 't' });
  ok(r1.ok === false, 'gh_pr ไม่รับ main');
  const r2 = await pr({ title: 't' });
  ok(r2.ok === false, 'gh_pr ไม่มี branch และไม่มี workBranch ต้องปฏิเสธ');
  const r3 = await pr({ branch: 'feature/x', title: 't' });
  ok(r3.ok === false, 'gh_pr ไม่รับ branch นอก nino/');
  const r4 = await pr({ branch: 'nino/x' });
  ok(r4.ok === false && /title/.test(String(r4.error)), 'gh_pr ต้องมี title');
  const denied = await ctx.window.ninoGH.run('gh_pr', { branch: 'nino/test', title: 'test' });
  ok(denied.ok === false && /CIP/.test(String(denied.error)), 'gh.run blocks PR creation without a per-turn creator authorization envelope');
  const deniedCommit = await ctx.window.ninoGH.run('gh_commit', { message: 'test' });
  ok(deniedCommit.ok === false && /CIP/.test(String(deniedCommit.error)), 'gh.run blocks commits without a per-turn creator authorization envelope');
  const originalCreate = t.T.gh_create;
  let mkdirMarker = null;
  t.T.gh_create = async args => { mkdirMarker = args; return { ok: true, result: 'marker staged', error: null }; };
  const mkdirResult = await t.T.gh_mkdir({ path: 'docs/new-folder/' });
  ok(mkdirResult.ok && mkdirMarker && mkdirMarker.path === 'docs/new-folder/.gitkeep' && mkdirMarker.content === '\n',
    'gh_mkdir delegates to guarded create with a non-empty marker');
  t.T.gh_create = originalCreate;
  const mkdirIntent = { ...validIntent, allowedActions: ['gh_mkdir'], approvalBinding: { ...validIntent.approvalBinding, allowedActions: ['gh_mkdir'] } };
  ctx.window.ninoCreatorIntent = mkdirIntent;
  let routed = null;
  const originalMkdir = t.T.gh_mkdir;
  t.T.gh_mkdir = async args => { routed = args; return { ok: true, result: 'directory staged', error: null }; };
  const authorizedMkdir = await ctx.window.ninoGH.run('gh_mkdir', { path: 'docs/new-folder' });
  ok(authorizedMkdir.ok && routed && routed.path === 'docs/new-folder',
    'gh.run authorizes and executes gh_mkdir with its own action binding');
  ctx.window.ninoCreatorIntent = null;
  t.T.gh_mkdir = originalMkdir;

  console.log(`gh-branch: ผ่าน ${pass} ไม่ผ่าน ${fail}`);
  process.exit(fail ? 1 : 0);
})();
