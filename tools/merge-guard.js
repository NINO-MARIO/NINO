#!/usr/bin/env node
// ประตูก่อนรวม PR
// 1) check-runs ของ head commit: อ่าน JSON จาก stdin ผ่านเมื่อมีอย่างน้อยหนึ่งตัว ทุกตัวจบ และไม่มีตัวล้มเหลว
//    ข้อที่ไม่นับเป็นความล้มเหลว: skipped และ neutral (งานที่ path filter ไม่ได้รัน)
// 2) ฐานของ PR: ต้องเป็น main (ตั้งค่าได้ด้วย --base=<ชื่อ> ผ่าน option) กันการรวมเข้าสาขาอื่นโดยไม่ตั้งใจ
'use strict';

const OK = new Set(['success', 'skipped', 'neutral']);

function judge(checkRuns) {
  const problems = [];
  if (!Array.isArray(checkRuns) || checkRuns.length === 0) {
    problems.push('ยังไม่มี check-run ของ commit นี้ (ยังไม่เริ่มรัน หรือ CI ไม่ได้ตั้งไว้)');
    return { ok: false, problems };
  }
  for (const run of checkRuns) {
    const name = run.name || '(ไม่มีชื่อ)';
    if (run.status !== 'completed') {
      problems.push(`${name}: ยังไม่จบ (${run.status})`);
    } else if (!OK.has(run.conclusion)) {
      problems.push(`${name}: ไม่ผ่าน (${run.conclusion})`);
    }
  }
  return { ok: problems.length === 0, problems };
}

// ฐานของ PR ต้องตรงกับสาขาที่อนุญาต (ค่าเริ่มต้น main)
function judgeBase(baseRef, allowed = 'main') {
  if (baseRef === allowed) return { ok: true, problems: [] };
  return {
    ok: false,
    problems: [`ฐานของ PR คือ "${baseRef}" ไม่ใช่ "${allowed}": ต้อง rebase หรือสร้าง PR ใหม่จาก ${allowed} ก่อนรวม (การรวมแบบ squash อาจทำให้ diff เก่ากลับมาทั้งชุด)`],
  };
}

module.exports = { judge, judgeBase };

if (require.main === module) {
  const baseArg = process.argv.find((a) => a.startsWith('--base='));
  const baseRef = baseArg ? baseArg.slice('--base='.length) : null;
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => { raw += c; });
  process.stdin.on('end', () => {
    let data;
    try { data = JSON.parse(raw); } catch (e) {
      console.log('FAIL  อ่าน JSON ของ check-runs ไม่ได้');
      process.exit(1);
    }
    const checks = judge(data.check_runs);
    const base = baseRef === null ? { ok: false, problems: ['ไม่ได้ส่งฐานของ PR (--base=) ตรวจฐานไม่ได้'] } : judgeBase(baseRef);
    if (checks.ok && base.ok) {
      console.log(`PASS  check-runs ทั้งหมดจบและผ่าน (${data.check_runs.length} ตัว) · ฐาน = ${baseRef}`);
      process.exit(0);
    }
    for (const p of [...checks.problems, ...base.problems]) console.log('FAIL  ' + p);
    process.exit(1);
  });
}
