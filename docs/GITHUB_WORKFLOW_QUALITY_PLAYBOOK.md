# NINO GitHub Workflow Quality Playbook

## Why this exists

This playbook describes how NINO's repository operators use Actionlint and zizmor as complementary checks. It is an operational companion to `skills/system/repo-self/workflow-quality/Skill.md`, not a replacement for existing CI or merge policy.

## Tool responsibilities

### Actionlint

Use Actionlint as the first static validation pass for GitHub Actions workflow files. It checks workflow structure, expressions, and action contracts. The current NINO job pins Actionlint 1.7.12 and verifies the downloaded archive against the publisher's checksum file.

Commands on a checkout with the pinned executable:

```bash
actionlint -color
```

For NINO's current isolated workflow baseline:

```bash
actionlint -shellcheck= -color
```

Actionlint normally integrates with ShellCheck when available. NINO currently disables only that optional subprocess in this focused gate because the first baseline exposed pre-existing ShellCheck findings in unrelated workflows. Run ShellCheck separately when shell scripts change; never claim it was covered by the isolated Actionlint command.

### zizmor

Use zizmor to statically audit GitHub Actions security patterns:

```bash
zizmor --collect=workflows --format=plain .github/workflows
```

The CI workflow uses GitHub annotations:

```bash
zizmor --collect=workflows --format=github --min-severity=medium --no-exit-codes .github/workflows
```

The current `--no-exit-codes` setting is an explicit baseline policy: findings are still emitted, but finding severity alone does not fail the job while the existing workflow estate is triaged. It is not a clean-scan assertion. Tool/runtime failures remain failures.

## How to act on results

1. Bind every result to the exact source SHA and workflow run.
2. Read the exact rule explanation and inspect the affected workflow's event, trust boundary, expression data, permissions, token exposure, and referenced action.
3. Separate a confirmed security issue, a justified exception, a false positive, and an infrastructure/tool failure.
4. Fix at the narrowest responsible boundary and add a regression check where feasible.
5. Re-run both tools on the changed checkout.
6. Re-fetch the exact-head GitHub Actions runs after the final commit.
7. Keep existing required checks, trusted PR admission, branch dependencies, and owner review intact.

Avoid global ignores, broad suppression, unpinned fallback downloads, and unrelated workflow rewrites. Do not use `--fix` automatically on a broad repository batch; review proposed changes as ordinary source diffs.

## Evidence semantics

| Observation | Correct interpretation |
|---|---|
| Actionlint exits 0 | Its enabled workflow checks passed for the scanned inputs; inspect whether ShellCheck was disabled |
| zizmor exits 0 with `--no-exit-codes` | Audit process completed; findings may still exist |
| zizmor emits annotations | Findings were reported; they still require triage |
| Job is queued/in progress | No final result yet |
| Run is green on a prior SHA | Historical evidence; not validation of the latest head |
| Download/checksum/install fails | Tool provisioning failure, not proof that source is clean or vulnerable |

## Resource and permission boundaries

- These tools belong in repository CI and developer workspaces that need workflow analysis; they are not NINO app runtime dependencies.
- Keep the focused workflow separate from browser/Android/CodeQL/Trivy/service-container jobs to avoid unnecessary runner fan-out.
- Preserve least privilege, pinned versions, checksum verification, isolated Python installation, and non-persisted checkout credentials.
- No token, signing key, deployment credential, or write permission is needed for the current static checks.
- Static analysis cannot prove live runtime safety, actual token scope, branch protection, or application behavior.

## References

- Actionlint: https://github.com/rhysd/actionlint
- zizmor quickstart: https://docs.zizmor.sh/quickstart/
- zizmor usage: https://docs.zizmor.sh/usage/
- zizmor integration: https://docs.zizmor.sh/integrations/
