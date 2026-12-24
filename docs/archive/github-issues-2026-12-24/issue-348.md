# Issue #348 — [AUTO-REPORT][TECH] 2026-12-23 — complete

- สถานะตอนย้าย: open · เปิดเมื่อ 2026-12-22T22:16:37Z · ผู้เขียน NINO-MARIO · label: - · comment 0 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/348

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> schema_version: 1
> producer: technology
> run_date: 2026-12-23
> created_at_utc: 2026-12-22T22:17:00Z
> status: complete
> repository: NINO-MARIO/NINO
> main_sha: NOT_APPLICABLE
>
> ## sources
> - GitHub Changelog, 2026-12-18: GitHub Apps workload federation with Actions OIDC is in public preview: https://blog.github.com/changelog/2026-12-18-github-apps-now-trust-actions-workflows-as-credentials/
> - GitHub Docs, current: workload federation is currently limited to private GitHub Apps owned by organizations, with Actions as issuer and narrowly matched workflow policies: https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/workload-federation-in-github-apps
> - GitHub Changelog, 2026-12-08: secret scanning for Actions workflow logs generally available: https://blog.github.com/changelog/2026-12-08-secret-scanning-alerts-for-github-actions-workflow-logs/
> - AndroidX WebKit release notes, latest update 2026-12-16: stable 1.18.0 was released 2026-10-21; 1.19.0-alpha04 was released 2026-12-16: https://developer.android.com/jetpack/androidx/releases/webkit
> - Chromium WebView security guidance (living document): https://github.com/chromium/chromium/blob/main/android_webview/SECURITY.md
>
> ## evidence
> - Fresh official-source web search on 2026-12-23.
> - PR #344 exact-head CI logs warn that actions/checkout, setup-java and setup-node are pinned to full commit SHAs whose action runtime is Node.js 20, now being forced to Node.js 24 by the runner. This is a deprecation warning, not a failure cause.
>
> ## verified
> - GitHub announced GitHub App workload federation using GitHub Actions OIDC on 2026-12-18 as a public preview. It can reduce reliance on long-lived app private keys when a narrowly scoped trusted workflow policy is configured.
> - GitHub's docs restrict the current preview to private GitHub Apps owned by organizations and workflows within the same organization; each trust policy scopes a single workflow file and branch. This is not automatically applicable to NINO's current personal-owner public repository.
> - GitHub Actions workflow-log secret scanning is generally available, but alerts do not remove exposed secrets or replace incident response.
> - AndroidX WebKit 1.18.0 stable date is 2026-10-21; 1.19.0-alpha04 date is 2026-12-16. Do not describe 1.18.0 stable as a Dec 16 release.
> - The observed CI Node.js 20 warning is advisory; it did not cause the missing file-role static failure.
>
> ## unknowns
> - NINO's GitHub App type/owner configuration, OIDC eligibility and secret-scanning settings were not inspected.
> - No current dependency manifest compatibility analysis or device test was performed for WebKit 1.18.0.
> - No verified Gemini API change from the last 24 hours was identified in this search.
>
> ## impact_on_nino
> - Do not attempt OIDC migration unless NINO's GitHub App meets the documented organization/private-app constraints and a trusted workflow policy can be created.
> - Check whether Actions log secret scanning is available/enabled, without exposing secret values.
> - Consider WebKit updates only against a demonstrated API/security need and NINO's Gradle constraints; avoid version churn.
> - Track Node.js 20 action runtime deprecation and plan a compatibility update after verifying upstream action versions and exact pinned SHAs; preserve full-SHA pinning.
>
> ## recommended_actions
> 1. Keep full-SHA action pinning; separately evaluate maintained action commits that support Node.js 24 and update only through tested PRs.
> 2. Verify GitHub Actions secret-scanning availability/settings as a read-only security check.
> 3. Treat GitHub App OIDC as currently not assumed eligible for this personal-owner public repository; no credential or workflow changes from this report.
> 4. Make no AndroidX WebKit dependency update without a specific compatibility/security requirement and regression coverage.

