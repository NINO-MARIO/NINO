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

## 2026-12-20 — Phase A2 consumer discovery
- ค้น `app.js`, `index.html`, `chat.html`, `js/code-fast.js`, `js/orchestrator-tools.js`, `js/orchestrator-core.js`, `js/console-ui.js`, `js/agent-launch.js`, `js/term.js`
- พบ Code-mode Orchestrator เป็น consumer เพิ่ม: `orchestratorRun()` ใช้ `ninoGH.resetTurn/setActive/ensureTree/readText`; `dispatchGH()` ใช้ `readText/stageText/run` และมี adapter `gh_pull`, `gh_push`, `gh_mkdir`, `gh_commit`
- แยก Code-mode Orchestrator ออกจาก Code Explorer: ยังไม่พบ module/UI ที่ระบุว่าเป็น Code Explorer
- ข้อสรุปใหม่: มี Terminal Agent + Code-mode Orchestrator ใช้ facade ร่วมกันแล้ว; อย่าสร้าง registry/engine ซ้ำ
- Qwen delegation skill ระบุไม่ให้ delegate งาน architecture/security-sensitive; จึงใช้การตรวจแยกมุมมองและการทดสอบ integration แทนการส่งงานออกไป
- ในสภาพแวดล้อมนี้ไม่มี shell/Terminal Agent tool สำหรับสั่งรัน NINO ในเครื่องโดยตรง; ใช้ source audit และ GitHub Actions evidence เท่าที่มี และไม่อ้างว่าได้รัน Terminal Agent บนอุปกรณ์จริง

## 2026-12-20 — Unified tool orchestration and performance policy
- เพิ่มแนวทางให้ Chat, Shell/Terminal, RepoScout, Code-mode, Build/Test และ specialist brains ประสานและส่งต่องานกันได้ผ่าน orchestrator ร่วม โดยไม่สร้าง registry ซ้ำ
- อนุญาต parallel read-only inspection สำหรับงานอิสระ และกำหนดให้ใช้ผลการอ่านร่วมกันเพื่อลดการอ่านซ้ำ
- เพิ่ม resource policy: bounded concurrency, UI priority, backpressure, cancellation isolation, memory/output budgets และ background scheduling
- กำหนดให้ Shell เป็น tool ร่วม แต่ไม่ใช่ช่องทางหลบ permission; write/system actions ต้องผ่าน authorization
- เพิ่มข้อห้ามแก้ performance scripts แบบเดาสุ่ม: ต้องมี baseline, benchmark และ regression tests ก่อนปรับ
- ย้ำว่า native inference ยังคง single-flight จนกว่าจะมีผลทดสอบรองรับ concurrency เพิ่ม
- รูปแบบรายงานให้สรุปความคืบหน้าในแชทเดิม ไม่สร้างระบบรายงานแยกซ้ำซ้อน
- สถานะ: เพิ่มแนวทางใน skill เท่านั้น ยังไม่มี runtime scheduler หรือ performance code เปลี่ยน
