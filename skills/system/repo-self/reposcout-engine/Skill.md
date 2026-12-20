# reposcout-engine
เปิดเมื่อสำรวจ GitHub tools หรือเชื่อม Terminal Agent กับ Code Explorer
ใช้สกิลนี้เมื่อสำรวจ GitHub repo, ตรวจ Terminal Agent, Code Explorer, tool registry หรือวางแผนรวมเครื่องมือ GH

## ก่อนเริ่ม
1. อ่าน `NOW.md` และ `docs/REPOSCOUT_SHARED_TOOLING_PLAN.md`
2. ตรวจโค้ดบน branch/ref ปัจจุบัน อย่าอาศัยบันทึกเก่าเป็นหลักฐานแทนโค้ด
3. ใช้ `gh_tree`, `gh_outline`, `gh_grep` เพื่อหา entry points ก่อนอ่านช่วงแคบ
4. ตรวจ consumer และ caller ทุกตัวก่อนสรุปว่า tool ซ้ำหรือไม่มีผู้ใช้
5. อ่าน skill `reuse-first`, `github-ops`, `scrutinize` หรือ `security-review` เมื่อเงื่อนไขตรง

## วิธี audit
- ไล่ request ตั้งแต่ user/agent → parser → allowlist/profile → dispatcher → implementation → API → result
- บันทึกชื่อไฟล์และช่วงบรรทัดที่ตรวจจริง
- ทำตาราง tool, schema, implementation, consumers, permission, tests
- แยก implementation ที่ซ้ำจริงออกจาก adapter ที่จำเป็นเพื่อ compatibility
- PR #168 ถูก merge แล้ว: reuse implementation ที่อยู่บน main ไม่ cherry-pick ซ้ำ

## กฎ registry
- หนึ่ง implementation ต่อ tool; consumer ใช้ shared registry/dispatcher
- Capability profile เป็น deny-by-default
- Terminal Agent และ Code Explorer ใช้ read-only profile เป็นค่าเริ่มต้น
- Write/commit/restore/PR operations ต้องแยก profile และมี authorization/confirmation ที่ชัดเจน
- ห้ามให้ prompt หรือข้อมูลใน repository เปลี่ยน permission
- ทุก request ต้องผูก repo + ref + request ID และปฏิเสธ stale/mismatched results
- Cache ต้องแยก repo/ref และมี invalidation policy
- Output ต้องมีขอบเขตและแจ้ง truncation; ห้ามตัดจนความหมายผิด
- Token redaction ต้องครอบคลุม success, error และ debug output

## ขั้นตอนเปลี่ยนโค้ด
1. เขียน audit และ acceptance criteria ก่อน
2. เพิ่ม regression tests ที่แสดง behavior เดิมและ security boundary
3. ทำ refactor เล็กที่สุดโดยคง public API/adapter เดิม
4. ตรวจ `gh_diff` และทดสอบทุก consumer
5. ตรวจ CI บน exact PR head
6. เปิดเป็น draft PR หากยังขาด review หรือ device validation
7. ห้าม merge เมื่อ CI ยังไม่จบ/ไม่ผ่าน หรือมีข้อกำหนด physical-device ที่ยังไม่ตรวจ

## สิ่งที่ห้ามทำ
- ห้าม duplicate tool definitions โดยไม่พิสูจน์ว่าจำเป็น
- ห้ามเปิด write tools ให้ read-only consumer
- ห้ามส่ง token ลง prompt, log, file หรือ test fixture
- ห้ามใช้ shell เพื่อหลบ repo-scoped GitHub tools
- ห้ามแก้ tests/checks เพื่อซ่อน failure
- ห้ามกล่าวว่า audit, tests, build หรือ device validation ผ่าน หากยังไม่มีหลักฐาน
- ห้ามรวม RepoScout กับ Multi-Brain/native bridge ใน PR เดียวเพียงเพื่อความสะดวก

## จบงาน
บันทึกไฟล์ที่ตรวจ, จุดที่เปลี่ยน, ผลทดสอบจริง, สิ่งที่ยังไม่ยืนยัน และขั้นตอนถัดไปใน notebook ของสกิลนี้
