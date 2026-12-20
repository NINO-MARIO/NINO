# สมุดจดของ github-commander

## 2026-12-20 — สร้างสกิลกำกับงาน GitHub
- เพิ่มแนวทางบริหารหลาย PR/branch ด้วยหลักฐานจาก head SHA ปัจจุบัน
- กำหนด exact-head CI verification, dependency mapping, safe parallel reads และ sequential writes บน branch เดียว
- แยก CI artifacts ออกจาก production artifacts และแยก emulator x86_64 จาก physical ARM64 validation
- กำหนด fail-closed reporting เมื่อ tool/network/auth มีปัญหา และห้าม auto-merge/publish/release
- สถานะ: เพิ่มเอกสารสกิลบน branch แยก ยังไม่ได้รัน skill generator หรือ CI และยังไม่ได้ merge
