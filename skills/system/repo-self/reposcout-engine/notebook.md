# สมุดจดของ reposcout-engine

## 2026-12-20 — เพิ่มสกิลและแผนเริ่มต้น
- เพิ่มคู่มือแผน shared RepoScout tooling ที่ `docs/REPOSCOUT_SHARED_TOOLING_PLAN.md`
- กำหนดชื่อภายใน NINO RepoScout และชื่อผู้ใช้ NINO Code Explorer / NINO Code Workshop
- ระบุให้ตรวจเส้นทาง dispatch ของ Terminal Agent และ reuse เครื่องมือจาก PR #168 ที่ merge แล้ว
- กำหนด read-only/write capability profiles และ acceptance tests
- สถานะ: เอกสารและสกิลเท่านั้น ยังไม่ได้ refactor runtime หรือยืนยันการทดสอบโค้ด

## 2026-12-20 — Phase A audit

- ตรวจ `js/term.js`: Terminal Agent ใช้ `window.ninoGH.run(name,args)` และมี read-only allowlist ของตัวเอง
- ตรวจ `github-agent.js`: มี tool registry ภายใน `T` และ export facade `window.ninoGH`; ไม่ควรสร้าง GitHub tool engine ซ้ำ
- ตรวจ tree: ยังไม่พบ module/UI ที่ระบุชัดว่าเป็น NINO Code Explorer จึงต้องค้น consumer/entry point เพิ่มก่อนเชื่อม
- ตรวจ browser integration tests: มี coverage เรื่อง GH read-only flow, continuation, branch cache invalidation, 404, credential redaction และ Native Vault
- พบข้อแตกต่าง: Terminal Agent ไม่ได้ allowlist `gh_diff` หรือ `gh_status`; คง behavior เดิมไว้
- Static Gate เคยล้มที่คำอธิบายสกิลว่าง, skill index เกิน 6200 chars และ file-role ของ Multi-Brain streaming protocol; แก้ metadata/คำอธิบายแล้ว
- เพิ่ม `docs/REPOSCOUT_AUDIT_2026-12-20.md` พร้อม tool-to-consumer matrix และข้อเสนอ reuse existing facade
- สถานะทดสอบ: ยังไม่มี workflow result บน exact latest PR head; ห้ามสรุปว่า CI ผ่าน
