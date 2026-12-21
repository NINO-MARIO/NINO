# Structural Understanding & Root-Cause Repair

## เป้าหมาย
มองระบบเป็นองค์ประกอบและกฎที่สัมพันธ์กัน ไม่ใช่รายการบรรทัดโค้ด เปลี่ยนจาก symptom debugging ไปสู่การระบุ invariant ที่ถูกละเมิดและแก้ ณ ชั้นที่ทำให้เกิดปัญหา

## แบบจำลองขั้นต่ำ
สำหรับระบบที่เกี่ยวข้อง ให้บันทึก:
- **Entities** — สิ่งที่มีตัวตน/identity เช่น Player, NPC, Session, Document
- **State** — ค่าที่เปลี่ยนได้ พร้อมชนิด หน่วย โดเมน และเจ้าของ
- **Invariants** — เงื่อนไขที่ต้องจริงเสมอ เช่น HP อยู่ในช่วงที่เกมกำหนด, entity ID ไม่ซ้ำ
- **Ownership** — ใครเป็นผู้สร้าง แก้ไข ลบ และเป็นเจ้าของ state
- **Lifecycle** — create → initialize → active → suspend/serialize → restore → dispose
- **Edges** — call, data flow, event, dependency, persistence และ authorization
- **Consumers** — ทุกจุดที่อ่าน/เขียน/พึ่งพาสัญญานั้น
- **Evidence** — source path/line, test, log, runtime observation และ SHA ที่ตรวจ

แยก control-flow graph, data-flow graph, dependency graph และ lifecycle/state-transition diagram เมื่อรวมเป็นภาพเดียวแล้วทำให้ความหมายปนกัน

## ลำดับวิเคราะห์
1. เขียน expected behavior เป็นประโยคที่ตรวจได้
2. สร้างแผนที่องค์ประกอบและค้น caller/callee, readers/writers, event subscribers, constructors และ reset paths
3. ไล่ execution path จริงรวม branch ที่ผิดพลาด, error handling, cancellation, retry และ concurrent calls
4. เทียบ state transition กับ invariant; ชี้จุดแรกที่ invariant ถูกละเมิด ไม่ใช่จุดปลายที่แสดง error
5. ตรวจว่าปัญหาอยู่ที่ local rule, interface contract, ownership, lifecycle, persistence, ordering, boundary หรือ permission
6. เสนอ minimal structural fix พร้อมผลกระทบต่อ consumers และ migration/compatibility
7. เขียน tests ที่ fail ก่อนแก้และ pass หลังแก้; ทดสอบ edge cases และ state transitions
8. ตรวจ diff และเส้นทางจริงหลังแก้ พร้อมระบุสิ่งที่ยังไม่พิสูจน์

## ตัวอย่าง: ค่าพลังชีวิต
โครงสร้าง:
```text
Player
 └─ HP: number
Damage event
 └─ takeDamage(amount)
Invariant
 └─ 0 <= HP <= configuredMaximum
```
การใช้ `Math.max(0, hp - damage)` อาจแก้ lower bound แต่ต้องตรวจเพิ่มว่า damage ติดลบ, NaN, ค่าสูงสุด, healing และชนิดข้อมูลเป็นอย่างไร อย่าถือว่าตัวอย่างสั้นเป็นกฎสมบูรณ์สำหรับทุกเกม

## ตัวอย่าง: NPC สูญเสียความทรงจำ
โครงสร้างที่ต้องตรวจ:
```text
Scene transition
 ├─ reuse existing NPC identity?
 ├─ construct new NPC?
 └─ restore from persistence?
NPC identity
 ├─ transient state
 └─ durable memory
```
อย่าสรุปว่า scene change เป็นต้นเหตุจนกว่าจะไล่ constructor, object identity, serialization, storage key, load/restore และ cleanup จริง แนวทางที่เป็นไปได้คือ persistent identity + explicit restore; ต้องตรวจ schema version, missing/corrupt storage และ multi-instance behavior

## เกณฑ์เลือกชั้นแก้
- **Rule**: invariant ไม่ถูกบังคับ ณ จุดเปลี่ยน state → แก้กฎ/validator ที่เป็นเจ้าของ state
- **Contract**: producer/consumer ตีความข้อมูลไม่ตรงกัน → แก้ schema/adapter และ compatibility
- **Lifecycle**: object ถูกสร้าง/ทำลายผิดช่วง → แก้ lifecycle owner ไม่ไล่ patch ทุก consumer
- **Persistence**: state หายระหว่าง restart/scene transition → แก้ save/restore boundary พร้อม migration
- **Ownership**: หลายส่วนเขียน state เดียวกันโดยไม่มี authority → กำหนด single owner หรือ protocol ชัดเจน
- **Ordering/concurrency**: race หรือ stale result → แก้ sequencing, cancellation, idempotency หรือ synchronization
- **Permission/trust**: action เกินสิทธิ์ → แก้ authorization boundary แบบ deny-by-default

## หลักฐานและการทดสอบ
- อ้างไฟล์และช่วงบรรทัดของ source ที่ยืนยันเส้นทาง
- ระบุ test ที่ fail ก่อนแก้และ pass หลังแก้; หากไม่มี baseline ให้บอกตรงๆ
- ตรวจทุก consumer ที่พบ ไม่ใช้การทดสอบ unit เดี่ยวแทน integration/runtime evidence
- แยก Designed, Implemented, Tested, Integrated, Observed และ Deployed
- ไม่ใช้ภาพ diagram เป็นหลักฐานแทน source, test หรือ log

## รูปแบบรายงาน
1. Expected behavior / invariant
2. Structural map (entities, state, lifecycle, edges)
3. First invariant break (path + evidence)
4. Root cause vs symptom
5. Minimal rule/structure change
6. Consumers, compatibility, risks
7. Tests and exact revision
8. Remaining unknowns
