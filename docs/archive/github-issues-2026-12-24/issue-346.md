# Issue #346 — [AUTO-REPORT][TECH] 2026-12-23 — complete

- สถานะตอนย้าย: open · เปิดเมื่อ 2026-12-22T22:11:09Z · ผู้เขียน NINO-MARIO · label: automation, tech-report · comment 0 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/346

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> schema_version: 1
> producer: technology
> run_date: 2026-12-23
> created_at_utc: 2026-12-22T22:10:00Z
> status: complete
> repository: NINO-MARIO/NINO
> main_sha: NOT_APPLICABLE
>
> ## sources
> - GitHub Changelog, 2026-12-18: GitHub Apps now trust Actions workflows as credentials (OIDC workload federation public preview): https://blog.github.com/changelog/2026-12-18-github-apps-now-trust-actions-workflows-as-credentials/
> - GitHub Changelog, 2026-12-02: pull_request_target enforcement begins; affected public repositories block the event by default unless an applicable event policy allows it: https://blog.github.com/changelog/2026-12-02-github-actions-will-block-pull-request-target-by-default-in-affected-public-repo/
> - GitHub Changelog, 2026-12-08: secret scanning for Actions workflow logs generally available: https://blog.github.com/changelog/2026-12-08-secret-scanning-alerts-for-github-actions-workflow-logs/
> - AndroidX WebKit release notes, 2026-12-16: stable 1.18.0 and 1.19.0-alpha04: https://developer.android.com/jetpack/androidx/releases/webkit
> - Chromium Android WebView security guidance (living document): https://github.com/chromium/chromium/blob/main/android_webview/SECURITY.md
> - Android System WebView Google Play listing, updated 2026-12-17: https://play.google.com/store/apps/details?id=com.google.android.webview
>
> ## evidence
> - Web search performed for current developments around 2026-12-23; primary-source results above were prioritized.
> - Repository state was checked separately by the health producer; technology findings are advisory only.
>
> ## verified
> - GitHub announced workload federation for GitHub Apps using Actions OIDC tokens in public preview on 2026-12-18. This can reduce dependence on long-lived GitHub App private keys when configured with narrowly scoped workflow/repository/branch/event policies.
> - GitHub's public-repository pull_request_target default enforcement began 2026-12-02 for affected repos unless an event policy allows it.
> - GitHub Actions workflow-log secret scanning became generally available on 2026-12-08; it creates alerts for supported patterns but does not remove exposed secrets.
> - AndroidX WebKit 1.18.0 stable and 1.19.0-alpha04 were published on 2026-12-16.
> - The Google Play listing reports Android System WebView updated 2026-12-17.
> - Chromium's WebView security guidance emphasizes its distinct trust model, fewer renderer processes than Chrome, and pitfalls in relying on APIs such as shouldInterceptRequest for security controls.
>
> ## unknowns
> - No assessment was made of NINO's current GitHub App configuration, OIDC trust policy, or Actions log secret-scanning enablement.
> - No dependency upgrade or adoption test was performed.
> - No claim is made that AndroidX WebKit 1.18.0 is compatible with NINO's current Android build without checking its Gradle constraints and test matrix.
> - No significant verified Gemini API change from the last 24 hours was identified in the retrieved results.
>
> ## impact_on_nino
> - NINO should audit public-repo workflows that use pull_request_target and ensure they do not execute untrusted PR code with privileged credentials.
> - OIDC federation may be a future improvement for workflows that authenticate as a GitHub App; it is not a reason to change current credentials or permissions without a threat model and owner-controlled policy.
> - Enable/check Actions log secret scanning if the repository's plan/settings expose it, while remembering alerts require incident response and credential rotation.
> - Treat AndroidX WebKit 1.18.0 as a candidate for evaluation only. First inspect current AndroidX dependencies and test the exact WebView/native bridge behavior.
> - Continue relying on Chromium's primary WebView security guidance when reviewing JS bridges, navigation decisions, permissions, and network trust.
>
> ## recommended_actions
> 1. Read-only audit all NINO workflows for pull_request_target, workflow_run, comment-triggered privileged operations, and minimum permissions; preserve the current full-SHA pinning policy.
> 2. Verify whether Actions log secret scanning is enabled and review any alerts without exposing secret values.
> 3. Add an AndroidX WebKit 1.18.0 compatibility spike only if an existing API gap justifies it; avoid a dependency bump solely for freshness.
> 4. Consider GitHub App OIDC federation only after confirming a trusted workflow boundary and narrow repository/branch/event policy; do not alter current secrets or release controls in this report.

