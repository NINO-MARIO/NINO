#!/usr/bin/env node
/* บ้านของ Claude: รวบรวมสถานะจริงแล้วประเมินด้วยกฎใน rules.js
   node house/build.js            สรุปในเครื่อง (git + GitHub + คิว + บริบทเซสชัน)
   node house/build.js --write    เขียน house/state.json (ภาพรวมที่แท็บ "บ้าน" อ่าน) แล้วค่อย commit เอง
   node house/build.js --ci       โหมด CI: ใช้ GitHub อย่างเดียว พิมพ์ markdown สำหรับคอมเมนต์ PR
   ไม่มีตัวตั้งเวลา ไม่มี keep-alive และไม่ยิง API ถี่ ทุกการรันเกิดจากคำสั่งหรือเหตุการณ์ CI เท่านั้น
   อ่านอย่างเดียว: ไม่แก้ git, ไม่เขียน GitHub, ไม่อ่านเนื้อหาข้อความของ transcript */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const rules = require('./rules.js');

// ---------- git ----------
function git(args) {
  try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch (e) { return null; }
}

function collectGit() {
  const sha = git(['rev-parse', 'HEAD']);
  if (!sha) return null;
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'HEAD';
  const headDate = git(['log', '-1', '--format=%cI', 'HEAD']);
  const subject = git(['log', '-1', '--format=%s', 'HEAD']) || '';
  const upstream = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  const ahead = upstream ? Number(git(['rev-list', '--count', '@{u}..HEAD'])) : null;
  const recent = (git(['log', '-n', '5', '--format=%h%x09%cI%x09%s']) || '').split('\n').filter(Boolean).map(line => {
    const [h, d, s] = line.split('\t');
    return { sha: h, date: d, subject: s };
  });
  const handoffCommit = git(['log', '-1', '--format=%cI', '--', 'HANDOFF.md']);
  return {
    branch, upstream: upstream || null, ahead: Number.isFinite(ahead) ? ahead : null,
    head: { sha: sha.slice(0, 7), date: headDate, subject }, recent,
    handoffLastCommit: handoffCommit || null,
  };
}

// ---------- GitHub (REST เท่านั้น: GraphQL ถูกบล็อกในเซสชัน Claude Code) ----------
function repoSlug() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const url = git(['remote', 'get-url', 'origin']) || '';
  const m = /github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(url);
  return m ? m[1] : null;
}

function ghApi(endpoint) {
  try {
    const out = execFileSync('gh', ['api', endpoint], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
    return { ok: true, data: JSON.parse(out) };
  } catch (e) {
    const msg = String((e.stderr && e.stderr.toString()) || e.message || 'ไม่ทราบสาเหตุ').split('\n')[0];
    return { ok: false, error: msg };
  }
}

function collectGh() {
  const slug = repoSlug();
  if (!slug) return { ok: false, error: 'หาชื่อรีโป GitHub ไม่พบ', openPulls: [], mainRuns: [] };
  const pulls = ghApi('repos/' + slug + '/pulls?state=open&per_page=30');
  const runs = ghApi('repos/' + slug + '/actions/runs?branch=main&per_page=30');
  if (!pulls.ok || !runs.ok) {
    return { ok: false, error: pulls.error || runs.error, openPulls: [], mainRuns: [] };
  }
  const openPulls = pulls.data.map(p => ({ number: p.number, title: p.title, createdAt: p.created_at, url: p.html_url, draft: !!p.draft }));
  const mainRuns = (runs.data.workflow_runs || []).map(r => ({
    name: r.name, event: r.event, conclusion: r.conclusion, status: r.status, headSha: (r.head_sha || '').slice(0, 7), url: r.html_url, createdAt: r.created_at,
  }));
  return { ok: true, repo: slug, openPulls, mainRuns };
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

function collectInbox() {
  const file = path.join(__dirname, 'inbox.md');
  if (!fs.existsSync(file)) return null;
  return parseInbox(fs.readFileSync(file, 'utf8'));
}

// ---------- บริบทเซสชัน: อ่านเฉพาะตัวเลขการใช้โทเค็นจาก transcript ของ Claude Code ----------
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

// ดึงการใช้โทเค็นของการเรียกโมเดลล่าสุด: ขนาด prompt = input + cache สร้าง + cache อ่าน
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

// ---------- ประกอบสถานะ ----------
function collectFacts(mode) {
  const now = new Date().toISOString();
  if (mode === 'ci') {
    const gh = collectGh();
    const g = collectGit();
    return { now: now, mode: 'ci', git: g ? Object.assign({}, g, { upstream: null, ahead: null }) : null,
      handoff: g ? { lastCommitDate: g.handoffLastCommit } : null, gh: gh, inbox: null, context: null };
  }
  const g = collectGit();
  return {
    now: now, mode: 'local', git: g,
    handoff: g ? { lastCommitDate: g.handoffLastCommit } : null,
    gh: collectGh(), inbox: collectInbox(), context: collectContext(),
  };
}

function buildState(facts) {
  const alerts = rules.evaluate(facts);
  return {
    generatedAt: facts.now,
    mode: facts.mode,
    alerts: alerts,
    git: facts.git ? { branch: facts.git.branch, upstream: facts.git.upstream, ahead: facts.git.ahead, head: facts.git.head, recent: facts.git.recent } : null,
    gh: facts.gh ? { ok: facts.gh.ok, error: facts.gh.error || null, repo: facts.gh.repo || null,
      openPulls: facts.gh.openPulls, mainRuns: latestPerWorkflow(facts.gh.mainRuns) } : null,
    inbox: facts.inbox,
    context: facts.context,
  };
}

function latestPerWorkflow(runs) {
  const latest = {};
  runs.forEach(r => { if (!latest[r.name] || r.createdAt > latest[r.name].createdAt) latest[r.name] = r; });
  return Object.keys(latest).map(k => latest[k]);
}

// ---------- ผลลัพธ์ที่มนุษย์อ่าน ----------
const SEV_LABEL = { high: 'สูง', med: 'กลาง', low: 'ต่ำ', info: 'ข้อมูล' };
function markdown(state) {
  const lines = ['### บ้านของ Claude: สถานะรีโป'];
  if (!state.alerts.length) lines.push('ไม่มีการแจ้งเตือน');
  state.alerts.forEach(a => lines.push('- **[' + SEV_LABEL[a.sev] + '] ' + a.title + '**' + (a.detail ? ' ' + a.detail : '')));
  return lines.join('\n');
}

function main(argv) {
  const ci = argv.indexOf('--ci') >= 0;
  const write = argv.indexOf('--write') >= 0;
  const state = buildState(collectFacts(ci ? 'ci' : 'local'));
  if (write) {
    if (ci) { console.error('--write ใช้ได้เฉพาะโหมดในเครื่อง'); return 2; }
    fs.writeFileSync(path.join(__dirname, 'state.json'), JSON.stringify(state, null, 2) + '\n', 'utf8');
    console.log('เขียน house/state.json แล้ว (' + state.alerts.length + ' การแจ้งเตือน)');
  }
  if (ci) console.log(markdown(state));
  else if (!write) console.log(markdown(state) + '\n\n' + JSON.stringify({ branch: state.git && state.git.branch, ahead: state.git && state.git.ahead, openPulls: state.gh && state.gh.openPulls.length, context: state.context }, null, 2));
  return 0;
}

module.exports = { parseInbox, contextFromTranscript, newestTranscript, buildState, markdown, collectFacts };

if (require.main === module) process.exitCode = main(process.argv.slice(2));
