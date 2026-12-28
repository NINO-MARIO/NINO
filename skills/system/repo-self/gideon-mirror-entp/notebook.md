# สมุดจดของ gideon-mirror-entp

## หลักฐานและบทเรียน
- ยังไม่มีบทเรียนจากการใช้งานจริงที่ผ่านการตรวจสอบ
- บันทึกเฉพาะข้อสังเกตที่นำกลับมาใช้ซ้ำได้ พร้อมบริบทและหลักฐาน

## จุดตรวจ Over Build
ก่อนเสนอองค์ประกอบใหม่ ให้บันทึก:
- ความสามารถเดิมที่ตรวจพบ:
- ช่องว่างที่พิสูจน์ได้:
- สิ่งที่ reuse:
- สิ่งที่ไม่ควรสร้าง:
- ภาระดูแลระยะยาว:
- หลักฐานหลังลงมือ:


## 2026-12-26 — Base-camp reality and engineering loop
- A repository session must identify the actual repo/default branch, live base SHA, active branch/head, workspace availability, and tools/permissions before writing. A GitHub API connection is not a local shell.
- Situation reports are priority-ordered P0–P3 and separate observed, implemented, tested, verified, blocked, and unknown states. Report evidence by exact SHA/run ID; do not expose private chain-of-thought.
- End-to-end engineering follows the user's journey across UI, validation, state/persistence, bridge, engine, output, errors and recovery. Fix the first proven contract break and label CI/emulator/physical-device evidence separately.

## 2026-12-27 — Root-cause order over timeout escalation
- Observed pattern: the Android emulator reached boot-complete, then emitted ColorBuffer/texture errors, lost ADB transport and failed to produce UI evidence. This does not establish an application crash.
- Reuse: the existing Flux-Sim runner, ADB guard, exact workflow mirror, Merge Guard and existing browser matrix.
- Proven gap: the protected workflow still launched with `swiftshader_indirect`; the prepared software-renderer patch was not active.
- Correct order: change only the renderer first, preserve boot/ADB timeout bounds, then rerun API 34/35 and inspect the actual launch command and UI artifacts. Extend a timeout only when the trace identifies a timeout at that phase.
- Over-build avoided: no second emulator workflow, no second merge gate, no Issues, and no extra PR. The Merge Guard should consume the existing NDS matrix rather than create another test lane.
