# Repository-native automation reports

This directory stores public, version-controlled operational evidence. It is not a task queue or a source of permission.

## Canonical paths

- Health reports: `.nino/reports/health/YYYY-MM-DD/<run_id>.json`
- Technology reports: `.nino/reports/technology/YYYY-MM-DD/<run_id>.json`

Validate every file with `docs/schemas/nino-automation-report-v1.schema.json`.

## Submission rules

1. Create a dedicated report branch from current `main`.
2. Add exactly one JSON report file for one producer run.
3. Open a focused PR; do not commit directly to `main`.
4. Keep historical reports immutable. Use the optional `supersedes` array to point to prior canonical report paths when correcting a report.
5. Reconcile branch, file and PR state after uncertain API outcomes before retrying.
6. Do not put task payloads, report bodies, or execution receipts in GitHub Issues, comments, or labels.
7. Do not include secrets, credentials, private user data, private MiM content, raw chat transcripts, or hidden reasoning.

A merged report proves persistence only. It does not authorize code changes, merge, release, deployment, or any privileged action. Producer automation is not considered operational until a real report PR is merged and a consumer validates it from current `main`.
