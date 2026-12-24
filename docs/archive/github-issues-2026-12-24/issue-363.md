# Issue #363 — Generated file manifests drift from the current repository tree

- สถานะตอนย้าย: open · เปิดเมื่อ 2026-12-23T01:34:14Z · ผู้เขียน NINO-MARIO · label: - · comment 0 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/363

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> ## Verified finding (main SHA `7c6d312055a858e10e52ad969205a3cc7f8883d4`)
> - `home.json` currently lists 310 paths.
> - Recomputing the generator's documented path filter against the live Git tree yields 362 paths.
> - 52 current tracked files are missing from `home.json`; zero paths in `home.json` point to deleted files.
> - Missing paths include current docs, House modules/tests and MiM engine/tests.
> - `tools/make-manifests.py` regenerates `home.json` and `ai/manifest.json`, but the CI refresh step runs generation in the runner without proving the generated files are committed to the branch.
>
> This is a manifest freshness problem, not evidence that deleted files remain in the manifest. The stale offline-cache behavior is handled separately in PR #357.
>
> ## Required work
> 1. Regenerate and commit `home.json` from the exact branch tree.
> 2. Refresh `ai/manifest.json` (including byte sizes and SHA-256 values) from the same tree; do not hand-edit hashes.
> 3. Add a strict check that runs the generator and then requires a clean diff for generated manifests, so future additions/deletions cannot silently drift.
> 4. Ensure CI does not write generated files and then hide the fact that the committed artifacts were stale.
> 5. Preserve the existing exclusions for private/user data and keep MiM personal knowledge, secrets and tokens out of public manifests.
>
> ## Acceptance
> - Generated manifests exactly match the checked-out commit.
> - A deleted tracked file disappears from the manifest on the same candidate SHA.
> - Newly added files appear.
> - CI fails with a clear actionable message if generated outputs are stale.
> - Tests cover both additions and deletions without weakening other static gates.

