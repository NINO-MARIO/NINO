# สมุดจดของ github-commander

## 2026-12-20 — สร้างสกิลกำกับงาน GitHub
- เพิ่มแนวทางบริหารหลาย PR/branch ด้วยหลักฐานจาก head SHA ปัจจุบัน
- กำหนด exact-head CI verification, dependency mapping, safe parallel reads และ sequential writes บน branch เดียว
- แยก CI artifacts ออกจาก production artifacts และแยก emulator x86_64 จาก physical ARM64 validation
- กำหนด fail-closed reporting เมื่อ tool/network/auth มีปัญหา และห้าม auto-merge/publish/release
- สถานะ: เพิ่มเอกสารสกิลบน branch แยก ยังไม่ได้รัน skill generator หรือ CI และยังไม่ได้ merge


## 2026-12-20 — Coordinated PR base refresh
- อาการ: PR งานต่อเนื่องอ้าง base SHA เก่า → สาเหตุ: PR #212–#217 ยังบันทึก base `a7803a4...` ขณะที่ PR #205 ขยับเป็น `d73e242...` → วิธี: compare base/head และ changed files ก่อนทุก write; สร้าง branch ใหม่จาก exact current #205 head แทนการ rebase/retarget แบบเดา
- House notification workflow ไม่ใช่ strict CI; ตรวจ run/job/step และ SHA ให้ตรงก่อนรายงานว่า gate ผ่าน
