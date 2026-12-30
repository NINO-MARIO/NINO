# over-engineering — notebook

## 2026-12-30 — Initial synthesis
- สร้างกรอบอ้างอิงข้ามสาขาสำหรับ Product, Software, Architecture, Android, AI/ML, Data, Security, SRE, Performance, Testing และ Delivery
- หลักสำคัญคือแยก accidental complexity ออกจาก essential complexity และเลือก smallest complete solution ที่รักษาความสามารถ ความปลอดภัย และการดูแลระยะยาว
- การ reuse ต้องพิจารณา ownership/lifecycle; การแยก component อาจเหมาะสมเมื่อมี trust, deployment, performance หรือ failure boundary จริง

## 2026-12-30 — เปลี่ยนจากกำแพงเป็นรั้วแบบมีเงื่อนไข
- ปรับภาษาจากคำสั่งห้าม/ข้อห้ามเป็น decision guardrails, default paths และ conditional pathways
- เพิ่มตารางเงื่อนไขที่รองรับการเพิ่มความซับซ้อน เช่น user requirement, security boundary, ownership, measured performance, reliability, compatibility และ data growth
- เพิ่มทางผ่านสำหรับ prototype, staged rollout, reversible experiment, evidence collection และการทบทวนหลังใช้งานจริง
- หลักความปลอดภัยและความสามารถที่จำเป็นยังคงเป็นข้อกำหนดในการออกแบบ แต่เปิดให้เลือก implementation ที่เหมาะกับความเสี่ยงและหลักฐาน
