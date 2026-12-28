# แผนที่โค้ด (สร้างอัตโนมัติ — ห้ามแก้มือ)

สร้างด้วย `node tools/gen-codemap.js --write` · ด่าน `tools/check.js` เทียบทุกครั้ง · บทบาทมาจาก `tools/file-roles.json` และ `tools/file-roles.d/*.json`

## ลำดับโหลดใน index.html — 7 รายการ

1. `./version.js`
2. `./js/obs.js`
3. `./js/boot.js`
4. `./js/native-bridge.js`
5. `./js/ota.js`
6. `./js/video-surface.js`
7. `./js/intro-lobby.js`

## หน้าแอป (ระดับบนสุด) — 14 ไฟล์

| ไฟล์ | บทบาท | บรรทัด | ชื่อระดับบนสุด |
|---|---|---:|---|
| `app.js` | จุดเริ่มแอป: ผูกปุ่ม/เหตุการณ์ UI เข้ากับโมดูลอื่น โหลดสุดท้าย | 427 | wireEvents, resetSession, init |
| `code-brain.js` | วิเคราะห์ stack trace → หาไฟล์/ฟังก์ชันที่เป็นต้นเหตุ ให้โหมดโค้ด | 86 | CodeBrain |
| `github-agent.js` | เครื่องมือ gh_* อ่าน/แก้/commit รีโปผ่าน Git Data API + ด่านอนุมัติไฟล์ป้องกัน (PROT) + bump version.js; commit only to explicitly named nino/* branches and preserve protected-path/owner-confirmation gates. | 1013 | KEY, LIM, BIN, PROT, RUNTIME, SECRET, S, H, T, cfg, readConfigured, configured … (+230) |
| `lock.js` | หน้าต่างรหัสผ่านก่อนแก้ตัวเอง (self_patch/self_reset) | 14 | HASH, st, ask, draw, done, ok, key, kd |
| `nino-agent.js` | สมุดงาน (journal) · Skill.md ในเครื่อง · แผน · ตัวชี้วัดความคืบหน้า % | 62 | LK, DEF, R, clock, jget, jset, clamp, SLEEP, sleeping, applyLimitsToRun, setSleep, normalLimits … (+44) |
| `nino-home.js` | หน้าต่างดู/แก้สกิลและไฟล์บ้านในแอป (ตัวแก้ Skill.md/notebook ของหอสมุด) | 39 | $, esc, el, msg, sv, dr, open, hb, hasC, put, snap, rc … (+15) |
| `revive.js` | ย้อน commit ล่าสุดเมื่อแอปเปิดไม่ผ่าน (ถามยืนยันก่อนเสมอ) | 39 | CK, jget, jset, drop, say, last, markGood, revert, gh, done, f, r … (+4) |
| `roleplay-callback.js` | จุดตรวจ (checkpoint) และกู้ต่อเมื่อการเรียกโหมดโรลเพลย์ขาดกลางทาง | 92 | CB_KEY, MAX_RETRIES, jget, jset, state, checkpoint, markPending, clearPending, onDisconnect, resume, hasPending, getResumePrompt |
| `self-upgrade.js` | แผง ตั้งค่า GitHub (owner/repo/branch/token) + ไคลเอนต์ Contents API รุ่นแรก | 206 | — |
| `service-worker.js` | แคชออฟไลน์ (ชื่อแคช = เวอร์ชัน + รุ่นกำเนิด) + ชั้นไฟล์ที่แก้ในเครื่อง nino-ovr | 106 | gameLookup, ovrMatch, CACHE, BASE_ASSETS, listAssets, GAME_LISTS, precacheGame |
| `skill-lib.js` | หอสมุดสกิล: sh/skill_*/self_patch/self_reset + เมล็ดสกิลจาก skills/manifest.json | 62 | K, save, S, norm, isLib, ok, bad, fs, toks, run, sh, slug … (+18) |
| `trash.js` | ถังขยะรูปภาพ (IndexedDB) ลบอัตโนมัติตามเวลา | 98 | DBN, DEF, MEM, openDB, tx, idbPut, idbDel, idbClear, idbGet, idbAll, fire, newId … (+13) |
| `update-notifier.js` | แบนเนอร์แจ้งรีเฟรช / ตรวจเวอร์ชันใหม่ / ป้ายเวอร์ชัน | 96 | RUNNING, FAST_MS, bar, $, say, parseVer, fetchLatest, isNative, otaLabel, busy, refreshNow, hide … (+17) |
| `version.js` | เลขเวอร์ชัน + รุ่นกำเนิด (NINO_GEN) + build + changelog ย่อ (bump อัตโนมัติเมื่อ AI commit ไฟล์รันไทม์) | 9 | — |

## js/ (ชั้นแอป) — 98 ไฟล์

| ไฟล์ | บทบาท | บรรทัด | ชื่อระดับบนสุด |
|---|---|---:|---|
| `js/agent-launch.js` | เปิดโหมด Agent จากหน้าโฮม Android: Code เปิดโมเดลโค้ด ส่วน Terminal เปิดหน้าเทอร์มินัลพร้อมคำสั่ง agent | 27 | — |
| `js/agent-offline.js` | เอเจนต์ขั้นที่ 2 ส่วนออฟไลน์: เครื่องคิดเลข วันที่และเวลา แปลงหน่วย พอร์ตจาก zip ADTRA (agent.js) ไม่ยิงเครือข่าย ไม่ใช้ eval ยังไม่ต่อเข้าการตอบแชต | 163 | — |
| `js/agent-online.js` | เอเจนต์ออนไลน์ (อากาศ ค่าเงิน สถานที่ วิกิ): เรียก API ได้เฉพาะ 6 โฮสต์ที่อนุมัติ ผ่าน https และ timeout 9 วินาที ปิดไว้ก่อน (สวิตช์ nino.agentOnline) | 135 | — |
| `js/amongai-core.js` | แกนเกม Among AI: เครื่องจำลองและสมองผู้เล่นจาก among-us-ai (MIT) รวมเป็นไฟล์เดียวให้รันในเบราว์เซอร์ (สร้างจาก among-us-ai/src ด้วยการห่อโมดูล ไม่แก้กติกา) | 1810 | fs, path, mods, createRng, randomSeed, TEXT, say, clock, BOARD, SPEED, ROOMS, ROOM_NAMES … (+51) |
| `js/amongai.js` | หน้าเกม Among AI ในแอป: ปุ่มเปิดบนแถบเครื่องมือ แผนที่ ฟีดเหตุการณ์ และต่อสมองกับโมเดลที่ NINO ตั้งไว้ | 756 | MAX_CALLS, MAX_FAILS, HUMAN_NAME, NAMES, COLOR_KEYS, WIN, WHY, SABO, ACT, DELAY, SKIP, NOTE … (+47) |
| `js/answer-stream.js` | ตัวรับ event สตรีมคำตอบแยกจาก MiM: ตรวจ request ID ลำดับ ขนาด สถานะ terminal และประกอบ grapheme ไทย | 62 | — |
| `js/api-guard.js` | ตัวคุมการเรียกเครือข่าย: timeout, retry พร้อมถอยหลัง, ตัวตัดวงจรต่อโฮสต์, รู้สถานะออนไลน์/ออฟไลน์ | 40 | HOSTS, DEF, hostOf, st, isOpen, markFail, markOk, sleep, retryable, guardedFetch, h, ac … (+5) |
| `js/archive-library.js` | รันไทม์หอสมุดความรู้แยกจาก skill-lib.js: Adaptive Index, Auto Librarian, Continuity, Duplicate Intelligence และแผนซ่อมทะเบียนแบบ read-only | 121 | lib, store, syncStore, norm, slug, ok, bad, title, archiveData, archiveLines, indexFull, CAP_INDEX … (+25) |
| `js/assoc-recall.js` | การเรียกความจำเชิงสัมพันธ์แบบ hypergraph จากความจำเหตุการณ์เดิม (ฟังก์ชันล้วน ไม่เก็บสถานะเพิ่ม) | 68 | — |
| `js/auto-route.js` | ตัวเลือกเส้นทางจากเจตนาข้อความ: คำถาม ChatGPT ที่ไม่ระบุเป้าหมาย NINO เข้าโหมดแชต; งานที่ระบุเป้าหมาย NINO เข้าโหมดงาน; ข้อความทั่วไปใช้เส้นทางคุย/ออฟไลน์ | 26 | LS, TASK, CHATGPT_PRODUCT, NINO_TARGET, CHAT_ONLY, localReady, decide, t, prev, s |
| `js/boot.js` | ลงทะเบียน service worker (เว็บล้วน) + รีโหลดเมื่อมีตัวควบคุมใหม่ | 71 | — |
| `js/brain.js` | สมองของมิ้ม: ความจำจาก 'จำไว้ว่า…' และ 'ลืม…' ชั้นความรู้จาก 'สอนมิ้ม: …' หรือนำเข้าเอกสาร ค้นด้วยคำที่ตัดได้ (BM25) แล้วฉีดเข้าคำสั่งระบบ เก็บใน localStorage | 186 | segmenter, tokens, STOP, memoryIntent, forgetIntent, chunksOf, shelf, indexShelf, searchShelf |
| `js/button-fx.js` | เอฟเฟกต์กดปุ่มเดียวกันทั้งแอป: เส้นขาววิ่งซ้ายไปขวาและกระพริบ ไม่เกิน 3 ครั้งต่อวินาที ปิดตาม reduced-motion | 52 | — |
| `js/cg-library.js` | ห้องฟิล์ม CG: เก็บรูป/วิดีโอแยกหมวดอารมณ์ใน IndexedDB (ในเครื่อง) มีสวิตช์ให้ NINO เห็นหรือไม่ และกล่องสถานะการบันทึก | 343 | — |
| `js/cg-pick.js` | ตัวเลือก CG ของ AI: ถ้าเปิดสวิตช์จะส่งรายการหมวดที่มีรูปให้โมเดลในโหมดคุย แยกแท็ก [[CG:หมวด]] ออกจากข้อความและเก็บไว้กับข้อความ; ปิดอยู่ไม่ส่งอะไรเพิ่ม | 73 | — |
| `js/characters.js` | ตัวละคร: สร้าง/เก็บ/สลับ/แชทต่อตัวละคร และลิ้นชักตัวละคร | 267 | memoryUI, DEFAULT_CHARACTER, currentCharacter, allCharacters, editingCharacterId, _avatarDataUrl, loadCharacters, saveCharacter, deleteCharacter, loadChatForCharacter, saveChatForCharacter, switchCharacter … (+11) |
| `js/chat-card.js` | การ์ดแชท: แสดงเฉพาะข้อความที่ AI เลือก CG ไว้ (เปิดสวิตช์) พร้อมแถบพลังงานบริบท; วิดีโอคงอยู่ข้ามการวาดใหม่ | 154 | — |
| `js/chat-layout.js` | ปุ่มโหมดหน้าจอ (มือถือ/เต็มจอ/เดสก์ท็อป) และความกว้างบับเบิลแชทบอท | 84 | — |
| `js/chat-memory.js` | ความจำระยะยาวของแชต: ย่อข้อความเก่าเป็นสรุป (กฎทุกครั้ง + โมเดลทุก 8 ข้อความ) ส่งไปกับ system prompt (ทดสอบด้วย tools/test/chat-memory.test.js) | 141 | — |
| `js/classroom.js` | ห้องเรียน NINO: ฉากวิดีโอวนลูป + วิจัยสูตรโค้ดเป็นร่างสกิล | 54 | esc, msg, CSS, STAGE, board, swapVideos, open, stage, sync, mode, vis, clip … (+17) |
| `js/claude-api.js` | Claude เป็น API ของ NINO ผ่าน proxy ของเจ้าของ: ซ่อนจนปลดล็อก แปลงข้อความ เรียก /v1/messages | 117 | CLAUDE_UNLOCK_HASH, CLAUDE_UNLOCK_KEY, CLAUDE_DEFAULT_MODEL, CLAUDE_MAX_TOKENS, CLAUDE_TIMEOUT, claudeHash, claudeIsUnlocked, claudeTryUnlock, claudeMessages, claudeGenerate |
| `js/code-fast.js` | ทางลัดแก้โค้ด: edit_batch outline read_range grep_files undo multi progress_check + แผนที่โค้ดในพรอมต์ | 34 | S, ok, esc, P, starts, lineOf, findAll, res, an, prev, editBatch, v … (+12) |
| `js/code-utils.js` | ตัวช่วยโค้ด: สแกนสัญลักษณ์ ตรวจไวยากรณ์ แทนที่ฟังก์ชัน | 393 | validateCode, autowrapChunk, maskForBraceMatch, findTopLevelBlock, scanTopLevelSymbols, appendChunkSmart, checkHygieneGate, parseDualMarker, parseSingleMarker, computeDiffSnippet, countOccurrences, offsetToLine … (+3) |
| `js/config.js` | ค่าตั้งแอป + โปรไฟล์ผู้ให้บริการ (Gemini/9arm/Local) + getCfg/compatProfile | 236 | CFG_KEY, DB_NAME, DB_VER, DEFAULT_CFG, DEAD_PROXY_URL, LIVE_PROXY_URL, PROVIDER_ENDPOINTS, validateProviderEndpoint, assertProviderEndpoint, getCfg, KEY_PH, VAULT_FIELDS … (+10) |
| `js/connector.js` | ใส่บรรทัดเวลาจริงท้ายพรอมต์ทุกโหมด (buildSystemPrompt, buildRoleplaySystemPrompt) และเครื่องมือ now เป็นสำรอง | 46 | — |
| `js/console-ui.js` | หน้า Console เต็มจอ: Terminal · Versions · Godview · Logs | 689 | — |
| `js/context-manager.js` | จัดงบบริบท/โทเคนต่อโมเดล | 42 | MODEL_OVERHEAD, MAX_OUTPUT_BY_MODEL |
| `js/continuation.js` | เขียนต่ออัตโนมัติแบบจัดประเภทเหตุผลที่โมเดลหยุด: ถูกตัด/สัญญาณหลุด = ต่อทันที · ขัดข้องชั่วคราว = ลองใหม่ · ตัวกรองเนื้อหา = ลองใหม่จำกัดรอบแล้วแจ้งตรงๆ ใช้ร่วมกันในโรลเพลย์และแชท | 38 | CUT, SOFT, POLICY, LIMIT, classify, wait, live, finalNotice, settle, n, r, got |
| `js/cutout-core.js` | ตัดพื้นหลังรูป: GrabCut เขียนเองด้วย JavaScript ไม่มีเครือข่าย ใช้ได้ทั้งเวิร์กเกอร์และ Node (ทดสอบด้วย tools/test/cutout-core.test.js) | 530 | — |
| `js/cutout-editor.js` | หน้าตัดรูปก่อนส่ง เปิดจากปุ่มกรรไกรในถาดรูป: ลากกรอบ แตะเก็บ/ตัดออก ตัดเลย ใช้รูปนี้ (ทดสอบด้วย tools/test/cutout-ui-test.js) | 348 | — |
| `js/cutout-worker.js` | เวิร์กเกอร์ของการตัดรูป รัน GrabCut นอกหน้าหลักไม่ให้หน้าจอค้าง (ถูก precache ใน service-worker.js) | 22 | — |
| `js/dateManager.js` | DateUtils: อ่านเวลาเขต Asia/Bangkok, สร้างบรรทัดเวลาให้โมเดล และ history.log แบบวนทับใน localStorage | 72 | — |
| `js/delegate.js` | เครื่องมือ delegate: ฝากงานเล็กให้โมเดลถูก (9arm) พร้อมเพดานบริบทและตัวกันความลับ | 131 | — |
| `js/drawer-orbit.js` | เมนูโหนดแนว Sci-fi ใน >_ (ปุ่มรูปเมนู): วงโคจร 3 มิติของปุ่มลิ้นชัก สไลด์ออก/กลับ | 249 | — |
| `js/duck-panel.js` | แผงค้นด้วย DuckDuckGo คู่กับปุ่ม G: เปิดคำค้นในกรอบหรือนอกแอป ค้นและดูผลด้วย ddgHtml ส่งผลให้ NINO สรุป | 142 | — |
| `js/focus-chat.js` | โหมดโฟกัสคุย (C/L) ใช้พรอมต์คุยสั้น | 20 | CSYS, plain, rosterHas, chatMemBlock, chatMemUpdate, txt, chatTurn, cs, paintStream, onStreamEvent, onChunk, or |
| `js/fonts.js` | ตัวเลือกฟอนต์ | 11 | F, GN, fams, stack, load, apply, open, s, mk |
| `js/gemini-proxy.js` | Gemini ผ่าน proxy ของเจ้าของ: ซ่อนจนปลดล็อก Pool เขียว/แดง แยกจาก Gemini เดิม | 323 | gpPatch, GP_OLD_URL, gpBase, gpToken, gpFetch, gpText, gpCallModel, gpListNames, gpTestOne, GP_NEW_CONCURRENCY, gpPool, gpDiscover … (+12) |
| `js/godview.js` | ภาพหน้าจอจริงก่อน/หลัง + เทียบ DOM เพื่อให้ AI เห็นผล | 215 | — |
| `js/home-check.js` | ตรวจสุขภาพ 'บ้าน' (ขนาด/แฮช/ไวยากรณ์/ชื่อซ้ำ) + ลิงก์ให้ AI ภายนอก | 28 | esc, msg, sha, files, lib, read, tops, report, i, q, sw, ed … (+6) |
| `js/hud-card.js` | การ์ด HUD ของ NINO (แม่แบบ HTML ของผู้ใช้): โมเดลส่งช่องข้อมูล ระบบวาดการ์ดและหุ้มค่า · ปุ่มตัวเลือกกดส่งต่อ · สัญญาณหยุดเอง [[END]] / stop:true · คำสั่งรูปแบบตอบ (spec) ของโรลเพลย์และโค้ด | 325 | AC, T, AVATAR, KEYS, ALIAS, KRE, OPEN, esc, parse, ents, m, tidy … (+69) |
| `js/hybrid-rrf.js` | Hybrid RRF (ค่าเริ่มต้นปิด เปิดด้วย nino.hybridRRF=1): BM25 ระดับคำ + BM25 trigram ของตัวอักษร รวมอันดับด้วย RRF k=60 ค้นห้องสมุดและชั้นความรู้ในเครื่อง ไม่แตะข้อมูลและไม่พึ่งไลบรารีภายนอก | 192 | — |
| `js/image-bridge.js` | แนบรูป → บีบอัด → รอในช่องข้อความ + ดวงตาช่วยโมเดลที่มองรูปไม่ได้ | 714 | — |
| `js/intro-lobby.js` | หน้าล็อบบี้เปิดแอป: กดเข้า แล้วเล่นคลิป intro สองคลิปตามลำดับ แล้วเข้าแอปพร้อมแสงไซไฟและปุ่มกระพริบทีละครั้ง มีกดข้าม ลดการเคลื่อนไหวจะข้าม และคลิปเสียหายจะเข้าแอปทันที | 148 | — |
| `js/keep-awake.js` | ให้จอไม่ดับระหว่าง NINO กำลังเขียนคำตอบ (Screen Wake Lock) ซ้อนได้ ปล่อยเมื่อเสร็จ ยกเลิกเมื่อแอปไปพื้นหลังแล้วขอใหม่เมื่อกลับมา | 44 | — |
| `js/knowledge-pages.js` | คลังความรู้ของแต่ละเล่ม: หน้า 1–100 เป็นไฟล์ pages/NNN.md ในโฟลเดอร์เล่ม หน้าเรียงต่อเนื่อง ตรวจการเขียนทุกครั้ง มีหน้าหนังสือกางสองหน้า ลูกศรที่ขอบ พลิกพร้อมแอนิเมชัน | 219 | — |
| `js/knowledge-reader.js` | NINO Library Reader extension: local Grid, Single and Continuous page views, per-book reading progress and resume state built on the existing knowledge-page store. | 310 | — |
| `js/knowledge-search.js` | ดัชนีค้นคลังความรู้ทุกเล่ม (เฟส C): BM25 คำทั้งหน้า และ trigram หัวหน้า รวมด้วย RRF แคชทีละหน้า ประกอบดัชนีเฉพาะเมื่อหน้าเปลี่ยน ตัดคำเป็นช่วงให้หน้าจอไม่ค้าง ผลไม่เกิน 5 และข้อความตัวอย่างไม่เกิน 160 | 151 | — |
| `js/knowledge-tools.js` | เครื่องมือ knowledge_read และ knowledge_write ให้ AI ใช้ได้ทั้งแอป มีเพดานอ่าน 3000 และเขียน 6000 ตัวอักษร บล็อกพรอมต์คงที่ขนาดเล็ก และผู้เขียนหลังห้องเรียนที่เขียนเป็นเสียงของตัวละคร ผ่าน JSON {text} | 227 | — |
| `js/knowledge.js` | ชั้นความรู้แบบ ADTRA: ไฟล์ที่ผู้ใช้สอนเองเก็บในห้องสมุด (skills/lab/knowledge/) ค้นด้วย BM25 เป็นช่วงข้อความ ให้ตัวค้นวิจัยใช้เป็นแหล่งชื่อ "ชั้นความรู้" | 93 | — |
| `js/learn.js` | การเรียนรู้: ตรวจข้อสอบตอนเรียน (หลักฐานกับแหล่งที่ค้นจริง ลิงก์ โค้ด) ทดสอบซ้ำจากไฟล์ที่เก็บ และส่งการ์ด "ความรู้ใหม่" เข้าแชท | 164 | — |
| `js/level-up.js` | ป๊อปอัพจอรีบูตและเลเวลอัปหลังติดตั้งเวอร์ชันใหม่ (อ่านเครื่องหมาย nino.ota.rebooted หลังโหลด) | 225 | — |
| `js/lib-health.js` | ตรวจสุขภาพหอสมุดสกิล (แดง >500 บรรทัด / pointer คลุมเครือ / ประตูตัดสินใจ) เครื่องมือ lib_health + `nino lib` + ผู้ใช้เรียกสกิลเองด้วย /ชื่อเล่ม | 241 | — |
| `js/llm-hub.js` | ศูนย์กลาง LLM: เส้นทาง API/โมเดลในเครื่อง คิว แคช อุ่นเครื่อง พรีเซ็ตความเร็ว log วัดผล ตรวจระบบ และหน้าจอในแท็บ LLM | 464 | — |
| `js/llm-providers.js` | เรียกโมเดล (Gemini / OpenAI-compatible: 9arm / Local) + ลองโมเดลสำรอง | 1122 | GEMINI_HOST, GEMINI_VERSIONS, SAFETY_SETTINGS, _lastFinishReason, GEMINI_FALLBACK, CHAIN_CONTINUE_MAX, INTERRUPT_CONTINUE_MAX, finishNeedsContinue, OK_MODELS, BENCHED, _activeModel, MODEL_ERR … (+58) |
| `js/llm-roster-ui.js` | หน้าตั้งค่าโมเดลที่เปิดพร้อมกัน ใต้การ์ดเส้นทาง LLM: เพิ่ม เปิด/ปิด บทบาท ลำดับ ทดสอบ ลบ (ทดสอบด้วย tools/test/llm-roster-ui-test.js) | 152 | — |
| `js/llm-roster.js` | ทะเบียนโมเดลหลายตัวที่เปิดพร้อมกัน: แต่ละตัวมีบทบาท (chat/summary/memory/worker) ลองตามลำดับเมื่อพลาด ไม่มีตัวเปิดไว้ = ทางเดิมของแอป (ทดสอบด้วย tools/test/llm-roster.test.js) | 497 | — |
| `js/local-llm.js` | โมเดลภาษาในเครื่อง: native bridge ส่ง preview แบบ provisional ได้เมื่อ opt-in; ซ่อน think block, ตรวจคำตอบก่อน replace/complete; Promise และ onChunk เดิมคงเดิม; WASM ยังไม่ stream | 807 | — |
| `js/loop-guard.js` | ตัวกันลูป: เตือนเบาๆ แล้วหยุดเมื่อวนจริง (6 ครั้ง) ไม่นับการอ่านไฟล์ต่างกันว่าวน | 7 | reset |
| `js/memory-guard.js` | กันเครื่องค้าง: ตัวคำนวณงบ RAM ตามตรรกะ browserMemoryReason ของ zip ADTRA (เส้นทาง native) และสวิตช์เก็บที่ localStorage (nino.memoryGuard) เปิดเป็นค่าเริ่มต้น | 31 | — |
| `js/memory.js` | ความจำ: เหตุการณ์/เวกเตอร์/ค้นความหมาย/สรุป ใน IndexedDB | 426 | MEMORY_STOPWORDS, EMB_DIM, EMB_STOP, _tabId, _bc, _bcReady, _broadcast, _onBroadcastMessage, fnv1a, extractTags, embedText, cosineSim … (+11) |
| `js/model-picker.js` | ปุ่มโมเดลข้าง RRF: เลือกโมเดลหลักและจัดการ Model Pool จากโมเดลที่ค้นพบ เขียนค่าเดิมใน nino-config-v3 และซิงก์หน้าตั้งค่า | 303 | — |
| `js/modes-session.js` | โหมด code/roleplay · เซสชัน · เครื่องมือ journal/skill/plan · ด่านโรลเพลย์ · skill_pull | 541 | createInitialSession, session, orchestratorState, vectorStore, episodicStore, SPACES, COMMON_TOOLS, RP_MAX_ROUNDS, RP_RESULT_MAX, RP_GH_TOOLS, rpAllowed, rpWriteBlock … (+27) |
| `js/mood.js` | ป้ายชื่อและคำอธิบายหมวดอารมณ์ 6 หมวด (ไม่มีตัวจับคำแล้ว การเลือกเป็นของ AI) | 25 | — |
| `js/music-boost.js` | ปุ่มเร่งเสียงข้างปุ่มตัวโน้ต: แผงเร่งเสียง/ปรับระดับ/ลดเสียงรบกวน คลังเพลงที่ผู้ใช้เพิ่มเอง (เล่นผ่าน audio ของแอป ใช้ได้บนมือถือ) และจับเสียงแท็บ (getDisplayMedia, Chrome เดสก์ท็อป) ทั้งสองผ่านสายประมวลผลเดียวกัน ค่าเริ่มต้นทุกตัวเป็น 0 (เสียงเดิม) · ลงล็อกเหตุการณ์และระดับเสียงใน Logs · ไม่แตะโค้ดปุ่มเพลงเดิม | 484 | — |
| `js/music-library.js` | คลังเพลงที่ผู้ใช้เพิ่มเองจากเครื่อง เก็บใน IndexedDB สองตาราง (meta และ files) ไม่ดึงเสียงจากเว็บ · API window.ninoMusicLib: list, add, get, remove | 99 | — |
| `js/music.js` | ปุ่มเพลงข้างปุ่ม Build เล่นลิงก์ YouTube ผ่านเครื่องเล่นฝังตัว: เสียงอย่างเดียว (ซ่อน) หรือดูวิดีโอ 16:9 ใต้ปุ่มได้ พร้อมแผงควบคุม แถบเลื่อนเวลา พับแผง ชื่อเพลงจริง รายการเพลง วนซ้ำ ระดับเสียง ตรวจสถานะเสียงจริงจาก YouTube และโน้ตลอย | 610 | — |
| `js/native-bridge.js` | สะพานเว็บ↔เนทีฟ Android (ตู้นิรภัยคีย์ ฯลฯ) | 20 | pend, epoch, send, rpc, call, pump, readAll, R, id, E |
| `js/native-catalog.js` | แคตตาล็อกโมเดลในเครื่อง 24 รายการ (ข้อมูล) จาก native-models.json ของแพ็กเดิม ใช้ยืนยันไฟล์ด้วย sha256 | 453 | — |
| `js/nds.js` | NDS overlay host: เปิด/ปิด iframe เกม, route back, pause music และเรียก native immersive bridge เพื่อซ่อน system bars เมื่อเปิด NDS และคืนค่าเมื่อปิด | 110 | SRC, CSS, root, setNativeImmersive, css, ensure, watchPlayer, open, close, back |
| `js/nino-sys.js` | ปุ่ม Build + ขั้นเวอร์ชัน + เครื่องมือ AI สำหรับแอปจริง | 341 | — |
| `js/no-emoji.js` | กรองอิโมจิออกจากคำตอบของโมเดลก่อนแสดง (กติกา: ห้ามใช้อิโมจิ) | 14 | RE, strip, g, si, out |
| `js/notes.js` | บันทึกย่อ: สรุปทุก 8 รอบที่คุยจบ แก้ไข สร้างใหม่ ลบ ไปยังเนื้อเรื่อง และส่งบันทึกย่อล่าสุดเข้า system prompt ทุกโหมด · เมนู + มีตัวเลือกบันทึกย่อ | 280 | — |
| `js/obs.js` | สังเกตการณ์: บัฟเฟอร์ error/warn ในหน้า + ส่งต่อ log เนทีฟ (โหลดก่อนใครเพื่อจับ error ตอนบูต) | 108 | — |
| `js/orchestrator-core.js` | สร้างพรอมต์ระบบ ตรวจเจตนา ย้อน/diff ลูปสั่งงาน callNinoLLM dispatchGH | 492 | ORCH_MAX_STEPS, ORCH_MAX_RETRIES, ORCH_MAX_PHASES_SLEEP, ORCH_BACKOFF, waitMs, getContextTier, buildSectionedView, pushUndoSnapshot, recordDiff, detectIntent, buildSystemPrompt, numberLines … (+6) |
| `js/orchestrator-tools.js` | ตัวจัดการเครื่องมือโหมดโค้ดและด่านเจตนาผู้สร้าง: แยกคำถามผลิตภัณฑ์ ChatGPT ออกจากงาน NINO ก่อนเรียก GitHub tools | 543 | _RUNJS_WORKER_SRC, _runJsSandboxed, dispatchTool, checkQualityGate, RUNTIME_JS_PATH, CRITICAL_FNS, selfDiagnose, toolAutoRecover, isChatGPTProductOnlyRequest, orchestratorRun, resumeOrchestrator |
| `js/ota.js` | ไคลเอนต์ OTA: อัปเดตเว็บบันเดิล/APK จาก GitHub releases (ความปลอดภัยอยู่ที่ฝั่งเนทีฟ) | 142 | — |
| `js/outlaw.js` | ปุ่ม Outlaw บนแถบเครื่องมือและหน้าเกมเต็มจอที่ฝังเกมในไอเฟรม (ดู skills/lab/games/outlaw) | 175 | SRC, CSS, ICON_FULL, ICON_EXIT, root, WAIT_MS, MSG_LOAD, MSG_FAIL, immersiveOk, check, $, css … (+17) |
| `js/prompt-cache.js` | จัดพรอมต์โหมดโค้ดให้ส่วนนิ่งอยู่บน ส่วนที่เปลี่ยนทุกรอบอยู่ท้าย (แคชพรีฟิกซ์) + นับการล้างแคช/โทเคนที่ผู้ให้บริการรายงาน เครื่องมือ cache_report + `nino cache` | 127 | — |
| `js/quality.js` | ด่านตรวจคำตอบ: นับอักษรต่างสคริปต์ ตรวจภาษาผิด คำซ้ำ น้ำเสียงหุ่นยนต์ และคำสั่งหลุด แล้วขัดคำตอบก่อนส่ง (ไม่ยิงเครือข่าย) | 153 | SCRIPTS, HOME, count, stripCode, scriptCounts, foreignScripts, cleanLeaks, repeats, garbage, TABLE_ASK, strayTable, BOILERPLATE … (+3) |
| `js/research.js` | ค้น Wikipedia/Stack Overflow แบบมีโควต้า (ใช้ในห้องเรียน) | 39 | rf, today, quota, plain, se, search, out, rs, screening, google, SYS, prompt … (+15) |
| `js/roleplay.js` | โหมดโรลเพลย์: สนทนา/ฉาก/ภารกิจอ่านอย่างเดียว | 609 | RP_LEVELS, rpLenSpec, runThinking, withThoughts, buildThinkingSystemPrompt, buildRoleplaySystemPrompt, renderRoleplayContent, runRoleplayTurn, regenerateRoleplay, continueRoleplay, deleteRoleplay |
| `js/rrf-toggle.js` | ปุ่ม RRF วางซ้ายของปุ่มตัวโน้ต (#music-btn) เปิด/ปิด window.ninoRRF ผ่าน flag nino.hybridRRF แทรกก่อนปุ่มตัวโน้ตเท่านั้น ไม่แตะ music.js | 52 | — |
| `js/scenes.js` | ศูนย์ดาวน์โหลดฉาก: แพ็กสื่อโหลดตามต้องการ/พื้นหลัง ตรวจแฮช เก็บใน Cache Storage แพตช์เฉพาะไฟล์ที่เปลี่ยน | 195 | LS, built, cfg, setCfg, state, save, emit, ghCfg, base, h, r, loadBuilt … (+46) |
| `js/shelf.js` | ห้องสมุดแบบชั้นหนังสือ: หมวดเป็นผนัง ชั้นเป็นแผ่นไม้ เล่มกับสมุดจดวางคู่กัน เปิดเล่มเห็นหน้าสกิล สมุดจด และผลสอบ | 338 | — |
| `js/site-dl.js` | ดาวน์โหลดเว็บ 168ro.online ไปเก็บในเครื่องแล้วแปลงแต่ละหน้าเป็นไฟล์ HTML หน้าเดียวเพื่อเล่นออฟไลน์ (Cache Storage) | 379 | BASE, ROOT, OLD_CACHE, SITE_DB_NAME, MAX_FILES, busy, lpOf, absOf, resolve, CSS_URL, cssRefs, URL_ATTRS … (+31) |
| `js/site168.js` | ปุ่มเปิด 168ro.online และหน้าเว็บเต็มจอที่ฝังเว็บจริงในไอเฟรม โหลดครั้งแรกครั้งเดียว ซ่อนแทนการปิด (ดู js/site168.js) | 281 | URL_SITE, LOCAL, CSS, ICON_FULL, ICON_EXIT, root, loaded, WAIT_MS, MSG_FIRST, MSG_FAIL, immersiveOk, $ … (+24) |
| `js/spam-guard.js` | NFKC-normalized multi-signal spam, affiliate and gambling-promotion classifier applied before search/research model-context injection. | 119 | — |
| `js/term.js` | เทอร์มินัลจริงบนมือถือ (เชลล์เนทีฟ) + คำสั่ง nino; wraps GitHub and Shell/tool output as untrusted data before returning it to model context. | 683 | — |
| `js/thought-filter.js` | ตัวกรองบันทึกความคิดแบบกฎ (ฟังก์ชันล้วน) แสดงธงใน LOGS คิด ไม่เรียกโมเดล | 51 | — |
| `js/threads.js` | หัวข้อแชท: แต่ละแชทมีข้อความ ประวัติ LLM ไฟล์ และตัวละครของตัวเอง ตั้งชื่อจากบริบท เปิด เปลี่ยนชื่อ ลบ และคืนแชทที่ใช้งานอยู่หลังรีโหลด | 281 | schedule |
| `js/ui-dock.js` | จัดตำแหน่งปุ่ม: ย้าย GH และศูนย์ดาวน์โหลดฉากไปแถบเลื่อนด้านบน และเปลี่ยนปุ่มแนบรูปเป็นเครื่องหมายบวก | 31 | $, bar, dock, tb, gh, g, d, sc, plus, b, run |
| `js/ui-input.js` | ส่งข้อความ ยกเลิกงาน คัดลอก ตัวตรวจ (inspector) และแท็บ | 343 | _sendLock, updatePhaseUI, endPhaseUI, enterTaskMode, exitTaskMode, handleUserSend, cancelCurrent, copyToClipboard, fallbackCopy, installLogs, switchTab |
| `js/ui-render.js` | วาดแชท/ข้อความ/เช็กลิสต์/แบนเนอร์/ toast และแถบงบ | 601 | chatContainer, quickReplyContainer, budgetProgressBar, budgetTokenText, sessionPhaseBadge, memoryDrawer, escapeHtml, ninoHardRefresh, sensoryCueState, updateSensoryBanner, stripSensoryCueForDisplay, requestSensoryCueFallback … (+32) |
| `js/ui-tools.js` | หน้าต่างเครื่องมือ UI: นำเข้าไฟล์ นำเข้า/ส่งออกความจำ ตั้งค่า ค้น/แทนที่ | 187 | handleMemoryExport, exportNative, handleMemoryImport, openSettings, toggleProviderFields, saveSettings, bind, claudeAddOption |
| `js/video-surface.js` | ศูนย์กลางวิดีโอ (ninoVideo): ซ่อนคลิปจนกว่าเฟรมแรกพร้อม และดักจับ <video> ทุกตัวใน DOM | 93 | — |
| `js/web-search.js` | ค้นเว็บ (เปิด/ปิดได้) ใช้ในแชทและห้องเรียน: Wikipedia, DuckDuckGo, Stack Overflow, Google ผ่าน Gemini; เครื่องมือ web_search | 315 | LS, pending, CAP, cap, on, setOn, G, get, plain, isThai, wiki, h … (+93) |
| `js/zombie.js` | ปุ่มเปิด Zombie Warehouse และหน้าเกมเต็มจอในไอเฟรม ใช้สำเนาในแอปก่อน ไม่มีก็เปิดเว็บจริง (ดู js/zombie.js) | 204 | URL_SITE, LOCAL, WAIT_MS, PROBE_MS, MSG_FIRST, MSG_FAIL, CSS, ICON_FULL, ICON_EXIT, ICON_DOCK, root, loaded … (+21) |

## mim/ (มิ้ม ไม่รวมไฟล์น้ำหนัก) — 8 ไฟล์

| ไฟล์ | บทบาท | บรรทัด | ชื่อระดับบนสุด |
|---|---|---:|---|
| `mim/charlm-infer.js` | โมเดลตัวอักษรใน JS ทายตัวอักษรถัดไปแบบออฟไลน์ ใช้เติมคำในช่องถามของมิ้มเท่านั้น ไม่ใช้ตอบคำถาม กรองอิโมจิและสัญลักษณ์ (ทดสอบด้วย mim/tests/charlm-infer-test.js) | 132 | — |
| `mim/clustlm-infer.js` | โมเดลระดับกลุ่มอักขระใน JS ทายกลุ่มถัดไปแบบออฟไลน์ ใช้เติมคำในช่องถามเท่านั้น | 163 | — |
| `mim/mim.js` | มิ้ม: ระบบความรู้ส่วนตัวที่ผู้ใช้สอนเอง ทำงานออฟไลน์ ไม่ใช่โมเดลภาษาและไม่เรียกเครือข่าย ดูคู่มือ mim/MANUAL_TH.md | 1552 | — |
| `mim/mixlm-infer.js` | ส่วนผสมความน่าจะเป็นของ Transformer กับนับจำนวน (0.4 : 0.6) สำหรับขั้นแรกของแถบคำแนะนำ ตรงกับ complete_mix ใน Python | 84 | — |
| `mim/nadia.js` | มิ้ม: ระบบความรู้ส่วนตัวที่ผู้ใช้สอนเอง ทำงานออฟไลน์ ไม่ใช่โมเดลภาษาและไม่เรียกเครือข่าย ดูคู่มือ mim/MANUAL_TH.md | 158 | — |
| `mim/ngramlm-infer.js` | โมเดลนับจำนวนใน JS ทายตัวอักษรถัดไปแบบออฟไลน์ ใช้เติมคำในช่องถามเท่านั้น | 115 | — |
| `mim/rust-core-loader.js` | Lazy local loader for MiM Rust WebAssembly; no network or personal-memory access, with JavaScript fallback. | 21 | — |
| `mim/transformer-infer.js` | Transformer ตัวอักษรใน JS (causal attention, layernorm, gelu) ออฟไลน์ ใช้เติมคำต่อเท่านั้น ไม่ใช้ตอบคำถาม ตรงกับ Python ทดสอบด้วย mim/tests/transformer-mix-test.js | 255 | — |

## Kotlin (Android) — 22 ไฟล์

| ไฟล์ | บทบาท | บรรทัด | ชื่อระดับบนสุด |
|---|---|---:|---|
| `android/app/src/main/java/app/nino/ActiveLlmGeneration.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 55 | ActiveLlmGeneration, begin, cancel, finish, isActive |
| `android/app/src/main/java/app/nino/ApkUpdater.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 96 | ApkUpdater, register, unregister, install |
| `android/app/src/main/java/app/nino/AppInfo.kt` | หน้าโฮม NINO (H2c): ข้อมูลเครื่องและรายการแอปที่เปิดได้ (ใช้ร่วมกับหน้าตั้งค่าและร้านแอป) ไม่มีสิทธิ์พิเศษ | 71 | AppInfo, ownPackage, deviceJson, launchableJson, launch |
| `android/app/src/main/java/app/nino/AppTrust.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 46 | AppTrust, certDer, archiveCertDer, isDebuggable, installedVersionCode |
| `android/app/src/main/java/app/nino/BridgeLlmCancellationRegistry.kt` | ทะเบียน cancellation token ต่อ request ของ NativeBridge LLM; ป้องกัน stale cleanup และทดสอบได้แบบ JVM | 29 | BridgeLlmCancellationRegistry, register, cancel, release, snapshot, clear |
| `android/app/src/main/java/app/nino/BridgeRequestRegistry.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 34 | BridgeRequestRegistry, reserve, release, isActive |
| `android/app/src/main/java/app/nino/Consent.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 68 | Consent, ask |
| `android/app/src/main/java/app/nino/HomeActivity.kt` | หน้าโฮม NINO (H2a): Activity หน้าแรกของเครื่อง โหลด assets/home และให้สะพานเปิดแอป/เทอร์มินัลกับ LLM ออฟไลน์ผ่าน NinoLlm แบบอะซิงโครนัส; การเปิดไอคอน NINO เองจะเข้าสู่ MainActivity โดยข้าม intro ซ้ำ | 651 | HomeActivity, safeLlmRequestId, homeLlmEvent, startHomeLlmJob, cancelHomeLlmJobs, openMainActivity, elapsed, diag, scheduleRender, renderDiag, hideSystemBars, onWindowFocusChanged … (+9) |
| `android/app/src/main/java/app/nino/LiveAssets.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 65 | mimeOf, fileResponse, LiveBundleHandler, handle, SnapHandler |
| `android/app/src/main/java/app/nino/LocalAudio.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 185 | LocalAudio, readIndex, writeIndex, newId, add, list, lookup, withController, play, control, snapshot, state |
| `android/app/src/main/java/app/nino/MainActivity.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 673 | MainActivity, requestNdsHomeShortcut, onCreate, boot, reloadWeb, markHealthy, restartApp, snapshot, openInstallSettings, setKeepAlive, pickAudio, askNotifications … (+18) |
| `android/app/src/main/java/app/nino/NativeBridge.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 837 | reloadWeb, restartApp, snapshot, markHealthy, openInstallSettings, setImmersive, setKeepAlive, pickAudio, askNotifications, saveFile, BridgeError, NativeBridge … (+18) |
| `android/app/src/main/java/app/nino/NativeModelLoadState.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 44 | NativeModelLoadState, beginLoad, markNativeUnloadSucceeded, markNativeLoadAttempted, markLoaded, markUnloaded, isLoadedFor |
| `android/app/src/main/java/app/nino/NdsActivity.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 179 | NdsActivity, onCreate, hideSystemBars, onWindowFocusChanged, onActivityResult, onBackPressed, onPause, onResume, onDestroy |
| `android/app/src/main/java/app/nino/NinoApp.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 125 | NinoApp, unloadLlmIfInitialized, onCreate, onTrimMemory, installCrashHandler, versionName, metrics |
| `android/app/src/main/java/app/nino/NinoLlm.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 365 | LlmError, NinoLlm, modelFile, isInstalled, specOf, libraryOk, status, allowedUrl, openFollowing, hashInto, download, load … (+5) |
| `android/app/src/main/java/app/nino/PlaybackService.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 42 | PlaybackService, onCreate, onGetSession, onDestroy |
| `android/app/src/main/java/app/nino/SettingsActivity.kt` | หน้าโฮม NINO (H2c): Activity หน้าตั้งค่า ให้ข้อมูลเครื่องผ่านสะพาน NinoSettings และปิดหน้าด้วย close() | 105 | SettingsActivity, onCreate, onActivityResult, onDestroy |
| `android/app/src/main/java/app/nino/Snap.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 118 | Snap, take, drawFallback, save, prune, list, delete |
| `android/app/src/main/java/app/nino/StoreActivity.kt` | หน้าโฮม NINO (H2d): Activity ร้านแอป แสดงแอปที่เปิดได้ เลือกไฟล์ .apk คัดลอกเข้าแคชแล้วให้ระบบติดตั้งพร้อมยืนยัน | 160 | StoreActivity, onCreate, onActivityResult, importAndInstall, status, onDestroy |
| `android/app/src/main/java/app/nino/Vault.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 80 | Vault, key, set, get, has, delete |
| `android/app/src/main/java/com/avendrasolviera/adtraphone/NativeLlama.kt` | โปรเจกต์ Android (Kotlin) — ตัวห่อเว็บ + ระบบ OTA/เนทีฟ ดู android/ARCHITECTURE.md | 64 | NativeLlama, interface |

## ops ของสะพาน native (NativeBridge.kt) — 54 op

`apk.check` · `apk.install` · `app.reload` · `app.restart` · `audio.add` · `audio.ctl` · `audio.list` · `audio.play` · `audio.state` · `cancel` · `claude_proxy_token` · `gemini_key` · `github_token` · `gp_token` · `http` · `immersive` · `info` · `keepAlive` · `llm.chat` · `llm.download` · `llm.load` · `llm.status` · `llm.unload` · `log.add` · `log.clearCrash` · `log.crash` · `log.export` · `log.tail` · `metrics` · `ninearm_key` · `ota.activate` · `ota.fail` · `ota.healthy` · `ota.install` · `ota.latest` · `ota.pin` · `ota.probe` · `ota.remote` · `ota.remove` · `ota.state` · `ota.step` · `saveFile` · `snap.del` · `snap.list` · `snap.take` · `term.attach` · `term.exec` · `term.kill` · `term.list` · `term.open` · `term.write` · `vault.del` · `vault.has` · `vault.set`

รวม 142 ไฟล์ · 33620 บรรทัด
