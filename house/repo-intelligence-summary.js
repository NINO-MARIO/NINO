#!/usr/bin/env node
'use strict';

const FEED_URL = 'https://raw.githubusercontent.com/NINO-MARIO/NINO/nino-live-status/repo-intelligence.json';
const MAIN_REF_URL = 'https://api.github.com/repos/NINO-MARIO/NINO/git/ref/heads/main';
const PULLS_URL = 'https://api.github.com/repos/NINO-MARIO/NINO/pulls?state=open&per_page=100';
const BOT_RUNS_URL = 'https://api.github.com/repos/NINO-MARIO/NINO/actions/workflows/realtime-status-bot.yml/runs?per_page=10';
const MAX_AGE_MS = 5 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 60 * 1000;

function clean(value, limit) {
  return String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').replace(/[|<>]/g, ' ').trim().slice(0, limit || 240);
}
function markdownText(value, limit) {
  return clean(value, limit)
    .replace(/[\\*_{}\[\]()#+.!|~>-]/g, '\\$&')
    .replace(/\u0060/g, '\\`');
}
function safeUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && url.hostname === 'github.com' ? url.href : null;
  } catch (_) { return null; }
}
function classifySnapshot(data, liveMainSha, nowMs, scanEvidence) {
  if (!data || typeof data !== 'object') return { status: 'UNKNOWN', reason: 'Live Feed unavailable or invalid.' };
  if (!data.repository || data.repository.full_name !== 'NINO-MARIO/NINO') return { status: 'UNKNOWN', reason: 'Feed repository identity does not match NINO-MARIO/NINO.' };
  const sha = data.snapshot_main_sha;
  if (!/^[0-9a-f]{40}$/.test(String(sha || ''))) return { status: 'UNKNOWN', reason: 'Feed Main SHA is missing or invalid.' };
  const consistency = data.main_consistency;
  if (!consistency || consistency.stable !== true || consistency.confirmed_main_sha !== sha) {
    return { status: 'UNKNOWN', reason: 'Bot snapshot failed its internal Main consistency check.' };
  }
  if (!/^[0-9a-f]{40}$/.test(String(liveMainSha || ''))) {
    return { status: 'UNKNOWN', reason: 'Live GitHub Main SHA could not be independently verified.' };
  }
  if (sha !== liveMainSha) return { status: 'OUT OF SYNC', reason: 'Feed Main SHA differs from live GitHub Main.' };
  const observed = Date.parse(data.observed_at || '');
  if (!Number.isFinite(observed)) return { status: 'UNKNOWN', reason: 'Feed observed_at is missing or invalid.' };
  let freshnessAt = observed;
  if (scanEvidence !== undefined) {
    if (!scanEvidence || scanEvidence.status !== 'completed' || scanEvidence.conclusion !== 'success') {
      return { status: 'UNKNOWN', reason: 'Latest Doraemon inspection run is not verified successful.' };
    }
    freshnessAt = Date.parse(scanEvidence.updated_at || scanEvidence.completed_at || '');
    if (!Number.isFinite(freshnessAt)) return { status: 'UNKNOWN', reason: 'Latest Doraemon inspection timestamp is missing or invalid.' };
  }
  const ageMs = nowMs - freshnessAt;
  if (ageMs < -MAX_FUTURE_SKEW_MS) return { status: 'UNKNOWN', reason: 'Inspection timestamp is too far in the future.' };
  if (ageMs > MAX_AGE_MS) return { status: 'STALE', reason: 'Latest successful inspection is older than the five-minute freshness window.', ageMs };
  return { status: 'LIVE', reason: 'Feed Main matches live Main and the latest inspection is within the freshness window.', ageMs, scanAt: new Date(freshnessAt).toISOString() };
}
function latestCompletedScan(workflowRuns) {
  if (!Array.isArray(workflowRuns)) return null;
  return workflowRuns.find(run => run && run.status === 'completed') || null;
}
function validSha(value) {
  return /^[0-9a-f]{40}$/.test(String(value || ''));
}
function reconcilePrInventory(feedPrs, livePulls, feedStatus) {
  const byNumber = Object.create(null);
  if (!Array.isArray(feedPrs) || !Array.isArray(livePulls)) {
    return { status: 'UNKNOWN', byNumber };
  }
  const liveByNumber = new Map();
  let unknown = feedStatus !== 'Verified';
  for (const live of livePulls) {
    const liveNumber = Number(live && live.number);
    if (!live || !Number.isInteger(liveNumber) || liveNumber <= 0 || !live.head || !validSha(live.head.sha)) {
      unknown = true;
      continue;
    }
    liveByNumber.set(String(liveNumber), live);
  }
  const feedSeen = new Set();
  let mismatch = false;
  for (const pr of feedPrs) {
    const prNumber = Number(pr && pr.number);
    if (!pr || !Number.isInteger(prNumber) || prNumber <= 0 || !validSha(pr.head_sha)) {
      unknown = true;
      continue;
    }
    const key = String(prNumber);
    feedSeen.add(key);
    const live = liveByNumber.get(key);
    if (!live) {
      byNumber[key] = { status: 'NOT OPEN OR UNKNOWN', liveHead: null };
      mismatch = true;
    } else if (pr.head_sha !== live.head.sha) {
      byNumber[key] = { status: 'STALE HEAD', liveHead: live.head.sha };
      mismatch = true;
    } else {
      byNumber[key] = { status: 'CURRENT', liveHead: live.head.sha };
    }
  }
  for (const [key, live] of liveByNumber) {
    if (!feedSeen.has(key)) {
      byNumber[key] = { status: 'MISSING FROM FEED', liveHead: live.head.sha };
      mismatch = true;
    }
  }
  return { status: mismatch ? 'OUT OF SYNC' : unknown ? 'UNKNOWN' : 'VERIFIED', byNumber };
}
function formatSummary(data, verdict, livePulls, livePullsError) {
  const lines = [
    '### โดราเอมอน · Repository Intelligence',
    '_แหล่งข้อมูล: NINO Realtime Status Bot → Live Feed; รายงานนี้ถูกรวมอยู่ใน House Summary เดิม ไม่ใช่ระบบแจ้งเตือนชุดใหม่_',
    '- **สถานะ Feed:** ' + verdict.status + (verdict.reason ? ' — ' + markdownText(verdict.reason) : ''),
  ];
  if (!data || typeof data !== 'object') {
    lines.push('- **Snapshot:** ไม่มีข้อมูลที่อ่านได้; ห้ามใช้ค่าจาก snapshot เก่าแทนสถานะปัจจุบัน');
    return lines.join('\n');
  }
  lines.push('- **Last feed change UTC:** ' + markdownText(data.observed_at || 'Unknown'));
  if (verdict.scanAt) lines.push('- **Last successful Doraemon inspection UTC:** ' + markdownText(verdict.scanAt));
  lines.push('- **Snapshot Main SHA:** ' + clean(data.snapshot_main_sha || 'Unknown', 64));
  if (Number.isFinite(verdict.ageMs)) lines.push('- **อายุ Snapshot:** ' + Math.max(0, Math.floor(verdict.ageMs / 1000)) + ' วินาที');
  const coverage = data.coverage || {};
  lines.push('- **Coverage:** ' + markdownText(coverage.completeness || 'Unknown') + ' · Verified ' +
    (Number.isFinite(coverage.verified_domains) ? coverage.verified_domains : 'Unknown') + '/' +
    (Number.isFinite(coverage.total_domains) ? coverage.total_domains : 'Unknown') + ' domains');
  const prs = data.pull_requests || {};
  const prItems = Array.isArray(prs.data) ? prs.data : null;
  const prReconciliation = reconcilePrInventory(prItems, livePulls, prs.status);
  lines.push('- **Open PR inventory (feed):** ' + markdownText(prs.status || 'Unknown') + ' · ' +
    (prs.status === 'Verified' && Array.isArray(prItems) ? prItems.length : 'Unknown') + ' รายการ');
  lines.push('- **Live PR head reconciliation:** ' + prReconciliation.status +
    (livePullsError ? ' — ' + markdownText(livePullsError) : '') +
    ' (เทียบด้วย PR head SHA ไม่ใช่เลข PR อย่างเดียว)');
  if (Array.isArray(prItems)) prItems.slice(0, 10).forEach(pr => {
    if (!pr || typeof pr !== 'object') {
      lines.push('- **PR entry:** UNKNOWN — invalid feed record');
      return;
    }
    const live = prReconciliation.byNumber[String(pr.number)] || { status: 'UNKNOWN', liveHead: null };
    const checks = pr.exact_head_checks || {};
    const link = safeUrl(pr.url);
    const title = '#' + markdownText(pr.number, 12) + ' ' + markdownText(pr.title, 180);
    const checkText = live.status === 'CURRENT'
      ? markdownText(checks.status || 'Unknown') +
        (Number.isFinite(checks.failed) ? ' · failed ' + checks.failed : '') +
        (Number.isFinite(checks.incomplete) ? ' · incomplete ' + checks.incomplete : '')
      : 'NOT CURRENT — live head verification ' + live.status;
    lines.push('- ' + (link ? '[' + title + '](' + link + ')' : title) +
      ' — head: **' + live.status + '** · exact-head checks: **' + checkText + '** · feed head ' +
      clean(pr.head_sha || 'Unknown', 64) + ' · live head ' + clean(live.liveHead || 'Unknown', 64));
  });
  const runs = data.workflow_runs && data.workflow_runs.data && data.workflow_runs.data.items;
  if (Array.isArray(runs)) {
    lines.push('- **Workflow activity (snapshot):**');
    runs.filter(run => run.head_branch === 'main').slice(0, 5).forEach(run => {
      const link = safeUrl(run.html_url);
      const label = markdownText(run.name) + ' · ' + markdownText(run.status) + (run.conclusion ? '/' + markdownText(run.conclusion) : '');
      lines.push('  - ' + (link ? '[' + label + '](' + link + ')' : label) + ' · ' + markdownText(run.created_at || 'time unknown'));
    });
  }
  const runtime = data.agent_runtime || {};
  lines.push('- **Agent Runtime:** ' + markdownText(runtime.status || 'Unknown') +
    ' · active count: ' + (Number.isFinite(runtime.active_count) ? runtime.active_count : 'Unknown') +
    ' (Unknown ไม่ใช่ 0)');
  const limitations = Array.isArray(coverage.limitations) ? coverage.limitations : [];
  if (limitations.length) {
    lines.push('', '**Blind spots / ข้อจำกัดจาก snapshot:**');
    limitations.slice(0, 8).forEach(item => lines.push('- ' + markdownText(item, 300)));
  }
  lines.push('', '_หมายเหตุ: LIVE หมายถึง Feed ตรงกับ Main และอยู่ในกรอบเวลาเท่านั้น; exact-head checks จะแสดงเป็นปัจจุบันต่อเมื่อ live PR head SHA ตรงกัน; coverage อาจยัง Partial และข้อมูลแต่ละโดเมนอาจ Unknown._');
  return lines.join('\n');
}
async function fetchJson(url, token) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(12000), cache: 'no-store' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}
async function main() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  const results = await Promise.allSettled([
    fetchJson(FEED_URL, ''),
    fetchJson(MAIN_REF_URL, token),
    fetchJson(PULLS_URL, token),
    fetchJson(BOT_RUNS_URL, token),
  ]);
  const feed = results[0].status === 'fulfilled' ? results[0].value : null;
  const mainRef = results[1].status === 'fulfilled' ? results[1].value : null;
  const livePulls = results[2].status === 'fulfilled' ? results[2].value : null;
  const botRuns = results[3].status === 'fulfilled' ? results[3].value : null;
  const latestScan = latestCompletedScan(botRuns && botRuns.workflow_runs);
  const liveMainSha = mainRef && mainRef.object && mainRef.object.sha;
  const verdict = classifySnapshot(feed, liveMainSha, Date.now(), latestScan || { status: 'unavailable' });
  if (results[0].status === 'rejected') verdict.reason = 'Live Feed unavailable: ' + clean(results[0].reason && results[0].reason.message);
  else if (results[1].status === 'rejected') verdict.reason = 'Live Main verification unavailable: ' + clean(results[1].reason && results[1].reason.message);
  const livePullsError = results[2].status === 'rejected'
    ? 'Live PR head verification unavailable: ' + clean(results[2].reason && results[2].reason.message)
    : null;
  if (results[3].status === 'rejected') verdict.reason = 'Latest Doraemon inspection verification unavailable: ' + clean(results[3].reason && results[3].reason.message);
  process.stdout.write(formatSummary(feed, verdict, livePulls, livePullsError) + '\n');
}
if (require.main === module) main().catch(error => {
  process.stdout.write(formatSummary(null, { status: 'UNKNOWN', reason: clean(error.message) }, null) + '\n');
});
module.exports = { classifySnapshot, formatSummary, latestCompletedScan, reconcilePrInventory, MAX_AGE_MS, MAX_FUTURE_SKEW_MS };
