# สมุดจดของ github-commander

## 2026-12-20 — สร้างสกิลกำกับงาน GitHub
- เพิ่มแนวทางบริหารหลาย PR/branch ด้วยหลักฐานจาก head SHA ปัจจุบัน
- กำหนด exact-head CI verification, dependency mapping, safe parallel reads และ sequential writes บน branch เดียว
- แยก CI artifacts ออกจาก production artifacts และแยก emulator x86_64 จาก physical ARM64 validation
- กำหนด fail-closed reporting เมื่อ tool/network/auth มีปัญหา และห้าม auto-merge/publish/release
- สถานะ: เพิ่มเอกสารสกิลบน branch แยก ยังไม่ได้รัน skill generator หรือ CI และยังไม่ได้ merge

## 2026-12-20 — Rebuild stale stacked branches safely

- อาการ: PR เก่ามี commits จาก integration branch ที่ถูก squash-merge แล้ว → สาเหตุ: head เดิมมี ancestry และ generated snapshots ที่ไม่ตรง main ปัจจุบัน → วิธี: สร้าง branch ใหม่จาก exact current main แล้ว reapply เฉพาะ diff ที่ยังจำเป็น; ตรวจ changed files และ blob equality ก่อนปิด PR เก่า.
- ปิด PR เป็น superseded ได้เมื่อพิสูจน์ว่า implementation และ tests อยู่บน main แล้วเท่านั้น; เก็บ comment อธิบายเหตุผลและไม่ rewrite history.
