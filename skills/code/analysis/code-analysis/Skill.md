# code-analysis
ก่อนแก้หรือรีแฟกเตอร์โค้ด: วิเคราะห์ขนาดไฟล์ ฟังก์ชันที่ยาวเกิน และชื่อซ้ำ
## ขั้นตอน
1. sh run skills/code/analysis/code-analysis/scripts/outline.js home/js/home-check.js home/nino-home.js (ใส่ path ได้หลายไฟล์ ไม่ใส่ = ไฟล์โปรเจกต์ใน Files)
2. ฟังก์ชันที่ยาวเกิน 120 บรรทัดให้พิจารณาแยก · ชื่อซ้ำข้ามไฟล์ดู debug-loop/find_dup_globals.js
3. สรุปผลเป็นรายการ "ปัญหา → ผลกระทบ → วิธีแก้" แล้วจดสมุด# code-analysis
ก่อนแก้หรือรีแฟกเตอร์โค้ด: วิเคราะห์ขนาดไฟล์ ฟังก์ชันที่ยาวเกิน ชื่อซ้ำ และหลักฐานความซับซ้อน/ประสิทธิภาพ
## ขั้นตอน
1. ใช้ outline เพื่อดูโครงสร้างไฟล์และ symbol; ฟังก์ชันเกิน 120 บรรทัดให้พิจารณาแยก · ชื่อซ้ำข้ามไฟล์ดู debug-loop/find_dup_globals.js
2. แยก **static hotspot candidate** ออกจาก **runtime measurement**: complexity หรือ static scan ไม่ใช่หลักฐานว่าผู้ใช้รู้สึกช้า และ finding ไม่ใช่บั๊กโดยตัวมันเอง
3. สำหรับ static scan ให้ใช้ source snapshot แบบ read-only, ระบุ path/range/coverage/assumptions และห้ามรันโค้ดในรีโปเพื่อสแกน
4. สำหรับ performance claim ให้เก็บ baseline และ candidate บน source SHA ที่ระบุ ใช้ workload เดียวกัน บันทึก metric/environment/provenance และตรวจ regression ก่อนสรุป
5. ใช้ `tools/repo-bottleneck-engine.js` เฉพาะวิเคราะห์ CI queue/job/PR/task bottlenecks; อย่าเรียกมันว่า application runtime profiler
6. รูปแบบ SmokingGun ช่วยแยก structural complexity findings ออกจาก measurement imports; รูปแบบ Flameox ช่วยเก็บ runtime evidence ด้วย explicit argv + absolute cwd + bounded output. เป็นแนวทาง ไม่ได้แปลว่ามีการติดตั้งหรือเชื่อมเครื่องมือเหล่านั้นแล้ว
7. NINO Blood/WASM อาจเป็น host สำหรับ scanner ที่เข้ากันได้ในอนาคต แต่ต้องพิสูจน์ parser/grammar, memory, build, parity, license และ benchmark ก่อนเพิ่ม dependency หรืออ้างว่า integrated
8. สรุปเป็นรายการ "ปัญหา → ผลกระทบ → หลักฐาน → วิธีตรวจ/แก้" แล้วจดสมุด

