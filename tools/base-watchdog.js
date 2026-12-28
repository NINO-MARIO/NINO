#!/usr/bin/env node
'use strict';

// Read-only NINO Command Base Watchdog.
// Reuses tools/merge-guard.js to judge exact-head PR checks, detects shared-file
// collisions, flags main branch-protection gaps and sensitive-path PR edits, and
// outputs deterministic Markdown or JSON reports for unattended monitoring.
// This tool never mutates GitHub, executes PR code, or accesses private MiM data.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const mergeGuard = require('./merge-guard.js');

const DEFAULT_REPO = 'NINO-MARIO/NINO';
const DEFAULT_STALE_DRAFT_DAYS = 7;
const DEFAULT_MAX_COMPARE = 15;
const SENSITIVE_SURFACES = Object.freeze([
  { id: 'protected', label: 'Protected (android/signing/)', match: p => p.startsWith('android/signing/') },
  { id: 'immutable', label: 'Immutable (CAPABILITIES-LOCKED.md)', match: p => p === 'house/CAPABILITIES-LOCKED.md' },
  { id: 'workflows', label: 'GitHub Workflows', match: p => p.startsWith('.github/workflows/') },
  { id: 'mim', label: 'MiM Subsystem', match: p => p.startsWith('mim/') },
  { id: 'guardrails', label: 'Guardrail / Check Gates', match: p => p === 'tools/file-guardrails.json' || p === 'tools/check.js' || p === 'tools/script-filter.js' },
]);
const BUCKET_ORDER = Object.freeze([
  'CHECKS_PASSING_AWAITING_OWNER',
  'CHECKS_FAILING',
  'CHECKS_PENDING',
  'CONFLICTING_OR_BEHIND',
  'DRAFT',
  'UNKNOWN',
]);
const SEVERITY_ORDER = Object.freeze({ CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 });

function fail(message) {
  throw new TypeError('base-watchdog: ' + message);
}

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizePath(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.includes('\\') || trimmed.includes('\0')) return null;
  if (trimmed.split('/').some(part => !part || part === '.' || part === '..')) return null;
  return trimmed;
}

function normalizeConclusion(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  return raw.trim().toLowerCase();
}

function normalizeStatus(raw, conclusion) {
  if (typeof raw === 'string' && raw.trim()) {
    const s = raw.trim().toLowerCase();
    if (s === 'completed') return 'completed';
    if (s === 'in_progress' || s === 'queued' || s === 'pending' || s === 'waiting' || s === 'requested') return s;
    return s;
  }
  return conclusion ? 'completed' : 'queued';
}

function mapStatusCheckRollup(rollup) {
  if (!Array.isArray(rollup)) return [];
  return rollup.map((item, idx) => {
    if (!isObject(item)) return null;
    const name = typeof item.name === 'string' ? item.name.trim()
      : (typeof item.context === 'string' ? item.context.trim() : '');
    if (!name) return null;
    const conclusion = normalizeConclusion(item.conclusion || item.state);
    const status = normalizeStatus(item.status, conclusion);
    const timestamp = item.startedAt || item.started_at || item.completedAt || item.completed_at || item.createdAt || item.created_at || null;
    return {
      id: typeof item.id === 'number' ? item.id : idx + 1,
      name,
      status,
      conclusion,
      started_at: typeof timestamp === 'string' ? timestamp : null,
      completed_at: typeof (item.completedAt || item.completed_at) === 'string' ? (item.completedAt || item.completed_at) : null,
    };
  }).filter(Boolean);
}

function loadGuardrailPaths(repoRoot) {
  const filePath = path.join(repoRoot, 'tools', 'file-guardrails.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      protectedPrefixes: Array.isArray(parsed.protected_prefixes) ? parsed.protected_prefixes : ['android/signing/'],
      immutablePaths: new Set(Array.isArray(parsed.immutable_paths) ? parsed.immutable_paths : ['house/CAPABILITIES-LOCKED.md']),
      criticalPaths: new Set(Array.isArray(parsed.critical_paths) ? parsed.critical_paths : []),
      generatedPaths: new Set(Array.isArray(parsed.generated_paths) ? parsed.generated_paths : []),
    };
  } catch (e) {
    return {
      protectedPrefixes: ['android/signing/'],
      immutablePaths: new Set(['house/CAPABILITIES-LOCKED.md']),
      criticalPaths: new Set(),
      generatedPaths: new Set(),
    };
  }
}

function detectSensitiveSurfaces(files, guardrails) {
  const hits = new Set();
  for (const file of files) {
    for (const surface of SENSITIVE_SURFACES) {
      if (surface.match(file)) hits.add(surface.id);
    }
    if (guardrails.protectedPrefixes.some(prefix => file.startsWith(prefix))) hits.add('protected');
    if (guardrails.immutablePaths.has(file)) hits.add('immutable');
    if (guardrails.criticalPaths.has(file)) hits.add('critical');
    if (guardrails.generatedPaths.has(file)) hits.add('generated');
  }
  return [...hits].sort();
}

function parseAgeDays(updatedAt, nowMs) {
  if (typeof updatedAt !== 'string') return null;
  const parsed = Date.parse(updatedAt);
  if (!Number.isFinite(parsed) || !Number.isFinite(nowMs)) return null;
  return Math.max(0, Math.floor((nowMs - parsed) / 86400000));
}

function isFluxSimRelevant(files) {
  return files.some(f =>
    f.startsWith('android/app/src/sim/') ||
    f.startsWith('tools/sim/') ||
    f === '.github/workflows/android-sim.yml' ||
    f === 'tools/test/apk-compat.test.sh'
  );
}

function classifyPullRequest(pr, context) {
  if (!isObject(pr) || !Number.isInteger(pr.number) || pr.number < 1) {
    fail('pullRequests entry must have a positive integer number');
  }
  const files = Array.isArray(pr.files)
    ? [...new Set(pr.files.map(f => typeof f === 'string' ? normalizePath(f) : normalizePath(f && f.path)).filter(Boolean))].sort()
    : [];
  const sensitive = detectSensitiveSurfaces(files, context.guardrails);
  const ageDays = parseAgeDays(pr.updatedAt || pr.updated_at, context.nowMs);
  const isDraft = pr.isDraft === true || pr.draft === true;
  const baseRef = typeof pr.baseRefName === 'string' ? pr.baseRefName : (typeof pr.base_ref === 'string' ? pr.base_ref : null);
  const mergeable = typeof pr.mergeable === 'string' ? pr.mergeable.toUpperCase() : 'UNKNOWN';
  const behindBy = Number.isInteger(pr.behindBy) ? pr.behindBy : (Number.isInteger(pr.behind_by) ? pr.behind_by : null);
  const checkRuns = Array.isArray(pr.checkRuns) ? pr.checkRuns : mapStatusCheckRollup(pr.statusCheckRollup);
  const hasChecksInput = Array.isArray(pr.checkRuns) || Array.isArray(pr.statusCheckRollup);

  const summary = {
    number: pr.number,
    title: typeof pr.title === 'string' ? pr.title.trim() : '',
    headSha: typeof pr.headRefOid === 'string' ? pr.headRefOid : (typeof pr.head_sha === 'string' ? pr.head_sha : null),
    baseRef,
    isDraft,
    mergeable,
    behindBy,
    changedFiles: files.length,
    files,
    sensitive,
    ageDays,
    staleDraft: isDraft && ageDays !== null && ageDays >= context.staleDraftDays,
    checkCounts: { pass: 0, fail: 0, pending: 0, skipped: 0, neutral: 0 },
    autoMergeAllowed: false,
    bucket: 'UNKNOWN',
    reasons: [],
  };

  for (const run of checkRuns) {
    if (run.status !== 'completed') {
      summary.checkCounts.pending += 1;
    } else if (run.conclusion === 'success') {
      summary.checkCounts.pass += 1;
    } else if (run.conclusion === 'skipped') {
      summary.checkCounts.skipped += 1;
    } else if (run.conclusion === 'neutral') {
      summary.checkCounts.neutral += 1;
    } else {
      summary.checkCounts.fail += 1;
    }
  }

  if (isDraft) {
    summary.bucket = 'DRAFT';
    if (summary.staleDraft) summary.reasons.push('draft idle >= ' + context.staleDraftDays + ' days');
    else summary.reasons.push('draft pull request');
    return summary;
  }

  const baseVerdict = mergeGuard.judgeBase(baseRef, context.defaultBranch);
  if (!baseVerdict.ok || mergeable === 'CONFLICTING' || (behindBy !== null && behindBy > 0)) {
    summary.bucket = 'CONFLICTING_OR_BEHIND';
    if (!baseVerdict.ok) summary.reasons.push('base ref is ' + String(baseRef) + ' (expected ' + context.defaultBranch + ')');
    if (mergeable === 'CONFLICTING') summary.reasons.push('mergeable status is CONFLICTING');
    if (behindBy !== null && behindBy > 0) summary.reasons.push('behind ' + context.defaultBranch + ' by ' + behindBy + ' commit(s)');
    return summary;
  }

  if (!hasChecksInput) {
    summary.bucket = 'UNKNOWN';
    summary.reasons.push('check-run data unavailable');
    return summary;
  }

  const requireFluxSim = isFluxSimRelevant(files);
  const checkVerdict = mergeGuard.judge(checkRuns, { requireFluxSim });
  if (behindBy === null) {
    summary.bucket = 'UNKNOWN';
    summary.reasons.push('behind_by is unavailable; ancestry cannot be inferred from check totals');
    return summary;
  }
  const prVerdict = mergeGuard.judgePullRequestMetadata({
    state: 'open',
    draft: false,
    changed_files: files.length,
    behind_by: behindBy,
  });

  // Preserve UNKNOWN when no check-run evidence exists at all.
  if (checkRuns.length === 0) {
    summary.bucket = 'UNKNOWN';
    summary.reasons.push('no check-runs reported for this commit');
    return summary;
  }

  // Bucket from the shared Merge Guard verdict, not raw totals: advisory
  // failures/pending diagnostics must not become blockers in this monitor.
  if (!checkVerdict.ok && checkVerdict.pending?.length) {
    summary.bucket = 'CHECKS_PENDING';
    summary.reasons.push(...checkVerdict.problems);
    return summary;
  }

  if (!checkVerdict.ok || !prVerdict.ok) {
    summary.bucket = 'CHECKS_FAILING';
    summary.reasons.push(...checkVerdict.problems, ...prVerdict.problems);
    return summary;
  }

  if (checkVerdict.ok && prVerdict.ok) {
    if (behindBy === null) {
      summary.reasons.push('exact-head checks passed; behind_by not verified in this snapshot');
    } else {
      summary.reasons.push('exact-head checks passed; owner approval required before merge');
    }
    if (mergeable === 'UNKNOWN') {
      summary.bucket = 'UNKNOWN';
      summary.reasons.push('mergeable status is UNKNOWN');
      return summary;
    }
    summary.bucket = 'CHECKS_PASSING_AWAITING_OWNER';
    return summary;
  }

  summary.bucket = 'CHECKS_FAILING';
  summary.reasons.push(...checkVerdict.problems, ...prVerdict.problems);
  return summary;
}

function buildCollisionMatrix(prSummaries) {
  const owners = new Map();
  for (const pr of prSummaries) {
    for (const file of pr.files) {
      if (!owners.has(file)) owners.set(file, []);
      owners.get(file).push(pr.number);
    }
  }
  const collisions = [];
  for (const [file, numbers] of owners.entries()) {
    const unique = [...new Set(numbers)].sort((a, b) => a - b);
    if (unique.length >= 2) {
      collisions.push({ file, count: unique.length, prs: unique });
    }
  }
  collisions.sort((a, b) => (b.count - a.count) || a.file.localeCompare(b.file));
  return collisions;
}

function buildRecommendations(report) {
  const items = [];
  if (report.main.protected === false) {
    items.push({
      severity: 'CRITICAL',
      code: 'MAIN_UNPROTECTED',
      message: 'เปิดใช้งาน branch protection / ruleset บน main ก่อนพิจารณาการรวมอัตโนมัติใด ๆ (ปัจจุบัน main.protected = false)',
    });
  } else if (report.main.protected === null) {
    items.push({
      severity: 'HIGH',
      code: 'MAIN_PROTECTION_UNKNOWN',
      message: 'ตรวจสอบสถานะ branch protection ของ main ไม่ได้ (fail closed: ห้ามเปิด auto-merge)',
    });
  }

  if (report.scheduledWorkflowCount === 0) {
    items.push({
      severity: 'MEDIUM',
      code: 'NO_SCHEDULED_WATCHDOG',
      message: 'ยังไม่มี workflow แบบ schedule/cron บน main; เจ้าของสามารถนำแม่แบบ read-only ใน docs/BASE_WATCHDOG.md ไปติดตั้งได้',
    });
  }

  const topCollision = report.collisions[0];
  if (topCollision) {
    items.push({
      severity: topCollision.count >= 5 ? 'HIGH' : 'MEDIUM',
      code: 'SHARED_FILE_BOTTLENECK',
      message: `ไฟล์ร่วม ${topCollision.file} ชนกันใน ${topCollision.count} PRs (${topCollision.prs.map(n => '#' + n).join(', ')}); ควรจัดลำดับ merge ทีละรายการและ re-verify หลัง merge`,
    });
  }

  if (report.buckets.CHECKS_PASSING_AWAITING_OWNER.length > 0) {
    const list = report.buckets.CHECKS_PASSING_AWAITING_OWNER.map(n => '#' + n).join(', ');
    items.push({
      severity: 'LOW',
      code: 'READY_FOR_OWNER_REVIEW',
      message: `PR ที่ผ่านด่านตรวจ exact-head แล้วและรอเจ้าของพิจารณาอนุมัติ merge: ${list}`,
    });
  }

  if (report.buckets.CHECKS_FAILING.length > 0) {
    const list = report.buckets.CHECKS_FAILING.map(n => '#' + n).join(', ');
    items.push({
      severity: 'HIGH',
      code: 'FAILING_PRS',
      message: `มี PR ที่ไม่ผ่านด่านตรวจ: ${list} (ตรวจ log ของ exact head SHA ก่อนแก้)`,
    });
  }

  const staleDrafts = report.pullRequests.filter(p => p.staleDraft).map(p => p.number);
  if (staleDrafts.length > 0) {
    items.push({
      severity: 'LOW',
      code: 'STALE_DRAFTS',
      message: `มี Draft PR ที่ค้างเกิน ${report.staleDraftDays} วัน: ${staleDrafts.map(n => '#' + n).join(', ')} (พิจารณาคัดกรอง ปิด หรือแยกงาน)`,
    });
  }

  items.sort((a, b) => (SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) || a.code.localeCompare(b.code));
  return items;
}

function buildBaseReport(snapshot, options = {}) {
  if (!isObject(snapshot)) fail('snapshot must be an object');
  if (typeof snapshot.repository !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(snapshot.repository)) {
    fail('snapshot.repository must be owner/name');
  }
  if (!isObject(snapshot.main) || typeof snapshot.main.sha !== 'string' || !/^[a-f0-9]{40}$/i.test(snapshot.main.sha)) {
    fail('snapshot.main.sha must be a full 40-char SHA-1');
  }
  if (!Array.isArray(snapshot.pullRequests)) {
    fail('snapshot.pullRequests must be an array');
  }

  const defaultBranch = typeof snapshot.main.branch === 'string' && snapshot.main.branch.trim()
    ? snapshot.main.branch.trim()
    : 'main';
  const generatedAt = typeof options.nowIso === 'string' ? options.nowIso : (typeof snapshot.generatedAt === 'string' ? snapshot.generatedAt : new Date().toISOString());
  const nowMs = Date.parse(generatedAt);
  if (!Number.isFinite(nowMs)) fail('generatedAt / nowIso must be a valid timestamp');
  const staleDraftDays = Number.isInteger(options.staleDraftDays) && options.staleDraftDays >= 1
    ? options.staleDraftDays
    : DEFAULT_STALE_DRAFT_DAYS;
  const repoRoot = options.repoRoot || path.resolve(__dirname, '..');
  const guardrails = loadGuardrailPaths(repoRoot);

  const context = { defaultBranch, nowMs, staleDraftDays, guardrails };
  const pullRequests = snapshot.pullRequests
    .map(pr => classifyPullRequest(pr, context))
    .sort((a, b) => a.number - b.number);

  const buckets = {};
  for (const name of BUCKET_ORDER) buckets[name] = [];
  for (const pr of pullRequests) buckets[pr.bucket].push(pr.number);

  const collisions = buildCollisionMatrix(pullRequests);
  const sensitivePrs = {};
  for (const surface of SENSITIVE_SURFACES) {
    const nums = pullRequests.filter(p => p.sensitive.includes(surface.id)).map(p => p.number);
    if (nums.length > 0) sensitivePrs[surface.id] = nums;
  }

  const protectedFlag = typeof snapshot.main.protected === 'boolean' ? snapshot.main.protected : null;
  const scheduledWorkflowCount = Number.isInteger(snapshot.scheduledWorkflowCount) && snapshot.scheduledWorkflowCount >= 0
    ? snapshot.scheduledWorkflowCount
    : null;

  const report = {
    schemaVersion: 1,
    mode: 'read-only',
    autoMergeAllowed: false,
    repository: snapshot.repository,
    generatedAt,
    staleDraftDays,
    main: {
      branch: defaultBranch,
      sha: snapshot.main.sha,
      protected: protectedFlag,
    },
    scheduledWorkflowCount,
    totals: {
      openPrs: pullRequests.length,
      draftPrs: pullRequests.filter(p => p.isDraft).length,
      readyPrs: pullRequests.filter(p => !p.isDraft).length,
      collisionFiles: collisions.length,
    },
    buckets,
    collisions,
    sensitivePrs,
    pullRequests,
    recommendations: [],
  };
  report.recommendations = buildRecommendations(report);
  report.hasCritical = report.recommendations.some(item => item.severity === 'CRITICAL');
  return report;
}

function formatMarkdown(report) {
  const lines = [];
  lines.push('# NINO Command Base Watchdog Report');
  lines.push('');
  lines.push('> โหมดอ่านอย่างเดียว (read-only): รายงานนี้ไม่ merge ไม่ push ไม่แก้ไขไฟล์ และไม่แตะข้อมูลส่วนตัว MiM ค่ะ');
  lines.push('');
  lines.push(`- Repository: \`${report.repository}\``);
  lines.push(`- Generated at: \`${report.generatedAt}\``);
  lines.push(`- Main branch: \`${report.main.branch}\` @ \`${report.main.sha}\``);
  lines.push(`- Main protected: \`${report.main.protected === null ? 'UNKNOWN' : String(report.main.protected)}\``);
  lines.push(`- Scheduled workflows on main: \`${report.scheduledWorkflowCount === null ? 'UNKNOWN' : String(report.scheduledWorkflowCount)}\``);
  lines.push(`- Open PRs: **${report.totals.openPrs}** (Draft: ${report.totals.draftPrs}, Ready: ${report.totals.readyPrs})`);
  lines.push(`- Colliding files (>= 2 PRs): **${report.totals.collisionFiles}**`);
  lines.push('');
  lines.push('## Recommendations');
  lines.push('');
  if (report.recommendations.length === 0) {
    lines.push('- ไม่พบข้อควรระวังเร่งด่วนค่ะ');
  } else {
    for (const item of report.recommendations) {
      lines.push(`- **[${item.severity}]** \`${item.code}\`: ${item.message}`);
    }
  }
  lines.push('');
  lines.push('## PR Queue Summary');
  lines.push('');
  lines.push('| Bucket | Count | PRs |');
  lines.push('|---|---|---|');
  for (const name of BUCKET_ORDER) {
    const list = report.buckets[name];
    lines.push(`| \`${name}\` | ${list.length} | ${list.length ? list.map(n => '#' + n).join(', ') : '-'} |`);
  }
  lines.push('');
  lines.push('## Top Shared-File Collisions');
  lines.push('');
  if (report.collisions.length === 0) {
    lines.push('ไม่มีไฟล์ชนกันในคิว PR ปัจจุบันค่ะ');
  } else {
    lines.push('| File | PR Count | PRs |');
    lines.push('|---|---|---|');
    for (const row of report.collisions.slice(0, 15)) {
      lines.push(`| \`${row.file}\` | ${row.count} | ${row.prs.map(n => '#' + n).join(', ')} |`);
    }
  }
  lines.push('');
  lines.push('## Sensitive Surfaces Touched by Open PRs');
  lines.push('');
  const surfaceKeys = Object.keys(report.sensitivePrs);
  if (surfaceKeys.length === 0) {
    lines.push('ไม่มี open PR แตะพื้นที่สำคัญค่ะ');
  } else {
    for (const key of surfaceKeys) {
      lines.push(`- \`${key}\`: ${report.sensitivePrs[key].map(n => '#' + n).join(', ')}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function countLocalScheduledWorkflows(repoRoot) {
  const wfDir = path.join(repoRoot, '.github', 'workflows');
  try {
    const files = fs.readdirSync(wfDir).filter(f => /\.ya?ml$/i.test(f));
    let count = 0;
    for (const file of files) {
      const text = fs.readFileSync(path.join(wfDir, file), 'utf8');
      if (/^\s*schedule\s*:/m.test(text)) count += 1;
    }
    return count;
  } catch (e) {
    return null;
  }
}

function runGhJson(args) {
  const out = execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  return JSON.parse(out);
}

function collectLiveSnapshot(repo, options = {}) {
  const repoRoot = options.repoRoot || path.resolve(__dirname, '..');
  const maxPrs = Number.isInteger(options.maxPrs) && options.maxPrs >= 1 ? options.maxPrs : 50;
  const maxCompare = Number.isInteger(options.maxCompare) && options.maxCompare >= 0 ? options.maxCompare : DEFAULT_MAX_COMPARE;

  const branchInfo = runGhJson(['api', `repos/${repo}/branches/main`]);
  const mainSha = branchInfo && branchInfo.commit && branchInfo.commit.sha;
  const prs = runGhJson([
    'pr', 'list',
    '--repo', repo,
    '--state', 'open',
    '--limit', String(maxPrs),
    '--json', 'number,title,isDraft,baseRefName,headRefOid,mergeable,updatedAt,files,statusCheckRollup',
  ]);

  let compared = 0;
  for (const pr of prs) {
    if (!pr.isDraft && pr.baseRefName === 'main' && typeof pr.headRefOid === 'string' && compared < maxCompare) {
      compared += 1;
      try {
        const cmp = runGhJson(['api', `repos/${repo}/compare/main...${pr.headRefOid}`, '--jq', '{behind_by}']);
        if (cmp && Number.isInteger(cmp.behind_by)) pr.behindBy = cmp.behind_by;
      } catch (e) {
        pr.behindBy = null;
      }
    }
  }

  return {
    repository: repo,
    generatedAt: new Date().toISOString(),
    main: {
      branch: 'main',
      sha: mainSha,
      protected: typeof branchInfo.protected === 'boolean' ? branchInfo.protected : null,
    },
    scheduledWorkflowCount: countLocalScheduledWorkflows(repoRoot),
    pullRequests: prs,
  };
}

function parseArgValue(argv, flag) {
  const eq = argv.find(a => a.startsWith(flag + '='));
  if (eq) return eq.slice(flag.length + 1);
  const idx = argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < argv.length) return argv[idx + 1];
  return null;
}

function printHelp() {
  console.log([
    'Usage: node tools/base-watchdog.js [--input <file.json> | --live] [--repo owner/name] [--format md|json] [--stale-draft-days N] [--fail-on-critical]',
    '',
    'Read-only health, branch-protection, PR check-run, and shared-file collision report.',
    'Reuses tools/merge-guard.js and never mutates GitHub or private MiM data.',
  ].join('\n'));
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    printHelp();
    process.exit(0);
  }
  const inputPath = parseArgValue(argv, '--input');
  const live = argv.includes('--live');
  const format = parseArgValue(argv, '--format') || 'md';
  const repo = parseArgValue(argv, '--repo') || DEFAULT_REPO;
  const staleRaw = parseArgValue(argv, '--stale-draft-days');
  const staleDraftDays = staleRaw && /^\d+$/.test(staleRaw) ? Number(staleRaw) : DEFAULT_STALE_DRAFT_DAYS;
  const failOnCritical = argv.includes('--fail-on-critical');

  if ((inputPath && live) || (!inputPath && !live)) {
    console.error('FAIL  specify exactly one of --input <file.json> or --live');
    process.exit(1);
  }
  if (!['md', 'json'].includes(format)) {
    console.error('FAIL  --format must be md or json');
    process.exit(1);
  }

  let snapshot;
  try {
    snapshot = inputPath
      ? JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8'))
      : collectLiveSnapshot(repo, { repoRoot: path.resolve(__dirname, '..') });
  } catch (err) {
    console.error('FAIL  cannot load snapshot: ' + (err && err.message ? err.message : String(err)));
    process.exit(1);
  }

  let report;
  try {
    report = buildBaseReport(snapshot, { staleDraftDays, repoRoot: path.resolve(__dirname, '..') });
  } catch (err) {
    console.error('FAIL  ' + (err && err.message ? err.message : String(err)));
    process.exit(1);
  }

  console.log(format === 'json' ? JSON.stringify(report, null, 2) : formatMarkdown(report));
  if (failOnCritical && report.hasCritical) process.exit(2);
}

module.exports = {
  DEFAULT_REPO,
  BUCKET_ORDER,
  buildBaseReport,
  formatMarkdown,
  mapStatusCheckRollup,
  buildCollisionMatrix,
  detectSensitiveSurfaces,
  countLocalScheduledWorkflows,
};
