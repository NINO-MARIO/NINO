'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const mergeGuard = require('../merge-guard.js');
const watchdog = require('../base-watchdog.js');

const BASE_SHA = 'e501bbcf5ac23f2d467b74183d7c888312f83f1d';
const NOW = '2026-12-23T23:00:00Z';

function passingChecks(extra = []) {
  return [
    ...mergeGuard.REQUIRED_CHECKS.map((name, i) => ({
      name,
      status: 'COMPLETED',
      conclusion: 'SUCCESS',
      startedAt: `2026-12-23T22:0${i}:00Z`,
    })),
    { name: 'Android APK', status: 'COMPLETED', conclusion: 'SKIPPED', startedAt: '2026-12-23T22:10:00Z' },
    { name: 'OTA web bundle', status: 'COMPLETED', conclusion: 'SKIPPED', startedAt: '2026-12-23T22:10:00Z' },
    ...extra,
  ];
}

// 1. Main unprotected raises CRITICAL and never allows auto-merge.
{
  const report = watchdog.buildBaseReport({
    repository: 'NINO-MARIO/NINO',
    main: { branch: 'main', sha: BASE_SHA, protected: false },
    scheduledWorkflowCount: 0,
    pullRequests: [],
  }, { nowIso: NOW });

  assert.strictEqual(report.mode, 'read-only');
  assert.strictEqual(report.autoMergeAllowed, false);
  assert.strictEqual(report.hasCritical, true);
  assert.ok(report.recommendations.some(r => r.severity === 'CRITICAL' && r.code === 'MAIN_UNPROTECTED'));
  assert.ok(report.recommendations.some(r => r.severity === 'MEDIUM' && r.code === 'NO_SCHEDULED_WATCHDOG'));
}

// 2. Main protected=true clears MAIN_UNPROTECTED; protected=null fails closed as HIGH.
{
  const protectedReport = watchdog.buildBaseReport({
    repository: 'NINO-MARIO/NINO',
    main: { branch: 'main', sha: BASE_SHA, protected: true },
    scheduledWorkflowCount: 1,
    pullRequests: [],
  }, { nowIso: NOW });
  assert.strictEqual(protectedReport.hasCritical, false);
  assert.strictEqual(protectedReport.recommendations.length, 0);

  const unknownReport = watchdog.buildBaseReport({
    repository: 'NINO-MARIO/NINO',
    main: { branch: 'main', sha: BASE_SHA },
    scheduledWorkflowCount: 1,
    pullRequests: [],
  }, { nowIso: NOW });
  assert.strictEqual(unknownReport.main.protected, null);
  assert.ok(unknownReport.recommendations.some(r => r.severity === 'HIGH' && r.code === 'MAIN_PROTECTION_UNKNOWN'));
}

// 3. PR classification, merge-guard reuse, stale drafts, collisions, and sensitive surfaces.
{
  const snapshot = {
    repository: 'NINO-MARIO/NINO',
    main: { branch: 'main', sha: BASE_SHA, protected: false },
    scheduledWorkflowCount: 0,
    pullRequests: [
      {
        number: 411,
        title: 'docs(governance): accession receipt',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '6cae02042d3941a65d8aee7e5181a779142510d4',
        mergeable: 'MERGEABLE',
        behindBy: 0,
        updatedAt: '2026-12-23T22:55:00Z',
        files: [{ path: 'docs/ALLIED_AI_RECEIPT_AIRA.md' }, { path: 'tools/file-roles.json' }],
        statusCheckRollup: passingChecks([{ name: 'New diagnostic check', status: 'COMPLETED', conclusion: 'FAILURE' }]),
      },
      {
        number: 412,
        title: 'feat(mim): failing check',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '1111111111111111111111111111111111111111',
        mergeable: 'MERGEABLE',
        behindBy: 0,
        updatedAt: '2026-12-23T21:00:00Z',
        files: [{ path: 'mim/engine/67-tool-brain.js' }, { path: 'tools/file-roles.json' }],
        statusCheckRollup: passingChecks().map(c => c.name === 'house' ? { ...c, conclusion: 'FAILURE' } : c),
      },
      {
        number: 413,
        title: 'feat(ci): pending check',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '2222222222222222222222222222222222222222',
        mergeable: 'MERGEABLE',
        behindBy: 0,
        updatedAt: '2026-12-23T22:50:00Z',
        files: [{ path: '.github/workflows/example.yml' }],
        statusCheckRollup: passingChecks().map(c => c.name === 'house' ? { ...c, status: 'IN_PROGRESS', conclusion: '' } : c),
      },
      {
        number: 414,
        title: 'fix(sign): behind base',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '3333333333333333333333333333333333333333',
        mergeable: 'MERGEABLE',
        behindBy: 3,
        updatedAt: '2026-12-20T00:00:00Z',
        files: [{ path: 'android/signing/keystore.properties' }],
        statusCheckRollup: passingChecks(),
      },
      {
        number: 415,
        title: 'draft: stale work',
        isDraft: true,
        baseRefName: 'main',
        headRefOid: '4444444444444444444444444444444444444444',
        mergeable: 'UNKNOWN',
        updatedAt: '2026-12-10T00:00:00Z',
        files: [{ path: 'house/CAPABILITIES-LOCKED.md' }, { path: 'tools/file-roles.json' }],
        statusCheckRollup: [],
      },
      {
        number: 416,
        title: 'docs: missing required check',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '5555555555555555555555555555555555555555',
        mergeable: 'MERGEABLE',
        behindBy: 0,
        updatedAt: '2026-12-23T22:00:00Z',
        files: [{ path: 'docs/TEST.md' }],
        statusCheckRollup: passingChecks().filter(c => c.name !== mergeGuard.TRUSTED_PR_SCRIPT_ADMISSION),
      },
      {
        number: 417,
        title: 'docs: no checks reported',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '6666666666666666666666666666666666666666',
        mergeable: 'MERGEABLE',
        behindBy: 0,
        updatedAt: '2026-12-23T22:00:00Z',
        files: [{ path: 'docs/EMPTY.md' }],
        statusCheckRollup: [],
      },
      {
        number: 418,
        title: 'docs: conflict PR',
        isDraft: false,
        baseRefName: 'main',
        headRefOid: '7777777777777777777777777777777777777777',
        mergeable: 'CONFLICTING',
        behindBy: 0,
        updatedAt: '2026-12-23T22:00:00Z',
        files: [{ path: 'tools/file-guardrails.json' }],
        statusCheckRollup: passingChecks(),
      },
    ],
  };

  const report = watchdog.buildBaseReport(snapshot, { nowIso: NOW, staleDraftDays: 7 });
  assert.deepStrictEqual(report.buckets.CHECKS_PASSING_AWAITING_OWNER, [411]);
  assert.strictEqual(report.pullRequests.find(p => p.number === 411).bucket, 'CHECKS_PASSING_AWAITING_OWNER', 'unknown failed diagnostics must remain advisory');
  assert.deepStrictEqual(report.buckets.CHECKS_FAILING, [412, 416]);
  assert.deepStrictEqual(report.buckets.CHECKS_PENDING, [413]);
  assert.deepStrictEqual(report.buckets.CONFLICTING_OR_BEHIND, [414, 418]);
  assert.deepStrictEqual(report.buckets.DRAFT, [415]);
  assert.deepStrictEqual(report.buckets.UNKNOWN, [417]);

  assert.strictEqual(report.pullRequests.every(p => p.autoMergeAllowed === false), true);
  assert.strictEqual(report.collisions[0].file, 'tools/file-roles.json');
  assert.deepStrictEqual(report.collisions[0].prs, [411, 412, 415]);
  assert.deepStrictEqual(report.sensitivePrs.mim, [412]);
  assert.deepStrictEqual(report.sensitivePrs.workflows, [413]);
  assert.deepStrictEqual(report.sensitivePrs.protected, [414]);
  assert.deepStrictEqual(report.sensitivePrs.immutable, [415]);
  assert.deepStrictEqual(report.sensitivePrs.guardrails, [418]);
  assert.ok(report.recommendations.some(r => r.code === 'STALE_DRAFTS' && r.message.includes('#415')));

  const md = watchdog.formatMarkdown(report);
  assert.ok(md.includes('read-only'));
  assert.ok(md.includes('tools/file-roles.json'));
  assert.ok(md.includes('MAIN_UNPROTECTED'));
  assert.strictEqual(/\p{Extended_Pictographic}/u.test(md), false, 'markdown report must not contain emojis');
}

// 4. Fail-closed on invalid snapshot input.
{
  assert.throws(() => watchdog.buildBaseReport(null), /object/);
  assert.throws(() => watchdog.buildBaseReport({ repository: 'bad', main: { sha: BASE_SHA }, pullRequests: [] }), /owner\/name/);
  assert.throws(() => watchdog.buildBaseReport({ repository: 'NINO-MARIO/NINO', main: { sha: 'short' }, pullRequests: [] }), /40-char/);
  assert.throws(() => watchdog.buildBaseReport({ repository: 'NINO-MARIO/NINO', main: { sha: BASE_SHA }, pullRequests: 'nope' }), /array/);
}

// 5. CLI offline mode and --fail-on-critical exit code.
{
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nino-watchdog-'));
  const snapFile = path.join(tmpDir, 'snap.json');
  fs.writeFileSync(snapFile, JSON.stringify({
    repository: 'NINO-MARIO/NINO',
    main: { branch: 'main', sha: BASE_SHA, protected: false },
    scheduledWorkflowCount: 0,
    pullRequests: [],
  }));
  const scriptPath = path.resolve(__dirname, '../base-watchdog.js');
  const jsonOut = execFileSync(process.execPath, [scriptPath, '--input', snapFile, '--format', 'json'], { encoding: 'utf8' });
  const parsed = JSON.parse(jsonOut);
  assert.strictEqual(parsed.hasCritical, true);
  assert.strictEqual(parsed.autoMergeAllowed, false);

  let exitStatus = 0;
  try {
    execFileSync(process.execPath, [scriptPath, '--input', snapFile, '--format', 'md', '--fail-on-critical'], { encoding: 'utf8' });
  } catch (err) {
    exitStatus = err.status;
  }
  assert.strictEqual(exitStatus, 2);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 6. Static safety invariant: read-only script must not contain mutating Git/GitHub actions or emojis.
{
  const src = fs.readFileSync(path.resolve(__dirname, '../base-watchdog.js'), 'utf8');
  assert.strictEqual(/\b(PATCH|DELETE|PUT|POST)\b/.test(src), false, 'unexpected HTTP write method in base-watchdog.js');
  assert.strictEqual(/pr\s*['"]?\s*,\s*['"]?merge|git\s+(push|commit|merge)/i.test(src), false, 'unexpected mutating CLI call');
  assert.strictEqual(/\p{Extended_Pictographic}/u.test(src), false, 'no emojis allowed in base-watchdog.js');
}

console.log('PASS base-watchdog regression suite (6 groups)');
