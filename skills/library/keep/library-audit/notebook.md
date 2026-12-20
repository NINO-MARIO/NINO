# สมุดจดของ library-audit


## 2026-12-20 — ตรวจจำนวนเล่มจาก manifest เทียบ tree
- อาการ: อ้างจำนวนสกิลจากความจำแล้วคลาดเคลื่อนได้ → สาเหตุ: manifest อาจ stale หรือมีไฟล์เสริม → วิธี: เทียบ `skills/manifest.json` กับ tree และนับ `Skill.md`, `notebook.md`, `docs.md` แยกกัน; snapshot นี้ 39/39/8 และ 117 paths ต้องตรวจใหม่เมื่อ SHA เปลี่ยน
