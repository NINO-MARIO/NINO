# NINO Command Base Watchdog

**Status:** Implemented as a read-only CLI and deterministic test suite. The separate PR Freshness Watchdog is event-triggered and scheduled daily; this Base Watchdog CLI remains a manual operator tool unless its optional workflow blueprint is installed.
**Reuses:** [tools/merge-guard.js](../tools/merge-guard.js) and [tools/file-guardrails.json](../tools/file-guardrails.json).
**Non-duplication:** Does not replace or duplicate PR #409's `operator-decision-engine.js`, `repo-bottleneck-engine.js`, `repo-conveyor-execution-guard.js`, or `autonomous-command-authority.yml`.

## 1. Purpose

ตอบโจทย์ช่องว่างจริงที่ฐานบัญชาการยังขาดผู้เฝ้าระวังเมื่อเซสชัน AI พักผ่อน โดยใช้สคริปต์แบบ **deterministic + read-only** แทนการให้ MiM (ซึ่งเป็นระบบความรู้ส่วนตัวในแอปและไม่มีสิทธิ์ execution) หรือโมเดล AI ถือ write token ตลอด 24 ชั่วโมง

สิ่งที่เครื่องมือนี้ตรวจสอบ:
- สถานะ `main` SHA และสัญญาณเตือนเมื่อ **`main.protected` เป็น `false` หรือไม่ทราบค่า**
- จำนวน workflow แบบ `schedule:` / `cron:` บน `main`
- การจัดกลุ่ม open PR โดย **ใช้ `tools/merge-guard.js` เดิม** (`judge`, `judgeBase`, `judgePullRequest`): `CHECKS_PASSING_AWAITING_OWNER`, `CHECKS_FAILING`, `CHECKS_PENDING`, `CONFLICTING_OR_BEHIND`, `DRAFT` (พร้อมเตือน Draft ค้างเกิน 7 วัน), และ `UNKNOWN`
- เมทริกซ์ไฟล์ร่วมที่ชนกัน (>= 2 open PRs) เรียงจากคอขวดใหญ่สุด
- การแตะพื้นที่สำคัญ (`android/signing/`, `house/CAPABILITIES-LOCKED.md`, `.github/workflows/`, `mim/`, `tools/file-guardrails.json`, `tools/check.js`, `tools/script-filter.js`)
- คำแนะนำแบบอ่านอย่างเดียวตามระดับความสำคัญ (`CRITICAL` / `HIGH` / `MEDIUM` / `LOW`)

## 2. Safety & Privacy Boundaries

- อ่านอย่างเดียว 100%: ไม่ merge, ไม่ push, ไม่ commit, ไม่สร้าง comment, ไม่แก้ไฟล์, และไม่รันโค้ดจาก PR head
- `autoMergeAllowed` ถูกล็อกเป็น `false` เสมอ
- ไม่เข้าถึงความลับ token ส่วนตัว หรือข้อมูล MiM memory
- ใช้ `execFileSync` ด้วย argument array เท่านั้น (ไม่ผ่าน shell evaluation)
- fail closed เมื่อ snapshot หรือ metadata ไม่ครบ

## 3. Usage

```sh
# รันกับข้อมูลสดของ GitHub (read-only ผ่าน gh CLI)
node tools/base-watchdog.js --live --format md
node tools/base-watchdog.js --live --format json

# รันแบบออฟไลน์ด้วย snapshot JSON (สำหรับ CI / debug)
node tools/base-watchdog.js --input snapshot.json --format md
node tools/base-watchdog.js --input snapshot.json --fail-on-critical

# รันชุดเทสต์
node tools/test/base-watchdog.test.js
```

รหัสจบ (exit code):
- `0`: สร้างรายงานสำเร็จ
- `1`: input หรือคำสั่งไม่ถูกต้อง / โหลดข้อมูลไม่ได้
- `2`: เมื่อส่ง `--fail-on-critical` และพบเงื่อนไขระดับ `CRITICAL` (เช่น `main.protected = false`)

## 4. Owner-Upload Workflow Blueprint (Read-Only Cron)

> แม่แบบด้านล่างเป็นทางเลือกสำหรับตั้งเวลาเรียก Base Watchdog CLI โดยเฉพาะ แยกจาก PR Freshness Watchdog ที่ตรวจ stale-base อยู่แล้ว; ให้นำไปใช้เมื่อเจ้าของอนุมัติการเปลี่ยน workflow ค่ะ

```yaml
name: "NINO Base Watchdog (Read-Only)"

on:
  schedule:
    - cron: "0 */6 * * *"
  workflow_dispatch: {}

permissions:
  contents: read
  pull-requests: read

concurrency:
  group: base-watchdog
  cancel-in-progress: true

jobs:
  watchdog:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4
        with:
          node-version: "20"
      - name: Run base-watchdog unit tests
        run: node tools/test/base-watchdog.test.js
      - name: Generate read-only health report
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          node tools/base-watchdog.js --live --format md > base-watchdog-report.md
          node tools/base-watchdog.js --live --format json > base-watchdog-report.json
          cat base-watchdog-report.md >> "$GITHUB_STEP_SUMMARY"
      - name: Upload report artifact
        uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4
        with:
          name: base-watchdog-report
          path: |
            base-watchdog-report.md
            base-watchdog-report.json
          retention-days: 14
```

หมายเหตุสำคัญก่อนใช้งานแม่แบบข้างต้น:
- commit SHA ของ `actions/checkout`, `actions/setup-node` และ `actions/upload-artifact` ตรงกับที่ใช้ใน `.github/workflows/android.yml`, `nds-wasm.yml` และ `android-sim.yml` แล้ว
- แนะนำให้เพิ่ม `node tools/test/base-watchdog.test.js` เข้าใน `.github/workflows/house-notify.yml` เมื่อเจ้าของอัปเดต workflow ครั้งถัดไปค่ะ
- เวิร์กโฟลว์นี้ใช้สิทธิ์ `contents: read` และ `pull-requests: read` เท่านั้น จึงไม่มีสิทธิ์ push หรือ merge โดยโครงสร้างค่ะ
