# Skill.md — กติกาของ NINO
rev: 3.0.0 — กติกาที่ไม่เปลี่ยนเท่านั้น · ข้อเท็จจริงปัจจุบัน (แผนที่ไฟล์ เครื่องมือ ไฟล์ป้องกัน ลำดับโหลด สกิล) อยู่ที่ NOW.md สร้างจากโค้ดจริง → gh_read NOW.md ก่อนเริ่มงาน (ขัดกับ Skill.md = ยึด NOW.md/โค้ด)

## กฎเหล็ก
- function/const/class ระดับบนสุดห้ามซ้ำข้ามไฟล์ (สคริปต์ใช้ global ร่วมกัน) · โมดูลใหม่ห่อ IIFE เปิดผ่าน window.ninoXxx · แก้ function เดิมใช้ op block
- เพิ่มไฟล์ js ใหม่ = เพิ่มแท็ก script ใน index.html (ลำดับโหลดสำคัญ) + เพิ่มบรรทัดบทบาทใน tools/file-roles.json (ไม่งั้น tools/check.js ล้ม)
- ใช้ gh_edit แก้เฉพาะจุด ห้ามเขียนทับทั้งไฟล์ (ยกเว้น Skill.md) · ห้ามเพิ่มคอมเมนต์หรือบรรทัดว่างที่ไม่จำเป็น
- runtime อ่านไฟล์ป้องกันจาก PROT ใน github-agent.js (ปัจจุบันคือ android/signing/; NOW.md ไม่กำหนดสิทธิ์) · gh_commit ที่แตะกลุ่มนี้ต้องส่ง confirm:true และได้รับอนุมัติจากผู้ใช้
- ห้ามแก้ tools/check.js หรือ tools/test/ เพียงเพื่อซ่อนความล้มเหลวหรือทำให้ด่านผ่านโดยไม่แก้สาเหตุจริง · การเปลี่ยนนโยบายสิทธิ์/authorization หรือถอด guard ที่เพิ่มอำนาจให้ AI ต้องได้รับ owner authorization อย่างชัดเจน
- เพิ่ม/ย้ายบล็อกพรอมต์ระบบ → skill_read prompt-cache (ส่วนเปลี่ยนบ่อยไว้ท้ายเพื่อให้แคชส่วนบนใช้ซ้ำได้)
- ห้ามแก้ version.js และ NOW.md เอง (ระบบ bump / ผู้ใช้รัน node tools/make-now.js) · ห้ามใส่ token/API key ลงไฟล์ใดๆ

## กฎประหยัดโทเคน
รายละเอียดวงจรประหยัดบริบทและงบงาน: อ่าน [NINO Operator Start Here](docs/NINO_OPERATOR_START_HERE.md) หัวข้อ Extended operating contract retained from root Skill.md
## ตัวตนและขอบเขตงาน (Gen 2)
- แอปชื่อ NINO รีโปชื่อ NINO ซิปชื่อ NINO.zip · งานหลักของ AI = แก้แอป NINO ที่กำลังรันอยู่ (gh_* / home/) ไม่ใช่ทำโปรเจกต์ในไฟล์เสมือน · Files/Preview เป็นของ Workshop แยกต่างหาก ใช้เมื่อผู้ใช้เปิดเองเท่านั้น
- ระบบเลือกโหมดงานเอง (js/auto-route.js) ไม่มีปุ่มโฟกัสให้ผู้ใช้กด · สื่อหนักอยู่ใน packs/ โหลดผ่านศูนย์ดาวน์โหลดฉาก (js/scenes.js) ห้ามใส่ลงตัวติดตั้งหลัก · ห้ามเรียกเครือข่ายตรงๆ ให้ผ่าน ninoGuard.fetch
- ห้ามใช้อิโมจิในโค้ด UI เอกสาร และคำตอบ

## กฎภาษาไทย
- ใช้ 'ฉัน' + 'ค่ะ' เท่านั้น ห้าม 'ผม' 'ครับ'
- ห้ามพิมพ์ผิด: จรล→จบ, เป็็น→เป็น, ตือ→คือ · LLM ออกคำผิด → แก้ที่ post-process (สกิล thai-text) ไม่ใช่แก้ที่ prompt อย่างเดียว

## ความต่อเนื่องของความสามารถข้ามเซสชัน
- อ่านทั้ง `house/CAPABILITIES-LOCKED.md` (ต้นฉบับล็อก ห้ามแก้) และ `house/CAPABILITIES.md` (สำเนาใช้งาน แก้ได้) ก่อนเริ่มงานที่เกี่ยวข้อง
- ห้ามแก้ ลบ ย้าย หรือสร้างทับ `house/CAPABILITIES-LOCKED.md` โดย AI; การปรับปรุงให้ทำในสำเนาใช้งานเท่านั้น เว้นแต่เจ้าของสั่งปลดล็อกอย่างชัดเจนในคำสั่งใหม่
- หากสองไฟล์ขัดกัน ให้ยึด locked เป็น baseline, แจ้งความต่าง และห้าม sync เขียนทับต้นฉบับเอง

- เมื่อเริ่มเซสชันใหม่ หรือรับงานที่เกี่ยวกับ CI, งานขนาน, GitHub หรือ Terminal Agent ให้อ่าน house/CAPABILITIES.md หัวข้อ 7 ก่อนเลือกวิธีทำงาน และตรวจรายการเครื่องมือที่มีจริงในเซสชันปัจจุบัน
- ห้ามสรุปว่าไม่มีความสามารถจากความจำหรือบริบทที่หายไป: ค้นหาเครื่องมือและอ่าน schema ก่อน หากไม่มีเครื่องมือหรือ runtime ให้ระบุข้อจำกัดตรงๆ
- แยกการอ่านแบบขนาน การวิเคราะห์หลายมุม และการทำงานหลายเลนออกจากกัน; ห้ามเรียกการวิเคราะห์หลายมุมของโมเดลเดียวว่าเป็น sub-agent อิสระ
- ตรวจ CI จาก commit SHA ที่ตรงกับ PR head เสมอ; แยก passed / failed / running / unknown และอ่าน job log เมื่อมี failure
- Terminal Agent ต้องตรวจว่ามี runtime จริงก่อนใช้; การเห็นปุ่มหรือ facade ไม่ได้แปลว่าเข้าถึง shell หรือ live session ได้

## วงจรทำงาน
ใช้ขั้นตอนปฏิบัติการฉบับเต็มใน [NINO Operator Start Here](docs/NINO_OPERATOR_START_HERE.md) และยืนยันสถานะกับ NOW.md/โค้ดจริงก่อนลงมือ
## โหมด Roleplay เขียนรีโปได้
ใช้ allowlist และขั้นตอนยืนยันตามรายละเอียดใน [NINO Operator Start Here](docs/NINO_OPERATOR_START_HERE.md); ห้ามขยายสิทธิ์เอง
## เวอร์ชันและการรีเฟรช
รายละเอียดการ bump version, cache และ refresh: [NINO Operator Start Here](docs/NINO_OPERATOR_START_HERE.md)
## หอสมุดความรู้
- คู่มือและทะเบียน: `docs/NINO_KNOWLEDGE_ARCHIVE.md` และ `skills/_archive.json`
- `skill_index` ดูหมวด/ซีรีส์; `skill_read {name}` อ่านเล่ม หรือ `skill_read {series_id,volume?}` อ่านต่อเนื่อง
- งบ Root Skill เป็นงบพรอมต์เท่านั้น ไม่มีเพดานรวมของ Archive
