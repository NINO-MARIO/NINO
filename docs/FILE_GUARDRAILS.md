# NINO File Guardrails

สถานะ: นโยบายแบบอ่านอย่างเดียวและตัวตรวจสอบเบื้องต้น

## เป้าหมาย

ทำให้ข้อควรระวังเรื่องไฟล์เป็นกติกาที่อ่านได้จากไฟล์เดียว ลดการพึ่งพาคำสั่งเตือนซ้ำจากเจ้าของ และป้องกันการแก้ไฟล์ที่ดีอยู่แล้วโดยไม่จำเป็น นโยบายนี้เป็นชั้นตรวจสอบเสริม ไม่แทนที่ระบบอนุมัติเดิมใน `github-agent.js`.

## ระดับไฟล์

1. **protected** — `android/signing/` ต้องผ่าน owner-confirmation gate เดิมเสมอ นโยบายนี้ไม่สามารถอนุมัติแทนเจ้าของได้
2. **immutable** — `house/CAPABILITIES-LOCKED.md` ห้าม AI แก้ ลบ ย้าย หรือสร้างทับ
3. **critical** — สคริปต์สิทธิ์ เครื่องมือตรวจ และแกน House ต้องแก้เฉพาะจุด พร้อม regression tests และหลักฐานทบทวน diff บน exact commit; independent human/AI review เป็นข้อมูลประกอบ ไม่ใช่ merge gate บังคับ
4. **generated** — สร้างใหม่จาก generator หลัง source changes ลงตัว ห้ามแก้ด้วยมือ
5. **unknown** — หยุดตรวจ ownership, consumers และ dependencies ก่อนแก้

## คำสั่ง

- ตรวจนโยบายและความสอดคล้องกับ PROT เดิม: `node tools/file-guardrails-check.js --audit`
- ตรวจไฟล์ที่เปลี่ยนจากฐานที่ระบุ: `node tools/file-guardrails-check.js --base origin/main`
- ทดสอบตัวจัดประเภทแบบไม่ใช้เครือข่าย: `node tools/file-guardrails-check.js --self-test`

ผลลัพธ์เป็นเพียงการจัดประเภทและเตือน ไม่ได้ยืนยันสิทธิ์ ไม่ได้สร้าง approval และไม่ทำการแก้ไฟล์ให้อัตโนมัติ

## กติกาการรวมระบบ

- ยึด PR #205 เป็น integration ancestor; อย่าสร้าง House/Bus/Council ซ้ำ
- อ่านและวิเคราะห์แบบขนานได้ แต่เขียนขอบเขตไฟล์ที่ทับซ้อนต้อง serialize
- ตรวจ PR base/head และ diff ก่อนนำการเปลี่ยนแปลงกลับมา
- รวมเฉพาะ source changes ที่จำเป็น จากนั้นรัน regression suite บน exact same head SHA
- สร้าง `NOW.md`, `home.json`, `ai/manifest.json`, `house/state.json`, และ `house/CODEMAP.md` หลัง source integration เท่านั้น
- ไม่ถือว่าโพสต์ข้อความใน Issue เท่ากับ Claude ได้รับ context; ต้องมีหลักฐาน fetched/injected/acknowledged แยกกัน


## PR admission and anti-regression gate

ก่อนเพิ่มสคริปต์หรือเปิด PR ใหม่:
- ค้นหาความสามารถเดิมในรีโปและระบบที่สืบทอดจาก PR #205 ก่อนเสมอ; ถ้ามีอยู่แล้วให้ต่อยอดของเดิม ไม่สร้างสคริปต์คู่ขนานโดยไม่มีช่องว่างที่วัดได้
- การเปลี่ยนแปลงต้องแสดงประโยชน์ที่ตรวจสอบได้ และมี regression test ที่จับพฤติกรรมเดิมหรือข้อผิดพลาดที่ต้องป้องกัน
- รักษา behavior และ interface เดิม; การลบ/แทนที่ต้องพิสูจน์ parity หรือการปรับปรุงด้วยชุดทดสอบ ไม่ใช่เพียงทำให้ static gate ผ่าน
- ทุกผู้ร่วมงานใช้ task ID, objective และ acceptance criteria เดียวกัน; กลุ่ม path มีไว้ป้องกันการเขียนชนเท่านั้น ไม่ใช่การแบ่งงาน
- ห้ามเปิด PR ที่ไม่มี diff จริง หรือใช้ผล CI จาก SHA เก่ามาแทน head ปัจจุบัน

ก่อนรวม PR ให้รัน:

```sh
bash tools/merge-guard.sh <PR-number>
```

ประตูนี้ตรวจว่า PR ยังเปิดอยู่ ไม่ใช่ Draft มีไฟล์เปลี่ยนจริง ใช้ base เป็น `main` สาขา head รวม commit ล่าสุดของ base แล้ว (`behind_by=0`) และ check-runs ทั้งหมดของ exact head SHA จบและผ่านหรือถูก skip/neutral อย่างถูกต้อง

PR ที่ซ้อนเป็น dependency ได้ แต่ห้ามรวม child PR ขณะที่ base ยังเป็นสาขาของ parent; หลัง parent รวมแล้วต้อง retarget/rebase บน `main` ล่าสุดและตรวจ generated files ใหม่ก่อนรวม การผ่าน CI อย่างเดียวไม่ทำให้ PR ที่ฐานเก่าพร้อมรวม

หมายเหตุ: merge guard เป็นคำสั่งตรวจด้วยมือ ไม่ใช่ branch protection ของ GitHub; ต้องเปิด required status checks/ruleset แยกต่างหากเพื่อบังคับใช้บนเซิร์ฟเวอร์

## ข้อจำกัดปัจจุบัน

นโยบายนี้ยังไม่ใช่ runtime enforcement สำหรับทุกเครื่องมือหรือทุก session และไม่ได้พิสูจน์การ inject context เข้า Claude session การเชื่อมต่อเหล่านั้นต้องพิสูจน์แยกต่างหากก่อนรายงานว่าใช้งานจริง


## Runtime policy validation

The GitHub Agent reads the committed policy from the selected repository tree. Before any stage/write operation it now requires the full schema, all mandatory safety principles, all five review-rule descriptions, and the immutable/protected baseline paths. A malformed, missing, or weakened policy fails closed. Critical and unknown paths still require explicit owner confirmation; protected paths still pass through the existing independent PROT/owner-confirmation gate.

This is an in-app guardrail, not a replacement for trusted default-branch admission or exact-head diff-review evidence. Independent human or AI review is advisory, not a mandatory merge gate. The owner can explicitly approve a critical policy change; CI on the exact proposed SHA remains the final repository acceptance evidence.
