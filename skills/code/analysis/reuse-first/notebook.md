# สมุดจดของ reuse-first
- [2026-11-11][ใหม่] ย่อจาก ECC search-first

## 2026-12-20 — Reuse the merged System Map

- อาการ: อยากสร้าง skill graph หรือ loader ใหม่ → สาเหตุ: ยังไม่ได้ใช้ graph v1 และ loader ที่มี → วิธี: เริ่มจาก `tools/gen-codemap.js --json`, `skill-lib.js`, manifest และ `js/lib-health.js`; สร้างเฉพาะความสามารถที่ยังขาดจริง.
- Graph v1 มี provenance สำหรับ relation ที่มีหลักฐาน แต่ไม่ใช่ semantic task graph หรือ worker dispatcher; ให้บันทึกช่องว่างแทนการเดา.

## 2026-12-20 — Reuse the merged System Map

- อาการ: อยากสร้าง skill graph หรือ loader ใหม่ → สาเหตุ: ยังไม่ได้ใช้ graph v1 และ loader ที่มี → วิธี: เริ่มจาก `tools/gen-codemap.js --json`, `skill-lib.js`, manifest และ `js/lib-health.js`; สร้างเฉพาะความสามารถที่ยังขาดจริง.
- Graph v1 มี provenance สำหรับ relation ที่มีหลักฐาน แต่ไม่ใช่ semantic task graph หรือ worker dispatcher; ให้บันทึกช่องว่างแทนการเดา.
