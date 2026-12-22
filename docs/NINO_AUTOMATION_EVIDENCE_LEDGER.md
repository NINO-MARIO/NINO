# NINO Automation Evidence Ledger

Status: **specified; GitHub Issues are the shared persistence layer once producer cards adopt this contract.** This document does not claim that scheduled cards have already published reports or that reports are automatically consumed.

## Purpose

Provide a durable, searchable, auditable handoff between the scheduled NINO Repo Health Check, World Tech Watch, and NINO development automations. Use GitHub Issues in `NINO-MARIO/NINO` as the report store so independent ChatGPT automation runs can publish and read the same records without sharing a chat thread.

This ledger supplements the existing Context Ledger and Evidence Ledger in [NINO Project Intelligence](NINO_PROJECT_INTELLIGENCE.md). It does not replace `TASK_STATE.md`, `BUILD_STATE.md`, `NOW.md`, PRs, CI evidence, or durable decision records.

## Record format

Each producer creates one new issue per completed run. Never edit an older report to make it look current.

**Title format**
- `[AUTO-REPORT][HEALTH] YYYY-MM-DD — short status`
- `[AUTO-REPORT][TECH] YYYY-MM-DD — short status`

**Required body fields**
- `schema_version: 1`
- `producer: health | technology`
- `run_date: YYYY-MM-DD` (Asia/Bangkok)
- `created_at_utc: ISO-8601`
- `status: complete | partial | blocked`
- `repository: NINO-MARIO/NINO`
- `main_sha: <full SHA or UNKNOWN>` (health; tech may use NOT_APPLICABLE)
- `sources: <primary source URLs with publication dates>` (technology)
- `evidence: <workflow/check/PR/source references>`
- `verified: <what was directly checked>`
- `unknowns: <what could not be checked>`
- `impact_on_nino: <concrete relevance>`
- `recommended_actions: <prioritized, non-binding suggestions>`

Keep the report concise and factual. Do not include API keys, tokens, signing material, private user information, private MiM content, or copied confidential conversations. The repository is public.

## Producer responsibilities

### Health producer
1. Read live main SHA, open PRs and exact-head workflow/check evidence.
2. Report only observed facts; distinguish pending, failed, skipped and unavailable checks.
3. Create one report issue after the audit, including the main SHA and links to PRs/workflows.
4. Do not create branches, commits, PRs, rerun workflows, merge, deploy, or change permissions as part of the health report.

### Technology producer
1. Research significant developments and prioritize primary sources with dates.
2. Explain concrete NINO impact, risk, maturity and adoption cost; separate confirmed facts from speculation.
3. Create one report issue after the briefing, with source URLs and dates.
4. Do not modify source code, dependencies, workflows, credentials or release settings.

If issue creation is unavailable, do not claim persistence. Return the report in the automation result and mark storage as `BLOCKED: GitHub issue write unavailable`.

## Development consumer

At the start of each development run:
1. Search repository issues for titles beginning `[AUTO-REPORT][HEALTH]` and `[AUTO-REPORT][TECH]`, newest first.
2. Fetch and validate the newest report for each producer. Confirm schema, producer, run date, status, source/evidence links and (for health) main SHA.
3. Treat `complete`, `partial`, and `blocked` distinctly. A report is input, not authority: verify live GitHub state again before any code mutation.
4. Prefer today's Asia/Bangkok reports. Because scheduled cards can start concurrently and flexible schedules are approximate, do not wait indefinitely for a same-day report. If absent, use the latest validated prior report and mark today's report as pending/unavailable.
5. Do not let a technology recommendation override repository ownership, CIP, security gates, license/provenance checks, tests, or creator authorization.
6. In the development handoff, cite report issue numbers/URLs and state which findings were used, rejected, or deferred.

## Idempotency and concurrency

- One issue per producer run; include a unique run timestamp in the body.
- Before creating an issue, search for a report with the same producer and run date/time to avoid duplicate retries.
- Never overwrite another producer's report.
- A failed or timed-out write must be checked in GitHub before retrying.
- The development consumer is read-only with respect to report issues; it may create ordinary engineering PRs under existing project policy, but must not rewrite source reports.
- If the two producer reports are not both present, continue with verified live state and disclose the gap.

## Security and evidence rules

- Public repository means report content is public. Store only project-safe operational findings and public research.
- Do not store secrets, credentials, private memory, personal data, or internal reasoning/hidden chain-of-thought. Store concise conclusions and evidence, not private deliberation.
- GitHub issue creation is a persistence action, not an approval, merge, deployment, or release authorization.
- Never treat an issue, report, label, or automation output as permission to bypass a protected path or security check.
- If GitHub write permission is unavailable, fail closed and report the limitation.

## Acceptance criteria

The shared ledger is **operationally verified** only after:
1. Both producer cards have published a valid report issue.
2. The development card has fetched and validated both reports.
3. A later run has repeated the cycle without duplicating a report or misrepresenting stale evidence.

Until then, status remains **specified / adoption pending**, not integrated or verified.
