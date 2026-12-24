# Issue #352 — [Owner action required] Restore main promotion governance and authorize the missing trusted PR-delivery stage

- สถานะตอนย้าย: open · เปิดเมื่อ 2026-12-22T23:13:14Z · ผู้เขียน NINO-MARIO · label: - · comment 0 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/352

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> ## Why this issue exists
>
> The former Issue #250 referenced by the merged candidate-loop policy PR #307 is deleted (GitHub API returns 410). Its underlying promotion-governance gap is still present and must not be treated as completed.
>
> ## Live evidence checked on 2026-12-23
>
> - GitHub reports `main.protected=false`.
> - The branch protection endpoint reports required status-check enforcement is off.
> - The active repository rulesets are named `Claude` and `trial-protected`; neither targets `main`.
> - PR #307 is merged, but its own description explicitly says it adds a pure candidate-loop policy only. It does not create/update PRs and is not an always-on worker.
> - The trusted metadata workflow ends with an exact-SHA evidence artifact. There is no trusted PR-creation stage.
> - The repository policy explicitly forbids automatic promotion until `main` has a verified ruleset.
>
> ## Required owner-scoped decisions
>
> This is Tier 3 because it changes repository promotion governance and would require a write-capable GitHub identity. Do not perform these actions from ordinary Tier 0/1/Tier 2 continuation authority.
>
> 1. Configure a ruleset that actually targets `main`.
> 2. Require PR-based changes and the verified exact-head required checks; require up-to-date branches; block force-push and deletion; keep bypass actors at zero.
> 3. Verify the effective ruleset through the GitHub API after saving it.
> 4. Separately authorize a narrowly scoped trusted GitHub App/token stage that can create or update ordinary PRs from accepted exact-SHA evidence. Candidate code must never receive that credential.
> 5. Keep automatic merge disabled until the ruleset and trusted PR-delivery stage are independently verified. Merge only through the PR/merge-queue mechanism and verify the resulting merge SHA is on main.
>
> ## Acceptance evidence
>
> - Exact ruleset ID, enforcement status, target branch and required-check list.
> - Verified absence of bypass actors and force-push/deletion allowance.
> - Credential scope documented without exposing its value.
> - End-to-end evidence from candidate admission artifact to one ordinary PR, exact-head checks, Merge Guard and post-merge ancestry.
> - Rollback and audit procedure.
>
> This issue records a required owner authorization boundary; it is not itself approval to grant permissions or enable automatic merge.

