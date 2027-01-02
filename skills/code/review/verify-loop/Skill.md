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


## Performance and reusable-skill evaluation (Flameox/SmokingGun/HarnessGym-inspired)
- For performance claims, compare baseline and candidate on the same exact workload, device/runtime, build mode and data. Record exact SHA/artifact hash, warm-up and sample method, metric, result spread, coverage and limitations; one noisy run is not proof.
- Static complexity findings are hypotheses. Require runtime evidence before claiming a hotspot or improvement, and keep the semantic regression oracle separate from the performance metric.
- For changes to reusable Skills, prompts or harness rules, use a small fixed set of representative tasks with explicit acceptance criteria. Compare prior and candidate versions in fresh contexts where possible; use deterministic/offline fixtures when available.
- Score outcomes independently of the agent's self-report. Record task success, regression failures, relevant tool/call count, latency and context/token estimates where measurable; do not call chars/4 an exact token count.
- Keep each evaluation receipt tied to task case, skill version, exact source SHA and observed result. Detect conflicting or stale evidence instead of overwriting it; replay only when source identity and test conditions still match.
- Do not introduce HarnessGym, Flameox, SmokingGun or Reef runtimes, model training, a new memory store or automatic skill promotion. Use existing NINO skills, tests, notebooks and CI; propose new runtime only after a measured compatibility and cost case.
