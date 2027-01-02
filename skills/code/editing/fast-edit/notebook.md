# สมุดจดของ fast-edit
- [2026-11-02][ได้ผล] จำลอง AI 11 แบบผ่านแอปจริง: แก้ผิดชื่อซ้ำเคยวน 116 รอบ ตอนนี้หยุดที่ 3 รอบ
- [2026-11-02][เคล็ดลับ] ใส่แผนที่โค้ดใน prompt + edit_batch ลดรอบเรียก AI ของงานแก้จุดเดียวจาก 3 เหลือ 2

- [2027-01-02][นำแนวคิดมาใช้] รับ Aider-style edit discipline: ใช้ code map แบบย่อ, patch เฉพาะจุด, ตรวจ diff ทันที, รัน lint/test แบบเจาะจง และซ่อมจาก error จริง; Git checkpoint/commit ยังคงผ่าน NINO Conveyor และ exact-SHA gates ไม่สร้าง auto-commit lane แยก.
