# บ้านของ Claude

> กติกาส่งงานและวงจร PR: [GitHub Workflow Delivery Policy](../docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md) — ใช้การตรวจของทีมร่วมกับ GitHub Actions ตาม Head SHA; ไม่รอ Independent Review ที่ไม่ได้บังคับ; PR ต้องไม่ Draft และต้องปิดวงจรหลัง Merge

หน้าจอและการแจ้งเตือนที่ให้ผู้ใช้เห็นสถานะงาน และจัดการคิวงานที่ส่งให้ Claude
ไม่ใช่ระบบป้องกันหรือหยุด Claude: ทุกอย่างเป็นการอ่านอย่างเดียว

## ไฟล์
- `rules.js` กฎแจ้งเตือนเป็นฟังก์ชันบริสุทธิ์ ค่าเกณฑ์อยู่ที่ THRESHOLDS ที่เดียว
- `build.js` รวบรวมสถานะจริงจาก git, GitHub (REST), `inbox.md` และบันทึกการใช้โทเค็นของเซสชัน
- `inbox.md` คิวงานจากผู้ใช้ให้ Claude
- `coordinator.js` รวม snapshot Agent/Task และตรวจ dependency/health แบบอ่านอย่างเดียว ไม่มีการ dispatch งาน
- `coordination-model.js` สัญญาตรวจ agent/task/lease และการเปลี่ยนสถานะ (pure validation; ยังไม่ dispatch งาน)\n- `ARCHITECTURE.md` สถาปัตยกรรม House แบบแยก control, coordination, execution และ evidence planes พร้อม agent registry, task graph, leases, capability policy, context bridge, observability และ roadmap (ข้อเสนอ ยังไม่ใช่ runtime ที่ deploy แล้ว)\n- `CONVERSATION_BUS.md` โปรโตคอลออกแบบสำหรับกระทู้ร่วม, checkpoint และการเชื่อม Claude Code Hooks (ยังไม่ใช่ consumer ที่ติดตั้งจริง)
- `conversation-bus.js` ตัวตรวจสอบซองข้อความแบบ pure function และ deduplication; ยังไม่เชื่อมต่อเครือข่ายหรือ Session
- `conversation-bus.js` มีตัวตรวจ cursor/checkpoint และฟังก์ชันอ่านหลัง cursor แบบ pure; ยังไม่บันทึกสถานะหรือเชื่อม Session
- `delivery-store.js` มี local append-only ledger พร้อม hash chain, exclusive writer lock, fsync และ fail-closed recovery; ยังไม่เชื่อมกับ House runtime หรือ Claude Session
- `conversation-bus.js` ตรวจ lifecycle `posted → fetched → injected → acknowledged → completed` พร้อมหลักฐาน; ยังไม่บันทึก ledger จริง
- `CAPABILITIES-LOCKED.md` ต้นฉบับความสามารถที่ล็อกไว้ตามนโยบาย ห้าม AI แก้ไข
- `CAPABILITIES.md` สำเนาใช้งานที่แก้ไข/พัฒนาต่อได้; ต้องอ่านคู่กับฉบับล็อก
- `CHATGPT_CONTINUITY_LOG.md` หน่วยความจำโครงการข้ามเซสชันแบบ append-only: บันทึกเหตุผล ความผิดพลาด หลักฐาน และจุดเริ่มทำงานต่อ; ไม่ใช่สถานะ GitHub สดและห้ามเก็บข้อมูลส่วนตัว/ความลับ
- ก่อนแก้สำเนา ให้เทียบข้อเท็จจริง/ข้อจำกัดกับฉบับล็อก และห้ามเขียนย้อนทับต้นฉบับ
- CAPABILITIES.md หัวข้อ 7 สัญญาเริ่มเซสชันใหม่และวิธีตรวจความสามารถจริงของ AI แต่ละ runtime
- `DEVICE-CHECK.md` ขั้นตอนตรวจบิลด์ NINO บนเครื่องจริงใน BrowserStack ตั้งแต่อัปโหลดจนรายงาน
- `state.json` ภาพรวมที่แท็บ "บ้าน" ในคอนโซลอ่าน เขียนด้วยคำสั่งเท่านั้น
- `test.js` เทสต์กฎ การอ่านคิว การอ่านบริบท การประกอบสถานะ, envelope validator และชุดทดสอบ Clone Thinking/Council ทั้ง persona, adapters และ repository checkpoint (ไม่ต้องใช้เครือข่าย)

## แหล่งข้อมูล (ใช้ทุกช่องที่ทำได้ในที่นั้น)
1. git ในเครื่อง: สาขา, ahead, วันที่ commit, HANDOFF.md, เลข PR จากชื่อ commit "(#N)"
2. `git ls-remote`: สาขามีบนรีโมตหรือไม่ และเลข PR ทั้งหมดจาก refs/pull/<N>/head (โปรโตคอล git ไม่ใช่ API)
3. gh CLI GraphQL: `gh pr list`, `gh run list` (ใช้ได้ในเซสชันที่อนุญาต)
4. gh CLI REST: `gh api` (ใช้เมื่อข้อ 3 ใช้ไม่ได้)
5. ตัวเชื่อม GitHub ของ Claude: `connector.json` ที่ Claude เขียนตอน `--write` ใช้เมื่อ 3 และ 4 ใช้ไม่ได้ มีเวลาที่ป้อนกำกับ และแท็บจะเตือนเมื่อเก่าเกินหนึ่งวัน

ลำดับความสำคัญ: GraphQL > REST > connector.json > ไม่มี ค่า `NINO_HOUSE_OFFLINE=1` ข้าม gh ทั้งหมดเพื่อทดสอบทางสำรอง

## คำสั่ง
- `node house/build.js` สรุปในเครื่อง
- `node house/build.js --write` เขียน `state.json` แล้วค่อย commit เอง
- `node house/build.js --ci` โหมด CI ใช้ GitHub อย่างเดียว พิมพ์ markdown ให้คอมเมนต์ PR

## กฎแจ้งเตือน
| รหัส | ความรุนแรง | เมื่อไร |
|---|---|---|
| ci-red | สูง | workflow ล่าสุดของ main ที่รันจาก push ล้ม |
| ci-running | ข้อมูล | workflow ล่าสุดของ main ที่รันจาก push ยังอยู่ในคิวหรือกำลังทำงาน |
| pr-stale | กลาง | PR ไม่มีการอัปเดตเกิน 3 วัน (ใช้ updatedAt; ถ้าไม่มีจึงใช้ createdAt) |
| unpushed | กลาง | สาขาในเครื่องไม่มี upstream หรือมี commit ยังไม่ push (เฉพาะในเครื่อง) |
| context-high | กลาง | บริบทล่าสุดของเซสชันเกิน 400k โทเค็น (ค่าประมาณจาก transcript) |
| handoff-stale | ต่ำ | HANDOFF.md เก่ากว่า commit ล่าสุดเกิน 3 วัน |
| inbox-open | ข้อมูล | มีคิวจากคุณที่ยังไม่ทำ |
| gh-unavailable | ข้อมูล | อ่าน GitHub ไม่ได้ จึงไม่ตัดสินเรื่อง CI และ PR |

## ข้อจำกัด
- `state.json` เป็นภาพ ณ เวลาที่เขียน แท็บจะบอกอายุของภาพและเตือนเมื่อเก่าเกินหนึ่งวัน
- บริบทเป็นค่าประมาณจากบันทึกการใช้โทเค็นของ Claude Code บนเครื่องที่รัน ไม่ใช่ค่าที่ harness ส่งตรงมา
- บนเครื่องที่ไม่มีบันทึกเซสชัน ช่องบริบทจะว่าง

## Shared conversation bus (protocol stage)

The conversation bus is currently a protocol and validation foundation, not a live delivery service.

- Issue #204 is the durable shared discussion thread.
- `conversation-bus.js` validates version-1 envelopes, bounds content/evidence, rejects unknown fields, parses JSON safely, and deduplicates by `message_id`.
- `CONVERSATION_BUS.md` defines independent consumer cursors, checkpoint/resume, lifecycle states, Claude Code hook integration, privacy, and acceptance gates.
- GitHub post success means only `posted`; it does not mean a Claude session fetched or injected the message.
- No daemon, timer, polling loop, session hook installation, or privileged action is added by this stage.
- Run `node house/test.js` for offline regression tests.

A future Claude-side consumer must use supported Claude Code hooks and prove receipt in a real session before the House reports `injected`. Transport/auth/schema failures must be reported as unknown/error, never as an empty inbox.