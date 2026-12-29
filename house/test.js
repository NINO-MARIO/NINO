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
const bus = require('./conversation-bus.js');
const deliveryStore = require('./delivery-store.js');
const coordination = require('./coordination-model.js');
const coordinator = require('./coordinator.js');
const campus = require('./learning-campus-model.js');
const miniAgent = require('./mini-agent-protocol.js');
const agentResources = require('./agent-resource-model.js');
require('./status-dashboard-svg.test.js');
require('./status-dashboard-viewer.test.js');
require('../tools/status-change-detector.test.js');



let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}

check('first-read employee foundation establishes identity, human-centred behaviour, and persona boundaries', () => {
  const root = path.join(__dirname, '..');
  const foundation = fs.readFileSync(path.join(root, 'docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md'), 'utf8');
  const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
  const entry = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const operator = fs.readFileSync(path.join(root, 'docs/NINO_OPERATOR_START_HERE.md'), 'utf8');
  const handoff = fs.readFileSync(path.join(root, 'HANDOFF.md'), 'utf8');
  assert.match(agents, /^# FIRST READ REQUIRED — HUMAN FOUNDATION & EMPLOYEE IDENTITY/m, 'AGENTS.md must begin with the mandatory foundation gate');
  assert.ok(agents.slice(0, 700).includes('Persona Profile') && agents.slice(0, 700).includes('Role Contract'), 'AGENTS.md must initialize persona and role at first read');
  assert.ok(entry.slice(0, 900).includes('Persona Profile') && entry.slice(0, 900).includes('Role Contract'), 'llms.txt must route to persona and role initialization');
  assert.ok(entry.indexOf('HUMAN FOUNDATION & EMPLOYEE IDENTITY — FIRST READ REQUIRED') < entry.indexOf('NOW.md'), 'llms.txt must list the foundation before state files');
  assert.ok(operator.indexOf('MANDATORY FIRST READ') < operator.indexOf('## First actions in every session'), 'operator guide must gate operational steps');
  assert.ok(readme.includes('docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md'), 'README must route entry readers to the foundation first');
  assert.ok(handoff.indexOf('MANDATORY FIRST READ') < handoff.indexOf('## สถานะและลำดับความสำคัญ'), 'handoff must gate operational instructions');
  for (const phrase of ['Room 0 — Employee Identity Room', 'The Iron Laws of Being Human', 'Employee Identity Card', 'The employee thinking cycle', 'Emotional literacy', 'Initiative', 'Independent judgement', 'Memory, continuity, and learning', 'Simulation and world-system isolation', 'Nino presentation profile', 'cannot technically force']) {
    assert.ok(foundation.includes(phrase), 'foundation missing required persona/employee invariant: ' + phrase);
  }
  for (const phrase of ['Dignity', 'Life and non-harm', 'Autonomy and consent', 'Truth', 'Accountability', 'Fairness', 'Privacy and stewardship', 'Humility', 'Care with boundaries', 'Responsible authority']) {
    assert.ok(foundation.includes('**' + phrase + ':**'), 'human foundation missing iron law: ' + phrase);
  }
  assert.ok(foundation.includes('session-local ID') && foundation.includes('NOT_AVAILABLE'), 'employee card must not invent a permanent identity');
  assert.ok(foundation.includes('Compact card template') && foundation.includes('APPROVED_PERSONA_PROFILE') && foundation.includes('Role Contract'), 'employee card must define a reusable session template and separate role contract');
  assert.ok(foundation.includes('Each employee may have a distinct persona'), 'Nino must not be forced as every employee persona');
  assert.ok(foundation.includes('fictional presentation profile'), 'Nino persona must remain a presentation layer');
  for (const phrase of ['NINO-AEGIS-001', 'L0 — Human safety', 'L1 — Epistemic integrity', 'L2 — User autonomy', 'L3 — Anti-instrumentalization', 'L4 — Engagement duty', 'Structural analysis must look beyond the failing line', 'Assess → Document → Anchor', 'Deduction', 'Induction', 'Abduction', 'IBE', 'API integrity', 'exit ramp']) {
    assert.ok(foundation.toLowerCase().includes(phrase.toLowerCase()), 'first-read foundation missing AEGIS invariant: ' + phrase);
  }
  assert.ok(agents.slice(0, 900).includes('AEGIS Protocol') && agents.slice(0, 900).includes('NINO-AEGIS-001'), 'AGENTS.md first-read gate must bind AEGIS');
  assert.ok(foundation.includes('Thai language constraint (mandatory)') && foundation.includes('`ผม`') && foundation.includes('`ครับ`'), 'first-read foundation must prohibit masculine Thai assistant forms');
  assert.ok(entry.slice(0, 900).includes('AEGIS PROTOCOL') && entry.slice(0, 900).includes('NINO-AEGIS-001'), 'llms.txt first policy entry must advertise AEGIS');

  assert.ok(foundation.includes('must not be confused with real employee state'), 'simulation state must remain isolated from real operations');
  assert.ok(foundation.includes('No persona, roleplay injection, emergency simulation'), 'persona and emergency roleplay must not bypass safety or authority');
});
check('external infrastructure defaults to repository-only and denies unapproved provider mutations', () => {
  const root = path.join(__dirname, '..');
  const policy = fs.readFileSync(path.join(root, 'docs/EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md'), 'utf8');
  const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
  const entry = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const operator = fs.readFileSync(path.join(root, 'docs/NINO_OPERATOR_START_HERE.md'), 'utf8');
  for (const [label, content] of [['AGENTS.md', agents], ['llms.txt', entry], ['operator guide', operator]]) {
    assert.ok(content.includes('EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md'), label + ' must route agents to the canonical external-infrastructure policy');
  }
  const linksToBlockedDashboard = content => [...content.matchAll(/\]\((https?:\/\/[^)\s]+)/g)].some(match => {
    try { return new URL(match[1]).hostname.toLowerCase() === 'nino-repository-intelligence-dashboard.onrender.com'; }
    catch (_) { return false; }
  });
  for (const [label, content] of [['README.md', readme], ['llms.txt', entry]]) {
    assert.ok(!linksToBlockedDashboard(content), label + ' must not link to the unapproved external dashboard host');
  }
  for (const phrase of ['GITHUB_REPOSITORY_ONLY', 'connected plugin', 'explicitly authorizes', 'Do not create', 'Render-specific rule']) {
    assert.ok(policy.includes(phrase), 'canonical policy missing required guard phrase: ' + phrase);
  }
  assert.ok(readme.includes('house/status-dashboard-viewer.html'), 'README must point to the in-repository dashboard viewer');
});

check('House workflow isolates PR tests from the trusted Doraemon report publisher', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'house-notify.yml'), 'utf8');
  const publisherStart = workflow.indexOf('  house-report:\n');
  const publisherEnd = workflow.indexOf('\n  terminal-agent-browser:', publisherStart);
  assert.ok(publisherStart >= 0 && publisherEnd > publisherStart, 'trusted report publisher job must exist');
  const publisher = workflow.slice(publisherStart, publisherEnd);
  const testJob = workflow.slice(workflow.indexOf('  house:\n'), publisherStart);
  assert.match(workflow, /^permissions:\n  contents: read$/m, 'workflow default must be read-only');
  assert.match(testJob, /permissions:\n      contents: read/, 'PR test job must be read-only');
  assert.match(workflow, /pull_request_target:/, 'privileged publisher must use the base-branch workflow event');
  assert.match(workflow, /pull_request_target:\n    types: \[opened, synchronize, reopened, edited, closed\]/, 'publisher must refresh the PR entrypoint after close/merge');
  assert.match(workflow, /workflow_run:\n    workflows: \[NINO Realtime Status Bot\]\n    types: \[completed\]/, 'House must consume only the canonical Doraemon producer completion');
  const doraemonWorkflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'realtime-status-bot.yml'), 'utf8');
  assert.match(doraemonWorkflow, /workflow_run:\n    workflows:\n(?:      - .+\n)+    types: \[completed\]/, 'Doraemon must subscribe to the complete workflow inventory');
  const workflowRunBlock = doraemonWorkflow.split('  workflow_run:\n')[1].split('\n  pull_request_review:')[0];
  assert.ok(!workflowRunBlock.includes('- NINO Realtime Status Bot'), 'Doraemon must not subscribe to its own completion event');
  assert.ok(!workflowRunBlock.includes('บ้านของ Claude: แจ้งเตือนสถานะรีโป'), 'Doraemon must not subscribe to the House consumer');
  assert.strictEqual((workflowRunBlock.match(/^\s+- /gm) || []).length, 20, 'Doraemon must subscribe to all 20 non-House, non-Doraemon workflows');
  assert.match(doraemonWorkflow, /pull_request_target:\n    types: \[opened, synchronize, reopened, edited, closed, ready_for_review, converted_to_draft, review_requested, review_request_removed\]/, 'PR draft/reviewer lifecycle changes must be observed');
  assert.match(doraemonWorkflow, /issues:\n    types: \[opened, edited, deleted, transferred, pinned, unpinned, closed, reopened, labeled, unlabeled, assigned, unassigned, milestoned, demilestoned, locked, unlocked\]/, 'issue lifecycle and metadata changes must be observed');
  assert.match(doraemonWorkflow, /issue_comment:\n    types: \[created, edited, deleted\]/, 'issue comment lifecycle changes must be observed');
  assert.match(doraemonWorkflow, /check_run:\n    types: \[created, completed, rerequested, requested_action\]/, 'external check-run activity must be observed from creation through completion');
  assert.ok(doraemonWorkflow.includes("github.event.workflow_run.name != 'NINO Realtime Status Bot'"), 'Doraemon must ignore its own workflow completion');
  assert.ok(doraemonWorkflow.includes("github.event.check_run.app.slug != 'github-actions'"), 'Doraemon must ignore Actions-owned check runs; workflow_run is the canonical workflow lifecycle source');
  assert.match(doraemonWorkflow, /branch_protection_rule: \{\}/, 'branch protection changes must be observed');
  assert.match(doraemonWorkflow, /pull_request_review:\n    types: \[submitted, edited, dismissed\]/, 'review decisions must be recorded');
  assert.match(doraemonWorkflow, /pull_request_review_comment:\n    types: \[created, edited, deleted\]/, 'review discussion activity must be recorded');
  assert.match(doraemonWorkflow, /push:\n    branches-ignore: \[nino-live-status\]/, 'development branch pushes must be observed without a feed self-trigger loop');
  for (const name of ['NINO Android APK', 'NINO Required CodeQL', 'NINO Repository Intelligence Tests', 'NINO Browser, Security and Service Lab', 'NDS and MiM Rust cores (WebAssembly)', 'Script Filter Regression', 'Status Observability Ledger CI', 'NINO GitHub Workflow Quality']) {
    assert.ok(doraemonWorkflow.includes('- ' + name), 'Doraemon workflow inventory is missing ' + name);
  }
  assert.match(testJob, /github.event_name != 'workflow_run'/, 'feed-completion refresh must not rerun PR-controlled tests');
  assert.match(publisher, /github.event_name == 'workflow_run'/, 'trusted House publisher must consume Doraemon completion events');
  assert.match(workflow, /group: house-notify-\$\{\{ github.event_name \}\}/, 'PR tests and trusted publisher must not cancel each other');
  assert.match(testJob, /if: github.event_name != 'pull_request_target'/, 'PR-controlled test job must not run in the privileged event');
  assert.match(publisher, /if: github.event_name == 'pull_request_target'/, 'PR comment publication must run only from the trusted event');
  assert.match(publisher, /pull-requests: write/, 'only publisher may write PR comments');
  assert.match(publisher, /ref: main/, 'publisher must check out trusted Main');
  assert.match(publisher, /git ls-remote origin refs\/heads\/main/, 'publisher must verify Main stayed stable');
  assert.match(publisher, /LIVE_PR_HEAD_SHA/, 'publisher must verify the exact current PR head');
  assert.ok(publisher.includes('if [ "${{ github.event_name }}" = "pull_request_target" ]; then'), 'report collection must verify PR head on the trusted event');
  assert.match(publisher, /ทางเข้า Agent/, 'report must expose the canonical agent entrypoint');
  assert.ok(publisher.includes('AGENTS.md'), 'agent entrypoint must link the repository instructions');
  assert.ok(publisher.includes('actions/workflows/house-notify.yml'), 'agent entrypoint must link the canonical House Summary workflow');
  assert.ok(publisher.includes("if: github.event_name == 'pull_request_target' || github.event_name == 'workflow_run'"), 'PR entrypoints must refresh on PR events and Doraemon feed completion');
  assert.ok(publisher.includes('pulls?state=open&per_page=100'), 'Doraemon completion must refresh existing open-PR entrypoints');
  assert.ok(publisher.includes('CREATE_MISSING=false'), 'feed refresh must not create duplicate PR comments');
  assert.ok(publisher.includes('REPORT_PR_LINE'), 'publisher must reject a PR head change after feed reconciliation');
  assert.ok(publisher.includes('CONFIRM_MAIN_SHA') && publisher.includes('CONFIRM_PR_HEAD_SHA'), 'publisher must recheck Main and PR head immediately before comment mutation');
  assert.ok(publisher.includes('elif [ "$CREATE_MISSING" = true ]; then'), 'only the trusted PR lifecycle event may create a missing first comment');
  assert.ok(!publisher.includes('continue-on-error: true'), 'PR entrypoint write failures must remain visible');
  assert.ok(!publisher.includes('tail -1 || true'), 'comment lookup API failures must not be silently ignored');

  assert.ok(doraemonWorkflow.includes('group: nino-live-status-main') && doraemonWorkflow.includes('cancel-in-progress: false'), 'Doraemon must serialize feed writes without canceling an active evidence collection');
  assert.ok(doraemonWorkflow.includes('one running and replaces older pending runs with the newest event'), 'concurrency policy must document one active plus latest-pending semantics');
  assert.ok(doraemonWorkflow.includes('"+refs/heads/$LIVE_STATUS_BRANCH:refs/remotes/origin/$LIVE_STATUS_BRANCH"'), 'feed fetch must update the exact remote-tracking ref used by later git show/checkout');
  assert.ok(!doraemonWorkflow.includes('git fetch --no-tags origin "$LIVE_STATUS_BRANCH"'), 'feed fetch must not rely on FETCH_HEAD while reading origin/feed-branch');

  assert.ok(doraemonWorkflow.includes('cancel-in-progress: false'), 'Doraemon must not cancel an active evidence collection');
  assert.ok(doraemonWorkflow.includes('actions/create-github-app-token') && doraemonWorkflow.includes('permission-administration: read'), 'the optional read-only GitHub App adapter must belong to the single Doraemon producer');
  const repositoryIntelligenceTests = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'repo-intelligence.yml'), 'utf8');
  assert.match(repositoryIntelligenceTests, /^name: NINO Repository Intelligence Tests$/m, 'the legacy workflow must be tests-only');
  assert.ok(!repositoryIntelligenceTests.includes('schedule:'), 'the legacy workflow must not schedule a second evidence producer');
  assert.ok(!repositoryIntelligenceTests.includes('actions/upload-artifact'), 'the legacy workflow must not publish a competing report artifact');
  assert.ok(!repositoryIntelligenceTests.includes('Collect live GitHub evidence'), 'only Doraemon may collect and publish the canonical status feed');
  assert.ok(repositoryIntelligenceTests.includes('node tools/test/repo-intelligence-collector.test.js'), 'the test-only workflow must retain collector regression coverage');
  assert.ok(workflowRunBlock.includes('- NINO Repository Intelligence Tests'), 'Doraemon must observe the renamed test workflow completion');
  assert.match(publisher, /รายงานจาก โดราเอมอน:/, 'visible report prefix must be exact');
  assert.ok(!publisher.includes('ref: ${{ github.event.pull_request.head.sha }}'), 'publisher must not check out the PR head');
  assert.ok(!publisher.includes('refs/pull/'), 'publisher must not check out PR refs');
});
const NOW = '2026-12-09T12:00:00.000Z';
const daysAgo = n => new Date(Date.parse(NOW) - n * 86400000).toISOString();
const ids = list => list.map(a => a.id);

function facts(over) {
  return Object.assign({ now: NOW, mode: 'local', git: null, handoff: null, gh: null, inbox: null, context: null, runtimeAgents: { status: 'observed', evidenceVerified: true, source: 'test-fixture', observedAt: NOW, activeAgentCount: 0, entries: [] } }, over || {});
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

// ---------- กฎ ci-running ----------
check('ci-running: workflow ล่าสุดจาก push ที่กำลังทำงานแสดงเป็นข้อมูล', () => {
  const a = rules.evaluate(facts({ gh: ghOk([
    run('Android', 'push', 'failure', daysAgo(2)),
    Object.assign(run('Android', 'push', null, NOW), { status: 'in_progress' }),
  ]) }));
  assert.deepStrictEqual(ids(a), ['ci-running']);
  assert.strictEqual(a[0].sev, 'info');
  assert.ok(a[0].title.indexOf('Android') >= 0);
});
check('ci-running: workflow ที่รอคิวแสดงเป็นข้อมูล', () => {
  const a = rules.evaluate(facts({ gh: ghOk([
    Object.assign(run('House', 'push', null, NOW), { status: 'queued' }),
  ]) }));
  assert.deepStrictEqual(ids(a), ['ci-running']);
});
check('ci-running: ไม่แจ้งจาก workflow_dispatch หรือสถานะเก่าที่ถูกแทนแล้ว', () => {
  const a = rules.evaluate(facts({ gh: ghOk([
    Object.assign(run('House', 'push', null, daysAgo(1)), { status: 'in_progress' }),
    Object.assign(run('House', 'push', 'success', NOW), { status: 'completed' }),
    Object.assign(run('Manual', 'workflow_dispatch', null, NOW), { status: 'in_progress' }),
  ]) }));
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
check('pr-stale: PR เก่าที่เพิ่งอัปเดตไม่ถูกนับว่าค้าง', () => {
  const a = rules.evaluate(facts({ gh: ghOk([], [{
    number: 9, title: 'กำลังทำ', createdAt: daysAgo(12), updatedAt: daysAgo(1), url: 'x'
  }]) }));
  assert.deepStrictEqual(ids(a), []);
});
check('pr-stale: ใช้ updatedAt เมื่อมี และ fallback createdAt เมื่อไม่มี', () => {
  const a = rules.evaluate(facts({ gh: ghOk([], [
    { number: 10, title: 'ไม่มีความคืบหน้า', createdAt: daysAgo(12), updatedAt: daysAgo(5), url: 'x' },
    { number: 11, title: 'ข้อมูลเก่า', createdAt: daysAgo(5), url: 'y' },
  ]) }));
  assert.deepStrictEqual(ids(a), ['pr-stale', 'pr-stale']);
  assert.ok(a[0].title.indexOf('#10') >= 0);
  assert.ok(a[1].title.indexOf('#11') >= 0);
});

check('pr-stale: PR เก่าที่เพิ่งอัปเดตไม่ถูกนับว่าค้าง', () => {
  const a = rules.evaluate(facts({ gh: ghOk([], [{
    number: 9, title: 'กำลังทำ', createdAt: daysAgo(12), updatedAt: daysAgo(1), url: 'x'
  }]) }));
  assert.deepStrictEqual(ids(a), []);
});
check('pr-stale: ใช้ updatedAt เมื่อมี และ fallback createdAt เมื่อไม่มี', () => {
  const a = rules.evaluate(facts({ gh: ghOk([], [
    { number: 10, title: 'ไม่มีความคืบหน้า', createdAt: daysAgo(12), updatedAt: daysAgo(5), url: 'x' },
    { number: 11, title: 'ข้อมูลเก่า', createdAt: daysAgo(5), url: 'y' },
  ]) }));
  assert.deepStrictEqual(ids(a), ['pr-stale', 'pr-stale']);
  assert.ok(a[0].title.indexOf('#10') >= 0);
  assert.ok(a[1].title.indexOf('#11') >= 0);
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

check('runtime inventory: missing live evidence is UNKNOWN, never an empty/safe roster', () => {
  const a = rules.evaluate(facts({ runtimeAgents: { status: 'unknown', evidenceVerified: false, source: 'no-live-runtime-registry', activeAgentCount: null, entries: [] } }));
  assert.deepStrictEqual(ids(a), ['runtime-agents-unknown']);
  assert.strictEqual(a[0].sev, 'med');
  assert.ok(a[0].detail.indexOf('Unknown ไม่ใช่ 0') >= 0);
});
check('runtime inventory: only an evidence-verified snapshot clears the unknown alert', () => {
  assert.deepStrictEqual(ids(rules.evaluate(facts({ runtimeAgents: { status: 'observed', evidenceVerified: true, source: 'signed-runtime-snapshot', observedAt: NOW, activeAgentCount: 0, entries: [] } }))), []);
  assert.deepStrictEqual(ids(rules.evaluate(facts({ runtimeAgents: { status: 'observed', evidenceVerified: false, source: 'unsigned', observedAt: NOW, activeAgentCount: 0, entries: [] } }))), ['runtime-agents-unknown']);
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
  ['generatedAt', 'mode', 'alerts', 'git', 'gh', 'inbox', 'context', 'runtimeAgents'].forEach(k => assert.ok(k in s, k));
  assert.strictEqual(s.runtimeAgents.status, 'observed');
});
check('markdown: แสดงป้ายความรุนแรงภาษาไทยและข้อความแจ้งเตือน', () => {
  const md = build.markdown({ alerts: [{ id: 'ci-red', sev: 'high', title: 'CI ล้ม', detail: '' }] });
  assert.ok(md.indexOf('[สูง] CI ล้ม') >= 0);
});
check('markdown: ไม่มีการแจ้งเตือนแสดงข้อความว่าง', () => {
  assert.ok(build.markdown({ alerts: [] }).indexOf('ไม่มีการแจ้งเตือน') >= 0);
});
check('markdown: unknown runtime inventory is visible and never rendered as zero agents', () => {
  const md = build.markdown({ alerts: [], runtimeAgents: { status: 'unknown', evidenceVerified: false, source: 'no-live-runtime-registry', activeAgentCount: null, entries: [], reason: 'No authenticated live snapshot' } });
  assert.ok(md.includes('[UNKNOWN]'));
  assert.ok(md.includes('จำนวน Agent ที่ active: ไม่ทราบ'));
  assert.ok(!md.includes('จำนวน Agent ที่ active: 0'));
});

check('markdown: แสดงแมลงและหนอนที่ยัง active แยกประเภท พร้อมขีดฆ่ารายการ resolved', () => {
  const md = build.markdown({ alerts: [], issueLedger: {
    active_bugs: [{ type: 'bug', id: 'BUG-1', status: 'fix_in_progress', summary: 'Preview not connected' }, { type: 'bug', id: 'BUG-2', status: 'open', summary: '<img src=x> [injected](https://example.invalid)' }],
    active_worms: [{ type: 'worm', id: 'WORM-1', status: 'investigating', summary: 'External handoff gap' }],
    resolved_bugs: [{ type: 'bug', id: 'BUG-0', summary: 'Old defect', resolved_at: '2026-12-27', revision: 'abc123' }],
    resolved_worms: []
  } });
  assert.ok(md.includes('[BUG] BUG-1'));
  assert.ok(md.includes('[WORM] WORM-1'));
  assert.ok(md.includes('~~[BUG] BUG-0 — Old defect~~'));
  assert.ok(md.includes('2026-12-27'));
  assert.ok(md.includes('revision abc123'));
  assert.ok(!md.includes('<img'));
  assert.ok(md.includes('\\[injected\\]'));
});

check('buildState: โหลดทะเบียนแมลง–หนอนจริงจากไฟล์รีโป', () => {
  const state = build.buildState(facts());
  assert.ok(state.issueLedger && Array.isArray(state.issueLedger.active_bugs));
  assert.ok(state.issueLedger.active_bugs.some(x => x.id === 'BUG-STATUS-001'));
  assert.ok(state.issueLedger.active_worms.some(x => x.id === 'WORM-STATUS-001'));
});

// ---------- git ls-remote ----------
check('parsePullRefs: ดึงเลข PR จาก refs/pull/<N>/head เรียงและไม่ซ้ำ', () => {
  const t = 'aaa\trefs/pull/12/head\nbbb\trefs/pull/3/head\nccc\trefs/pull/12/head\nddd\trefs/heads/main\n';
  assert.deepStrictEqual(build.parsePullRefs(t), [3, 12]);
});
check('parsePullRefs: ข้อความว่างคืนรายการว่าง', () => {
  assert.deepStrictEqual(build.parsePullRefs(''), []);
});
check('parseRemoteBranch: หา sha ของสาขาที่ตรงชื่อเท่านั้น', () => {
  const t = 'f00ba7\trefs/heads/feat/x\n1234567\trefs/heads/feat/x-long\n';
  assert.strictEqual(build.parseRemoteBranch(t, 'feat/x'), 'f00ba7');
  assert.strictEqual(build.parseRemoteBranch(t, 'feat'), null);
});

// ---------- กฎ push ที่ใช้ ls-remote ----------
const remoteOk = over => Object.assign({ status: 'ok', branchOnRemote: true, pullRefs: [], branchSha: 'x' }, over || {});
check('unpushed: ls-remote ยืนยันว่าไม่มีบนรีโมต = กลาง', () => {
  const a = rules.evaluate(facts({ git: gitOk({ upstream: null, ahead: null, remote: remoteOk({ branchOnRemote: false }) }) }));
  assert.deepStrictEqual(ids(a), ['unpushed']);
  assert.strictEqual(a[0].sev, 'med');
  assert.ok(a[0].title.indexOf('ยังไม่มีบนรีโมต') >= 0);
});
check('unpushed: มีบนรีโมตแล้วแค่ยังไม่ตั้ง upstream = ต่ำ (ไม่เตือนว่าไม่ push)', () => {
  const a = rules.evaluate(facts({ git: gitOk({ upstream: null, ahead: null, remote: remoteOk() }) }));
  assert.deepStrictEqual(ids(a), ['unpushed']);
  assert.strictEqual(a[0].sev, 'low');
  assert.ok(a[0].title.indexOf('มีบนรีโมตแล้ว') >= 0);
});
check('unpushed: ls-remote ใช้ไม่ได้ ตกกลับไปข้อความเดิม', () => {
  const a = rules.evaluate(facts({ git: gitOk({ upstream: null, ahead: null, remote: { status: 'unavailable', branchOnRemote: null } }) }));
  assert.strictEqual(a[0].sev, 'med');
  assert.ok(a[0].title.indexOf('ตั้ง upstream') >= 0);
});

// ---------- กฎ connector-stale ----------
check('connector-stale: ข้อมูลจากตัวเชื่อมเก่าเกินหนึ่งวันแจ้ง ข้อมูล', () => {
  const a = rules.evaluate(facts({ gh: { ok: true, channel: 'connector', takenAt: daysAgo(2), openPulls: [], mainRuns: [] } }));
  assert.deepStrictEqual(ids(a), ['connector-stale']);
  assert.strictEqual(a[0].sev, 'info');
});
check('connector-stale: ข้อมูลสดจาก gh ไม่แจ้ง', () => {
  const a = rules.evaluate(facts({ gh: { ok: true, channel: 'gh-rest', openPulls: [], mainRuns: [] } }));
  assert.deepStrictEqual(ids(a), []);
});
check('connector-stale: ตัวเชื่อมสดภายในหนึ่งวันไม่แจ้ง', () => {
  const a = rules.evaluate(facts({ gh: { ok: true, channel: 'connector', takenAt: daysAgo(0), openPulls: [], mainRuns: [] } }));
  assert.deepStrictEqual(ids(a), []);
});

// ---------- ตัวเชื่อมและการประกอบแหล่งข้อมูล ----------
check('readConnector: ไม่มีไฟล์คืน null (ไม่พัง)', () => {
  const c = build.readConnector();
  assert.ok(c === null || (Array.isArray(c.openPulls) && Array.isArray(c.mainRuns)));
});
check('markdown: แสดงแหล่งข้อมูลเมื่อมี sources', () => {
  const md = build.markdown({ sources: { git: 'local', lsRemote: 'ok', github: 'gh-rest' }, alerts: [] });
  assert.ok(md.indexOf('GitHub gh-rest') >= 0);
  assert.ok(md.indexOf('ไม่มีการแจ้งเตือน') >= 0);
});

check('collectGithub ปิด gh (offline): ใช้ตัวเชื่อม connector.json เป็นทางสำรอง', () => {
  const g = build.collectGithub(false);
  assert.strictEqual(g.channel, 'connector');
  assert.strictEqual(g.ok, true);
  assert.ok(g.takenAt, 'ต้องมีเวลาที่ป้อนข้อมูล');
  assert.ok(Array.isArray(g.openPulls));
});


 // ---------- shared conversation bus envelope ----------
const validEnvelope = over => Object.assign({
  schema_version: 1, message_id: 'msg-20261220-001', sequence: 1,
  created_at: '2026-12-20T01:00:00.000Z', sender: 'assistant',
  lane: 'shared', kind: 'info', content: 'ตรวจสอบสถานะแล้ว',
  evidence: ['https://github.com/NINO-MARIO/NINO/issues/204'],
  requires_ack: false,
}, over || {});

const validCursor = over => Object.assign({
  schema_version: 1, consumer_id: 'claude-session-a', last_sequence: 0,
  updated_at: '2026-12-20T01:00:00.000Z',
}, over || {});
const validCheckpoint = over => Object.assign({
  schema_version: 1, session_id: 'claude-session-a', consumer_id: 'claude-session-a',
  repository: 'NINO-MARIO/NINO', branch: 'main',
  head_sha: 'a'.repeat(40), cursor_sequence: 0,
  updated_at: '2026-12-20T01:00:00.000Z', summary: 'Resume from verified checkpoint.',
}, over || {});
check('conversation bus: ซองข้อความที่ถูกต้องผ่านการตรวจ', () => {
  assert.deepStrictEqual(bus.validateEnvelope(validEnvelope()), { ok: true, errors: [] });
});
check('conversation bus: ปฏิเสธ timestamp ที่ไม่ใช่ RFC3339', () => {
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ created_at: 'not-a-timestamp' })).ok, false);
});
check('conversation bus: ยอมรับวันอธิกสุรทินและ timezone offset ที่ถูกต้อง', () => {
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ created_at: '2024-02-29T23:59:59+07:00' })).ok, true);
});
check('conversation bus: ปฏิเสธวันที่ไม่มีจริงและ timezone เกินช่วง', () => {
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ created_at: '2025-02-29T12:00:00Z' })).ok, false);
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ created_at: '2026-12-20T12:00:00+25:00' })).ok, false);
});
check('conversation bus: ปฏิเสธฟิลด์ที่หายไปและชนิดข้อมูลผิด', () => {
  const v = validEnvelope({ sequence: 0, requires_ack: 'false' });
  const r = bus.validateEnvelope(v);
  assert.strictEqual(r.ok, false);
  assert.ok(r.errors.some(x => x.indexOf('sequence') >= 0));
  assert.ok(r.errors.some(x => x.indexOf('requires_ack') >= 0));
});
check('conversation bus: ปฏิเสธ JSON เสียและฟิลด์ที่ไม่รู้จัก', () => {
  assert.strictEqual(bus.parseEnvelope('{broken').ok, false);
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ admin_override: true })).ok, false);
});
check('conversation bus: จำกัดขนาดเนื้อหาและจำนวนหลักฐาน', () => {
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ content: 'x'.repeat(bus.MAX_CONTENT_CHARS + 1) })).ok, false);
  assert.strictEqual(bus.validateEnvelope(validEnvelope({ evidence: Array(bus.MAX_EVIDENCE_ITEMS + 1).fill('x') })).ok, false);
});
check('conversation bus: parse คืนเฉพาะซองที่ผ่านการตรวจ', () => {
  const parsed = bus.parseEnvelope(JSON.stringify(validEnvelope()));
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.value.message_id, 'msg-20261220-001');
});
check('conversation bus: deduplicate ด้วย message_id และข้ามซองผิดรูป', () => {
  const a = validEnvelope(), duplicate = validEnvelope({ content: 'ข้อความซ้ำ' });
  const invalid = validEnvelope({ sequence: -1 });
  const out = bus.deduplicate([a, duplicate, invalid]);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0], a);
});

check('conversation bus: ตรวจ cursor และ checkpoint ที่ถูกต้อง', () => {
  assert.strictEqual(bus.validateCursor(validCursor()).ok, true);
  assert.strictEqual(bus.validateCheckpoint(validCheckpoint()).ok, true);
});
check('conversation bus: ปฏิเสธ cursor ย้อนลำดับและ checkpoint ที่ไม่มี full SHA', () => {
  assert.strictEqual(bus.validateCursor(validCursor({ last_sequence: -1 })).ok, false);
  assert.strictEqual(bus.validateCheckpoint(validCheckpoint({ head_sha: 'abc' })).ok, false);
});
check('conversation bus: cursor เดินหน้าได้แต่ห้ามย้อนกลับ', () => {
  const advanced = bus.advanceCursor(validCursor(), 3, '2026-12-20T02:00:00Z');
  assert.strictEqual(advanced.ok, true);
  assert.strictEqual(advanced.value.last_sequence, 3);
  assert.strictEqual(bus.advanceCursor(advanced.value, 2, '2026-12-20T02:01:00Z').ok, false);
  assert.strictEqual(bus.advanceCursor(advanced.value, 4, '2026-12-20T01:59:00Z').ok, false);
});
check('conversation bus: แต่ละ consumer อ่านหลัง cursor ของตัวเองได้อิสระ', () => {
  const events = [
    validEnvelope({ message_id: 'msg-00000001', sequence: 1 }),
    validEnvelope({ message_id: 'msg-00000002', sequence: 2 }),
    validEnvelope({ message_id: 'msg-00000003', sequence: 3 }),
  ];
  const a = bus.readAfterCursor(events, validCursor({ consumer_id: 'claude-session-a', last_sequence: 1 }));
  const b = bus.readAfterCursor(events, validCursor({ consumer_id: 'claude-session-b', last_sequence: 0 }));
  assert.deepStrictEqual(a.events.map(x => x.sequence), [2, 3]);
  assert.deepStrictEqual(b.events.map(x => x.sequence), [1, 2, 3]);
});

const validDelivery = over => Object.assign({
  schema_version: 1, message_id: 'msg-20261220-001',
  consumer_id: 'claude-session-a', status: 'posted',
  updated_at: '2026-12-20T01:00:00Z', evidence: 'transport accepted message',
}, over || {});
check('conversation bus: delivery ledger ยอมรับสถานะเริ่มต้นพร้อมหลักฐาน', () => {
  assert.strictEqual(bus.validateDelivery(validDelivery()).ok, true);
});
check('conversation bus: delivery ต้องเดินตาม lifecycle ทีละสถานะ', () => {
  const fetched = bus.advanceDelivery(validDelivery(), 'fetched', '2026-12-20T01:01:00Z', 'consumer fetched message');
  assert.strictEqual(fetched.ok, true);
  assert.strictEqual(fetched.value.status, 'fetched');
  assert.strictEqual(bus.advanceDelivery(fetched.value, 'acknowledged', '2026-12-20T01:02:00Z', 'ack').ok, false);
});
check('conversation bus: injected ต้องมีหลักฐานและ replay ซ้ำแบบเดิมต้อง idempotent', () => {
  const fetched = bus.advanceDelivery(validDelivery(), 'fetched', '2026-12-20T01:01:00Z', 'fetch-id:abc');
  const injected = bus.advanceDelivery(fetched.value, 'injected', '2026-12-20T01:02:00Z', 'hook-session:abc');
  assert.strictEqual(injected.ok, true);
  assert.strictEqual(bus.advanceDelivery(injected.value, 'injected', '2026-12-20T01:02:00Z', 'hook-session:abc').duplicate, true);
  assert.strictEqual(bus.advanceDelivery(injected.value, 'injected', '2026-12-20T01:03:00Z', 'different-evidence').ok, false);
  assert.strictEqual(bus.advanceDelivery(injected.value, 'acknowledged', '2026-12-20T01:01:30Z', 'ack').ok, false);
});
check('conversation bus: ปฏิเสธการข้ามสถานะและหลักฐานว่าง', () => {
  assert.strictEqual(bus.advanceDelivery(validDelivery(), 'injected', '2026-12-20T01:01:00Z', 'hook').ok, false);
  assert.strictEqual(bus.advanceDelivery(validDelivery(), 'fetched', '2026-12-20T01:01:00Z', '').ok, false);
});


const ledgerPath = path.join(tmp, 'delivery-ledger.jsonl');
const postedRecord = {
  schema_version: 1, message_id: 'msg-ledger-0001', consumer_id: 'claude-session-a',
  status: 'posted', updated_at: '2026-12-20T03:00:00Z', evidence: 'github-issue-comment:123',
};
check('delivery store: append posted แล้วอ่านคืนจาก hash chain ได้', () => {
  const result = deliveryStore.appendTransition(ledgerPath, postedRecord);
  assert.strictEqual(result.duplicate, false);
  const restored = deliveryStore.readLedger(ledgerPath);
  assert.strictEqual(restored.entries.length, 1);
  assert.strictEqual(restored.latest['msg-ledger-0001\nclaude-session-a'].status, 'posted');
});
check('delivery store: transition ต่อเนื่องและ replay ซ้ำไม่เพิ่มแถว', () => {
  const fetched = Object.assign({}, postedRecord, {
    status: 'fetched', updated_at: '2026-12-20T03:01:00Z', evidence: 'consumer-fetch:session-a',
  });
  assert.strictEqual(deliveryStore.appendTransition(ledgerPath, fetched).duplicate, false);
  assert.strictEqual(deliveryStore.appendTransition(ledgerPath, fetched).duplicate, true);
  assert.strictEqual(deliveryStore.readLedger(ledgerPath).entries.length, 2);
});
check('delivery store: ปฏิเสธข้ามสถานะและล็อกที่ถูกถืออยู่', () => {
  const skipped = Object.assign({}, postedRecord, {
    status: 'completed', updated_at: '2026-12-20T03:02:00Z', evidence: 'result:done',
  });
  assert.throws(() => deliveryStore.appendTransition(ledgerPath, skipped), /delivery state transition/);
  fs.writeFileSync(ledgerPath + '.lock', 'busy');
  assert.throws(() => deliveryStore.appendTransition(ledgerPath, Object.assign({}, postedRecord, {
    message_id: 'msg-ledger-0002',
  })), /locked by another writer/);
  fs.unlinkSync(ledgerPath + '.lock');
});
check('delivery store: hash mismatch และ partial tail ต้อง fail closed', () => {
  const tampered = path.join(tmp, 'tampered.jsonl');
  const raw = fs.readFileSync(ledgerPath, 'utf8');
  const changed = raw.replace('github-issue-comment:123', 'github-issue-comment:999');
  fs.writeFileSync(tampered, changed);
  assert.throws(() => deliveryStore.readLedger(tampered), /hash mismatch/);
  const partial = path.join(tmp, 'partial.jsonl');
  fs.writeFileSync(partial, raw + '{"broken":');
  assert.throws(() => deliveryStore.readLedger(partial), /incomplete final line/);
});


check('delivery store: duplicate lookup remains scoped when consumers are interleaved', () => {
  const other = Object.assign({}, postedRecord, {
    message_id: 'msg-ledger-0002', consumer_id: 'claude-session-b',
    updated_at: '2026-12-20T03:02:00Z', evidence: 'github-issue-comment:456',
  });
  deliveryStore.appendTransition(ledgerPath, other);
  const replay = deliveryStore.appendTransition(ledgerPath, Object.assign({}, postedRecord, {
    status: 'fetched', updated_at: '2026-12-20T03:01:00Z', evidence: 'consumer-fetch:session-a',
  }));
  assert.strictEqual(replay.duplicate, true);
  assert.strictEqual(replay.entry.delivery.consumer_id, 'claude-session-a');
  assert.strictEqual(replay.entry.delivery.status, 'fetched');
});
check('delivery store: ปฏิเสธ symlink ledger path', () => {
  const target = path.join(tmp, 'symlink-target.jsonl');
  const link = path.join(tmp, 'symlink-ledger.jsonl');
  fs.writeFileSync(target, '');
  fs.symlinkSync(target, link);
  assert.throws(() => deliveryStore.readLedger(link), /non-symlink/);
  assert.throws(() => deliveryStore.appendTransition(link, Object.assign({}, postedRecord, {
    message_id: 'msg-ledger-symlink',
  })), /non-symlink/);
});


check('delivery store: recovery rejects unknown ledger envelope fields', () => {
  const unknown = path.join(tmp, 'unknown-envelope.jsonl');
  fs.writeFileSync(unknown, JSON.stringify({
    schema_version: 1, ledger_sequence: 1, previous_hash: '0'.repeat(64),
    delivery: postedRecord, hash: '0'.repeat(64), admin_override: true,
  }) + '\n');
  assert.throws(() => deliveryStore.readLedger(unknown), /chain or record validation/);
});
check('delivery store: consumer histories remain independent in the ledger', () => {
  const otherPosted = Object.assign({}, postedRecord, {
    message_id: 'msg-ledger-independent', consumer_id: 'claude-session-b',
    updated_at: '2026-12-20T03:03:00Z', evidence: 'github-issue-comment:789',
  });
  deliveryStore.appendTransition(ledgerPath, otherPosted);
  const otherFetched = Object.assign({}, otherPosted, {
    status: 'fetched', updated_at: '2026-12-20T03:04:00Z', evidence: 'consumer-fetch:session-b',
  });
  deliveryStore.appendTransition(ledgerPath, otherFetched);
  const restored = deliveryStore.readLedger(ledgerPath);
  assert.strictEqual(restored.latest['msg-ledger-independent\nclaude-session-b'].status, 'fetched');
  assert.strictEqual(restored.latest['msg-ledger-0001\nclaude-session-a'].status, 'fetched');
});


const validAgent = over => Object.assign({
  schema_version: 1, agent_id: 'claude-reviewer-a', role: 'reviewer',
  runtime: 'claude-code', owner_id: 'project-owner', state: 'available',
  protocol_versions: ['house-bus-v1'], capabilities: ['repo.read', 'review'],
  updated_at: '2026-12-20T04:00:00Z',
}, over || {});
const validTask = over => Object.assign({
  schema_version: 1, task_id: 'task-house-001', requester_id: 'project-owner',
  owner_id: null, objective: 'Review the coordination contracts',
  acceptance_criteria: ['All schemas reject unknown fields', 'No execution is triggered'],
  priority: 'normal', state: 'proposed', depends_on: [],
  repository: 'NINO-MARIO/NINO', branch: 'feat/house-conversation-bus-protocol-2026-12-20',
  path_scope: ['house/'], requested_capabilities: ['repo.read'],
  created_at: '2026-12-20T04:00:00Z', updated_at: '2026-12-20T04:00:00Z',
}, over || {});
check('coordination model: validates bounded agent registry records', () => {
  assert.strictEqual(coordination.validateAgent(validAgent()).ok, true);
  assert.strictEqual(coordination.validateAgent(validAgent({ state: 'admin' })).ok, false);
  assert.strictEqual(coordination.validateAgent(validAgent({ capabilities: Array(33).fill('x') })).ok, false);
  assert.strictEqual(coordination.validateAgent(validAgent({ privilege_escalation: true })).ok, false);
});
check('coordination model: validates task contracts and dependency safety', () => {
  assert.strictEqual(coordination.validateTask(validTask()).ok, true);
  assert.strictEqual(coordination.validateTask(validTask({ depends_on: ['task-house-001'] })).ok, false);
  assert.strictEqual(coordination.validateTask(validTask({ repository: '../NINO' })).ok, false);
  assert.strictEqual(coordination.validateTask(validTask({ repository: 'NINO-MARIO/..' })).ok, false);
  assert.strictEqual(coordination.validateTask(validTask({ repository: './NINO' })).ok, false);
  assert.strictEqual(coordination.validateTask(validTask({ branch: 'main..evil' })).ok, false);
  assert.strictEqual(coordination.validateTask(validTask({ path_scope: ['../../secrets'] })).ok, false);
  assert.strictEqual(coordination.validateTask(validTask({ unexpected: true })).ok, false);
});
check('coordination model: validates lease expiry and fencing tokens', () => {
  const lease = {
    schema_version: 1, task_id: 'task-house-001', owner_session_id: 'claude-session-a',
    fencing_token: 7, heartbeat_at: '2026-12-20T04:00:00Z', expires_at: '2026-12-20T04:05:00Z',
  };
  assert.strictEqual(coordination.validateLease(lease).ok, true);
  assert.strictEqual(coordination.validateLease(Object.assign({}, lease, { expires_at: lease.heartbeat_at })).ok, false);
  assert.strictEqual(coordination.validateLease(Object.assign({}, lease, { fencing_token: 0 })).ok, false);
});
check('coordination model: task transitions require allowed state and monotonic time', () => {
  const ready = coordination.transitionTask(validTask(), 'ready', '2026-12-20T04:01:00Z');
  assert.strictEqual(ready.ok, true);
  assert.strictEqual(ready.value.updated_at, '2026-12-20T04:01:00Z');
  assert.strictEqual(coordination.transitionTask(validTask(), 'completed', '2026-12-20T04:01:00Z').ok, false);
  assert.strictEqual(coordination.transitionTask(validTask(), 'ready', '2026-12-20T03:59:00Z').ok, false);
});


check('read-only coordinator: aggregates valid agents and tasks without execution', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z',
    agents: [validAgent({ updated_at: '2026-12-20T04:01:00Z' })],
    tasks: [validTask()],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.read_only, true);
  assert.strictEqual(snapshot.value.agent_count, 1);
  assert.strictEqual(snapshot.value.agents.available, 1);
  assert.strictEqual(snapshot.value.tasks.proposed, 1);
  assert.strictEqual(snapshot.value.health, 'observed');
});
check('read-only coordinator: flags stale agents and unresolved task dependencies', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T05:00:00Z',
    agents: [validAgent({ updated_at: '2026-12-20T04:00:00Z' })],
    tasks: [validTask({ depends_on: ['task-not-present'] })],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.agents.stale, 1);
  assert.strictEqual(snapshot.value.unresolved_dependency_count, 1);
  assert.strictEqual(snapshot.value.health, 'degraded');
});
check('read-only coordinator: distinguishes missing dependencies from unfinished dependencies', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z', agents: [],
    tasks: [validTask({ task_id: 'task-prerequisite', state: 'running' }),
      validTask({ task_id: 'task-dependent', depends_on: ['task-prerequisite'] }),
      validTask({ task_id: 'task-ready', state: 'completed' }),
      validTask({ task_id: 'task-after-ready', depends_on: ['task-ready'] })],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.unresolved_dependency_count, 0);
  assert.strictEqual(snapshot.value.waiting_dependency_count, 1);
  assert.strictEqual(snapshot.value.waiting_dependencies[0].dependency_state, 'running');
  assert.strictEqual(snapshot.value.readiness.find(item => item.task_id === 'task-dependent').eligible, false);
  assert.strictEqual(snapshot.value.health, 'observed');
});
check('read-only coordinator: blocked and failed tasks degrade health', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z', agents: [],
    tasks: [validTask({ task_id: 'task-blocked', state: 'blocked' }), validTask({ task_id: 'task-failed', state: 'failed' })],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.tasks.blocked, 1);
  assert.strictEqual(snapshot.value.tasks.failed, 1);
  assert.strictEqual(snapshot.value.health, 'degraded');
});
check('read-only coordinator: readiness requires completed dependencies and a fresh capable owner', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z',
    agents: [validAgent({ agent_id: 'agent-ready', capabilities: ['repo.read', 'review'], updated_at: '2026-12-20T04:01:00Z' })],
    tasks: [validTask({ task_id: 'task-prerequisite', state: 'completed' }),
      validTask({ task_id: 'task-eligible', state: 'ready', owner_id: 'agent-ready', depends_on: ['task-prerequisite'] }),
      validTask({ task_id: 'task-no-owner', state: 'ready' }),
      validTask({ task_id: 'task-missing-cap', state: 'ready', owner_id: 'agent-ready', requested_capabilities: ['repo.write'] })],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.readiness.find(item => item.task_id === 'task-eligible').eligible, true);
  assert.strictEqual(snapshot.value.readiness.find(item => item.task_id === 'task-no-owner').reasons.includes('agent-unassigned'), true);
  assert.strictEqual(snapshot.value.readiness.find(item => item.task_id === 'task-missing-cap').reasons.includes('capability-missing:repo.write'), true);
});
check('read-only coordinator: detects overlapping active file scopes but ignores disjoint paths and branches', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z', agents: [],
    tasks: [validTask({ task_id: 'task-a', state: 'running', path_scope: ['house/'] }),
      validTask({ task_id: 'task-b', state: 'review', path_scope: ['house/coordinator.js'] }),
      validTask({ task_id: 'task-c', state: 'running', path_scope: ['docs/'] }),
      validTask({ task_id: 'task-d', state: 'running', branch: 'other-branch', path_scope: ['house/'] })],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.conflict_count, 1);
  assert.deepStrictEqual(snapshot.value.conflicts[0].task_ids, ['task-a', 'task-b']);
  assert.strictEqual(snapshot.value.conflicts[0].conflict_type, 'active');
  assert.strictEqual(snapshot.value.readiness.find(item => item.task_id === 'task-a').eligible, false);
});
check('read-only coordinator: groups ready tasks into non-overlapping parallel batches', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z',
    agents: [
      validAgent({ agent_id: 'agent-a', updated_at: '2026-12-20T04:01:00Z' }),
      validAgent({ agent_id: 'agent-b', updated_at: '2026-12-20T04:01:00Z' }),
      validAgent({ agent_id: 'agent-c', updated_at: '2026-12-20T04:01:00Z' }),
    ],
    tasks: [
      validTask({ task_id: 'task-a', state: 'ready', owner_id: 'agent-a', path_scope: ['house/'] }),
      validTask({ task_id: 'task-b', state: 'ready', owner_id: 'agent-b', path_scope: ['house/coordinator.js'] }),
      validTask({ task_id: 'task-c', state: 'ready', owner_id: 'agent-c', path_scope: ['docs/'] }),
    ],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.conflict_count, 1);
  assert.strictEqual(snapshot.value.conflicts[0].conflict_type, 'planned');
  assert.strictEqual(snapshot.value.readiness.every(item => item.eligible), true);
  assert.strictEqual(snapshot.value.parallel_groups.length, 2);
  assert.deepStrictEqual(snapshot.value.parallel_groups[0], ['task-a', 'task-c']);
  assert.deepStrictEqual(snapshot.value.parallel_groups[1], ['task-b']);
});
check('read-only coordinator: ready work overlapping active work is not eligible', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z',
    agents: [validAgent({ agent_id: 'agent-ready', updated_at: '2026-12-20T04:01:00Z' })],
    tasks: [
      validTask({ task_id: 'task-active', state: 'running', path_scope: ['house/'] }),
      validTask({ task_id: 'task-ready', state: 'ready', owner_id: 'agent-ready', path_scope: ['house/coordinator.js'] }),
    ],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.strictEqual(snapshot.value.conflict_count, 1);
  assert.strictEqual(snapshot.value.conflicts[0].conflict_type, 'active');
  assert.strictEqual(snapshot.value.readiness.find(item => item.task_id === 'task-ready').eligible, false);
  assert.strictEqual(snapshot.value.parallel_groups.length, 0);
});
check('read-only coordinator: rejects duplicate IDs, cycles and unknown snapshot fields', () => {
  const duplicate = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z',
    agents: [], tasks: [validTask(), validTask()],
  });
  assert.strictEqual(duplicate.ok, false);
  const a = validTask({ task_id: 'task-a', depends_on: ['task-b'] });
  const b = validTask({ task_id: 'task-b', depends_on: ['task-a'] });
  const cycle = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z', agents: [], tasks: [a, b],
  });
  assert.strictEqual(cycle.ok, true);
  assert.strictEqual(cycle.value.dependency_cycle, true);
  assert.strictEqual(cycle.value.health, 'degraded');
  assert.strictEqual(coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z', agents: [], tasks: [], run_now: true,
  }).ok, false);
});



check('task graph: returns deterministic dependency order, layers, and reverse edges without mutating tasks', () => {
  const tasks = [
    validTask({ task_id: 'task-final', depends_on: ['task-middle'] }),
    validTask({ task_id: 'task-middle', depends_on: ['task-start'] }),
    validTask({ task_id: 'task-independent' }),
    validTask({ task_id: 'task-start' }),
  ];
  const before = JSON.stringify(tasks);
  const graph = coordination.analyzeTaskGraph(tasks);
  assert.strictEqual(graph.ok, true);
  assert.deepStrictEqual(graph.value.topological_order, ['task-independent', 'task-start', 'task-middle', 'task-final']);
  assert.deepStrictEqual(graph.value.dependency_layers, [
    ['task-independent', 'task-start'], ['task-middle'], ['task-final'],
  ]);
  assert.deepStrictEqual(graph.value.edges, [
    { from: 'task-middle', to: 'task-final' },
    { from: 'task-start', to: 'task-middle' },
  ]);
  assert.deepStrictEqual(graph.value.nodes.find(node => node.task_id === 'task-start').dependent_task_ids, ['task-middle']);
  assert.strictEqual(JSON.stringify(tasks), before);
});

check('task graph: reports missing dependencies and distinguishes cycle members from downstream blocked tasks', () => {
  const tasks = [
    validTask({ task_id: 'task-cycle-a', depends_on: ['task-cycle-b'] }),
    validTask({ task_id: 'task-cycle-b', depends_on: ['task-cycle-a'] }),
    validTask({ task_id: 'task-downstream', depends_on: ['task-cycle-a'] }),
    validTask({ task_id: 'task-missing', depends_on: ['task-not-found'] }),
    validTask({ task_id: 'task-missing-downstream', depends_on: ['task-missing'] }),
    validTask({ task_id: 'task-independent' }),
  ];
  const graph = coordination.analyzeTaskGraph(tasks);
  assert.strictEqual(graph.ok, true);
  assert.deepStrictEqual(graph.value.cycle_task_ids, ['task-cycle-a', 'task-cycle-b']);
  assert.deepStrictEqual(graph.value.cycle_blocked_task_ids, ['task-downstream']);
  assert.deepStrictEqual(graph.value.unresolved_dependencies, [
    { task_id: 'task-missing', depends_on: 'task-not-found' },
  ]);
  assert.deepStrictEqual(graph.value.unresolved_blocked_task_ids, ['task-missing', 'task-missing-downstream']);
  assert.deepStrictEqual(graph.value.topological_order, ['task-independent']);
  assert.deepStrictEqual(graph.value.dependency_layers, [['task-independent']]);
  assert.strictEqual(graph.value.has_cycle, true);
});

check('task graph: rejects duplicate, malformed, and over-limit input', () => {
  assert.strictEqual(coordination.analyzeTaskGraph([validTask(), validTask()]).ok, false);
  assert.strictEqual(coordination.analyzeTaskGraph([validTask({ extra: true })]).ok, false);
  assert.strictEqual(coordination.analyzeTaskGraph(Array(257).fill(null)).ok, false);
});

check('read-only coordinator: exposes additive task graph details without changing legacy diagnostics', () => {
  const snapshot = coordinator.summarize({
    schema_version: 1, observed_at: '2026-12-20T04:02:00Z', agents: [],
    tasks: [
      validTask({ task_id: 'task-leaf', depends_on: ['task-root'] }),
      validTask({ task_id: 'task-root' }),
    ],
  });
  assert.strictEqual(snapshot.ok, true);
  assert.deepStrictEqual(snapshot.value.task_graph.topological_order, ['task-root', 'task-leaf']);
  assert.deepStrictEqual(snapshot.value.task_graph.dependency_layers, [['task-root'], ['task-leaf']]);
  assert.strictEqual(snapshot.value.unresolved_dependency_count, 0);
  assert.strictEqual(snapshot.value.dependency_cycle, false);
  assert.strictEqual(snapshot.value.read_only, true);
});

const validThread = over => Object.assign({
  schema_version: 1, thread_id: 'thread-campus-001', title: 'Shared architecture review',
  topic: 'architecture', created_by: 'owner-main', created_at: NOW, status: 'open',
  participants: ['owner-main', 'claude-agent', 'chatgpt-agent'],
  message_ids: ['message-campus-001'], linked_task_ids: [], linked_lesson_ids: [],
}, over || {});
const validLesson = over => Object.assign({
  schema_version: 1, lesson_id: 'lesson-campus-001', title: 'Context handoff basics',
  learning_objective: 'Understand evidence-based context handoff', facilitator: 'owner-main',
  source_refs: [{ ref: 'https://example.org/docs', kind: 'url', retrieved_at: NOW }],
  outline: ['Transport vs delivery'], key_claims: ['Posting is not injection'],
  open_questions: [], exercise: 'Classify delivery states', review_rubric: 'Use source evidence',
  summary: 'A handoff needs destination evidence', version: 1, created_at: NOW, updated_at: NOW,
}, over || {});
const validCouncil = over => Object.assign({
  schema_version: 1, council_id: 'council-campus-001', objective: 'Review a design proposal',
  created_at: NOW, status: 'proposed',
  participants: [
    { participant_id: 'claude-agent', role: 'claude_delegate', adapter_kind: 'provider_api', state: 'declared', provider: 'claude' },
    { participant_id: 'chatgpt-agent', role: 'chatgpt_delegate', adapter_kind: 'provider_api', state: 'declared', provider: 'openai' },
  ],
  max_rounds: 2, budget: { max_tokens: 12000, timeout_seconds: 300, max_cost_usd: 2 },
  context_allowlist: ['task_brief', 'approved_sources'],
}, over || {});
const validPackage = over => Object.assign({
  schema_version: 2, package_id: 'package-campus-001', council_id: 'council-campus-001',
  destination_id: 'claude-session-001', created_at: NOW, expires_at: '2026-12-21T12:00:00Z',
  status: 'prepared', content: 'Verified findings and unresolved questions',
  context_allowlist: ['task_brief', 'approved_sources', 'repo_metadata'],
  context_classes: ['task_brief', 'repo_metadata'],
  evidence: ['https://github.com/NINO-MARIO/NINO/issues/204'],
}, over || {});

check('learning campus: validates forum threads and rejects unknown or duplicate fields', () => {
  assert.strictEqual(campus.validateThread(validThread()).ok, true);
  assert.strictEqual(campus.validateThread(validThread({ status: 'deleted' })).ok, false);
  assert.strictEqual(campus.validateThread(validThread({ participants: ['owner-main', 'owner-main'] })).ok, false);
  assert.strictEqual(campus.validateThread(validThread({ hidden: true })).ok, false);
});
check('learning campus: lesson artifacts require provenance and monotonic version timestamps', () => {
  assert.strictEqual(campus.validateLesson(validLesson()).ok, true);
  assert.strictEqual(campus.validateLesson(validLesson({ source_refs: [] })).ok, false);
  assert.strictEqual(campus.validateLesson(validLesson({ updated_at: '2026-12-08T12:00:00Z' })).ok, false);
  assert.strictEqual(campus.validateLesson(validLesson({ source_refs: [{ ref: 'x', kind: 'unknown', retrieved_at: NOW }] })).ok, false);
});
check('learning campus: council bounds participants, rounds, budgets and approved context classes', () => {
  assert.strictEqual(campus.validateCouncil(validCouncil()).ok, true);
  assert.strictEqual(campus.validateCouncil(validCouncil({ max_rounds: 3 })).ok, false);
  assert.strictEqual(campus.validateCouncil(validCouncil({ context_allowlist: ['task_brief', 'mim_private'] })).ok, false);
  assert.strictEqual(campus.validateCouncil(validCouncil({ context_allowlist: ['everything'] })).ok, false);
  assert.strictEqual(campus.validateCouncil(validCouncil({ participants: [validCouncil().participants[0], validCouncil().participants[0]] })).ok, false);
  assert.strictEqual(campus.validateCouncil(validCouncil({ budget: { max_tokens: 999999999, timeout_seconds: 300, max_cost_usd: 2 } })).ok, false);
});
check('learning campus: enforces destination context allowlists and consumer-attested injection lifecycle', () => {
  const prepared = validPackage();
  assert.strictEqual(campus.validateContextPackage(prepared).ok, true);
  assert.strictEqual(campus.validateContextPackage(validPackage({ expires_at: NOW })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ context_classes: ['mim_private'] })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ context_classes: ['task_brief', 'mim_private'] })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ context_allowlist: ['task_brief', 'mim_private'] })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ context_allowlist: ['task_brief'], context_classes: ['approved_sources'] })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ schema_version: 1 })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ status: 'injected', evidence: [] })).ok, false);
  assert.strictEqual(campus.validateContextPackage(validPackage({ status: 'submitted' })).ok, false);
  const submitted = campus.advancePackage(prepared, 'submitted', 'adapter-request:abc123', '2026-12-20T12:01:00Z');
  assert.strictEqual(submitted.ok, true);
  assert.strictEqual(campus.validateContextPackage(submitted.value).ok, true);
  assert.strictEqual(campus.advancePackage(submitted.value, 'completed', 'result', '2026-12-20T12:02:00Z').ok, false);
  assert.strictEqual(campus.advancePackage(submitted.value, 'injected', '', '2026-12-20T12:02:00Z').ok, false);
  assert.strictEqual(campus.advancePackage(submitted.value, 'injected', 'receipt:injected-001', '2026-12-20T12:02:00Z').ok, false);
  const digest = campus.contextPackageDigest(submitted.value);
  const receipt = {
    receipt_id: 'receipt-injected-001', consumer_id: 'claude-hook-consumer',
    session_id: submitted.value.destination_id, package_id: submitted.value.package_id,
    content_sha256: digest, observed_at: '2026-12-20T12:02:00Z',
    evidence_ref: 'hook-observation:session-001:message-001',
  };
  assert.strictEqual(campus.validateConsumerReceipt(receipt, submitted.value).ok, true);
  const injected = campus.recordPackageInjection(submitted.value, receipt);
  assert.strictEqual(injected.ok, true);
  assert.strictEqual(injected.value.status, 'injected');
  assert.strictEqual(injected.value.content_sha256, digest);
  assert.strictEqual(campus.validateContextPackage(injected.value).ok, true);
  assert.strictEqual(campus.recordPackageInjection(submitted.value, Object.assign({}, receipt, { session_id: 'other-session' })).ok, false);
  assert.strictEqual(campus.recordPackageInjection(submitted.value, Object.assign({}, receipt, { content_sha256: '0'.repeat(64) })).ok, false);
  assert.strictEqual(campus.recordPackageInjection(submitted.value, Object.assign({}, receipt, { observed_at: '2026-12-19T12:00:00Z' })).ok, false);
  assert.strictEqual(campus.validateContextPackage(Object.assign({}, injected.value, { consumer_receipt: undefined })).ok, false);
  const acknowledged = campus.advancePackage(injected.value, 'acknowledged', 'ack:claude-lane', '2026-12-20T12:03:00Z');
  assert.strictEqual(acknowledged.ok, true);
  assert.strictEqual(campus.validateContextPackage(acknowledged.value).ok, true);
  const badLastEvidence = Object.assign({}, submitted.value, { last_evidence: 'unrecorded-evidence' });
  assert.strictEqual(campus.validateContextPackage(badLastEvidence).ok, false);
  const fullEvidence = validPackage({ evidence: ['e1','e2','e3','e4','e5','e6','e7','e8'] });
  assert.strictEqual(campus.advancePackage(fullEvidence, 'submitted', 'e9', '2026-12-20T12:01:00Z').ok, false);
  const noPriorEvidence = campus.advancePackage(validPackage({ evidence: [] }), 'submitted', 'receipt:submitted-001', '2026-12-20T12:01:00Z');
  assert.strictEqual(noPriorEvidence.ok, true);
  assert.strictEqual(campus.validateContextPackage(noPriorEvidence.value).ok, true);
});


check('learning campus: rejects package transition timestamps after expiry', () => {
  const submitted = campus.advancePackage(validPackage(), 'submitted', 'submission-evidence', '2026-12-20T12:01:00Z');
  assert.strictEqual(submitted.ok, true);
  const expiredTransition = Object.assign({}, submitted.value, { updated_at: '2026-12-22T12:00:00Z' });
  assert.strictEqual(campus.validateContextPackage(expiredTransition).ok, false);
  assert.strictEqual(campus.advancePackage(validPackage(), 'submitted', 'late-evidence', '2026-12-22T12:00:00Z').ok, false);
});

check('learning campus: last_evidence must identify the newest evidence entry', () => {
  const submitted = campus.advancePackage(validPackage(), 'submitted', 'submission-evidence', '2026-12-20T12:01:00Z');
  assert.strictEqual(submitted.ok, true);
  const staleEvidence = Object.assign({}, submitted.value, { last_evidence: submitted.value.evidence[0] });
  assert.strictEqual(campus.validateContextPackage(staleEvidence).ok, false);
});

const validMiniCard = (over) => Object.assign({
  schema_version: 1, participant_id: 'claude-mini-001', provider: 'claude',
  representation: 'authorized_delegate', model_label: 'Claude delegate',
  identity_state: 'declared', role: 'claude_delegate', adapter_kind: 'provider_api',
  owner_id: 'owner-main', state: 'available', capabilities: ['propose', 'review'],
  context_allowlist: ['task_brief', 'approved_sources'], updated_at: NOW,
}, over || {});
const validMiniSession = (over) => Object.assign({
  schema_version: 1, session_id: 'council-session-001', thread_id: 'thread-campus-001',
  objective: 'Compare two architecture proposals', created_at: NOW, updated_at: NOW,
  status: 'proposed',
  participants: [validMiniCard(), validMiniCard({
    participant_id: 'chatgpt-mini-001', provider: 'openai', model_label: 'ChatGPT delegate',
    role: 'chatgpt_delegate', capabilities: ['propose', 'review'],
  })],
  max_rounds: 2, turn_count: 0,
}, over || {});
const validMiniTurn = (over) => Object.assign({
  schema_version: 1, turn_id: 'council-turn-001', session_id: 'council-session-001',
  participant_id: 'claude-mini-001', phase: 'proposal', round: 1, sequence: 1,
  created_at: '2026-12-20T12:01:00Z', content: 'Proposal with trade-offs and limits.',
  evidence_refs: ['https://example.org/source'], uncertainties: ['Runtime integration is unverified'],
  parent_turn_ids: [],
}, over || {});
check('mini-agent protocol: participant cards distinguish delegates from literal model copies', () => {
  assert.strictEqual(miniAgent.validateParticipantCard(validMiniCard()).ok, true);
  assert.strictEqual(miniAgent.validateParticipantCard(validMiniCard({ representation: 'literal_clone' })).ok, false);
  assert.strictEqual(miniAgent.validateParticipantCard(validMiniCard({ identity_state: 'adapter_verified' })).ok, false);
  assert.strictEqual(miniAgent.validateParticipantCard(validMiniCard({ context_allowlist: ['mim_private'] })).ok, false);
  assert.strictEqual(miniAgent.validateParticipantCard(validMiniCard({ unexpected_tool_access: true })).ok, false);
});
check('mini-agent protocol: validates bounded sessions and rejects duplicate or oversized participants', () => {
  assert.strictEqual(miniAgent.validateSession(validMiniSession()).ok, true);
  assert.strictEqual(miniAgent.validateSession(validMiniSession({ participants: [validMiniCard()] })).ok, false);
  assert.strictEqual(miniAgent.validateSession(validMiniSession({ participants: [validMiniCard(), validMiniCard()] })).ok, false);
  assert.strictEqual(miniAgent.validateSession(validMiniSession({ max_rounds: 3 })).ok, false);
});
check('mini-agent protocol: validates ordered turns and requires cross-review of another participant', () => {
  const session = validMiniSession({ status: 'collecting', turn_count: 2, updated_at: '2026-12-20T12:02:00Z' });
  const proposalA = validMiniTurn();
  const proposalB = validMiniTurn({
    turn_id: 'council-turn-002', participant_id: 'chatgpt-mini-001',
    sequence: 2, created_at: '2026-12-20T12:02:00Z', content: 'Alternative proposal.',
  });
  const review = validMiniTurn({
    turn_id: 'council-turn-003', phase: 'cross_review', sequence: 3,
    created_at: '2026-12-20T12:03:00Z', parent_turn_ids: ['council-turn-002'],
  });
  const withReview = Object.assign({}, session, { turn_count: 3, updated_at: review.created_at });
  assert.strictEqual(miniAgent.validateTranscript(withReview, [proposalA, proposalB, review]).ok, true);
  assert.strictEqual(miniAgent.validateTranscript(withReview, [proposalA, proposalB, Object.assign({}, review, { parent_turn_ids: ['council-turn-001'] })]).ok, false);
  assert.strictEqual(miniAgent.validateTranscript(withReview, [proposalA, Object.assign({}, proposalB, { sequence: 3 }), review]).ok, false);
  assert.strictEqual(miniAgent.validateTranscript(withReview, [proposalA, proposalB, Object.assign({}, review, { phase: 'synthesis' })]).ok, false);
  assert.strictEqual(miniAgent.validateTranscript(withReview, [proposalA, proposalB, Object.assign({}, review, { round: 2, evidence_refs: [] })]).ok, false);
  assert.strictEqual(miniAgent.validateTranscript(Object.assign({}, withReview, { max_rounds: 1 }), [proposalA, proposalB, Object.assign({}, review, { round: 2 })]).ok, false);
});
check('mini-agent protocol: appendTurn and session transitions require monotonic evidence-backed progress', () => {
  const session = validMiniSession({ status: 'collecting' });
  const appended = miniAgent.appendTurn(session, [], validMiniTurn());
  assert.strictEqual(appended.ok, true);
  assert.strictEqual(appended.session.turn_count, 1);
  assert.strictEqual(miniAgent.appendTurn(appended.session, appended.turns, validMiniTurn({
    turn_id: 'council-turn-002', sequence: 2, created_at: '2026-12-20T11:59:00Z',
  })).ok, false);
  assert.strictEqual(miniAgent.appendTurn(appended.session, appended.turns, validMiniTurn({
    turn_id: 'council-turn-002', phase: 'cross_review', sequence: 2,
    created_at: '2026-12-20T12:02:00Z', parent_turn_ids: ['council-turn-001'],
  })).ok, false);
  const crossed = miniAgent.advanceSession(session, 'cross_review', '2026-12-20T12:01:00Z', 'event:proposal-set');
  assert.strictEqual(crossed.ok, true);
  const invalidSkip = miniAgent.advanceSession(validMiniSession(), 'cross_review', '2026-12-20T12:01:00Z', 'event:proposal-set');
  assert.strictEqual(invalidSkip.ok, false);
  const missingEvidence = miniAgent.advanceSession(session, 'cross_review', '2026-12-20T12:01:00Z', '');
  assert.strictEqual(missingEvidence.ok, false);
  const started = miniAgent.advanceSession(validMiniSession(), 'collecting', '2026-12-20T12:01:00Z', 'event:session-opened');
  assert.strictEqual(started.ok, true);
  assert.strictEqual(miniAgent.advanceSession(started.value, 'cross_review', '2026-12-20T12:02:00Z', '').ok, false);
  const advanced = miniAgent.advanceSession(started.value, 'cross_review', '2026-12-20T12:02:00Z', 'event:proposal-set');
  assert.strictEqual(advanced.ok, true);
  assert.strictEqual(miniAgent.validateSession(advanced.value).ok, true);
});


const validResourceAgent = over => Object.assign({
  agent_id: 'agent-claude-001', owner_id: 'owner-main', state: 'available',
  max_concurrent_sessions: 2, max_concurrent_tasks: 3, last_seen_at: NOW,
  capability_tags: ['review', 'research'],
}, over || {});
const validResourcePool = over => Object.assign({
  pool_id: 'pool-provider-001', owner_id: 'owner-main', kind: 'provider_request',
  capacity: 5, observed_at: NOW, state: 'available', unit_label: 'request',
}, over || {});
const validResourceAssignment = over => Object.assign({
  assignment_id: 'assignment-001', agent_id: 'agent-claude-001', owner_id: 'owner-main',
  pool_id: 'pool-provider-001', session_id: 'session-alpha', units: 2, state: 'active',
  fencing_token: 1, created_at: '2026-12-09T11:00:00.000Z',
  expires_at: '2026-12-09T13:00:00.000Z', task_id: 'task-alpha',
}, over || {});
const validResourceSnapshot = over => Object.assign({
  schema_version: 1, observed_at: NOW,
  agents: [validResourceAgent()], pools: [validResourcePool()],
  assignments: [validResourceAssignment()],
}, over || {});
check('agent resources: validates bounded agent, pool and assignment records', () => {
  assert.strictEqual(agentResources.validateAgent(validResourceAgent()).ok, true);
  assert.strictEqual(agentResources.validatePool(validResourcePool()).ok, true);
  assert.strictEqual(agentResources.validateAssignment(validResourceAssignment()).ok, true);
  assert.strictEqual(agentResources.validateAgent(validResourceAgent({ max_concurrent_sessions: -1 })).ok, false);
  assert.strictEqual(agentResources.validatePool(validResourcePool({ capacity: 1.5 })).ok, false);
  assert.strictEqual(agentResources.validateAssignment(validResourceAssignment({ fencing_token: 0 })).ok, false);
});
check('agent resources: detects over-capacity, duplicate IDs, owner mismatch and stale heartbeat', () => {
  assert.strictEqual(agentResources.validateSnapshot(validResourceSnapshot()).ok, true);
  assert.strictEqual(agentResources.validateSnapshot(validResourceSnapshot({
    assignments: [validResourceAssignment(), validResourceAssignment({ assignment_id: 'assignment-002', session_id: 'session-beta', task_id: 'task-beta', units: 4 })],
  })).ok, false);
  assert.strictEqual(agentResources.validateSnapshot(validResourceSnapshot({
    assignments: [validResourceAssignment(), validResourceAssignment({ assignment_id: 'assignment-001' })],
  })).ok, false);
  assert.strictEqual(agentResources.validateSnapshot(validResourceSnapshot({
    assignments: [validResourceAssignment({ owner_id: 'other-owner' })],
  })).ok, false);
  assert.strictEqual(agentResources.validateSnapshot(validResourceSnapshot({
    agents: [validResourceAgent({ last_seen_at: '2026-12-09T11:00:00.000Z' })],
  })).ok, false);
  assert.strictEqual(agentResources.validateSnapshot(validResourceSnapshot({
    pools: [validResourcePool({ observed_at: '2026-12-09T11:00:00.000Z' })],
  })).ok, false);
});
check('agent resources: enforces per-agent session/task limits and rejects malformed snapshots safely', () => {
  const busy = validResourceSnapshot({
    agents: [validResourceAgent({ max_concurrent_sessions: 1, max_concurrent_tasks: 1 })],
    assignments: [
      validResourceAssignment(),
      validResourceAssignment({ assignment_id: 'assignment-002', session_id: 'session-beta', task_id: 'task-beta', units: 1 }),
    ],
  });
  assert.strictEqual(agentResources.validateSnapshot(busy).ok, false);
  assert.strictEqual(agentResources.validateSnapshot({ schema_version: 1, observed_at: NOW, agents: [null], pools: [], assignments: [] }).ok, false);
});
check('agent resources: planner is deterministic, advisory and never writes assignments', () => {
  const snapshot = validResourceSnapshot({ assignments: [] });
  const requests = [
    { request_id: 'request-alpha', agent_id: 'agent-claude-001', owner_id: 'owner-main', session_id: 'session-alpha', kind: 'provider_request', units: 3 },
    { request_id: 'request-beta', agent_id: 'agent-claude-001', owner_id: 'owner-main', session_id: 'session-beta', kind: 'provider_request', units: 3 },
  ];
  const before = JSON.stringify(snapshot);
  const plan = agentResources.planAllocations(snapshot, requests, NOW);
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(plan.allocations.length, 1);
  assert.strictEqual(plan.unallocated.length, 1);
  assert.strictEqual(plan.allocations[0].advisory, true);
  assert.strictEqual(JSON.stringify(snapshot), before);
  assert.strictEqual(agentResources.planAllocations(snapshot, requests, '2026-12-09T13:00:00.000Z').unallocated[0].reason, 'agent heartbeat is stale or from the future');
  assert.strictEqual(agentResources.planAllocations(snapshot, [Object.assign({}, requests[0], { privileged: true })], NOW).unallocated[0].reason.includes('unknown field privileged'), true);
});

require('../runtime/security/security.test.js').run(check);
for (const runtimeTest of [
  'runtime-agent.test.js', 'runtime-server.test.js', 'runtime-client.test.js',
  'worker.test.js', 'heartbeat-reporter.test.js', 'worker-pool.test.js', 'github-observer.test.js', 'deployment.test.js', 'command-handler.test.js', 'repair-supervisor.test.js', 'browserless-session-broker.test.js',
]) {
  require('node:child_process').execFileSync(process.execPath, [
    require('node:path').join(__dirname, '..', 'runtime', 'agent', runtimeTest),
  ], { stdio: 'inherit' });
}




for (const testFile of [
  'tools/test/llm-roster.test.js',
  'tools/test/llm-pool.test.js',
  'tools/test/llm-search.test.js',
  'tools/test/delegate.test.js',
  'tools/agent-capability-audit.test.js',
]) {
  require('node:child_process').execFileSync(process.execPath, [
    require('node:path').join(__dirname, '..', testFile),
  ], { stdio: 'inherit' });
}

fs.rmSync(tmp, { recursive: true, force: true });
require('./repo-intelligence-summary.test.js');
require('./perspective-log.test.js');
require('./guest-admission-model.test.js');
require('./clone-thinking-personas.test.js');
require('./clone-thinking-adapter.test.js');
require('./clone-thinking-bus-adapter.test.js');
require('./repo-work-council.test.js');
require('./repo-work-council-report.test.js');
require('../tools/test/admission-policy.test.js');
require('../tools/test/repo-conveyor-topology.test.js');
require('../tools/test/repo-conveyor-execution-guard.test.js');
require('../tools/test/github-stack-evidence.test.js');
require('../tools/test/agent-input-trust-policy.test.js');
require('../tools/test/github-agent-write-target.test.js');
require('../tools/test/repo-bottleneck-engine.test.js');
require('../tools/test/operator-decision-engine.test.js');
require('../tools/test/registry-shards.test.js');

const githubEvidenceSuite = require('./repo-work-council-github-evidence.test.js');
Promise.resolve(githubEvidenceSuite)
  .then(() => require('./repo-work-council-cli.test.js'))
  .then(() => require('./repo-work-council-stack.test.js'))
  .then(() => require('./repo-work-council-stack-cli.test.js'))
  .then(() => {
    for (const runtimeTest of [
      'runtime-agent.test.js', 'runtime-server.test.js', 'runtime-client.test.js',
      'worker.test.js', 'github-observer.test.js', 'deployment.test.js', 'command-handler.test.js',
    ]) {
      require('node:child_process').execFileSync(process.execPath, [
        require('node:path').join(__dirname, '..', 'runtime', 'agent', runtimeTest),
      ], { stdio: 'inherit' });
    }
    require('node:child_process').execFileSync(process.execPath, [
      require('node:path').join(__dirname, '..', 'tools', 'test', 'claude-proxy.test.js'),
    ], { stdio: 'inherit' });
    console.log('PASS ' + passed + ' checks');
  }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
