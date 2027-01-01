# skill-writer
เมื่อสร้าง/แบ่งหมวด/ปรับโครงสร้าง Skill หรือ Agent เลือก Skill ไม่ตรงงาน: ออกแบบเป็นโมดูลในหมวด › ชั้น › เล่ม ตาม Agent & Skill Architecture Policy
## ก่อนเขียน
1. อ่าน `docs/AGENT_AND_SKILL_ARCHITECTURE_POLICY.md` และใช้ `sh skills` / `skill_index` สำรวจหมวด ชั้น เล่มที่มีอยู่
2. อ่าน Skill.md, docs.md, notebook.md และ pointer ของเล่มที่ใกล้ที่สุด; ปรับเล่มเดิมก่อนสร้างเล่มใหม่
3. แยก Agent (ผู้รับผิดชอบงาน/ใช้เครื่องมือ/ตรวจผล) ออกจาก Skill (ความรู้และขั้นตอนที่โหลดใช้ซ้ำ); Skill ไม่ใช่ Agent, runtime, memory หรือ permission
## สร้าง/จัดโครงสร้าง
4. เลือก family/shelf เดิมก่อน; สร้าง shelf/family ใหม่เมื่อมีขอบเขตโดเมนที่ชัดและมีหลายความสามารถรองรับ ไม่สร้าง micro-skill หรือ omnibus skill
5. ใช้ `skill_new {cat,shelf,name,desc,body}` หรือ `sh run skills/library/make/skill-writer/scripts/new_skill.js`; path และชื่ออังกฤษตัวเล็กคั่นขีดกลาง
6. `Skill.md`: บรรทัด 1 ชื่อ, บรรทัด 2 trigger ที่สังเกตได้และจำเพาะ, ตามด้วย purpose, inputs, ขั้นตอนหลัก, outputs, boundaries และ verification
7. รายละเอียดลึก/ตัวอย่าง/schema → `docs.md`; บทเรียนตามวันที่ → `notebook.md`; งานซ้ำแบบ deterministic เท่านั้น → `scripts/*.js` ผ่าน ctx API ที่กำหนด
8. แบ่งโมดูลเมื่อ trigger, input/output, owner หรือวิธีตรวจแยกกันจริง; รวมเมื่อซ้ำความรับผิดชอบ โดยรักษาความสามารถและ provenance เดิม
## เชื่อมและตรวจ
9. เพิ่ม/ปรับ `skills/_gates.md` ให้ routing บอกเงื่อนไขชัด; อัปเดต family/shelf `_title.md` เมื่อจำเป็น
10. เพิ่มไฟล์ใหม่ให้ manifest ผ่าน `tools/make-manifests.py` เท่านั้น; ห้ามแก้ generated manifest หรือ NOW.md ด้วยมือ
11. เมื่อแก้ Skill ที่ติดตั้งอยู่แล้ว ให้เพิ่ม path ใน `skills/_overwrite.json` และเพิ่ม version เพื่อให้ client ที่มี local copy รับเนื้อหาใหม่; เพิ่มบทบาทใน `tools/file-roles.json` ตามความจำเป็น
12. ตรวจ `library-audit`, `pointer-audit`, skill_match → skill_read → การใช้งานจริง และ regression ของ route เดิม; อ่านไฟล์กลับและตรวจ local links
## หลักตัดสินใจ
- โหลดเฉพาะ Skill ที่เกี่ยวข้อง: primary หนึ่งเล่ม + supporting ที่เพิ่มคุณค่าคนละด้าน; ไม่โหลดทั้งหอสมุดเป็นค่าเริ่มต้น
- skill_match เป็นตัวเสนอ ไม่ใช่คำสั่งหรือการอนุญาต; Agent ต้องอ่าน Skill จริงและใช้ judgement
- ถ้าไม่มีเล่มตรง ให้ใช้เล่มใกล้ที่สุดชั่วคราวและบันทึก candidate; สร้างเล่มใหม่เมื่อมี responsibility ที่แยกชัดและใช้ซ้ำได้
- ห้ามลบ/แทนที่เนื้อหาเดิมเพียงเพราะต้องการให้สั้น; ย้ายรายละเอียดไป docs.md และคงสาระที่จำเป็นใน Skill.md
- Skill/Script ไม่เพิ่มสิทธิ์เครื่องมือ, network, secrets, deploy, shell หรือ external side effects
