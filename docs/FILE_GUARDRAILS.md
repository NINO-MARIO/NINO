# NINO File Guardrails

สถานะ: นโยบายแบบอ่านอย่างเดียวและตัวตรวจสอบเบื้องต้น

## เป้าหมาย

ทำให้ข้อควรระวังเรื่องไฟล์เป็นกติกาที่อ่านได้จากไฟล์เดียว ลดการพึ่งพาคำสั่งเตือนซ้ำจากเจ้าของ และป้องกันการแก้ไฟล์ที่ดีอยู่แล้วโดยไม่จำเป็น นโยบายนี้เป็นชั้นตรวจสอบเสริม ไม่แทนที่ระบบอนุมัติเดิมใน `github-agent.js`.

## ระดับไฟล์

1. **protected** — `android/signing/` ต้องผ่าน owner-confirmation gate เดิมเสมอ นโยบายนี้ไม่สามารถอนุมัติแทนเจ้าของได้
2. **immutable** — `house/CAPABILITIES-LOCKED.md` ห้าม AI แก้ ลบ ย้าย หรือสร้างทับ
3. **critical** — สคริปต์สิทธิ์ เครื่องมือตรวจ และแกน House ต้องแก้เฉพาะจุด พร้อม regression tests และ independent review บน commit เดียวกัน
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

## ข้อจำกัดปัจจุบัน

นโยบายนี้ยังไม่ใช่ runtime enforcement สำหรับทุกเครื่องมือหรือทุก session และไม่ได้พิสูจน์การ inject context เข้า Claude session การเชื่อมต่อเหล่านั้นต้องพิสูจน์แยกต่างหากก่อนรายงานว่าใช้งานจริง
