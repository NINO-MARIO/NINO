# แคตตาล็อกเทสต์ของ NINO

ไฟล์นี้บอกว่ามีเทสต์อะไรบ้าง ทดสอบอะไร และรันอย่างไร อัปเดตเมื่อเพิ่มชุดเทสต์ใหม่

## 1. ทดสอบ NINO.zip (ตัวที่ส่งจริง)

| คำสั่ง | เวลาโดยประมาณ | ทำอะไร |
|---|---|---|
| `bash tools/test-zip.sh NINO.zip` | ~12 วินาที | ตรวจซิปไม่เสียหาย ไม่มีไฟล์ต้องห้าม (โมเดล .gguf, Q2_K, ไฟล์เกิน 25 MB) workflow ใน .github ตรงกับ android/ci ทุกไบต์ แล้วแตกซิปลงโฟลเดอร์ใหม่และรัน ci-gate |
| `bash tools/test-zip.sh --full NINO.zip` | ~9–10 นาที | ทำทุกอย่างข้างบน และเทสต์เบราว์เซอร์ทั้งชุด (verify-all.sh) ต้องมี Chromium ตามที่ระบุในหัวข้อ 5 |

ถ้าไม่ระบุพาธ ตัวสคริปต์จะหา `./NINO.zip` ก่อน แล้วค่อยหา `/mnt/user-data/outputs/NINO.zip`
ผลลัพธ์แบบเต็มของ verify-all เก็บไว้ที่ `<โฟลเดอร์ทดสอบ>-verify-all.log`

## 2. ประตูตรวจ (ไม่ใช้เบราว์เซอร์)

| คำสั่ง | จำนวนการตรวจ | ดูอะไร |
|---|---|---|
| `node tools/check.js --strict` | 643 รายการ | โครงสร้างโปรเจกต์ ไฟล์ทุกไฟล์มีบทบาทใน file-roles.json ไฟล์ข้อมูลและ workflow ถูกต้อง |
| `node tools/make-now.js --check` | 1 | NOW.md ตรงกับโค้ด (ถ้าไม่ตรง รัน `node tools/make-now.js`) |
| `python3 tools/make-packs.py --check` | 1 | ไฟล์ packs ตรงกับโค้ด |
| `bash tools/ci-gate.sh` | 32 ขั้น | ประตูที่ GitHub รันหลัง unpack: ไฟล์ที่ต้องมี, check, NOW, packs, เทสต์ node ทั้งหมด (รวมตัดพื้นหลัง GrabCut และเทสต์มิ้ม) |

| `node tools/agent-capability-audit.js` | read-only inventory audit | ตรวจว่าเอเจนต์ทุกตัวมี source path จริง, source-index binding, regression target และ test path ที่มีอยู่; ปฏิเสธการติดป้าย passed/confirmed โดยไม่มี SHA และ evidence reference. ไม่ได้ตรวจ process ออนไลน์ |

### Agent capability and threat regression (Node, no browser)

`node house/test.js` now also runs the offline/mock LLM roster, model-pool and model-search tests; delegate boundary tests; proxy HMAC heartbeat, replay and allowlist tests; runtime heartbeat reporter tests; and the agent-capability-audit negative fixtures. The browser integration workflow additionally runs outbound-host, chat-context wiring and native-model roster regressions. These validate repository code paths, not live provider sessions.

### GVSI — Visual Situational Intelligence (Node, no browser)

`node tools/test/status-engine.test.js` checks source-to-observation binding, rejection of unknown evidence IDs, XML escaping, SVG active-content rejection, display-confirmed cleanup, preservation of the minimal cleanup audit, and retention of evidence when display is not confirmed. It does not test provider connectivity or prove that an external AI runtime is installed.

## 3. ประตูเต็ม (ใช้เบราว์เซอร์)

`bash tools/verify-all.sh` รันประมาณ 70 ขั้น แบ่งเป็นกลุ่มดังนี้

- **โครงสร้างและเว็บ:** check strict, web.test.js (ตรวจหน้าเว็บ)
- **วันที่:** date-utils.test.js (เวลาจริงในพรอมต์และเครื่องมือ now)
- **เบราว์เซอร์ทั่วไป:** browser, offline (service worker, ตัดเน็ตแล้วเปิดได้), หน้าแชต, เมนูวงโคจร, เพลง, เลเวลอัป, ศูนย์ LLM, Terminal Agent อ่าน Repository ผ่าน GitHub API แบบ read-only (จำลอง API/Gemini, อ่านบรรทัดยาวต่อ, เก็บคำเตือนเมื่อ trim history, แยก GH/RUN, ปฏิเสธ fallback เมื่อไม่มี GitHub config และบล็อก RUN-only fallback ในงาน Repository, ตรวจ delimiter ใน template interpolation รวม nested template literals, ตรวจ JavaScript syntax ของ script-compatible .js/.cjs และข้าม parser เมื่อพบ ES module import/export รวมคำขอภาษาไทยที่ระบุ NINO/โค้ด, ทดสอบ retry เมื่อเครือข่ายสะดุดและแจ้งข้อผิดพลาดเมื่อ retry ไม่สำเร็จ, ตรวจ Android GitHub Token migration เข้า Native Vault โดยไม่ผ่าน JavaScript fetch options, ตรวจ cache refresh เมื่อ branch HEAD เปลี่ยน, แจ้ง GitHub Blob 404 โดยไม่ fallback ไป Shell, redacts GitHub/provider tokens, Google/OpenAI API keys, Bearer tokens, JWTs และ PEM keys ก่อนแสดงผลหรือส่ง Gemini; ครอบคลุม Shell output/errors, command echo/history, agent logs และ Gemini history; มี regression ตรวจ credential ที่ผู้ใช้พิมพ์เองด้วย)
- **โมเดลในเครื่องและ Local AI:** local-llm, local-llm-download, llm-page (หน้า LLM ของคอนโซล: ปุ่มใช้งาน ตรวจระบบ ส่งทดลองไม่ค้าง API จำลอง), local-code-guard, llm-native (Android bridge จำลอง)
- **NDS (เกมคอนโซล):** ห้อง, นำเข้า, เฟิร์มแวร์เป็นทางเลือก, FreeBIOS, player, คลังตลับ, detective และ gofront (python); Rust WASM smoke executes the committed `nino-self-test.nds` with the actual Rust core and checks ARM9 KEYINPUT-to-pixel behavior for A/RIGHT/release, framebuffer, stylus API, stereo-buffer contract, save/savestate rollback, malformed-ROM safety, and non-gating frame timing. The required Chromium `nds-rust-playtest` builds the actual Rust/WASM core and drives the real player UI, checking framebuffer input response, stylus forwarding, audio-buffer consumption, IndexedDB save/state persistence, pause/resume, and both screen layouts. Hosted CI does not prove audible speaker output or physical-phone performance, and the synthetic cartridge is not commercial-game compatibility evidence.
- **มิ้ม (ผู้ช่วยความรู้):** engine-tests (53 เคส), charlm-infer (โมเดลตัวอักษรใน JS ตรงกับ Python ทุกตำแหน่ง ไม่มีเครือข่าย), clustlm-infer (โมเดลระดับกลุ่มอักขระใน JS ตรงกับ Python ทุกตำแหน่ง ไม่มีเครือข่าย), ngramlm-infer (โมเดลนับจำนวนใน JS ตรงกับ Python ทุกตำแหน่ง ไม่มีเครือข่าย), transformer-mix (Transformer ตัวอักษรและส่วนผสมกับนับจำนวนใน JS ตรงกับ Python ทุกแถว ดัชนีอักษรตรงกัน ไม่มีอิโมจิ เวลาพิมพ์สด), brain-refs (การอ้างอิงและขั้นตอนคิดต่อคำตอบ ไม่ส่งต่อโมเดลภายนอก โมเดลเลือกเฉพาะกลุ่มที่ผ่านเกณฑ์เดิม), spell-pairs (คู่คำผิด-คำถูกของตัวสะกดคำ: กรองแล้วไม่แก้คำที่ถูก), known-words (ตัวกรองคำจริง: ไม่มีผลลบลวง), typofix-chat (แก้คำพิมพ์ในเส้นทางตอบ), suggest-engine (สมองแถบคำแนะนำ), mim-e2e-browser (เดินตามผู้ใช้จริงในเบราว์เซอร์: ตัวละครเมฆ SVG ที่เขียนเอง, กะพริบตาอัตโนมัติ, เปลี่ยนสี/สีหน้าแบบเรียลไทม์ด้วย allowlist, ปฏิเสธ CSS ที่ไม่อนุญาต, สอน ถามคำพิมพ์ผิด และแถบแก้คำผิด), charlm-suggest-popup (คำแนะนำพิมพ์ต่อในป็อปอัพ: ปิดเป็นค่าเริ่มต้น), spell-test (ตัวสะกดคำ: เกณฑ์ไม่เดา), nextword-test (คู่คำถัดไปแบบถอยไปใช้ความถี่), mim-assist-popup-test (แถบช่วยพิมพ์และ LOG ใต้คำตอบ), play-test, gaps, nadia (ไม่ใช้เครือข่าย), learn, chat-behavior, followup, adapt, feedback และ UI, memory-tools, selfstudy, eval-retrieval --gate (กันตอบผิด)
- **ตัดพื้นหลังรูป (GrabCut):** cutout-core (ทดสอบอัลกอริทึม 18 เคส รวมความเร็ว) และ cutout-ui (ปุ่มกรรไกรในถาดรูป ตัดจริงในเบราว์เซอร์ 13 การตรวจ)
- **โมเดลที่เปิดพร้อมกัน:** llm-roster (node: การตรวจ การเลือกตามบทบาท ลองตัวถัดไป ไม่รั่วคีย์ ยกเลิก หมดเวลา เรียกพร้อมกัน สตรีม 54 เคส) และ llm-roster-ui (browser: ฟอร์ม ประวัติการเรียก แชตจริงผ่านทะเบียน แบบสตรีม ไม่มีการเลื่อนแนวนอนบนมือถือ 19 การตรวจ)
- **ความจำแชต:** chat-memory (node: ข้อเท็จจริง 12 ข้อหลัง 300 ข้อความ 16 เคส) และ chat-memory-ui (browser: chatTurn จริง สรุปเข้า system prompt คงอยู่หลังบันทึกและรีโหลด 13 การตรวจ)
- **สุขภาพหอสมุดสกิล:** `lib-health.test.js` (node: ตรวจเลขบรรทัดของปัญหา, diagnostics ภายใน code fence, การจัดกลุ่มชั้นหมายเลขเป็นซีรีส์ และลำดับเล่ม)
- **เว็บและห้องสมุด:** web-ddg-library.test.js (browser): DuckDuckGo HTML ไม่ใช้คีย์ (แยกผล, ตัดโฆษณา, แจ้งเมื่อถูกขอให้ยืนยันว่าไม่ใช่บอท), ห้องสมุด (หนังสือ + โน้ต, จัดอันดับตามคำหายาก), ชั้นความรู้ ในปุ่มเว็บ แชต และห้องเรียน
- **Hybrid RRF (ฟีเจอร์ใหม่ ปิดเป็นค่าเริ่มต้น):** hybrid-rrf.test.js (node: สูตร RRF, ตัดคำ, trigram, สวิตช์) และ rrf-browser.test.js (browser: ปิด flag ตรง baseline ทุกไบต์ เปิดแล้ว recall@4 และ MRR ไม่แย่กว่า เวลาสร้างดัชนีครั้งแรก ไม่เกิน 300 ms) ชุดทดสอบอยู่ที่ tools/test/fixtures/rrf-fixture.json และ snapshot ของระบบเดิมที่ rrf-baseline.json (ถ้าเนื้อหาห้องสมุดเปลี่ยนโดยตั้งใจ ต้องสร้าง snapshot ใหม่จากระบบเดิม)
- **ปุ่ม RRF:** rrf-toggle.test.js (browser): ปุ่มซ้ายของปุ่มตัวโน้ตในทุกแท็บที่มีปุ่มนี้ กดสลับแล้วจำค่า ไม่ใส่ซ้ำ
- **คลังความรู้:** knowledge-pages.test.js (node: ไฟล์ pages/NNN.md, เพดาน 100, หน้าต่อเนื่อง, พื้นที่เก็บเต็ม) และ knowledge-pages-browser.test.js (browser: ปุ่มในหน้าเล่ม ลูกศรขอบกระดาษ พลิกพร้อมแอนิเมชัน บันทึก เก็บค่า)
- **คลังความรู้ เฟส B (เครื่องมือ AI + ผู้เขียนหลังเรียน):** knowledge-tools.test.js (node: แบ่งหน้า ค้นเล่ม เพดานอ่าน 3000 เขียน 6000 บล็อกพรอมต์ dispatchTool ผู้เขียนกรณียกเลิกและ JSON ผิดรูปแบบ) และ knowledge-tools-browser.test.js (browser: พรอมต์มีบล็อก เขียนลงไฟล์จริง ห้องเรียนจริงเรียกผู้เขียนแล้วเขียนหน้าถัดไป)
- **คลังความรู้ เฟส C (ค้นทุกเล่ม):** knowledge-search.test.js (node: จัดอันดับ หัวเรื่อง ตัวกรองเล่ม ขีดจำกัด แก้/ลบ/เพิ่มหน้า แคช การค้นพร้อมการเขียน เวลา) และ knowledge-search-browser.test.js (browser: เขียนด้วยเครื่องมือแล้วค้นผ่าน dispatchTool ตัวกรองเล่ม ผลไม่เกิน 5 เวลาในแอป)
- **วิจัย:** research/llm/test_charlm.py (numpy)

- **Android Native Vault:** `gradle -p android testSimUnitTest` ตรวจว่า GitHub Token ถูกส่งได้เฉพาะ HTTPS `api.github.com` พอร์ตมาตรฐาน ผ่าน Authorization เท่านั้น และปฏิเสธ host เลียนแบบ, user-info, พอร์ตผิด, header/query route และ URL ที่ไม่ใช่ HTTPS.

## 4. รันเทสต์เดียว

ทุกไฟล์ใน tools/test/ และ mim/tests/ รันได้โดยตรง เช่น
- `node tools/test/game-foundry-scene-core.test.js` — Game Foundry Scene Core v1: schema checks, geometry bounds, stable IDs, hierarchy, atomic patches, revision/CAS, idempotency, undo/redo and deterministic serialization. The same suite is also loaded by `web.test.js` in CI.
- `node tools/test/cutout-core.test.js`
- `node mim/tests/eval-retrieval.js --gate`
- `node tools/test/cutout-ui-test.js` (ต้องมี Chromium)

## 5. ติดตั้งเบราว์เซอร์สำหรับเทสต์

`bash tools/setup-browser.sh` ติดตั้ง Playwright และ Chromium (ราว 650 MB ไม่รวมอยู่ในซิป) ขนาดจอที่เทสต์ใช้คือ 390 × 844 ตั้งค่าที่ `tools/test/harness.js`

### Terminal Agent candidate loop policy

- `node tools/test/terminal-agent-workspace.test.js` ตรวจ candidate worktree safety, exact base/head SHA, required gates, repair ceiling, Tier 2/3 promotion evidence และการพักรอเมื่อ main ยังไม่มี branch protection

## 6. เครื่องมือตรวจอื่น ๆ

- `tools/test/harness.js` เซิร์ฟเวอร์ในเครื่อง + Chromium + native-mock ใช้ร่วมกันทุกเทสต์เบราว์เซอร์
- `tools/nds-core/detective.py` ตรวจข้อผิดพลาดในโปรเจกต์ NDS (มี --selftest ที่ใส่ข้อบกพร่องไว้แล้วต้องจับได้)

### Persistent Runtime PostgreSQL store

- `node runtime/agent/postgres-store.test.js` ตรวจ schema-version gate, bounded task input, idempotent enqueue, atomic `SKIP LOCKED` claim contract, database-time lease renewal, fencing-token rejection, conditional completion/failure, payload-free queue metrics และ pool lifecycle ด้วย mock pool.
- `node runtime/agent/postgres-store.integration.test.js` ใช้ฐานข้อมูล PostgreSQL ชั่วคราวใน GitHub Actions เพื่อทดสอบ migration จริง, concurrent claims, stale fencing, retries, expired-lease recovery, aggregate stats และ pool reopen. สคริปต์ปฏิเสธฐานข้อมูลที่ไม่ใช่ loopback ชื่อ `nino_runtime_test`; ไม่แตะ Neon หรือฐานข้อมูลภายนอก.

## 7. เกณฑ์ว่างานเสร็จ (ใช้กับทุกงาน)

งานถือว่าเสร็จเมื่อผ่านสองคำสั่งนี้ตามลำดับ:
1. `bash tools/ci-gate.sh` (ประตูไม่ใช้เบราว์เซอร์)
2. `bash tools/test-zip.sh <ซิปที่บรรจุใหม่>` (ทดสอบซิปที่จะส่ง)

ถ้าแก้โค้ดหน้าเว็บหรือ JS ของแอปด้วย ให้รัน `bash tools/test-zip.sh --full <ซิป>` เพิ่มด้วย
ประตูใหม่จะเพิ่มได้ต่อเมื่อความพลาดแบบเดิมเกิดซ้ำ (ดูบันทึกใน tools/lessons/ledger.json)

## 6. ฐานบรรพบุรุษแบบเคลื่อนที่ (Moving Ancestral Base)

- `node tools/test/repo-conveyor-topology.test.js` ตรวจ dependency topology, base migration preconditions และการประเมิน PR ทุกตัวเทียบกับ `main` SHA ปัจจุบัน
- `node tools/test/ci-freshness.test.js` ตรวจ workflow freshness contract: ทุก PR ต้องเทียบกับ live `main`, ต้องมี merge-base SHA ตรงกับ Main, ตรวจ PR ที่ตั้งฐานเป็น feature branch และปฏิเสธข้อมูล ancestry ที่ไม่ครบ
- `house/test.js` ตรวจ Council stack migration ว่า target ต้องเป็น `main`; dependency planner ให้รอ prerequisite เข้าสู่ `main` แทนการสร้าง PR ลูกที่ผูกฐานถาวรกับ PR พ่อ
- ฐานอ้างอิงเชิงปฏิบัติการคือ Git ref `main` ที่อ่านสดเท่านั้น ไม่มีเลข PR, merge commit หรือ tree snapshot ในอดีตเป็นฐานถาวร
- เมื่อ `main` เปลี่ยน SHA ต้องทำให้หลักฐานเดิมของ PR ที่ยังเปิดอยู่หมดอายุ แล้วประเมิน base ref/SHA, head SHA, merge-base, behind count, dependency และ changed paths ใหม่ทั้งหมด
- PR ที่ยังอิง feature branch เก่าต้องถูกจัดเป็น `base_mismatch`; PR ที่ตาม main ไม่ทันเป็น `ancestry_stale`; ห้าม Merge จนกว่าจะย้าย/ปรับ branch อย่างปลอดภัยและตรวจ exact-head ใหม่
- `house/NINO_SYSTEM_REGISTRY.json`, `tools/baselines/*` และเอกสารทะเบียนบรรพบุรุษเก่าเก็บไว้เป็น **historical archive / provenance only** ไม่ใช่ Merge Gate, ไม่ใช่ source of truth ปัจจุบัน และห้ามใช้ snapshot SHA เก่าเป็นเงื่อนไขขวางการพัฒนา
- การเก็บข้อมูลประวัติศาสตร์ไม่ให้อำนาจบังคับให้ PR ใหม่สืบทอดฐานเก่า; การย้ายฐานจริงยังต้องรักษาประวัติและไม่ force-push/rewrite main


## Retro-sci-fi kawaii UI

- Android PR static-check job runs an inline Node contract test for the existing Thai/pixel font choices, six status-chip meanings, non-color marker, reduced-motion fallback, and readable status typography.
