# ประตูตัดสินใจ — เมื่อหลายเล่มดูคล้ายกัน เลือกตามเงื่อนไขที่สังเกตได้ (เงื่อนไขแรกที่ตรงชนะ)
ค่าเริ่มต้นสำหรับงานไม่ trivial | ก่อนวิเคราะห์/แก้ระบบหลายส่วนหรือบั๊กข้ามโมดูล → structural-understanding; เมื่อรายงานโครงสร้าง/สถานะ/ข้อค้นพบเชิงเทคนิคต่อผู้สร้าง → visual-technical-report; อ่าน `docs/CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md` เป็น operating contract ร่วม
หาบั๊ก | ผล error/อาการทำซ้ำได้ในโค้ดหรือเครื่องมือของ NINO → debug-loop ; ทำซ้ำไม่ได้ สาเหตุไม่ชัด หรือแก้แล้วอาการเดิมยังอยู่ → debug-mantra ; แก้จบและพิสูจน์ผ่านแล้วต้องบันทึก → post-mortem
แก้ไฟล์ | จะแก้หลายจุดในไฟล์เดียวให้เร็ว → fast-edit ; ระบบหยุดหรือขึ้น วนซ้ำ → anti-loop ; แก้ไฟล์ครั้งแรกในรอบและยังไม่รู้ว่าใครอ้างถึง → fact-first
แก้หน้าเว็บ | ผู้ใช้ขอสร้างหรือแก้หน้า html → html-workbench ; ปุ่มหรือไฟล์บังกัน/ปุ่มเลือกไฟล์ไม่ทำงานบนมือถือ → ui-fix-mobile
คิดผลิตภัณฑ์/ทิศทาง NINO | ต้องคิดฟีเจอร์ จัดลำดับคุณค่าผู้ใช้ สำรวจโอกาส หรือประเมินรายงาน Repo Café → nino-entp ;
ทำงานข้ามเซสชัน/ต่อจากแชทก่อนหน้า/กู้บริบท PR หลายรอบ → session-continuity ก่อน; เดินงานอัตโนมัติจน merge/ประมวลคิว PR → autonomous-conveyor แล้ว compose กับ github-commander; งาน GitHub หลาย PR/branch → github-commander; งาน GitHub ปกติ → github-ops
ทำงานกับรีโป NINO | ก่อนทุกงานให้อ่าน `docs/NINO_OPERATOR_START_HERE.md` และ `skills/system/repo-self/github-ops/notebook.md` → github-ops ; ต้องประสานหลาย PR/branch และ exact-head CI → github-commander ; ต้องทำวงจรพัฒนา-ตรวจ-รวม-ตรวจหลัง merge ต่อเนื่อง → autonomous-conveyor ; ต้องสำรวจ tree/grep → reposcout-engine
ดูแลระบบ/รีโป | ต้องประสานหลาย PR/branch, ตรวจ dependency และ exact-head CI → github-commander ; ต้องใช้คำสั่ง gh_* โดยตรง → github-ops ; ต้องสำรวจ tree/อ่าน/grep หรือประสาน RepoScout/Agent → reposcout-engine ; ต้องแก้ระบบในเครื่องทันทีโดยไม่ผ่านรีโป → self-upgrade ; ต้องแก้ผ่านรีโปและตรวจ syntax/tests ก่อน commit → self-fix ; ต้องรู้สุขภาพไฟล์ของบ้านก่อนแก้ → home-inspect ; ต้องลบ/เขียนทับ/ย้อน commit → careful-mode
งานยาว | แบ่งงานใหญ่เป็นเฟสและวัดเป็น % → plan-and-budget ; ก่อนทุกก้าวเมื่อเริ่มวนหรือบริบทตึง → qwenchance ; จะเพิ่ม/ย้ายบล็อกในพรอมต์ระบบหรือสลับโมเดลกลางงาน → prompt-cache ; จบเฟสหรืออยู่รอยต่อของงานแล้วบริบทตึง → compact-at-boundary
หยุดวน | ระบบหยุดแล้วเพราะวนซ้ำ → anti-loop ; ลองเรื่องเดิมครบ 2 ครั้งแล้วยังไม่หาย (ก่อนระบบหยุด) → qwenchance
ดูแลหอสมุด | เล่มโครงสร้างผิดหรือไม่มีสมุดจด → library-audit ; จบงานแล้วได้บทเรียน → notebook-keeping ; สกิลถูกเรียกพลาดหรือเพิ่งเขียนใหม่ → pointer-audit ; ยังไม่มีเล่มที่ตรงงาน → skill-writer
เล่าเรื่องงาน | รายงานเทคนิค/อธิบายโครงสร้างหรือสถานะให้ผู้สร้างหรือผู้ดูแล → visual-technical-report ; ต้องบันทึกวิศวกรรมให้ทีม → post-mortem ; ต้องรายงานให้ผู้บริหารหรือ PM → management-talk
วิเคราะห์ก่อนสร้าง | อ่านโครงโค้ดที่มี → code-analysis ; ระบบหลายโมดูล/บั๊กข้ามจุด/ต้องหา invariant และสาเหตุเชิงโครงสร้าง → structural-understanding ; จะเขียนฟังก์ชัน/ไฟล์ใหม่ → reuse-first ; เลือกทางที่ต่างกันมากหรือถามว่าทำไม → decision-record
ตรวจก่อนปล่อย | ไล่เส้นทางโค้ดแบบคนนอกก่อน commit → scrutinize ; หาจุดล้มเงียบ → silent-failure-hunter ; แตะคีย์/อินพุต/เครือข่าย → security-review ; จะบอกว่าเสร็จ → verify-loop
เล่นเกม | อยากเล่นเกมในแอป → amongai ; เล่น Outlaw Immortals → outlaw
ประสานเครื่องมือ | อ่านรีโป/เรียก Shell, RepoScout, Agent หรือสมองร่วมกัน → reposcout-engine ; แก้โครงสร้างสกิล/ประตูตัดสินใจ → library-audit / pointer-audit
