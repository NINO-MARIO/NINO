#!/usr/bin/env node
/* เทสต์ของบ้านของ Claude: กฎแจ้งเตือน การอ่านคิว การอ่านบริบทจาก transcript และการประกอบสถานะ
   ไม่ใช้เครือข่ายและไม่แก้ git หรือ GitHub. รัน: node house/test.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const rules = require('./rules.js');
const build = require('./build.js');

let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

const NOW = '2026-12-09T12:00:00.000Z';
const daysAgo = n => new Date(Date.parse(NOW) - n * 86400000).toISOString();
const ids = list => list.map(a => a.id);

function facts(over) {
  return Object.assign({ now: NOW, mode: 'local', git: null, handoff: null, gh: null, inbox: null, context: null }, over || {});
}
const gitOk = over => Object.assign({ branch: 'main', upstream: 'origin/main', ahead: 0, head: { sha: 'abc1234', date: NOW, subject: 's' }, recent: [] }, over || {});
const ghOk = (runs, pulls) => ({ ok: true, repo: 'o/r', mainRuns: runs || [], openPulls: pulls || [] });
const run = (name, event, conclusion, createdAt) => ({ name: name, event: event, conclusion: conclusion, createdAt: createdAt || NOW, url: 'u' });

// ---------- กฎ ci-red ----------
check('ci-red: workflow ล่าสุดจาก push ล้ม = สูง', () => {
  const a = rules.evaluate(facts({ gh: ghOk([run('Android', 'push', 'failure')]) }));
  assert.deepStrictEqual(ids(a), ['ci-red']);
  assert.strictEqual(a[0].sev, 'high');
});
check('ci-red: การรันด้วยมือที่ล้มไม่ถูกนับ', () => {
  const a = rules.evaluate(facts({ gh: ghOk([run('rotate', 'workflow_dispatch', 'failure')]) }));
  assert.deepStrictEqual(ids(a), []);
});
check('ci-red: รันล่าสุดสำเร็จทับของเก่าที่ล้ม ไม่แจ้ง', () => {
  const a = rules.evaluate(facts({ gh: ghOk([run('Android', 'push', 'failure', daysAgo(2)), run('Android', 'push', 'success', NOW)]) }));
  assert.deepStrictEqual(ids(a), []);
});

// ---------- กฎ pr-stale ----------
check('pr-stale: PR เปิดเกินสามวันเตือน กลาง', () => {
  const a = rules.evaluate(facts({ gh: ghOk([], [{ number: 7, title: 'เก่า', createdAt: daysAgo(4), url: 'x' }]) }));
  assert.deepStrictEqual(ids(a), ['pr-stale']);
  assert.strictEqual(a[0].sev, 'med');
  assert.ok(a[0].title.indexOf('#7') >= 0);
});
check('pr-stale: PR ใหม่ไม่เตือน', () => {
  const a = rules.evaluate(facts({ gh: ghOk([], [{ number: 8, title: 'ใหม่', createdAt: daysAgo(1), url: 'x' }]) }));
  assert.deepStrictEqual(ids(a), []);
});

// ---------- กฎ unpushed ----------
check('unpushed: มี commit ที่ยังไม่ push เตือน กลาง', () => {
  const a = rules.evaluate(facts({ git: gitOk({ ahead: 2 }) }));
  assert.deepStrictEqual(ids(a), ['unpushed']);
  assert.ok(a[0].title.indexOf('2 commit') >= 0);
});
check('unpushed: ไม่มี upstream เตือนว่ายังไม่ได้ตั้ง ไม่ใช่ยังไม่มีบนรีโมต', () => {
  const a = rules.evaluate(facts({ git: gitOk({ upstream: null, ahead: null }) }));
  assert.deepStrictEqual(ids(a), ['unpushed']);
  assert.ok(a[0].title.indexOf('ตั้ง upstream') >= 0);
  assert.ok(a[0].detail.indexOf('ls-remote') >= 0);
});
check('unpushed: โหมด CI ไม่เตือน (เช็กเอาต์เป็น detached)', () => {
  const a = rules.evaluate(facts({ mode: 'ci', git: gitOk({ upstream: null, ahead: null }) }));
  assert.deepStrictEqual(ids(a), []);
});
check('unpushed: push ครบแล้วไม่เตือน', () => {
  assert.deepStrictEqual(ids(rules.evaluate(facts({ git: gitOk({ ahead: 0 }) }))), []);
});

// ---------- กฎ handoff-stale ----------
check('handoff-stale: HANDOFF เก่ากว่าโค้ดเกินสามวันเตือน ต่ำ', () => {
  const a = rules.evaluate(facts({ git: gitOk(), handoff: { lastCommitDate: daysAgo(5) } }));
  assert.deepStrictEqual(ids(a), ['handoff-stale']);
  assert.strictEqual(a[0].sev, 'low');
});
check('handoff-stale: อัปเดตใกล้โค้ดไม่เตือน', () => {
  assert.deepStrictEqual(ids(rules.evaluate(facts({ git: gitOk(), handoff: { lastCommitDate: daysAgo(1) } }))), []);
});

// ---------- กฎ inbox-open ----------
check('inbox-open: มีคิวค้างแสดงจำนวนและสามข้อแรก ข้อมูล', () => {
  const a = rules.evaluate(facts({ inbox: { open: ['ก', 'ข', 'ค', 'ง'], done: 1 } }));
  assert.deepStrictEqual(ids(a), ['inbox-open']);
  assert.strictEqual(a[0].sev, 'info');
  assert.ok(a[0].title.indexOf('4') >= 0);
  assert.ok(a[0].detail.indexOf('ง') < 0, 'ต้องแสดงแค่สามข้อแรก');
});
check('inbox-open: คิวว่างไม่เตือน', () => {
  assert.deepStrictEqual(ids(rules.evaluate(facts({ inbox: { open: [], done: 3 } }))), []);
});

// ---------- กฎ context-high ----------
check('context-high: เกินเกณฑ์เตือน กลาง', () => {
  const a = rules.evaluate(facts({ context: { tokens: 500000, model: 'm', at: NOW, session: 's' } }));
  assert.deepStrictEqual(ids(a), ['context-high']);
  assert.strictEqual(a[0].sev, 'med');
});
check('context-high: ต่ำกว่าเกณฑ์ไม่เตือน', () => {
  assert.deepStrictEqual(ids(rules.evaluate(facts({ context: { tokens: 100000, model: 'm', at: NOW, session: 's' } }))), []);
});

// ---------- กฎ gh-unavailable ----------
check('gh-unavailable: อ่าน GitHub ไม่ได้ต้องแจ้งให้เห็น', () => {
  const a = rules.evaluate(facts({ gh: { ok: false, error: 'HTTP 403', openPulls: [], mainRuns: [] } }));
  assert.deepStrictEqual(ids(a), ['gh-unavailable']);
  assert.strictEqual(a[0].sev, 'info');
});
check('gh-unavailable: ไม่แจ้งเมื่ออ่านได้', () => {
  assert.deepStrictEqual(ids(rules.evaluate(facts({ gh: ghOk() }))), []);
});

// ---------- การจัดลำดับและค่าว่าง ----------
check('ลำดับ: สูงก่อน แล้วกลาง ต่ำ ข้อมูล', () => {
  const a = rules.evaluate(facts({
    git: gitOk({ ahead: 1 }), handoff: { lastCommitDate: daysAgo(9) },
    gh: ghOk([run('A', 'push', 'failure')]), inbox: { open: ['x'], done: 0 },
  }));
  assert.deepStrictEqual(a.map(x => x.sev), ['high', 'med', 'low', 'info']);
});
check('ค่าว่างทั้งหมดไม่พัง และไม่มีการแจ้งเตือน', () => {
  assert.deepStrictEqual(rules.evaluate(facts()), []);
});
check('กฎไม่แก้ข้อมูลที่รับเข้า (บริสุทธิ์)', () => {
  const f = facts({ gh: ghOk([run('A', 'push', 'failure')]) });
  const before = JSON.stringify(f);
  rules.evaluate(f); rules.evaluate(f);
  assert.strictEqual(JSON.stringify(f), before);
});

// ---------- คิวจากผู้ใช้ ----------
check('parseInbox: นับช่องเปิดและเสร็จ รองรับ x และ X ข้ามบรรทัดที่ไม่ใช่รายการ', () => {
  const r = build.parseInbox('หัว\n- [ ] งาน 1\n- [x] เสร็จ\n- [X] เสร็จ 2\nบรรทัดธรรมดา\n- [ ]\n  - [ ] ย่อหน้า');
  assert.deepStrictEqual(r.open, ['งาน 1', 'ย่อหน้า']);
  assert.strictEqual(r.done, 2);
});
check('parseInbox: ข้อความว่างคืนค่าว่าง', () => {
  assert.deepStrictEqual(build.parseInbox(''), { open: [], done: 0 });
});

// ---------- อ่านบริบทจาก transcript ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'house-test-'));
const jl = rows => rows.map(r => JSON.stringify(r)).join('\n') + '\n';
check('contextFromTranscript: ใช้การเรียกโมเดลล่าสุดและรวม input + cache สร้าง + cache อ่าน', () => {
  const f = path.join(tmp, 'a.jsonl');
  fs.writeFileSync(f, jl([
    { type: 'assistant', timestamp: '2026-12-09T01:00:00Z', message: { model: 'old', usage: { input_tokens: 5, cache_creation_input_tokens: 1, cache_read_input_tokens: 1 } } },
    { type: 'user', message: { content: 'ข้อความของผู้ใช้ ไม่ควรถูกอ่าน' } },
    { type: 'assistant', timestamp: '2026-12-09T02:00:00Z', message: { model: 'new', usage: { input_tokens: 2, cache_creation_input_tokens: 10, cache_read_input_tokens: 100 } } },
    { type: 'assistant', message: { content: 'ไม่มี usage' } },
  ]) + 'บรรทัดเสีย{\n');
  const c = build.contextFromTranscript(f);
  assert.strictEqual(c.tokens, 112);
  assert.strictEqual(c.model, 'new');
  assert.strictEqual(c.at, '2026-12-09T02:00:00Z');
  assert.strictEqual(c.session, 'a');
  assert.ok(JSON.stringify(c).indexOf('ไม่ควรถูกอ่าน') < 0, 'ต้องไม่เก็บเนื้อหาข้อความ');
});
check('contextFromTranscript: ไฟล์ไม่มี usage คืน null', () => {
  const f = path.join(tmp, 'b.jsonl');
  fs.writeFileSync(f, jl([{ type: 'user', message: {} }]));
  assert.strictEqual(build.contextFromTranscript(f), null);
});
check('newestTranscript: เลือกไฟล์ที่แก้ล่าสุดข้ามโปรเจกต์', () => {
  const root = path.join(tmp, 'projects');
  fs.mkdirSync(path.join(root, 'p1'), { recursive: true });
  fs.mkdirSync(path.join(root, 'p2'), { recursive: true });
  const old = path.join(root, 'p1', 'old.jsonl'), neu = path.join(root, 'p2', 'new.jsonl');
  fs.writeFileSync(old, ''); fs.writeFileSync(neu, '');
  fs.utimesSync(old, new Date('2026-01-01'), new Date('2026-01-01'));
  fs.utimesSync(neu, new Date('2026-06-01'), new Date('2026-06-01'));
  assert.strictEqual(path.basename(build.newestTranscript(root)), 'new.jsonl');
});
check('newestTranscript: โฟลเดอร์ที่ไม่มีอยู่คืน null', () => {
  assert.strictEqual(build.newestTranscript(path.join(tmp, 'nope')), null);
});

// ---------- ประกอบสถานะและข้อความ ----------
check('buildState: โครงสร้างครบและ mainRuns เหลือรันล่าสุดต่อ workflow', () => {
  const s = build.buildState(facts({
    git: gitOk(), gh: ghOk([run('A', 'push', 'success', daysAgo(1)), run('A', 'push', 'success', NOW)]),
    inbox: { open: [], done: 0 }, context: null,
  }));
  assert.strictEqual(s.gh.mainRuns.length, 1);
  assert.strictEqual(s.gh.mainRuns[0].createdAt, NOW);
  ['generatedAt', 'mode', 'alerts', 'git', 'gh', 'inbox', 'context'].forEach(k => assert.ok(k in s, k));
});
check('markdown: แสดงป้ายความรุนแรงภาษาไทยและข้อความแจ้งเตือน', () => {
  const md = build.markdown({ alerts: [{ id: 'ci-red', sev: 'high', title: 'CI ล้ม', detail: '' }] });
  assert.ok(md.indexOf('[สูง] CI ล้ม') >= 0);
});
check('markdown: ไม่มีการแจ้งเตือนแสดงข้อความว่าง', () => {
  assert.ok(build.markdown({ alerts: [] }).indexOf('ไม่มีการแจ้งเตือน') >= 0);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log('PASS ' + passed + ' checks');
