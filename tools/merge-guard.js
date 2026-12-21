#!/usr/bin/env node
// PR merge gate: every required check must exist exactly once and finish successfully.
// Only the two publication jobs are optional on pull_request; Flux-Sim is path-aware.
'use strict';

const REQUIRED_CHECKS = Object.freeze([
  'house',
  'Terminal Agent browser integration',
  'Static checks and tests',
  'Decide what to build',
  'Android local unit tests (PR only)',
  'nds-core / probe-engine',
  'nds-core / build-wasm',
  TRUSTED_PR_SCRIPT_ADMISSION,
]);
const FLUX_SIM = 'Build sim APK and run on emulator';
const TRUSTED_PR_SCRIPT_ADMISSION = 'Trusted-base PR script admission';
const OPTIONAL_CHECKS = new Set(['Android APK', 'OTA web bundle']);
const OPTIONAL_CONCLUSIONS = new Set(['success', 'skipped', 'neutral']);

function judge(checkRuns, options = {}) {
  const problems = [];
  if (!Array.isArray(checkRuns) || checkRuns.length === 0) {
    return { ok: false, problems: ['ยังไม่มี check-run ของ commit นี้ (ยังไม่เริ่มรัน หรือ CI ไม่ได้ตั้งไว้)'] };
  }

  const requireFluxSim = options.requireFluxSim !== false;
  const requireTrustedPrScriptAdmission = options.requireTrustedPrScriptAdmission !== false;
  const required = REQUIRED_CHECKS.filter(name => requireTrustedPrScriptAdmission || name !== TRUSTED_PR_SCRIPT_ADMISSION);
  if (requireFluxSim) required.push(FLUX_SIM);
  const optional = new Set(OPTIONAL_CHECKS);
  if (!requireFluxSim) optional.add(FLUX_SIM);
  const counts = new Map();

  for (const run of checkRuns) {
    if (!run || typeof run.name !== 'string' || !run.name.trim()) {
      problems.push('check-run ไม่มีชื่อที่ตรวจสอบได้');
      continue;
    }
    const name = run.name;
    counts.set(name, (counts.get(name) || 0) + 1);
    if (run?.status !== 'completed') {
      problems.push(`${name}: ยังไม่จบ (${run?.status ?? 'unknown'})`);
      continue;
    }
    if (required.includes(name)) {
      if (run.conclusion !== 'success') problems.push(`${name}: required check ต้องเป็น success (ได้ ${run.conclusion})`);
    } else if (optional.has(name)) {
      if (!OPTIONAL_CONCLUSIONS.has(run.conclusion)) problems.push(`${name}: optional check ล้มเหลว (${run.conclusion})`);
    } else if (run.conclusion !== 'success') {
      problems.push(`${name}: check ที่ไม่รู้จัก/ไม่ได้จัดเป็น optional ต้องเป็น success (ได้ ${run.conclusion})`);
    }
  }

  for (const [name, count] of counts) {
    if (count !== 1) problems.push(`${name}: พบ check-run ซ้ำ ${count} รายการ`);
  }
  for (const name of required) {
    if (counts.get(name) !== 1) problems.push(`${name}: required check หายไปหรือมีจำนวนไม่ถูกต้อง`);
  }
  return { ok: problems.length === 0, problems, required };
}

// ฐานของ PR ต้องตรงกับสาขาที่อนุญาต (ค่าเริ่มต้น main)
function judgeBase(baseRef, allowed = 'main') {
  if (baseRef === allowed) return { ok: true, problems: [] };
  return {
    ok: false,
    problems: [`ฐานของ PR คือ "${baseRef}" ไม่ใช่ "${allowed}": ต้อง rebase หรือสร้าง PR ใหม่จาก ${allowed} ก่อนรวม (การรวมแบบ squash อาจทำให้ diff เก่ากลับมาทั้งชุด)`],
  };
}

function judgePullRequest(metadata) {
  const problems = [];
  if (!metadata || metadata.state !== 'open') problems.push('PR must be open');
  if (!metadata || metadata.draft !== false) problems.push('draft or unknown PR state cannot be merged');
  if (!metadata || !Number.isInteger(metadata.changed_files) || metadata.changed_files < 1) {
    problems.push('PR must contain at least one changed file; unknown counts fail closed');
  }
  if (!metadata || !Number.isInteger(metadata.behind_by) || metadata.behind_by !== 0) {
    problems.push('PR branch must include the current base; behind_by must be exactly 0');
  }
  return { ok: problems.length === 0, problems };
}

module.exports = { REQUIRED_CHECKS, FLUX_SIM, TRUSTED_PR_SCRIPT_ADMISSION, OPTIONAL_CHECKS, judge, judgeBase, judgePullRequest };

if (require.main === module) {
  const baseArg = process.argv.find(a => a.startsWith('--base='));
  const baseRef = baseArg ? baseArg.slice('--base='.length) : null;
  const fluxArg = process.argv.find(a => a.startsWith('--require-flux-sim='));
  const fluxValue = fluxArg ? fluxArg.slice('--require-flux-sim='.length) : 'true';
  const trustedArg = process.argv.find(a => a.startsWith('--require-trusted-pr-script-admission='));
  const trustedValue = trustedArg ? trustedArg.slice('--require-trusted-pr-script-admission='.length) : 'true';
  if (!['true', 'false'].includes(fluxValue) || !['true', 'false'].includes(trustedValue)) {
    console.log('FAIL  --require-flux-sim ต้องเป็น true หรือ false');
    process.exit(1);
  }
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', c => { raw += c; });
  process.stdin.on('end', () => {
    let data;
    try { data = JSON.parse(raw); } catch (e) {
      console.log('FAIL  อ่าน JSON ของ check-runs ไม่ได้');
      process.exit(1);
    }
    const checks = judge(data.check_runs, { requireFluxSim: fluxValue === 'true', requireTrustedPrScriptAdmission: trustedValue === 'true' });
    const base = baseRef === null ? { ok: false, problems: ['ไม่ได้ส่งฐานของ PR (--base=) ตรวจฐานไม่ได้'] } : judgeBase(baseRef);
    const stateArg = process.argv.find(a => a.startsWith('--state='));
    const draftArg = process.argv.find(a => a.startsWith('--draft='));
    const changedArg = process.argv.find(a => a.startsWith('--changed-files='));
    const behindArg = process.argv.find(a => a.startsWith('--behind-by='));
    const pr = judgePullRequest({
      state: stateArg ? stateArg.slice('--state='.length) : null,
      draft: draftArg ? (draftArg.slice('--draft='.length) === 'true' ? true : draftArg.slice('--draft='.length) === 'false' ? false : null) : null,
      changed_files: changedArg && /^\d+$/.test(changedArg.slice('--changed-files='.length)) ? Number(changedArg.slice('--changed-files='.length)) : null,
      behind_by: behindArg && /^\d+$/.test(behindArg.slice('--behind-by='.length)) ? Number(behindArg.slice('--behind-by='.length)) : null,
    });
    if (checks.ok && base.ok && pr.ok) {
      console.log(`PASS required checks (${checks.required.length}) success · optional APK/OTA may be skipped · PR=open · draft=false · changed_files>0 · behind_by=0 · base=${baseRef}`);
      process.exit(0);
    }
    for (const p of [...checks.problems, ...base.problems, ...pr.problems]) console.log('FAIL  ' + p);
    process.exit(1);
  });
}
