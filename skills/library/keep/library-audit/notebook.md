# สมุดจดของ library-audit

## 2026-12-20 — Count skill inventory from the current manifest

- อาการ: อ้างจำนวนเล่มจากความจำแล้วคลาดเคลื่อนได้ → สาเหตุ: manifest อาจ stale หรือมีไฟล์เสริม → วิธี: เทียบ tree กับ `skills/manifest.json` แล้วนับแยก; snapshot main นี้มี 119 paths, 39 Skill.md, 39 notebook.md, 8 docs.md และ 7 scripts.
- เปลี่ยน SHA เมื่อใดให้ตรวจ manifest ใหม่ก่อนใช้ตัวเลขเดิม.

## 2026-12-20 — Count skill inventory from the current manifest

- อาการ: อ้างจำนวนเล่มจากความจำแล้วคลาดเคลื่อนได้ → สาเหตุ: manifest อาจ stale หรือมีไฟล์เสริม → วิธี: เทียบ tree กับ `skills/manifest.json` แล้วนับแยก; snapshot main นี้มี 119 paths, 39 Skill.md, 39 notebook.md, 8 docs.md และ 7 scripts.
- เปลี่ยน SHA เมื่อใดให้ตรวจ manifest ใหม่ก่อนใช้ตัวเลขเดิม.
