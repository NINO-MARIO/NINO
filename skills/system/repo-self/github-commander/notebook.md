# สมุดจดของ github-commander

## 2026-12-20 — สร้างสกิลกำกับงาน GitHub
- เพิ่มแนวทางบริหารหลาย PR/branch ด้วยหลักฐานจาก head SHA ปัจจุบัน
- กำหนด exact-head CI verification, dependency mapping, safe parallel reads และ sequential writes บน branch เดียว
- แยก CI artifacts ออกจาก production artifacts และแยก emulator x86_64 จาก physical ARM64 validation
- กำหนด fail-closed reporting เมื่อ tool/network/auth มีปัญหา และห้าม auto-merge/publish/release
- สถานะ: เพิ่มเอกสารสกิลบน branch แยก ยังไม่ได้รัน skill generator หรือ CI และยังไม่ได้ merge

## 2026-12-20 — Rebuild stale stacked branches safely

- อาการ: PR เก่ามี commits จาก integration branch ที่ถูก squash-merge แล้ว → สาเหตุ: head เดิมมี ancestry และ generated snapshots ที่ไม่ตรง main ปัจจุบัน →
  วิธี: สร้าง branch ใหม่จาก exact current main แล้ว reapply เฉพาะ diff ที่ยังจำเป็น; ตรวจ changed files และ blob equality ก่อนปิด PR เก่า.
- ปิด PR เป็น superseded ได้เมื่อพิสูจน์ว่า implementation และ tests อยู่บน main แล้วเท่านั้น; เก็บ comment อธิบายเหตุผลและไม่ rewrite history.


## 2026-12-21 — ปรับกติกาให้ตรงกับ workflow ปัจจุบัน
- ตรวจพบว่า Skill.md อยู่ใน pinned current-main skill inventory จึงคง blob SHA เดิมไว้ ไม่แก้เนื้อหา; นโยบาย PR ปัจจุบันถูกบันทึกใน
  `docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md` , `house/CAPABILITIES.md` , `HANDOFF.md` และ `skills/_gates.md`
- กำหนด exact-head checks, Static Gate, CODEMAP generator และ post-merge verification เป็นหลักฐานก่อน/หลัง Merge
- ตัด Independent Review ออกจาก merge gate โดยปริยาย; ใช้เฉพาะเมื่อ ruleset หรือเจ้าของกำหนดจริง
- ใช้ merge commit เป็นค่าเริ่มต้นเพื่อรักษาประวัติ; ห้าม rewrite, force-push หรือแก้ ancestry ของ PR #205
- แยก static dependency evidence ออกจาก runtime proof และย้ำว่า Issue #204 comment ไม่พิสูจน์ lifecycle การส่งงาน
- เพิ่มข้อกำหนดความเป็นส่วนตัวของ MiM: private memory ไม่ลง repo/Issue/PR/log และไม่ส่งภายนอกหากไม่มี consent ชัดเจนแบบจำกัดขอบเขต
- สถานะบันทึก: การแก้เอกสารอยู่บน branch `docs/skill-continuity-alignment-2026-12-21` ; ยังไม่ถือว่า merged หรือผ่าน CI จนกว่าจะตรวจ exact-head ของ PR
- **ลำดับนโยบายเมื่อข้อความขัดกัน:** Skill.md ถูกตรึงด้วย current-main registry snapshot ที่ blob `856f5e93be8dab9a0dee200f5a1b002149471d0b` จึงไม่แก้ทับ
  snapshot; ให้ยึด `docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md` เป็นกฎปัจจุบันเหนือข้อความเก่าใน Skill.md: PR ไม่ Draft, `pull_request` /`synchronize`, exact-head
  checks, merge commit, ไม่ Rewrite และไม่บังคับ Independent Review เว้นแต่ ruleset/เจ้าของกำหนด


## 2026-12-21 — Owner-approved squash exception for PR #291

- Merge commit remains the default for ordinary PRs when preserving their individual commit history is valuable.
- The repository owner explicitly approved **Squash Merge for the existing PR #291 only**, after the complete feature audit and exact-head required checks pass,
  to collapse its accumulated integration commits into one new main commit.
- This is not a rewrite of existing main history. Preserve PR #205's ancestor/merge SHA `f562900cbbc67c802f9220d23c72e933d97a62ba` and PR #290's main SHA
  `aabafd5ac3b337c99b3393808430bfdc492de7b2` ; do not force-push, reset, or delete their ancestry.
- After the squash merge, verify the new main SHA, PR #205 ancestry, PR #290 backup record, and the resulting file/test inventory. The squash operation reduces
  only PR #291's incoming commit series; it does not erase the repository's older 2,500+ commit ancestry.
