# Trusted Tool Gate — Audit and Integration Requirements

สถานะเอกสาร: read-only architecture audit  
ฐานที่ตรวจ: `main` ณ `3e5f727b3d2eda3114e9a8fd651f25c4791300f4`  
ข้อจำกัด: เอกสารนี้ไม่เปลี่ยน Agent, Dispatcher, NativeBridge, prompt, หรือพฤติกรรมการทำงานใด ๆ

## 1. ข้อสรุป

NINO มีการป้องกันหลายชั้นที่ทำงานจริง แต่ยังไม่มี Trusted Tool Gate กลางที่อนุมัติและบังคับใช้สิทธิ์กับเครื่องมือทุกชนิด

- Native Consent เป็นกลไกยืนยันจาก Android จริง แต่เส้นทางที่ตรวจพบผูกกับ Terminal เป็นหลัก
- Tool Brain เป็นตัวจำแนกความเสี่ยงแบบ `proposal-only`; `executionAuthority` เป็น `false` และไม่มีสิทธิ์ dispatch
- เครื่องมือบางชุดเข้าผ่าน `window.dispatchTool` wrappers หลายชั้น ขณะที่ Roleplay เรียก GitHub tools ผ่าน `dispatchGH` โดยตรง
- การตรวจ source origin และ main frame ป้องกันข้อความจาก origin อื่น แต่ไม่ได้แยกความน่าเชื่อถือระหว่างสคริปต์ต่าง ๆ ภายในหน้าเดียวกัน
- ดังนั้นห้ามอ้างว่า Tool Brain หรือ JavaScript approval dialog เป็น trusted execution gate

## 2. หลักฐานที่ตรวจพบ

### 2.1 Native bridge และ consent

ไฟล์:
- `android/app/src/main/java/app/nino/NativeBridge.kt`
- `android/app/src/main/java/app/nino/Consent.kt`
- `android/app/src/main/java/app/nino/MainActivity.kt`
- `js/native-bridge.js`

สิ่งที่ยืนยันได้:

1. `NativeBridge.onPostMessage` ปฏิเสธข้อความที่ไม่ใช่ main frame หรือไม่ได้มาจาก `MainActivity.ORIGIN`.
2. `MainActivity` ลงทะเบียน Web Message Listener ด้วย origin ที่กำหนดไว้ ไม่ได้เปิดรับทุก origin.
3. `Consent.ask` แสดง native dialog, มีผลลัพธ์ DENY / ONCE / SESSION และ timeout แล้วปฏิเสธโดยปริยาย.
4. `term.open` ขอ Native Consent ก่อนเปิด shell และเก็บสถานะ `termGranted`.
5. `term.exec` ตรวจนโยบายคำสั่งและขอ Native Consent หาก `execAlways` ยังไม่ถูกเปิด; ผู้ใช้เลือก SESSION ได้.
6. `term.write` เขียนเข้า shell session ที่เปิดอยู่โดยไม่มี consent dialog แยกในแต่ละครั้ง แต่การเปิด session ต้องผ่าน `term.open` ก่อน และจากเส้นทาง AI ที่ตรวจในรอบนี้ยังไม่พบ tool handler ที่เรียก `term.write` โดยตรง จึงห้ามสรุปว่า AI ใช้ช่องนี้ข้ามการอนุมัติได้.
7. `js/native-bridge.js` เปิด `window.ninoNative.call(op, params)` ให้หน้าแอปเรียก native operations ได้ แต่ไม่พบ operation กลางสำหรับอนุมัติ tool intent แบบผูกกับชื่อเครื่องมือและ arguments.

ข้อจำกัด: origin/main-frame เป็น trust boundary ระดับหน้า WebView ไม่ใช่การรับรองว่า JavaScript caller แต่ละตัวภายในหน้าเดียวกันเชื่อถือได้

### 2.2 Tool dispatch และเส้นทางที่ไม่รวมศูนย์

ไฟล์:
- `js/orchestrator-tools.js`
- `js/orchestrator-core.js`
- `js/modes-session.js`
- `js/code-fast.js`
- `js/nino-sys.js`
- `js/knowledge-tools.js`
- `js/delegate.js`
- `js/research.js`
- `js/connector.js`
- `js/web-search.js`
- `js/lib-health.js`
- `js/prompt-cache.js`

สิ่งที่ยืนยันได้:

- `dispatchTool` เป็น base dispatcher แต่มี wrapper เพิ่มเติมหลายโมดูลเพื่อเพิ่มเครื่องมือเฉพาะทาง.
- `multi` ใน code-fast เรียก `dispatchTool` ซ้ำได้สูงสุด 8 คำสั่ง จึงเป็น orchestration surface ที่ต้องถูกตรวจทั้งคำสั่งแม่และคำสั่งลูก.
- `switch_mode` เริ่มวงจร Roleplay อัตโนมัติ.
- `runRpToolCall` เลือกเรียก `dispatchGH` โดยตรงสำหรับชื่อ `gh_*`; เครื่องมืออื่นจึงค่อยเรียก `dispatchTool`.
- `RP_GH_TOOLS` อนุญาตทั้งการอ่านและการเขียน GitHub ใน Roleplay.
- `gh_commit` มีการเรียก `askUser` ในเงื่อนไขไฟล์ protected หรือ diff ขนาดใหญ่ แต่ไม่ใช่การยืนยัน Native Consent กลางสำหรับทุก commit; การเปลี่ยนแปลงทั่วไปไม่ได้ผ่าน prompt เดียวกันนี้.
- การ stage ผ่าน GH tools ไม่เท่ากับการ commit แต่ก็เป็น state mutation ที่ Tool Brain ควรจัดระดับความเสี่ยงไว้.

ข้อสรุป: การครอบ `dispatchTool` เพียงจุดเดียวไม่พอ เพราะยังมี direct GH route และ nested dispatch ที่ต้องรวมเข้ากับนโยบายเดียวกัน

### 2.3 Tool Brain

ไฟล์:
- `mim/engine/67-tool-brain.js`
- `mim/tests/tool-brain-test.js`

Tool Brain ปัจจุบันเป็น risk classifier แบบ proposal-only:
- ไม่มี execution method
- ไม่มีสิทธิ์เรียก dispatcher
- ไม่รับรอง caller-provided `approved`, `approval`, หรือ `consent`
- unknown tools ถูกจัดเป็น unsupported / T3
- `trustedGateRequired` เป็นข้อมูลนโยบาย ไม่ใช่หลักฐานว่า gate ถูกเรียกจริง

PR #242 เพิ่มการครอบคลุม inventory ของ Common tools และ dispatcher extensions แล้ว แต่ยังไม่เปลี่ยน execution flow.

### 2.4 Prompt/allowlist ที่ไม่ตรงกับ dispatcher

พบชื่อ `list_files`, `read_file`, `find_text`, `list_functions` ใน Roleplay allowlist และคำอธิบายเครื่องมือ แต่ไม่พบ handler ของชื่อเหล่านี้ใน dispatcher chain ที่ตรวจไว้. ชื่อเหล่านี้จึงอาจผ่านการตรวจ allowlist แล้วไปจบที่ `unknown tool`.

รายการนี้เป็น availability/contract mismatch ที่ยังไม่ได้แก้ เพราะการแก้ต้องเปลี่ยนเส้นทางเครื่องมือเดิมหรือเพิ่ม wiring ในแอป.

## 3. สิ่งที่ห้ามใช้แทน Trusted Tool Gate

- ห้ามเชื่อ `approved: true`, `confirm: true`, `consent: true` ที่มาจาก model/tool arguments.
- ห้ามถือว่า Tool Brain classification เท่ากับการอนุมัติ.
- ห้ามถือว่า JavaScript `confirm()` หรือปุ่มยืนยันในหน้าเว็บเป็น native-host authorization.
- ห้ามใช้ `term.exec` หรือคำสั่ง shell ที่ไม่มีผลข้างเคียงเป็นช่องทางขออนุมัติทั่วไป.
- ห้ามสร้าง gate ที่ครอบเฉพาะ base `dispatchTool` แต่ปล่อย direct GH, Roleplay, `multi`, หรือ native operations หลุดออกไป.

## 4. ข้อกำหนดขั้นต่ำของ Gate จริง

Gate ที่จะเรียกว่า trusted ได้ ต้องมีคุณสมบัติครบ:

1. **Single enforcement boundary** — ทุก execution path รวมถึง wrappers, Roleplay direct routes, `multi`, GH operations และ native operations ต้องผ่าน gate เดียวกัน.
2. **Host-issued approval** — Android host เป็นผู้แสดง native consent และเป็นผู้สร้าง authorization capability; JavaScript/model ไม่สามารถ mint เองได้.
3. **Exact binding** — สิทธิ์ผูกกับ tool name, canonical arguments, repository/branch หรือ resource scope, session และ request ID.
4. **One-time + expiry** — capability ใช้ครั้งเดียว มีอายุสั้น ป้องกัน replay และปฏิเสธเมื่อข้อมูลใดเปลี่ยนหลังอนุมัติ.
5. **Fail closed** — timeout, missing host, unknown tool, malformed arguments, stale branch/revision, หรือ verification error ต้องปฏิเสธ.
6. **No boolean trust** — caller-supplied approval fields เป็นข้อมูลประกอบเท่านั้น ไม่เปลี่ยนการตัดสิน.
7. **Explicit scope** — ONCE เป็นค่าเริ่มต้น; SESSION ต้องแยก scope ตามเครื่องมือ/ความเสี่ยงและแสดงให้ผู้ใช้เข้าใจ ไม่ใช้ session grant กว้างเกินจำเป็น.
8. **Auditable** — บันทึก action ID, tool, scope, argument digest, decision, approval mode, expiry, execution result และ cancellation โดยไม่บันทึก secrets.
9. **Coverage tests** — inventory test ต้องพิสูจน์ว่าทุก tool ที่ประกาศ/dispatch มี descriptor และทุก execution path เรียก gate ก่อน side effect.

## 5. ข้อจำกัดการพัฒนาปัจจุบัน

การเพิ่ม host-issued capability จริงต้องมีการเชื่อมต่อระหว่าง Android host กับทุก dispatcher route. อย่างน้อยต้องพิจารณา `MainActivity.kt`, `NativeBridge.kt`, `js/native-bridge.js`, base dispatcher, Roleplay direct GH route และ wrapper dispatchers.

ภายใต้ข้อกำหนดปัจจุบันที่ห้ามแก้ไขส่วนทำงานเดิมและ Agents ฉันจะไม่แทรก gate แบบ JavaScript-only หรือสร้าง native class ที่ไม่ได้เชื่อมต่อจริง เพราะทั้งสองแบบจะทำให้เข้าใจผิดว่าได้รับการป้องกันแล้ว.

**สถานะที่ถูกต้องในตอนนี้:** Tool Brain มี catalog ครอบคลุมมากขึ้น แต่ Trusted Tool Gate กลางยังไม่มี. การทำต่อในระดับ execution ต้องมีการอนุญาตอย่างชัดเจนให้เพิ่ม integration แบบ additive ในจุดเชื่อมต่อ host/dispatcher ที่มีอยู่ โดยต้องรักษาพฤติกรรมเดิมและผ่านการทดสอบ regression.

## Implementation checkpoint: Native Trusted Tool Gateway

Candidate implementation is being developed on PR #559 (draft; not merged).

- NativeBridge API 11 exposes host-issued `tool.authorize`, `tool.consume`, and `tool.revoke` operations.
- Native policy mirrors all 68 Tool Brain descriptors and is checked for name, tier, category, approval, mutation, and network parity in the JS contract suite.
- T2/T3 approvals use Android `Consent.ask` with one-time approval only; no JavaScript confirmation is accepted as authority.
- A grant binds the tool name, request ID, canonical argument digest, bridge session, and 30-second expiry. Consumption removes the grant before validating, so invalid attempts cannot replay it.
- The final runtime wrapper is loaded after Code Mode, native-tool, and Knowledge Tools wrappers. It gates `dispatchTool` and `ninoGH.run`, including the Roleplay direct GitHub path.
- Newly catalogued tools absent from the native low-risk mirror default to native T3 with approval required; this avoids an APK rebuild for every new tool while never granting new tools silent low-risk access.
- Terminal `term.exec` remains a special atomic native execution boundary: NativeBridge displays the exact command and requires one-time consent for each execution; the previous session-wide `execAlways` bypass is no longer honored.
- The final runtime also wraps direct `ninoSys.dispatch` and `ninoKnowledgeTools.handleAsync`, while their dispatcher wrappers fail closed if the runtime gateway did not install.
- Kotlin and JavaScript tests are added. This audit remains open until exact-head CI, native unit tests, and path-coverage tests pass; no merge or runtime-success claim is made yet.
