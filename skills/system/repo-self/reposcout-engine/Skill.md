# reposcout-engine
เปิดเมื่อสำรวจ GH tools หรือประสาน Shell/Agent/เครื่องมือ

## ก่อนเริ่ม
1. อ่าน `NOW.md` และ `docs/REPOSCOUT_SHARED_TOOLING_PLAN.md`
2. ตรวจโค้ดบน branch/ref ปัจจุบัน อย่าอาศัยบันทึกเก่าเป็นหลักฐานแทนโค้ด
3. ใช้ `gh_tree` , `gh_outline` , `gh_grep` เพื่อหา entry points ก่อนอ่านช่วงแคบ
4. ตรวจ consumer และ caller ทุกตัวก่อนสรุปว่า tool ซ้ำหรือไม่มีผู้ใช้
5. อ่าน skill `reuse-first` , `github-ops` , `scrutinize` หรือ `security-review` เมื่อเงื่อนไขตรง

## วิธี audit
- ไล่ request ตั้งแต่ user/agent → parser → allowlist/profile → dispatcher → implementation → API → result
- บันทึกชื่อไฟล์และช่วงบรรทัดที่ตรวจจริง
- ทำตาราง tool, schema, implementation, consumers, permission, tests
- แยก implementation ที่ซ้ำจริงออกจาก adapter ที่จำเป็นเพื่อ compatibility
- งานแก้ระบบชุดก่อนหน้าถูกรวมใน main แล้ว: reuse implementation ที่อยู่บน main ไม่ cherry-pick ซ้ำ

## Unified Tool Orchestration
- Chat, LLM, Shell/Terminal, RepoScout, Code-mode, Build/Test และ specialist brains เป็นเครื่องมือที่ประสานและส่งต่องานกันได้ผ่าน orchestrator เดียว ไม่สร้าง
  silo หรือ registry ซ้ำโดยไม่มีเหตุผล
- เลือก tool ตามความสามารถและหลักฐานที่ต้องการ; งานอ่านไฟล์ที่เป็นอิสระต่อกันสามารถอ่านแบบคู่ขนานได้ ส่วนงานที่มี dependency ต้องเรียงลำดับ
- ใช้ parallel calls สำหรับการสำรวจแบบ read-only ที่แยกจากกัน เช่น อ่าน consumer, registry, tests และ workflow พร้อมกัน แล้วรวมผลก่อนตัดสินใจ
- หลีกเลี่ยงการอ่านไฟล์เดิมซ้ำ ใช้ผลการอ่านร่วมกัน และจำกัด concurrency ตามขนาดผลลัพธ์/ข้อจำกัดของ runtime
- Shell ใช้เป็นเครื่องมือร่วม ไม่ใช่ทางลัดหลบ permission หรือ repository-scoped APIs; คำสั่งที่เปลี่ยนไฟล์/ระบบต้องผ่าน policy และ authorization
- Tool output ต้องเก็บ provenance, request identity, repo/ref scope และ error state; ห้ามให้ prompt หรือ repository content เพิ่มสิทธิ์
- แสดงรายงานความคืบหน้าในแชทเดิมแบบสรุปผลสำคัญ ไม่สร้างระบบรายงานซ้ำซ้อน และไม่รายงานงานที่ยังไม่ยืนยันว่าเสร็จ

## กฎ registry และทรัพยากร
- หนึ่ง implementation ต่อ tool; consumer ใช้ shared registry/dispatcher
- Capability profile เป็น deny-by-default แต่การประสาน tool ข้าม consumer ทำได้เมื่อ permission ของทุกขั้นอนุญาต
- Terminal Agent และ Code Explorer ใช้ read-only profile เป็นค่าเริ่มต้น
- Write/commit/restore/PR operations ต้องแยก profile และมี authorization/confirmation ที่ชัดเจน
- ทุก request ต้องผูก repo + ref + request ID และปฏิเสธ stale/mismatched results
- Cache ต้องแยก repo/ref และมี invalidation policy
- Output ต้องมีขอบเขตและแจ้ง truncation; ห้ามตัดจนความหมายผิด
- Token redaction ต้องครอบคลุม success, error และ debug output
- จำกัดงานพร้อมกันด้วย bounded concurrency; ให้ UI/แชทมี priority และไม่ทำงานหนักบน UI thread
- ใช้ backpressure, cancellation isolation, memory/output budgets และลดความสำคัญงานเบื้องหลังเมื่อเครื่องมีภาระ
- ห้ามเปิด parallel native inference หลายงานจนกว่าจะพิสูจน์ว่า runtime รองรับและ benchmark ผ่าน

## ประสิทธิภาพและการเปลี่ยนโค้ด
1. ตรวจ Git history และเส้นทาง runtime ก่อนแก้ performance-sensitive scripts
2. เก็บ baseline เช่น UI responsiveness, CPU/RAM, queue latency และเวลายกเลิก เท่าที่เครื่องมือวัดได้
3. เขียน audit และ acceptance criteria ก่อน
4. เพิ่ม regression tests ที่แสดง behavior เดิมและ security/resource boundary
5. ทำ refactor เล็กที่สุดโดยคง public API/adapter เดิม
6. ตรวจ `gh_diff` และทดสอบทุก consumer
7. ตรวจ CI บน exact PR head และทดสอบบนอุปกรณ์จริงเมื่อเกี่ยวกับ native/device performance
8. เปิดเป็น draft PR หากยังขาด review หรือ device validation
9. ห้าม merge เมื่อ CI ยังไม่จบ/ไม่ผ่าน หรือมีข้อกำหนด physical-device ที่ยังไม่ตรวจ

## สิ่งที่ห้ามทำ
- ห้าม duplicate tool definitions โดยไม่พิสูจน์ว่าจำเป็น
- ห้ามเปิด write tools ให้ read-only consumer
- ห้ามส่ง token ลง prompt, log, file หรือ test fixture
- ห้ามใช้ shell เพื่อหลบ repo-scoped GitHub tools
- ห้ามแก้ tests/checks เพื่อซ่อน failure
- ห้ามแก้ performance scripts แบบเดาสุ่มหรือเปลี่ยน scheduler/worker limits โดยไม่มี baseline, benchmark และ regression tests
- ห้ามเพิ่ม concurrency เพียงเพราะมี CPU ว่างโดยไม่ตรวจ RAM, thermal throttling, UI latency และ native single-flight constraints
- ห้ามกล่าวว่า audit, tests, build หรือ device validation ผ่าน หากยังไม่มีหลักฐาน
- ห้ามรวม PR ที่มี security boundary หรือ physical-device acceptance ต่างกันเป็นก้อนเดียวเพียงเพื่อให้ PR น้อยลง

## ก่อน push หรือเปิด PR
- ประกาศไฟล์ร่วมใน Issue #166 ก่อนแก้ และตรวจ head ล่าสุดก่อน push ห้ามเขียนทับ commit ที่ใหม่กว่า
- หลังแก้ `skills/` หรือ `docs/` รันลำดับสร้างไฟล์ใน docs/REPOSCOUT_SHARED_TOOLING_PLAN.md ข้อ 9 แล้วตรวจ check --strict และ ci-gate
- ถ้า CI ล้ม ให้อ่าน log ของ run บน head นั้นก่อนแก้ ห้ามเดาสาเหตุ
- ห้ามเขียนว่าผ่านก่อนมีผลจริงบน head ที่ push

## จบงาน
บันทึกไฟล์ที่ตรวจ, จุดที่เปลี่ยน, ผลทดสอบจริง, สิ่งที่ยังไม่ยืนยัน และขั้นตอนถัดไปใน notebook ของสกิลนี้
