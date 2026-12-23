# NINO Automation Evidence Ledger

**Status:** Repository-native report format and storage policy specified; producer automation and consumer adoption remain pending.

## Purpose

Provide a durable, searchable, auditable handoff between NINO Repo Health Check, World Tech Watch, and NINO development runs. Reports are version-controlled JSON files in this repository, submitted through dedicated branches and pull requests. GitHub Issues are not used as a report store, task queue, execution log, or receipt store.

This ledger supplements the existing Context Ledger and Evidence Ledger in [NINO Project Intelligence](NINO_PROJECT_INTELLIGENCE.md). It does not replace `TASK_STATE.md`, `BUILD_STATE.md`, generated `NOW.md`, PRs, CI evidence, or durable decision records.

## Canonical storage layout

Each producer creates one immutable report file per run:

- Health: `.nino/reports/health/YYYY-MM-DD/<run_id>.json`
- Technology: `.nino/reports/technology/YYYY-MM-DD/<run_id>.json`

The report is added on a dedicated descriptive branch and proposed through a small PR. Do not commit directly to `main`. Do not edit an older report to make it appear current. A PR is a review boundary; the merged file and its commit SHA are the durable record.

## Record format

Validate every report against `docs/schemas/nino-automation-report-v1.schema.json`.

Required fields:
- `schema_version: 1`
- `producer: health | technology`
- `run_id`: stable unique identifier for the producer run
- `run_date: YYYY-MM-DD` in Asia/Bangkok
- `created_at_utc`: ISO-8601 UTC timestamp
- `status: complete | partial | blocked`
- `repository: NINO-MARIO/NINO`
- `main_sha`: full 40-character SHA, `UNKNOWN`, or `NOT_APPLICABLE`
- `sources`: primary source URLs, titles and publication dates
- `evidence`: workflow, check, PR, commit and source references
- `verified`: directly observed facts
- `unknowns`: facts that could not be verified
- `impact_on_nino`: concrete project relevance
- `recommended_actions`: prioritized, non-binding suggestions
- `privacy_class: public`

Keep reports concise and factual. Do not include API keys, tokens, signing material, private user information, private MiM content, raw private chat transcripts, or hidden reasoning. The repository is public.

## Producer responsibilities

### Health producer
1. Read live main SHA, open PRs and exact-head workflow/check evidence.
2. Report only observed facts; distinguish pending, failed, skipped and unavailable checks.
3. Create one report JSON file on a report branch and open a PR after the audit.
4. Do not create or modify Issues, create unrelated branches/commits, rerun workflows, merge, deploy, or change permissions as part of the health report.

### Technology producer
1. Research significant developments and prioritize primary sources with publication dates.
2. Explain concrete NINO impact, risk, maturity and adoption cost; separate confirmed facts from speculation.
3. Create one report JSON file on a report branch and open a PR after the briefing.
4. Do not modify source code, dependencies, workflows, credentials or release settings.

If branch/PR creation or repository write access is unavailable, do not claim persistence. Return the report in the automation result and mark storage as `BLOCKED: repository report PR unavailable`. Never fall back to Issues.

## Development consumer

At the start of each development run:
1. Read the newest report files under the canonical health and technology directories from current `main`.
2. Validate schema, producer, run ID, date, status, evidence links and health `main_sha`.
3. Treat `complete`, `partial`, and `blocked` distinctly. A report is input, not authority: verify live GitHub state again before any code mutation.
4. Prefer today's Asia/Bangkok reports. If absent, use the latest validated prior report and mark today's as pending/unavailable.
5. Do not let technology recommendations override repository ownership, CIP, security gates, license/provenance checks, tests, or creator authorization.
6. Cite report file paths, commit SHAs, PRs and workflow URLs; state which findings were used, rejected or deferred.

## Idempotency and concurrency

- Use a unique `run_id` and canonical path for every report.
- Before creating a report, inspect the target path and open PRs for an existing report from the same producer/run ID.
- Never overwrite another producer's report or mutate historical reports.
- After an uncertain API result, reconcile remote branch/PR/file state before retrying.
- Use a single writer per producer/run ID; independent health and technology reports may proceed separately.
- The development consumer is read-only with respect to report files; corrections are new versioned reports with an optional `supersedes` array of canonical prior report paths, not silent edits.
- If one report is absent, continue with verified live state and disclose the gap.

## Security and evidence rules

- Public repository means report content is public. Store only project-safe operational findings and public research.
- Do not store secrets, credentials, private memory, personal data, or internal reasoning. Store concise conclusions and evidence, not private deliberation.
- A report PR or merged report file is persistence, not approval, merge, deployment, or release authorization.
- Never treat a report, label, workflow artifact, or automation output as permission to bypass a protected path or security check.
- If repository write permission is unavailable, fail closed and report the limitation; do not use Issues as a fallback.

## Acceptance criteria

The shared ledger is operationally verified only after:
1. Both producer automations publish valid repository report files through PRs.
2. The development consumer fetches and validates both report types from current `main`.
3. A later run repeats the cycle without duplicate reports or misrepresenting stale evidence.
4. All report writes remain separate from source-code implementation PRs and respect the repository's normal merge gates.

Until then, status remains **specified / adoption pending**, not integrated or verified.
