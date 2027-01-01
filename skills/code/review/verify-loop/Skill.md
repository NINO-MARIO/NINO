# verify-loop
ก่อนบอกว่าเสร็จ: ตรวจเป็นวงรอบแบบ Aider-inspired: patch → lint/test เฉพาะจุด → ซ่อม root cause → regression → exact-SHA diff/CI
## ลำดับ
1. หลังแต่ละกลุ่มการแก้ ให้รัน lint/compile/test ที่เล็กที่สุดซึ่งครอบพฤติกรรมที่เปลี่ยน; เก็บ stdout/stderr และ exit status เป็นหลักฐาน
2. หากล้ม ให้วิเคราะห์ error และเส้นทางจริง แก้สาเหตุ แล้วรันคำสั่งเดิมซ้ำบน revision ใหม่; ห้ามนับผลเก่าหรือผลจาก SHA อื่น
3. ไวยากรณ์: sh run skills/system/repo-self/self-upgrade/scripts/check_syntax.js
4. ชื่อซ้ำข้ามไฟล์: sh run skills/code/debug/debug-loop/scripts/find_dup_globals.js
5. ด่านสถิต: node tools/check.js (เพิ่ม --strict ก่อนปล่อย)
6. เทสต์: bash tools/verify-all.sh
7. ไล่ diff: ไฟล์ที่แตะ ตรงกับที่ตั้งใจไหม มีไฟล์ป้องกันหลุดมาไหม
8. หลังเพิ่ม/ลบไฟล์: node tools/make-now.js && python3 tools/make-manifests.py
## กฎ
- ผูกผลทุกด่านกับ exact head SHA และตรวจ workflow jobs/steps; skipped/cancelled/unknown ไม่ใช่ pass
- ห้ามบอกว่าเขียว ถ้าไม่ได้รันจริงในรอบนี้ · ด่านไหนรันไม่ได้ในที่ทำงานนี้ ให้ระบุว่าข้าม พร้อมเหตุผล
