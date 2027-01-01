# ประตูตัดสินใจ — เมื่อหลายเล่มดูคล้ายกัน เลือกตามเงื่อนไขที่สังเกตได้ (เงื่อนไขแรกที่ตรงชนะ)
สเตตัส / รายงานความคืบหน้า / รายงานสถานการณ์ปัจจุบัน | ผู้ใช้พิมพ์ "สเตตัส" หรือขอ status dashboard → visual-situational-intelligence ; ต้องตรวจข้อมูลสดและหลักฐานก่อนวาด SVG → visual-situational-intelligence
คำสั่ง "รายงานความคืบหน้า" / "สเตตัส" / status / status dashboard / ขอรายงานสถานการณ์ปัจจุบัน → visual-situational-intelligence; ตรวจแหล่งข้อมูลสดก่อนวาด SVG, บันทึก evidence, ตรวจความปลอดภัย และลบเฉพาะไฟล์ชั่วคราวหลังยืนยันการแสดงผล; read-only เท่านั้น
ค่าเริ่มต้นสำหรับงานไม่ trivial | ก่อนวิเคราะห์/แก้ระบบหลายส่วนหรือบั๊กข้ามโมดูล → structural-understanding ; ก่อนสรุปโครงสร้าง/สถานะเชิงเทคนิค → visual-technical-report
หาบั๊ก | ผล error/อาการทำซ้ำได้ในโค้ดหรือเครื่องมือของ NINO → debug-loop ; ทำซ้ำไม่ได้ สาเหตุไม่ชัด หรือแก้แล้วอาการเดิมยังอยู่ → debug-mantra ; แก้จบและพิสูจน์ผ่านแล้วต้องบันทึก → post-mortem
แก้ไฟล์ | จะแก้หลายจุดในไฟล์เดียวให้เร็ว → fast-edit ; ระบบหยุดหรือขึ้น วนซ้ำ → anti-loop ; แก้ไฟล์ครั้งแรกในรอบและยังไม่รู้ว่าใครอ้างถึง → fact-first
แก้หน้าเว็บ | ผู้ใช้ขอสร้างหรือแก้หน้า html → html-workbench ; ปุ่มหรือไฟล์บังกัน/ปุ่มเลือกไฟล์ไม่ทำงานบนมือถือ → ui-fix-mobile
คิดคู่สะท้อนความคิด | คิดคู่สะท้อนความคิด/ระดมความคิด/เชื่อมโยงแนวคิดข้ามเรื่อง/ท้าทายสมมติฐานโดยไม่จำกัดเฉพาะการพัฒนาผลิตภัณฑ์ NINO → gideon-mirror-entp ; คิดทิศทางผลิตภัณฑ์หรือจัดลำดับคุณค่าผู้ใช้ของ NINO → nino-entp
คิดผลิตภัณฑ์/ทิศทาง NINO | ต้องคิดฟีเจอร์ จัดลำดับคุณค่าผู้ใช้ สำรวจโอกาส หรือประเมินรายงาน Repo Café → nino-entp ; มีทิศทางแล้วและต้องแตกเป็นแผนดำเนินงาน → plan-and-budget
ทำงานข้ามเซสชัน/ต่อจากแชทก่อนหน้า/กู้บริบท PR หลายรอบ → session-continuity ก่อน; เดินงานอัตโนมัติจน merge/ประมวลคิว PR → autonomous-conveyor แล้ว compose กับ github-commander; งาน GitHub หลาย PR/branch → github-commander; งาน GitHub ปกติ → github-ops
ทำงานกับรีโป NINO | ก่อนทุกงานให้อ่าน `docs/NINO_OPERATOR_START_HERE.md` และ `skills/system/repo-self/github-ops/notebook.md` → github-ops ; ต้องประสานหลาย PR/branch และ exact-head CI → github-commander ; ต้องทำวงจรพัฒนา-ตรวจ-รวม-ตรวจหลัง merge ต่อเนื่อง → autonomous-conveyor ; ต้องสำรวจ tree/grep → reposcout-engine
ดูแลระบบ/รีโป | ต่อจากแชท/งานค้าง → session-continuity ; มีหลาย PR/branch/dependency → github-commander ; เดินสายพานพัฒนา-ทดสอบ-รวม PR-ตรวจหลังรวม → autonomous-conveyor ; คำสั่ง GitHub เดี่ยว → github-ops ; สำรวจ tree/grep → reposcout-engine ; แก้ในเครื่อง → self-upgrade ; แก้ผ่านรีโปและตรวจ tests → self-fix ; ตรวจสุขภาพไฟล์ก่อนแก้ → home-inspect ; ลบ/เขียนทับ/ย้อน commit → careful-mode ; วางทิศทางผลิตภัณฑ์ → nino-entp
งานยาว | แบ่งงานใหญ่เป็นเฟสและวัดเป็น % → plan-and-budget ; ก่อนทุกก้าวเมื่อเริ่มวนหรือบริบทตึง → qwenchance ; จะเพิ่ม/ย้ายบล็อกในพรอมต์ระบบหรือสลับโมเดลกลางงาน → prompt-cache ; จบเฟสหรืออยู่รอยต่อของงานแล้วบริบทตึง → compact-at-boundary
หยุดวน | ระบบหยุดแล้วเพราะวนซ้ำ → anti-loop ; ลองเรื่องเดิมครบ 2 ครั้งแล้วยังไม่หาย (ก่อนระบบหยุด) → qwenchance
ความซับซ้อน | เพิ่ม abstraction/service/dependency → over-engineering ; diff เกินโจทย์ → over-engineering
Agent/Skill architecture | ออกแบบ/แบ่ง Skill หรือแก้ routing → skill-writer ; ตรวจการเลือก/โหลด → pointer-audit ; ตรวจโครงสร้าง/manifest → library-audit
หอสมุด | ยกระดับ → skill-evolution ; โครงสร้าง → library-audit ; บทเรียน → notebook-keeping ; ซับซ้อน → over-engineering ; pointer → pointer-audit ; สร้าง/จัดหมวด → skill-writer + library-audit + pointer-audit
เล่าเรื่องงาน | รายงานเทคนิค/อธิบายโครงสร้างหรือสถานะให้ผู้สร้างหรือผู้ดูแล → visual-technical-report ; ต้องบันทึกวิศวกรรมให้ทีม → post-mortem ; ต้องรายงานให้ผู้บริหารหรือ PM → management-talk
วิเคราะห์ก่อนสร้าง | อ่านโครงโค้ดที่มี → code-analysis ; ระบบหลายโมดูล/บั๊กข้ามจุด/ต้องหา invariant และสาเหตุเชิงโครงสร้าง → structural-understanding ; จะเขียนฟังก์ชัน/ไฟล์ใหม่ → reuse-first ; เลือกทางที่ต่างกันมากหรือถามว่าทำไม → decision-record
ตรวจก่อนปล่อย | ไล่เส้นทางโค้ดแบบคนนอกก่อน commit → scrutinize ; หาจุดล้มเงียบ → silent-failure-hunter ; แตะคีย์/อินพุต/เครือข่าย → security-review ; จะบอกว่าเสร็จ → verify-loop
เล่นเกม | อยากเล่นเกมในแอป → amongai ; เล่น Outlaw Immortals → outlaw
ประสานเครื่องมือ | อ่านรีโป/เรียก Shell, RepoScout, Agent หรือสมองร่วมกัน → reposcout-engine ; แก้โครงสร้างสกิล/ประตูตัดสินใจ → library-audit / pointer-audit

โครงสร้างคิว PR/การรวมงาน/ย้ายฐาน branch → autonomous-conveyor + repo-conveyor-topology; ตรวจ fold/stack/parallel/shared-path serialization/base migration ก่อนแก้ ref

ก่อนทำ write/branch operation → autonomous-conveyor + repo-conveyor-execution-guard; ตรวจ SHA fence, path lease, idempotency และ checkpoint chain ก่อนส่งให้ adapter ที่มีสิทธิ์
งาน GitHub Actions | สร้าง/แก้/รีวิว/แก้ปัญหา workflow หรือเตรียมรวม PR ที่แตะ `.github/workflows/**` → workflow-quality + github-ops; ถ้ามีหลาย PR/branch และต้องเทียบ dependency/base/head → github-commander; ก่อนสรุปผล CI หรือก่อน promotion ทุกครั้ง → verify-loop


การค้นหา/เลือกเครื่องมือที่มีทั้งหมด → tool-intelligence ก่อน; งาน GitHub Actions ให้ compose workflow-quality; งาน CI/browser/Android/security/database ให้เปิด `docs/NINO_TOOL_CAPABILITY_CATALOG.md` แล้วตรวจ exact-run; งานที่ใช้หลายเครื่องมือให้บันทึกหลักฐานแยกตามเครื่องมือและ SHA.

สัญญาเชิงโครงสร้าง NINO | ต้องตรวจเงื่อนไขและขอบเขต operating contract ก่อนเปลี่ยนสถาปัตยกรรม → structural-understanding ; ต้องตรวจ/อธิบายโครงสร้างโดยไม่เปลี่ยนสถาปัตยกรรม → code-analysis
ฐานบัญชาการจริง/สถานะปัจจุบัน/จัดลำดับรายงาน → github-ops + session-continuity ; วิศวกรรม End-to-End ที่มีหลายชั้น → structural-understanding + self-fix + verify-loop และ autonomous-conveyor เมื่อมี PR/merge
ฐานบัญชาการ NINO | รับ AI ใหม่ → allied-ai-accession ; คำสั่งเสี่ยง/หลักฐานขาด → careful-mode ; คิว PR/คอขวด → autonomous-conveyor ; อ่าน GitHub → github-ops ; สิทธิ์/merge → github-commander ; บ้าน/UI → home-inspect ; ท้าทายสมมติฐาน → nino-entp ; คิดคู่สะท้อนความคิด → gideon-mirror-entp ; สำรวจรีโป → reposcout-engine ; ซ่อมจุด → self-fix ; ยกระดับ → self-upgrade ; กู้บริบท → session-continuity ; เลือกเครื่องมือ → tool-intelligence ; workflow → workflow-quality ; สเตตัส → visual-situational-intelligence

PR targeting main opened, synchronized, reopened, or materially edited → github-ops
Check Runs missing, stale, incomplete, ambiguous, unexpectedly skipped, action-required, or attached to another SHA → github-ops
Trusted-base PR script admission missing or failed → github-ops
Before reporting CI status or preparing promotion → verify-loop


การตรวจระบบจากหลักฐานแบบ REA | ตรวจแอป/เว็บ/โค้ด/อาร์ติแฟกต์ที่ได้รับอนุญาตและต้องแสดงเส้นทางหลักฐาน → structural-understanding + code-analysis; แยก OBSERVED/INFERRED/HYPOTHESIS/UNKNOWN พร้อม target revision, scope และ limitations; ไม่ติดตั้ง REA runtime หรือเครื่องมือภายนอกโดยอัตโนมัติ
วงจรแก้โค้ดแบบ Aider | ต้องทำ code map → targeted patch → diff review → lint/test → root-cause repair → exact-SHA verification → reuse-first + fast-edit + scrutinize + verify-loop; ใช้ NINO GitHub/Conveyor เป็น Git authority ไม่สร้าง commit/queue lane ซ้ำ
