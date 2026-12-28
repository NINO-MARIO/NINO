# workflow-quality
เมื่อสร้าง แก้ ตรวจ หรือเตรียมรวม GitHub Actions workflow ให้ใช้ Actionlint และ zizmor ตามหลักฐาน exact-head

## Purpose and activation

Use this skill whenever a task creates, edits, reviews, troubleshoots, consolidates, or prepares to merge GitHub Actions workflows under `.github/workflows/**`, or
changes the NINO workflow-quality gate.

This skill teaches the repository operator how to use the two tools already provisioned by `.github/workflows/workflow-quality.yml`. It is a reusable repository
instruction, not a change to model weights, hidden reasoning, account tools, or a claim that a local executable is installed in every session.

Read alongside:
- [NINO Extended CI Toolchain](../../../../docs/CI_EXTENDED_TOOLCHAIN.md)
- [ChatGPT Tools Lane](../../../../docs/CHATGPT_TOOLS_LANE.md)
- [GitHub Ops](../github-ops/Skill.md)
- [Verify Loop](../../../code/review/verify-loop/Skill.md)

## Capability boundaries

- **Actionlint** checks workflow YAML structure, expressions, action inputs/outputs, and supported workflow contracts. Optional ShellCheck/Pyflakes integrations apply
  only when enabled. It cannot prove live runner behavior, runtime permissions, or application builds.
- **zizmor** performs static security analysis of collected GitHub Actions workflow definitions and supported repository inputs. It cannot prove runtime behavior, secret
  values, actual token grants, branch protection, or exploitability in a deployed context.

Treat findings as evidence to investigate, not as an automatic instruction to rewrite files. Keep source facts, static findings, runtime results, and policy decisions distinct.

## Standard operating sequence

1. **Resolve the live target.** Identify repository, PR, branch, base SHA, head SHA, changed workflow paths, active PR owners, dependencies, and current exact-head
   checks. Re-fetch immediately before writing.
2. **Inspect the current toolchain.** Read `.github/workflows/workflow-quality.yml`, `docs/CI_EXTENDED_TOOLCHAIN.md`, and this skill. Confirm the pinned tool versions and
   actual invocation; never assume a newer CLI option exists.
3. **Run Actionlint first.** On a checkout with the pinned version, run:
   ```bash
   actionlint -color
   ```
   With the current NINO baseline, the workflow intentionally isolates workflow validation from the runner's optional ShellCheck subprocess:
   ```bash
   actionlint -shellcheck= -color
   ```
   The empty `-shellcheck=` value disables only Actionlint's ShellCheck integration. It does not disable Actionlint's workflow checks. If shell scripts changed, run
   ShellCheck separately against the changed scripts using the repository's supported version/tool path, and report that result separately. Do not interpret the isolated
   Actionlint pass as ShellCheck coverage.
4. **Run zizmor.** For workflow-only auditing:
   ```bash
   zizmor --collect=workflows --format=plain .github/workflows
   ```
   For GitHub Actions annotations in CI:
   ```bash
   zizmor --collect=workflows --format=github --min-severity=medium .github/workflows
   ```
   NINO currently uses `--no-exit-codes` during baseline collection. This keeps findings visible while not making every pre-existing finding a blocking exit. It does not
   mean “no findings” or “security passed”. Tool, parsing, or execution failures must remain visible.
5. **Review each finding.** Capture rule ID, severity, file/line, triggering source, attacker-controlled inputs, event context, permissions, token exposure, action
   pinning, and realistic exploit preconditions. Open the rule's official explanation before deciding.
6. **Choose a narrow disposition.** Fix a confirmed issue at its source; add a regression test or focused static assertion where practical. If a finding is a justified
   false positive or intentional pattern, use the narrowest documented ignore with a reason and review date. Avoid global ignores, blanket suppressions, and speculative
   rewrites.
7. **Re-run both tools.** Verify that the targeted finding is resolved and no new findings were introduced. Preserve unrelated findings in the report.
8. **Verify CI on the exact commit.** Fetch the workflow run and job logs for the current PR head SHA. A green run on an older SHA is stale. Distinguish queued,
   in-progress, success, failure, skipped, cancelled, missing, and stale.
9. **Apply repository promotion gates.** Continue through the existing PR review, dependency, trusted-admission, required-check, and owner-authorization rules. These
   tools do not grant merge or release permission.
10. **Record durable learning.** Add concise reusable observations to this skill's `notebook.md`; update the toolchain document only when the operating contract changes.

## NINO CI installation and invocation

The dedicated workflow:
- runs for workflow-definition or zizmor-policy changes, manual dispatch, and the configured main-branch path trigger;
- pins Actionlint and zizmor versions;
- verifies the Actionlint release archive against the publisher checksum file;
- installs zizmor into an isolated Python virtual environment;
- uses GitHub annotations at medium severity and the current baseline exit-code policy;
- has `contents: read`, checkout credentials are not persisted, and it does not need secrets, write permissions, or SARIF upload;
- stays separate from the browser, Android, CodeQL, Trivy, House, Terminal Agent, and service-container lanes.

Do not add the tools to the Android app runtime or install them globally on every CI job. They are repository/CI quality tools, not NINO production dependencies.

## Android emulator renderer and protected workflow mirror

When diagnosing Flux-Sim, read the full runner log and identify whether the emulator reached `sys.boot_completed=1` before the failure:
- If boot completed and later logs show graphics-buffer/texture errors followed by ADB `error: closed`, treat this as a renderer/transport failure hypothesis, not a boot-timeout failure. Do not extend boot timeouts without evidence that boot itself is late.
- A renderer patch should be minimal and should be validated from the actual emulator launch command in the new job log (for example, confirm the intended `-gpu software` argument is present). A patch file or mirrored copy is not proof that the protected workflow has adopted it.
- Keep `android/ci/android-sim.yml` byte-for-byte identical to the protected `.github/workflows/android-sim.yml`. Where repository policy reserves `.github/workflows/**` for owner upload, prepare the smallest patch under `android/ci/`, but do not edit the protected source through an alternate API path or report the patch as active.
- Preserve existing ADB/boot bounds unless a new failure trace specifically implicates the corresponding timeout. A timeout increase cannot repair a renderer crash after successful boot.

## Findings and failure interpretation

- **Actionlint syntax/contract error:** inspect the exact file and line; fix the workflow definition, then rerun Actionlint.
- **Actionlint ShellCheck finding:** determine whether the ShellCheck integration was enabled. If the current isolated command was used, ShellCheck was not run. Route
  shell findings to a separate ShellCheck review.
- **zizmor finding:** identify the exact rule and threat preconditions; evaluate workflow event, trust boundary, expressions, permissions, and checkout behavior. Do not
  suppress merely to turn the check green.
- **zizmor no-exit-codes run succeeds:** this means the audit process completed under baseline mode; it does not mean there were zero findings.
- **Tool download/checksum/install failure:** classify as infrastructure/tool setup failure, not a source-code finding. Do not silently fall back to an unpinned binary.
- **Workflow run absent or queued:** report pending/missing evidence; do not infer a pass.
- **Only an old SHA passed:** rerun or obtain exact-head evidence before calling the change verified.

## Baseline-to-enforcement progression

1. Establish the exact current findings baseline and group duplicates by root cause.
2. Fix high-impact and clearly actionable risks first, keeping diffs narrow.
3. Add regression coverage for recurring patterns.
4. Review remaining exceptions with rule-specific rationale and expiry/review date.
5. Tighten the exit policy only after the baseline is understood and the repository can sustain it without hiding unresolved issues.
6. Keep a visible record of which severities are advisory and which are blocking.

Do not change the severity threshold or remove `--no-exit-codes` as a side effect of an unrelated workflow edit. Treat enforcement changes as a separately reviewed policy decision.

## Official references

- Actionlint usage: https://github.com/rhysd/actionlint/blob/v1.7.12/docs/usage.md
- Actionlint checks: https://github.com/rhysd/actionlint/blob/v1.7.12/docs/checks.md
- zizmor quickstart: https://docs.zizmor.sh/quickstart/
- zizmor usage and exit codes: https://docs.zizmor.sh/usage/
- zizmor GitHub Actions integration: https://docs.zizmor.sh/integrations/

## Completion checklist

- [ ] Live PR base/head and changed paths were reconciled.
- [ ] Tool versions and actual invocation were confirmed from repository source.
- [ ] Actionlint result recorded, including whether ShellCheck integration was enabled.
- [ ] zizmor findings reviewed and classified; baseline success not confused with zero findings.
- [ ] Any fix has focused regression evidence.
- [ ] Exact-head CI result re-fetched after the final commit.
- [ ] Existing PR/merge/release gates remain intact.
- [ ] Durable lessons added to notebook when useful.
