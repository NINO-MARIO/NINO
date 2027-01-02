# HANDOFF — ส่งต่อให้ AI/Agent รอบถัดไป
> **MANDATORY FIRST READ:** Before following this handoff or any operational instruction, every AI/agent must read [Human Foundation & Employee Identity Policy](docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md) in full and establish its session-local employee card, Persona Profile, and Role Contract.

> **MANDATORY SECOND READ:** After the Human Foundation, every AI/agent must read [NINO Employee Operating Policy](docs/EMPLOYEE_OPERATING_POLICY.md) in full before using this handoff or performing work.

> **MANDATORY THIRD READ:** Every AI/agent must read [NINO Agent & Skill Architecture Policy](docs/AGENT_AND_SKILL_ARCHITECTURE_POLICY.md) before selecting, composing, creating, editing, or routing Skills.

> สำหรับ ChatGPT/Agent รอบใหม่: เริ่มจาก `docs/NINO_OPERATOR_START_HERE.md` ก่อน แล้วใช้ไฟล์นี้เป็นกติกาปฏิบัติการและคลังบันทึกประวัติ ไม่ต้องอ่าน log เก่าทั้งหมดทุกครั้ง

## สถานะและลำดับความสำคัญ

- สถานะ remote ปัจจุบันต้องอ่านจาก GitHub สด: `main` SHA, PR, base/head SHA, check-runs และ merge state
- `NOW.md` และ `house/CODEMAP.md` เป็นแผนที่สร้างอัตโนมัติ ใช้ค้นทางแล้วตรวจข้ออ้างสำคัญกับ source จริง
- เอกสาร collaboration plan และ operator start guide กำหนดวิธีทำงานปัจจุบัน ส่วนหัวข้อวันที่เก่าด้านล่างเป็นประวัติ ไม่ใช่คิวงานหรือสถานะสด
- เมื่อเอกสาร/แชตเก่าขัดกับ source, live GitHub state หรือผล exact-head CI ให้ตรวจหลักฐานใหม่และแก้เอกสารที่เกี่ยวข้อง ห้ามเดาสถานะ
- บรรพบุรุษทางประวัติศาสตร์ไม่ใช่เป้าหมาย rollback หรือฐานทำงาน: เก็บ immutable provenance ด้วย Git ancestry และ merge commit `f562900cbbc67c802f9220d23c72e933d97a62ba`; ห้ามแก้ย้อนหลังหรือ rewrite ancestry; งานใหม่ต้องเริ่มจาก `main` ปัจจุบันเสมอ

## Project identity and subsystem boundaries

- NINO's main app is an Android WebView application with Kotlin/Java native integration and a JavaScript UI/runtime layer; read `NOW.md` and current source for version and active capabilities.
- Reuse the existing shared GitHub tool registry in `github-agent.js`. Consumers have separate adapters and permissions: Terminal Agent's explicit read-only allowlist in `js/term.js` does not inherit write authority merely because the shared registry contains write tools.
- MiM is the user's private, user-taught knowledge system; do not describe it as an LLM, merge it with other users' data, or export its private knowledge to repository artifacts.
- House, MiM, brain registries, protocols, and tests must be described at the evidence level they prove. A registry or contract test does not establish live provider dispatch or end-to-end runtime integration.
- NINO should evolve from its own source, constraints, and evidence; external projects may inform research but are not architectural authority.

## GitHub Session Resume — กติกาสำหรับไม่ให้บริบทขาดตอน

1. อ่าน `docs/NINO_OPERATOR_START_HERE.md` ก่อน แล้วอ่านเฉพาะส่วนที่เกี่ยวข้องของ `house/CHATGPT_CONTINUITY_LOG.md` (append-only), `NOW.md`, capability map และเอกสาร subsystem ที่กำลังทำ
2. ตรวจสถานะสดจาก GitHub ทุกเซสชัน: current `main` SHA, open PRs, base/head SHA, PR state, mergeability, check-runs และ workflow runs; log/เอกสาร/แชตเก่าไม่ใช่ remote truth
3. ใช้ PR เป็นช่องทางส่งงานหลัก; เปิด PR แบบไม่ Draft เมื่อพร้อมให้ CI ตรวจ และให้ `synchronize` ตรวจทุก Head ใหม่
4. ทุกผลตรวจต้องผูกกับ exact Head SHA และ base ที่ถูกต้อง; แยก success, failure, skipped, cancelled, queued และ not-run ชัดเจน — skipped ไม่ใช่ passed
5. Merge เฉพาะเมื่อ required checks, repository rules และ owner authorization ผ่านจริง; ใช้ merge method ที่ repo/owner อนุญาต ห้าม force-push หรือ rewrite protected history
6. หลัง Merge ตรวจ merge SHA และยืนยันว่า `main` มี commit นั้น; ตรวจ post-merge workflow ที่เกี่ยวข้อง
7. Independent Review ไม่ใช่ด่านบังคับโดยปริยาย; รอเฉพาะเมื่อ ruleset/branch protection หรือ owner กำหนดจริง
8. แยกการออกแบบกับ runtime: schema, protocol, registry, UI และ unit tests ไม่ได้พิสูจน์ end-to-end behavior โดยลำพัง
9. MiM คือระบบความรู้ส่วนตัวที่ผู้ใช้สอน ไม่ใช่ LLM; ห้ามนำ private memory, conversation history, keys หรือ tokens ลง GitHub/Issue/PR/log/task envelope โดยไม่มี consent ที่ชัดเจน
10. CODEMAP, NOW และ manifests เป็น generated outputs; แก้ authoritative inputs แล้วใช้ generator ทางการ ห้ามแก้ generated outputs ด้วยมือ

อ่านกติกาฉบับเต็มที่ `docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md` (รวม Git commit object/parent/tree และ expected-SHA update), `docs/PR205_PERMANENT_IDENTITY.md`, `docs/NINO_ARCHITECTURE_INTEGRATION_MAP.md` และ `house/CAPABILITIES.md`; ก่อนแก้สกิลให้อ่าน `skills/_gates.md`, Skill.md และ notebook ของเล่มนั้น

## Router: ทำอะไร → ไปที่ไหน

| ทำอะไร | ไปที่ |
|---|---|
| เริ่มเซสชันใหม่ / ฟื้นบริบท | `docs/NINO_OPERATOR_START_HERE.md` |
| สถานะ repo ที่สร้างจากโค้ด | `NOW.md` |
| ไฟล์ไหนทำหน้าที่อะไรและลำดับโหลด | `house/CODEMAP.md` |
| ตรวจชุดใหญ่ของแอปก่อนส่งงาน runtime | `tools/verify-all.sh` |
| ด่านตรวจสถิต | `tools/check.js` |
| หลักการและเหตุผลการตัดสินใจ | `DECISIONS.md` |
| ประวัติการเปลี่ยนแปลง | `CHANGES.md` |
| ความต่อเนื่องข้ามเซสชัน | `house/CHATGPT_CONTINUITY_LOG.md` |
| งานที่เจ้าของฝากไว้ | `house/inbox.md` |
| ความสามารถและขอบเขต | `house/CAPABILITIES-LOCKED.md`, `house/CAPABILITIES.md` |
| บันทึกความพลาดและประตูป้องกัน | `tools/lessons/ledger.json` |
| สกิลและความรู้ | `skills/` |
| บทบาทของทุกไฟล์ | `tools/file-roles.json` |
| ตรวจบิลด์บนอุปกรณ์จริง | `house/DEVICE-CHECK.md` |

## เริ่มงานตามประเภทงาน

### อ่านสถานะ / สำรวจ / งานเอกสาร / PR-only

- ตรวจ remote state และอ่านเฉพาะเอกสาร/source ที่เกี่ยวข้อง
- ไม่ต้องรัน `tools/verify-all.sh` ทั้งชุดก่อนเริ่มงานอ่านอย่างเดียวหรือแก้เอกสารเท่านั้น
- รันการตรวจที่เหมาะกับ diff เช่น link/path checks, static checks หรือ CI ที่ผูกกับ PR; อย่าอ้างว่ารันทดสอบ runtime ถ้าไม่ได้รัน

### แก้โค้ดแอปหรือ runtime

- เก็บ baseline จาก focused tests และตรวจความสามารถ/consumer ที่ได้รับผลก่อนแก้; ถ้า full suite มี failure เดิม ให้บันทึกเป็น baseline ไม่ซ่อนและไม่อ้างว่าผ่าน
- ก่อนส่ง PR/ปิดงาน รัน focused regression tests และ `tools/verify-all.sh` เมื่อมี local checkout/runtime ให้ใช้; ถ้าไม่มี ให้ใช้ exact-head GitHub CI และรายงานข้อจำกัดตรงๆ
- ทุกการอัปเดตแอปต้องตรวจสองจุดถาวรด้านล่าง: ZIP-unpack admission ก่อน commit และ OTA reboot/LEVEL UP flow; ใช้ test/CI ที่เกี่ยวข้องและแยก browser evidence ออกจาก physical-device evidence
- ถ้าแก้ generator inputs, file roles, lanes หรือ manifests ให้รัน generator ที่เกี่ยวข้องตามลำดับ; ไม่ต้องสร้างทุก artifact สำหรับงานที่ไม่เกี่ยวข้อง

### ส่งมอบ ZIP / APK

- สร้าง `NINO.zip` เต็มโปรเจกต์เมื่อ task ต้องส่งมอบ ZIP/APK หรือผู้ใช้ร้องขอชัดเจน; งาน GitHub-only/PR-only ใช้ PR เป็น artifact หลัก ไม่ต้องสร้าง ZIP ซ้ำโดยไม่มีเหตุผล
- ZIP ต้องมาจาก source SHA ที่ระบุได้และรวมไฟล์ที่ต้องใช้จริง; ถ้าไม่มี local checkout หรือเครื่องมือแพ็ก/แนบไฟล์ ให้บอกข้อจำกัด ห้ามอ้างว่าสร้างหรือส่งแล้ว
- ไฟล์ workflow ใน ZIP ไม่ได้ถูก unpack ทับ `.github/workflows` อัตโนมัติ; เมื่อ workflow เปลี่ยน ให้ตรวจ canonical workflow และ mirror ใน `android/ci/` ให้ตรงกัน และรายงานหากต้องอัปโหลดด้วยมือ

## กฎถาวรสำหรับการอัปเดตแอป

ทุกครั้งที่เปลี่ยนแอป ให้ตรวจทั้งสองจุดนี้:

1. **ZIP-unpack workflow** — `.github/workflows/unpack-zip.yml` และ mirror `android/ci/unpack-zip.yml`: ZIP ต้องผ่าน `tools/ci-gate.sh` และการตรวจที่เกี่ยวข้องก่อน commit; หากเปลี่ยน workflow ให้รักษา mirror ให้ตรงกันและตรวจว่าการคืน ZIP เมื่อ gate ล้มเหลวยังทำงาน
2. **OTA reboot / LEVEL UP** — `js/ota.js` → `js/level-up.js`: ตรวจ marker `nino.ota.rebooted`, จอรีบูต, การนับ level เฉพาะ upgrade, rollback/version switch ไม่เพิ่ม level, marker เก่าไม่แสดง; browser test เดิมคือ `tools/test/level-up.test.js`. Browser test ไม่ใช่หลักฐาน physical-device

ข้อจำกัดเดิม: ZIP-unpack workflow เป็น `workflow_dispatch`; การตรวจ PR ปกติยังต้องผ่าน workflow/required checks ปัจจุบันแยกต่างหาก ห้ามถือว่า ZIP gate ใช้แทน exact-head PR admission

## ตรวจก่อนปิดงาน

1. ตรวจ diff ทั้งหมดว่ามีเฉพาะไฟล์ในขอบเขต และไม่มีบรรทัดเดิมหายโดยไม่ตั้งใจ
2. บันทึกคำสั่ง/ผลตรวจจริง พร้อม exact SHA; แยก skipped/not-run ออกจาก passed
3. เมื่อมี generated inputs เปลี่ยน ให้สร้าง NOW/CODEMAP/manifests/state ด้วย generator ที่ถูกต้อง
4. ถ้าเป็นความพลาดซ้ำ ให้เพิ่มใน `tools/lessons/ledger.json` พร้อมประตูที่เป็นไฟล์จริง
5. ตรวจว่าไม่มี private path, credential, token หรือ MiM private data ใน tracked files แล้วรายงานสิ่งที่เปลี่ยน สิ่งที่ทดสอบจริง สิ่งที่ยังไม่ทดสอบ และ next safe action

## กฎที่ห้ามหลุด

- ห้ามอิโมจิในโค้ด UI เอกสาร และคำตอบโมเดล (ยึดกติกา NINO เดิม)
- สื่อที่ทุกคนต้องใช้ทันทีอยู่ `assets/<id>/`; สื่อหนักเสริมอยู่ `packs/<id>/` และใช้ `tools/make-packs.py`
- เครือข่ายทุกจุดผ่าน `ninoGuard.fetch` ตามสัญญาปัจจุบัน; API ล้มต้องมีข้อความและทางไปต่อ
- ไฟล์ที่ติดป้าย `[ล็อก]` ใน NOW.md แก้ได้เฉพาะตาม owner confirmation gate
- ชื่อแอป NINO · รีโป NINO · ZIP NINO.zip (ไม่ใช้ชื่อเก่าที่กำกวม)
- ก่อนแก้การวาดข้อความ (`js/ui-render.js`, `js/roleplay.js`, `js/hud-card.js`, `js/chat-card.js`) ให้รัน regression ทั้งโหมดโค้ดและโรลเพลย์
- การ์ดแชทต้องไม่ขึ้นในโหมดโรลเพลย์ และต้องขึ้นเฉพาะข้อความที่เข้าเงื่อนไขจาก data จริง
- ฟีเจอร์ที่ส่งข้อมูลเพิ่มเข้าพรอมป์ต้องมีสวิตช์เปิด/ปิด; ตอนปิดต้องไม่ส่งข้อมูลเพิ่ม
- ห้ามแทรกโค้ดหลัง semicolon ใน expression โดยไม่ตรวจผลจริง
- ก่อนเริ่มงานค้าง ให้ตรวจ `house/inbox.md`, open PRs และ live GitHub state; หัวข้อประวัติด้านล่างไม่ใช่คิวงานปัจจุบัน

## Historical session log (archive)

หัวข้อวันที่ทั้งหมดตั้งแต่ด้านล่างเป็นบันทึกประวัติของแต่ละรอบ รวมถึงรายการที่เคยระบุว่า “งานค้าง” และผล CI ณ เวลานั้น ไม่ใช่สถานะปัจจุบันหรือคำสั่งให้ทำต่อโดยอัตโนมัติ ต้องตรวจ GitHub/issue/PR และ source ปัจจุบันก่อนนำกลับมาเป็นงาน


## รอบ 2026-12-12: LLM ในแอปและมิ้ม (PR #51–#69, รวมเข้า main แล้ว)
- รวมแล้ว: แคตตาล็อกโมเดลในเครื่อง (#51), เวิร์กโฟลว์ปล่อยโมเดลเป็น Release (#52), หลายโมเดลใน NinoLlm และหมวดโมเดลในเครื่องในชีตโมเดลข้าง RRF (#53, #54), กันเครื่องค้างเช็ก RAM ทั้งเว็บและ Kotlin (#55, #58), เอเจนต์ออฟไลน์และออนไลน์ (#56, #57, #59), สมองและด่านตรวจคำตอบ (#60, #61), หมวดสมองในชีตโมเดล (#62), สถิติความเร็ว (#63, #64), แก้ lint (#65), ค่าเริ่มต้น Qwen3-0.6B และ 100dvh (#66), wllama ในรีโปและออฟไลน์อัตโนมัติ (#67), ส่งออกความจำผ่าน saveFile (#68), น้ำหนักมิ้มโหลดตอนเปิดมิ้ม (#69)
- ยืนยันแล้วในเซสชัน: `ci-gate.sh` EXIT=0 และ `test-zip.sh` ผ่านทุกขั้นบนซิปจาก commit ของแต่ละ PR; เทสต์เบราว์เซอร์ที่เกี่ยวข้องทั้งหมดผ่าน; mim tests 43 ไฟล์ exit 0
- ยังไม่ได้ยืนยัน: บนมือถือจริง, การคอมไพล์ Kotlin (ต้องดู CI ของ android หลังรวมเข้า main), สถานะ DuckDuckGo panel (js/duck-panel.js อยู่บน main แต่ PR #47 ปิดไปแล้ว)
- งานค้างตามลำดับ:
  1. ทดสอบบนมือถือจริง: โหลดโมเดลในเครื่อง, หมวดสมอง, ข้อมูลออนไลน์, นำเข้าเอกสาร, ส่งออกความจำ, มิ้มตอบครั้งแรกหลังเปิด, โหมดออฟไลน์
  2. เฟส 1: การจัดรูปแบบบทสนทนาตามเทมเพลตของโมเดลอยู่ในไลบรารี native ที่ไม่อยู่ในรีโป และความหมายของค่า stats ที่แอปส่งกลับยังไม่กำหนด
  3. เฟส 3 ยังไม่ตัดสินใจ: ตัวค้นโมเดลมีอยู่แล้วใน js/llm-providers.js (discoverModelsUI) ส่วน cloud.js ใน zip ต้องใช้เซิร์ฟเวอร์ ADTRA จึงพอร์ตตรงๆ ไม่ได้
  4. service worker ยังไม่แคช wasm ของ wllama (8.8 MB) และน้ำหนักมิ้ม จึงใช้ออฟไลน์ได้หลังเคยโหลดแล้วเท่านั้น
  5. index.html ของ GitHub Pages ยังโหลด Tailwind จาก CDN (ตั้งใจ) แอปที่ CI สร้างใช้ tailwind.css ที่สร้างตอนบิลด์
  6. สิทธิ์ WebView (onPermissionRequest) คงการปฏิเสธไว้โดยตั้งใจ เพราะไม่มีฟีเจอร์ใดใช้กล้องหรือไมค์
  7. PR #53 ชื่อยังเขียน "ยังไม่รวม" ทั้งที่รวมแล้ว (แก้ไม่ได้จากเซสชัน)
  8. สาขาที่รวมแล้วยังค้างบนรีโมต เช่น feat/audit-*, fix/memory-export-native-save, feat/mim-lazy-weights และสาขาเก่า feat/research-bigtf, feat/research-bigtf-main, feat/house-claude, feat/duck-panel, feat/mim-brain-integration, feat/adtra-phone ลบได้ด้วยตนเองหลังตรวจ (เซสชันไม่มีสิทธิ์ลบ)

## รอบ 2026-11-25: ปิดบันทึก L3 และ L4 ด้วยประตูจริง
- L3 (อักขระแปลกปลอมในค่า JSON): ประตู tools/lessons/lint-thai-json.js ตรวจ JSON ทุกไฟล์ ตอนเพิ่มประตูจับได้ 4 ตำแหน่ง (ชื่อจีนในวงเล็บของ Outlaw Immortals ใน tools/file-roles.json) แก้แล้ว ตอนนี้ 0
- L4 (URL ผู้ให้บริการจากความจำ): ประตู tools/lessons/lint-provider-source.js ตอนเพิ่มประตูจับได้ 19 จุด (รวมไฟล์เทสต์ ซึ่งถูกข้ามแล้ว เพราะ tools/test/ ล็อก และเป็นข้อมูลตัวอย่าง)
  - เทียบกับเอกสารทางการแล้ว: DeepSeek, Gemini (OpenAI-compat และ generateContent), Claude, Ollama Cloud (/v1) ตรงกับเอกสาร ติดป้าย "แหล่ง:" แล้ว
  - ยังไม่ได้ตรวจ: DashScope (เอกสารระบุว่า dashscope-intl เป็นโดเมนเดิม และให้ใช้โดเมนแบบ workspace ยังไม่ได้เปลี่ยนเพราะเป็นการเปลี่ยนพฤติกรรม ต้องให้เจ้าของตัดสิน), 9arm (ไม่พบเอกสาร), Pollinations เส้นทาง /openai, และ header การส่งคีย์ของ Gemini generateContent
- ทั้งสองประตูต่อเข้า tools/ci-gate.sh แล้ว และ check-ledger ปิดหมดทั้ง 6 รายการ
- ยังไม่ได้ทำ: ชื่อโมเดลในโค้ด (เช่น gemini-2.5-pro, qwen3.8-27b-fp8) ยังไม่อยู่ในประตูนี้และยังไม่ได้เทียบ
- ยังไม่ได้ทดสอบบนมือถือจริง หรือคอมไพล์ APK (ไม่มี Android SDK ในเครื่องนี้)

## ข้อสังเกต (รอบ 2026-11-26): ไลบรารี native ที่ส่งไปแล้วมีเส้นทาง build ของเครื่องนักพัฒนา
- android/app/src/main/jniLibs/arm64-v8a/libadtra_inference.so (llama.cpp commit 44c51e52, JNI ของ com.avendrasolviera.adtraphone.NativeLlama) มีเส้นทางบนเครื่องผู้พัฒนา (<เครื่องผู้พัฒนา>/mysite-adtra-native/.runtime/...) ฝังอยู่ 130 รายการ
- rea audit-release-exposure ไม่รายงานจุดนี้ เพราะ credential check ของ rea ไม่สแกนข้อความในไบนารี ตรวจด้วย strings เอง
- ผลอื่นที่ตรวจแล้ว: ไม่มี socket หรือ connect ใน import, ไม่มี URL ที่ฝังในโค้ด (มีเพียงลิงก์ใน comment), ไม่พบคีย์ที่รู้จักทั่วไป
- ยังไม่มีสคริปต์ build ของไลบรารีนี้ในรีโป
- มติ: ยังไม่แก้ไบนารีที่ส่งไปแล้ว รอเจ้าของหาสคริปต์ build แล้ว build ใหม่พร้อม prefix-map (เช่น -fdebug-prefix-map) จากนั้น audit ซ้ำ
- ยังไม่เพิ่มประตูสำหรับ jniLibs เพราะเป็นความพลาดครั้งแรก (ตามกฎ "ประตูใหม่เมื่อความพลาดเดิมเกิดซ้ำ")

## มิ้ม: Local AI ผสานในแอป (รอบ 2026-11-17)
- ป็อปอัพ "มิ้ม" เป็นปุ่มที่สามข้าง Code และ Roleplay (#mode-mim ใน index.html, ผูกคลิกใน app.js) ไม่เปลี่ยนโหมดของตัวละคร
- โค้ดอยู่ที่ mim/ (engine/ 17 ไฟล์จากโปรเจกต์ NINO Local AI, mim.js, mim.css, nadia.js, tests/) ค่าเริ่มต้นออฟไลน์ ไม่มีโมเดลภาษาในเครื่อง
- พี่นาเดียร์ (mim/nadia.js) คือโหมดออนไลน์ของมิ้ม เปิดด้วยปุ่มนาเดียร์และยืนยันเอง ใช้ฟังก์ชัน geminiGenerate ของแอปเท่านั้น คำตอบต้องจำเองก่อนเข้าคลังออฟไลน์
- คู่มือพนักงานพร้อมดาวกำกับเรื่องสำคัญอยู่ที่ mim/MANUAL_TH.md อ่านก่อนแก้ mim/ ทุกครั้ง (ดาว ★3 และ ★14 ถึง ★16 เป็นกติกาเรื่องเครือข่ายและ CI)
- ทดสอบ: engine-tests (53 เคส), nadia-test (12 เคส, node), mim-popup (35 รายการในเบราว์เซอร์) รวมอยู่ใน verify-all แล้ว และ unpack-zip.yml ตรวจสองชุดแรกก่อน commit
- android/ci/*.yml และ unpack-zip.yml ต้องอัปโหลดเองไปที่ .github/workflows เพราะ unpack ข้ามโฟลเดอร์ .github
- คีย์ localStorage ของความรู้คงชื่อ nino_local_ai_* ห้ามเปลี่ยน คีย์ของนาเดียร์คือ nino_mim_nadia_v1
- service-worker.js ได้รับอนุมัติให้แก้แล้ว: เพิ่ม ./mim/mim.css เข้า BASE_ASSETS สคริปต์ของมิ้มถูกแคชอัตโนมัติจาก index.html ยังไม่ได้ทดสอบออฟไลน์บนเครื่องจริง

## มิ้ม รอบเรียนรู้ (2026-11-17 ช่วงค่ำ)
- ช่องสอนคำถาม/คำตอบ: ปุ่มคำถาม -> คำตอบ (ใส่ | ให้เอง) -> ส่ง ข้อความก่อน | เป็นสีชมพู ข้อความหลังเป็นสีทอง (mim/mim.js: onQaButton, renderMirror)
- ปุ่ม "ผิด ช่วยแก้" ใต้คำตอบออฟไลน์ เปิดช่องสอนพร้อมคำถามเดิม
- สอนครั้งเดียวขยายรูปคำถามได้สูงสุด 4 รูป (mim/engine/39-learn.js) ไม่เขียนทับความรู้เดิม
- ผู้เรียบเรียง (mim/engine/47-compose.js) สร้างประโยคใหม่จากคำตอบที่มีหัวเรื่องเดียวกัน ติดป้ายทดลอง ใช้เมื่อไม่มีคำตอบเดิมและไม่มีคำที่ไม่รู้จักเป็นเนื้อหา
- กฎการไม่เดาเพิ่ม: คำที่ไม่รู้จักเป็นเนื้อหาจะปิดการตอบจากการจับคู่คล้าย การกระตุ้น และการคิดต่อเส้นทาง ยกเว้นการพิมพ์ผิดหนึ่งตัวอักษร (hard, typoOnly ใน 37-thinker.js)
- ชุดความรู้เริ่มต้น mim/data/pack-th.js (48 รายการที่เพิ่มในเครื่อง) เติมเฉพาะคำถามที่ยังไม่มี
- ชื่อที่แสดงเป็นมิ้มทุกที่ที่พูดถึงตัวเอง (displayName) โดยไม่แก้ข้อมูลที่เก็บ
- ทดสอบ: learn-test (12), nadia-test (12), engine-tests (53), mim-popup (44) รวมอยู่ใน verify-all
- ทดลองคุย: `node mim/tests/chat-session.js` ใช้อ่านด้วยตาเท่านั้น
- ยังไม่ได้ทำ: ฐานข้อมูลขนาดใหญ่ (IndexedDB) ตอนนี้ยังจำกัดตามพื้นที่ localStorage ความรู้เริ่มต้นมีแค่ 48 รายการ และคำถามที่คำศัพท์ไม่ตรงมักตอบได้ไม่ดี (เช่น "แมวเป็นยังไง" จับคู่ได้เพียง 38%)

## มิ้ม รอบวัดการค้นคำตอบ (2026-11-18)

- เพิ่ม mim/tests/eval-retrieval.js: ชุดวัด DEV (ใช้ปรับจูนได้) และ HELD (ห้ามใช้ปรับจูน) พร้อม NEG (คำถามที่ไม่มีคำตอบ) รัน `node mim/tests/eval-retrieval.js` รายงานตัวเลข, `--pipe` ดูท่อจริงที่ไม่ถูก, `--gate` เป็นเกณฑ์กันตอบผิดเพิ่ม (อยู่ใน verify-all)
- แก้ที่ทำแล้ววัดผลได้: (1) กฎเจตนาชื่อ ผูกกับการถามชื่อผู้ช่วยเท่านั้น ไม่จับ "ชื่ออะไร" กลางประโยคความรู้ (2) เพิ่มคำลงท้ายล้วนเข้า SOFT_WORDS (3) กำกวมไม่ตอบ ambiguousMargin 0.1 ในการกระตุ้นความหมาย
- ผล: ตอบผิดของ DEV จาก 2 เหลือ 0, HELD จาก 3 เหลือ 2, NEG ไม่มีคำตอบเกิดขึ้นเพิ่ม
- ยังเปิดอยู่: เส้นทางความหมาย (_compose) ตอบผิดด้วยความมั่นใจสูง (เช่น "สงกรานต์คือวันไหนของปี" ได้ "วันแม่แห่งชาติ") เกณฑ์ pathConfidence ไม่ช่วย ต้องออกแบบใหม่ ไม่ใช่ปรับตัวเลข
- ยังเปิดอยู่: ท่อจริงตอบได้น้อยมาก (~50%) เพราะกฎไม่เดาปฏิเสธคำที่ไม่รู้จัก เช่น "คน" แทน "มนุษย์" ตั้งใจไม่ผ่อน ต้องสอนหรือเพิ่มคำพ้องอย่างมีหลักฐาน
- การค้นด้วย IDF ไม่ช่วยในชุดนี้ จึงไม่รวม
- รอบต่อมา: เส้นทางความหมายต้องมีคำเฉพาะของคำถาม (อยู่ในความรู้ไม่เกิน 2 รายการ) อย่างน้อยหนึ่งคำ ผลตอบผิด DEV = 0, HELD = 1 (ข้อ "สงกรานต์คือวันไหนของปี" ได้ "หนึ่งปีมี 12 เดือน" ยังไม่แก้) เกณฑ์ --gate ตั้งเพดาน HELD ไว้ที่ 1 และ DEV ที่ 0
- ข้อที่รู้แล้วยังไม่แก้ (รายงานใน KNOWN ของ eval-retrieval.js): "ดาวไหนมีวงแหวน" ได้คำตอบเรื่องดวงอาทิตย์ ทั้งที่ควรตอบว่าไม่รู้ ทางแก้ที่ลองแล้วไม่ผ่านการทดสอบเดิม: ต้องมีคำเฉพาะทุกคำ (ทำให้ engine-tests "แมว หมา" ไม่ผ่าน)
- เลือกไม่ทำ: ปรับ pathConfidence ไม่มีผล
- pack-th เป็นเวอร์ชัน 2: เพิ่มข้อเท็จจริงทั่วไป 10 รายการ (ทวีป มหาสมุทร ดาวเสาร์ แสงจากดวงอาทิตย์ ความเร็วแสง ฯลฯ) ผู้ใช้เดิมจะได้รายการใหม่เฉพาะที่ยังไม่มีในคลัง

## มิ้ม รอบคุยจริง (2026-11-18 เช้า)

- ทดลองคุยหลายเรื่องด้วย probe (ไม่อยู่ในรีโป) แล้วแก้ที่พบ:
  - "ความรักคืออะไร" เคยได้นิยามของมิ้ม: ต้นเหตุคือคำว่า "รัก" ถูกนับเป็นพิมพ์ผิด และการจับคู่ถูกทำให้ตรงจากคำถามทั่วไปอย่าง "คืออะไร" แก้แล้ว (ตัดวลีถามทั่วไปออกก่อนดูแกนคำถาม และใช้ bigram ของตัวอักษรที่เขียนจริง ไม่ใช่ค่าเสียงแบบ romanize)
  - "มิ้มชอบอะไร" เคยได้นิยามของมิ้ม: แก้แล้ว ตอนนี้ตอบจากกฎเจตนาตัวมิ้มเอง
- กฎเจตนา (32-intent.js): ทุกกฎมีคำตอบหลายแบบ เลือกตามข้อความและรอบการคุย, เพิ่มกฎเกี่ยวกับตัวมิ้ม (อายุ ความชอบ ความสามารถ), เวลาและวันที่จากนาฬิกาเครื่อง (รูปแบบไทย พ.ศ.), อารมณ์ (เศร้า มีสายด่วน 1323 / เหนื่อย / ดีใจ)
- ท้องฟ้าไม่ถูกจับเป็นความเศร้า (เคยจับจาก "ท้อ" แก้เป็น "ท้อแท้"/"ท้อใจ")
- ตรวจ: mim/tests/chat-behavior-test.js (8 ข้อ) อยู่ใน verify-all ยังไม่อยู่ใน unpack gate (ต้องแก้ .github ทั้งคู่ถ้าจะเพิ่ม)
- ยังเปิดอยู่: "ความรักคืออะไร" ยังได้ "โอ๊ยย เขินค่ะ" จากคำตอบเดิมของ seed ("รักนะ") เพราะ "รัก" เป็นคำเดียวที่ร่วมกัน ลองเพิ่มเกณฑ์ cover แล้วไม่เปลี่ยนผล จึงไม่รวม ต้องแก้ที่คำตอบของ seed หรือออกแบบการแยกความหมาย
- ยังเปิดอยู่: "กาแฟที่ไม่ใส่นมเรียกว่าอะไร" ไม่ตอบแม้สอนว่า "กาแฟดำ" เพราะไม่มีคำพ้องเชื่อมกัน ตั้งใจไม่ให้เดา

## มิ้ม คำพ้อง (2026-11-18 เช้า ต่อ)

- เพิ่ม mim/data/aliases-th.js (8 คู่ที่ตรวจแล้ว เช่น ดอย→ภูเขา, เมืองไทย→ประเทศไทย, จาวาสคริปต์→JavaScript) และ mim/engine/34-aliases.js
- ใช้ตรงจุดเข้า think() และ RetrievalNode.match เท่านั้น ไม่เปลี่ยนคำตอบที่แสดง
- ผล eval: ชั้นค้นของ HELD ถูกเพิ่มจาก 20 เป็น 21 ท่อจริง DEV จาก 16 เป็น 17 ไม่มีคำตอบผิดเพิ่ม (ระวัง: HELD ถูกดูผลแล้วก่อนหน้านี้ การเพิ่มคู่คำพ้องอิงความรู้ทั่วไป ไม่ได้มาจากข้อในชุด HELD โดยตรง)
- เทสต์: chat-behavior-test เพิ่มเป็น 10 ข้อ
- ยังเปิดอยู่: "ความรักคืออะไร" ยังได้คำตอบจาก seed "รักนะ"
- แก้ flake ใน site168-copy.test.js ขั้น 4b: probe อ่านหน้าทันทีหลังหน้าโหลด รูปยังไม่โหลดเสร็จ (imgOk เป็น false) ตอนนี้รอให้รูปโหลดเสร็จก่อน ก่อนแก้ล้มประมาณ 1 ใน 3 ครั้ง หลังแก้ 8/8 ผ่าน

## มิ้ม รอบคุยทดสอบครั้งที่สาม (2026-11-18 สาย)

ทดลองคุยด้วย mim/probe ในสแครตช์ (ไม่อยู่ในรีโป) แล้วแก้ที่พบ:
- ฮ่าๆ / 555 / เอ๋ เคยตอบว่า "ยังไม่มีความรู้": เพิ่มกฎ laugh และ interject (จับเฉพาะข้อความเสียงล้วน)
- เบื่อ / กลัว-กังวล เคยตอบว่า "ยังไม่รู้": เพิ่ม feel_bored และ feel_worried ตัด "ตื่นเต้น" ออกจากกฎดีใจ
- "เธอเป็นคนจริงไหม" เคยตอบว่า "ยังไม่รู้": เพิ่ม self_human ตอบว่าเป็นโปรแกรม
- "แล้วอันนั้นมีรสชาติยังไง" หลังถามเรื่องไก่ย่าง เคยตอบว่า "ยังไม่มีความรู้": ตอนนี้ถามกลับว่าหมายถึงเรื่องไหน (ไม่ตอบด้วยเรื่องเดิม เพราะจะผิดได้)
- "ปีหนึ่งมีกี่เดือนเอ่ย" เคยไม่ตอบ: เพิ่ม "เอ่ย" เป็นคำลงท้าย
- เทสต์ chat-behavior-test เพิ่มเป็น 14 ข้อ eval ไม่เปลี่ยน (ผิด 0 ทั้ง DEV และ NEG)

ยังเปิดอยู่ (งานต่อไปที่ต้องออกแบบ):
- บริบทต่อเนื่อง: ยังไม่มีการเก็บหัวข้อหลายรอบ การอ้างถึง "อันนั้น" ได้แค่ถามกลับ ต้องมีการระบุหัวข้อของคำถามก่อนหน้าอย่างเป็นระบบก่อนจึงจะตอบต่อได้จริง
- คำถามทั่วไปที่ต้องคำแนะนำ (นอนหลับ เรียนภาษาอังกฤษ) ยังไม่มีคำตอบในคลัง จึงขอให้สอน ซึ่งตรงกับกฎไม่เดา
- การถามเรื่องที่ไม่รู้ที่ตอบได้ด้วยความรู้ทั่วไป (ดาวศุกร์มีดวงจันทร์ไหม) ยังขอให้สอน ซึ่งตั้งใจไว้ แต่หมายความว่าคลังยังเล็กมาก
- ความรักคืออะไร ยังได้คำตอบจาก seed "รักนะ" (ยังไม่แก้)

## มิ้ม ความต่อเนื่องของหัวข้อ (2026-11-18 ช่วงสาย)

- เพิ่มความจำหัวข้อ: context.topic = คำเนื้อหาที่เจอน้อยที่สุดของคำตอบล่าสุด (37-thinker.js: _topicOf)
- คำถามที่ชี้กลับ ("อันนั้นมีรสชาติยังไง") ที่ไม่ได้ตอบด้วยตัวเชื่อมบริบทเดิม จะลองค้นโดยเติมหัวข้อ รับเฉพาะคำตอบที่รายการของมันมีหัวข้อนั้น ไม่งั้นบอกว่ายังไม่มีข้อมูลเรื่องนั้น
- ป้องกันคำตอบผิดแบบเดิม: "แล้วอันนั้นมีรสชาติยังไง" เคยได้ "ต้มยำมีรสชาติ" (คำซ้ำคือ "รสชาติ")
- chat-behavior-test: 15 ข้อ รวมการสอนเรื่องใหม่ตามด้วยการถามต่อด้วยคำชี้กลับ
- flake 168ro ขั้น 4b แก้จริงแล้ว: สาเหตุคือการรีโหลดครั้งแรกหลัง service worker คุมหน้า (js/boot.js) ทำลายหน้าที่เปิดสำเนาไว้ ทดสอบตั้งค่า nino-sw-reload-ts ให้ตัวจัดการข้ามการรีโหลด ผ่าน 10/10 หลังแก้ (ก่อนแก้ล้มประมาณ 1 ใน 3)
- ยังไม่ได้ทำ: "เส้นทางเลือก" (แสดงคำตอบรองให้เลือกเมื่อไม่แน่ใจ) ยังเป็นคำตอบเดียว ควรทำต่อในรอบถัดไป

## มิ้ม เส้นทางเลือกและการกันตอบจากคำทั่วไป (2026-11-18 ช่วงเที่ยง)

สิ่งที่ทำ:
- เส้นทางเลือก (37-thinker): altsFrom แนบความรู้รองลงมาเมื่อคำตอบยังไม่ชัด (fuzzy ต่ำกว่า 0.9, activation ต่ำกว่า 0.9, composed) และให้เลือกข้อเมื่อกำกวมโดยทุกคำในคำถามรู้จักแล้ว ทางเลือกต้องมี cover≥0.5, qcov≥0.6, มีคำเฉพาะ (df≤4) ร่วม
- คำทั่วไปเพิ่มใน SOFT_WORDS (ทั้งหมด เท่าไหร่ ชื่อ อะไร เอา ใส่ เยอะ นับ คำ ว่า ใด ไว้ กี่ บ้าง มั้ย เอง ยังไง อย่างไร) และเพิ่มคำพจนานุกรม (หมายถึง ย่อมาจาก อุณหภูมิ สังเคราะห์ ละลาย เดือด เริ่ม ใบ ห้อง ดวง) ใน 35-lexicon
- เลิกใช้ผู้เรียบเรียง (47-compose) ในลำดับการตอบ เพราะให้ประโยคผิดเรื่อง
- ปิดช่องโหว่เส้นทางความหมาย: ไม่มีคำเฉพาะเลย = ไม่ตอบจากเส้นทาง, คำเฉพาะทุกคำของคำถามต้องถูกอธิบาย, ห้ามตัวเลขเป็นจุดผ่าน
- activation ต้องมีคำเฉพาะร่วม (top.rare) และ qcov≥0.6

ผลวัด (eval-retrieval --gate ผ่าน):
- DEV ท่อจริง ถูก 17→24 จาก 31, ผิด 0
- HELD ท่อจริง ถูก 13→20 จาก 28, ผิด 1→0
- NEG ตอบผิด 0 (ไม่เปลี่ยน)
- เส้นทางเลือก: กู้คำตอบที่ถูกได้ DEV 1 ข้อ, HELD 0 ข้อ ยังน้อยมาก (คำตอบที่ยังพลาดส่วนใหญ่ไม่มีความรู้รองรับ) และแนบให้คำตอบที่ถูกบ้างเล็กน้อย (DEV 3/24, HELD 2/20)
- ที่รู้แล้ว "ดาวไหนมีวงแหวน" ตอนนี้ขอให้สอน (ไม่ตอบดวงอาทิตย์แล้ว)
- engine-tests 53/53, nadia 12/12, learn 12/12, chat-behavior 20/20

ข้อควรระวัง: ตัวเลข DEV ถูกใช้ปรับจูนแล้ว (ชุดคำพ้องและคำทั่วไปบางส่วนมาจากรายการที่เห็นตอน DEV ไม่ใช่ HELD) ตัวเลข HELD ใกล้ความจริงกว่า

ยังไม่ได้ทำ: เรียนรู้จากการเลือกเส้นทางของผู้ใช้, คำถามที่ไม่มีคำในความรู้เลย (เช่น "ภูเขาในญี่ปุ่น") ยังขอให้สอนเสมอ

## มิ้ม เรียนเองจากข้อความที่อ่าน (2026-11-18 ช่วงบ่าย)

สิ่งที่ทำ:
- 48-selfstudy.js (NINO.SelfStudy): แยกประโยค ดึงนิยาม "X คือ/หมายถึง/เป็น" -> "X คืออะไร" และ "X ใช้ ..." -> "X ใช้ทำอะไร" แล้วตรวจกลับด้วยคำถามรูปอื่น (paraphrase) ต้องได้ประโยคเดิม จึงเก็บ ไม่เขียนทับความรู้เดิม
- store.notes (เก็บในคีย์ MIND เดิม จำกัด 50 ข้อความ 6000 ตัวอักษร) เก็บข้อความที่อ่าน
- คำสั่ง "อ่าน <ข้อความ>" หรือ "เรียนเอง <ข้อความ>" (50-chat) เรียนแล้วสรุปให้ผู้ใช้
- ระหว่างตอบ: ถ้ามีคำไม่รู้จักและบันทึกมีนิยามที่ตรวจผ่าน จะเรียนแล้วตอบใหม่ (ไม่เรียนซ้อน ใช้ธง _learning)
- ตอนอ่าน: คำที่เคยถามแล้วไม่รู้ (gaps) ที่ข้อความนี้อธิบายไว้จะถูกเรียนทันที
- แก้จากการวัด: คำไม่รู้จักที่เป็นส่วนของคำที่รู้จักนับว่ารู้จัก (_containing), qcov ไม่นับคำทั่วไป, การจับคู่คล้ายต้องมีคำเฉพาะเป็นคำเต็ม, "อธิบาย" เข้าพจนานุกรม, ลงทะเบียนชื่อเรื่องเป็นคำใน lexicon

ผลวัด (selfstudy-test.js; ก่อนอ่านตอบได้ 0 ทุกชุด):
- ชุดแรก (10 ข้อ ใช้คำต่างจากข้อความ) หลังอ่านตอบได้ 9 ข้อ. ข้อที่พลาด: "แมงกะพรุนอาศัยอยู่ที่ไหน" เพราะ "อาศัย" เป็นคำทั่วไปที่ยังไม่รู้จัก (ตั้งใจไม่เพิ่มเพื่อให้ผ่านชุดนี้)
  - ชุดนี้ถูกดูระหว่างปรับจูนแล้ว ตัวเลขจึงสูงกว่าความจริง
- ชุดที่สอง (6 ข้อ เขียนก่อนรันครั้งแรก) หลังอ่านตอบได้ 5 ข้อ. ข้อที่พลาด: "มะม่วงน้ำดอกไม้มีรสยังไง" เพราะ "รส" ยังไม่รู้จัก
- eval-retrieval --gate ผ่าน: DEV ท่อจริง 28/31 ผิด 0, HELD ท่อจริง 21/28 ผิด 0, NEG ตอบผิด 0
- engine-tests 53/53, nadia 12/12, learn 12/12, chat-behavior 20/20

ข้อจำกัดที่ต้องรู้: มิ้มเรียนได้เฉพาะสิ่งที่อยู่ในข้อความที่ได้อ่าน (ผู้ใช้วางให้) ไม่มีแหล่งข้อมูลภายนอก ถ้าอยากให้เรียนได้เองโดยไม่มีข้อความ ต้องมีแหล่งข้อมูลที่เชื่อถือได้ (เครือข่าย/ไฟล์ความรู้) ซึ่งต้องให้เจ้าของตัดสินตามกฎ ★3

ยังไม่ได้ทำ: เรียนจากคำตอบของตัวเองเพื่อสร้างคำถามเพิ่ม (สอนตัวเองแบบขยายความรู้ที่มีอยู่), แนะนำคำสั่ง "อ่าน" ในหน้าต้อนรับของ UI

## มิ้ม แหล่งข้อมูลที่ติดตั้งได้ (2026-11-18 ช่วงบ่ายถึงเย็น)

สิ่งที่ทำ:
- data/sources-th.js (window.NINO_SOURCES): ทะเบียนแหล่ง มี id, title, url, retrieved, trust (high/medium/low), method, lines
  - แหล่งจริงที่มี: thaipbs-durian (ทุเรียน, ไทยพีบีเอส, https://www.thaipbs.or.th/TheVisualDurian) trust=medium เพราะข้อความได้มาจากผู้ช่วยสรุปหน้าเว็บ ไม่ได้เทียบทุกคำ
  - แหล่ง prd.go.th (ผลไม้ไทย, มังคุด) เปิดไม่ได้ระหว่างดึงข้อมูล จึงยังไม่ได้ใส่
- 49-sources.js (NINO.Sources): load (เรียนนิยามพร้อมที่มา + ตรวจกลับ), loadAll, unload, openBook (อ่านจากแหล่ง), describe (ชื่อแหล่งต่อท้ายคำตอบ), listing, search, trustLabel
- 20-store.js: entry มี src/trust (normEntry เก็บฟิลด์เหล่านี้), teach(q,a,meta), forgetSource(id), store.sources (สถานะการติดตั้ง, เก็บในคีย์ MIND)
- 48-selfstudy.js: validSubject ไม่รับประโยคที่ขึ้นต้นด้วยคำเชื่อม มีตัวเลข มีเครื่องหมายคำพูด หรือมี "ถูก" และใช้ registerWord เมื่อเรียนชื่อใหม่
- 37-thinker.js: ก่อนถึงขั้น "เลือกข้อ" จะลองอ่านจากแหล่งที่ติดตั้ง (openBook) ถ้าตรงจะตอบพร้อมชื่อแหล่ง
- 50-chat.js: คำสั่ง แหล่ง / โหลดแหล่ง [id] / ลบแหล่ง <id> / ค้นแหล่ง <คำ> และต่อท้ายชื่อแหล่งทุกคำตอบที่มาจากแหล่ง
- index.html: โหลด data/sources-th.js และ engine/49-sources.js
- เทสต์ใหม่ mim/tests/sources-test.js (10 ข้อ) เพิ่มในขั้นตอนของ verify-all แล้ว

ผลวัด:
- sources-test 10/10, selfstudy-test 7/7 (ชุดแรก 9/10, ชุดที่สอง 5/6), engine-tests 53/53, nadia 12/12, learn 12/12, chat-behavior 20/20
- eval-retrieval --gate ผ่าน (DEV 28/31 ผิด 0, HELD 21/28 ผิด 0, NEG 0)

ข้อจำกัด:
- แหล่งจริงมีเพียงหนึ่งแหล่ง และไม่มีประโยครูปนิยามเลย จึงเรียนนิยามจากมันไม่ได้ ใช้ได้เฉพาะแบบอ่านจากแหล่ง
- การอ่านจากแหล่งเป็นการจับคู่คำ ไม่ได้เข้าใจความหมาย คำตอบจึงเป็นประโยคในแหล่งทั้งประโยคและอาจไม่ตรงคำถามทุกประการ
- ยังไม่มี GitHub account เชื่อมกับแชต จึงทำขั้น unpack บน GitHub ไม่ได้จากที่นี่

ยังไม่ได้ทำ: แหล่งที่มีนิยามจริง (ไฟล์สารานุกรม), การยืนยันระดับ high จากต้นฉบับ, การจัดอันดับเมื่อหลายแหล่งตอบต่างกัน

## ระบบที่เพิ่มใน Gen 2 (ไฟล์ -> หน้าที่)
- js/auto-route.js โหมดงานอัตโนมัติ: n=แก้แอป c=คุย l=คุย Local AI fs=Workshop (ไม่มีปุ่มโฟกัสแล้ว)
- js/workshop.js สวิตช์ Workshop (Files/Preview) · พรอมต์ส่วน FS (write_file ฯลฯ) ใส่เฉพาะเมื่อเปิด Workshop
- js/web-search.js ค้นเว็บ เปิด/ปิดที่ปุ่ม "เว็บ" ข้างช่องพิมพ์และในห้องเรียน (ค่าเริ่มต้นเปิด) · Google มาก่อน: Gemini grounding (ใช้คีย์ Gemini ที่มี) + Programmable Search API (ปุ่ม G ใส่ cx/key) · Wikipedia/DuckDuckGo/Stack Overflow เป็นตัวเสริม · เบราว์เซอร์ Google แบบไอเฟรม 2 โหมดสลับได้ที่ปุ่ม G บนแถบเลื่อน: (1) igu=1 ย้ายมาจาก google.html ของผู้ใช้ (2) Programmable Search ทางการ cse.google.com?cx=... (ต้องใส่ cx) เก็บไว้ครบ ห้ามตัดโดยผู้ใช้ไม่สั่ง · รายละเอียด igu: https://www.google.com/search?igu=1 + แถบที่อยู่ ไป/ปิด; igu=1 เป็นทางลัดไม่เป็นทางการ Google ปิดได้ทุกเมื่อ จึงมีปุ่มเปิดนอกแอปและปุ่มให้ NINO ค้นผ่าน Gemini; เนื้อหาในกรอบอ่านไม่ได้ ข้ามต้นทาง) · เครื่องมือ web_search · เทสต์ tools/test/research.test.js
- js/research.js ห้องวิจัย: ทุกข้อในสกิลร่างต้องมี quote คัดตรงตัวจากแหล่งที่ค้นมาและตรวจในโค้ด ข้อไม่มีหลักฐานถูกตัด ถ้าเหลือน้อยกว่า 2 ข้อไม่บันทึกเลย (ยืนยันได้แค่ว่าสืบกลับถึงแหล่งที่ดึงมา ไม่ได้ยืนยันว่าแหล่งนั้นถูกต้อง)
- js/scenes.js ศูนย์ดาวน์โหลดฉาก (ไอคอนอยู่แถบเลื่อนบนสุดด้านขวา ข้าง GH ผ่าน js/ui-dock.js): ฉากในตัว = assets/<id>/ + _pack.json (bundled, ใช้ได้ทันที ทุกคน) · ฉากเพิ่ม = packs/<id>/ โหลดทีละไฟล์ ตรวจ sha256 พื้นหลัง/ตามต้องการ/แพตช์อัตโนมัติ · ที่มาของฐานดาวน์โหลด (ไม่ต้องพึ่ง GH ของผู้ใช้): ช่อง "แหล่งโหลดฉากเพิ่ม" (โฮสต์ใดก็ได้) > build-info.json (CI ใส่ repo) > ค่า GH ของผู้ใช้
- js/continuation.js ต่อข้อความอัตโนมัติทันทีในลูปเดียวกับการสร้าง (ไม่มีตัวสุ่มตรวจ): ถูกตัด/สัญญาณหลุด = ต่อเรื่อยๆ · OTHER ฯลฯ = ลองใหม่ 2 รอบ · ตัวกรองเนื้อหาของผู้ให้บริการ (PROHIBITED_CONTENT, SAFETY, PROMPT_BLOCKED_*) = ลองใหม่ 2 รอบแล้วแจ้งตรงๆ ไม่หมุนโมเดลเพื่อเลี่ยงตัวกรอง · ใช้ทั้งโรลเพลย์ (js/roleplay.js settleSegment) และแชท (js/focus-chat.js) · เทสต์ tools/test/continue.test.js
- js/hud-card.js การ์ด HUD (แม่แบบ HTML ของผู้ใช้ ฝังตรงตัว) ใช้ในโรลเพลย์และโหมดโค้ด ไม่ใช้ในโหมดคุย: โมเดลส่งแค่ช่อง "ชื่อช่อง: ค่า" ใน [[CARD]]...[[/CARD]] ระบบวาดการ์ดและหุ้มค่า (ไม่ให้โมเดลเขียน HTML: ประหยัดโทเคน ไม่พังตอนถูกตัด ไม่มีช่องโหว่ HTML) · ปุ่มตัวเลือกกดแล้วส่งข้อความ · หยุดเอง: [[END]] (โรลเพลย์) / stop:true (โค้ด) · ด่านบังคับทำต่อของโหมดโค้ด (quality gate, PLAN_ONLY, CONTINUE) ใช้เฉพาะ Workshop · เทสต์ tools/test/card.test.js · ข้อควรรู้: การ์ดเก็บอิโมจิตามแม่แบบของผู้ใช้ และ js/no-emoji.js ข้ามเมื่อพรอมต์มี NINO_CARD
- js/api-guard.js ตัวคุมเครือข่าย · js/no-emoji.js กรองอิโมจิ

## งานค้าง
- ความถาวรของสำเนาเว็บ 168ro: ทำแล้วในรอบนี้ (ดู js/site-dl.js และ tools/test/site168-copy.test.js ผ่าน 27/27 บนเบราว์เซอร์)
  - ที่เก็บ: IndexedDB ชื่อ NINO_site168 (ไม่ใช่ Cache Storage) ปุ่มล้างแคชของแอปไม่แตะ
  - ขอ navigator.storage.persist() ตอนดาวน์โหลด และแสดงผลใน meta.persisted
  - ย้ายสำเนาเดิมจาก Cache Storage (nino-site168) มาที่ IndexedDB อัตโนมัติ แล้วลบ cache เดิม
  - สำรอง/นำเข้าเป็นไฟล์ JSON (ปุ่ม สำรอง / นำเข้า)
  - หน้าที่แปลงแล้วเปิดใน iframe ที่ sandbox=allow-scripts (แยก origin ไม่อ่าน localStorage ของแอปได้)
  - ยังไม่ได้ทดสอบบนเครื่อง APK จริง: ต้องดูว่า persisted() เป็นจริงไหม และการนำเข้า/ส่งออกไฟล์ทำงานใน WebView หรือไม่
  - ข้อมูลจะหายเมื่อถอนแอปหรือ Clear data (ควบคุมด้วยโค้ดไม่ได้) ให้ใช้ไฟล์สำรองกู้คืน

- ห้อง NDS (games/nds, tools/nds-core): ทดสอบขั้นตอนผู้เล่นแล้วที่ tools/test/nds-flow.test.js (ใส่ตลับ .nds, รายการ, ด่าน BIOS, เปิดหน้าเกม, Escape) โดยใช้แกนปลอมที่ติดป้าย TEST-STUB เท่านั้น ยังไม่มีเอนจินเล่นเกมจริง
  - เหตุผลที่เอนจินยังไม่เล่นเกมจริง: ซอร์สใน tools/nds-core ผูกกับ SDL2 (cgo) คอมไพล์เป็น wasm ไม่ได้ ไม่มี core.wasm / wasm_exec.js ในรีโป และไม่มี Go toolchain ในเครื่องทำงานนี้
  - นำเข้าไฟล์: ช่องเดียว/ลากวางหลายไฟล์พร้อมกัน แยกชนิดเอง (ซิป > .nds > ขนาด BIOS) รองรับ .zip (deflate ผ่าน DecompressionStream ไม่ใช้ไลบรารี) ทดสอบด้วย tools/test/nds-import.test.js
  - แฮช SHA-256: อ่านจาก games/nds/bios-hashes.json ว่างไว้ = ไม่มีแฮชให้เทียบ ใช้ด่านขนาดเป็นหลัก เจ้าของโปรเจกต์กรอกแฮชที่ยืนยันแล้วเอง (แอปไม่มีไฟล์ BIOS ให้คำนวณ)
  - ไลเซนส์: คงเอนจิน ndsemu (MIT) ไว้ ไม่นำ DeSmuME (GPL) เข้าโปรเจกต์
  - BIOS (ARM7 16 KB, ARM9 4 KB, Firmware 256 KB) และตลับเกมจะไม่ฝังในแอปหรือรีโป (NOTICE.txt ข้อ 3-4) ผู้ใช้ต้องใส่ไฟล์จากเครื่องของตัวเอง

## งานค้าง: probe รอบที่สอง (แก้ pin แล้ว ผ่าน 8, ล้มเหลว 12)
- pin ที่ผิดทั้งหมดถูกแก้: mmap-go, x/exp, x/arch, logrus.v0 และ x/sys (transitive) ตาม timestamp ที่ Go รายงาน
- แก้แล้ว (ยังไม่ได้ยืนยันบน CI): emu/jit/jit.go มี //go:build !js และ emu/jit/jit_js.go เป็น stub ที่มี API เดียวกับที่ arm ใช้ (NewJit, Config, Lookup, Invalidate, InvalidateRange, InvalidateAll) JIT จริงต้องใช้ mmap ของหน่วยความจำที่รันโค้ดได้ ซึ่ง wasm ไม่มี
- probe รอบที่สาม: x/sys ยังล้มเหลวที่กราฟ เพราะ go.mod ของ logrus/termui อ้าง x/sys@20170216210626 ซึ่งเป็น pseudo-version ที่ผิด การปักเวอร์ชันในไฟล์ของเราไม่พอ จึงเพิ่ม replace golang.org/x/sys => ...20170217003442 ใน tools/nds-core/go.mod (ยังไม่ได้ยืนยันบน CI)
- ตรวจยืนยันได้ว่า emu/jit ไม่ได้ล้มเพราะโค้ด แต่เพราะกราฟโหลดไม่ผ่านจาก x/sys เท่านั้น
- เหลือ (ลำดับที่แนะนำ):
  1. emu/logger: entry.go, logger.go, modules.go ใช้ logrus.v0 และ text_formatter.go ของ logrus เรียก IsTerminal ที่ไม่มีบน js แพ็กเกจนี้ถูกใช้โดยเกือบทุกแพ็กเกจ (e2d, emu/hwio, emu/spi, raster3d, emu/debugbreak, ฯลฯ) จึงเป็นจุดที่ปลดบล็อกได้มากที่สุด ต้องทำ js variant ที่ใช้ stdlib ด้วย API เดิม
  2. emu/debugger: termui -> termbox-go ใช้ syscall ของ Unix ที่ไม่มีบน js ต้องครอบ tui.go และ import termui ด้วย build tag หรือไม่รวมแพ็กเกจนี้ในเป้าหมาย wasm
  3. emu/hw: SDL2 และ AudioBuffer (cgo) ตามแผน DECOUPLE-PLAN.md
  4. mmap-go: ใช้โดย backup.go และ gamecard.go ในแพ็กเกจรากเท่านั้น (รากยังไม่อยู่ในเป้าหมาย wasm)

## งานค้าง: รวม NDS probe เข้ากับ workflow หลัก (NINO Android APK)
- nds-wasm.yml รองรับ workflow_call แล้ว เรียกใช้จาก android.yml ได้
- ต้องเพิ่มใน android.yml ที่รันอยู่บน GitHub (ไม่ได้แก้ให้เพราะไฟล์ live มีส่วน NDS สรุปผลที่ไม่มีในไฟล์ของ staging android/ci):
  jobs:
    nds-core:
      uses: ./.github/workflows/nds-wasm.yml
- เมื่อ unpack-zip สั่ง NINO Android APK ก็จะรัน NDS probe ด้วยในรอบเดียวกัน

## เค้าโครงปุ่มตาม DS และการวิจัย NDS (รอบ "ให้เล่นเองได้")
- ปุ่มบนจอ: กากบาทซ้าย, X บน Y ซ้าย A ขวา B ล่าง, L/R มุมบนสองข้าง, Start/Select กลาง (ตรวจด้วยเทสต์ตำแหน่ง 6f และภาพแคป). ปุ่ม L/R เดิมอยู่กลาง แก้แล้ว

- nds-player 58/58 (รวมมุม L/R และตำแหน่งกากบาท)

- พบความไม่ตรงกันจริง: เอนจิน (nds/key.go) อ่านปุ่มจาก KeyState ตามรหัสคีย์บอร์ด และแมป Z=A X=B ต่างจากห้องที่ X=A Z=B. ตอนเชื่อมต้องเพิ่มทางรับ mask จาก setKeys ให้ ReadKEYIN และตัดสินใจปุ่มเริ่มต้น

- พบปัญหาประสิทธิภาพ: ReadKEYIN เรียก log ทุกครั้งที่อ่านปุ่ม

- tools/nds-core/RESEARCH.md: บันทึกการวิจัยแยกสิ่งที่ตรวจจากโค้ด กับสิ่งที่เป็นความจำและยังไม่ได้ตรวจ


## เชื่อมปุ่มเข้าเอนจิน (รอบ "ทำต่อ")
- nds/key.go: SetKeyMask(mask uint32) เก็บ mask ตามลำดับ KEYINPUT (0..9) และ X=bit10 กับ Y=bit11 ไป EXTKEYIN bit0/bit1. ReadKEYIN และ ReadEXTKEYIN รวมมันกับคีย์บอร์ดเดิม. ลบ log ที่เรียกทุกครั้งที่อ่านปุ่ม

- ตรวจด้วย gofront: ERROR 0, 4,827 ฟังก์ชัน. ยังไม่ได้ต่อจาก setKeys ของ wasm (ต้องให้ wasm/ เรียกเอนจิน)

- RESEARCH.md อัปเดตแล้ว: ข้อ 2 และ 5 ทำแล้ว ข้อ 1 เหลือการต่อจาก wasm


## คอมไพเลอร์ส่วนหน้า gofront (รอบ "เพิ่มระบบคอมไพเลอร์")
- ไม่มี Go ในเครื่อง จึงเขียนส่วนหน้าเอง: lexer (semicolon อัตโนมัติตาม spec), parser recursive descent สร้าง AST (ไม่มี generics), resolver ตรวจการอ้างชื่อตามขอบเขต/ตัวแปรที่ไม่ได้ใช้/import ที่ไม่ได้ใช้/ชื่อซ้ำ, ตัวขับแยกต่อ GOOS ตาม build tag

- ผล: parse ได้ 135/135 ไฟล์ของเอนจิน. ตรวจ 4,823 ฟังก์ชัน 55,077 การประกาศท้องถิ่น 254,059 การอ้างชื่อ. ERROR 0 บน js และ linux

- บั๊กที่ค้นพบระหว่างสร้างและแก้แล้ว: parser อ่านชื่อพารามิเตอร์แบบกลุ่ม (cn, cm uint32) ผิด, ผลลัพธ์ที่เป็นชนิดล้วน (func(), int, int) ถูกอ่านเป็นชื่อ, cgo import "C" ถูกข้าม, นักสืบอ่านชื่อไฟล์ *_unix.go เป็น GOOS ผิด

- พิสูจน์: self-test 9 กรณีผ่าน และเมื่อลบการแก้ IsTerminal บน js ตัวตรวจรายงาน 'undefined: IsTerminal' ตรงตำแหน่งที่ CI เคยล้ม

- ขอบเขตที่ยังไม่มี: การตรวจชนิด (type checking) และการสร้างโค้ด wasm ยังไม่มี ฉะนั้นตัวตรวจนี้ยืนยันได้ว่าไวยากรณ์และชื่อถูกต้อง แต่ยืนยันไม่ได้ว่าโค้ดคอมไพล์ผ่านทั้งหมด (ชนิดไม่ตรงยังจับไม่ได้). ขั้นต่อไปที่ทำได้: ตัวตรวจชนิดสำหรับชนิดพื้นฐานและ struct ที่ประกาศในแพ็กเกจเดียวกัน

- เชื่อมแล้ว: verify-all (self test และการตรวจจริง), nds-room-tests.yml และ nds-wasm.yml (รายงานใน summary)


## ปฏิบัติการเล่นทดสอบ (playtest) และตลับทดสอบ (รอบ "ให้เล่นเองได้")
- tools/test/nds-playtest.test.js: ผู้เล่นทดสอบทำตามทีละขั้น 9 ขั้น (เปิดห้อง, ใส่ FreeBIOS, ใส่ตลับ, เล่น, กดปุ่ม, แตะจอล่าง, หยุด, เซฟ/โหลดสถานะ, ตั้งค่า, ปิด) แคปหน้าจอทุกขั้น ผ่าน 9/9. แกนที่ใช้เป็นแกนทดสอบที่วาดภาพ (ปุ่ม, จุดสัมผัส, แถบเฟรม) ไม่ใช่อีมูเลเตอร์

- tools/test/fixtures/nino-test.nds: ตลับทดสอบ 4 KB, header ถูกต้อง (CRC ตรวจแล้ว), ชื่อ NINO TEST, รหัส NTST, ARM9 ทำจอพื้นหลังสีแดง. การเข้ารหัสคำสั่งตรวจด้วยการถอดรหัสกลับทุกคำสั่ง

- ข้อจำกัดที่ยังจริง: ยังไม่มีอีมูเลเตอร์ NDS ที่รันได้ใน wasm (ต้องรอ probe/CI และการแยก nds), ดังนั้นตลับจริงของเจ้าของยังเล่นไม่ได้ และตลับทดสอบจะขึ้นจอแดงได้เมื่อแกนจริงทำงานเท่านั้น

- แก้ชั้นวางตลับบนจอแคบ: แถวหัวข้อ+ปุ่มขึ้นบรรทัดใหม่แทนการบีบ (ตรวจด้วยภาพแคปแล้ว)

- ภาพแคปอยู่ที่ outputs/playtest (9 ภาพ) และตลับทดสอบอยู่ที่ outputs/nino-test.nds


## ผล CI รอบล่าสุด และสิ่งที่แก้ (รอบ "unpack ไม่สั่ง NDS")
- room tests บน CI ผ่านทั้ง 7 ชุด (flow 16, import 11, optional-firmware 6, freebios 13, core-contract 12, player 50, library 18) และนักสืบ ERROR 0

- บั๊กจริงที่ CI จับได้: emu/logger/logger.go เรียก IsTerminal ที่นิยามเฉพาะ linux/darwin/windows ไม่มีบน js. แก้โดยเพิ่ม emu/logger/terminal_js.go. ข้อนี้ไม่ใช่ logrus (ที่แก้ใน probe ก่อนหน้า) จึงเป็นปัญหาของโค้ดเราเอง

- นักสืบพลาดเรื่องนี้ เพราะไม่อ่าน // +build และไม่ตรวจการเรียกฟังก์ชันที่ไม่มีนิยามบนแพลตฟอร์มนั้น. เพิ่มแล้ว (ข้อ 1b) และพิสูจน์แล้วว่าจับได้เมื่อ terminal_js.go ถูกลบ (ERROR 1) และผ่านเมื่อคืน. self-test ครบ 8 กรณี

- เทียบกับการตรวจรอบก่อน: ตอนแรกข้อ 1b รายงาน 97 ERROR เป็นผลบวกลวง (method chain ข้ามบรรทัด, interface/struct, พารามิเตอร์ชนิด func, สองชื่อใน :=). แก้ทุกกรณีแล้วจนเหลือ 0 ที่ไม่มีเหตุผล

- unpack-zip.yml (.github และ android/ci เหมือนกัน): หลังสั่ง NINO Android APK จะสั่ง 'NDS core (wasm)' และ 'NDS room tests' ด้วย gh workflow run โดยตรง (ชื่อตรงกับ name ในไฟล์ workflow แล้ว)

- ต้องทำเอง: อัปโหลด android/ci/unpack-zip.yml, nds-wasm.yml, nds-room-tests.yml ไป .github/workflows ครั้งเดียว หลังจากนั้นทุกครั้งที่ unpack จะรันครบ


## อนุมัติแล้ว: saveFile (bridge 4) และการเตรียมรันบน CI (รอบ "อนุมัติ")
- Kotlin: BridgeHost.saveFile(name, mime, bytes, done) (MainActivity เป็นตัวเดียวที่ implement), op "saveFile" ใน NativeBridge (รับ base64 ไม่เกิน 24M ตัวอักษร), BRIDGE_API = 4, REQ_SAVE = 8. ใช้ ACTION_CREATE_DOCUMENT และเขียนไฟล์ผ่าน contentResolver. เรียก done ทุกกรณี (ยกเลิก, ไม่มีแอป, เขียนไม่ได้, ไม่ว่าง)

- JS: js/native-bridge.js bridge:4 (ตรงกับ Kotlin ตาม check.js). version.js NINO_BRIDGE_API ยังเป็น 2 (แอปรุ่นเก่ายังได้ OTA เว็บ)

- games/nds/native-save.js (ตัวกลาง, อ่าน ninoNative จาก parent เพราะห้องเป็น iframe และข้อความต้องส่งจากเฟรมหลัก). ใช้กับการส่งออกคลังและการถ่ายรูป. js/site168.js ใช้กับการสำรองสำเนาเว็บ. แอปรุ่นเก่า (bridge<4) จะบอกผู้ใช้ไม่ดาวน์โหลดแบบเงียบ

- เทสต์: nds-library 18/18 (รวมกรณี bridge 4 สำเร็จและยกเลิก), nds-player 50/50 (รวมถ่ายรูปผ่าน saveFile), site168-copy 27/27, และเทสต์ NDS เดิมทั้งหมดยังผ่าน

- ความเสี่ยงที่ยังไม่ได้ยืนยัน: โค้ด Kotlin ใหม่ยังไม่ได้คอมไพล์ (ไม่มี Android SDK ในเครื่องนี้). ตัวนับวงเล็บแบบง่ายรายงาน MainActivity 3 ค่าเท่ากันก่อนและหลังการแก้ (มาจาก string template) จึงไม่ใช่ปัญหาใหม่. ต้องให้ CI ของ APK คอมไพล์ก่อนถือว่าใช้ได้

- ขั้นทดสอบบนเครื่องจริงที่ยังค้าง: เปิดแอปรุ่นใหม่ ส่งออกคลัง/ถ่ายรูป แล้วดูว่ากล่องเลือกที่เก็บไฟล์ขึ้นและไฟล์ถูกเขียนจริง

- ขั้นตอนของเจ้าของโปรเจกต์: อัปโหลด android/ci/nds-wasm.yml และ android/ci/nds-room-tests.yml ไป .github/workflows แล้วรัน 'NDS core (wasm)' และ 'NDS room tests' ส่ง probe-summary.txt, probe-report.txt, detective.txt และผลเทสต์กลับมา


## บั๊กจริงที่พบบน APK: การดาวน์โหลดเงียบหาย (รอบ "ดำเนินการต่อ")
- android/app/src/main/java/app/nino/MainActivity.kt บรรทัด ~368: w.setDownloadListener { _, _, _, _, _ -> } ว่างเปล่า ดังนั้นทุกการดาวน์โหลดจากเว็บวิวไม่เกิดขึ้น และไม่มีข้อความ กระทบ: ส่งออกคลังตลับ, ถ่ายรูป, สำรองสำเนาเว็บ

- มาตรการชั่วคราว (ทำแล้ว, ไม่ต้องแก้ Kotlin): เมื่อ window.ninoNative มี ทั้งสามทางจะไม่พยายามดาวน์โหลดและบอกผู้ใช้ตามจริง เทสต์ nds-library ส่วน 4 ตรวจแล้ว

- แผนแก้ถาวร (ยังไม่ทำ, รอการอนุมัติ, ต้องคอมไพล์บน CI): เพิ่มคำสั่งเนทีฟ saveFile(name, base64) ใช้ ACTION_CREATE_DOCUMENT ผ่าน Activity result แล้วเขียนไฟล์ ฝั่ง JS เรียกเมื่อ inNativeApp() และตัด guard ออก. ต้องเพิ่มใน check.js ของสัญญา bridge ด้วย เพราะตรวจสอง ฝั่งให้ตรงกัน

- เหตุที่ยังไม่ลงมือ: แก้ Kotlin โดยไม่มีคอมไพเลอร์เสี่ยงทำให้ build APK พังทั้งแอป ซึ่งขัดกับข้อห้ามทำให้สิ่งที่มีอยู่เสียหาย


## ต่อจากนักสืบ: คลังตลับ, บันทึกสถานะ, Enter บนปุ่ม (รอบ "ดำเนินการต่อ")
- คลังตลับ: ส่งออก/นำเข้าไฟล์ JSON (ตลับ, เซฟ, สถานะ, การตั้งค่า). BIOS ไม่รวม. นำเข้าตรวจรหัส (a-z0-9, <=40) และขนาดตลับ (<=128 MB) และปฏิเสธไฟล์อื่นด้วยข้อความชัด. ปุ่มอยู่ข้างชั้นวาง. เทสต์ nds-library 10/10

- บันทึกสถานะ (suspend): สัญญา OPTIONAL saveState, loadState. ปุ่มในตัวเล่นเปิดใช้เฉพาะเมื่อแกนมี. เก็บที่ state:<id> และลบพร้อมตลับ

- แก้ Enter: เมื่อโฟกัสอยู่ที่ปุ่ม Enter/Space เป็นของปุ่มนั้น ไม่ไปกด START ของเกม

- เทสต์ตัวเล่นเพิ่มเป็น 48/48. มีเทสต์ที่ผิดพลาดเองหนึ่งข้อ (ยืนยันที่เป็น true เสมอ) ถูกลบและแทนด้วยการตรวจจริงแล้ว

- นักสืบ: ERROR 0, SUSPECT 0, GAP 8 (แกนยังไม่ export saveState/loadState จึงบอกผู้เล่นว่ายังไม่มี)

- ยังไม่มี: wasm/ ยังไม่เรียกเอนจิน (รอ probe), การเซฟจริงในแกนยังไม่เกิด, การส่งออกบน APK ยังไม่ได้ทดสอบ (ดาวน์โหลดจาก WebView อาจต้องมีตัวจัดการเพิ่ม)


## นักสืบ NDS: ตรวจแทน probe ได้โดยไม่ต้องมี Go (รอบ "สวมจิตวิญญาณนักสืบ")
- tools/nds-core/detective.py: ตรวจ (1) การประกาศซ้ำ แยกตาม GOOS=js และ linux (2) import ที่ไม่ได้ใช้ (3) การเข้าถึงข้ามแพ็กเกจแบบ unexported หรือชื่อที่ไม่มี แยกตามฟังก์ชันเพื่อรู้ขอบเขต receiver (4) tag ของ build ที่ชนกัน (5) สัญญาห้อง NDS เทียบ wasm exports และรายชื่อเทสต์ใน workflow และ verify-all

- --selftest: ใส่บั๊กที่รู้ไว้ 6 แบบแล้วต้องจับได้ทุกแบบ และต้องพิสูจน์ว่าการตรวจข้ามแพ็กเกจเห็นการอ้างอิงจริง

- ผลตรวจโปรเจกต์ตอนนี้: ERROR 0, SUSPECT 0, GAP 6 (ตรวจ 21 แพ็กเกจ 125 ไฟล์ 1911 การอ้างอิงข้ามแพ็กเกจ)

- ความจริงที่ได้จากนักสืบ: wasm/ ส่งออกเฉพาะ version, loadBios, loadRom, runFrame, framebuffer, status. ฟังก์ชันเสริม 6 ตัว (setKeys, audioBuffer, reset, setTouch, saveData, loadSaveData) ยังไม่มี ตัวเล่นจึงบอกว่า "ยังไม่มี" ซึ่งถูกต้อง และไม่ได้เพิ่มฟังก์ชันปลอมเพื่อให้ดูครบ

- บันทึกความผิดพลาดของนักสืบเอง (ไม่ใช่ของโค้ด): รอบแรกรายงาน 79 ERROR ทั้งหมดเป็นผลบวกลวงจากเครื่องตรวจ: ตัดคอมเมนต์ก่อนสตริง, ชื่อ package ของ logrus.v0 และ mmap-go, import "C", receiver ที่ชื่อเหมือน package. แก้แล้วและมี self-test กันถอยหลัง

- probe-report.py มี --selftest (4 กรณี: regression, clean, report-only, new pass)

- การเชื่อมต่อ: verify-all รัน detective และ self test ทั้งสอง. nds-room-tests.yml รันการตรวจแบบ static ก่อนเทสต์เบราว์เซอร์ และล้มถ้ามี ERROR. nds-wasm.yml (probe) มีรายงาน detective (ไม่บล็อก)

- ข้อจำกัด: นักสืบไม่ใช่คอมไพเลอร์ ตรวจได้เฉพาะรูปแบบที่กำหนดไว้ ไม่เห็นชนิดข้อมูล ไม่เห็นค่าที่ไม่ได้ใช้ และไม่รู้ว่าโค้ดจะรันได้จริง โดยเฉพาะหลังการย้ายไป nds/ ต้องรอ probe จริง


## ระบบอัตโนมัติและฟีเจอร์ที่เติม (รอบ "เริ่มทำ" ล่าสุด)
- เซฟของเกม: ตัวเล่นโหลดเซฟตอนเริ่ม (loadSaveData), บันทึกอัตโนมัติทุก 10 วินาทีและตอนหยุด/ปิดเมื่อข้อมูลเปลี่ยน (saveData, checksum กันการเขียนซ้ำ), เก็บที่คีย์ save:<id> ใน IndexedDB, ลบตลับแล้วลบเซฟด้วย. สถานะเฟรม 'กำลังโหลดเซฟ' ระหว่างโหลด

- จอสัมผัสล่าง: setTouch(x,y,down) ตามสัญญา (จอล่าง 256x192 แถว 192..383 ของ framebuffer) และมีพื้นที่แตะบนหน้าจอ

- จอยเกมมาตรฐาน (Gamepad API): ปุ่มและก้านซ้ายเป็นทิศทาง

- จับคู่ปุ่มคีย์บอร์ดใหม่ได้ (Escape ยกเลิก) จำค่าไว้ และคืนค่าเดิมได้

- ข้อความวิธีเล่นและเครดิต FreeBIOS (ตรงกับบรรทัดลิขสิทธิ์ในไลเซนส์)

- แก้บั๊ก: FPS ตอนหยุด, ปุ่มสัมผัสปล่อยซ้ำ (ทำให้คีย์บอร์ดหลุด)

- CI: .github/workflows/nds-room-tests.yml รันเทสต์ห้อง NDS ทั้งหมดด้วย Playwright 1.47.0 (ปักเวอร์ชัน). probe ตอนนี้มีขั้น 'Regression gate' ที่ล้มเฉพาะขั้นนั้น (job ยังเป็น report-only) และ probe-report.py รองรับ --gate

- ยังไม่มี: save state, ส่งออก/นำเข้าคลังตลับของห้อง NDS, การเซฟในแกนจริง (ต้องให้แกน export saveData/loadSaveData จริงจึงจะเซฟได้จริง), และ wasm/ ยังไม่เรียกเอนจิน

- ข้อควรระวัง: ไฟล์ .github/workflows/nds-room-tests.yml ต้องอัปโหลดเองจาก android/ci (เช่นเดิม)


## ตรวจระบบ probe และบั๊ก (รอบ "ดูว่ามีระบบอะไรรองรับ probe")
- ระบบ probe: nds-wasm.yml (build-wasm + probe-engine), prepare-js-deps.sh (logrus), probe-report.py (อธิบาย FAIL จากกราฟ import และตรวจการถดถอยกับ probe-baseline.txt), build-nds.sh (สรุปใน OTA ตอนนี้เรียก prepare ก่อนตรวจรากด้วย)

- บั๊กที่แก้: (1) probe: go list ล้มเหลวแล้วสรุปเป็น 0/0 โดยไม่รู้ตัว ตอนนี้แสดง ERROR (2) probe: คอมเมนต์ logrus ซ้ำ 3 บรรทัด (3) build-nds: ตรวจรากโดยไม่เตรียม logrus จึงล้มเสมอ (4) nds/bootskip.go: import fmt ที่ไม่ได้ใช้ ทำให้คอมไพล์ไม่ผ่าน (5) SkipBios ไม่มีการตรวจ Emu เป็น nil (6) FPS นับเฟรมตอนหยุดชั่วคราว (7) ปุ่มสัมผัสปล่อยสองครั้งเมื่อ pointerup กับ pointerleave ทำงานคู่กัน ทำให้ปุ่มคีย์บอร์ดที่กดค้างหลุดไปด้วย

- เทสต์ที่เพิ่มสำหรับบั๊ก 6 และ 7 ใน nds-player (23/23). เทสต์ NDS อื่นทั้งหมดยังผ่าน

- ข้อจำกัดที่ยังค้าง: ตรวจ Go แบบคงที่ด้วย /tmp/gocheck.py (ชื่อซ้ำ, import ที่ไม่ได้ใช้, ชื่อที่ไม่ได้ประกาศจากรากไป nds) ยังไม่ใช่คอมไพเลอร์ ต้องรอ probe

- ข้อสังเกตที่ยังไม่แก้ (เล็ก): ขณะเล่นกด Enter จะถูกใช้เป็นปุ่มเริ่ม ทำให้ปุ่มโฟกัสอื่นกด Enter ไม่ได้


## ตัวเล่น NDS (framebuffer, ปุ่ม, เสียง ต่อกับ JS ผ่านสัญญาแกน)
- games/nds/player.js: ปุ่มสัมผัส 12 ปุ่ม (บน ล่าง ซ้าย ขวา A B X Y L R เริ่ม เลือก) ปุ่มคีย์บอร์ด, setKeys เรียกทุกเฟรม, audioBuffer เล่นผ่าน WebAudio ที่ 32768 Hz สองช่อง, ถ่ายรูปเป็น PNG, หยุดชั่วคราว, รีเซ็ต, หน้าตั้งค่า (เสียง, แสดง FPS, ภาพนุ่มนวล) จำค่าไว้ในเครื่อง, รายการระบบรองรับของแกน

- app.js: tick เรียก NDS_PLAYER.beforeFrame/afterFrame และข้ามการรันเมื่อหยุดชั่วคราว, openPlay/closePlay เรียก start/stop

- ตัวเล่นเลื่อนได้และจอย่อให้พอดีความสูงโทรศัพท์ (กฎ CSS ใน player.js)

- เทสต์: nds-player 19/19 และเทสต์ NDS เดิมทั้งหมดยังผ่าน (flow 16, import 11, optional-firmware 6, freebios 13, core-contract 12)

- ยังไม่ได้ทำ: wasm/main.go ยังไม่เรียกเอนจินจริง ฉะนั้นเกมจริงยังไม่ขึ้น, การแมปปุ่มแบบกำหนดเอง (remap) ยังไม่มี, บันทึกสถานะ (save state) ยังไม่มี


## เริ่มทำ: แยกเอนจินเป็นแพ็กเกจ nds (ยังไม่ได้คอมไพล์, รอ probe)
- ย้ายไฟล์ฮาร์ดแวร์ 28 ไฟล์จาก package main ที่ราก ไป tools/nds-core/nds/ เป็น package nds และย้าย gamecard_test.go ตามไป
- ย้ายไปด้วย: CpuNum และ const CpuNds7/CpuNds9 (nds/types.go), ตัวแปร Nds7, Nds9, KeyState (nds/types.go)
- ฟังก์ชันใหม่ nds.SkipBios() (nds/bootskip.go) คือบล็อก -s เดิมที่เข้าถึงฟิลด์ภายในหลายตัว ย้ายเข้า nds เพื่อไม่ให้รากเข้าถึงฟิลด์ที่ไม่ export

- accessor ที่ export (nds/accessors.go): FrameCount, WramBytes, VramBanks

- ชื่อที่ export ใหม่: CAudioFreq, GcStatusKey2, Nds7, Nds9

- ไฟล์รากเหลือ ndsemu.go (main, desktop, ใช้ SDL โดยตรง จึงไม่เป็นเป้า wasm) และ ndsemu_test.go

- mmap แยกเป็น nds/mapfile.go (!js: edsrzf/mmap-go และ x/exp/mmap) กับ nds/mapfile_js.go (js: เก็บไบต์ในหน่วยความจำ) backup.go และ gamecard.go เรียกผ่านฟังก์ชันเหล่านี้

- logrus: tools/nds-core/prepare-js-deps.sh ทำขั้นที่ probe เคยทำ (คัดลอกโมดูล, เพิ่ม terminal_js.go, replace) probe เรียกสคริปต์นี้แล้ว build-wasm ต้องเรียกด้วยเมื่อ wasm/ เริ่ม import nds

- ตรวจแล้วแบบคงที่เท่านั้น: วงเล็บสมดุลทุกไฟล์, ไม่มีการอ้างชื่อ unexported จากรากเหลืออยู่, ไม่มี mmap ค้างนอก mapfile*.go, ตัวตรวจโปรเจกต์ผ่าน 520 รายการ

- ยังไม่ได้ทำ: wasm/main.go ยังไม่ import nds (จะทำหลัง probe ยืนยันว่า nds คอมไพล์ได้ เพื่อไม่ให้ build-wasm ที่ผ่านอยู่พัง), framebuffer/keys/audio ต่อกับ JS


## สาเหตุที่เอนจินเชื่อมต่อกับ wasm ไม่ได้ (วิเคราะห์จากโค้ด, ยังไม่ได้แก้)
- 1) โครงสร้างแพ็กเกจ: ฮาร์ดแวร์ DS ทั้งหมด (29 ไฟล์: emulator.go, nds7.go, nds9.go, gamecard.go, sound.go, ฯลฯ) เป็น package main ที่ราก Go ไม่ให้ import package main ดังนั้น wasm/main.go เรียกเอนจินไม่ได้เลยไม่ว่า SDL จะถูกแยกหรือไม่
- 2) การเข้าถึงไฟล์บนดิสก์: emulator.go อ่าน bios/biosnds7.rom, biosnds9.rom, biosgba.rom จาก os.Args[0]; gamecard.go เปิด biosfn ด้วย os.Open; ndsemu.go อ่าน firmware ด้วย ioutil.ReadFile wasm ไม่มีดิสก์ จึงต้องมี constructor ที่รับ bytes
- 3) mmap-go: backup.go (mmap.MapRegion สำหรับ SRAM) และ gamecard.go (mmap.Open) ทำให้แพ็กเกจที่มีไฟล์เหล่านี้คอมไพล์ไม่ผ่านบน js
- ตัวขวางรอง: logrus (emulator.go และอีก 22 ไฟล์ import emu/logger) และ CpuNum/const ใน ndsemu.go ที่ dma.go, ipc.go ใช้อยู่
- แผน (รอ 'เริ่มทำ'): ย้ายไฟล์ฮาร์ดแวร์ไป nds/ เป็น package nds (ยกเว้น ndsemu.go ที่ยังเป็น main และ CpuNum ย้ายไปด้วย), เพิ่ม constructor แบบ bytes, แทน mmap ด้วยบัฟเฟอร์ใน memory บน js, ทำ js variant ของ logger, แล้วให้ wasm/ import nds และต่อ framebuffer/keys/audio กับ JS


## ระบบรองรับแกน NDS (สัญญาแกน)
- games/nds/core-contract.js: NDS_CORE.check ตรวจ REQUIRED (version, loadBios, loadRom, runFrame, framebuffer) และบอกว่าเป็นแกนทดสอบหรือไม่
- หน้าห้องไม่ใช้แกนที่ขาดสัญญา และแสดงชื่อสิ่งที่ขาดในช่องสถานะ
- ข้อความโหมดทดสอบขึ้นเฉพาะแกนทดสอบ (version มี phase0a หรือ TEST) เดิมเป็นข้อความตายตัวที่ขึ้นเสมอ
- เอกสาร games/nds/CORE-CONTRACT.md กำหนดกติกาให้แกนจริง
- เทสต์ tools/test/nds-core-contract.test.js ผ่าน 12/12 และเทสต์ NDS เดิมทั้งสี่ชุดยังผ่าน
- ยังไม่ได้ทำ: setKeys, audioBuffer, reset (OPTIONAL) ยังไม่ต่อกับหน้าห้อง และยังไม่มีเอนจินจริงใน wasm

## probe รอบล่าสุด (f38b3c) และ artifact nds-core-wasm
- build-wasm ผ่านแล้ว: core.wasm 2,029,214 ไบต์ magic 0061736d เป็นหน้าทดสอบ (wasm/) ไม่ใช่เอนจิน ข้อความ 'โหมดทดสอบ: ยังไม่ได้ต่อแกนจำลอง' ในห้องจึงถูกต้องตามแบบ
- probe: ผ่าน 11 ล้มเหลว 9 (emu/debugger, emu/hw, emu/jit ผ่านแล้ว)
- การแทน logrus ทำงานแล้ว แต่ signature ผิด: logrus เรียก IsTerminal(io.Writer) ไม่ใช่ int แก้ใน probe เป็น func IsTerminal(w io.Writer) bool แล้ว
- ที่เหลือ: ndsemu (ราก) ใช้ mmap-go, e2d/emu/hwio/emu/logger/emu/spi/homebrew/raster3d รอดูผลหลังแก้ logrus
- การเล่นเกมจริงต้องให้ wasm/ เรียกเอนจินจริง (ดึง main loop จาก ndsemu.go มาเป็นแพ็กเกจที่ wasm เรียกได้) และต่อ framebuffer/เสียง/ปุ่มกับ JS ยังไม่ได้ทำ

## เสร็จแล้ว: FreeBIOS รวมในรีโป (games/nds/bios-free/)
- ไฟล์: drastic_bios_arm7.bin (16 KB, SHA-256 80ae613b...), drastic_bios_arm9.bin (4 KB, SHA-256 39b4a574...), LICENSE.txt (BSD-2) ตรวจกับ sha256 แล้ว
- ปุ่ม 'ใช้ FreeBIOS (ทดแทนฟรี)' ใน index.html โหลดไฟล์ผ่าน fetch ตรวจขนาดและ SHA-256 เก็บใน IndexedDB และตั้งธง biosfree
- ป้าย FreeBIOS หายเมื่อเปลี่ยนเป็นไฟล์อื่นในช่องนั้น
- ไม่มี Firmware ทดแทนในชุดนี้ Firmware ยังไม่บังคับ
- เทสต์: tools/test/nds-freebios.test.js ผ่าน 13/13 และเทสต์ NDS เดิมทั้งสามชุดยังผ่าน
- ยังไม่ได้ทดสอบการบูตจริง: ไม่ได้ทำให้เกม Castlevania เล่นได้ แค่ทำให้ BIOS ทดแทนโหลดและผ่านด่านได้

## งานค้าง: ปฏิบัติการจำลองกับ FreeBIOS + Castlevania: Dawn of Sorrow (EU)
- FreeBIOS (BSD-2, Gilead Kutnick 2013, มิเรอร์จาก melonDS): SHA-1 ของ ARM7 และ ARM9 ตรงกับ README ทั้งสองไฟล์ ขนาด 16 KB และ 4 KB ตรงกับที่ห้องต้องการ
- ตลับ: CASTLEVANIA1 รหัส ACVP 64 MB, secure area ยังเข้ารหัส (ไม่ใช่ 'encryObj') การถอดรหัสต้องใช้ตาราง key1 จาก BIOS ARM7 ของ Nintendo ซึ่ง FreeBIOS ไม่มี (README ระบุว่าไม่ได้มาจากการ implement ของ Nintendo) จึงคาดว่าจะบูตไม่ผ่าน ยังไม่ได้พิสูจน์เพราะแกนยังไม่ทำงาน
- UI ที่ตรวจด้วยเบราว์เซอร์: ใส่ตลับได้และขึ้นชั้น ใส่ ARM7/ARM9 ได้ ด่านผ่าน กดเล่นในบิลด์จริงขึ้น 'แกนจำลองยังไม่พร้อม' กดเล่นกับแกนทดสอบ (TEST-STUB) เปิดหน้าเกมแต่จอดำ (ไม่ใช่การจำลอง)
- ภาพแคปอยู่ที่ outputs (sim-1, sim-2, sim-3) ไม่ได้รวมไฟล์เกมไว้ในซิปหรือรีโป
- ยังไม่ได้ทำ: การรวม FreeBIOS เข้ารีโป (ต้องคงไลเซนส์ BSD-2 และข้อความลิขสิทธิ์ไว้) รอการตัดสินใจ

## งานค้าง: Firmware ไม่บังคับ (ห้อง NDS)
- ด่านก่อนเล่นบังคับเฉพาะ ARM7 และ ARM9 (req:true) Firmware ไม่บังคับ (req:false) ไม่ใส่ก็เล่นได้ แต่เข้าเมนูระบบ DS ไม่ได้ (ตามที่ระบุในคู่มือของ melonDS ซึ่งเป็นแนวทางเดียวกับที่เราตั้งใจ)
- ยังไม่รู้ว่า ARM9 จำเป็นจริงหรือไม่ ถ้าแกนทำ HLE ได้ ควรปรับ req ของ ARM9 หลังทดสอบแกนจริง
- ตัวตรวจ: tools/test/nds-optional-firmware.test.js ผ่าน 6/6 ทดสอบเฉพาะด่าน UI ไม่ได้ทดสอบการบูตของแกน
- ไม่ใช่ทุกไฟล์ที่เป็น BIOS ทดแทนจากอินเทอร์เน็ต: ห้ามแนะนำแหล่งดาวน์โหลด BIOS/Firmware ให้ผู้ใช้ แนวทาง HLE ยังเป็นทางที่ถูกต้องกว่า

## งานค้าง: ตัดเทอร์มินัล UI และ SDL ออกจากเป้า wasm (รอบ "ดำเนินการต่อ")
- emu/debugger: debugger.go, tui.go, logging.go ติด !js (ใช้ termui/logrus) และเพิ่ม debugger_js.go (no-op คง API: CpuDebugger, Cpu, New(cpus, sync interface{}), Run, Break, AddBreakpoint, AddWatchpoint, Trace, WatchRead, WatchWrite) ตามกราฟ termui หายจากทุกแพ็กเกจ
- emu/hw: hw.go, audio.go, audiocb.go, keys.go ติด !js และเพิ่ม hw_js.go (AudioBuffer, OutputConfig, Output, NewOutput, MouseButtons, GetKeyboardState, เมธอด Output) กับ keys_js.go (SCANCODE 24 ตัวที่แพ็กเกจอื่นใช้ เป็นค่า HID ของ SDL2). ตามกราฟ emu/hw ไม่มี blocker แล้ว
- ที่เหลือบนกราฟ: logrus (arm, emu, emu/hwio, emu/logger, emu/spi, homebrew, e2d, raster3d) และ mmap (รากเท่านั้น) รายการ logrus ขึ้นกับการทดสอบ replace ใน probe ที่ยังไม่ได้ยืนยัน
- ความเสี่ยง: ไฟล์ js ทั้งหมดเขียนโดยไม่มีตัวคอมไพล์ ต้องรอ probe รอบถัดไปเพื่อยืนยัน

## งานค้าง: probe รอบที่ห้า (ผลจาก artifact 8ca31e)
- overlay ของ logrus ไม่ได้ผล: JSON ถูกตั้งค่าแล้วแต่ยัง undefined: IsTerminal (ไม่ทราบสาเหตุ ไม่ควรลองซ้ำ) เปลี่ยนเป็นคัดลอกแพ็กเกจ logrus ลง $RUNNER_TEMP แล้วเพิ่ม terminal_js.go และ go.mod ขั้นต่ำ แล้วชี้ go mod edit -replace มาที่สำเนา (เฉพาะ probe) ยังไม่ได้ยืนยันบน CI
- ต้นตอของบล็อก "แกน NDS / entry ทดสอบ (wasm/)" ใน job OTA/APK คือ tools/ci/build-nds.sh ไม่ใช่ android.yml: สร้าง entry จาก ./wasm ในโมดูลหลักซึ่งพังแล้ว แก้เป็นสร้างจาก tools/nds-core/wasm และทำ OUT เป็นพาธเต็มแล้ว (ยังไม่ได้รันจริง)
- android.yml ที่รันอยู่ (live) เรียกสคริปต์นี้ แต่ไฟล์ staging ใน android/ci ไม่ได้เรียก ต้องตรวจว่า live มีการเรียก tools/ci/build-nds.sh หรือไม่
- ยังไม่รู้ผล build-wasm รอบนี้ ต้องขอดูจาก run นั้น

## งานค้าง: probe รอบที่สี่ (ผ่าน 9, ล้มเหลว 11) วิเคราะห์ครบทุกแพ็กเกจ
- กราฟโหลดผ่านแล้ว (ไม่มี error pseudo-version อีก) และ emu/jit ผ่านด้วย stub
- สาเหตุของทุก FAIL (ตรวจด้วยกราฟ import ที่คำนึงถึง build tag ของ js):
  - logrus.v0 (IsTerminal): emu/logger, emu, emu/hwio, emu/spi, arm, emu/debugger, homebrew, e2d, raster3d
  - termui/termbox (syscall ของ Unix): emu/debugger, arm, homebrew
  - SDL2/AudioBuffer (cgo): emu/hw, e2d, raster3d, รากโปรเจกต์
  - mmap-go: เฉพาะรากโปรเจกต์ (backup.go, gamecard.go) ไม่อยู่ในเป้า wasm
- build-wasm ล้มเหลว: สาเหตุคือ cp wasm_exec.js จาก lib/wasm ซึ่งมีเฉพาะ Go 1.24 ขึ้นไป Go 1.21 เก็บที่ misc/wasm แก้แล้วให้ลองทั้งสองที่
- probe เพิ่ม overlay ให้ logrus: ไฟล์ terminal_js.go เข้าแพ็กเกจ logrus ตอน build ผ่าน -overlay (ไม่แก้ซอร์ส) ยังไม่ได้ยืนยันบน CI ถ้าผ่าน emu/logger และแพ็กเกจที่พึ่งมันควรเปลี่ยนสถานะ
- บล็อก "แกน NDS / entry ทดสอบ (wasm/)" ใน job OTA/APK ของ android.yml live ใช้ go build ./wasm จาก tools/nds-core ซึ่งพังหลัง wasm กลายเป็นโมดูลแยก ไฟล์ staging ไม่มีบล็อกนี้ ต้องลบหรือเปลี่ยนเป็น cd tools/nds-core/wasm
- ขั้นต่อไป: termui (emu/debugger) และ SDL (emu/hw) ตาม DECOUPLE-PLAN.md

## งานค้าง: ผล probe ของ NDS (wasm)
- build-wasm ล้มเหลวรอบแรก (สาเหตุที่น่าจะเป็น: go build โหลดกราฟ dependency ของ go.mod หลักที่มีเวอร์ชันปลอม) แก้แล้วด้วย tools/nds-core/wasm/go.mod (โมดูลแยก ไม่มี dependency) และ cache: false ใน setup-go ยังไม่ได้ยืนยันบน CI
- probe รอบแรก: ผ่าน 9 (รวม emu/fixed ยืนยัน mul128_generic.go คอมไพล์ได้), ล้มเหลว 12 แพ็กเกจ ต้องดู probe.log เพื่อรู้ error จริงก่อนแก้
- probe.log รอบแรก (go1.21.13): ปัญหาที่ 1 คือ pseudo-version สี่ตัวไม่ตรง timestamp VCS (mmap-go, x/exp, x/arch, logrus.v0) แก้แล้วใน tools/nds-core/go.mod ตาม timestamp ที่ Go รายงาน ตัวสุดท้ายที่ค้างอยู่ยังไม่รู้จนกว่าจะรัน probe ใหม่
- ปัญหาที่ 2: emu/hw ใช้ SDL2 (sdl.Window, sdl.Renderer, sdl.Texture, sdl.AudioDeviceID, sdl.SCANCODE_*) และ AudioBuffer ที่มาจาก cgo ไม่มีบน js/wasm (ตามแผน DECOUPLE-PLAN.md)
- ขั้นต่อไป: รัน NDS core (wasm) อีกครั้งเพื่อดู error ที่เหลือหลังแก้ pin แล้วค่อยแก้ emu/hw

## งานค้าง: ผลรายงาน CI รอบล่าสุด (b4418c5)
- GitHub ไม่ให้ระบบอัตโนมัติแก้ .github/workflows ไฟล์ workflow ใหม่ต้องวางไว้ที่ android/ci/ แล้วให้ผู้ใช้อัปโหลดเองไปที่ .github/workflows (ดูคำเตือนใน unpack-zip.yml) android/ci/nds-wasm.yml วางไว้แล้ว
- wasm entry (wasm/) ผ่าน 2604705 ไบต์ แต่เอนจินรากล้มเหลวที่ go.mod: pseudo-version ของ mmap-go, x/exp, x/arch ไม่ตรง timestamp VCS และไม่มี go.sum ต้อง resolve dependency ก่อนเรื่อง SDL (probe ตอนนี้ resolve ใหม่ใน CI เท่านั้น)
- รายงานหน้าแรก: packs/manifest.json และ legacy/NINO_original.html ขึ้น 404 ในบิลด์ที่ใช้งานอยู่ ทั้งสองไฟล์มีอยู่ในซิปนี้ ต้องตรวจว่า bundle ที่สร้างจาก CI รวมโฟลเดอร์นี้หรือไม่
- DB_NAME ที่ซ้ำข้ามไฟล์ถูกเปลี่ยนเป็น SITE_DB_NAME ใน js/site-dl.js แล้ว (ที่เหลือ norm/clip/EpisodicMemory/plain เป็นของเดิม ยังไม่ได้ตรวจ)
- ลายเซ็น APK ยังเป็น debug key จนกว่าจะตั้งกุญแจตาม GUIDE ข้อ 3 (ต้องทำโดยเจ้าของโปรเจกต์)

## งานค้าง: ห้อง NDS, การพิสูจน์แนวทาง HLE (รอบ "เริ่มทำ" ล่าสุด)
- ตรวจแล้ว: tools/nds-core/arm/cpu.go มี hook HLE สำหรับ SWI (swiHle) ใช้ได้เป็นทางเลือก
- พบข้อจำกัดหลัก: tools/nds-core/encryption.go และ gamecard.go ใช้ตารางการเข้ารหัส key1 ที่เก็บใน BIOS ARM7 เพื่อถอดรหัส secure area ของตลับเชิงพาณิชย์ทุกตลับ HLE แก้ส่วนนี้ไม่ได้
- ห้าม: สร้างหรือดึงตาราง key1 ขึ้นมาเอง (ถือเป็นการทำของเทียบเท่า/ย้อนวิศวกรรมข้อมูลลับของ BIOS)
- ผลที่คาดไว้ (ยังไม่พิสูจน์): โฮมบรูว์/ตลับที่ไม่มี secure area อาจเล่นได้โดยไม่ต้องใช้ BIOS ตลับเชิงพาณิชย์ยังต้องใช้ BIOS ARM7 จากเครื่องของผู้ใช้ ARM9 และ firmware อาจไม่จำเป็นถ้า HLE ครอบได้ ต้องทดสอบ
- ข้อจำกัดของสภาพแวดล้อม: ไม่มี Go toolchain ในเครื่องนี้ จึงคอมไพล์ wasm ไม่ได้ และไม่มีตลับเชิงพาณิชย์ให้ทดสอบ
- ตัดสินใจแล้ว: ทางที่ 2 (build wasm ก่อน) เพิ่ม .github/workflows/nds-wasm.yml และ tools/nds-core/build-wasm.sh ยังไม่ได้รันจริง (ไม่มี Go ในเครื่องที่เขียน) และ wasm/ เป็นหน้าทดสอบ ไม่ใช่เอนจิน
  - ขั้นที่ทำแล้ว (ยังไม่ได้คอมไพล์จริง): emu/fixed/mul128_generic.go ให้ mul128/div128 แบบ Go ล้วนสำหรับ wasm (ตรวจตรรกะกับการคำนวณจริงในช่วงที่ IDIVQ รองรับแล้ว) และ job probe-engine ใน nds-wasm.yml คอมไพล์ทุกแพ็กเกจเป็น wasm แล้วรายงานผล
  - แผนการแยก SDL/cgo/termui/JIT อยู่ที่ tools/nds-core/DECOUPLE-PLAN.md ห้ามเริ่มแก้โดยไม่มี probe-summary.txt
  - ขั้นต่อไป: อ่าน probe-summary.txt จาก CI แล้วแก้ทีละแพ็กเกจตาม error จริง (ที่รู้แล้ว: emu/hw ใช้ SDL2 สำหรับเสียงและปุ่ม, emu/debugger ใช้ termui, ndsemu.go เป็น main ของรากผูกกับ SDL, go.sum ยังไม่มีในรีโป)
  - ขั้นต่อไปที่จำเป็นก่อนเอนจินเล่นเกมได้: แยกเอนจินออกจาก SDL2/cgo และ gojit (assembly) ให้คอมไพล์เป็น wasm ได้ แล้วค่อยต่อ artifact เข้า games/nds
- ตัวเลือกที่เสนอไว้ก่อนหน้า (ได้เลือก (ข) แล้ว): (ก) โหมดโฮมบรูว์ด้วย HLE + direct boot ลดช่องนำเข้าเหลือ BIOS ARM7 เฉพาะตลับเชิงพาณิชย์ (ข) เพิ่ม job build wasm ใน CI ก่อน

## ยังไม่ได้ทำ / ต้องทดสอบบนเครื่องจริง (พูดตรงๆ)
- ไม่ได้คอมไพล์ Kotlin/APK ในที่ทำงานนี้ (ไม่มี SDK) CI เป็นตัวคอมไพล์ · บิลด์ APK ครั้งแรกให้ดูล็อก
- ศูนย์ดาวน์โหลดทดสอบกับเซิร์ฟเวอร์จำลองแล้ว (ดาวน์โหลด ตรวจแฮช ลบ) แต่ยังไม่ทดสอบบน GitHub raw จริงในแอป APK (ฐาน URL ใช้ค่า owner/repo/branch จากปุ่ม GH)
- ค้นเว็บ: ไม่ทดสอบกับเครือข่ายจริง (ผู้ใช้สั่งว่าเทสเอง) · ถ้า DuckDuckGo ติด CORS ในแอป ให้เพิ่มเส้นทางผ่านสะพานเนทีฟ http
- รีดีไซน์: เปลี่ยนจานสี/ชุดสไตล์ทั้งแอปแล้ว แต่โครงจอยังเป็นเลย์เอาต์เดิม (แถบแท็บบน) · ขั้นต่อไป: แถบนำทางล่าง หน้าแรกแบบ lobby ที่โชว์สถานะฉาก
- ซื้อฉากใหม่ = ใส่แฟ้มใน packs/ + _pack.json (title, desc, lobby, scene) แล้วรัน make-packs.py
- การ์ดแชทกับห้องฟิล์ม CG (js/chat-card.js, js/cg-library.js, js/mood.js): ยืนยันบนจอจำลอง 390x844 ผ่านแล้ว ยังไม่ได้ดูบนมือถือจริง · การจับอารมณ์ใช้คำสำคัญ (ไม่เรียก API) ยังไม่ได้วัดกับบทสนทนาจริง
- วิดีโอ CG ในการ์ดแชทเล่นต่อจากตำแหน่งเดิมเมื่อห้องแชทวาดใหม่ (ใช้องค์ประกอบ video เดิมซ้ำ) แต่ถ้าเบราว์เซอร์ไม่คงการเล่นเมื่อย้ายองค์ประกอบ อาจเริ่มใหม่ ต้องทดสอบบนเครื่องจริง

## รอบ 2026-11-18 (ปลาย): รีบูตแบบเกม + ตรวจความฉลาดของมิ้ม

### จอรีบูตและป็อปอัพเลเวลอัป (js/level-up.js ใหม่)
- js/ota.js reboot(why): เขียนเครื่องหมาย nino.ota.rebooted แล้วเรียก ninoLevelUp.begin(why) ให้ขึ้นจอ "กำลังอัปเกรด" (มีขั้นตอนและแถบความคืบหน้า) ก่อน api.reload()
- หลังโหลดใหม่ ถ้ามีเครื่องหมายไม่เกิน 10 นาที: แสดง LEVEL UP กลางจอ ตัวเลขนับขึ้นจากเลเวลเดิม (เก็บใน nino.level เป็นจำนวนการอัปเกรด เลเวล = 1 + จำนวน) อนุภาคกระจาย ปุ่มไปต่อ
- ถอยกลับ (why ขึ้นต้นด้วย "back to") แสดง "ถอยกลับแล้ว" ไม่นับเลเวล สลับเวอร์ชัน (use) แสดง "สลับเวอร์ชันแล้ว" ไม่นับเลเวล
- ลดการเคลื่อนไหว (prefers-reduced-motion): ไม่มีแอนิเมชัน แต่ยังแสดงข้อความและเลเวล
- ทดสอบ: tools/test/level-up.test.js (19 ข้อ ในเบราว์เซอร์จริง)
- ข้อจำกัด: ยังไม่มีการทดสอบบนเครื่อง Android จริง การรีบูตจริงของแอปไม่ได้ถูกจำลอง; เลเวลเก็บในเครื่องนี้เท่านั้น

### กฎถาวรที่ผู้ใช้สั่ง (ดูด้านบนสุด)
- ทุกการอัปเดต: เช็ค "NINO unpack zip" (android/ci/unpack-zip.yml) และการรีบูตติดตั้งอัตโนมัติ (ota.js -> level-up.js)

### ความกว้างของการคุย (วัดซ้ำหลังแก้)
- ชุด 30 คำถามหลากหลาย (tests รอบนี้ไม่ได้ใช้ชุดนี้เป็นเกณฑ์): ตอบได้ 15 ข้อ ทุกข้อที่ตรวจดูแล้วถูก ที่เหลือตอบว่าไม่รู้ (ไม่เดา) ก่อนรอบนี้ตอบได้ 14 ข้อ และมี 1 ข้อผิด ("ผัดไทยคืออะไร" ได้เมืองหลวง)
- ความกว้างถูกจำกัดด้วยความรู้ที่มีอยู่ ไม่ใช่กลไก: ความรู้ในคลังเล็ก แหล่งจริงมีแค่ thaipbs-durian (ความเชื่อถือปานกลาง) ต้องเพิ่มแหล่งจริงจึงจะกว้างขึ้น
- tests/breadth-test.js (23 ข้อ) เป็นชุดที่เลือกเอง ใช้กันถอยหลัง ไม่ใช่การวัดความฉลาด

### แก้การจับคู่คล้ายที่ตอบผิด (engine/37-thinker.js)
- ผัดไทยคืออะไร -> เดิมจับ "เมืองหลวงของไทย" เพียงเพราะคำว่าไทย ตอนนี้ต้องมีคำเฉพาะที่หายาก หรือคำในรายการอย่างน้อย 60% อยู่ในคำถาม (การเทียบเป็นบางส่วนของคำ) ผลบนชุด DEV/HELD ตรงกับซิปเดิมทุกข้อ
- เพิ่มชุดคำเล็กๆ ที่ไม่ใช้ในการตัดสินกลาง (FUNCTION_WORDS) ไม่ได้ใช้ในรายการคำทั่วไป (SOFT_WORDS) เพราะเคยทำให้ DEV สองข้อพลาด
- เพิ่ม "มิ้มเป็นใคร" เป็นความรู้ตั้งต้น (05-seed)

### การสร้างคำใหม่ (engine/52-coin.js ใหม่)
- "เสนอคำ <คำราก>": นัก- ชาว- เครื่อง- และ -ศาสตร์ เฉพาะรากที่รู้จักแล้ว ไม่ใช่คำหน้าที่ คำที่เสนอทุกคำติดป้ายว่าเสนอเอง ความหมายมาจากกฎ
- สอนความหมายแล้วคำนั้นเข้าความรู้ ไม่ถูกเสนอซ้ำ คงอยู่หลังโหลดใหม่ (tests/coin-test.js 9 ข้อ)
- ข้อจำกัด: ไม่รู้ชนิดคำ (คำนาม/กริยา) จึงสร้างได้เฉพาะตามกฎ บางคำอาจเป็นคำจริงที่มิ้มยังไม่รู้ ไม่ใช่คำใหม่แท้

### ตัวเลขที่ใช้ตรวจ (ก่อน -> หลัง)
- DEV ท่อจริง 28/31 ผิด 0 (คงเดิม) · HELD ท่อจริง 21/28 ผิด 0 (คงเดิม หลังแก้ผิด 1 ข้อที่เกิดชั่วคราวระหว่างแก้)
- engine-tests 53/53 · nadia 12/12 · learn 12/12 · chat-behavior 20/20 · selfstudy 7/7 · sources 10/10 · coin 9/9 · breadth 23/23

### งานค้าง
- การรีบูตจริงบนเครื่อง Android และการทดสอบบนมือถือ
- แหล่งข้อมูลจริงที่มีนิยาม (ผู้ใช้ต้องให้ลิงก์หรือไฟล์)
- เชื่อม GitHub กับ claude.ai (Settings -> Connectors) เพื่อให้ "NINO unpack zip" ทำงานอัตโนมัติ หรือวางซิปที่รากโปรเจกต์แล้วสั่งเวิร์กโฟลว์เองใน Actions
- การตัดสินใจโมเดลภาษาในเครื่อง (ขนาดดาวน์โหลด กฎเครือข่าย ★3 WebGPU) ยังรอผู้ใช้

## รอบ 2026-11-18 (ท้าย): โมเดลภาษาในเครื่องเป็นทางสำรองแชตโค้ด/โรลเพลย์
> ถูกแทนที่แล้วในรอบ 2026-11-19: ตอนนี้มีไฟล์เดียว Q2_K และปุ่มอยู่ในแท็บ LLM ของคอนโซล (ดูหัวข้อท้ายไฟล์)

ผู้ใช้เลือกใช้โมเดลสำเร็จรูป (ไม่ฝึกเอง เพราะเครื่องนี้ไม่มี GPU ติดตั้ง PyTorch ไม่ได้ และบัญชีนี้ปิดการติดตั้งแพ็กเกจ) และต่อมาสั่งให้ใช้โมเดลจิ๋วตัวเดียว ไม่เกิน 100 MB
- โมเดล: SmolLM2 135M Instruct จาก bartowski/SmolLM2-135M-Instruct-GGUF ใบอนุญาต apache-2.0 ต้นทาง HuggingFaceTB/SmolLM2-135M-Instruct (ตรวจจาก Hugging Face API แล้ว) มีสองไฟล์: Q4_0 91,893,088 ไบต์ (ค่าเริ่มต้น) และ Q4_K_M 105,454,432 ไบต์ (ตามคำขอของผู้ใช้ให้เก็บไว้ด้วย)
- ป๊อปอัพมีตัวเลือกไฟล์ การยินยอมแยกตามไฟล์ เปลี่ยนไฟล์ระหว่างดาวน์โหลดไม่ได้
- ตัวเลือกอื่นที่ตรวจแล้วแต่ไม่ใช้: Q4_K_M 105,454,432 ไบต์ (เกิน 100 MB) · Q2_K 88,202,080 ไบต์ (คุณภาพแย่กว่า Q4_0 มาก) · SmolLM2-360M Q8_0 386,404,992 ไบต์ · Qwen2.5-0.5B Q4_K_M 491,400,032 ไบต์ (รุ่นแรก ถูกแทนที่)
- ตัวรัน: @wllama/wllama@3.8.1 จาก jsdelivr (เผยแพร่ 2026-10-02 ตรวจจาก registry แล้ว; 3.13.0 เผยแพร่ 2026-11-08 ใหม่เกินเกณฑ์ 2 สัปดาห์จึงไม่ใช้)
- js/local-llm.js (ใหม่): ยินยอมก่อนดาวน์โหลด · ค่าเริ่มต้นปิด · ป๊อปอัพบอกขนาดและใบอนุญาต · ลบได้ · จำการยินยอมหลังรีโหลดแล้วโหลดเองในครั้งถัดไป · ตัดข้อความยาวให้พอดีบริบท 2048
- js/llm-providers.js: geminiGenerate รับ noLocal; เมื่อไม่มี API Key และโมเดลพร้อม จะตอบจากโมเดลในเครื่อง
- mim/mim.js: พี่นาเดียร์ได้ฟังก์ชันที่ส่ง noLocal เสมอ มิ้มและนาเดียร์ไม่ใช้โมเดลในเครื่อง
- ★3 แก้แล้ว (ผู้ใช้อนุมัติ) และ ★42 บอกโมเดลปัจจุบัน · DECISIONS.md มีหมายเหตุการกลับการตัดสินใจ
- ทดสอบ: tools/test/local-llm.test.js 33 ข้อ ด้วยตัวปลอมของ wllama

ข้อจำกัดที่ยังไม่ได้ยืนยัน (สำคัญ):
- ยังไม่มีการรันโมเดลจริง: บัญชีนี้ปิดเครือข่ายดาวน์โหลดโมเดลและตัวรันไม่ได้
- โมเดล 135 ล้านพารามิเตอร์ตอบได้จำกัดมาก โดยเฉพาะภาษาไทยและโค้ดที่ซับซ้อน ยังไม่ได้วัดคุณภาพจริง
- ยังไม่รู้ว่า WebView ของ APK ยอมให้ import() จาก jsdelivr และ WASM ทำงานหรือไม่ (ต้องทดสอบบนเครื่องจริง)
- ไม่มี COOP/COEP จึงรันเธรดเดียว (ช้ากว่า)
- ไฟล์แคชของเบราว์เซอร์ไม่ถูกล้างเมื่อกดลบ ต้องล้างเอง

ทดสอบบนมือถือ: เปิดแชตโค้ดโดยไม่ตั้ง API Key ส่งข้อความ -> ป๊อปอัพขึ้น -> ยืนยันดาวน์โหลด (ควรใช้ Wi-Fi) -> เมื่อโหลดเสร็จลองถามอีกครั้ง แล้วแจ้งผลกลับมา (เวลาโหลด ความเร็วตอบ คุณภาพคำตอบ ข้อความผิดพลาด)

## รอบ 2026-11-18 (ค่ำ): วิจัยโมเดลภาษาที่เราสร้างเอง (research/llm/)

- ผู้ใช้เปลี่ยนแนวทาง: ไม่เอาโมเดลสำเร็จรูปภาษาอังกฤษ ให้สร้างโมเดลเองและรองรับภาษาไทย (ยังไม่เข้าแอป)
- ทำแล้ว: โมเดลตัวอักษร MLP ใน numpy เขียน backprop เอง Adam ควอนไทซ์ int8 รายคอลัมน์ · test_charlm.py 6 ข้อ (gradient check ผ่านที่ค่าต่างสัมพัทธ์ < 1e-5)
- ผลบนข้อความไทยในรีโป 160,780 ตัวอักษร: unigram 6.353, bigram 4.659, MLP 3.989 bits/char (ดีที่สุดที่ epoch 16 แล้ว overfit), int8 3.993
- รายละเอียดและขั้นต่อไปดูที่ research/llm/README.md
- ข้อจำกัดหลัก: ข้อมูลน้อยและเป็นโดเมนเดียว ยังไม่มี attention ยังไม่ได้วัดการตอบคำถาม
- ซิปรอบก่อนหน้าที่ตรวจแล้วคือ round 19 (SmolLM2 Q4_0 และ Q4_K_M) ยังคงเป็นตัวที่ส่งผู้ใช้

## รอบ 2026-11-19: โมเดล Q2_K ในแท็บ LLM ของ >_ และทักษะกฎตายตัวของมิ้ม

ผู้ใช้สั่ง: ทำงานค้างให้เสร็จ, เพิ่มระบบโหลดโมเดลใน >_ (ปุ่มรูปผี) ใช้ไฟล์เดียว Q2_K 88 MB

### ทำแล้ว
- js/local-llm.js เขียนใหม่: โมเดลเดียว Q2_K 88,202,080 ไบต์ (ตรวจกับ HF API แล้ว) ยินยอมแยกตามรหัสโมเดล, mount(el) วาดลงแท็บ LLM, ความปลอดภัยการโหลด 3 ข้อ (เครื่องหมายใน sessionStorage ที่ทำให้รอบถัดไปไม่โหลดเองหลังโหลดค้างกลางคัน, ตัวจับเวลาไม่มีความคืบหน้า 90 วินาที ที่ปฏิเสธ load() ที่รออยู่, ตรวจ RAM ต่ำกว่า 2 GB), ข้อความหน่วยความจำไม่พอเป็นภาษาไทย
- js/console-ui.js: แท็บที่ห้า LLM มีไอคอนผี (SVG ข้อความคงที่)
- js/llm-providers.js: ใช้ canAutoLoad()/interrupted() แทน consented() ตรงจุดเรียกโมเดลในเครื่อง
- บั๊กที่เจอระหว่างเทสต์: ตัวจับเวลาค้างไม่ปฏิเสธ load() ที่ผู้เรียกรอ จึงค้างตลอด แก้แล้ว
- tools/test/local-llm.test.js เขียนใหม่ 44/44 (ขั้นต่ำ 36)
- ทักษะกฎตายตัวใหม่ mim/engine/53-skills.js (ทำงานใน ChatNode.handle ก่อนค้นความรู้ ความปลอดภัยทำงานแม้ปิดระบบ): เลขคณิต (อ่านจากข้อความดิบ เพราะ normalize ตัด * = × ออก), วันที่สัมพันธ์ (ใช้นาฬิกาเครื่อง), คำตรงข้าม, อารมณ์, คำชม/คำด่า, นาเดียร์, นิทาน, ข้อความทำร้ายตัวเอง (1323, 1669)
- mim/tests/skills-test.js 28/28 (ขั้นต่ำ 24) รวมการทดสอบผ่าน ChatNode ทั้งเปิดและปิดระบบ
- ความรู้ตั้งต้น 5 ข้อที่เป็นความจริงแน่นอนใน 05-seed.js
- verify-all.sh: relabel ขั้น LLM และเพิ่มขั้น skills-test
- MANUAL_TH.md: ★42 เขียนใหม่ (Q2_K เท่านั้น) และเพิ่ม ★43 (ทักษะกฎตายตัว) · DECISIONS.md บันทึกรอบนี้ไว้บนสุด

### วัดผล (คำถาม 31 ข้อเดียวกัน ผ่าน ChatNode.handle: scratchpad/probe/chat-probe.js)
- ก่อน (รอบ 20): ตอบได้ถูกต้อง 8, ตอบผิด 4 (ปัญญาคืออะไร, ไม่สบายใจเลย, แล้วอันนั้นล่ะ, ต้มไข่ทำยังไง), ไม่รู้แล้วขอให้สอน 19
- หลัง (รอบ 21): ตอบได้ถูกต้อง 25, ตอบผิด 4 (ปัญญาคืออะไร, แล้วอันนั้นล่ะ, ต้มไข่ทำยังไง, ข้าวผัดทำยังไง), ไม่รู้แล้วขอให้สอน 2 (ทุเรียนอร่อยไหม, ชอบกินอะไร)
- ข้าวผัดทำยังไง เป็นการถอยหลัง: รอบ 20 ขอให้สอน ตอนนี้ตอบจากเส้นทางความหมายผิดเป็นสูตรผัดไทย เกิดจากคำศัพท์ตั้งต้นใหม่ที่เปลี่ยนเส้นทางกราฟ (37-thinker: _compose) ยังไม่ได้แก้
- ต้มไข่ทำยังไง ผิดตั้งแต่รอบ 20 (ต้มยำ) สาเหตุเดียวกัน
- ตัวเลขนี้วัดชุดคำถาม 31 ข้อเท่านั้น ไม่ใช่การวัดความฉลาดทั้งหมด

### ยังไม่ได้ทำ / ต้องรู้
- (ปิดแล้ว) การผสาน LLM เข้ามิ้ม (โหมด 1) ทำแล้วในรอบ 22-24 ตามคำสั่งผู้ใช้ ไม่ต้องรออนุมัติซ้ำ · ★3 ★44 ★45 บอกขอบเขตไว้แล้ว
- "ปัญญาคืออะไร" ตอบเป็นปัญญาประดิษฐ์ (จับคู่ผิด) ยังไม่แก้ · "แล้วอันนั้นล่ะ" ยังทวนหัวข้อเดิม · เส้นทางกราฟ (_compose) ตอบผิดได้ เช่น ข้าวผัด/ต้มไข่ ต้องจำกัดเกณฑ์ใหม่และรัน eval gate
- เวิร์กโฟลว์ "NINO unpack zip" ยังรันไม่ได้ (ไม่มีบัญชี GitHub เชื่อมต่อ)


## รอบ 2026-11-19 (ต่อ): ตรวจการไหลของคำตอบ 3 ชั้น และโหมด 1 รวมกับมิ้ม

ผู้ใช้สั่ง: ตรวจว่าโค้ด โรลเพลย์ และมิ้มทำถูกต้องไหม และทำโหมด 1 ของ Q2_K ให้เป็นมิ้ม (ล้างสมอง)

### ทำแล้ว
- js/local-llm.js: โหมดการใช้ (nino.llm.mode) mim = โหมด 1, plain = โหมด 2 (ค่าเริ่มต้น) มีปุ่มสลับในแท็บ LLM
- js/llm-providers.js: โมเดลในเครื่องถูกใช้เฉพาะเมื่อส่ง localOk: true (แก้บั๊กที่งานเสริมอย่างตั้งชื่อหัวข้อ สรุปโน้ต amongai ใช้โมเดลด้วย) modes-session.js (โค้ด/โรลเพลย์) และ focus-chat.js (แชตหลัก) ส่ง localOk ให้เท่านั้น
- js/mim-llm.js (ใหม่): โหมด 1 ดึงความรู้ของมิ้มเป็นข้อมูลอ้างอิง (น้ำหนักคู่ตัวอักษรที่หายาก ตัดคำประกอบ ต้องตรงอย่างน้อย 3 คู่และ 0.45) ให้โมเดลตอบด้วยบุคลิกมิ้มที่อุณหภูมิ 0.3 แล้วตรวจก่อนแสดง (ห้ามชื่อโมเดลอื่น ความยาว ความคล้ายกับข้อมูลอ้างอิง 75%)
- mim/mim.js: ใน chat.out ถ้า kind = fallback และเลือกโหมด 1 จะถามโมเดลก่อนแสดง ถ้าไม่ผ่านแสดงคำตอบเดิมพร้อมเหตุผล
- ★3 ปรับใหม่ ★42 ปรับ ★44 (โหมด 1) และ ★45 (ลำดับชั้น) เพิ่มแล้ว
- ทดสอบ: tools/test/mim-llm.test.js 19/19 (ขั้นต่ำ 14) · tools/test/mim-llm-popup.test.js 8/8 (ขั้นต่ำ 6, เบราว์เซอร์) · tools/test/local-llm.test.js 45/45 (ขั้นต่ำ 36) · ผ่านทั้งหมดรวม verify-all

### ตรวจการไหลของคำตอบ (ผลจริง)
- ชั้น 1 มิ้ม: ถูกต้อง ไม่เรียกโมเดล
- ชั้น 2 Q2_K: เดิมรวมงานเสริมด้วย แก้แล้ว
- ชั้น 3 API (พี่นาเดียร์): แนบความรู้ของมิ้มที่ใกล้คำถามไปด้วย ตามการตั้งค่าเดิมที่ผู้ใช้ยืนยันแล้ว (รอบ 2026-11-19 ต่อ 5 ผู้ใช้ชี้ว่าการตัดออกเป็นการเข้าใจบริบทผิด)

### ยังไม่ได้ทำ / ข้อจำกัดที่ต้องรู้
- "ล้างสมอง Q2_K ให้สมบูรณ์แบบ" ทำไม่ได้ในแซนด์บ็อกซ์ (ไม่มี PyTorch, GPU, น้ำหนักแบบเต็ม และอินเทอร์เน็ต) โหมด 1 เป็นการควบคุมด้วยบริบทและตัวตรวจ ไม่ใช่การเทรนใหม่
- ความรู้ของมิ้มประมาณ 78 รายการ น้อยเกินไปสำหรับการเทรนและยังครอบคลุมได้น้อย โหมด 1 จึงมักตอบไม่ได้
- ตัวดึงความรู้ยังดึงข้อมูลไม่ตรงได้บ้าง (เช่น แมวกินอะไร → หิวข้าว) ตัวตรวจคำตอบจึงเป็นเพียงฮิวริสติก
- โมเดลยังไม่ได้ทดสอบบนมือถือจริง
- เส้นทาง _compose ยังตอบผิดได้ (ข้าวผัด ต้มไข่)
- เส้นทางที่เลือกเปิดการทดสอบโหมด 1 ในหน้ามิ้มจริงยังไม่ได้เห็นคำตอบจากโมเดลผ่านเส้นทางนั้นโดยตรง (ทดสอบผ่านหน่วยทดสอบ mim-llm.test.js แทน)

## รอบ 2026-11-19 (ล่าสุด): โหมด 1 ใช้ความรู้มิ้ม 100% และชั้นโค้ด

ผู้ใช้สั่ง: ห้ามล้างสมองมิ้ม ล้างโหมด 1 ของ Q2_K ให้ใช้ความรู้ของมิ้ม 100%

### ทำแล้ว
- mim/engine/37-thinker.js: คำถามเช่น การ ยังไง อะไร ไม่นับเป็นคำเฉพาะ กฎคำเฉพาะใช้เฉพาะคำที่พิมพ์จริง (ไม่รวมคำที่ขยายจาก _containing) ตรวจแล้ว: DEV 28/31, HELD 21/28, NEG 0 ผิด, engine-tests 53/53
- js/mim-llm.js: MIN_GROUND 0.95, MIN_VERBATIM_SCORE 0.6, sameTopic (แกนคำถามต้องอยู่ในคำถาม), QUESTION_FILLER เพิ่ม "ทำอย่างไร" "อย่างไร", retrieveScored, answer() คืน source 'model' หรือ 'verbatim'
- mim/mim.js: ป้ายโหมด 1 แยกแหล่ง ไม่มีคำว่า "ยังไม่ยืนยัน" อีกแล้ว
- js/local-llm.js: checkCode และ CODE_RULES ใน generate ตรวจข้อความดิบก่อน cleanResponse ข้อความแผงโหมดอัปเดต
- ทดสอบ: tools/test/mim-llm.test.js 29/29 (ขั้นต่ำ 29), tools/test/mim-llm-popup.test.js 8/8, tools/test/local-llm.test.js 49/49 (ขั้นต่ำ 49), tools/test/local-code-guard.test.js 15/15 (ขั้นต่ำ 12, เพิ่มใน verify-all)
- MANUAL: ★44 ปรับ, ★46 (100%), ★47 (ชั้นโค้ด)
- DECISIONS.md: ส่วนบนสุดของรอบนี้

### ข้อจำกัดที่ต้องรู้
- การ "ล้างสมอง" ทำที่ชั้นผลลัพธ์ ไม่ได้เปลี่ยนน้ำหนักโมเดล คำตอบของโหมด 1 ถูกควบคุมให้มาจากคลังของมิ้มทั้งหมด แต่โมเดลยังอ่านคำสั่งอย่างเดียว
- ความรู้มิ้มยังน้อย (ประมาณ 78 รายการ) ถ้าไม่มีรายการที่ตรงแกนคำถาม โหมด 1 จะตอบว่ายังไม่รู้
- การค้นยังผิดได้: "แมวกินอะไร" ได้คะแนน 0.53 (ต่ำกว่า 0.6 จึงไม่ใช้คำตอบตรง) และยังไม่มีคำตอบที่ถูก
- ยังไม่ได้ทดสอบโมเดลบนมือถือจริง และยังไม่ได้ทดสอบ WebAssembly ในแอป Android

### ขั้นต่อไป
- รัน verify-all บนซอร์สและบน NINO ที่แตกไฟล์แล้ว แล้วส่ง NINO.zip
- ตรวจ android/ci/unpack-zip.yml และ js/ota.js → js/level-up.js ตามกฎที่ตั้งไว้

### ต่อ: ให้โหมด 1 ส่งเสริมการเติบโตของมิ้ม
- js/mim-llm.js: answer() คืน entry (รายการที่ตรง) ทั้งสองแหล่ง
- mim/mim.js: learnButton "ใช่ ตอบตรง ให้มิ้มจำ" บนฟองของโหมด 1 เรียก E().Learn.teach(คำถาม, คำตอบเดิมของรายการ) ไม่ใช่ข้อความของโมเดล
- ทดสอบ: mim-llm 30/30 · mim-llm-popup 12/12 (รวมลูปจำแล้วถามซ้ำโดยไม่เรียกโมเดล)
- MANUAL ★48

### รอบ 2026-11-19 (ต่อ 2): เล่นกับมิ้มจริง แก้จุดที่ไม่เมคเซ้น
- mim/engine/37-thinker.js: fitsQuestion (กี่ต้องมีตัวเลข) กับ recipeFits (ทำยังไง/กี่ ใช้เฉพาะเส้นทาง composed) และ RECIPE_SKIP
- mim/engine/32-intent.js: กฎ self_origin, self_model, sleep, hot, dislike
- mim/engine/05-seed.js: ไทยมีกี่ภาค, ภาคเหนือมีกี่จังหวัด, ปัญญาคืออะไร
- mim/engine/20-store.js + 50-chat.js: qgaps (คำถามทั้งข้อที่ตอบไม่ได้ สูงสุด 30) จดตอน fallback และออกเมื่อสอนแล้ว
- mim/mim.js + mim.css: ปุ่ม "สอนเรื่องนี้" บนฟอง fallback และรายการคำถามในช่องสอน
- ทดสอบ: gaps-test 8/8 (ใหม่), play-test 20/20 (ใหม่), mim-llm-popup 15/15, DEV 28/31, HELD 21/28, NEG 0 ผิด
- MANUAL ★49, DECISIONS (ส่วนต่อ 2)

### รอบ 2026-11-19 (ต่อ 3): related, ประตูตรวจ CI, unpack workflow
- mim/engine/37-thinker.js: kind 'related' ก่อน fallback สุดท้าย (nearEntry จากเส้นทาง composed หรือผู้สมัครอันดับต้นที่มีคำหายากร่วม) ownWords ใช้เฉพาะคำหายาก
- mim/engine/50-chat.js: จดคำถามทั้ง fallback และ related
- mim/mim.js: related มีปุ่มสอนเรื่องนี้
- tools/ci-gate.sh (ใหม่): ประตูตรวจแบบไม่ใช้เบราว์เซอร์ 31 ขั้น รันทุกขั้นแล้วสรุป; ลงทะเบียนใน file-roles.json
- android/ci/unpack-zip.yml: ตรวจด้วย ci-gate.sh ก่อน commit, ไม่ commit ซิปรุ่นเก่า, แสดง sha256 ของซิป
  - ต้องอัปโหลดไปที่ .github/workflows/unpack-zip.yml ด้วยตนเอง (GitHub ไม่ให้ระบบอัตโนมัติแก้ workflow)
- ทดสอบ: play-test 20/20 (ข้าวผัดเป็น related), chat-behavior 20, engine 53, eval DEV 28 / HELD 21 / NEG 0
- MANUAL ★50, ★51; DECISIONS ส่วนต่อ 3

## รอบ 2026-11-19 (ต่อ 4): ค้นเว็บหาคำตอบเข้าถาดรอยืนยัน
- ผู้ใช้ตั้งคำถามว่าทำไมความรู้มิ้มแคบ ใช้ระบบค้นของ NINO เอง ผู้ใช้อนุมัติแผน
- ทำแล้ว: mim/engine/54-webcand.js (ดึงนิยามจากผลค้นที่ชื่อตรงคำถาม พักเป็นผู้สมัคร ยืนยันแล้วจึงจำพร้อม src/trust) · ปุ่ม "ค้นเว็บหาคำตอบ" บนฟอง fallback (เฉพาะตอนสวิตช์ค้นเว็บเปิด) · ถาด "รอยืนยันจากเว็บ" ในช่องสอน (ยืนยัน / ทิ้ง / ยืนยันทั้งหมด) · store.candidates บันทึกคงอยู่หลังโหลดใหม่ · แหล่ง trueplookpanya-mars (2 บรรทัด, medium)
- ไม่ทำ: ไม่ดึงเข้าคลังเอง ไม่ให้โหมด 1 ตอบจากผู้สมัคร ไม่เรียก Google/Gemini เพิ่มจากเดิม
- ทดสอบ: webcand-test 16/16 · mim-web-lookup (browser, ผลค้นปลอม) 11/11 · sources 10/10 · eval DEV 28/31 HELD 21/28 NEG 0 (เท่าเดิม)
- ยังค้าง: (1) ทดสอบกับ Wikipedia จริงในเครื่อง (2) เพิ่มแหล่งภาษาไทยที่ใช้ได้ โดยเฉพาะหมวดแมว (3) ผู้ใช้ควรลองกดค้นเว็บแล้วดูว่าผู้สมัครตรงไหม
- MANUAL ★52, DECISIONS ส่วนต่อ 4

## รอบ 2026-11-19 (ต่อ 5): ปิดโน้ตค้าง ไม่รอคำอนุมัติซ้ำ และจัดอันดับแหล่งตามความหายาก
- ผู้ใช้ชี้ว่าโน้ตเก่าเรื่องผสาน LLM ยังบอกให้รออนุมัติทั้งที่ทำเสร็จแล้ว เป็นคอขวด จึงปิดโน้ตนั้นและแก้ HANDOFF ทุกจุดที่บอกให้รอ
- พี่นาเดียร์ (mim/nadia.js): ทดลองตัดความรู้ของมิ้มออกจากคำสั่ง แต่ผู้ใช้ชี้ว่าไม่ได้ต้องการให้ตัด จึงย้อนกลับเป็นเหมือนเดิม (แนบความรู้ที่ใกล้คำถาม และนับ usedKnowledge) ไม่มีการเปลี่ยนแปลงไฟล์นี้ในรอบสุดท้าย
- การอ่านจากแหล่ง (mim/engine/49-sources.js openBook): จัดอันดับตามความหายาก (idf) ของคำในคำถามเมื่อความครอบคลุมเท่ากัน เขียนใหม่จากแนวคิด
- ทดสอบ: nadia-test 12/12 · sources-test 11/11 (เพิ่มการจัดอันดับ) · webcand-test 16/16 · engine 53 · chat-behavior 20 · play-test 20/20 · gaps 8/8 · learn 12 · coin 9 · selfstudy 7 · skills 28 · breadth 23

## รอบ 2026-11-20: ปุ่มห้องเรียนจากข้อความที่พิมพ์
- เพิ่มปุ่ม "ห้องเรียน" ข้างปุ่มเว็บในแถบพิมพ์ ใช้ร่วมกันในโหมดโค้ดและโรลเพลย์ (js/classroom.js: openWith, mountChip) และปุ่มในช่องพิมพ์ของมิ้ม (mim/mim.js: #mim-classroom)
- กดแล้วส่งข้อความที่พิมพ์เข้าห้องเรียนทันทีและห้องเรียนทำงานเบื้องหลัง (เรียก go() เดิมผ่านปุ่มเริ่มที่ซ่อนอยู่) หน้าห้องเรียนไม่เปิดทับแชท หน้าแชทไม่สลับ ข้อความในช่องพิมพ์ไม่ถูกล้าง
- ชิปมุมจอ "ห้องเรียน <เปอร์เซ็นต์>" ใช้เปิดดูหน้าห้องเรียนที่กำลังทำงาน
- ปุ่มเว็บเดิมในแชทหลักยังอยู่ทุกอย่าง
- ทดสอบ: tools/test/classroom-open.test.js 16/16 (เบราว์เซอร์) ครอบคลุมโค้ด โรลเพลย์ มิ้ม การทำงานเบื้องหลัง ชิป และช่องว่าง
- ยังค้าง: ผู้ใช้รายงานว่าปุ่มเว็บในโหมดโค้ดและโรลเพลย์ค้นไม่ได้ ปุ่มห้องเรียนใหม่เป็นทางเลี่ยง ยังไม่ได้แก้ต้นเหตุของปุ่มเว็บ
- MANUAL ★54


## รอบ 2026-11-20 (ต่อ): เพลย์ลิสต์ กรอบวิดีโอ และปุ่มขยายจอ
- ปุ่มเพลง (js/music.js) รับลิงก์เพลย์ลิสต์ของ YouTube ได้แล้ว (youtube.com/playlist?list=…, watch?list=… ที่ไม่มี v) และเล่นผ่าน videoseries embed
- กรอบวิดีโอยึดขอบซ้ายที่หนีบให้อยู่ในจอ (เว้น 10px) วางใต้ปุ่ม ถ้าไม่มีที่จึงวางเหนือปุ่ม
- ปุ่มขยายจอ (ไอคอนมุมทั้งสี่) สลับ 340px กับ 480px และจำค่าไว้ คงอัตราส่วน 16:9
- ทดสอบ: music-playlist (ไม่ใช้เบราว์เซอร์) 30/30 · music-frame (เบราว์เซอร์จริง 360/390/412px) 29/29 · music (เบราว์เซอร์) 10/10 · music-logic 46/46
- ลงทะเบียนใน verify-all.sh (สองเทสต์เบราว์เซอร์ และหนึ่งเทสต์ไม่ใช้เบราว์เซอร์) และ ci-gate.sh (music-playlist)
- ยังไม่ได้ตรวจบนเครือข่ายจริงกับ YouTube: การรายงาน playlistIndex/playlist ของเครื่องเล่นยืนยันไม่ได้จากที่นี่ ต้องลองบนเครื่องจริง
- ยังค้างจากรอบก่อน: ปุ่มเว็บในโหมดโค้ดและโรลเพลย์ (ยังไม่แก้ต้นเหตุ), ทดสอบ Android WebView จริง, ผู้ใช้ต้องอัปโหลด android/ci/unpack-zip.yml ไป .github/workflows เอง
- MANUAL ★55, DECISIONS ส่วนต่อ (เพลย์ลิสต์ กรอบวิดีโอ ขยายจอ)

## r39 · เมนูโหนดแนว Sci-fi ใน >_
- ปุ่มรูปเมนู (#nd-menu) อยู่หัว >_ กดแล้วปุ่ม 8 ตัว (Aa ฟอนต์, Local AI, ตรวจสอบเว็บบ้าน, ห้องเรียน, ห้องสมุด, CG, + สร้าง Skill.md, Console) สไลด์ออกมาเป็นวงโคจร 3 มิติ หมุนช้าๆ พร้อมเส้นเชื่อม กดอีกครั้งสไลด์กลับ
- โค้ด: js/drawer-orbit.js (โหลดเป็นสคริปต์สุดท้ายใน index.html) ปุ่มเดิมของแต่ละโมดูลถูกย้ายชั่วคราวเข้าวงโคจรและทิ้ง comment ไว้ที่ตำแหน่งเดิม เมื่อปิดจะวางกลับพร้อม style เดิม
- ทุกปุ่มยังทำงานเหมือนเดิม และ insertBefore ของโมดูลอื่นไม่เปลี่ยน ไม่แตะ localStorage (ตรวจด้วยการเทียบค่าก่อน/หลัง)
- สไตล์ >_ ใหม่: ธีมสีฟ้าไซเบอร์ + อำพันย้อนยุค มีเส้นสแกน ปุ่มมุมตัด สถานะใช้ฟอนต์โมโน
- ทดสอบ: tools/test/drawer-orbit.test.js (เบราว์เซอร์) 32/32 ลงทะเบียนใน verify-all.sh
- ข้อมูลสถานะ (#nd-scan) ซ่อนชั่วคราวระหว่างเปิดวงโคจร และกลับมาเมื่อปิด

## r40 · โมเดลในเครื่องสองตัวให้เลือก (Gemma 270M และ Qwen2.5-0.5B)
- js/local-llm.js: MODELS มีสองรายการ (Gemma 3 270M IT IQ2_XXS ค่าเริ่มต้น และ Qwen2.5-0.5B Q2_K) setModel เปลี่ยนโมเดล (ไม่ได้เมื่อกำลังดาวน์โหลด) คีย์ nino.llm.model จำการเลือก
- แท็บ LLM มีปุ่มเลือกโมเดลสองปุ่มแสดงขนาดของแต่ละตัว ข้อความอธิบายตามโมเดลที่เลือก
- การเปลี่ยนโมเดลปิดตัวรันเดิมและล้างสถานะ เช่น โหลดค้าง จึงไม่มีผลค้าง
- แก้ระหว่างทำ: ค่าโหลดเดิมค้างหลังโหลดสำเร็จทำให้โหลดโมเดลใหม่ไม่ได้ และ window.NINOLocalLLM.MODEL ค้างค่าแรก ทั้งสองแก้แล้วและมีการทดสอบครอบคลุม
- ทดสอบ: tools/test/local-llm.test.js 64/64 (ตัวปลอม wllama)
- ยังไม่ได้ทดสอบโมเดลจริง: แซนด์บ็อกซ์ไม่มีอินเทอร์เน็ตสำหรับโหลดไฟล์จาก Hugging Face
- ตัวตรวจชื่อโมเดลและบริษัท (FORBIDDEN_ID) ไม่เปลี่ยน เพราะใช้กับบุคลิกของมิ้มด้วย

## r41 · ศูนย์กลาง LLM: เส้นทาง, ความเร็ว, log, ตรวจระบบ, ทดลองถาม
- js/llm-hub.js (โหลดสุดท้าย) ห่อ geminiGenerate ชั้นนอก เลือกเส้นทางได้สามแบบในแท็บ LLM ของคอนโซล: อัตโนมัติ (ค่าเดิม: API ก่อน แล้วโมเดลเมื่อไม่มีคีย์) · API อย่างเดียว (โมเดลถูกปิด ไม่มีคีย์ = ไม่ตอบ) · โมเดลในเครื่องอย่างเดียว (API ถูกปิด)
- พี่นาเดียร์ (noLocal) ใช้ API เสมอ โมเดลไม่ถูกเรียก มิ้มทำงานเองโดยไม่มี LLM ตามเดิม
- ความเร็ว: คิวอนุกรมให้โมเดลตัวเดียว · อุ่นเครื่องหนึ่งครั้งหลังโมเดลพร้อม · แคชคำตอบเฉพาะอุณหภูมิไม่เกิน 0.2 (ในหน่วยความจำ 10 นาที 30 รายการ) · พรีเซ็ต "เร็ว" ตัดคำตอบเป็น 200 โทเคนและบริบท 1800 ตัวอักษร (ปกติ 512 และ 6000)
- log: ทุกการเรียกบันทึกเวลา ทาง โทเคนโดยประมาณ ผลสำเร็จ และข้อผิดพลาดสั้นๆ ไม่บันทึกข้อความของผู้ใช้ เก็บที่ nino.llm.log สูงสุด 80 รายการ คัดลอกหรือล้างได้
- ตรวจระบบ: WebAssembly, หน่วยความจำ, เธรด, เครือข่าย, API (Gemini ทดสอบจริงด้วย testModel, Local AI ด้วย ping), โมเดล (ยินยอม พร้อม และทดสอบตอบจริงหนึ่งครั้ง), เส้นทางที่ใช้ตอนนี้ และสถิติ
- ทดลองถาม: ส่งคำถามผ่านทางเดียวกับแอป แสดงคำตอบ ทาง และเวลา
- โมเดลในเครื่องยังแสดงคำตอบทีเดียวตอนจบ เพราะต้องผ่านการตรวจคำตอบก่อนส่ง (ไม่มีการสตรีม) ตัวรัน wllama 3.8.1 ยังไม่ยืนยันการสตรีมแชต
- ตัวเลขความเร็วบนมือถือจริงยังไม่มี (แซนด์บ็อกซ์ไม่มีโมเดลจริง) ต้องดูจาก log บนเครื่องจริง
- ทดสอบ: tools/test/llm-hub.test.js 54/54 (ตัวปลอม wllama) ลงทะเบียนใน verify-all และ ci-gate

## รอบ 2026-12-19: Terminal Agent อ่าน Repository ผ่าน GitHub
- PR #168 (`work/terminal-github-read-agent-2026-12-19`) เชื่อม Terminal Agent ใน `js/term.js` กับ GitHub Agent ผ่าน `GH: <tool> {JSON}` เพื่อให้ Gemini อ่าน Repository จริงผ่าน GitHub API แทนการพึ่ง Shell ที่จำกัดอยู่ในพื้นที่ส่วนตัวของแอป
- อนุญาตเฉพาะ read tools: `gh_tree`, `gh_outline`, `gh_read`, `gh_grep`, `gh_history`, `gh_multi_read`, `gh_read_func`, `gh_diagnose`; ไม่เพิ่มทางเขียนไฟล์/commit ผ่าน GH directive และยังคงการยืนยัน RUN เดิม
- เพิ่มการจำกัดขนาด/ช่วงอ่าน, continuation สำหรับบรรทัดยาว, marker เมื่อผลอ่านถูกตัด, history trimming ที่รักษาคำเตือน, stale-state checks ระหว่างอ่าน และการจัดการเครือข่ายที่ retry เฉพาะ GET/HEAD หนึ่งครั้ง
- เพิ่ม `tools/test/term-agent-github.test.js` และลงทะเบียนใน `tools/verify-all.sh`; mock ครอบคลุม tree/read, long-line continuation, GH/RUN isolation, ไม่มี GitHub config, เครือข่ายล้มเหลว/กู้คืน, เปลี่ยน branch HEAD/Tree เพื่อยืนยันว่าอ่านเนื้อหา commit ใหม่แทน cache เก่า และ Blob 404 ที่ต้องรายงานข้อผิดพลาดโดยไม่ fallback ไป Shell
- ตรวจใน session: JavaScript syntax ผ่านสำหรับ `github-agent.js`, `js/term.js`, `tools/test/term-agent-github.test.js` และ `tools/test/harness.js`; ตรวจว่าชุดทดสอบลงทะเบียนใน verify-all; code review พบและแก้ assertion ที่เดิมนำ query string ไปเทียบกับ pathname โดยแยกบันทึก `pathname` และ `search` แล้วตรวจทั้งสองส่วน
- **ยังไม่ได้รัน** Browser Runtime/Playwright, `tools/verify-all.sh`, Android WebView หรือสร้าง `NINO.zip` ใน session นี้ เพราะ GitHub connector ไม่มี local checkout/terminal/runtime; ห้ามถือว่า runtime ผ่านจาก syntax check หรือ workflow `house`
- สถานะขณะบันทึก: PR #168 เปิดอยู่และยังไม่ merge; ต้องรันชุดตรวจตาม HANDOFF ก่อนปิดงานและสร้าง artifacts/zip จาก checkout จริง

- Code review เพิ่มเติม: พบว่า `gh_grep` เดิมอ่านไฟล์พร้อมกัน 6 งาน แต่ `getText()` เรียก `loadTree()` ซึ่งเพิ่ม `treeEpoch` ทุกครั้ง ทำให้คำขอขนานยกเลิกกันเองและสร้าง `READ_FAILED` เทียมได้; เปลี่ยนการสแกนเป็นลำดับเพื่อรักษา snapshot/epoch และเพิ่ม Browser regression test ให้ค้น `needle` ข้าม README กับ `src/app.js` พร้อมตรวจว่าไม่มี `READ_FAILED`. ยังต้องรัน Browser Runtime/verify-all บนสภาพแวดล้อมจริงก่อน merge.

- Code review รอบต่อมา: ตรวจพบว่า fixture ใหม่ของ `gh_grep` ใช้ `\\n` จนกลายเป็น backslash+n แทน newline จริง และเปลี่ยน Blob SHA โดยไม่เปลี่ยน Branch HEAD ทำให้ test ไม่ได้จำลอง snapshot ใหม่; แก้ escape ให้ถูกต้องและเพิ่ม commit/tree ใหม่ใน fixture ก่อนเริ่ม grep. ยังไม่ได้รัน Browser Runtime จึงยังไม่ยืนยันผล assertions.


- Code review รอบล่าสุด: พบช่องว่างใน Terminal Agent ที่ system prompt ห้ามใช้ Shell แทน Repository แต่ runtime ยังยอมรับ `RUN:` อย่างเดียวได้เมื่อ Gemini ไม่ส่ง `GH:`; เพิ่มการจำแนกคำขอ Repository และบล็อก RUN-only fallback พร้อมส่ง feedback ให้ Gemini ใช้ GH read-only หรือแจ้งข้อจำกัด และเพิ่ม regression scenario ที่ไม่มี GitHub config/ตอบ RUN-only. เพิ่ม assertions 3 รายการ (รวม 36); ยังไม่ได้รัน Browser Runtime/verify-all จึงยังไม่ยืนยันผลทดสอบจริง.

- ปรับตัวตรวจคำขอ Repository ให้ครอบคลุมการใช้ภาษาไทยที่ระบุ NINO/โค้ดด้วย ไม่จำกัดเฉพาะคำว่า Repository/GitHub; ปรับ regression case เป็น `ตรวจโค้ด NINO` ที่ Gemini เสนอ RUN-only เพื่อป้องกันการพลาดเพราะภาษาที่ผู้ใช้ใช้จริง. จำนวน assertions ยังคง 36; ยังไม่ได้รัน Browser Runtime/verify-all.

- Code review รอบล่าสุดเพิ่มเติม: แก้ fixture ใน `tools/test/term-agent-github.test.js` ที่มีการ escape newline ซ้ำสองชั้นใน scenario Mixed GH/RUN และ persistent network failure ให้เป็น JavaScript `\n` ตามปกติ เพื่อให้ข้อความจำลองมี newline จริงเมื่อรัน; commit `69c614f`. ตรวจไฟล์กลับและ compare branch แล้ว แต่ยังไม่มี workflow run สำหรับ commit นี้ และยังไม่ได้รัน Browser Runtime/verify-all จึงยังไม่ถือว่าชุดทดสอบผ่าน.

- เพิ่ม regression coverage อีก 3 assertions สำหรับกรณี GitHub config พร้อมใช้งาน แต่ Gemini เสนอ `RUN:` อย่างเดียวในงาน Repository: ต้องไม่สร้าง Shell command card, ต้องส่งคำเตือนกลับให้ Gemini ใช้ GH read-only/แจ้งข้อจำกัด และต้องไม่ยิง GitHub API โดยไม่มี GH directive; fixture newline ตรวจกลับแล้วเป็น `\n` ชั้นเดียวใน source. Commit test: `5be99eb4759859b924bbd3d4efbe7e919b5169dc`. ยังไม่ได้รัน Browser Runtime จึงยังไม่ยืนยันผลเทสต์.

- Code review 2026-12-19: ขยาย `repoTask` ใน `js/term.js` ให้จำแนกคำขอที่ระบุชื่อไฟล์/นามสกุลโค้ดโดยตรง เช่น `package.json`, `.js`, `.ts`, `.html`, `.kt`, `.gradle`, `.yaml` เพื่อให้คำขอสั้นอย่าง `ตรวจไฟล์ package.json` ถูกป้องกัน RUN-only fallback ด้วย; ตรวจกลับ regex หลังแก้แล้ว. พยายามเพิ่ม regression case สำหรับ filename-only แต่ GitHub update ถูกปฏิเสธโดย safety layer จึงยังไม่มี test case นี้ในไฟล์. ชุด Browser test ปัจจุบันมี 39 assertions ตาม static count แต่ยังไม่ได้รัน; ไม่มี workflow run สำหรับ head ปัจจุบัน. ห้ามอ้างว่าผ่าน runtime.

- ตรวจ workflow ของ PR head `f17569cbbfe09e834cb27bb79eeaa3cc74401838` เพิ่มเติม: `house-notify` pull_request run #420 (run id `50430878422`) จบ success; job `house` และขั้น `เทสต์กฎของบ้าน`, `รวมสถานะจาก GitHub`, `คอมเมนต์ PR` ผ่านทั้งหมด. Workflow นี้ไม่ได้รัน `tools/verify-all.sh` หรือ `tools/test/term-agent-github.test.js`; workflow `NINO Android APK` มี trigger push เฉพาะ main/master และ workflow_dispatch จึงไม่ใช่ CI สำหรับ PR branch. ดังนั้นผล house success ไม่ใช่หลักฐาน Browser/Terminal Agent integration ผ่าน.

- CI follow-up 2026-12-19: เพิ่ม job `terminal-agent-browser` ใน `.github/workflows/house-notify.yml` ให้ PR รัน Static Gate, Web Unit Tests, Terminal Agent Shell Safety และ GitHub read-only Browser integration โดยให้สิทธิ์เพียง `contents: read` และไม่ให้ `pull-requests`.
- Run #424 (id `50431311140`) ยืนยันว่า job ใหม่ถูก trigger จริง; checkout, setup-node และติดตั้ง Playwright ผ่าน แต่ `playwright install --with-deps chromium` ล้มเหลวเพราะ `ubuntu-latest` ของ runner ณ เวลานั้นเป็น Ubuntu 26.04 ซึ่ง Playwright 1.56.1 ยังไม่รองรับ. ขั้น Static Gate และ Browser tests จึงถูก skip; **ยังไม่มีผลยืนยัน tests**. Job `house` ผ่าน แต่ไม่เกี่ยวกับ Browser tests.
- แก้ runner ของ job ใหม่เป็น `ubuntu-24.04` ซึ่งเป็น image ที่ Playwright รองรับ และตรวจไฟล์ workflow กลับแล้ว. Commit แก้ runner: `14e94576658ce1ea0b7c3211ba615ab96f33a5f6`. ต้องตรวจ run ถัดไปว่า Chromium install และ test steps ผ่านจริง; ห้าม merge ก่อนมีผลทดสอบ.


- Code review ต่อเนื่อง: พบ `gh_outline` ใช้ `\\n` (backslash+n จริง) แทน newline ในการรวมรายการและคำนวณจำนวนบรรทัด ทำให้ Outline หลายหัวข้อถูกรวมเป็นบรรทัดเดียวและรายงานจำนวนบรรทัดผิด; แก้ให้ใช้ newline จริง และเพิ่ม Browser regression coverage 3 assertions ด้วย README fixture ที่มี 2 หัวข้อ Markdown. รอ CI ของ commit ปัจจุบันยืนยันผลจริง.
- ตรวจซ้ำเส้นทาง OUTPUT_LIMIT ของ `gh_outline` ด้วย: พบ marker ตัดทอนยังใช้ backslash+n เช่นกัน จึงแก้ให้ขึ้นบรรทัดใหม่จริง เพื่อให้ระบบ/โมเดลอ่าน marker ข้อจำกัดได้สม่ำเสมอ.
- ขยาย Browser regression ของ `gh_outline` เพิ่ม assertion แยกความต่างระหว่าง newline จริงกับอักขระ `\\n` แบบ literal; ตอนนี้ครอบคลุมจำนวนบรรทัด, หัวข้อ Markdown, ตัวคั่นจริง และป้องกันการกลับไปใช้ escape literal.
- Security review ของ Terminal GitHub read path: เพิ่ม redaction boundary ใน `js/term.js` ก่อนผล GH จะถูกแสดงใน Terminal หรือ append เข้า Gemini history. ครอบคลุม GitHub classic/fine-grained tokens, Google/OpenAI keys, Slack tokens, AWS access-key IDs, Bearer tokens, JWTs, PEM private keys และค่า key/value ที่ระบุชื่อ credential ชัดเจน.
- เพิ่ม Browser integration fixture `config/example.env` ที่มี dummy GitHub token, API key และ Bearer credential; เพิ่ม assertions ยืนยันว่าทั้ง Terminal output และ payload/history ที่ส่งกลับ Gemini มีเฉพาะ `[REDACTED...]` และไม่มีค่าเดิม. ต้องรอ CI ของ HEAD ใหม่ยืนยันก่อนถือว่าผ่าน.

- ขยายขอบเขต redaction ใน `js/term.js`: ปกปิด credential ไม่เฉพาะผล GH แต่รวม Shell stdout/stderr, Shell error, คำสั่งที่แสดงใน UI, Terminal command history ที่เก็บใน Local Storage, agent logs และทุกข้อความก่อนประกอบ Gemini contents. `agentTrimHistory` และ `agentGeminiContents` ทำ redaction ซ้ำเป็นด่านป้องกันก่อนส่งออก.
- ขยาย Browser fixture ให้ทดสอบ GitHub token, generic และ Google API key, Bearer token, OpenAI-style key, Slack token, AWS access-key ID, JWT และ PEM private key; เพิ่ม assertions ว่าค่าดิบทุกชนิดไม่ปรากฏใน Terminal หรือ Gemini payload. ยังต้องรอ CI ของ HEAD ปัจจุบันยืนยัน.

- CI ยืนยันบน PR head `449e0383295b6d4ced4eb144caabd01c135f429b`: House workflow run #481 สำเร็จ; Terminal Agent browser integration ผ่าน Static Gate 1,160 checks, Web unit tests 158/0, Shell safety 24/0 และ GitHub read-only Browser integration 51/0. Android Flux-Sim run #143 สำเร็จ: สร้าง sim APK และ release-debug, ติดตั้ง/เปิด `app.nino.sim` บน Emulator API 34 x86_64, หน้า WebView NINO โหลดได้, กลับ Home ได้ และไม่พบ FATAL EXCEPTION. ไม่ใช่การทดสอบ Gemini API จริงหรืออุปกรณ์จริง.

- เพิ่ม redaction ให้คำสั่งที่ผู้ใช้พิมพ์เองก่อน echo กลับบน Terminal และปกปิด error จาก submit ด้วย; Browser regression ส่ง dummy GitHub token ผ่านคำสั่ง `agent` แล้วยืนยันว่าไม่ปรากฏทั้งใน echo และ Gemini request.

- CI revalidation หลังเพิ่มการปกปิดคำสั่งที่ผู้ใช้พิมพ์เอง: PR head `d9854465802c683b5716511b4582f44f47443d37`; House #487 success; Static Gate 1,160 checks, Web unit tests 158/0, Shell safety 24/0 และ Terminal Agent Browser integration 54/0. Android Flux-Sim #149 success: APK/release-debug สร้างได้, Emulator API 34 x86_64 ติดตั้งและเปิด NINO ได้, WebView โหลดสำเร็จ, Home กลับได้, screenshot สำเร็จ และไม่มี FATAL EXCEPTION.

- Security review GitHub Token: `github-agent.js` ใช้ Android Native Vault (`github_token`) เมื่อ Native Bridge API 9 พร้อมใช้งาน; ย้ายค่าเดิมจาก `nino-gh-config` ไปยัง Vault แล้วแทนใน Local Storage ด้วย `••••(ตู้นิรภัย)`. คำขอ GitHub ใช้ `ninoFetch`/`authVault` ให้ NativeBridge เติม `Authorization: Bearer` โดยค่า Token ไม่เข้า JavaScript fetch options. หาก Native Bridge กำลังเริ่มระบบจะหยุดคำขอชั่วคราวแทน fallback ที่อาจเปิดเผย Token. Browser/PWA และ Android Bridge รุ่นเก่าคงเส้นทางเดิมไว้.
- เพิ่ม Browser regression สำหรับ Native Vault migration 6 assertions: ตรวจ placeholder ใน Local Storage, Token อยู่ใน Vault, อ่าน Git tree ผ่าน native transport, ไม่มี raw token ใน options ของ JavaScript, Native transport เติม Authorization และ config ที่บันทึกไม่มีค่า Token. รอ CI ยืนยันผล.

- เพิ่มการตรวจ `vaultHas('github_token')` ก่อนใช้ Token ที่ถูกแทนด้วย placeholder และยืนยันว่าบันทึกลง Vault สำเร็จก่อนลบค่าเดิมออกจาก Local Storage เพื่อป้องกัน config ค้างแต่ไม่มี credential ใน Vault.

- CI ยืนยัน Android GitHub Token Native Vault migration บน PR head `ad397ce626468804a52216f2c023a76a3a5020e8`: House #498 success; Static Gate 1,160 checks, Web Unit Tests 158/0, Terminal Shell Safety 24/0 และ Terminal Agent Browser integration 60/0 (รวม 6 assertions สำหรับ Native Vault migration). Android Flux-Sim #160 success: APK/release-debug build ผ่าน, Emulator API 34 x86_64 ติดตั้ง/เปิด NINO, WebView โหลด, กลับ Home, screenshot และไม่พบ FATAL EXCEPTION. Browser test ใช้ native-vault mock; Android emulator smoke test ยืนยันแอปเปิดได้ แต่ไม่ได้กรอก/ใช้ GitHub Token จริงใน Emulator.

- Security review รอบถัดไปพบความเสี่ยงที่ NativeBridge HTTP helper เดิมยอมให้ `authVault=github_token` แนบ Bearer Token ไปยัง HTTPS host ใดก็ได้ หาก JavaScript ภายใน origin ถูกโจมตี. ปิดช่องนี้โดยผูก GitHub Token กับ HTTPS `api.github.com` เท่านั้น, พอร์ต 443/default, ไม่มี user-info, ห้ามส่งผ่าน custom header/query และ fail closed เมื่อ Token หาย/ถอดรหัสไม่ได้. ปรับ `github-agent.js` ให้ตรวจ Repository/Branch scope ซ้ำหลัง async Vault verification เพื่อยกเลิกคำขอ stale ก่อนส่ง. เพิ่ม Kotlin JUnit policy tests, CI task `testSimUnitTest`, static gates และ Browser regression สำหรับ branch-scope race กับ missing Vault. ผล CI ของการแก้ไขใหม่นี้ยังรอการรัน.

- CI ยืนยันการแก้ Native Vault host binding และ stale-scope guards บน PR code head `2edd8fd452ff8e990c7630032d0aacb34bd164cd`: House #506 สำเร็จ — Static Gate 1,164 checks, Web Unit Tests 158/0, Terminal Shell Safety 24/0 และ Terminal Agent GitHub Browser Integration 64/0. Android Flux-Sim #168 สำเร็จ — `testSimUnitTest` ผ่าน (NativeVaultPolicyTest 2 test methods), assembleSim และ assembleRelease ผ่าน, Emulator API 34 x86_64 ติดตั้ง/เปิด NINO, WebView โหลด, Home กลับได้, screenshot สำเร็จ และไม่พบ FATAL EXCEPTION. Browser Vault tests ใช้ mock; Emulator smoke test ไม่ได้ใส่หรือใช้ GitHub Token จริง, ไม่ได้ทดสอบ Gemini API จริงหรือ signed release APK.


## CI ปิดงาน PR #168 · 2026-12-19
- PR #168 ถูก merge แล้ว; สถานะ GitHub: `closed`, `merged=true`. Merge/head commit ที่ตรวจพบ: `c88172f1ca6609f49b041c8334ddd47f7f7fc764`.
- House workflow run #507 (run id `50444536643`) สำเร็จทั้ง job `house` และ `Terminal Agent browser integration`. ขั้น Install Chromium, Static gate, Web unit tests, Terminal Agent shell safety tests และ Terminal Agent GitHub read-only integration tests จบด้วย `success` ทั้งหมด.
- จาก job log: CODEMAP ตรงกับโค้ดจริง; Static Gate ผ่าน 1,160 checks; Web unit tests 158 passed / 0 failed; Shell safety 24 passed / 0 failed; GitHub read-only Browser integration 64 passed / 0 failed.
- Android Flux-Sim run #169 (run id `50444536661`) สำเร็จ: สร้าง sim APK และ release-debug, Emulator API 34 x86_64 boot ได้, ติดตั้ง/เปิด NINO และ smoke-test จบโดยผล `pass: true`.
- ขอบเขตผลทดสอบ: Browser integration ใช้ mock GitHub/Gemini; Emulator smoke test ยืนยันการ build/เปิดแอปและ WebView เท่านั้น ไม่ได้ยืนยันการใช้ GitHub Token จริง, Gemini API จริง, อุปกรณ์ Android จริง หรือ signed release APK. ข้อจำกัดเหล่านี้ยังคงอยู่.


## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](docs/UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](skills/system/repo-self/visual-situational-intelligence/Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.