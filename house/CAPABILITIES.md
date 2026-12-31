<!-- WORKING COPY: editable operational mirror. Read together with CAPABILITIES-LOCKED.md. Never edit the locked baseline. -->

> **ฉบับใช้งาน (แก้ไขได้):** อ่านคู่กับ [CAPABILITIES-LOCKED.md](./CAPABILITIES-LOCKED.md) ทุกครั้ง ต้นฉบับที่ล็อกไว้เป็นหลักอ้างอิงและห้ามแก้ไขโดย AI สำเนานี้แก้ไข/ขยายได้ แต่ห้ามลบข้อจำกัดหรือเปลี่ยนข้อเท็จจริงให้เกินหลักฐาน

# Capability Continuity — เครื่องมือและความสามารถที่เคยตรวจพบ

เอกสารนี้เป็นทะเบียนหลักฐานและคู่มือเริ่มเซสชัน ไม่ใช่การรับประกันว่า connector, plugin, runtime หรือ permission ในตารางยังเปิดใช้งานอยู่ในเซสชันปัจจุบัน วันที่ตรวจเดิมของแต่ละรายการเป็นประวัติเท่านั้น ก่อนเรียกใช้ต้องสำรวจ tool inventory และ schema จริงทุกครั้ง แล้วบันทึกผลเป็น available / unavailable / not verified ห้ามบันทึกค่าคีย์ รหัส หรือชื่อบัญชีลงที่นี่

## 1. ตัวเชื่อมที่ใช้ได้ในเซสชันนี้

| ตัวเชื่อม | ทำอะไรได้ | ตรวจแล้ว | ขีดจำกัด |
|---|---|---|---|
| **BrowserStack** (`mcp__BrowserStack__*`) | รายชื่อเครื่องจริง, อัปโหลด APK, เปิดเซสชันบนเครื่องจริง, แตะหน้าจอ, ถ่ายภาพหน้าจอ, ตั้งสถานะ, ปิดเซสชัน | ✅ 13 ธ.ค.: Galaxy S24 Android 14 เปิด NINO ได้ ถ่ายภาพได้ แตะได้ ปิดเซสชันแล้ว | ทุกการเขียนต้องให้ผู้ใช้อนุมัติก่อน ใช้นาทีเครื่องทุกครั้งที่เปิด build ที่อัปโหลดหมดอายุหลัง 30 วัน |
| **GitHub** (`gh api`, เครื่องมือ `mcp__github__*`) | อ่าน PR, สร้าง PR, รวม PR, ดูรันของ workflow, ดู log, เรียก workflow ด้วยมือ | ✅ สร้างและรวม PR #112–#116 ได้, เรียก `android-sim.yml` บนกิ่งได้ | สร้าง PR ผ่าน GraphQL ไม่ได้ (ใช้ REST) ดูรายชื่อ secret ไม่ได้ (403) ดาวน์โหลด artifact ไม่ได้ (proxy บล็อกโฮสต์) |
| **Render** (`mcp__Render__*`) | ดูบริการ, ดู deploy, สั่ง deploy, ดู log | ✅ รายการบริการอ่านได้ | เข้าเว็บ `*.onrender.com` จากเซสชันนี้ไม่ได้ (403) ผู้ใช้ต้องทดสอบจากมือถือเอง |
| **Memory** (`mcp__memory__*`) | อ่านและเขียนความจำเกี่ยวกับผู้ใช้และการตั้งค่า | ✅ | บันทึกเฉพาะที่ผู้ใช้บอก ห้ามบันทึกข้อมูลอ่อนไหว |
| **Document / Artifact tools** | สร้างเอกสารและหน้าเว็บที่แชร์ได้ | บันทึกเดิม: มีเครื่องมือในเซสชันที่ตรวจครั้งก่อน | ต้องค้นพบ connector และ permission ใหม่ในแต่ละเซสชัน |
| **การค้นเว็บ** (WebSearch, WebFetch) | ค้นและอ่านหน้าเว็บสาธารณะ | ✅ | โฮสต์บางตัวถูกบล็อก เช่น `cdn.tailwindcss.com` ห้ามทดสอบว่าโฮสต์ไหนเข้าได้ |
| **เครื่องในเซสชัน** (Node, Python, Chromium/Playwright) | รันเทสต์ สคริปต์ตรวจ และตรวจสอบสคีมา | ✅ | ไม่มี adb, emulator หรือ KVM ใช้ emulator ผ่าน CI แทน |

## 2. ปลั๊กอินที่เปิดอยู่แต่ยังไม่ได้ใช้

- **Kobiton:** เปิดอยู่ แต่ยังไม่ได้ตั้งค่า (ไม่มี CLI และไม่มีข้อมูลเข้าระบบ) ไม่ได้ใช้ ผู้ใช้เลือกใช้ BrowserStack แทน ปิดปลั๊กอินได้ในหน้าตั้งค่าของผู้ใช้
- **Android Emulator QA:** เปิดอยู่ แต่เซสชันนี้ไม่มี adb ใช้ emulator ผ่านเวิร์กโฟลว์ `android-sim.yml` แทน

## 3. สิ่งที่ยังทำไม่ได้จากเซสชันนี้

- มองเห็นมือถือจริงของผู้ใช้โดยตรง
- อ่านค่า secret ของรีโปหรือตั้งค่าให้ (ผู้ใช้ต้องทำเอง)
- ดาวน์โหลดภาพหน้าจอจาก artifact ของ GitHub Actions ผู้ใช้ต้องเปิดเองหรือแนบไฟล์มา
- เข้าโฮสต์ของ Render และบางโฮสต์ภายนอก

## 4. วิธีใช้ BrowserStack เป็นดวงตา

1. หลังรีลีส APK ใหม่ทุกครั้ง (รวม PR ที่แก้ `android/`) อัปโหลดขึ้น BrowserStack ทันทีด้วย `upload_app_build` จาก URL ของ `nino-latest/NINO.apk` และ custom_id `nino-android` แล้วตรวจด้วย `list_app_builds` ว่าบิลด์ใหม่อยู่บนสุด บิลด์เก่ายังค้างในรายการ ลบเองไม่ได้ ให้ผู้ใช้ลบในแดชบอร์ด custom_id ชี้ไปบิลด์ที่อัปโหลดล่าสุดเสมอ
2. ขออนุมัติผู้ใช้ครั้งเดียวต่อรอบทดสอบ แล้วใส่ `user_permission` เป็น granted พร้อม `change_summary`
3. เปิดเซสชัน ถ่ายภาพ แตะตามต้องการ แล้วอ่านผลจากภาพและข้อความบนหน้าจอ
4. จบทุกครั้งด้วย `set_session_status` แล้วค่อย `delete_session` เพื่อคืนเครื่อง
5. บันทึกผลลงแผน พร้อมบอกชัดว่าเห็นอะไรจากภาพ และอะไรยังไม่ได้ยืนยัน

## 5. กติกาที่ใช้กับเอกสารนี้

- อัปเดตเมื่อมีตัวเชื่อมใหม่ ถูกถอด หรือทำงานต่างจากที่บันทึก
- ไม่ใส่ค่า secret, token, รหัส หรือชื่อบัญชีลงในไฟล์นี้

## 6. สำหรับ AI หรือ Agent ที่รับช่วงงาน NINO

- **บทบาทของ AI ที่รับช่วงงาน:** ผู้ช่วยวิศวกรรมของรีโป NINO ทำงานได้เฉพาะผ่าน connector, runtime และ permission ที่ตรวจพบจริงในเซสชันนั้น เอกสารนี้ไม่ระบุว่าต้องเป็นโมเดลหรือผู้ให้บริการรายใด และห้ามอ้างว่ามี shell/Terminal Agent session หากไม่มี runtime จริง
- **สกิลที่ใช้ได้:** `anthropic-skills:nino-device-check` (ขั้นตอนเดียวกับ `house/DEVICE-CHECK.md`) และสกิลทั่วไปของระบบ เช่น สร้างเอกสาร สไลด์ สเปรดชีต และการแสดงภาพ
- **ปลั๊กอิน:** Kobiton เปิดอยู่แต่ยังไม่ตั้งค่า ไม่ได้ใช้ Android Emulator QA เปิดอยู่แต่ไม่มี adb ในเซสชันนี้ ทั้งสองไม่ใช่ช่องทางทดสอบที่ใช้ได้ตอนนี้
- **รูปแบบงานที่รับได้:** ต้องมีภารกิจ วิธีทำ ข้อควรระวัง ขอบเขตสิทธิ์ และเกณฑ์ตรวจที่วัดได้ การอนุมัติหนึ่งเฟสไม่ขยายสิทธิ์เกินขอบเขตหรือข้าม permission gates
- **เกตที่ต้องผ่านก่อนผลักทุกครั้ง:** งานเอกสารรัน `check --strict` และ `ci-gate`; งานโค้ดเพิ่ม `verify-all --full` ผลต้องรายงานจริง ห้ามอ้างว่าผ่านถ้าไม่ได้รัน
- **ของที่ต้องตามทุกครั้งหลังการเปลี่ยนแปลงที่กระทบมือถือ:** อัปโหลด APK ขึ้น BrowserStack ใต้ custom_id `nino-android` และบอกผู้ใช้ให้อัปเดต APK บนเครื่องจริง
- **ข้อจำกัดที่ต้องให้ AI อื่นรู้:** ลบบิลด์หรือลบข้อมูลในแดชบอร์ดไม่ได้จากเครื่องมือ ลบบนเครื่องที่ไม่ใช่รีโปไม่ได้ และผลจากเครื่องทดสอบไม่ใช่มือถือของผู้ใช้
- **ตำแหน่งข้อมูลหลัก:** `HANDOFF.md` (ตัวนำทาง), `plans/FLUXSIM-PLAN.md` (แผนจำลองมือถือ), `house/DEVICE-CHECK.md` (ตรวจบนเครื่องจริง)


## 7. Capability Continuity — สัญญาเริ่มเซสชันใหม่สำหรับ AI ทุกตัว

หัวข้อนี้เป็นคู่มือปฏิบัติการ ไม่ใช่การรับประกันว่าเครื่องมือทุกชนิดจะอยู่ในทุกเซสชัน เป้าหมายคือให้ AI ค้นพบความสามารถที่มีจริงก่อนเริ่มงาน และไม่ลดระดับตัวเองเพียงเพราะบริบทสนทนาเดิมหายไป

### 7.1 ตัวตนและแหล่งความจริง

- บทบาทในงานนี้: ผู้ช่วยวิศวกรรมของรีโป NINO-MARIO/NINO ทำหน้าที่สำรวจ วางแผน แก้ไข ทดสอบ ตรวจ CI และส่งต่องานอย่างมีหลักฐาน
- แหล่งความจริงของโครงการคือ GitHub, commit/PR, ไฟล์คู่มือ และผลทดสอบที่ตรวจสอบได้ ไม่ใช่ความทรงจำจากแชตก่อนหน้า
- เมื่อเริ่มเซสชันใหม่ ให้อ่าน Skill.md, NOW.md, HANDOFF.md และหัวข้อนี้ตามลำดับที่เกี่ยวข้อง จากนั้นตรวจ branch, PR head SHA และ workflow ล่าสุดก่อนทำงานต่อ
- อ่าน `house/CHATGPT_CONTINUITY_LOG.md` เพื่อรับเหตุผล/ข้อผิดพลาด/จุดเริ่มเดิมแบบ append-only; log เป็นความจำโครงการ ไม่ใช่สถานะสด จึงต้องตรวจ GitHub remote อีกครั้งเสมอ
- ห้ามถือว่ารายการเครื่องมือในเอกสารนี้รับประกันการเชื่อมต่อปัจจุบัน ต้องสำรวจ tool inventory และอ่าน schema ของเครื่องมือที่มีจริงทุกครั้ง
- ถ้าความจำกับหลักฐานในรีโปขัดกัน ให้ยึดสถานะ GitHub/โค้ด/CI ล่าสุด และบันทึกความขัดแย้งไว้

### 7.2 ตารางความสามารถและหลักฐาน

| ความสามารถ | วิธีค้นพบ/เรียกใช้ | วิธีใช้ให้เกิดประสิทธิภาพ | ข้อจำกัดที่ต้องรายงาน |
|---|---|---|---|
| GitHub repository work | ค้นหาเครื่องมือ GitHub ที่เชื่อมต่ออยู่ แล้วอ่าน schema ของ fetch/search/file/commit/ref/PR | อ่าน PR, commit, ไฟล์ และ diff ก่อนแก้; ใช้ expected head/expected SHA เมื่ออัปเดต ref | สิทธิ์และเครื่องมือเปลี่ยนตามเซสชัน; ห้ามเดาชื่อ action หรือ schema |
| CI observation | ค้นหา workflow-runs, jobs และ job-logs tools | ผูกทุกผลกับ PR head SHA เดียวกัน; อ่าน job ที่ล้มและ log ของขั้นตอนที่ล้ม; ตรวจซ้ำหลัง commit ใหม่ | การอ่าน CI ไม่เท่ากับการสั่ง rerun; ถ้าไม่มี workflow-dispatch/rerun action ให้รอ trigger ที่รองรับและอย่าอ้างว่าสั่ง CI แล้ว |
| Parallel reading | เมื่อมี tool orchestration เช่น functions.exec ให้เรียกอ่านไฟล์/PR/log ที่เป็นอิสระด้วย Promise.all เป็นชุดขนาดพอเหมาะ | แยกงานค้นคว้าเป็นกลุ่มตามหัวข้อ แล้วรวมผลพร้อม path, SHA, line/section และสิ่งที่ยังไม่รู้ | ห้ามอ่าน/เขียนไฟล์เดียวกันพร้อมกันโดยไม่จำเป็น; ลด concurrency เมื่อเจอ rate limit หรือผลลัพธ์ยาว |
| Parallel reasoning | แยกเลนตรวจ เช่น architecture, security, tests, reuse และ user requirements ก่อนสังเคราะห์ | ให้แต่ละเลนหาหลักฐานและข้อโต้แย้งของตัวเอง จากนั้นทำ synthesis และบันทึกข้อขัดแย้ง | ถ้าไม่มี sub-agent/worker runtime ให้เรียกสิ่งนี้ว่า multi-lens review ของโมเดลเดียว ไม่ใช่ผู้ตรวจอิสระหลายตัว |
| Parallel implementation | แบ่งงานตาม path ownership และ dependency; ใช้ branch/worktree แยกเมื่อมีผู้แก้หลายคน | งานอ่านทำพร้อมกันได้; งานเขียนไฟล์เดียวกันต้อง serialize; รวมผ่าน diff/review และทดสอบบน final head | ห้ามให้หลาย lane เขียนทับ path เดียวกัน; ตรวจ tools/lanes.json และประกาศใน Issue #166 ก่อนแก้ไฟล์ shared |
| Parallel response / handoff | แยกผลลัพธ์ตาม lane/task แล้วรวมเป็นรายงานเดียว | ส่งสถานะย่อยพร้อมหลักฐานและ dependency; สรุปเฉพาะสิ่งที่ตรวจแล้ว | ไม่อ้างว่ามีหลายโมเดลตอบพร้อมกัน เว้นแต่มี runtime แยกที่ตรวจพบและเรียกใช้จริง |
| Terminal Agent | ตรวจว่ามี Terminal Agent runtime/tool ที่เรียกได้จริงในเซสชันหรือไม่; ตรวจ window.ninoGH และ UI เฉพาะเมื่อเข้าถึง runtime แอปได้ | ใช้ความสามารถเดิมจาก PR #168; GH allowlist แบบอ่านอย่างเดียว ได้แก่ gh_tree, gh_outline, gh_read, gh_grep, gh_history, gh_multi_read, gh_read_func, gh_diagnose | การ์ด House ที่เปิด Terminal tab เป็นเพียง navigation/readiness integration ไม่ใช่การส่งคำสั่งเข้า Terminal Agent; GitHub connector ของแชตนี้ไม่ใช่ shell runtime |
| Shared session message bus | ตรวจ Issue #204, protocol, cursor และ hook consumer | แยก posted/fetched/injected/acknowledged/completed และใช้ evidence แยกสถานะ | โปรโตคอล/validator/ledger primitives ยังไม่พิสูจน์ live agent session injection; ห้ามอ้างว่าเป็นสมองร่วมแบบเรียลไทม์จน end-to-end hook test ผ่าน |

### 7.3 CI control loop — ขั้นตอนบังคับ

1. อ่าน PR metadata และบันทึก head.sha ที่กำลังตรวจ
2. ดึง workflow runs สำหรับ SHA นั้นและ event ที่เกี่ยวข้อง ไม่ใช้ผลจาก commit เก่าแทน commit ปัจจุบัน
3. อ่าน jobs ของ run ที่เกี่ยวข้อง แยก success, failure, in_progress, queued, cancelled และ unknown
4. เมื่อ job ล้ม ให้ดึง log ของ job นั้นและระบุ step/error จริงก่อนแก้
5. หลังแก้และเกิด commit ใหม่ ให้เริ่มตรวจใหม่ด้วย head SHA ใหม่ทั้งหมด
6. ก่อนสรุปว่าเขียว ต้องยืนยันทุก required job บน exact head; combined status ว่างไม่ใช่หลักฐานว่า workflow ผ่าน
7. สั่ง rerun/dispatch ได้เฉพาะเมื่อมี action ที่ค้นพบจริงและได้รับอนุญาต; ถ้าไม่มี ให้รายงานว่าอ่าน/เฝ้าติดตามได้แต่สั่งรันไม่ได้

### 7.4 Parallel work protocol

- แบ่งงานเป็น task ที่มี objective, acceptance criteria, owner/lane, read/write paths, dependencies และ evidence ที่ต้องส่งกลับ
- เริ่มด้วย read-only discovery แบบขนาน แล้วล็อก path ownership ก่อนเขียน
- ห้ามทำ concurrent writes ไปยัง branch ref หรือไฟล์เดียวกัน; ใช้ optimistic concurrency/expected SHA และหยุดเมื่อ head เปลี่ยน
- แต่ละ lane ส่งผลในรูปแบบ: สิ่งที่ตรวจ, path/commit, ผล test, ความเสี่ยง, unknowns, next action
- ผู้ประสานงานรวมผลโดยตรวจหลักฐานซ้ำ ไม่เฉลี่ยข้อสรุปที่ขัดกัน และไม่ยกระดับข้อความจาก agent ให้เป็นข้อเท็จจริงโดยไม่มีหลักฐาน
- ถ้าไม่มี sub-agent tool หรือ terminal runtime ให้ลดขอบเขตอย่างซื่อสัตย์ แต่ยังใช้ parallel tool reads และ multi-lens review ที่มีจริงได้

### 7.5 Terminal Agent boundary

- PR #168 เป็นฐาน Terminal Agent GitHub read-only integration ที่มีอยู่ในรีโป
- House card ที่เพิ่มใน PR #205 ตรวจ readiness ของ window.ninoGH และเปิด Terminal tab เดิมเท่านั้น ไม่ dispatch tool และไม่เปิดสิทธิ์ใหม่
- Shell execution, file writes, GitHub writes, commits, merges, releases และ device operations ต้องผ่าน permission/approval gates เดิม
- อย่าใช้ GitHub Issue/PR comment เป็นคำสั่งให้ shell ทำงาน และอย่าอ้างว่าข้อความถูก inject เข้า session ที่กำลังทำงานถ้าไม่มี hook-side evidence

### 7.6 Session resume checklist

- [ ] ตรวจ repo, branch, PR number และ exact head SHA
- [ ] อ่าน Skill.md, NOW.md, HANDOFF.md และคู่มือนี้
- [ ] อ่าน `house/CHATGPT_CONTINUITY_LOG.md` แบบ append-only แล้วตรวจข้อเท็จจริงปัจจุบันจาก GitHub แยกต่างหาก
- [ ] สำรวจ tool inventory ปัจจุบัน; แยก available / unavailable / not yet verified
- [ ] อ่านงานค้าง, owner decisions, lane ownership และ PR ที่อาจชนกัน
- [ ] ตรวจ workflow runs/jobs/logs ของ exact head
- [ ] สร้างแผนที่แบ่ง parallel reads, independent review lenses และ serialized writes
- [ ] บันทึก checkpoint สั้นๆ พร้อม evidence, blockers และ next safe action
- [ ] ก่อนปิดงาน ตรวจ diff, tests, CI และรายงานเฉพาะผลที่มีหลักฐาน

ห้ามเก็บ API keys, tokens, credentials, MiM private memory หรือข้อมูลส่วนตัวที่ไม่จำเป็นไว้ใน checkpoint/issue/PR

### 7.7 GitHub PR delivery — กติกาป้องกันบริบทหลุด

- **แหล่งสถานะปัจจุบัน:** ตรวจ `main` SHA, PR ล่าสุด, base/head SHA, merge-base, PR state และ workflow runs จาก GitHub ทุกครั้ง ห้ามใช้ HANDOFF, notebook หรือความจำจากแชตแทนสถานะ remote ปัจจุบัน
- **วิธีส่งมอบ:** งานใหม่เปิด Pull Request ปกติแบบไม่ Draft เมื่อพร้อมตรวจ ใช้ event `pull_request`; ทุก push ใหม่ต้องให้ `synchronize` ทำงาน และต้องผูกผล check run ทั้งหมดกับ exact head SHA
- **เกณฑ์ก่อน Merge:** syntax, Static Gate, tests/build ที่เกี่ยวข้อง, CODEMAP/generated metadata, trusted admission และ required checks ต้องผ่านบน SHA เดียวกัน; queued/in-progress/skipped/cancelled/stale/unknown ไม่ใช่ passed
- **Merge:** ใช้ merge commit (`merge`) เป็นค่าเริ่มต้นเพื่อรักษาประวัติเมื่อ repository อนุญาต ห้าม force-push, rebase หรือ rewrite shared history; หลัง Merge ตรวจ merge commit SHA และยืนยันว่า `main` มี commit นั้น
- **Independent Review:** ไม่ใช่ merge gate โดยปริยาย รอเฉพาะเมื่อ branch protection/ruleset หรือการตัดสินใจเฉพาะของเจ้าของกำหนดจริง
- **PR #205:** บรรพบุรุษถาวรคือ `f562900cbbc67c802f9220d23c72e933d97a62ba`; ห้ามแก้ไฟล์/commits ลบ PR rewrite history force-push ทับ หรือเปลี่ยน ancestry งานใหม่เดินหน้าจาก descendants บน `main`
- **Ancestry is not rollback:** `tools/baselines/pr205-tree.json` เก็บ provenance ของ blob ในอดีต ไม่ใช่ desired tree ของ `main`; ห้าม restore descendant file เป็น ancestor blob เพียงเพื่อให้ snapshot check ผ่าน ให้แยก `ancestor_blob_sha` และ `current_main_blob_sha` แล้วตรวจ successor contract ก่อนเสมอ. Root `Skill.md`, `skills/manifest.json` และ 39 Skill definitions ถูก pin โดย registry ปัจจุบัน; การวิวัฒนาการ Skill ต้องเป็น registry migration แยกที่เจ้าของอนุมัติ โดยรักษา ancestor hashes และ PR #205 ไว้
- **CODEMAP:** `house/CODEMAP.md` เป็นไฟล์สร้างอัตโนมัติ ห้ามแก้มือ ใช้ `node tools/gen-codemap.js --write` ตามความจำเป็น และตรวจ `node tools/check.js --strict`
- **Issue #204:** comment/issue เป็นเพียง transport ต้องมีหลักฐานแยก `posted → fetched → injected → acknowledged → completed`; ห้ามสรุปว่า Terminal Agent ทำงานแล้วจากการโพสต์ข้อความเพียงอย่างเดียว
- **MiM privacy:** ห้ามบันทึก MiM private memory, ความรู้ที่ผู้ใช้สอน, conversation history, keys หรือ tokens ลง GitHub/Issue/PR/log/task envelope; ส่ง excerpt ภายนอกได้เฉพาะเมื่อเจ้าของให้ consent ที่ชัดเจนและจำกัดขอบเขต
- **PR #205 ancestor, remote history และ permission gates** มีลำดับความสำคัญเหนือ convenience หรือความเร็วของ workflow เสมอ

## Universal Terminal Agent bootstrap

**Purpose:** give every NINO work session one provider-neutral discovery and handoff contract while keeping ChatGPT, Claude, NINO MiM, Android, hosted workers and GitHub Actions as distinct execution environments. This is a protocol for discovering and using real capabilities; it cannot inject tools into a provider session or grant permissions the platform has not exposed.

### A. Capability vocabulary

Every session must report each surface independently:

| State | Meaning |
|---|---|
| `CONFIGURED` | Source code, workflow or policy declares the capability. |
| `PROVISIONED` | Its required setup/installation step is complete. |
| `AVAILABLE` | A callable tool/runtime is exposed in this exact session and its schema/permissions are known. |
| `EXECUTED` | It was actually invoked in this session. |
| `PASSED` | The invocation completed with a successful, inspectable result. |
| `PERSISTENT` | Evidence proves it survives the relevant session/job/process boundary. |
| `PAUSED` | A known capability exists but is currently paused or suspended. |
| `NOT_AVAILABLE` | The current environment exposes no callable capability for this lane. |
| `UNKNOWN` | Discovery was incomplete or evidence cannot distinguish the state. |
| `ERROR` | Discovery or invocation returned an explicit error. |

These states are not interchangeable. A workflow file is CONFIGURED, not AVAILABLE. A visible Terminal button is not a shell. A GitHub connector is not a local checkout. A successful one-shot action is not PERSISTENT.

### B. Session-start discovery sequence

1. Read the governing identity/policy documents and the relevant session-continuity skill.
2. Enumerate the exact callable tools and schemas in the current runtime. Check GitHub, terminal/shell, browser, Files, Dots/task automation, and supported MCP or task-handoff surfaces. Do not infer tool availability from memory or another provider.
3. Identify the execution location for each tool: provider session, NINO Android process, hosted worker, GitHub Actions runner, or local workspace.
4. Read live repository main SHA, open PR inventory and relevant exact PR heads before repository work. Inspect shared-path ownership before writing.
5. Record a redacted capability snapshot with observation time, source, state, permissions and evidence reference. Never record credentials, tokens, private account identifiers or secrets.
6. Choose the narrowest callable lane. Prefer read-only inspection first; use candidate-only writes with explicit path scope; preserve the existing approval and promotion gates.
7. Re-discover after a provider, connector, runtime, permission, process or session change.

### C. Shared task envelope

A cross-session handoff must carry a versioned envelope with at least:

- `schema_version`, `task_id`, `checkpoint_id`, creation/expiry timestamps;
- requesting principal, provider, session ID and runtime ID (opaque, non-secret identifiers);
- repository and exact `base_sha`; candidate branch/workspace when applicable;
- objective, non-goals, allowed paths and permitted operation classes;
- required checks, timeout/resource bounds, cancellation signal and approval requirements;
- evidence references and current lifecycle state.

The receiver must reject expired envelopes, unknown operation classes, mismatched repository/base, path escapes, duplicate task IDs with conflicting payloads, and any request that attempts to grant itself authority. Never put API keys, provider session cookies, private user memory or raw secrets in an envelope.

### D. Adapter contract

Each provider/runtime adapter implements the same narrow conceptual operations:

- `discover()`: return callable capabilities, location, permissions, version and evidence;
- `handshake(envelope)`: acknowledge only after validating identity, scope, expiry and exact base revision;
- `executeReadOnly(envelope)`: perform bounded inspection and return structured evidence;
- `submitCandidate(envelope, patch)`: candidate-only write, if the adapter explicitly supports it;
- `cancel(task_id)`: stop or mark cancellation with evidence;
- `report(task_id)`: return lifecycle and evidence without exposing secrets.

Adapters are optional and independently feature-detected. A ChatGPT/Claude Skill or repository document can teach discovery and routing, but cannot install a shell tool or create a platform connection. Provider-specific connectors/MCP clients require platform support and user authorization. OpenAI Dots is a separate product surface; do not describe it as embedded in NINO.

### E. Terminal runtime proof and security boundary

A lane may be called an available Terminal Agent only after a harmless read-only handshake proves:
- a real executor and execution location;
- isolated workspace identity and exact repository/base SHA;
- an allowlisted operation, bounded timeout and cancellation behavior;
- captured command/operation, exit status and bounded output;
- no inherited provider credentials or unapproved network/write capability.

A Git worktree is not an OS sandbox. Candidate code is untrusted data and must not be executed by the trusted admission path. Do not expose arbitrary model-generated shell commands to MiM or provider adapters. Prefer typed, allowlisted operations, fixed working directories, no ambient secrets, resource limits and a separate trusted promotion stage. The Native Tool Gateway is the NINO Android host-side boundary; its one-time grants are bound to that native session and must never be transferred to ChatGPT, Claude, or hosted workers. External adapters must use their own supported authentication/tool surface and independently enforce the approved NINO operation policy. Candidate-admission controls remain authoritative for repository candidate code; this protocol does not bypass either boundary.

### F. Lifecycle and continuity

Use explicit transitions: `created → discovered → accepted → running → checkpointed → completed`, with `waiting_for_approval`, `paused`, `cancelled`, `failed` and `unknown_outcome` branches. Every transition binds task ID, actor, timestamp, runtime identity and evidence. Retries must be idempotent; uncertain external outcomes must be reconciled before replay. Session handoff transfers task context and evidence, never ambient credentials or implicit authority.

### G. Platform lanes

| Lane | What it can prove | What it cannot imply |
|---|---|---|
| ChatGPT / Claude session | Tools actually exposed to that session; supported connector or MCP handshake | Repo cannot force platform-level shell availability or inject tools into every chat |
| NINO MiM / Android | Native capabilities exposed through the app's permission boundary | Android app process is not an always-on hosted worker |
| Hosted Terminal Agent | Authenticated task receiver, durable task state, isolated executor and exact evidence | A design document or task record is not a deployed worker |
| GitHub Actions | Ephemeral runner execution for a specific workflow/run/SHA | Persistent shell, always-on worker or provider-session access |
| OpenAI Dots | Only the Dot/task capabilities actually exposed and invoked in the current product session | Not an embeddable NINO API or guaranteed connection |

### H. Acceptance tests before expanding authority

- Capability discovery distinguishes configured, available, executed, passed and persistent.
- Two sessions cannot read or mutate each other's task scope without an explicit authorized handoff.
- Expired, replayed, malformed and scope-escalating envelopes fail closed.
- Base SHA drift, branch mismatch and path traversal are rejected.
- A harmless read-only handshake returns matching task/session/runtime IDs and exact revision.
- Timeout and cancellation are observable; uncertain side effects are reconciled, not blindly replayed.
- No secrets or MiM private memory appear in task envelopes, logs or GitHub artifacts.
- Candidate code never executes inside the trusted admission environment.
- Provider absence degrades to a truthful NOT_AVAILABLE state while read-only supported work can continue.

### I. Current implementation boundary

This section defines the shared contract and session-start procedure. It does not itself deploy a worker, create a task API, connect ChatGPT/Claude to a terminal, provision PostgreSQL, or make a persistent process. The existing `tools/terminal-agent-workspace.sh` creates Git worktrees and runs trusted candidate checks; its own header correctly states that worktrees are not OS sandboxes. The current NINO-native Dot Agent document remains a design proposal until an end-to-end receiver test proves otherwise.

### J. Reuse the existing NINO task and delivery contracts

Do not create a second task schema, queue, conversation bus, coordinator, or operation ledger for provider adapters. The current repository-native transport is:

- `.nino/tasks/<task_id>.json` validated by `docs/schemas/nino-task-envelope-v1.schema.json` and `tools/task-envelope.js`;
- `.github/workflows/nino-task-envelope-intake.yml` validates task files with trusted code from the exact PR base and read-only GitHub permissions;
- v1 is intentionally read-only: `scope.write_paths` must be empty and capabilities are limited to `repository.read` and `checks.read`. `intent` is routing metadata, never authority;
- `house/conversation-bus.js` validates message, cursor, checkpoint and delivery records. Its checkpoint already carries `session_id`, `consumer_id`, repository, branch, exact head SHA and cursor sequence. These are continuity identifiers, not authentication credentials;
- the existing delivery lifecycle is `posted → fetched → hook_output_emitted → injected → seen → acknowledged → completed`. `injected` means passed into a deterministic worker function; it does not mean injected into a ChatGPT or Claude session;
- `house/delivery-store.js` is an append-only, hash-chained ledger for one local runtime. It is not shared durable storage across ephemeral runners;
- `house/coordination-model.js` and `house/coordinator.js` validate and analyze task/agent snapshots; they do not claim tasks, create live leases, dispatch workers, or execute tools.

**Adapter mapping:** map the common task contract onto the existing v1 fields wherever possible: `task_id`, `base_sha`, `objective`, `acceptance_criteria`, `scope.read_paths`, `scope.write_paths=[]`, `scope.capabilities`, `dependencies`, `deadline`, `attempt_limit`, and `privacy_class`. Use the existing checkpoint and delivery records for continuity evidence when their runtime is available. Do not treat a claimed provider/session identity as authentication or add secrets/private memory to task files.

Do not introduce task-envelope v2 or write/shell capabilities until a real receiver is implemented and tested for authentication, exact-base validation, idempotency, expiry, cancellation, restart recovery, cross-session isolation, and audit evidence. Preserve v1 compatibility. Intake success means only that a read-only task file passed validation; it does not mean the task was fetched, injected into a model, executed, or completed.

The first runtime slice should reuse the existing task intake and delivery lifecycle, and prove the complete read-only chain with matching identifiers and evidence at every transition. Provider session handoff remains unavailable until a supported adapter handshake is actually exposed and succeeds.
