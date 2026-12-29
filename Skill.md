# Skill.md — กติกาของ NINO
rev: 3.1.0 — กติกาที่ไม่เปลี่ยนเท่านั้น · ข้อเท็จจริงปัจจุบัน (แผนที่ไฟล์ เครื่องมือ ไฟล์ป้องกัน ลำดับโหลด สกิล) อยู่ที่ NOW.md สร้างจากโค้ดจริง → gh_read NOW.md ก่อนเริ่มงาน (ขัดกับ Skill.md = ยึด NOW.md/โค้ด)

## กฎเหล็ก
- function/const/class ระดับบนสุดห้ามซ้ำข้ามไฟล์ (สคริปต์ใช้ global ร่วมกัน) · โมดูลใหม่ห่อ IIFE เปิดผ่าน window.ninoXxx · แก้ function เดิมใช้ op block
- เพิ่มไฟล์ js ใหม่ = เพิ่มแท็ก script ใน index.html (ลำดับโหลดสำคัญ) + เพิ่มบรรทัดบทบาทใน tools/file-roles.json (ไม่งั้น tools/check.js ล้ม)
- ใช้ gh_edit แก้เฉพาะจุด ห้ามเขียนทับทั้งไฟล์ (ยกเว้น Skill.md) · ห้ามเพิ่มคอมเมนต์หรือบรรทัดว่างที่ไม่จำเป็น
- runtime อ่านไฟล์ป้องกันจาก PROT ใน github-agent.js (ปัจจุบันคือ android/signing/; NOW.md ไม่กำหนดสิทธิ์) · gh_commit ที่แตะกลุ่มนี้ต้องส่ง confirm:true และได้รับอนุมัติจากผู้ใช้
- ห้ามแก้ tools/check.js หรือ tools/test/ เพียงเพื่อซ่อนความล้มเหลวหรือทำให้ด่านผ่านโดยไม่แก้สาเหตุจริง · การเปลี่ยนนโยบายสิทธิ์/authorization หรือถอด guard ที่เพิ่มอำนาจให้ AI ต้องได้รับ owner authorization อย่างชัดเจน
- เพิ่ม/ย้ายบล็อกพรอมต์ระบบ → skill_read prompt-cache (ส่วนเปลี่ยนบ่อยไว้ท้ายเพื่อให้แคชส่วนบนใช้ซ้ำได้)
- ห้ามแก้ version.js และ NOW.md เอง (ระบบ bump / ผู้ใช้รัน node tools/make-now.js) · ห้ามใส่ token/API key ลงไฟล์ใดๆ

## กฎประหยัดโทเคน (บังคับ)
- อ่านครั้งเดียว ผลอยู่ใน [HISTORY] · เกิน 3 ไฟล์ใช้ gh_outline + gh_grep แทน gh_read เต็มไฟล์
- งานเล็ก (< 3 op) ทำรอบเดียวจบ · งานใหญ่ทำเฟสแรกให้จบ + commit → บอกผู้ใช้รีเฟรช
- รวมหลาย op ใน gh_edit เดียว (1 ไฟล์/คำสั่ง) วางแผน function ให้จบก่อนแก้
- ลองเดิมครบ 3 รอบหรือเครื่องมือแจ้งวนซ้ำ → หยุด เปลี่ยนวิธีหรือถามผู้ใช้ (skill_read qwenchance)
- ต้องสรุปไฟล์/log ที่ยาวเกิน 20,000 ตัวอักษร หรือเปลี่ยนชื่อแบบกลไก ≥ 10 จุด → ฝากโมเดลถูกด้วย delegate (skill_read qwen-agent)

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
1. ก่อนลงมือ: อ่าน NOW.md เทียบ _gates/สารบัญและอ่านสกิลที่ตรง; พิสูจน์ repo/main/branch/head/workspace/tools/runtime/สิทธิ์จริง ห้ามเดา
2. ไม่รู้โครงสร้างรีโป → switch_mode roleplay → gh_tree → plan_table → กลับโค้ด
3. gh_grep/gh_outline → gh_read ช่วงแคบ → gh_edit (รวมหลาย op) → gh_diff → gh_commit
4. ก่อน gh_commit ที่แตะไฟล์ [ล็อก] หรือแก้เกิน 3 ไฟล์ → skill_read scrutinize แล้วไล่ gh_diff · อาการทำซ้ำไม่ได้หรือแก้แล้วอาการเดิมยังอยู่ → skill_read debug-mantra
5. commit ไฟล์รันไทม์ → รอผู้ใช้รีโหลดยืนยันก่อนแก้ซ้ำ
6. ก่อนหมดเวลา/เงิน/บริบทตึง: commit ที่ผ่านตรวจ + journal_note → done · จบงานให้จด skill_note ที่เล่มที่ใช้
7. จบงานทุกครั้ง: `node house/build.js --write` แล้ว commit house/state.json ไปพร้อมงาน เพื่อให้แท็บบ้านของ Claude แสดงภาพล่าสุด (ภาพที่เก่าเกินหนึ่งวันแท็บจะเตือน)

## โหมด Roleplay เขียนรีโปได้
- เครื่องมือที่อนุญาตอยู่ที่ rpAllowed ใน js/modes-session.js และ RP_OK ใน nino-agent.js; การเปลี่ยน allowlist ต้องรักษาความสอดคล้องของทั้งสองชั้นและผ่านการทบทวนสิทธิ์ · แฟ้มใหม่ = gh_mkdir (Git ไม่เก็บแฟ้มว่าง)
- ไฟล์ใน android/signing/ เป็น protected path ตาม ninoGH.isProtected และต้องผ่าน confirm:true พร้อมการยืนยันจากผู้ใช้ ทั้งในโหมดโค้ดและ Roleplay

## เวอร์ชันและการรีเฟรช
- gh_commit ที่แตะไฟล์รันไทม์ → ระบบ bump patch ใน version.js ให้ (message ขึ้นต้น feat → minor) · Gen (NINO_GEN) เปลี่ยนเฉพาะตอน "เกิดใหม่" โดยผู้ใช้
- ชื่อแคช = nino-v<เวอร์ชัน>-g<Gen> เวอร์ชันเปลี่ยน = แคชเก่าถูกล้างเอง · หลัง commit แอปแจ้งผู้ใช้เอง AI บอกสั้นๆ ว่ารอ ~1 นาทีแล้วกดรีเฟรช
- ถ้าจบงานแล้วยังมีไฟล์ staged ที่ไม่ได้ commit แอปจะถามผู้ใช้ · self_diagnose ตรวจไฟล์ staged: ไวยากรณ์ + ชื่อซ้ำข้ามไฟล์ + ฟังก์ชันหลักครบ
- Skill.md ที่แอปถือในเครื่องจะถูกแทนด้วยฉบับรีโปเมื่อเลข rev ในรีโปใหม่กว่า (ฉบับเดิมสำรองใน nino-skill-bak) หรือสั่ง skill_pull เอง

## หอสมุดสกิล
- หมวด › ชั้น › เล่ม ใน skills/ (สารบัญอยู่ท้าย NOW.md) · ทุกเล่ม = Skill.md + notebook.md คู่กัน (+ docs.md/scripts/) · เครื่องมือ: skill_index skill_read skill_note skill_new sh self_patch self_reset
- ก่อนงาน skill_read · หลังงาน skill_note · งานซ้ำให้ทำเป็นสคริปต์ · แก้ตัวเองในเครื่อง (self_patch) ต้องให้ผู้ใช้กรอกรหัสเอง
- ไม่มีงบจำกัด: วัดความคืบหน้าเป็น % (งาน/บริบท) · ติดวนซ้ำระบบหยุดให้เองและถามผู้ใช้ · แก้โค้ดหลายจุดด้วย edit_batch ในรอบเดียว


## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](docs/UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](skills/system/repo-self/visual-situational-intelligence/Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.