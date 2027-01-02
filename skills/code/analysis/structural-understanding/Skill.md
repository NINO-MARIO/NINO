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

## Evidence-first investigation (REA-inspired, NINO-native)
- สร้างแผนที่เฉพาะงานจาก `NOW.md`/generated code map, outline และจุดเข้าใช้งานจริงก่อนอ่านไฟล์จำนวนมาก; แผนที่ช่วยเลือกจุดตรวจ แต่ไม่ใช่หลักฐานว่าพฤติกรรมทำงานจริง
- ตั้งคำถามตรวจสอบให้ชัด แล้วไล่ source → callers/callees → state/data flow → side effects → consumers; เมื่อมี artifact หรือ recording ที่ได้รับอนุญาต ให้ใช้วิธีตรวจ static/runtime ที่มีอยู่จริงและบันทึกขอบเขตการตรวจ
- ทุกข้อค้นพบสำคัญต้องมี evidence envelope: target + exact revision/hash, observation, file/symbol/line หรือ trace reference, method/tool, scope, limitation, inference และ next validation
- แยก OBSERVED / INFERRED / HYPOTHESIS / UNKNOWN; เก็บข้อจำกัดและส่วนที่ยังไม่ได้ตรวจไว้ด้วย ห้ามใช้คำว่า verified จากชื่อไฟล์หรือคำอธิบายเพียงอย่างเดียว
- ใช้กับซอฟต์แวร์/อาร์ติแฟกต์ที่ผู้ใช้มีสิทธิ์ตรวจเท่านั้น; ไม่ข้ามการควบคุมการเข้าถึง ไม่ดึงข้อมูลลับ และไม่ติดตั้งเครื่องมือวิเคราะห์จากภายนอกโดยอัตโนมัติ
- REA เป็นแหล่งอ้างอิงแนวทาง evidence-led inspection ไม่ใช่ dependency บังคับหรือข้ออ้างว่า REA runtime ถูกติดตั้งใน NINO


## Performance bottleneck investigation (SmokingGun/Flameox-inspired)
- Treat static complexity and hotspot scans as candidate lists, not runtime truth. Confirm the issue with an observed workload, trace, profile, or repeatable benchmark before changing performance-sensitive code.
- Trace the hot path through callers, state/resource ownership, allocation, I/O, scheduling and cancellation; identify the first responsible boundary rather than optimizing a downstream symptom.
- Separate static estimates, measured observations, derived values and causal hypotheses. Record exact SHA/artifact identity, workload, device/runtime, metric, sampling conditions, coverage and limitations.
- Compare equivalent baseline/candidate runs and preserve behavior with regression tests. Do not trade correctness, security, offline behavior or UI responsiveness for a synthetic score.
- Use existing NINO/CI evidence paths first; no automatic profiler installation, new MCP server, external service or speculative scheduler/concurrency changes.
## Resource telemetry and platform boundaries
- Distinguish agent-capacity accounting in `house/agent-resource-model.js` from device/OS telemetry; they are different resource domains and must not share invented measurements.
- For a future Android/Linux Resource Manager, `sysinfo` is a candidate Rust source (MIT; Android/Linux support; Rust 1.95+). Keep one `System` instance and refresh only required fields; treat readings as advisory, validate process visibility and overhead on supported devices, and keep Android/Kotlin authoritative for lifecycle and permissions.
- Do not add a telemetry dependency or monitoring daemon until a dedicated owner module, NDK/ARM64 build, permission/visibility checks, baseline measurements, and failure-isolation tests exist. WASM must receive only explicitly granted host metrics, never ambient OS access.

