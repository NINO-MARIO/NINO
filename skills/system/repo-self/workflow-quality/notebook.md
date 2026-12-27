# Workflow Quality Skill Notebook

Reusable observations only. Record exact SHA and run IDs in task state or PR evidence, not as timeless skill rules.

## 2026-12-24 — first Actionlint integration baseline

- Actionlint 1.7.12 checksum verification and binary execution succeeded in the first NINO workflow-quality run.
- Actionlint's default ShellCheck integration also surfaced existing informational/style/warning findings in unrelated workflows. The job therefore failed before zizmor ran.
- NINO isolated the first workflow-correctness baseline with `-shellcheck=`. This disables only the optional ShellCheck subprocess; it does not disable Actionlint
  workflow syntax/expression validation.
- ShellCheck remains a separate review surface. Never describe an Actionlint run with `-shellcheck=` as ShellCheck coverage.
- The first zizmor execution remains unverified until a later exact-head run reaches and completes its audit step.

## Operating lesson

A successful static-analysis process and a clean finding set are different claims. In baseline mode, preserve annotations and logs, triage findings, and only then propose
a blocking policy. Do not auto-ignore findings to improve the check color.

## Android Emulator failure triage

- A successful `sys.boot_completed=1` followed by ColorBuffer/texture errors and ADB `error: closed` is evidence to investigate the renderer/transport path first; increasing the boot deadline is not a root-cause fix.
- Confirm that the intended renderer option appears in the actual emulator command in the latest exact-head job log. A patch file, owner-upload instruction, or byte-identical mirror does not prove the protected workflow is using it.
- Keep the canonical workflow source and its repository mirror distinct: update the mirror only when the owner has updated the protected source, and verify byte equality afterward.
