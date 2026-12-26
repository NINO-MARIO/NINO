#!/usr/bin/env node
// PR merge gate: the latest run for each required check must finish successfully.
// Historical reruns are superseded by newer timestamps/IDs; ambiguous ordering fails closed.
// Required checks are explicit; Android APK is mandatory, Flux-Sim is path-sensitive, and OTA/unknown diagnostics are advisory.
'use strict';

const FLUX_SIM = 'Build sim APK and run on emulator';
const TRUSTED_PR_SCRIPT_ADMISSION = 'Trusted-base PR script admission';
const REQUIRED_CHECKS = Object.freeze([
  'house',
  'Terminal Agent browser integration',
  'Static checks and tests',
  'CodeQL (javascript-typescript)',
  TRUSTED_PR_SCRIPT_ADMISSION,
  'Script Filter regression tests',
  'Decide what to build',
  'Android APK',
  'Android local unit tests (PR only)',
  'nds-core / probe-engine',
  'nds-core / build-wasm',
]);
const FLUX_SIM_REQUIRED = Object.freeze([
  FLUX_SIM + ' (API 34)',
  FLUX_SIM + ' (API 35)',
]);
const OPTIONAL_CHECKS = new Set(['OTA web bundle']);

function runTime(run) {
  const value = run?.started_at || run?.completed_at || run?.created_at;
  if (typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function latestRunForName(runs, name, problems) {
  if (runs.length === 1) return runs[0];
  const decorated = runs.map(run => ({ run, time: runTime(run), id: Number(run.id) }));
  if (decorated.some(x => x.time === null)) {
    problems.push(`${name}: มี check-run ซ้ำแต่ไม่มี timestamp พอพิสูจน์ลำดับล่าสุด`);
    return null;
  }
  decorated.sort((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    if (Number.isSafeInteger(a.id) && Number.isSafeInteger(b.id) && a.id !== b.id) return a.id - b.id;
    return 0;
  });
  const last = decorated[decorated.length - 1];
  const prior = decorated[decorated.length - 2];
  if (last.time === prior.time && (!Number.isSafeInteger(last.id) || !Number.isSafeInteger(prior.id) || last.id === prior.id)) {
    problems.push(`${name}: ลำดับ check-run ล่าสุดกำกวม (timestamp/id ซ้ำ)`);
    return null;
  }
  return last.run;
}

function judge(checkRuns, options = {}) {
  const problems = [];
  const pending = [];
  if (!Array.isArray(checkRuns) || checkRuns.length === 0) {
    return { ok: false, problems: ['ยังไม่มี check-run ของ commit นี้ (ยังไม่เริ่มรัน หรือ CI ไม่ได้ตั้งไว้)'] };
  }

  // Optional diagnostics never gate a merge. Product/build checks that matter are
  // listed in REQUIRED_CHECKS or promoted by an explicit path-sensitive rule.
  const required = [...REQUIRED_CHECKS];
  if (options.requireFluxSim === true) required.push(...FLUX_SIM_REQUIRED);
  const grouped = new Map();

  for (const run of checkRuns) {
    if (!run || typeof run.name !== 'string' || !run.name.trim()) {
      problems.push('check-run ไม่มีชื่อที่ตรวจสอบได้');
      continue;
    }
    if (!grouped.has(run.name)) grouped.set(run.name, []);
    grouped.get(run.name).push(run);
  }

  const latest = new Map();
  for (const name of required) {
    const runs = grouped.get(name) || [];
    if (!runs.length) {
      problems.push(name + ': required check หายไป');
      continue;
    }
    const selected = latestRunForName(runs, name, problems);
    if (selected) latest.set(name, selected);
  }

  for (const name of required) {
    const run = latest.get(name);
    if (!run) continue;
    if (run.status !== 'completed') {
      const message = name + ': latest required check ยังไม่จบ (' + (run.status ?? 'unknown') + ')';
      problems.push(message);
      pending.push(message);
    } else if (run.conclusion !== 'success') {
      problems.push(name + ': latest required check ต้องเป็น success (ได้ ' + run.conclusion + ')');
    }
  }

  return { ok: problems.length === 0, problems, required, pending };
}

function relevantCheckSnapshot(checkRuns, options = {}) {
  const names = new Set(REQUIRED_CHECKS);
  if (options.requireFluxSim === true) FLUX_SIM_REQUIRED.forEach(name => names.add(name));
  return (Array.isArray(checkRuns) ? checkRuns : [])
    .filter(run => run && names.has(run.name))
    .map(run => ({
      id: run.id ?? null,
      name: run.name,
      status: run.status ?? null,
      conclusion: run.conclusion ?? null,
      started_at: run.started_at ?? null,
      completed_at: run.completed_at ?? null,
    }))
    .sort((a, b) => {
      const ai = Number(a.id), bi = Number(b.id);
      if (Number.isSafeInteger(ai) && Number.isSafeInteger(bi) && ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name);
    });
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

module.exports = { REQUIRED_CHECKS, FLUX_SIM, FLUX_SIM_REQUIRED, TRUSTED_PR_SCRIPT_ADMISSION, OPTIONAL_CHECKS, judge, relevantCheckSnapshot, judgeBase, judgePullRequest };

if (require.main === module) {
  const baseArg = process.argv.find(a => a.startsWith('--base='));
  const baseRef = baseArg ? baseArg.slice('--base='.length) : null;
  const fluxArg = process.argv.find(a => a.startsWith('--require-flux-sim='));
  const fluxValue = fluxArg ? fluxArg.slice('--require-flux-sim='.length) : 'false';
  if (!['true', 'false'].includes(fluxValue)) {
    console.log('FAIL  merge-guard flags ต้องเป็น true หรือ false');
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
    const checks = judge(data.check_runs, { requireFluxSim: fluxValue === 'true' });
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
      console.log(`PASS required checks (${checks.required.length}) success · optional OTA diagnostics do not gate merges · PR=open · draft=false · changed_files>0 · behind_by=0 · base=${baseRef}`);
      process.exit(0);
    }
    for (const p of [...checks.problems, ...base.problems, ...pr.problems]) console.log('FAIL  ' + p);
    process.exit(1);
  });
}
