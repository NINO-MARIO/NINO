# สมุดจด structural-understanding
- [2026-12-22][ใหม่] สร้างเล่มเพื่อยกระดับการวิเคราะห์จากบรรทัดโค้ดเป็น entity/state/invariant/ownership/lifecycle/graph และยืนยันสาเหตุจากเส้นทางจริงก่อนแก้
- หลักป้องกันการตีความเกินจริง: ตัวอย่าง HP และ NPC เป็นแบบฝึกคิด ไม่ใช่หลักฐานหรือกฎสากล ต้องตรวจ domain, constructor, persistence และ consumers ของระบบจริง

- [2027-01-02][นำแนวคิดมาใช้] เพิ่ม REA-style evidence envelope และขอบเขตการตรวจ: target/revision, observation, source/trace, method, scope, limitation, inference, next validation; ใช้แผนที่โค้ดเพื่อลดบริบทแต่ไม่ถือว่าแผนที่เป็นหลักฐาน runtime.
