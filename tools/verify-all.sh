#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/.."
fail=0
step() { echo; echo "== $1"; shift; "$@" || { echo "FAILED: $*"; fail=1; }; }
step "static gate (strict)" node tools/check.js --strict
step "dependency impact graph tests" node tools/test/dependency-impact.test.js
step "web tests" node tools/test/web.test.js
step "native answer stream + focus-chat bubble (node)" node tools/test/answer-stream.test.js
step "gh branch/PR guard (node)" node tools/test/gh-branch.test.js
if [ -d node_modules/playwright ] || [ -n "${PLAYWRIGHT_BROWSERS_PATH:-}" ] || command -v npx >/dev/null 2>&1; then
  step "browser tests" node tools/test/browser.test.js
  step "run_js: iframe/worker sandbox ไม่เห็น API key ไม่ต่อเครือข่าย หมดเวลาแล้วจบ web_fetch เฉพาะ https" node tools/test/run-js-sandbox-test.js
  step "คีย์ Gemini อยู่ใน header ไม่อยู่ใน URL" node tools/test/key-header-csp-test.js
  step "CSP meta ในหน้าเข้าแอป 5 หน้า ไม่มีการละเมิด CSP ตอนเปิดหน้า" node tools/test/csp-meta-test.js
  step "คีย์ Gemini ในตู้นิรภัย: ย้ายเข้าตู้ ส่งผ่าน bridge ล้างได้" node tools/test/key-vault-gemini-test.js
  step "รหัส Claude proxy และ Gemini proxy ในตู้นิรภัย (bridge 9): ย้าย ส่งผ่านเนทีฟ ล้างได้" node tools/test/key-vault-claude-gp-test.js
  step "คีย์ 9arm ในตู้นิรภัย (bridge 9): ย้าย ส่ง Bearer ผ่านเนทีฟ ล้างได้" node tools/test/key-vault-ninearm-test.js
  step "หน้าล็อบบี้เปิดแอป: เข้า→คลิปตามลำดับ→แอป, กดข้าม, ลดการเคลื่อนไหว, คลิปเสียหาย (browser)" node tools/test/intro-lobby.test.js
  step "เปิดแอป: ไม่มี error และไฟล์ในรีโปที่ index.html อ้างโหลดได้ครบ (browser)" node tools/test/boot-smoke.test.js
  step "บ้านของ Claude: แท็บ บ้าน ในคอนโซล อ่าน state.json อย่างเดียว ไม่เลื่อนแนวนอนที่ 390 px (browser)" node tools/test/house-tab.test.js
  step "outlaw offline (service worker precache, network cut)" node tools/test/outlaw-offline.test.js
  step "Outlaw: เพลงฉากไม่หายเมื่อเฟรมค้าง (browser)" node tools/test/outlaw-audio-stall.test.js
  step "Outlaw: เสียงบนเครื่องช้า CPU 6x (วัดผล, browser)" node tools/test/outlaw-audio-slow.test.js
  step "หน้าแชท: แถบชื่อ ช่องพิมพ์ โหมดหน้าจอ บับเบิล Build/Commit (browser)" node tools/test/chat-layout.test.js
  step "เอฟเฟกต์กดปุ่มทั้งแอป: เส้นวิ่งและกระพริบ ปลอดภัยต่อผู้ไวแสง คลิกเดิมไม่เปลี่ยน (browser)" node tools/test/button-fx-test.js
  step "แคตตาล็อกโมเดลในเครื่อง: sha256 ขนาด และตรงกับ NinoLlm.kt" node tools/test/native-catalog-test.js
  step "ปุ่มโมเดล: เลือกโมเดลหลักและ Pool จากโมเดลที่ค้นพบ ซิงก์หน้าตั้งค่า (browser)" node tools/test/model-picker-test.js
  step "ปุ่มโมเดล: หมวดโมเดลในเครื่อง (แอป Android) เลือกได้ ส่งชื่อโมเดลถูก ไม่แตะ config, ไม่แสดงเมื่อไม่มีแอป (browser)" node tools/test/model-picker-native.test.js
  step "กันเครื่องค้าง: งบ RAM ตาม zip, โหลดที่เกินงบถูกปฏิเสธก่อนดาวน์โหลด, สวิตช์ปิดได้, เครื่องใหญ่ผ่าน (browser)" node tools/test/memory-guard-test.js
  step "กันเครื่องค้าง: งบ RAM ตาม zip, โหลดที่เกินงบถูกปฏิเสธก่อนดาวน์โหลด, สวิตช์ปิดได้, เครื่องใหญ่ผ่าน (browser)" node tools/test/native-ram-warn-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/agent-offline-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/agent-online-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/brain-quality-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/online-chat-wire-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/brain-shelf-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/quality-retry-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/brain-ui-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/llm-speed-test.js
  step "เอเจนต์ออฟไลน์: เครื่องคิดเลข (ไม่ใช้ eval) วันที่ แปลงหน่วย ไม่ยิงเครือข่าย (browser)" node tools/test/speed-panel-test.js
  step "ไม่มีป้ายเหลืองเริ่มแอปตอนยังไม่มีคีย์ สถานะรอ API Key ยังอยู่ (browser)" node tools/test/no-key-banner-test.js
  step "เครื่องมือออฟไลน์ในแชตจริง: ข้อเท็จจริงคำนวณไปถึงคำขอ API, คำถามทั่วไปไม่มี (browser)" node tools/test/agent-chat-wiring-test.js
  step "แผงเป็ด DuckDuckGo บนมือถือ 390 px: ปุ่มเปิดแผง ค้นและดูผล ส่งให้สรุป (browser)" node tools/test/duck-panel-test.js
  step "เว็บ: DuckDuckGo HTML ไม่ใช้คีย์ + ห้องสมุด + ชั้นความรู้ ในแชตและห้องเรียน (browser)" node tools/test/web-ddg-library.test.js
  step "วันที่: เวลาจริงในพรอมต์ทุกโหมด + เครื่องมือ now + history.log (node)" node tools/test/date-utils.test.js
  step "Hybrid RRF: ปิด flag ตรง baseline ทุกไบต์, เปิดแล้ว recall/MRR ไม่แย่กว่า, เวลา (browser)" node tools/test/rrf-browser.test.js
  step "Hybrid RRF: ปุ่ม RRF ซ้ายของปุ่มตัวโน้ตทุกแท็บ, กดสลับ, จำค่า, ไม่ใส่ซ้ำ (browser)" node tools/test/rrf-toggle.test.js
  step "Flux-Sim P0: iframe ข้าม origin แยกข้อมูลจริงของแม่, รูปแบบที่รั่วถูกตรวจพบ (browser)" node tools/test/sim-isolation.test.js
  step "Flux-Sim P1: เปลือกตัวจำลองและหน้าโฮม 360/390/430 px, คีย์บอร์ด, แผง, ปุ่มกด (browser)" node tools/test/sim-shell.test.js
  step "Flux-Sim P2: NINO ในกรอบต่างต้นทาง: แชทจากล็อบบี้ 10/10, state และสะพานผ่าน sim-agent, วิดีโอมีเสียง (browser)" node tools/test/sim-app-frame.test.js
  step "Flux-Sim P3: บัสควบคุม schema v1: เมทริกซ์สิทธิ์ 100%, origin ถูกทิ้ง, ล็อก, ปุ่มหยุด ≤ 500 ms, เชลล์+แอปจริง (browser)" node tools/test/sim-bus.test.js
  step "Flux-Sim P4: CSP สำเนาทดสอบ, allowlist จากโค้ด, console error = 0 (ปกติ ลดการเคลื่อนไหว ออฟไลน์หลังโหลด ล็อบบี้→แชท)" node tools/test/sim-p4.test.js
  step "หน้าโฮม NINO (H2a-H2b): ตาราง 4 คอลัมน์ สไลด์หลายหน้า วอลเปเปอร์ แตะ NINO เรียกสะพาน, ไม่มีคำขอออกนอก, console error = 0 (browser)" node tools/test/home-grid.test.js
  step "หน้าโฮม NINO (H2c-H2d): หน้าตั้งค่า ร้านแอป การจัดตาราง refresh แอปที่ติดตั้ง (browser)" node tools/test/home-apps.test.js
  step "หน้าโฮม NINO (P-A1): ปุ่มนั่งและปุ่มวิ่ง กดซ้ำลุก/หยุด ขยับจอยยกเลิกท่านั่ง ไม่มี error" node tools/test/home-actions.test.js
  step "หน้าโฮม NINO (เฟส 2): ปัดหมุนฉาก 3 มิติตามนิ้ว เด้งเข้าผนังถัดไปหรือกลับ ไม่มี error (browser)" node tools/test/home-turn-drag.test.js
  step "หน้าโฮม NINO (เฟส 3): เดินเข้าประตูแล้วฉากเลื่อนเข้า ตัวละครจาง ออกแล้วกลับ ไม่มี error (browser)" node tools/test/home-enter-anim.test.js
  step "หน้าโฮม NINO (เฟส 3 ภายในห้อง): ภาพภายในห้อง ศัตรู 3 ตัวโผล่จากกลางจอ แล้วเก็บเมื่อออก ไม่มี error (browser)" node tools/test/home-room-scene.test.js
  step "หน้าโฮม NINO (เฟส 4 การต่อสู้): ถือปืน ยิงโดนศัตรู หลบหลังบังเกอร์ หัวใจลด แพ้และเริ่มใหม่ ไม่มี error (browser)" node tools/test/home-combat.test.js
  step "Flux-Sim S1: ทะเบียน manifest (ตัวตรวจ 23 กรณีผิด 100%), ปุ่มจาก manifest, แอปใหม่โดยไม่แก้เชลล์" node tools/test/sim-s1.test.js
  step "Flux-OS S2: เปิด-กลับ 10/10, สถานะคงอยู่หลังสลับ, จำกัด 3 แอป, ปิดแอปไม่มีเฟรมค้าง, หยุดทันที (node)" node tools/test/sim-s2.test.js
  step "Flux-OS S3: บัสระหว่างแอป relay ผ่านเชลล์ ปฏิเสธที่ไม่ประกาศ 100%, ล็อกครบไม่มีเนื้อหา (node)" node tools/test/sim-s3.test.js
  step "Flux-OS S4: แอปที่สาม เกม Outlaw ผ่าน manifest เดียว แสดงผลและยังแสดงผลหลังตัดเน็ต ไม่มีคำขอภายนอก (node)" node tools/test/sim-s4.test.js
  step "Flux-Sim H1: โฮสต์ตัวเลือก A (เปลือกและสำเนาคนละ origin, CSP ตาม render.yaml, เกมแสดงผลข้ามต้นทาง) (node)" node tools/test/sim-h1.test.js
  step "คลังความรู้: ตรวจตรรกะ (node)" node tools/test/knowledge-pages.test.js
  step "คลังความรู้: ปุ่มในหน้าเล่ม ลูกศรขอบกระดาษ พลิก บันทึก เก็บค่า เพดาน 100 (browser)" node tools/test/knowledge-pages-browser.test.js
  step "คลังความรู้ (เฟส B): เครื่องมือ knowledge_read/write เพดาน บล็อกพรอมต์ ผู้เขียนหลังเรียน (node)" node tools/test/knowledge-tools.test.js
  step "คลังความรู้ (เฟส B): เครื่องมือในแอปจริง บล็อกพรอมต์ ห้องเรียนเรียกผู้เขียนหลังเรียน (browser)" node tools/test/knowledge-tools-browser.test.js
  step "คลังความรู้ (เฟส C): ดัชนีค้นทุกเล่ม จัดอันดับ ตัวกรองเล่ม แก้/ลบ แคช เวลา (node)" node tools/test/knowledge-search.test.js
  step "คลังความรู้ (เฟส C): ค้นในแอปจริงผ่านเครื่องมือ ตัวกรองเล่ม ผลไม่เกิน 5 เวลา (browser)" node tools/test/knowledge-search-browser.test.js
  step "เมนูโหนด >_ (วงโคจร Sci-fi): เปิด/ปิด ย้ายปุ่มกลับที่เดิม ไม่แตะที่เก็บข้อมูล (browser)" node tools/test/drawer-orbit.test.js
  step "ศูนย์กลาง LLM (llm-hub): เส้นทาง API/โมเดล คิว แคช อุ่นเครื่อง log ตรวจระบบ หน้าจอ (browser)" node tools/test/llm-hub.test.js
  step "โมเดลในแอป Android (llm-native): ninoNative bridge 5, ดาวน์โหลด, โหลด, ตอบ, ลบ, ข้อความผิดพลาดไทย (browser)" node tools/test/llm-native.test.js
  step "โมเดลในแอป Android หลายตัว (llm-native-multi): รายการจาก llm.status.models, สลับ SakThai/Qwen3, ชื่อโมเดลที่ส่งถูกต้อง (browser)" node tools/test/llm-native-multi.test.js
  step "เอเจนต์ในเชลล์ (agent): ยืนยันก่อนรัน บล็อกคำสั่งอันตราย ส่งผลกลับ (browser)" node tools/test/term-agent.test.js
  step "Terminal Agent: อ่าน Repository ผ่าน GitHub API แบบ read-only และส่งผลกลับ Gemini (browser)" node tools/test/term-agent-github.test.js
  step "CG library and chat card (browser)" node tools/test/cg-card.test.js
  step "chat card across streaming (browser)" node tools/test/stream-transition.test.js
  step "roleplay bubbles keep their data (browser)" node tools/test/roleplay-dom.test.js
  step "AI picks CG end to end (browser)" node tools/test/cg-chat.test.js
  step "เพลง: ลิงก์และปุ่มดูวิดีโอ (browser)" node tools/test/music.test.js
  step "เพลง: กรอบวิดีโอไม่โดนขอบจอ ปุ่มขยาย เพลย์ลิสต์ในเบราว์เซอร์จริง (browser)" node tools/test/music-frame.test.js
  step "168ro in-device copy: IndexedDB, clear-cache survival, offline, backup (browser)" node tools/test/site168-copy.test.js
  step "ปุ่มเร่งเสียงข้างปุ่มตัวโน้ต: ติดตำแหน่ง ค่าเริ่มต้น 0 เริ่ม/หยุดการจับเสียง (browser)" node tools/test/music-boost-ui.test.js
  step "คลังเพลงและการเร่งเสียง: เก็บถาวร เล่น เร่ง 6 dB ลดเสียงรบกวน 12 dB ลบ แผงพอดีจอ (browser)" node tools/test/music-library-ui.test.js
  step "NDS room: cartridge, shelf, BIOS gate, game page with test stub (browser)" node tools/test/nds-flow.test.js
  step "NDS room: one-pick and drag-drop import, zip, SHA-256 reference (browser)" node tools/test/nds-import.test.js
  step "NDS detective: self test (seeded defects must be caught)" python3 tools/nds-core/detective.py --selftest
  step "gofront: parser and name resolution self test" python3 tools/nds-core/gofront/check.py --selftest
  step "gofront: no syntax or name errors in the engine (both platforms)" python3 tools/nds-core/gofront/check.py
  step "NDS detective: no ERROR in the project" python3 tools/nds-core/detective.py
  step "NDS probe report: self test (gate cases)" python3 tools/nds-core/probe-report.py --selftest
  step "NDS room: Firmware is optional, ARM7 and ARM9 pass the gate (browser)" node tools/test/nds-optional-firmware.test.js
  step "NDS room: FreeBIOS button, SHA-256 check, persistence, label reset (browser)" node tools/test/nds-freebios.test.js
  step "NDS room: core contract check, test notice, broken core rejected (browser)" node tools/test/nds-core-contract.test.js
  step "NDS library: export, import in a fresh profile, refuse foreign files (browser)" node tools/test/nds-library.test.js
  step "NDS playtest: a player plays the room step by step, screenshots saved (browser)" node tools/test/nds-playtest.test.js
  step "NDS player: keys, touch pad, pause, audio, screenshot, settings, support list (browser)" node tools/test/nds-player.test.js
  step "มิ้ม popup: open, teach, enable, answer, persist, phone width (browser)" node mim/tests/mim-popup.test.js
step "มิ้ม คำแนะนำพิมพ์ต่อ: โมเดลตัวอักษร JS เทียบ Python ทุกตำแหน่ง ไม่มีเครือข่าย ไม่เสนออิโมจิ (node)" node mim/tests/charlm-infer-test.js
step "มิ้ม คำแนะนำพิมพ์ต่อ: โมเดลระดับกลุ่มอักขระ JS เทียบ Python ทุกตำแหน่ง ไม่มีเครือข่าย ไม่เสนออิโมจิ (node)" node mim/tests/clustlm-infer-test.js
step "มิ้ม คำแนะนำพิมพ์ต่อ: โมเดลนับจำนวน (Witten-Bell) JS เทียบ Python ไม่มีเครือข่าย ไม่เสนออิโมจิ (node)" node mim/tests/ngramlm-infer-test.js
step "มิ้ม คำแนะนำพิมพ์ต่อ: Transformer ตัวอักษรและส่วนผสม JS เทียบ Python ทุกแถว ดัชนีตรงกัน ไม่มีอิโมจิ เวลาพิมพ์สด (node)" node mim/tests/transformer-mix-test.js
step "มิ้ม การอ้างอิงและขั้นตอนคิดต่อคำตอบ ไม่ส่งต่อโมเดลภายนอก โมเดลเลือกได้เฉพาะกลุ่มที่ผ่านเกณฑ์เดิม (node)" node mim/tests/brain-refs-test.js
step "มิ้ม คู่คำผิด-คำถูกของตัวสะกดคำ: ไฟล์ข้อมูล คู่ที่แก้ได้ คำที่รู้จักไม่ถูกแก้ คู่กำกวมถูกกรอง (node)" node mim/tests/spell-pairs-test.js
step "มิ้ม ตัวกรองคำที่รู้จัก (Bloom จาก words_th): ไม่มีผลลบลวง ผลบวกลวงสุ่มไม่เกิน 4% (node)" node mim/tests/known-words-test.js
step "มิ้ม แก้คำพิมพ์ในเส้นทางตอบ: คำผิดได้คำตอบเดียวกับคำถูก คำถูกในชุดพัฒนาไม่ถูกแก้ (node)" node mim/tests/typofix-chat-test.js
step "มิ้ม สมองแถบคำแนะนำ (NINO.Suggest): สะกดผิด ต่อด้วย ตัวอักษร โดยไม่มี DOM (node)" node mim/tests/suggest-engine-test.js
step "วิจัย: อนุพันธ์อัตโนมัติ 18 op และกราฟ Transformer เทียบ finite difference (numpy)" python3 -I -B research/llm/test_autodiff.py
step "มิ้ม คำแนะนำพิมพ์ต่อในป็อปอัพ: ปิดเป็นค่าเริ่มต้น เปิดแล้วแสดง กดรับเติมคำ จำค่าหลังรีโหลด (browser)" node mim/tests/charlm-suggest-popup-test.js
step "มิ้ม เดินตามผู้ใช้จริงในเบราว์เซอร์: เปิดมิ้ม สอน ถามคำพิมพ์ผิด แถบแก้คำผิด (browser)" node mim/tests/mim-e2e-browser-test.js
step "มิ้ม ตัวสะกดคำ: แก้ได้เมื่อชนะชัด ไม่แก้คำที่รู้จัก ไม่เดาเมื่อเสมอ แก้คำผิดสังเคราะห์ได้ตามเกณฑ์ (node)" node mim/tests/spell-test.js
step "มิ้ม สถิติ neuropil จากข้อมูลวิจัย FlyBrain: 78 รายการ ตรงกับการคำนวณอิสระ ไม่นับซ้ำ (node)" node mim/tests/flybrain-stats-test.js
step "มิ้ม นโยบายสมองจาก pre/post (สูตรเดิม) เรียนรู้จากฟีดแบค และบันทึกความคิด Oracle (node)" node mim/tests/brain-policy-test.js
step "มิ้ม สมองตัดสินใจจาก FlyBrain: ค่าเริ่มต้นเลือก related เสมอ เรียนจากผลตอบรับ จำถาวร Oracle และสถิติตอบจากข้อมูล (node)" node mim/tests/brain-policy-test.js
step "มิ้ม ชั้นบันทึกฟีดแบค: แยกจากความรู้เดิม ไม่เขียนทับ ทนข้อมูลเสีย (node)" node mim/tests/feedback-log-test.js
step "มิ้ม สมองสไปก์: ตัดสิน เรียนจากรางวัลและโทษ จัดลำดับตัวเลือกตามการเรียน ผูกฟีดแบคกับคำตอบ (node)" node mim/tests/spiking-test.js
step "มิ้ม หน้าแผนที่ neuropil บนมือถือ 390 px: 78 แถว ค้นได้ ไม่มีแถบเลื่อนแนวนอน (browser)" node mim/tests/neuropil-map-test.js
step "มิ้ม ความรู้ภาษาไทยประถม ช่วงที่ 1: พยัญชนะ 44 ตัว สระ วรรณยุกต์ ตอบจากตารางเท่านั้น ไม่เดา (node)" node mim/tests/primary-test.js
step "มิ้ม ตัวเดาคำถัดไป: ถอยไปใช้ความถี่เมื่อไม่มีคู่คำ top-3 ตามเกณฑ์ (node)" node mim/tests/nextword-test.js
step "มิ้ม แถบช่วยพิมพ์และ LOG ใต้คำตอบ: แก้คำสะกดผิดหลังเว้นวรรค เดาคำถัดไป ซ่อนเมื่อปิด LOG บอกสิ่งที่ขาด (browser)" node mim/tests/mim-assist-popup-test.js
step "เลเวลอัปหลังรีบูต: จอรีบูต ป็อปอัพ LEVEL UP นับเลเวลเมื่ออัปเกรดเท่านั้น ลดการเคลื่อนไหว (browser)" node tools/test/level-up.test.js
step "ชั้นโค้ดของโมเดลในเครื่อง: ตรวจคำตอบก่อนส่ง (ไวยากรณ์ js, json, รั้วโค้ดปิดครบ, ไม่บอกชื่อโมเดลอื่น)" node tools/test/local-code-guard.test.js
step "วิจัย: โมเดลตัวอักษรที่เขียนเอง gradient check ควอนไทซ์ การเรียนรู้ (numpy)" python3 -I -B research/llm/test_charlm.py
step "วิจัย: Transformer ขนาดใหญ่ที่ตั้งค่าได้ gradient check ทุกชนิดพารามิเตอร์ causal จำนวนพารามิเตอร์ การเรียนรู้ (numpy)" python3 -I -B research/llm/test_bigtf.py
step "บ้านของ Claude: กฎแจ้งเตือน การอ่านคิว transcript และการประกอบสถานะ (node)" node house/test.js
else
  echo "skip browser tests (no playwright)"
fi
step "auto-continue tests" node tools/test/continue.test.js
step "card + self-stop tests" node tools/test/card.test.js
step "music logic tests" node tools/test/music-logic.test.js
step "เพลงไฟล์ในเครื่อง (bridge 7)" node tools/test/music-local.test.js
step "เพลง: ลิงก์เพลย์ลิสต์ การเล่นเพลย์ลิสต์ ตำแหน่งกรอบวิดีโอ ปุ่มขยาย (ไม่ใช้เบราว์เซอร์)" node tools/test/music-playlist.test.js
step "mood label tests" node tools/test/mood.test.js
step "Hybrid RRF: สูตร RRF, ตัดคำไทย, trigram, การค้นบนคลังทดสอบ, สวิตช์ flag (node)" node tools/test/hybrid-rrf.test.js
step "CG picker pure tests" node tools/test/cg-pick.test.js
step "research + Google tests" node tools/test/research.test.js
step "มิ้ม engine tests (53 cases from the Local AI project)" node mim/tests/engine-tests.js
step "MiM standalone World, Android launcher, WebGL and training evidence contract" node mim-world/tests/world-contract.test.js
step "MiM Thai-only Answer Validator and specialist abstention" node mim-world/tests/answer-validator.test.js
step "MiM SystemOne dataset and adapter contract" python3 -m unittest research.llm.test_systemone_pipeline research.llm.test_systemone_adapter
step "มิ้ม เล่นจริง: คำถามทั่วไปต้องตอบถูกจุด (ตัวเลข ตัวตน อารมณ์ ทักทายก่อนนอน) และไม่ตอบมั่ว" node mim/tests/play-test.js
step "มิ้ม คำถามที่ตอบไม่ได้: จดไว้ เก็บข้ามการโหลด ออกเมื่อสอนแล้ว จำกัดจำนวน" node mim/tests/gaps-test.js
step "มิ้ม พี่นาเดียร์ tests (no network)" node mim/tests/nadia-test.js
step "มิ้ม การเรียนรู้ ผู้เรียบเรียง และกฎการไม่เดา" node mim/tests/learn-test.js
step "มิ้ม ประเมินการค้นคำตอบ: เกณฑ์กันตอบผิดเพิ่ม (ไม่ใช่การวัดความฉลาด)" node mim/tests/eval-retrieval.js --gate
step "มิ้ม พฤติกรรมการคุย: คำตอบหลากหลาย เวลาจริง อารมณ์ ไม่ตอบผิดจากคำทั่วไป" node mim/tests/chat-behavior-test.js
step "มิ้ม ความจำหัวข้อในบทสนทนา: คำชี้กลับตอบถูก ไม่ตอบผิดเมื่อไม่เกี่ยว (ชุดสุ่มและชุดซ้อน)" node mim/tests/followup-eval.js
step "มิ้ม การสำรวจคำตอบและเรียนรู้จากผลตอบรับ: สำรวจน้อยเมื่อยังไม่มีผลตอบรับ และเลือกคำตอบที่ดีขึ้นตามผลตอบรับ" node mim/tests/adapt-test.js
step "มิ้ม ปุ่มเลื่อนกลับไปต้นข้อความ: ทุกคำตอบมีปุ่มมุมขวาล่าง และกดแล้วเลื่อนถูกที่" node mim/tests/to-top-test.js
step "มิ้ม ปุ่มตอบถูก/ไม่ถูก: บันทึกเข้ารายการที่ตอบ ไม่นับซ้ำ คงอยู่หลังโหลด" node mim/tests/feedback-test.js
step "มิ้ม ปุ่มตอบถูก/ไม่ถูกในหน้าจริง: แสดงเฉพาะคำตอบจากความรู้ กดแล้วล็อกและบันทึก" node mim/tests/feedback-ui-test.js
step "มิ้ม เครื่องมือความจำ: การเรียนรู้ ช่องว่าง บันทึกคำถามเปิดเอง ทดสอบซ้ำ ร่างเข้าถาดยืนยันเท่านั้น" node mim/tests/memory-tools-test.js
step "ตัดพื้นหลังรูป GrabCut (JS): ภาพสังเคราะห์ IoU ตามเกณฑ์ ผลเดิมกับอินพุตเดิม ความเร็วพอ" node tools/test/cutout-core.test.js
step "ปุ่มกรรไกรในถาดรูป: แนบรูป ลากกรอบ ตัดเลย ใช้รูปนี้ ได้ผลพื้นหลังโปร่งใส (browser)" node tools/test/cutout-ui-test.js
step "ความจำแชต: ย่อจริง ส่งสรุปเข้า system prompt จริง คงอยู่หลังบันทึกและรีโหลด (browser)" node tools/test/chat-memory-ui-test.js
step "มิ้ม เรียนเองจากข้อความที่อ่าน: ตรวจกลับ ไม่เขียนทับ คงอยู่หลังโหลด" node mim/tests/selfstudy-test.js
step "มิ้ม แหล่งข้อมูลที่ติดตั้งได้: อ้างที่มา ถอนแล้วลบความรู้ของแหล่ง ติดตั้งซ้ำไม่เพิ่มเอง" node mim/tests/sources-test.js
step "มิ้ม ค้นเว็บหาคำตอบ: ผู้สมัครพักไว้ ไม่เข้าความรู้จนกว่าจะยืนยัน ไม่เขียนทับความรู้เดิม" node mim/tests/webcand-test.js
step "มิ้ม ค้นเว็บหาคำตอบในหน้าจริง (browser): ปุ่มตามสวิตช์ค้นเว็บ ถาดรอยืนยัน ยืนยันแล้วจึงตอบได้" node tools/test/mim-web-lookup.test.js
step "ห้องเรียนเปิดจากข้อความที่พิมพ์ (โค้ด โรลเพลย์ มิ้ม) ในหน้าจริง (browser)" node tools/test/classroom-open.test.js
step "ห้องเรียนจดสกิลแล้ว มิ้มอ่านอัตโนมัติ (browser)" node tools/test/classroom-review.test.js
step "สูตรประสิทธิภาพ (ไม่ใช้เบราว์เซอร์)" node tools/test/perf-formula.test.js
step "มิ้ม ทักษะกฎตายตัว: เลขคณิต วันที่สัมพันธ์ คำตรงข้าม อารมณ์ คำชม/ด่า นาเดียร์ นิทาน และความปลอดภัยที่ตอบแม้ปิดระบบ" node mim/tests/skills-test.js
step "มิ้ม สร้างคำใหม่จากราก: เสนอเอง ไม่เสนอคำที่รู้แล้ว สอนแล้วคงอยู่" node mim/tests/coin-test.js
step "มิ้ม ความกว้างของการคุย: ทักทาย เวลา ตัวมิ้ม ความรู้ การไม่เดา สอนแล้วตอบ (ไม่ใช่คะแนนความฉลาด)" node mim/tests/breadth-test.js
step "NOW.md matches code" node tools/make-now.js --check
step "packs manifest matches files" python3 tools/make-packs.py --check
if [ -f android/core-tests/run.sh ] && command -v java >/dev/null 2>&1; then step "android core (JVM)" bash android/core-tests/run.sh; fi
echo
if [ "$fail" = 0 ]; then echo "ALL GREEN"; else echo "SOMETHING FAILED"; exit 1; fi
