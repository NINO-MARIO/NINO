# NINO Adaptive Admission Gate

Status: The trusted post-candidate controller is operational and was verified by post-merge smoke run `50722438378` on 2026-12-21. Its exact-SHA evidence artifact reports `accepted: true` for candidate `4fe99a46f5a59c8605009c0f01c3ab54c170c8ba` against main `693b1bc2d3e5ddceb96d9f5cfc5c69aa297638b2`. The controller does **not** promote or merge `main`. An ACCEPT candidate is eligible to enter the normal non-draft PR lifecycle; `pull_request` and `synchronize` checks must pass on the exact PR head before a merge commit can enter `main`. A partial static dependency-impact analyzer is included; a durable evidence ledger/cache, full capability regression, and PR handoff automation remain incomplete.

## Purpose and reuse

Provide one risk-adaptive admission policy for candidate changes. Extend the existing `tools/check.js`, `tools/ci-gate.sh`, `tools/verify-all.sh`, Script Water Treatment, PR #205 capability map, and GitHub Actions evidence. Do not create a parallel general-purpose test runner or duplicate existing checks.

GitHub is authoritative for repository identity, commit objects, branch refs, workflow runs, and remote history. Repository policy classifies impact and defines evidence requirements. Neither a green candidate-controlled workflow nor an AI judgement alone proves correctness.

## Current trust boundaries

### Candidate Admission workflow: trigger only

`.github/workflows/terminal-agent-candidate-admission.yml` is triggered by pushes to `candidate/**`. Its workflow definition and candidate-side checks are candidate-controlled. It has read-only repository permissions. Its completion is only a trigger for the default-branch controller; its pass/fail result is **not** an acceptance authority.

If a candidate changes or removes this workflow so the trusted controller is not triggered, no trusted ACCEPT evidence is produced. This is fail-closed.

### Default-branch metadata writer

`.github/workflows/terminal-agent-generated-metadata.yml` runs from the default-branch workflow definition after any completed same-repository candidate push run, regardless of the candidate workflow conclusion.

The writer:

1. Re-fetches the source run from GitHub and verifies run ID, workflow path, event, repository, branch, and exact source head SHA.
2. Checks out the exact candidate commit and trusted `main`; requires the candidate to descend from the exact current main SHA.
3. Re-runs the trusted default-branch `house/build.js --write`, `tools/make-now.js`, and `tools/make-manifests.py` against the exact candidate checkout. The House builder receives the minimum GitHub read context needed to collect repository facts. It never downloads or trusts candidate-produced artifact contents.
4. Restricts changes to the fixed generated metadata allowlist, including `house/state.json`, checks symlinks and unexpected paths, re-checks both remote refs, and uses a non-force push to the candidate branch only.

This is the only job with `contents: write`. It does not execute candidate scripts, promote code, or update `main`. The generated House snapshot records the exact pre-metadata candidate SHA.

### Trusted static admission

After metadata regeneration, `trusted-static-admission` checks out the exact resulting candidate SHA and the trusted default branch. It independently verifies the source run and current refs, calculates a SHA-256 digest of the exact base-to-head diff, then runs:

- trusted-main `tools/dependency-impact.js` against the exact base/head diff, recording mapped consumers, unmapped source paths, risk tier, and a report digest;
- trusted-main `tools/script-filter.js` against the candidate tree, including immutable PR #205 baseline, script admission records, regression wiring, and capability-map preservation;
- trusted-main `tools/check.js --strict` against the candidate tree;
- trusted-main NOW and manifest generators in check mode / regeneration mode, then fails if committed generated outputs differ.

Candidate JavaScript is parsed and inspected by trusted checker code; candidate scripts are not executed in this static job.

### Credential-isolated regression

`trusted-regression` runs on a separate runner with read-only repository permissions and no write credential persistence. It copies test harnesses from trusted main and runs them against candidate modules in a temporary test workspace. It covers the Script Water Treatment contract, admission-policy contract, and Terminal Agent workspace contract. It also runs Android local unit tests against the exact candidate tree.

Candidate module/build code can execute only in this separate test job; it cannot modify the trusted static job or the metadata writer job. This is not a claim that every PR #205 capability test has already been executed on every candidate.

### Exact-SHA evidence

`trusted-evidence` accepts only when the metadata writer, trusted static admission, and trusted regression jobs succeed. It re-checks the source run and current remote branch/main SHAs, then emits a workflow artifact containing the source run ID, source head, final candidate head, base main SHA, diff digest, gate outcomes, and acceptance result. The artifact is retained for 14 days; it is an auditable run record, **not** a durable evidence ledger or cache.

The static and regression jobs are independent after metadata generation and run in parallel through the GitHub Actions job graph. No custom scheduler is needed for these two groups.

## What remains incomplete

- The controller does not promote or merge candidates into `main`.
- There is no durable, content-addressed evidence ledger/cache; workflow artifacts expire.
- Dependency impact is a partial static graph: it follows resolvable CommonJS/ESM imports, unique repository-owned Kotlin imports, HTML script entrypoints, and existing skill-manifest relationships. Dynamic imports, reflection, dependency injection, runtime call paths, and every non-code manifest are not inferred; unmapped source paths are reported as unknown. It informs risk/evidence but is not yet a complete runtime impact proof.
- The current regression suite is focused; it does not execute every test named by the PR #205 capability map.
- Runtime/device integration, release signing, OTA publication, and APK publication are not part of this admission controller.
- A candidate can delay or prevent its own trigger workflow from completing; this is a denial-of-service limitation, not a path to trusted acceptance.

## Candidate lifecycle target

1. **Prepare** — create a candidate from an exact current `main` SHA. Candidate branches never write to `main`.
2. **Trigger** — candidate workflow completion requests trusted evaluation; its own conclusion is not trusted.
3. **Regenerate** — trusted default-branch code regenerates only allowlisted metadata.
4. **Preflight and classify** — trusted Script Water Treatment and static checks validate the exact candidate; unknown paths are Deep and candidate labels cannot downgrade risk.
5. **Parallel validation** — run independent trusted static and credential-isolated regression groups, preserving individual outcomes and skipped states.
6. **Evaluate** — accept only complete, current, reproducible evidence bound to base SHA, candidate SHA, main SHA, diff digest, policy version, and tool version.
7. **Promote** — submit an ACCEPT candidate as a normal non-draft Pull Request into `main`. Require `pull_request` and `synchronize` checks against the exact PR head SHA, including Static Gate, CODEMAP, required regression, and trusted evidence. Merge with a merge commit only after all required checks pass; verify the resulting merge SHA on `main`. If `main` moves, merge the new `main` into the PR branch without rewriting history, then rerun exact-head checks. Never write directly to `main`, force-update, rebase, or rewrite shared history.

## Risk tiers

| Tier | Default scope | Required approach |
|---|---|---|
| Fast | Documentation-only changes | Common deterministic checks and file-role/generated-file checks |
| Standard | Ordinary source, tests, configuration, and tools | Fast checks plus architecture, capability, security-scope, regression, and targeted tests |
| Deep | Security, credentials, permissions, native bridge, Android runtime, workflows, release/update, or unknown paths | Standard checks plus deep security and runtime-compatibility checks |

Independent human or AI review may be requested as advisory input, but it is **not a mandatory merge gate**. The owner has disabled cross-Issue/PR independent-review dependencies. This does not waive deterministic security, provenance, regression, or runtime checks.

## Evidence and cache rules

- Evidence is immutable and keyed by exact commit/diff inputs, policy version, dependency inputs, and gate/tool version.
- A result for a different head SHA, base SHA, diff digest, policy version, or dependency input is stale.
- Cache reuse is allowed only for deterministic gates whose complete input fingerprint matches exactly.
- Never reuse an LLM judgement as a correctness certificate. Reviews are advisory; source inspection, executable tests, and reproducible observations remain necessary.
- A skipped required gate is not a pass.
- A green candidate-controlled workflow is not an automatic ACCEPT decision.
- Candidate-authored tests cannot independently certify behavior introduced by that same candidate.

## Outcomes

- **ACCEPT** — all required trusted evidence is complete, current, and reproducible; candidate may be submitted as a normal non-draft PR and must pass the separate PR exact-head checks before merge.
- **QUARANTINE** — evidence is missing, stale, ambiguous, or inconclusive; candidate remains outside main.
- **REJECT** — the change is unnecessary, duplicative, violates policy, or has a confirmed unacceptable defect.

## Implemented policy boundary

`tools/admission-policy.js` provides pure deterministic path classification and evidence-metadata validation. Deep classification requires `security-deep` and `runtime-compatibility`; independent review is advisory, not a required gate.

Script Water Treatment remains the mandatory script admission layer. It verifies the immutable PR #205 tree, requires explicit admission records for changed scripts, checks regression wiring, preserves mapped ancestor capabilities, and fails closed on missing or stale evidence. PR #267 wires its regression suite into the House workflow. The trusted controller now executes focused tests, but full runtime coverage of every mapped capability remains future work.

## Safety invariants

- PR #205 and immutable ancestor `f562900cbbc67c802f9220d23c72e933d97a62ba` remain untouched.
- Preserve remote Git history; no force push, history rewrite, or remote pruning.
- Candidate branches are workspaces only; no candidate-side operation may update `main`.
- Promotion to `main` must occur through a verified non-draft PR and merge commit; direct ref updates and fast-forward bypasses are not the delivery path.
- If the expected main SHA changes, promotion stops and affected gates rerun.
- Existing `tools/merge-guard.js` remains a legacy PR compatibility check until a separately verified replacement covers its use cases.
- Do not claim APK/runtime deployment from policy, workflow, or documentation changes.

## Remaining phases

1. **Complete dependency impact** — extend the current source-evidenced graph to additional repository-owned manifests and verified runtime boundaries; keep unknown edges explicit and risk-elevating.
2. **Full capability regression** — use the PR #205 capability map to run all applicable trusted tests, with explicit coverage for gaps and unsupported runtime paths.
3. **Evidence ledger/cache** — persist content-addressed evidence with policy/tool versions, exact inputs, result, and source. Reuse only exact deterministic matches.
4. **PR handoff automation** — if automated promotion is later authorized, create/update a normal PR, observe `pull_request`/`synchronize` checks on its exact head, and merge only with the approved merge-commit method after all gates pass. Do not implement a direct-to-main or fast-forward bypass.
5. **Adversarial evaluation** — test false-pass, stale evidence, concurrent main updates, missing/skipped checks, path-classification bypass, candidate-authored test manipulation, metadata-writer path attacks, and runner isolation.

A phase is complete only when implementation, regression tests, exact-SHA execution evidence, and known limitations are recorded.
