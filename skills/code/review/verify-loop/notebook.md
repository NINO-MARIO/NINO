# สมุดจดของ verify-loop
- [2026-11-11][ใหม่] ย่อจาก ECC verification-loop ผูกกับเครื่องมือจริงของ NINO

## 2026-12-20 — Exact-head evidence and skipped jobs

- อาการ: workflow สรุป success แล้วถูกตีความว่า APK/OTA ผ่าน → สาเหตุ: ไม่แยก jobs ที่สำเร็จกับ jobs ที่ skipped → วิธี: ผูกผลกับ exact head SHA และตรวจ jobs/steps; ระบุ APK/OTA/physical-device checks ที่ skipped หรือไม่ได้รันให้ชัด.
- House notification success ไม่ใช่หลักฐานแทน strict tests หรือ build jobs.

## 2026-12-20 — Exact-head evidence and skipped jobs

- อาการ: workflow สรุป success แล้วถูกตีความว่า APK/OTA ผ่าน → สาเหตุ: ไม่แยก jobs ที่สำเร็จกับ jobs ที่ skipped → วิธี: ผูกผลกับ exact head SHA และตรวจ jobs/steps; ระบุ APK/OTA/physical-device checks ที่ skipped หรือไม่ได้รันให้ชัด.
- House notification success ไม่ใช่หลักฐานแทน strict tests หรือ build jobs.

- [2027-01-02][นำแนวคิดมาใช้] เพิ่ม per-edit validation: lint/test/compile แบบเจาะจงหลัง patch, ใช้ error output ซ่อม root cause, rerun บน SHA ใหม่ และตรวจ exact-head workflow jobs/steps; skipped/cancelled/unknown ไม่ใช่ pass.
