# NINO RepoScout — ผลตรวจสอบ Phase A (2026-12-20)

สถานะ: ตรวจสอบแบบอ่านอย่างเดียวจาก branch ของ PR #198; ยังไม่ใช่การ refactor runtime
ขอบเขต: Terminal Agent, GitHub Agent tool registry, read-only boundary และ Code Explorer discovery

## สรุปผล

**มี shared implementation อยู่แล้วและมี consumer อย่างน้อยสองสาย**: Terminal Agent และ Code-mode Orchestrator เรียก `window.ninoGH` ที่ export จาก `github-agent.js` ผ่าน registry ภายใน `T`. Code-mode Orchestrator มี adapter เพิ่มสำหรับ `gh_pull`, `gh_push`, `gh_mkdir` และการจัด branch ให้ `gh_commit`.

ดังนั้น Phase B ไม่ควรเริ่มด้วยการสร้าง Shared Tool Engine ใหม่จากศูนย์ งานที่เหมาะสมคือกำหนด capability contract รอบ facade เดิมและรักษา adapter ของแต่ละ consumer ให้ชัดเจน

ยังไม่พบไฟล์หรือ module ที่ระบุชัดว่าเป็น NINO Code Explorer ใน repository tree ที่ตรวจรอบนี้ จึงต้องแยก Code Explorer (planned user-facing read-only surface) ออกจาก Code-mode Orchestrator (existing code-editing consumer) อย่างชัดเจน

## หลักฐานจากโค้ด

| ส่วน | ตำแหน่ง | สิ่งที่ยืนยันได้ |
|---|---|---|
| GH directive parser | `js/term.js`, `agentParse()` | แยก GH directive ออกจากข้อความและตรวจ JSON object |
| Terminal Agent connection | `js/term.js`, `agentTurn()` | ใช้ `window.ninoGH`, ตรวจ configured state และเรียก `GH.run(call.name, call.args)` |
| Terminal read-only allowlist | `js/term.js`, `ghReadOnly` | อนุญาต `gh_tree`, `gh_outline`, `gh_read`, `gh_grep`, `gh_history`, `gh_multi_read`, `gh_read_func`, `gh_diagnose` |
| Shared registry | `github-agent.js`, `var T = {}` และ `T.gh_*` | Tool implementations ถูกลงทะเบียนใน object กลาง |
| Public facade | `github-agent.js`, `window.ninoGH` export | เผย `run`, `configured`, `ensureTree`, `readText`, `stagedList`, `isProtected`, และ metadata ของ tools |
| Browser integration | `tools/test/term-agent-github.test.js` | ตรวจการอ่าน GH, ส่งผลกลับ Gemini, continuation, branch cache invalidation, 404, redaction และ Native Vault transport |

บรรทัดอ้างอิงต้องยืนยันใหม่หลังมีการเปลี่ยนโค้ด; ช่วงที่ตรวจในรอบนี้คือ `js/term.js` ประมาณ 520–630 และ `github-agent.js` ประมาณ 390–510 กับส่วน export ท้ายไฟล์

## Tool-to-consumer matrix

| Tool / boundary | Implementation | Terminal Agent | Code-mode Orchestrator | Code Explorer |
|---|---|---:|---:|
| `gh_tree` | `github-agent.js` registry `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_outline` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_read` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_grep` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_history` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_multi_read` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_read_func` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_diagnose` | `T` | Read-only allowlist | ใช้ผ่าน `ninoGH`/prompt toolset | ยังไม่พบ consumer |
| `gh_edit/create/delete/move/commit/restore/pr` | `T` | ถูกปฏิเสธโดย Terminal allowlist | Code-mode มีเส้นทาง orchestration/approval แยก ต้องตรวจ gate ราย tool | ต้องไม่เปิดใน Code Explorer |

หมายเหตุ: registry ภายในมี tools มากกว่า allowlist ของ Terminal Agent; การมี tool ใน registry ไม่ได้แปลว่า consumer ทุกตัวได้รับสิทธิ์เรียก

## สิ่งที่มีอยู่แล้วและควรรักษา

- Terminal Agent จำกัด GH directives ต่อคำตอบ และจำกัดรอบการเรียกเครื่องมือ
- GH + RUN ในคำตอบเดียวกันถูกแยก/ปฏิเสธเพื่อไม่ให้ Shell แทนการอ่าน Repository
- ผลที่ถูกตัดทอนหรืออ่านต่อได้มี control markers เพื่อป้องกันการสรุปว่าอ่านครบ
- GH result ผ่าน credential redaction ก่อนแสดงและส่งกลับให้ Gemini
- `github-agent.js` มี repo/branch scope checks และ stale-result checks ในเส้นทาง tree/read
- Test suite มี coverage สำหรับ GET-only repository inspection, continuation, branch cache invalidation, 404, secret redaction และ Native Vault path

## ช่องว่างที่ตรวจพบ

1. **ไม่มี capability profile กลางที่เปิดเผยชัดเจน**: Terminal Agent มี allowlist ของตัวเอง ขณะที่ registry `T` เป็น tool inventory รวม ควรสร้าง profile helper แบบ deny-by-default โดยไม่เปลี่ยน behavior ในรอบแรก
2. **Code Explorer ยังไม่พบ consumer**: ต้องค้น entry point/UI/feature flag ให้ชัดก่อนเชื่อม อย่าสร้าง UI ซ้ำหรือสมมติว่ามีอยู่แล้ว
3. **Read-only profile ไม่ตรงกับคำอธิบายในแผนทั้งหมด**: Terminal Agent ยังไม่อนุญาต `gh_diff` และ `gh_status`; ให้คง behavior นี้ไว้จนกว่าจะตรวจความหมายและเพิ่ม tests
4. **Regex guard**: `gh_grep` สร้าง RegExp จาก pattern ใน implementation ที่ตรวจ แต่ยังต้องยืนยัน guard ความซับซ้อนจาก PR #177 หรือ main ก่อนเปิดรับ pattern ที่ไม่เชื่อถือ ห้ามสมมติว่า guard พร้อมแล้ว
5. **Code-mode policy boundary**: Code-mode มี write-capable orchestration path และ adapter เฉพาะตัว จึงต้องตรวจ confirmation/commit gates แยกจาก Terminal Agent ก่อนสร้าง common profile
6. **Audit evidence**: ควรเพิ่ม contract tests สำหรับ capability profiles และ shared facade ก่อน refactor/เพิ่ม consumer

## ข้อเสนอการทำงานต่อ

### Phase A2 — ปิดการค้นหา consumer
- ตรวจ `index.html`, `chat.html`, `js/code-fast.js`, `js/orchestrator-tools.js`, และ UI ที่เกี่ยวกับสำรวจไฟล์
- แยก Code-mode Orchestrator ที่มีอยู่แล้วออกจาก Code Explorer ที่ยังไม่พบ consumer
- บันทึก caller ทั้งหมดของ `window.ninoGH.run`, `readText`, `stageText` และ `dispatchGH`

### Phase B — Shared capability contract (ไม่สร้าง engine ซ้ำ)
- เพิ่ม helper ที่รับ tool name + profile แล้วตรวจ allowlist ก่อนเรียก `ninoGH.run`
- Terminal Agent ยังคง profile เดิมแบบ exact allowlist
- Code Explorer เริ่มด้วย read-only profile เท่านั้น
- Write tools ยังคงต้องผ่าน Code Workshop/confirmation ที่มีอยู่ ไม่ผูกเข้ากับ read-only consumer
- เพิ่ม tests ว่า consumer ทั้งสองเรียก facade เดียวกัน และ profile หนึ่งไม่สามารถเรียก write tool ได้

### Phase C — Security
- ตรวจ PR #177 regex guard และ rebase/merge เฉพาะเมื่อ tests ผ่าน
- คง output truncation, secret redaction, repo/ref scope และ stale response checks
- เพิ่ม test สำหรับ profile bypass, unknown tool, repo/branch mismatch และ stale result

## สถานะทดสอบ

- CI run ที่ตรวจพบสำหรับ PR #198 ก่อนการแก้ไขล่าสุด: Terminal Agent browser integration ล้มที่ Static Gate; งาน browser tests หลังจากนั้นถูก skip
- ปัญหาที่ log รายงาน: ขาด file role ของ `docs/MULTI_BRAIN_STREAMING_PROTOCOL.md`, คำอธิบายสกิลว่าง, สารบัญเกิน 6200 ตัวอักษร
- PR branch ได้รับการแก้ไข file role, skill trigger/summary, manifest และย่อคำอธิบายสกิลเดิมแล้ว
- หลังการแก้ไขยังไม่มี workflow run/status ใหม่ที่ยืนยัน exact latest head; จึงยังห้ามระบุว่า CI ผ่าน
- `NOW.md`, `home.json`, และ `ai/manifest.json` เป็น generated artifacts; ต้องรัน generator ใน Terminal/CI ก่อน merge ไม่แก้มือ
- ไม่มีการแก้ runtime และไม่มีการทดสอบบนอุปกรณ์จริงในงาน audit นี้

## Decision

**Reuse existing `window.ninoGH` facade and `T` registry. Do not create a second GitHub tool engine.** Terminal Agent and Code-mode Orchestrator are existing consumers; Code Explorer is not yet located.
เริ่มจาก capability profiles + tests และค้น consumer ของ Code Explorer ให้ครบก่อนเปลี่ยน runtime
