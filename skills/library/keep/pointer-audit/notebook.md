# สมุดจดของ pointer-audit
- [2026-11-08][ที่มา] ผู้ใช้ส่งโปรโตคอล "Stop fixing the Target; Fix the Pointer" มาใช้กับ NINO · ทำเป็นตัวตรวจจริง (js/lib-health.js) + ประตูตัดสินใจ (skills/_gates.md) + การเรียกเอง /ชื่อเล่ม
- [2026-11-08][ได้ผล] รอบแรกที่ตรวจพบ pointer อ่อนจริง: html-workbench ขึ้นต้น "ปัญหาเดิม", github-ops ขึ้นต้น "กฎเต็มอยู่ใน…", notebook-keeping/research-method ขึ้นต้น "วิธี…", research-method ซ่อนตัวกระตุ้นไว้ท้ายประโยค · ใน Skill.md ราก "ตรงเรื่อง", "ไม่ตรงไปตรงมา", "สำคัญ" ถูกแทนด้วยเงื่อนไขที่สังเกตได้

## 2026-12-20 — Skill selection must expose its evidence

- อาการ: ระบบแนะนำสกิลแล้วตรวจย้อนหลังไม่ได้ว่าทำไมถูกเลือก → สาเหตุ: ไม่แสดง pointer หรือ explicit gate ที่ match → วิธี: candidate ต้องอ้าง path, pointer บรรทัดที่ 2 หรือ route ใน `skills/_gates.md`, exact ref และเหตุผล; ห้ามเดาความสัมพันธ์จากชื่อหมวดอย่างเดียว.
- System Map v1 แสดง explicit skill/gate relations แล้ว แต่ยังไม่มี task-aware selector; ห้ามสับสนสองความสามารถนี้.

## 2026-12-20 — Skill selection must expose its evidence

- อาการ: ระบบแนะนำสกิลแล้วตรวจย้อนหลังไม่ได้ว่าทำไมถูกเลือก → สาเหตุ: ไม่แสดง pointer หรือ explicit gate ที่ match → วิธี: candidate ต้องอ้าง path, pointer บรรทัดที่ 2 หรือ route ใน `skills/_gates.md`, exact ref และเหตุผล; ห้ามเดาความสัมพันธ์จากชื่อหมวดอย่างเดียว.
- System Map v1 แสดง explicit skill/gate relations แล้ว แต่ยังไม่มี task-aware selector; ห้ามสับสนสองความสามารถนี้.
