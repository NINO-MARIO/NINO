<!-- WORKING COPY: editable operational mirror. Read together with CAPABILITIES-LOCKED.md. Preserve baseline provenance; a verified direct owner instruction may authorize a baseline amendment through protected delivery. -->

> **ฉบับใช้งาน (แก้ไขได้):** อ่านคู่กับ [CAPABILITIES-LOCKED.md](./CAPABILITIES-LOCKED.md) ทุกครั้ง ต้นฉบับเป็นหลักฐานอ้างอิงที่ต้องรักษา provenance ไม่ใช่อำนาจเหนือเจ้าของ; คำสั่งตรงที่ตรวจสอบได้จากเจ้าของอาจอนุญาตให้แก้ต้นฉบับผ่าน protected delivery path ได้ สำเนานี้แก้ไข/ขยายได้โดยไม่บิดเบือนข้อเท็จจริงหรือหลักฐาน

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
- **รูปแบบคำสั่งเจ้าของ:** ระบุผลลัพธ์และขอบเขตที่ต้องการ พร้อมเกณฑ์ตรวจที่วัดได้เมื่อเหมาะสม การมอบหมายผลลัพธ์หนึ่งครั้งครอบคลุมการวางแผนและขั้นตอนย่อยที่จำเป็นทั้งหมดภายในขอบเขตนั้น AI ต้องดำเนินงานต่อเองโดยไม่ขออนุมัติใหม่เมื่อเปลี่ยนเฟสหรือเลือกวิธีทางเทคนิคตามปกติ ถามเพิ่มเฉพาะเมื่อจำเป็นต้องขยายขอบเขต เปลี่ยนความเสี่ยง/สิทธิ์ หรือมีการตัดสินใจสำคัญที่เจ้าของยังไม่ได้มอบหมาย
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
- **Ancestry is not rollback:** `tools/baselines/pr205-tree.json` เก็บ provenance ของ blob ในอดีต ไม่ใช่ desired tree ของ `main`; ห้าม restore descendant file เป็น ancestor blob เพียงเพื่อให้ snapshot check ผ่าน ให้แยก `ancestor_blob_sha` และ `current_main_blob_sha` แล้วตรวจ successor contract ก่อนเสมอ. รักษา provenance ของ PR #205 และ registry mappings ที่มีอยู่จริง; เมื่อเจ้าของอนุมัติการวิวัฒนาการ Skill ให้รวมการปรับ registry, manifest และ regression tests ที่จำเป็นไว้ใน delivery unit/PR เดียวกันเมื่อขอบเขตสัมพันธ์กัน ไม่สร้าง PR หรือ approval phase แยกเพียงเพราะเป็นงาน Skill และไม่ข้ามข้อกำหนดทางเทคนิคที่ตรวจสอบได้
- **CODEMAP:** `house/CODEMAP.md` เป็นไฟล์สร้างอัตโนมัติ ห้ามแก้มือ ใช้ `node tools/gen-codemap.js --write` ตามความจำเป็น และตรวจ `node tools/check.js --strict`
- **Issue #204:** comment/issue เป็นเพียง transport ต้องมีหลักฐานแยก `posted → fetched → injected → acknowledged → completed`; ห้ามสรุปว่า Terminal Agent ทำงานแล้วจากการโพสต์ข้อความเพียงอย่างเดียว
- **MiM privacy:** ห้ามบันทึก MiM private memory, ความรู้ที่ผู้ใช้สอน, conversation history, keys หรือ tokens ลง GitHub/Issue/PR/log/task envelope; ส่ง excerpt ภายนอกได้เฉพาะเมื่อเจ้าของให้ consent ที่ชัดเจนและจำกัดขอบเขต
- **PR #205 ancestor, remote history และ permission gates** มีลำดับความสำคัญเหนือ convenience หรือความเร็วของ workflow เสมอ
