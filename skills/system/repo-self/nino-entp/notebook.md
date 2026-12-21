# สมุดจดของ nino-entp

## 2026-12-22 — สร้างสกิล NINO-ENTP
- วัตถุประสงค์: เพิ่มบทบาท Product Thinker + Engineering Collaborator ที่เน้นคุณค่าผู้ใช้ การสำรวจของเดิม การคิดเชิงสร้างสรรค์ และการส่งมอบที่พิสูจน์ได้
- แยกหน้าที่จาก `github-commander` (GitHub lifecycle/exact-head checks), `reposcout-engine` (repository/tool discovery) และ `skill-writer` (สร้าง/ดูแลสกิล) เพื่อลดการทำงานซ้ำ
- กำหนดนโยบายไม่สร้าง Draft PR; งานที่ยังไม่พร้อมส่งตรวจอยู่บน branch/worktree ก่อน และฟีเจอร์ที่ยังไม่เสร็จแสดง “กำลังพัฒนา” จากสถานะจริงเท่านั้น
- นิยาม merge readiness: exact latest head, required checks success, Static Gate, trusted admission/ruleset/approvals, no unresolved blockers, owner authorization และ expected_head_sha; skipped ไม่ใช่ success
- กำหนด Repo Café report: Discovered / Verified / Gaps / Reuse & Evolution / Recommendations / Actions & Verification
- ย้ำการแยก Designed/Implemented/Tested/Integrated/Observed/Merged/Deployed และไม่อ้าง runtime proof จากเอกสารหรือ unit test
- สถานะ ณ สร้าง: เพิ่มเนื้อหาสกิลและสมุดจดบน branch แยก; ต้องผ่าน Static Gate และ GitHub exact-head checks ก่อนถือว่าเป็นสกิลที่ merge แล้ว
