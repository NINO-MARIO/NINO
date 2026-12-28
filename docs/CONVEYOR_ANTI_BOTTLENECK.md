# NINO Anti-Bottleneck & Safe Conveyor Guide

**Status:** Sharded registry architecture implemented for `tools/file-roles.json` and `tools/script-admission.json`; server-side `main` branch protection and GitHub auto-merge/merge queue still require owner configuration on GitHub.

## 1. Root Cause Proven on Live Repository (`main` @ `0557f71`)

จากการตรวจคิว open PR จริง 30 รายการบน `main` @ `0557f71e3d78f71a10018d903f2f2958cae8af3b` พบว่าคอขวดหลักเกิดจากการที่หลาย PR ต้องแก้บรรทัดท้ายสุดของไฟล์ JSON กลางร่วมกัน:

| Shared File | Open PR Collisions | Solution |
|---|---|---|
| `tools/file-roles.json` | 25 of 30 PRs | เพิ่มรองรับ drop-in shards ใน `tools/file-roles.d/*.json` ผ่าน `tools/registry-shards.js` |
| `tools/script-admission.json` | 16 of 30 PRs | เพิ่มรองรับ drop-in shards ใน `tools/script-admission.d/*.json` ผ่าน `tools/registry-shards.js` |
| `house/test.js` | Multi-PR shared runner | ระยะถัดไป: แยกไฟล์ `*.test.js` ต่อโมดูลและให้ runner อ่านตามชื่อไฟล์แทนการต่อท้ายไฟล์เดียว |
| `house/CODEMAP.md` | Generated monolith | ระยะถัดไป: สร้างใหม่หลัง merge บน `main` ผ่าน trusted generator workflow แทนการแก้ทุก PR |

> หมายเหตุสถานะปัจจุบัน: `tools/base-watchdog.js` และ `.github/workflows/pr-freshness-watchdog.yml` (พร้อม `schedule:`) ถูกรวมเข้า `main` แล้วผ่าน PR #428 และ PR รุ่นถัดมา

## 2. How Sharded Registries Work

- ไฟล์ฐาน `tools/file-roles.json` และ `tools/script-admission.json` ยังทำงานเหมือนเดิม 100% (ไม่ทำลาย PR เก่า)
- หลัง PR นี้ merge เข้า `main` แล้ว PR ใหม่ของ AI ทุกตัวสามารถเพิ่มไฟล์ shard เฉพาะของงานตัวเองใน:
  - `tools/file-roles.d/<pr-or-topic>.json`
  - `tools/script-admission.d/<pr-or-topic>.json`
- ทั้ง `tools/check.js`, `tools/make-now.js`, และ `tools/script-filter.js` จะโหลดฐานรวมกับ shards โดยอัตโนมัติผ่าน `tools/registry-shards.js`
- ความปลอดภัยแบบ **fail closed**: ปฏิเสธ symlink, JSON ผิดรูปแบบ, `schema_version` ไม่ตรง, `baseline_commit` ไม่ตรง, key/path ซ้ำข้ามไฟล์ และคำอธิบายบทบาทซ้ำ

> หมายเหตุสำคัญ: ตราบใดที่ PR นี้ยังไม่ถูก merge เข้า `main` ด่าน `Trusted-base PR script admission` จะยังรัน `tools/script-filter.js` ฉบับเดิมบน `main` จึงยังต้องใส่รายการของ PR นี้ในไฟล์ฐานก่อน 1 ครั้งค่ะ

## 3. What Is Required for Safe Auto-Merge & Advancing `main`

ระบบในโค้ดอย่างเดียว **ไม่สามารถ** เปิดสิทธิ์ป้องกัน `main` หรือเปิด auto-merge ฝั่งเซิร์ฟเวอร์ GitHub ได้เอง (และตาม `NINO-DEATH-CODE` ข้อ 15 กับ `docs/NINO_AUTONOMOUS_CANDIDATE_LOOP.md` ห้ามเปิด auto-merge ขณะ `main.protected = false`)

รายการที่เจ้าของต้องเปิดใน GitHub Repository Settings เพื่อให้สายพานอัตโนมัติเดินได้จริงอย่างปลอดภัย:

1. **Branch Protection / Ruleset บน `main`:**
   - Require a pull request before merging
   - Require exact-head status checks to pass:
     - `Static checks and tests`
     - `Script Filter regression tests`
     - `Trusted-base PR script admission`
     - `house`
     - `Decide what to build`
     - `Terminal Agent browser integration`
     - `nds-core / probe-engine`
     - `nds-core / build-wasm`
     - `Android local unit tests (PR only)`
   - Require branches to be up to date before merging
   - Block force pushes and deletions; disable bypass actors
2. **เปิด Auto-Merge (หรือ Merge Queue หากแผน GitHub รองรับ):**
   - เมื่อข้อ 1 เปิดใช้งานจริงแล้วเท่านั้น จึงอนุญาตให้เปิด GitHub native Auto-Merge เพื่อให้ PR ที่ผ่านครบทุกด่าน merge และขยับ `main` ได้โดยไม่ต้องสั่งทีละตัว
3. **เชื่อมชุดเทสต์ใหม่เข้า CI Workflow (Owner-Controlled):**
   - เพิ่ม `node tools/test/registry-shards.test.js` ใน `.github/workflows/house-notify.yml` เมื่อเจ้าของอัปเดต workflow ครั้งถัดไปค่ะ

## 4. Expected Rollout

1. ตรวจสอบและ merge PR นี้ (Sharded Registries — ปลดล็อกคอขวด `file-roles.json` และ `script-admission.json` ให้ทุก PR ถัดไป)
2. ตรวจสอบและ merge PR #411 (ใบรับรองตัวตนไอรา) หรืออัปเดตให้ใช้ `tools/file-roles.d/` หลัง PR นี้ merge เข้า `main`
3. AI พนักงานทุกตัวสามารถย้ายรายการของ PR ใหม่ไปใช้ `tools/file-roles.d/` และ `tools/script-admission.d/` เพื่อไม่ชนกันอีกค่ะ
