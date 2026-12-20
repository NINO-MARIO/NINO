# สมุดจดของ reuse-first
- [2026-11-11][ใหม่] ย่อจาก ECC search-first


## 2026-12-20 — Reuse existing intelligence components
- อาการ: มีแนวโน้มสร้าง system map/skill engine ชุดใหม่ → สาเหตุ: ยังไม่เชื่อม generator, manifest, loader และ health audit ที่มี → วิธี: ต่อ `tools/gen-codemap.js`, `skills/manifest.json`, `skill-lib.js`, `js/lib-health.js` และ House contracts ให้เป็น graph เดียวก่อนสร้าง engine ใหม่
