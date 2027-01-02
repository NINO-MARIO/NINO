# สมุดจดของ verify-loop
- [2026-11-11][ใหม่] ย่อจาก ECC verification-loop ผูกกับเครื่องมือจริงของ NINO

## 2026-12-20 — Exact-head evidence and skipped jobs

- อาการ: workflow สรุป success แล้วถูกตีความว่า APK/OTA ผ่าน → สาเหตุ: ไม่แยก jobs ที่สำเร็จกับ jobs ที่ skipped → วิธี: ผูกผลกับ exact head SHA และตรวจ jobs/steps; ระบุ APK/OTA/physical-device checks ที่ skipped หรือไม่ได้รันให้ชัด.
- House notification success ไม่ใช่หลักฐานแทน strict tests หรือ build jobs.

## 2026-12-20 — Exact-head evidence and skipped jobs

- อาการ: workflow สรุป success แล้วถูกตีความว่า APK/OTA ผ่าน → สาเหตุ: ไม่แยก jobs ที่สำเร็จกับ jobs ที่ skipped → วิธี: ผูกผลกับ exact head SHA และตรวจ jobs/steps; ระบุ APK/OTA/physical-device checks ที่ skipped หรือไม่ได้รันให้ชัด.
- House notification success ไม่ใช่หลักฐานแทน strict tests หรือ build jobs.

- [2027-01-02][นำแนวคิดมาใช้] เพิ่ม per-edit validation: lint/test/compile แบบเจาะจงหลัง patch, ใช้ error output ซ่อม root cause, rerun บน SHA ใหม่ และตรวจ exact-head workflow jobs/steps; skipped/cancelled/unknown ไม่ใช่ pass.


## 2027-01-02 — Evidence-based performance and skill evaluation
- Adopted Flameox/SmokingGun principles: static hotspots are candidates; performance claims need comparable baseline/candidate workload evidence, exact SHA/artifact identity, declared metrics, coverage and limitations.
- Adopted HarnessGym's useful evaluation shape: fixed representative task cases, fresh-context replay, deterministic fixtures where practical, and independent scoring after each attempt. No HarnessGym runtime was installed.
- Adopted Reef's receipt/provenance idea only within existing exact-SHA task and CI records; no parallel learning/memory database was created.
- Runtime profiling, benchmark execution, fresh-session model evaluation and on-device measurements were not run in this documentation-only change.
