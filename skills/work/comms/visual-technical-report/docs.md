# Visual Technical Reporting

## หลักการ
ภาพเป็นเครื่องมืออธิบาย ไม่ใช่เครื่องยืนยันข้อเท็จจริง รายงานที่ส่งให้ creator/maintainer ต้องมี visual companion หนึ่งชิ้นเป็นอย่างน้อย เว้นแต่ช่องทางหรือข้อมูลไม่เอื้อ; ในกรณีนั้นใช้ Mermaid หรือ ASCII diagram และระบุข้อจำกัดตรงๆ

## เลือกชนิดภาพ
| คำถาม | ภาพที่เหมาะ |
|---|---|
| ระบบเชื่อมกันอย่างไร | architecture / component diagram |
| ข้อมูลไหลไปทางไหน | data-flow diagram |
| state หายหรือ reset ที่ใด | lifecycle / state-transition diagram |
| อะไรเปลี่ยนใน PR | before/after diff summary หรือ annotated diff |
| CI ผ่าน/ล้มตรงไหน | check matrix ที่สร้างจาก run จริง |
| UI มีปัญหาตรงไหน | screenshot ที่ปกปิดข้อมูลส่วนตัวและ annotate ตำแหน่ง |
| แนวคิดใหม่หน้าตาเป็นอย่างไร | conceptual illustration ที่ติดป้าย Proposed |

## สัญญาความน่าเชื่อถือ
- ทุก node/edge/label ที่อ้างว่าเป็นของจริงต้องย้อนกลับไปยัง source หรือ observation ได้
- เส้นประ/สี/legend ใช้แยก Proposed, Implemented, Tested, Observed ได้; อย่าใช้สีอย่างเดียว ต้องมี label ด้วย
- ระบุ revision/วันที่และขอบเขตของภาพ
- หากภาพเป็น simplified view ให้บอกสิ่งที่ละไว้
- ไม่อนุมาน runtime integration จากการมีไฟล์, registry entry หรือ unit test เพียงอย่างเดียว
- ภาพผล CI ต้องใช้ exact head SHA และแยก pass/fail/skipped/running/unknown ชัดเจน
- ก่อนเผยแพร่ตรวจ secrets, access tokens, private URLs, user data และข้อมูลบัญชี

## รูปแบบขั้นต่ำของรายงาน
1. สรุปข้อค้นพบหนึ่งย่อหน้า
2. ภาพประกอบพร้อม caption และ revision
3. หลักฐานที่ตรวจย้อนกลับได้ (paths/lines, tests, logs, PR/check links)
4. ความเสี่ยงและ unknowns
5. next action ที่ชัดเจน

## รูปแบบ Mermaid สำรอง
```mermaid
flowchart LR
  A[Input / Event] --> B[Owner / Boundary]
  B --> C[State Transition]
  C --> D[Consumer / Output]
```
ตัวอย่างนี้เป็นแม่แบบ ไม่ใช่แผนผังระบบจริง ต้องแทน node/edge ด้วยข้อมูลที่ตรวจพบก่อนส่ง

## ภาพในบทสนทนากับผู้สร้าง
เมื่อมีรายงานสถานะหรือการอธิบายเชิงเทคนิค ให้แนบภาพ/diagram ที่สัมพันธ์กับประเด็นทุกครั้งที่ระบบรองรับ หากเป็นคำตอบสั้นที่ไม่มีโครงสร้างหรือหลักฐานให้แสดง ให้ใช้ visual summary แบบย่อที่ไม่แต่งข้อมูล หากสร้างภาพไม่ได้ ให้ใช้ diagram text และแจ้งตรงๆ


## SVG source and preview are both first-class outputs
- Prefer `both` when the client can render SVG and the source is useful to the maintainer: show the preview and a separate complete `svg` fenced code block.
- If the client cannot render SVG, use the complete SVG source in a fenced `svg` code block as the functional fallback; do not mislabel source as a rendered image.
- Keep a single validated model as the source for both outputs. Never hand-maintain separate preview and source versions.
- Validate XML escaping, allowed URL schemes, explicit status labels, and evidence references before display.
- Distinguish source generated, preview rendered, and file saved; each requires its own confirmation.
- See [Flexible SVG Status Reporting](../../../../docs/FLEXIBLE_SVG_STATUS_REPORTING.md) and `../../../../house/status-dashboard-svg.js`.
