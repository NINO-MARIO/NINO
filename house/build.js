#!/usr/bin/env node
/* บ้านของ Claude: รวบรวมสถานะจริงจากหลายช่องทาง แล้วประเมินด้วยกฎใน rules.js
   ช่องทาง (ใช้ทุกช่องที่ทำได้ในที่นั้น และบันทึกว่าข้อมูลมาจากช่องไหนไว้ใน state.sources):
     1. git (ในเครื่อง)              สาขา, ahead, วันที่ commit, HANDOFF.md, เลข PR จากชื่อ commit "(#N)"
     2. git ls-remote (โปรโตคอล git) สาขามีบนรีโมตหรือไม่, เลข PR ทั้งหมดจาก refs/pull/<N>/head
     3. gh CLI (GraphQL)             gh pr list, gh run list
     4. gh CLI (REST)                gh api repos/.../pulls, .../actions/runs  (ใช้เมื่อ 3 ใช้ไม่ได้ เช่นเซสชัน Claude Code)
     5. ตัวเชื่อม GitHub ของ Claude   house/connector.json ที่ Claude เขียนตอน --write (ใช้เมื่อ 3 และ 4 ใช้ไม่ได้)
   ลำดับความสำคัญของ GitHub: gh GraphQL > gh REST > connector.json > ไม่มี
   คำสั่ง:
     node house/build.js            สรุปในเครื่อง
     node house/build.js --write    เขียน house/state.json (ภาพที่แท็บ "บ้าน" อ่าน)
     node house/build.js --ci       โหมด CI: พิมพ์ markdown สำหรับ Job Summary และคอมเมนต์ PR
   ไม่มีตัวตั้งเวลา ไม่มี keep-alive ไม่เขียนอะไรบน GitHub (ยกเว้นเวิร์กโฟลว์ที่คอมเมนต์ PR) */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const rules = require('./rules.js');

// ---------- คำสั่งภายนอก ----------
function run(cmd, args, timeout) {
  try {
    return { ok: true, out: execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: timeout || 30000 }) };
  } catch (e) {
    const msg = String((e.stderr && e.stderr.toString()) || e.message || 'ไม่ทราบสาเหตุ').split('\n').find(l => l.trim()) || 'ไม่ทราบสาเหตุ';
    return { ok: false, error: msg.slice(0, 200) };
  }
}
function git(args) {
  const r = run('git', args, 15000);
  return r.ok ? r.out.trim() : null;
}

// ---------- 1. git ในเครื่อง ----------
function collectGit() {
  const sha = git(['rev-parse', 'HEAD']);
  if (!sha) return null;
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'HEAD';
  const headDate = git(['log', '-1', '--format=%cI', 'HEAD']);
  const subject = (git(['log', '-1', '--format=%s', 'HEAD']) || '').replace(/×/g, 'x');
  const upstream = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  const ahead = upstream ? Number(git(['rev-list', '--count', '@{u}..HEAD'])) : null;
  const recent = (git(['log', '-n', '5', '--format=%h%x09%cI%x09%s']) || '').split('\n').filter(Boolean).map(line => {
    const [h, d, s] = line.split('\t');
    return { sha: h, date: d, subject: s.replace(/×/g, 'x') };
  });
  const handoffCommit = git(['log', '-1', '--format=%cI', '--', 'HANDOFF.md']);
  const subjects = (git(['log', '-n', '2000', '--format=%s']) || '').split('\n');
  const merged = [];
  subjects.forEach(s => { const m = /\(#(\d+)\)\s*$/.exec(s); if (m) merged.push(Number(m[1])); });
  return {
    branch, upstream: upstream || null, ahead: Number.isFinite(ahead) ? ahead : null,
    head: { sha: sha.slice(0, 7), fullSha: sha, date: headDate, subject }, recent,
    handoffLastCommit: handoffCommit || null,
    mergedPrNumbers: Array.from(new Set(merged)),
  };
}

// ---------- 2. git ls-remote ----------
function parsePullRefs(text) {
  return Array.from(new Set(String(text || '').split('\n').map(l => {
    const m = /refs\/pull\/(\d+)\/head\s*$/.exec(l);
    return m ? Number(m[1]) : null;
  }).filter(n => n !== null))).sort((a, b) => a - b);
}
function parseRemoteBranch(text, branch) {
  const want = 'refs/heads/' + branch;
  for (const l of String(text || '').split('\n')) {
    const parts = l.split(/\s+/);
    if (parts.length >= 2 && parts[1] === want) return parts[0];
  }
  return null;
}
function collectRemote(branch) {
  const pulls = run('git', ['ls-remote', 'origin', 'refs/pull/*/head'], 30000);
  const heads = run('git', ['ls-remote', 'origin', 'refs/heads/' + branch], 30000);
  if (!pulls.ok && !heads.ok) return { status: 'unavailable', error: heads.error, pullRefs: [], branchSha: null, branchOnRemote: null };
  return {
    status: 'ok', error: null,
    pullRefs: pulls.ok ? parsePullRefs(pulls.out) : [],
    branchSha: heads.ok ? parseRemoteBranch(heads.out, branch) : null,
    branchOnRemote: heads.ok ? parseRemoteBranch(heads.out, branch) !== null : null,
  };
}

// ---------- 3-4. gh (GraphQL ก่อน แล้ว REST) ----------
function repoSlug() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const url = git(['remote', 'get-url', 'origin']) || '';
  const m = /github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(url);
  return m ? m[1] : null;
}

function ghPullsGraphql() {
  const r = run('gh', ['pr', 'list', '--state', 'open', '--limit', '30', '--json', 'number,title,createdAt,updatedAt,url,isDraft']);
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, data: JSON.parse(r.out).map(p => ({ number: p.number, title: p.title, createdAt: p.createdAt, updatedAt: p.updatedAt, url: p.url, draft: !!p.isDraft })) };
}
function ghPullsRest(slug) {
  const r = run('gh', ['api', 'repos/' + slug + '/pulls?state=open&per_page=30']);
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, data: JSON.parse(r.out).map(p => ({ number: p.number, title: p.title, createdAt: p.created_at, updatedAt: p.updated_at, url: p.html_url, draft: !!p.draft })) };
}
function ghRunsGraphql() {
  const r = run('gh', ['run', 'list', '--branch', 'main', '--limit', '30', '--json', 'name,event,conclusion,status,headSha,createdAt,url']);
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, data: JSON.parse(r.out).map(x => ({ name: x.name, event: x.event, conclusion: x.conclusion, status: x.status, headSha: (x.headSha || '').slice(0, 7), url: x.url, createdAt: x.createdAt })) };
}
function ghRunsRest(slug) {
  const r = run('gh', ['api', 'repos/' + slug + '/actions/runs?branch=main&per_page=30']);
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, data: (JSON.parse(r.out).workflow_runs || []).map(x => ({ name: x.name, event: x.event, conclusion: x.conclusion, status: x.status, headSha: (x.head_sha || '').slice(0, 7), url: x.html_url, createdAt: x.created_at })) };
}

// ---------- 5. ตัวเชื่อม GitHub ของ Claude (house/connector.json) ----------
function readConnector() {
  const file = path.join(__dirname, 'connector.json');
  if (!fs.existsSync(file)) return null;
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { takenAt: c.takenAt || null, repo: c.repo || null, openPulls: Array.isArray(c.openPulls) ? c.openPulls : [], mainRuns: Array.isArray(c.mainRuns) ? c.mainRuns : [] };
  } catch (e) { return null; }
}

function collectGithub(allowLive) {
  const slug = repoSlug();
  if (allowLive) {
    const pullsG = ghPullsGraphql();
    const runsG = ghRunsGraphql();
    if (pullsG.ok && runsG.ok) return { ok: true, channel: 'gh-graphql', repo: slug, openPulls: pullsG.data, mainRuns: runsG.data, error: null };
    if (slug) {
      const pullsR = ghPullsRest(slug);
      const runsR = ghRunsRest(slug);
      if (pullsR.ok && runsR.ok) return { ok: true, channel: 'gh-rest', repo: slug, openPulls: pullsR.data, mainRuns: runsR.data, error: null };
    }
  }
  const c = readConnector();
  if (c) return { ok: true, channel: 'connector', repo: c.repo || slug, openPulls: c.openPulls, mainRuns: c.mainRuns, takenAt: c.takenAt, error: null };
  return { ok: false, channel: 'none', repo: slug, openPulls: [], mainRuns: [], error: 'gh ใช้ไม่ได้ในที่นี้และไม่มี house/connector.json' };
}

// ---------- คิวจากผู้ใช้ (house/inbox.md) ----------
function parseInbox(text) {
  const open = [], done = [];
  String(text || '').split('\n').forEach(line => {
    const m = /^\s*-\s*\[( |x|X)\]\s+(.*\S)\s*$/.exec(line);
    if (!m) return;
    (m[1] === ' ' ? open : done).push(m[2]);
  });
  return { open, done: done.length };
}
function readIssueLedger() {
  const file = path.join(__dirname, 'bugs-worms.json');
  try {
    const ledger = JSON.parse(fs.readFileSync(file, 'utf8'));
    const keys = ['active_bugs', 'active_worms', 'resolved_bugs', 'resolved_worms'];
    if (!ledger || ledger.schema_version !== 1 || keys.some(k => !Array.isArray(ledger[k]))) return null;
    return ledger;
  } catch (_) { return null; }
}

function collectInbox() {
  const file = path.join(__dirname, 'inbox.md');
  if (!fs.existsSync(file)) return null;
  return parseInbox(fs.readFileSync(file, 'utf8'));
}

// ---------- บริบทเซสชัน: เฉพาะตัวเลขการใช้โทเค็นจาก transcript (ไม่อ่านเนื้อข้อความ) ----------
function newestTranscript(dir) {
  let best = null;
  let projects = [];
  try { projects = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()); } catch (e) { return null; }
  for (const p of projects) {
    const pdir = path.join(dir, p.name);
    let files = [];
    try { files = fs.readdirSync(pdir).filter(f => f.endsWith('.jsonl')); } catch (e) { continue; }
    for (const f of files) {
      const full = path.join(pdir, f);
      const mtime = fs.statSync(full).mtimeMs;
      if (!best || mtime > best.mtime) best = { file: full, mtime: mtime };
    }
  }
  return best ? best.file : null;
}
// ขนาด prompt ของการเรียกโมเดลล่าสุด = input + cache สร้าง + cache อ่าน
function contextFromTranscript(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i] || lines[i].indexOf('"usage"') < 0) continue;
    let row;
    try { row = JSON.parse(lines[i]); } catch (e) { continue; }
    const msg = row && row.message;
    const u = msg && msg.usage;
    if (!u || row.type !== 'assistant') continue;
    const tokens = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    return { tokens: tokens, model: msg.model || null, at: row.timestamp || null, session: path.basename(file, '.jsonl') };
  }
  return null;
}
function collectContext() {
  const dir = process.env.NINO_TRANSCRIPT_DIR || path.join(os.homedir(), '.claude', 'projects');
  const file = newestTranscript(dir);
  if (!file) return null;
  try { return contextFromTranscript(file); } catch (e) { return null; }
}

// ---------- ประกอบข้อมูลและสถานะ ----------
function collectFacts(mode) {
  const now = new Date().toISOString();
  const isCi = mode === 'ci';
  const g = collectGit();
  const remote = g ? collectRemote(g.branch) : null;
  const gh = collectGithub(process.env.NINO_HOUSE_OFFLINE !== '1');
  const sources = {
    git: g ? 'local' : 'none',
    lsRemote: remote ? remote.status : 'skipped',
    github: gh.channel,
  };
  if (g) g.remote = remote;
  return {
    now: now, mode: isCi ? 'ci' : 'local',
    git: isCi && g ? Object.assign({}, g, { upstream: null, ahead: null }) : g,
    handoff: g ? { lastCommitDate: g.handoffLastCommit } : null,
    gh: gh, sources: sources,
    // No authenticated live-agent registry is connected to this House runtime.
    // An empty entries array is NOT evidence that there are zero active agents.
    runtimeAgents: { status: 'unknown', evidenceVerified: false, source: 'no-live-runtime-registry', observedAt: now, activeAgentCount: null, entries: [], reason: 'This snapshot does not collect live process/provider heartbeats.' },
    inbox: isCi ? null : collectInbox(),
    context: isCi ? null : collectContext(),
  };
}

function latestPerWorkflow(runs) {
  const latest = {};
  runs.forEach(r => { if (!latest[r.name] || r.createdAt > latest[r.name].createdAt) latest[r.name] = r; });
  return Object.keys(latest).map(k => latest[k]);
}

function buildState(facts) {
  const alerts = rules.evaluate(facts);
  return {
    generatedAt: facts.now,
    mode: facts.mode,
    sources: facts.sources || null,
    alerts: alerts,
    git: facts.git ? {
      branch: facts.git.branch, upstream: facts.git.upstream, ahead: facts.git.ahead, head: facts.git.head, recent: facts.git.recent,
      remote: facts.git.remote ? { status: facts.git.remote.status, branchOnRemote: facts.git.remote.branchOnRemote, pullRefs: facts.git.remote.pullRefs.length, mergedPrs: (facts.git.mergedPrNumbers || []).length } : null,
    } : null,
    gh: facts.gh ? { ok: facts.gh.ok, channel: facts.gh.channel, error: facts.gh.error || null, repo: facts.gh.repo || null,
      takenAt: facts.gh.takenAt || null, openPulls: facts.gh.openPulls, mainRuns: latestPerWorkflow(facts.gh.mainRuns) } : null,
    inbox: facts.inbox,
    context: facts.context,
    runtimeAgents: facts.runtimeAgents || { status: 'unknown', evidenceVerified: false, source: 'no-live-runtime-registry', observedAt: facts.now || null, activeAgentCount: null, entries: [], reason: 'No authenticated live-agent registry was supplied to House.' },
    issueLedger: readIssueLedger(),
  };
}

// ---------- ผลลัพธ์ที่มนุษย์อ่าน ----------
const SEV_LABEL = { high: 'สูง', med: 'กลาง', low: 'ต่ำ', info: 'ข้อมูล' };
function markdownText(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\*_{}\[\]()#+.!|~]/g, ch => '\\' + ch)
    .replace(/`/g, ch => '\\' + ch);
}

function markdown(state) {
  const lines = ['### บ้านของ Claude: สถานะรีโป'];
  if (state.sources) lines.push('_แหล่งข้อมูล: git ' + state.sources.git + ' · ls-remote ' + state.sources.lsRemote + ' · GitHub ' + state.sources.github + '_');
  if (!state.alerts.length) lines.push('ไม่มีการแจ้งเตือน');
  state.alerts.forEach(a => lines.push('- **[' + SEV_LABEL[a.sev] + '] ' + a.title + '**' + (a.detail ? ' ' + a.detail : '')));
  const runtime = state.runtimeAgents;
  lines.push('', '### Agent Runtime');
  if (!runtime || runtime.status !== 'observed' || runtime.evidenceVerified !== true) {
    lines.push('- **[UNKNOWN]** ยังยืนยันรายชื่อและจำนวน Agent ที่กำลังทำงานจริงไม่ได้');
    lines.push('- จำนวน Agent ที่ active: ไม่ทราบ (ห้ามตีความเป็น 0)');
    lines.push('- แหล่งข้อมูล: ' + String(runtime && runtime.source || 'no-live-runtime-registry'));
    if (runtime && runtime.reason) lines.push('- ข้อจำกัด: ' + String(runtime.reason));
  } else {
    lines.push('- **[OBSERVED]** ตรวจ snapshot ที่ยืนยันหลักฐานแล้ว ณ ' + String(runtime.observedAt || 'เวลาไม่ระบุ'));
    lines.push('- จำนวน Agent ที่ active: ' + String(runtime.activeAgentCount));
  }
  const ledger = state.issueLedger;
  if (ledger) {
    const bugCount = ledger.active_bugs.length, wormCount = ledger.active_worms.length;
    const resolvedCount = ledger.resolved_bugs.length + ledger.resolved_worms.length;
    lines.push('', '### แมลง–หนอน (ทะเบียนร่วม)');
    lines.push('Active: แมลง ' + bugCount + ' · หนอน ' + wormCount + ' · Resolved ' + resolvedCount);
    lines.push('แหล่งบันทึก: house/bugs-worms.json · house/BUGS-WORMS.md');
    ledger.active_bugs.concat(ledger.active_worms).forEach(item => {
      lines.push('- **[' + (item.type === 'bug' ? 'BUG' : 'WORM') + '] ' + markdownText(item.id) + '** (' + markdownText(item.status) + ') — ' + markdownText(item.summary));
    });
    ledger.resolved_bugs.concat(ledger.resolved_worms).forEach(item => {
      lines.push('- ~~[' + (item.type === 'bug' ? 'BUG' : 'WORM') + '] ' + markdownText(item.id) + ' — ' + markdownText(item.summary) + '~~ (resolved; revision ' + markdownText(item.resolved_at || 'date not recorded') + '; revision ' + markdownText(item.revision || 'not recorded') + ')');
    });
    if (!bugCount && !wormCount && !resolvedCount) lines.push('- ทะเบียนยังไม่มีรายการ; ไม่ได้แปลว่าไม่มีปัญหา');
  } else {
    lines.push('', '### แมลง–หนอน (ทะเบียนร่วม)', 'อ่านทะเบียนไม่ได้หรือไม่มีไฟล์ house/bugs-worms.json; ห้ามสรุปว่าไม่มีปัญหา');
  }
  return lines.join('\n');
}

function main(argv) {
  const ci = argv.indexOf('--ci') >= 0;
  const write = argv.indexOf('--write') >= 0;
  if (ci && write) { console.error('--write ใช้ได้เฉพาะโหมดในเครื่อง'); return 2; }
  const state = buildState(collectFacts(ci ? 'ci' : 'local'));
  if (write) {
    fs.writeFileSync(path.join(__dirname, 'state.json'), JSON.stringify(state, null, 2) + '\n', 'utf8');
    console.log('เขียน house/state.json แล้ว (' + state.alerts.length + ' การแจ้งเตือน, GitHub ผ่าน ' + state.sources.github + ')');
  } else if (ci) {
    console.log(markdown(state));
  } else {
    console.log(markdown(state));
  }
  return 0;
}

module.exports = {
  parseInbox, contextFromTranscript, newestTranscript, parsePullRefs, parseRemoteBranch,
  buildState, markdown, collectFacts, readConnector, collectGithub,
};

if (require.main === module) process.exitCode = main(process.argv.slice(2));
