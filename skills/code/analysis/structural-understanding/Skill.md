# structural-understanding
เมื่อระบบมีหลายโมดูล บั๊กเกิดซ้ำข้ามจุด หรือการแก้รายบรรทัดไม่แตะสาเหตุ: สร้างแบบจำลองโครงสร้างและแก้กฎ/ขอบเขตต้นเหตุ
## ขั้นตอน
1. ระบุผลลัพธ์ที่ควรเกิด ขอบเขต และ invariant ที่ระบบต้องรักษา
2. แยกองค์ประกอบเป็น entity, state, owner, lifecycle, input/output และ dependency; วาดความสัมพันธ์เป็นกราฟหรือแผนภาพ
3. ไล่เส้นทางจริงตั้งแต่ entry point → caller → state transition → persistence/side effect → consumer; ตรวจ initialization, reset, concurrency และ error path
4. ระบุตำแหน่งที่ invariant แตก: contract, boundary, lifecycle, ownership, state transition, ordering หรือ permission
5. เสนอการแก้ที่เล็กที่สุดในชั้นที่เป็นต้นเหตุ; ตรวจว่ากฎใหม่ไม่ทำลายกรณีใช้งานที่ถูกต้อง
6. เพิ่ม regression/property tests ครอบ normal, boundary, invalid, repeated, concurrent และ restart/scene-change ตามบริบท
7. ตรวจ consumer และ compatibility ทั้งระบบ แล้วรายงานหลักฐานก่อน/หลัง
## หลัก
- วิเคราะห์จาก source และ runtime evidence ไม่อนุมานจากชื่อหรือเอกสารอย่างเดียว
- ห้ามออกแบบใหม่เพียงเพราะไม่ชอบรูปแบบเดิม; ระบุ invariant และผลกระทบก่อน
- แยกข้อเท็จจริง สมมติฐาน และข้อเสนอ; หากเส้นทางยังพิสูจน์ไม่ได้ให้ระบุ UNKNOWN
- อ่าน `docs.md` สำหรับแบบจำลอง ตัวอย่าง และเกณฑ์พิสูจน์
