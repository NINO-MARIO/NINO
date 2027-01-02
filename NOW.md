# NOW — สถานะจริงของ NINO
สร้างอัตโนมัติโดย `node tools/make-now.js` จากโค้ดในรีโป ห้ามแก้มือ · ขัดกับโค้ดจริง = ยึดโค้ด แล้วให้ผู้ใช้รัน `node tools/make-now.js`
รุ่นกำเนิด Gen 2 · เลขเวอร์ชันล่าสุดอ่านจาก version.js (ไฟล์นี้ไม่เก็บเลขที่เปลี่ยนทุก commit)

## อ่านอะไรเมื่อไหร่
- ก่อนเริ่มงานทุกครั้ง: ไฟล์นี้ (แผนที่+ด่าน+เครื่องมือ) และ Skill.md (กติกา ถูกแนบในพรอมต์อยู่แล้ว)
- ถูกถาม "ทำไมเป็นแบบนี้": DECISIONS.md · ถูกถามประวัติ: CHANGES.md · ไม่ต้องอ่านทั้งสองโดยไม่จำเป็น
- งานที่มีสกิลตรงเรื่อง: skill_read {name} (รายการอยู่ท้ายไฟล์นี้)

## เลขรุ่นหมายถึงอะไร
- Gen = รุ่นกำเนิด เพิ่มเมื่อ "เกิดใหม่" (รื้อรวบรวมโค้ด แล้วผ่านเทสต์ความสามารถเดิมครบ) · เลขเวอร์ชัน = ขั้นของรุ่นนั้น (bump อัตโนมัติเมื่อ commit ไฟล์รันไทม์) · build = วันที่
- OTA เทียบความใหม่ด้วยเลข run ของ CI ไม่ใช่เลขเวอร์ชัน (js/ota.js isNewer) · ชื่อแคชเว็บ = nino-v<เวอร์ชัน>-g<Gen> จึงไม่ชนกันแม้เริ่มเลขใหม่ในรุ่นถัดไป

## ไฟล์ป้องกัน [ล็อก]
path ที่ตรงกับ PROT ใน github-agent.js ต้องใช้ `confirm:true` และผู้ใช้ยืนยันตอน commit · File Guardrails ปฏิเสธไฟล์ immutable/generated และถามผู้ใช้ยืนยันสำหรับ critical/unknown ระหว่างแก้และ commit · ประเภทไฟล์มาจาก `tools/file-guardrails.json`; นโยบาย critical กำหนด diff แคบ, regression tests และ exact-head diff-review evidence; independent human/AI review เป็นข้อมูลประกอบ ไม่ใช่ merge gate บังคับ
`android/signing/`

## ลำดับโหลด script (index.html)
1. version.js  
2. js/obs.js  
3. js/boot.js  
4. js/native-bridge.js  
5. js/ota.js  
6. js/video-surface.js  
7. js/intro-lobby.js

## แผนที่ไฟล์ (บทบาทมาจาก tools/file-roles.json · เพิ่มไฟล์ใหม่ต้องเพิ่มบรรทัดที่นั่น)
| ไฟล์ | บทบาท |
|---|---|
| `.gitignore` | รายการที่ git ไม่ติดตาม |
| `.nojekyll` | บอก GitHub Pages ให้เสิร์ฟไฟล์ตามจริง (ไม่ผ่าน Jekyll) |
| `AGENTS.md` | Cross-agent repository operating rules and untrusted-content security boundary |
| `ARCHITECTURE.md` | หน้าเริ่มต้นสถาปัตยกรรม NINO และลิงก์ไปยังแผนผังสถาปัตยกรรมฉบับละเอียด |
| `BUILD_STATE.md` | สถานะ GitHub Actions, งาน Build, APK artifact, Release และหลักฐานที่ผูกกับ source SHA ล่าสุด |
| `CHANGES.md` | บันทึกการเปลี่ยนแปลงแบบเล่าเรื่อง (อ่านเมื่อถูกขอ ไม่ต้องอ่านทุกรอบ) |
| `DECISIONS.md` | เหตุผลของการตัดสินใจเชิงสถาปัตยกรรม (ตอบ 'ทำไมเป็นแบบนี้') |
| `HANDOFF.md` | NINO-specific session rules, task-type verification guidance, permanent app-update checks, and archived historical session notes; live GitHub state remains authoritative |
| `NOW.md` | สถานะจริงของโปรเจกต์ สร้างอัตโนมัติจากโค้ด (node tools/make-now.js) อ่านก่อนเริ่มงานทุกครั้ง ห้ามแก้มือ |
| `PROJECT_MAP.md` | แผนที่นำทางไฟล์ โครงสร้างรีโป และเอกสารแหล่งความจริงสำหรับ Agent |
| `README.md` | แนะนำโปรเจกต์ + วิธีติดตั้ง/ใช้ |
| `Readme.html` | หน้านำทางไปคู่มือ PWABuilder (ตกค้างจากตอนสร้าง TWA) |
| `SECURITY.md` | Repository vulnerability reporting, safe handling and response policy |
| `SKILLS.md` | ดัชนีเส้นทางค้นหาและเลือกใช้ Skills ที่มีอยู่ในรีโป |
| `Skill.md` | กติกาที่ไม่เปลี่ยนของ NINO (ถูกแนบในพรอมต์ทุกรอบ — สั้นไว้) ข้อเท็จจริงที่เปลี่ยนอยู่ที่ NOW.md |
| `TASK_STATE.md` | สถานะงานปัจจุบัน Branch/PR/SHA และตำแหน่ง Terminal/Worktree ที่ตรวจสอบจริง |
| `app.js` | จุดเริ่มแอป: ผูกปุ่ม/เหตุการณ์ UI เข้ากับโมดูลอื่น โหลดสุดท้าย |
| `assetlinks.json` | Digital Asset Links ให้ TWA/APK ยืนยันโดเมน |
| `chat.html` | MiM chat page and ordered runtime asset graph, including the local model runtime before MiM's specialist/Language Brain bridge. |
| `code-brain.js` | วิเคราะห์ stack trace → หาไฟล์/ฟังก์ชันที่เป็นต้นเหตุ ให้โหมดโค้ด |
| `data-trash.json` | ค่าตัวอย่างของถังขยะรูป (ค่าจริงอยู่ใน trash.js) |
| `github-agent.js` | เครื่องมือ gh_* อ่าน/แก้/commit รีโปผ่าน Git Data API + ด่านอนุมัติไฟล์ป้องกัน (PROT) + bump version.js; commit only to explicitly named nino/* branches and preserve protected-path/owner-confirmation gates. |
| `home.json` | รายชื่อไฟล์ 'บ้าน' ให้หน้าตรวจบ้านโหลด (สร้างโดย tools/make-manifests.py) |
| `index.html` | หน้าล็อบบี้ (เปิดแอป): วิดีโอเปิดแอป แล้วส่งต่อไป chat.html โหลดเฉพาะสิ่งที่ล็อบบี้ต้องใช้ |
| `llms.txt` | ทางเข้าสำหรับ AI ภายนอกที่ท่องเว็บ: ชี้ไป NOW.md และ ai/manifest.json |
| `lock.js` | หน้าต่างรหัสผ่านก่อนแก้ตัวเอง (self_patch/self_reset) |
| `manifest.json` | Web App Manifest (PWA) |
| `nino-agent.js` | สมุดงาน (journal) · Skill.md ในเครื่อง · แผน · ตัวชี้วัดความคืบหน้า % |
| `nino-home.js` | หน้าต่างดู/แก้สกิลและไฟล์บ้านในแอป (ตัวแก้ Skill.md/notebook ของหอสมุด) |
| `render.yaml` | การตั้งค่า Render Blueprint ของ Flux-Sim H1: สองไซต์ static คนละ origin พร้อม CSP header |
| `revive.js` | ย้อน commit ล่าสุดเมื่อแอปเปิดไม่ผ่าน (ถามยืนยันก่อนเสมอ) |
| `roleplay-callback.js` | จุดตรวจ (checkpoint) และกู้ต่อเมื่อการเรียกโหมดโรลเพลย์ขาดกลางทาง |
| `self-upgrade.js` | แผง ตั้งค่า GitHub (owner/repo/branch/token) + ไคลเอนต์ Contents API รุ่นแรก |
| `service-worker.js` | แคชออฟไลน์ (ชื่อแคช = เวอร์ชัน + รุ่นกำเนิด) + ชั้นไฟล์ที่แก้ในเครื่อง nino-ovr |
| `skill-lib.js` | หอสมุดสกิล: sh/skill_*/self_patch/self_reset + เมล็ดสกิลจาก skills/manifest.json |
| `style.css` | สไตล์หลักของแอป |
| `trash.js` | ถังขยะรูปภาพ (IndexedDB) ลบอัตโนมัติตามเวลา |
| `update-notifier.js` | แบนเนอร์แจ้งรีเฟรช / ตรวจเวอร์ชันใหม่ / ป้ายเวอร์ชัน |
| `version.js` | เลขเวอร์ชัน + รุ่นกำเนิด (NINO_GEN) + build + changelog ย่อ (bump อัตโนมัติเมื่อ AI commit ไฟล์รันไทม์) |
| `.agents/plugins/` | Codex local marketplace metadata for NINO's skill-only plugin; no external tools or authentication. |
| `.agents/skills/` | ทักษะ Agent Skills แบบเปิดสำหรับเอเจนต์ที่รองรับ; อ่านเป็นข้อมูลที่ไม่เชื่อถือก่อนใช้ |
| `.github/` | workflow ของ GitHub Actions (แก้ผ่านแอปไม่ได้ ต้องอัปโหลดเอง; สำเนาอยู่ที่ android/ci/) |
| `.nino/` | Repository-native, versioned task-envelope intake; no GitHub Issues task queue. |
| `.nino/reports/` | Immutable public operational evidence reports submitted through focused pull requests. |
| `ai/` | คู่มือ+รายชื่อไฟล์พร้อมแฮชสำหรับ AI ภายนอก (อ่านอย่างเดียว) |
| `android/` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md |
| `assets/` | สื่อที่ติดมากับแอป (ฉากห้องเรียน) พร้อม scenes.json รายการฉากในตัว |
| `docs/schemas/` | JSON Schemas for repository-native machine-readable contracts. |
| `games/` | เกม Outlaw Immortals เวอร์ชันเว็บ คัดจาก Outlaw_Immortals.zip เฉพาะส่วนเว็บ ไม่ติดต่อเซิร์ฟเวอร์ของผู้พัฒนา ตรรกะการเล่นและการซื้อไม่แก้ ยกเว้นตัวจัดตารางเสียง index-x-7a43tV-2.mjs ที่ปรับตาม CHANGES.md (ดู skills/lab/games/outlaw และ DECISIONS.md) |
| `icons/` | ไอคอนแอป |
| `js/agent-launch.js` | เปิดโหมด Agent จากหน้าโฮม Android: Code เปิดโมเดลโค้ด ส่วน Terminal เปิดหน้าเทอร์มินัลพร้อมคำสั่ง agent |
| `js/agent-offline.js` | เอเจนต์ขั้นที่ 2 ส่วนออฟไลน์: เครื่องคิดเลข วันที่และเวลา แปลงหน่วย พอร์ตจาก zip ADTRA (agent.js) ไม่ยิงเครือข่าย ไม่ใช้ eval ยังไม่ต่อเข้าการตอบแชต |
| `js/agent-online.js` | เอเจนต์ออนไลน์ (อากาศ ค่าเงิน สถานที่ วิกิ): เรียก API ได้เฉพาะ 6 โฮสต์ที่อนุมัติ ผ่าน https และ timeout 9 วินาที ปิดไว้ก่อน (สวิตช์ nino.agentOnline) |
| `js/amongai-core.js` | แกนเกม Among AI: เครื่องจำลองและสมองผู้เล่นจาก among-us-ai (MIT) รวมเป็นไฟล์เดียวให้รันในเบราว์เซอร์ (สร้างจาก among-us-ai/src ด้วยการห่อโมดูล ไม่แก้กติกา) |
| `js/amongai.js` | หน้าเกม Among AI ในแอป: ปุ่มเปิดบนแถบเครื่องมือ แผนที่ ฟีดเหตุการณ์ และต่อสมองกับโมเดลที่ NINO ตั้งไว้ |
| `js/answer-stream.js` | ตัวรับ event สตรีมคำตอบแยกจาก MiM: ตรวจ request ID ลำดับ ขนาด สถานะ terminal และประกอบ grapheme ไทย |
| `js/api-guard.js` | ตัวคุมการเรียกเครือข่าย: timeout, retry พร้อมถอยหลัง, ตัวตัดวงจรต่อโฮสต์, รู้สถานะออนไลน์/ออฟไลน์ |
| `js/archive-library.js` | รันไทม์หอสมุดความรู้แยกจาก skill-lib.js: Adaptive Index, Auto Librarian, Continuity, Duplicate Intelligence และแผนซ่อมทะเบียนแบบ read-only |
| `js/assoc-recall.js` | การเรียกความจำเชิงสัมพันธ์แบบ hypergraph จากความจำเหตุการณ์เดิม (ฟังก์ชันล้วน ไม่เก็บสถานะเพิ่ม) |
| `js/auto-route.js` | ตัวเลือกเส้นทางจากเจตนาข้อความ: คำถาม ChatGPT ที่ไม่ระบุเป้าหมาย NINO เข้าโหมดแชต; งานที่ระบุเป้าหมาย NINO เข้าโหมดงาน; ข้อความทั่วไปใช้เส้นทางคุย/ออฟไลน์ |
| `js/boot.js` | ลงทะเบียน service worker (เว็บล้วน) + รีโหลดเมื่อมีตัวควบคุมใหม่ |
| `js/brain.js` | สมองของมิ้ม: ความจำจาก 'จำไว้ว่า…' และ 'ลืม…' ชั้นความรู้จาก 'สอนมิ้ม: …' หรือนำเข้าเอกสาร ค้นด้วยคำที่ตัดได้ (BM25) แล้วฉีดเข้าคำสั่งระบบ เก็บใน localStorage |
| `js/button-fx.js` | เอฟเฟกต์กดปุ่มเดียวกันทั้งแอป: เส้นขาววิ่งซ้ายไปขวาและกระพริบ ไม่เกิน 3 ครั้งต่อวินาที ปิดตาม reduced-motion |
| `js/cg-library.js` | ห้องฟิล์ม CG: เก็บรูป/วิดีโอแยกหมวดอารมณ์ใน IndexedDB (ในเครื่อง) มีสวิตช์ให้ NINO เห็นหรือไม่ และกล่องสถานะการบันทึก |
| `js/cg-pick.js` | ตัวเลือก CG ของ AI: ถ้าเปิดสวิตช์จะส่งรายการหมวดที่มีรูปให้โมเดลในโหมดคุย แยกแท็ก [[CG:หมวด]] ออกจากข้อความและเก็บไว้กับข้อความ; ปิดอยู่ไม่ส่งอะไรเพิ่ม |
| `js/characters.js` | ตัวละคร: สร้าง/เก็บ/สลับ/แชทต่อตัวละคร และลิ้นชักตัวละคร |
| `js/chat-card.js` | การ์ดแชท: แสดงเฉพาะข้อความที่ AI เลือก CG ไว้ (เปิดสวิตช์) พร้อมแถบพลังงานบริบท; วิดีโอคงอยู่ข้ามการวาดใหม่ |
| `js/chat-layout.js` | ปุ่มโหมดหน้าจอ (มือถือ/เต็มจอ/เดสก์ท็อป) และความกว้างบับเบิลแชทบอท |
| `js/chat-memory.js` | ความจำระยะยาวของแชต: ย่อข้อความเก่าเป็นสรุป (กฎทุกครั้ง + โมเดลทุก 8 ข้อความ) ส่งไปกับ system prompt (ทดสอบด้วย tools/test/chat-memory.test.js) |
| `js/classroom.js` | ห้องเรียน NINO: ฉากวิดีโอวนลูป + วิจัยสูตรโค้ดเป็นร่างสกิล |
| `js/code-fast.js` | ทางลัดแก้โค้ด: edit_batch outline read_range grep_files undo multi progress_check + แผนที่โค้ดในพรอมต์ |
| `js/code-utils.js` | ตัวช่วยโค้ด: สแกนสัญลักษณ์ ตรวจไวยากรณ์ แทนที่ฟังก์ชัน |
| `js/config.js` | ค่าตั้งแอป + โปรไฟล์ผู้ให้บริการ (Gemini/9arm/Local) + getCfg/compatProfile |
| `js/connector.js` | ใส่บรรทัดเวลาจริงท้ายพรอมต์ทุกโหมด (buildSystemPrompt, buildRoleplaySystemPrompt) และเครื่องมือ now เป็นสำรอง |
| `js/console-ui.js` | หน้า Console เต็มจอ: Terminal · Versions · Godview · Logs |
| `js/context-manager.js` | จัดงบบริบท/โทเคนต่อโมเดล |
| `js/continuation.js` | เขียนต่ออัตโนมัติแบบจัดประเภทเหตุผลที่โมเดลหยุด: ถูกตัด/สัญญาณหลุด = ต่อทันที · ขัดข้องชั่วคราว = ลองใหม่ · ตัวกรองเนื้อหา = ลองใหม่จำกัดรอบแล้วแจ้งตรงๆ ใช้ร่วมกันในโรลเพลย์และแชท |
| `js/cutout-core.js` | ตัดพื้นหลังรูป: GrabCut เขียนเองด้วย JavaScript ไม่มีเครือข่าย ใช้ได้ทั้งเวิร์กเกอร์และ Node (ทดสอบด้วย tools/test/cutout-core.test.js) |
| `js/cutout-editor.js` | หน้าตัดรูปก่อนส่ง เปิดจากปุ่มกรรไกรในถาดรูป: ลากกรอบ แตะเก็บ/ตัดออก ตัดเลย ใช้รูปนี้ (ทดสอบด้วย tools/test/cutout-ui-test.js) |
| `js/cutout-worker.js` | เวิร์กเกอร์ของการตัดรูป รัน GrabCut นอกหน้าหลักไม่ให้หน้าจอค้าง (ถูก precache ใน service-worker.js) |
| `js/dateManager.js` | DateUtils: อ่านเวลาเขต Asia/Bangkok, สร้างบรรทัดเวลาให้โมเดล และ history.log แบบวนทับใน localStorage |
| `js/delegate.js` | เครื่องมือ delegate: ฝากงานเล็กให้โมเดลถูก (9arm) พร้อมเพดานบริบทและตัวกันความลับ |
| `js/drawer-orbit.js` | เมนูโหนดแนว Sci-fi ใน >_ (ปุ่มรูปเมนู): วงโคจร 3 มิติของปุ่มลิ้นชัก สไลด์ออก/กลับ |
| `js/duck-panel.js` | แผงค้นด้วย DuckDuckGo คู่กับปุ่ม G: เปิดคำค้นในกรอบหรือนอกแอป ค้นและดูผลด้วย ddgHtml ส่งผลให้ NINO สรุป |
| `js/focus-chat.js` | โหมดโฟกัสคุย (C/L) ใช้พรอมต์คุยสั้น |
| `js/fonts.js` | ตัวเลือกฟอนต์ |
| `js/godview.js` | ภาพหน้าจอจริงก่อน/หลัง + เทียบ DOM เพื่อให้ AI เห็นผล |
| `js/home-check.js` | ตรวจสุขภาพ 'บ้าน' (ขนาด/แฮช/ไวยากรณ์/ชื่อซ้ำ) + ลิงก์ให้ AI ภายนอก |
| `js/hud-card.js` | การ์ด HUD ของ NINO (แม่แบบ HTML ของผู้ใช้): โมเดลส่งช่องข้อมูล ระบบวาดการ์ดและหุ้มค่า · ปุ่มตัวเลือกกดส่งต่อ · สัญญาณหยุดเอง [[END]] / stop:true · คำสั่งรูปแบบตอบ (spec) ของโรลเพลย์และโค้ด |
| `js/hybrid-rrf.js` | Hybrid RRF (ค่าเริ่มต้นปิด เปิดด้วย nino.hybridRRF=1): BM25 ระดับคำ + BM25 trigram ของตัวอักษร รวมอันดับด้วย RRF k=60 ค้นห้องสมุดและชั้นความรู้ในเครื่อง ไม่แตะข้อมูลและไม่พึ่งไลบรารีภายนอก |
| `js/image-bridge.js` | แนบรูป → บีบอัด → รอในช่องข้อความ + ดวงตาช่วยโมเดลที่มองรูปไม่ได้ |
| `js/intro-lobby.js` | หน้าล็อบบี้เปิดแอป: กดเข้า แล้วเล่นคลิป intro สองคลิปตามลำดับ แล้วเข้าแอปพร้อมแสงไซไฟและปุ่มกระพริบทีละครั้ง มีกดข้าม ลดการเคลื่อนไหวจะข้าม และคลิปเสียหายจะเข้าแอปทันที |
| `js/keep-awake.js` | ให้จอไม่ดับระหว่าง NINO กำลังเขียนคำตอบ (Screen Wake Lock) ซ้อนได้ ปล่อยเมื่อเสร็จ ยกเลิกเมื่อแอปไปพื้นหลังแล้วขอใหม่เมื่อกลับมา |
| `js/knowledge-pages.js` | คลังความรู้ของแต่ละเล่ม: หน้า 1–100 เป็นไฟล์ pages/NNN.md ในโฟลเดอร์เล่ม หน้าเรียงต่อเนื่อง ตรวจการเขียนทุกครั้ง มีหน้าหนังสือกางสองหน้า ลูกศรที่ขอบ พลิกพร้อมแอนิเมชัน |
| `js/knowledge-reader.js` | NINO Library Reader extension: local Grid, Single and Continuous page views, per-book reading progress and resume state built on the existing knowledge-page store. |
| `js/knowledge-search.js` | ดัชนีค้นคลังความรู้ทุกเล่ม (เฟส C): BM25 คำทั้งหน้า และ trigram หัวหน้า รวมด้วย RRF แคชทีละหน้า ประกอบดัชนีเฉพาะเมื่อหน้าเปลี่ยน ตัดคำเป็นช่วงให้หน้าจอไม่ค้าง ผลไม่เกิน 5 และข้อความตัวอย่างไม่เกิน 160 |
| `js/knowledge-tools.js` | เครื่องมือ knowledge_read และ knowledge_write ให้ AI ใช้ได้ทั้งแอป มีเพดานอ่าน 3000 และเขียน 6000 ตัวอักษร บล็อกพรอมต์คงที่ขนาดเล็ก และผู้เขียนหลังห้องเรียนที่เขียนเป็นเสียงของตัวละคร ผ่าน JSON {text} |
| `js/knowledge.js` | ชั้นความรู้แบบ ADTRA: ไฟล์ที่ผู้ใช้สอนเองเก็บในห้องสมุด (skills/lab/knowledge/) ค้นด้วย BM25 เป็นช่วงข้อความ ให้ตัวค้นวิจัยใช้เป็นแหล่งชื่อ "ชั้นความรู้" |
| `js/learn.js` | การเรียนรู้: ตรวจข้อสอบตอนเรียน (หลักฐานกับแหล่งที่ค้นจริง ลิงก์ โค้ด) ทดสอบซ้ำจากไฟล์ที่เก็บ และส่งการ์ด "ความรู้ใหม่" เข้าแชท |
| `js/level-up.js` | ป๊อปอัพจอรีบูตและเลเวลอัปหลังติดตั้งเวอร์ชันใหม่ (อ่านเครื่องหมาย nino.ota.rebooted หลังโหลด) |
| `js/lib-health.js` | ตรวจสุขภาพหอสมุดสกิล (แดง >500 บรรทัด / pointer คลุมเครือ / ประตูตัดสินใจ) เครื่องมือ lib_health + `nino lib` + ผู้ใช้เรียกสกิลเองด้วย /ชื่อเล่ม |
| `js/llm-hub.js` | ศูนย์กลาง LLM: เส้นทาง API/โมเดลในเครื่อง คิว แคช อุ่นเครื่อง พรีเซ็ตความเร็ว log วัดผล ตรวจระบบ และหน้าจอในแท็บ LLM |
| `js/llm-providers.js` | เรียกโมเดล (Gemini / OpenAI-compatible: 9arm / Local) + ลองโมเดลสำรอง |
| `js/llm-roster-ui.js` | หน้าตั้งค่าโมเดลที่เปิดพร้อมกัน ใต้การ์ดเส้นทาง LLM: เพิ่ม เปิด/ปิด บทบาท ลำดับ ทดสอบ ลบ (ทดสอบด้วย tools/test/llm-roster-ui-test.js) |
| `js/llm-roster.js` | ทะเบียนโมเดลหลายตัวที่เปิดพร้อมกัน: แต่ละตัวมีบทบาท (chat/summary/memory/worker) ลองตามลำดับเมื่อพลาด ไม่มีตัวเปิดไว้ = ทางเดิมของแอป (ทดสอบด้วย tools/test/llm-roster.test.js) |
| `js/local-llm.js` | Local GGUF model runtime and provisioning owner for NINO/MiM; pins model revision and SHA-256, verifies cached bytes before loading, and exposes a conversation-purpose API. |
| `js/loop-guard.js` | ตัวกันลูป: เตือนเบาๆ แล้วหยุดเมื่อวนจริง (6 ครั้ง) ไม่นับการอ่านไฟล์ต่างกันว่าวน |
| `js/memory-guard.js` | กันเครื่องค้าง: ตัวคำนวณงบ RAM ตามตรรกะ browserMemoryReason ของ zip ADTRA (เส้นทาง native) และสวิตช์เก็บที่ localStorage (nino.memoryGuard) เปิดเป็นค่าเริ่มต้น |
| `js/memory.js` | ความจำ: เหตุการณ์/เวกเตอร์/ค้นความหมาย/สรุป ใน IndexedDB |
| `js/model-picker.js` | ปุ่มโมเดลข้าง RRF: เลือกโมเดลหลักและจัดการ Model Pool จากโมเดลที่ค้นพบ เขียนค่าเดิมใน nino-config-v3 และซิงก์หน้าตั้งค่า |
| `js/modes-session.js` | โหมด code/roleplay · เซสชัน · เครื่องมือ journal/skill/plan · ด่านโรลเพลย์ · skill_pull |
| `js/mood.js` | ป้ายชื่อและคำอธิบายหมวดอารมณ์ 6 หมวด (ไม่มีตัวจับคำแล้ว การเลือกเป็นของ AI) |
| `js/music-boost.js` | ปุ่มเร่งเสียงข้างปุ่มตัวโน้ต: แผงเร่งเสียง/ปรับระดับ/ลดเสียงรบกวน คลังเพลงที่ผู้ใช้เพิ่มเอง (เล่นผ่าน audio ของแอป ใช้ได้บนมือถือ) และจับเสียงแท็บ (getDisplayMedia, Chrome เดสก์ท็อป) ทั้งสองผ่านสายประมวลผลเดียวกัน ค่าเริ่มต้นทุกตัวเป็น 0 (เสียงเดิม) · ลงล็อกเหตุการณ์และระดับเสียงใน Logs · ไม่แตะโค้ดปุ่มเพลงเดิม |
| `js/music-library.js` | คลังเพลงที่ผู้ใช้เพิ่มเองจากเครื่อง เก็บใน IndexedDB สองตาราง (meta และ files) ไม่ดึงเสียงจากเว็บ · API window.ninoMusicLib: list, add, get, remove |
| `js/music.js` | ปุ่มเพลงข้างปุ่ม Build เล่นลิงก์ YouTube ผ่านเครื่องเล่นฝังตัว: เสียงอย่างเดียว (ซ่อน) หรือดูวิดีโอ 16:9 ใต้ปุ่มได้ พร้อมแผงควบคุม แถบเลื่อนเวลา พับแผง ชื่อเพลงจริง รายการเพลง วนซ้ำ ระดับเสียง ตรวจสถานะเสียงจริงจาก YouTube และโน้ตลอย |
| `js/native-bridge.js` | สะพานเว็บ↔เนทีฟ Android (ตู้นิรภัยคีย์ ฯลฯ) |
| `js/native-catalog.js` | แคตตาล็อกโมเดลในเครื่อง 24 รายการ (ข้อมูล) จาก native-models.json ของแพ็กเดิม ใช้ยืนยันไฟล์ด้วย sha256 |
| `js/nds.js` | NDS overlay host: เปิด/ปิด iframe เกม, route back, pause music และเรียก native immersive bridge เพื่อซ่อน system bars เมื่อเปิด NDS และคืนค่าเมื่อปิด |
| `js/nino-sys.js` | ปุ่ม Build + ขั้นเวอร์ชัน + เครื่องมือ AI สำหรับแอปจริง |
| `js/no-emoji.js` | กรองอิโมจิออกจากคำตอบของโมเดลก่อนแสดง (กติกา: ห้ามใช้อิโมจิ) |
| `js/notes.js` | บันทึกย่อ: สรุปทุก 8 รอบที่คุยจบ แก้ไข สร้างใหม่ ลบ ไปยังเนื้อเรื่อง และส่งบันทึกย่อล่าสุดเข้า system prompt ทุกโหมด · เมนู + มีตัวเลือกบันทึกย่อ |
| `js/obs.js` | สังเกตการณ์: บัฟเฟอร์ error/warn ในหน้า + ส่งต่อ log เนทีฟ (โหลดก่อนใครเพื่อจับ error ตอนบูต) |
| `js/orchestrator-core.js` | สร้างพรอมต์ระบบ ตรวจเจตนา ย้อน/diff ลูปสั่งงาน callNinoLLM dispatchGH |
| `js/orchestrator-tools.js` | ตัวจัดการเครื่องมือโหมดโค้ดและด่านเจตนาผู้สร้าง: แยกคำถามผลิตภัณฑ์ ChatGPT ออกจากงาน NINO ก่อนเรียก GitHub tools |
| `js/ota.js` | ไคลเอนต์ OTA: อัปเดตเว็บบันเดิล/APK จาก GitHub releases (ความปลอดภัยอยู่ที่ฝั่งเนทีฟ) |
| `js/outlaw.js` | ปุ่ม Outlaw บนแถบเครื่องมือและหน้าเกมเต็มจอที่ฝังเกมในไอเฟรม (ดู skills/lab/games/outlaw) |
| `js/prompt-cache.js` | จัดพรอมต์โหมดโค้ดให้ส่วนนิ่งอยู่บน ส่วนที่เปลี่ยนทุกรอบอยู่ท้าย (แคชพรีฟิกซ์) + นับการล้างแคช/โทเคนที่ผู้ให้บริการรายงาน เครื่องมือ cache_report + `nino cache` |
| `js/quality.js` | ด่านตรวจคำตอบ: นับอักษรต่างสคริปต์ ตรวจภาษาผิด คำซ้ำ น้ำเสียงหุ่นยนต์ และคำสั่งหลุด แล้วขัดคำตอบก่อนส่ง (ไม่ยิงเครือข่าย) |
| `js/research.js` | ค้น Wikipedia/Stack Overflow แบบมีโควต้า (ใช้ในห้องเรียน) |
| `js/roleplay.js` | โหมดโรลเพลย์: สนทนา/ฉาก/ภารกิจอ่านอย่างเดียว |
| `js/rrf-toggle.js` | ปุ่ม RRF วางซ้ายของปุ่มตัวโน้ต (#music-btn) เปิด/ปิด window.ninoRRF ผ่าน flag nino.hybridRRF แทรกก่อนปุ่มตัวโน้ตเท่านั้น ไม่แตะ music.js |
| `js/scenes.js` | ศูนย์ดาวน์โหลดฉาก: แพ็กสื่อโหลดตามต้องการ/พื้นหลัง ตรวจแฮช เก็บใน Cache Storage แพตช์เฉพาะไฟล์ที่เปลี่ยน |
| `js/shelf.js` | ห้องสมุดแบบชั้นหนังสือ: หมวดเป็นผนัง ชั้นเป็นแผ่นไม้ เล่มกับสมุดจดวางคู่กัน เปิดเล่มเห็นหน้าสกิล สมุดจด และผลสอบ |
| `js/site-dl.js` | ดาวน์โหลดเว็บ 168ro.online ไปเก็บในเครื่องแล้วแปลงแต่ละหน้าเป็นไฟล์ HTML หน้าเดียวเพื่อเล่นออฟไลน์ (Cache Storage) |
| `js/site168.js` | ปุ่มเปิด 168ro.online และหน้าเว็บเต็มจอที่ฝังเว็บจริงในไอเฟรม โหลดครั้งแรกครั้งเดียว ซ่อนแทนการปิด (ดู js/site168.js) |
| `js/spam-guard.js` | NFKC-normalized multi-signal spam, affiliate and gambling-promotion classifier applied before search/research model-context injection. |
| `js/term.js` | เทอร์มินัลจริงบนมือถือ (เชลล์เนทีฟ) + คำสั่ง nino; wraps GitHub and Shell/tool output as untrusted data before returning it to model context. |
| `js/thought-filter.js` | ตัวกรองบันทึกความคิดแบบกฎ (ฟังก์ชันล้วน) แสดงธงใน LOGS คิด ไม่เรียกโมเดล |
| `js/threads.js` | หัวข้อแชท: แต่ละแชทมีข้อความ ประวัติ LLM ไฟล์ และตัวละครของตัวเอง ตั้งชื่อจากบริบท เปิด เปลี่ยนชื่อ ลบ และคืนแชทที่ใช้งานอยู่หลังรีโหลด |
| `js/ui-dock.js` | จัดตำแหน่งปุ่ม: ย้าย GH และศูนย์ดาวน์โหลดฉากไปแถบเลื่อนด้านบน และเปลี่ยนปุ่มแนบรูปเป็นเครื่องหมายบวก |
| `js/ui-input.js` | ส่งข้อความ ยกเลิกงาน คัดลอก ตัวตรวจ (inspector) และแท็บ |
| `js/ui-render.js` | วาดแชท/ข้อความ/เช็กลิสต์/แบนเนอร์/ toast และแถบงบ |
| `js/ui-tools.js` | หน้าต่างเครื่องมือ UI: นำเข้าไฟล์ นำเข้า/ส่งออกความจำ ตั้งค่า ค้น/แทนที่ |
| `js/video-surface.js` | ศูนย์กลางวิดีโอ (ninoVideo): ซ่อนคลิปจนกว่าเฟรมแรกพร้อม และดักจับ <video> ทุกตัวใน DOM |
| `js/web-search.js` | ค้นเว็บ (เปิด/ปิดได้) ใช้ในแชทและห้องเรียน: Wikipedia, DuckDuckGo, Stack Overflow, Google ผ่าน Gemini; เครื่องมือ web_search |
| `js/zombie.js` | ปุ่มเปิด Zombie Warehouse และหน้าเกมเต็มจอในไอเฟรม ใช้สำเนาในแอปก่อน ไม่มีก็เปิดเว็บจริง (ดู js/zombie.js) |
| `legacy/` | ของรุ่นเก่าที่เก็บไว้อ้างอิง (ไม่โหลดในแอป) |
| `local-ai/bridge.js` | สะพานคุยกับเซิร์ฟเวอร์ Local AI (ตั้งค่าอุณหภูมิ/บริบท/persona) |
| `local-ai/endpoint.js` | รายการเอนด์พอยต์สำเร็จรูป (Ollama, llama-server, MNN ...) + ค้นหา/สร้างคีย์ |
| `local-ai/health.js` | จุดสถานะสุขภาพเซิร์ฟเวอร์ Local AI |
| `local-ai/key.js` | โหมดคีย์ Local AI + รายชื่อเครื่องมือที่ AI ตัวเล็กใช้ได้ (ALLOW) |
| `local-ai/ui.js` | หน้าตั้งค่า Local AI |
| `mim/` | มิ้ม: ระบบความรู้ส่วนตัวที่ผู้ใช้สอนเอง ทำงานออฟไลน์ ไม่ใช่โมเดลภาษาและไม่เรียกเครือข่าย ดูคู่มือ mim/MANUAL_TH.md |
| `mim/rust/` | Rust/WASM MiM Thai lexicon Viterbi engine; preserves JavaScript Unicode token boundaries and is parity-tested against the existing reference. |
| `packs/` | แพ็กฉาก (สื่อที่ไม่อยู่ในตัวติดตั้งหลัก) โหลดตามต้องการผ่านศูนย์ดาวน์โหลดฉาก; manifest.json สร้างโดย tools/make-packs.py |
| `patches/` | เลิกใช้ — เนื้อหาย้ายเข้าหอสมุดสกิลแล้ว (ลบโฟลเดอร์ได้) |
| `plugins/` | NINO-owned Codex plugin bundles; source remains the canonical NINO policy and skill library. |
| `runtime/agent/` | Persistent Runtime Agent: durable task journal, authenticated API, provider registry, sandbox command execution and recovery. |
| `skills/` | หอสมุดสกิล หมวด › ชั้น › เล่ม (Skill.md + notebook.md คู่กันเสมอ) + _gates.md ประตูตัดสินใจ — สารบัญอยู่ใน NOW.md |
| `third_party/` | โค้ดจากโปรเจกต์ภายนอกที่นำมาใช้ (มีใบอนุญาตคู่กันในโฟลเดอร์) |
| `tools/TESTS.md` | แคตตาล็อกเทสต์ทั้งหมดของโปรเจกต์: ชุดไหนทำอะไร รันด้วยคำสั่งอะไร ใช้เวลาเท่าไร |
| `tools/admission-policy.js` | Pure risk-tier classification and fail-closed evidence evaluation for direct-to-main candidate admission |
| `tools/agent-capability-audit.js` | Read-only validator for the House agent source inventory, targeted regression coverage, evidence index and evidence-backed rat labels. |
| `tools/agent-capability-audit.test.js` | Negative-fixture tests for the agent capability audit, including missing source/test paths and unsupported passed claims. |
| `tools/agent-input-trust-policy.js` | Pure trust-boundary policy for classifying external AI inputs as data, checking evidence integrity, and gating scoped agent actions |
| `tools/audit-intelligence.js` | Offline read-only validator for revision-bound NINO audit reports, evidence references, finding/root-cause links, and re-audit invariants. |
| `tools/autonomous-command-authority.js` | Deterministic authority resolution, guarded migration executor adapter contract, conflict recovery planner, durable ledger replay validation, and post-action verifier |
| `tools/autonomous-operation-ledger-postgres.js` | Transactional PostgreSQL-backed durable operation ledger with idempotent claims, revision-CAS state transitions, and a deduplicated recheck queue |
| `tools/base-watchdog.js` | Deterministic read-only CLI for main protection, PR check buckets, shared-file collisions and sensitive-path monitoring. |
| `tools/check.js` | ด่านตรวจสถิต (ไวยากรณ์ ลำดับ script สัญญา JS↔Kotlin เอกสาร/สกิล/ด่านอนุมัติ) รัน: node tools/check.js [--strict] |
| `tools/ci-gate.sh` | ประตูตรวจที่ไม่ใช้เบราว์เซอร์ สำหรับ CI ของ unpack-zip (ซิปต้องครบ, check, NOW, packs และเทสต์ node ทั้งหมด) รันทุกขั้นแล้วสรุปผล |
| `tools/ci/` | สคริปต์ CI (บันเดิล OTA, APK, เซ็นชื่อ, ปล่อยรุ่น) |
| `tools/claude-session-bridge.js` | Opt-in Claude Code task/House Bus consumer: validates bounded Issue #204 envelopes, returns untrusted additionalContext, and writes local delivery metadata only; no GitHub writes, repository edits, provider dispatch, or permission grants. |
| `tools/dependency-impact.js` | วิเคราะห์ผลกระทบย้อนกลับจาก dependency graph ที่มีหลักฐานจาก require/import, Kotlin imports, HTML entrypoints และ manifest; รายงานระดับความเสี่ยงและข้อจำกัดแบบ deterministic |
| `tools/file-guardrails-check.js` | CLI ตรวจ audit ของ File Guardrails และจำแนก diff แบบ fail-closed โดยไม่ใช้เครือข่ายใน self-test |
| `tools/file-guardrails.js` | ตัวจำแนกและตรวจนโยบายไฟล์แบบอ่านอย่างเดียว; ไม่ให้สิทธิ์ ไม่อนุมัติ และไม่แก้ไฟล์ |
| `tools/file-guardrails.json` | นโยบายรายการ path สำหรับ protected, immutable, critical, generated และ owner-confirmation |
| `tools/file-roles.json` | บทบาทของแต่ละไฟล์ (ต้นทางของแผนที่ไฟล์ใน NOW.md) — เพิ่มไฟล์ใหม่ต้องเพิ่มบรรทัดที่นี่ |
| `tools/gen-codemap.js` | สร้าง house/CODEMAP.md และ source-evidenced dependency graph สำหรับวิเคราะห์ผู้ใช้ไฟล์ย้อนกลับ (require/import, Kotlin imports, HTML entrypoints, skill manifests); ระบุข้อจำกัด ไม่อ้าง runtime reachability |
| `tools/github-pr-mutation-adapter.js` | GitHub PR mutation adapter with exact-head merge precondition and explicit unsupported atomic base-retarget contract |
| `tools/github-stack-evidence.js` | Pure read-only classifier for GitHub-native stack metadata versus verified manual PR base chains; preserves unknown evidence and never mutates GitHub |
| `tools/lane-check.py` | ตรวจว่า PR ที่เปิดอยู่แตะไฟล์ในเลนเดียวกับงานของเราหรือไม่ (อ่านอย่างเดียว) |
| `tools/lanes.json` | แผนที่เลนของงานคู่ขนาน Claude กับ ChatGPT (ใช้กับ tools/lane-check.py) |
| `tools/make-manifests.py` | สร้าง home.json · skills/manifest.json · ai/manifest.json |
| `tools/make-now.js` | สร้าง NOW.md จากโค้ดจริง (--check = ตรวจว่าตรงไหม) |
| `tools/make-packs.py` | สร้าง packs/manifest.json (ขนาด+sha256+เวอร์ชันจากเนื้อไฟล์) --check = ตรวจว่าตรงไหม |
| `tools/merge-guard.js` | ตรรกะประตู Merge แบบ fail-closed: required checks ตามชื่อและ latest rerun, trusted PR Script Water Treatment หลัง bootstrap, Flux-Sim ตาม path; APK/OTA เท่านั้นที่ optional |
| `tools/merge-guard.sh` | CLI ตรวจ PR ก่อน Merge: exact head/base, ไฟล์ครบ, latest check-run ตามเวลา/ID, Flux-Sim ตาม path, trusted PR gate หลัง bootstrap และยืนยันว่า PR ไม่เปลี่ยนระหว่างตรวจ |
| `tools/mim-rust/` | Reproducible build source for the MiM Rust WebAssembly core, called by the existing OTA/APK preparation pipeline. |
| `tools/mirror-168ro.sh` | ดาวน์โหลดเว็บ 168ro.online เก็บเป็นสำเนาในเครื่อง (รันบนเครื่องที่มีเน็ต) ไม่เก็บรหัสผ่าน ดู js/site168.js |
| `tools/mirror-zombie.sh` | ดาวน์โหลดเกม Zombie Warehouse เก็บเป็นสำเนาใน games/zombie-warehouse (รันบนเครื่องที่มีเน็ต) ดู js/zombie.js |
| `tools/model-release.json` | รายการโมเดลที่ปล่อยเป็น Release พร้อม revision, sha256, ขนาด และใบอนุญาต |
| `tools/model-release.py` | ดาวน์โหลดโมเดลจาก Hugging Face ที่ revision ที่ปักไว้ ตรวจขนาดและ sha256 แล้วปล่อยเป็น GitHub Release (รันใน CI เท่านั้น) |
| `tools/nds-core/` | Archived Go NDS source and old probe tools retained only for PR205 historical provenance; not imported, built, tested by active NDS CI, or shipped in web/Android bundles. |
| `tools/operator-decision-engine.js` | Deterministic advisory decision engine for reusing, consolidating, or safely migrating repository task PRs; performs no GitHub mutations |
| `tools/perf-formula.js` | สูตรเปรียบเทียบประสิทธิภาพ (ค่ากลาง ความกระจาย การตัดสิน) ใช้ร่วมกับ perf-startup.js |
| `tools/perf-startup.js` | วัดเวลาเปิดแอปด้วยเบราว์เซอร์จำลอง เทียบกับค่าพื้นฐาน (ยังไม่อยู่ในประตูตรวจ จนกว่าจะมีค่าพื้นฐานที่นิ่งแล้ว) |
| `tools/registry-shards.js` | Symlink-safe sharded registry loader using live-main policy metadata, duplicate rejection, and deterministic merge order. |
| `tools/release.sh` | ปล่อย NINO.zip ด้วยคำสั่งเดียว ตามลำดับเดิม หยุดทันทีเมื่อขั้นใดล้ม ไม่คัดลอกไปปลายทางถ้าไม่ผ่าน |
| `tools/repo-bottleneck-engine.js` | Pure evidence-first analyzer for CI queues, slow/flaky jobs, stale PR evidence, dependencies, hard gates and capacity pressure; advisory only |
| `tools/repo-conveyor-execution-guard.js` | Pure execution guards for snapshot drift, path leases, idempotency and append-only checkpoint chain validation; does not persist state or mutate GitHub |
| `tools/repo-conveyor-topology.js` | Pure repository topology planner that keeps all PR bases on live main and models prerequisite work as waits rather than permanent stacked branches; includes read-only base reconciliation. |
| `tools/repo-intelligence-collector.js` | Read-only GitHub API collector that creates exact-SHA repository snapshots, a privacy-redacted bounded Events API ledger, and retained latest trigger-event metadata. |
| `tools/repo-intelligence-dashboard.js` | Builds a self-contained HTML browser dashboard and SVG from a single exact Repository Intelligence JSON snapshot; no network access, credentials, or repository mutation. |
| `tools/safe-edit.py` | แก้ไฟล์ที่มีอยู่แบบปลอดภัย: ต้องส่ง hash ที่อ่านไว้ และข้อความเดิมต้องเจอครั้งเดียว |
| `tools/script-admission.json` | Candidate-scoped admission records for changed scripts: purpose, necessity, reuse checks, regression tests, and preserved ancestor capabilities |
| `tools/script-filter.js` | Trusted-base Script Water Treatment resolving exact live-main ancestry and current-main capability evidence; never pins PR or historical commit identity as the base. |
| `tools/script-filter.test.js` | Regression tests for live-main Script Water Treatment, trusted capability-map transition, admission retention, path safety, and duplicate scanning. |
| `tools/setup-browser.sh` | ติดตั้ง Playwright + Chromium สำหรับเทสต์เบราว์เซอร์ (ไม่รวมเบราว์เซอร์ในซิป) ขนาดจอเทสต์ 390x844 |
| `tools/sim/` | Flux-Sim: เปลือกตัวจำลองมือถือ (หน้า HTML ล้วน ไม่อยู่ในชุดแอปที่ใช้จริง; prepare-web ตัดโฟลเดอร์ tools ออก) ระยะ P1 หน้าโฮมและแผงควบคุม |
| `tools/status-change-detector.js` | Pure comparison helper that filters volatile observation metadata and the bot's own workflow runs before publishing meaningful repository changes. |
| `tools/status-change-detector.test.js` | Offline regression tests for Doraemon meaningful-change detection and no-change write suppression. |
| `tools/status-engine.js` | Ephemeral evidence-bound status workspace, safe XML/SVG renderer, validator and display-gated cleanup engine |
| `tools/task-envelope.js` | Deterministic validation of bounded repository task envelopes, exact-base PR provenance, and task-only PR diffs. |
| `tools/task-envelope.test.js` | Regression tests for strict task schema, path containment, read-only scope, secret-like input, exact-base validation, and rejection of mixed-content or deleted-task PRs. |
| `tools/terminal-agent-loop-policy.js` | Pure bounded candidate-loop lifecycle and fail-closed promotion policy; no GitHub, shell, filesystem, or merge side effects; adds weighted evidence completeness and fail-closed PR dependency DAG resolution. |
| `tools/terminal-agent-workspace.sh` | Terminal Agent host workspace manager: depth-100 checkout, immutable PR #205 verification, isolated candidate worktrees, and trusted Water Treatment invocation |
| `tools/test-zip.sh` | ทดสอบ NINO.zip ตัวที่ส่งจริง: ตรวจซิป แตกลงโฟลเดอร์ใหม่ แล้วรันประตูตรวจ (และ verify-all ด้วย --full) |
| `tools/test/` | เทสต์: web.test.js (ฟังก์ชันล้วน) · browser.test.js (เบราว์เซอร์จริง Playwright) · harness/native-mock |
| `tools/verify-all.sh` | รันด่านตรวจทั้งหมดในคำสั่งเดียว (static, web test, browser test, เอกสารตรงโค้ด, แพ็ก, JVM) |
| `tools/worklog.csv` | บันทึกจำนวนรอบแก้ซ้ำและเวลาต่องาน ใช้วัดว่าการปรับแผนได้ผลหรือไม่ |

## เครื่องมือของ AI (อ่านจากโค้ด)
- รีโป GitHub: gh_tree gh_outline gh_read gh_grep gh_edit gh_create gh_delete gh_move gh_diff gh_status gh_discard gh_commit gh_pr gh_history gh_restore gh_multi_read gh_read_func gh_diagnose
- หอสมุด/ไฟล์: sh skill_index skill_match skill_read skill_note skill_new self_patch self_reset
- ทางลัดแก้โค้ด: edit_batch edit outline read_range grep_files undo multi progress_check
- สมุดงาน/แผน/Skill.md: wallet budget_check journal_note skill_load skill_save skill_sync skill_pull plan_table recall remember switch_mode
- ฝากงานโมเดลถูก: delegate (ใช้ได้เมื่อตั้งคีย์ 9arm)
- ตรวจสุขภาพ: lib_health cache_report (ผู้ใช้: `nino lib` `nino cache` ในเทอร์มินัล · เรียกสกิลเองด้วย /ชื่อเล่ม ในแชท)

## ผู้ให้บริการโมเดล
- Gemini (ค่าเริ่มต้น) · Local AI (OpenAI-compatible บนเครื่อง/เครือข่าย)
- 9arm: https://gateway.9arm.co/v1 · โมเดลเริ่มต้น qwen3.8-27b-fp8

## ด่านตรวจ (รันก่อนส่งงานเสมอ)
- `node tools/check.js` ด่านสถิต (เพิ่ม `--strict` = เอกสาร/แมนิเฟสต์ที่สร้างอัตโนมัติต้องตรงเป๊ะ) · `node tools/test/web.test.js` · `node tools/test/browser.test.js` (ต้องมี Playwright) · `node tools/make-now.js`
- หลังเพิ่ม/ลบไฟล์ หรือเปลี่ยนเครื่องมือ: `node tools/make-now.js && python3 tools/make-manifests.py`

## หอสมุดสกิล (หมวด/ชั้น: เล่ม)
คำอธิบายแต่ละเล่มและประตูตัดสินใจอยู่ในสารบัญสกิลของพรอมต์ (และ `skills/_gates.md`) — ไม่ซ้ำที่นี่เพื่อไม่ให้ไฟล์นี้อ้วน ตรวจสุขภาพด้วย `nino lib` / `lib_health`
- code/analysis: code-analysis, decision-record, reuse-first, structural-understanding
- code/debug: debug-loop, debug-mantra, post-mortem
- code/delegate: qwen-agent
- code/editing: anti-loop, fact-first, fast-edit
- code/review: scrutinize, security-review, silent-failure-hunter, verify-loop
- code/testing: tdd-loop
- code/web-files: html-workbench, ui-fix-mobile
- lab/games: amongai, outlaw
- lab/research: research-method
- lang/thai: thai-text
- library/keep: library-audit, notebook-keeping, over-engineering, pointer-audit, skill-evolution
- library/make: skill-writer
- system/android: android-native
- system/budget-plan: compact-at-boundary, plan-and-budget, prompt-cache, qwenchance
- system/local-ai: local-brain
- system/repo-self: allied-ai-accession, autonomous-conveyor, careful-mode, gideon-mirror-entp, github-commander, github-ops, home-inspect, nino-entp, reposcout-engine, self-fix, self-upgrade, session-continuity, tool-intelligence, visual-situational-intelligence, workflow-quality
- work/comms: management-talk, visual-technical-report
