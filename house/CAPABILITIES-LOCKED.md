# สิ่งที่ AI agent เชื่อมต่อและทำได้ (ฐานข้อมูลความสามารถเดิมตรวจแล้ว 14 ธ.ค. 2026)

> **Owner-authorized policy clarification — 31 ธ.ค. 2026:** เอกสารนี้เป็นหลักฐานความสามารถ ณ เวลาที่ระบุ ไม่ใช่การกำหนดตัวตนถาวรหรือด่านอนุมัติสำหรับ AI ทุกตัว ให้ใช้เครื่องมือที่ตรวจพบจริงในเซสชันปัจจุบัน และใช้คำสั่งเจ้าของที่ตรวจสอบได้เป็นขอบเขตงาน โดยไม่สร้างการอนุมัติซ้ำสำหรับขั้นตอนย่อย

เอกสารนี้ให้ AI ที่ช่วยตรวจหรือเขียนพรอมป์รู้ว่าเซสชันนี้ทำอะไรได้จริง และอะไรทำไม่ได้ ทุกข้อแยกเป็น "ตรวจแล้ว" กับ "ยังไม่ได้ตรวจ" ห้ามบันทึกค่าคีย์ รหัส หรือชื่อบัญชีลงที่นี่

## 1. ตัวเชื่อมที่ใช้ได้ในเซสชันนี้

| ตัวเชื่อม | ทำอะไรได้ | ตรวจแล้ว | ขีดจำกัด |
|---|---|---|---|
| **BrowserStack** (`mcp__BrowserStack__*`) | รายชื่อเครื่องจริง, อัปโหลด APK, เปิดเซสชันบนเครื่องจริง, แตะหน้าจอ, ถ่ายภาพหน้าจอ, ตั้งสถานะ, ปิดเซสชัน | ✅ 13 ธ.ค.: Galaxy S24 Android 14 เปิด NINO ได้ ถ่ายภาพได้ แตะได้ ปิดเซสชันแล้ว | ทุกการเขียนต้องให้ผู้ใช้อนุมัติก่อน ใช้นาทีเครื่องทุกครั้งที่เปิด build ที่อัปโหลดหมดอายุหลัง 30 วัน |
| **GitHub** (`gh api`, เครื่องมือ `mcp__github__*`) | อ่าน PR, สร้าง PR, รวม PR, ดูรันของ workflow, ดู log, เรียก workflow ด้วยมือ | ✅ สร้างและรวม PR #112–#116 ได้, เรียก `android-sim.yml` บนกิ่งได้ | สร้าง PR ผ่าน GraphQL ไม่ได้ (ใช้ REST) ดูรายชื่อ secret ไม่ได้ (403) ดาวน์โหลด artifact ไม่ได้ (proxy บล็อกโฮสต์) |
| **Render** (`mcp__Render__*`) | ดูบริการ, ดู deploy, สั่ง deploy, ดู log | ✅ รายการบริการอ่านได้ | เข้าเว็บ `*.onrender.com` จากเซสชันนี้ไม่ได้ (403) ผู้ใช้ต้องทดสอบจากมือถือเอง |
| **Memory** (`mcp__memory__*`) | อ่านและเขียนความจำเกี่ยวกับผู้ใช้และการตั้งค่า | ✅ | บันทึกเฉพาะที่ผู้ใช้บอก ห้ามบันทึกข้อมูลอ่อนไหว |
| **Claude Docs / Artifact** | สร้างเอกสารและหน้าเว็บที่แชร์ได้ | ✅ เครื่องมือมีอยู่ | ยังไม่ได้ใช้ในงานรีโปนี้ |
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

## 6. สำหรับ AI ที่ออกแบบและเขียนพรอมป์ให้ Claude (เซบาสเตียน)

- **ผู้ปฏิบัติงานคือ AI assistant/agent ที่ได้รับมอบหมายในเซสชันปัจจุบัน** คำว่า assistant, agent, worker หรือ model เป็นบทบาทของ AI ไม่ใช่ผู้มีอำนาจคนละราย; ตรวจเครื่องมือและ runtime จริงในเซสชันก่อนทำงาน และอย่าอนุมานว่ามีหรือไม่มี shell จากชื่อบทบาทหรือเอกสารเก่า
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
| Shared Claude conversation bus | ตรวจ Issue #204, protocol, cursor และ hook consumer | แยก posted/fetched/injected/acknowledged/completed และใช้ evidence แยกสถานะ | โปรโตคอล/validator/ledger primitives ยังไม่พิสูจน์ live Claude session injection; ห้ามอ้างว่าเป็นสมองร่วมแบบเรียลไทม์จน end-to-end hook test ผ่าน |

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
- [ ] สำรวจ tool inventory ปัจจุบัน; แยก available / unavailable / not yet verified
- [ ] อ่านงานค้าง, owner decisions, lane ownership และ PR ที่อาจชนกัน
- [ ] ตรวจ workflow runs/jobs/logs ของ exact head
- [ ] สร้างแผนที่แบ่ง parallel reads, independent review lenses และ serialized writes
- [ ] บันทึก checkpoint สั้นๆ พร้อม evidence, blockers และ next safe action
- [ ] ก่อนปิดงาน ตรวจ diff, tests, CI และรายงานเฉพาะผลที่มีหลักฐาน

ห้ามเก็บ API keys, tokens, credentials, MiM private memory หรือข้อมูลส่วนตัวที่ไม่จำเป็นไว้ใน checkpoint/issue/PR
