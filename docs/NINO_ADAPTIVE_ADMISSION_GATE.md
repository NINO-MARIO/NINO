# NINO Adaptive Admission Gate

Status: Phase 1 policy primitives are implemented. A trusted post-metadata parallel-gate scheduler and workflow integration are proposed in this candidate branch; they are not active on main until independently reviewed, approved, and promoted. No promotion adapter is implemented.

## Purpose

Provide one risk-adaptive admission policy for direct-to-main candidate promotion. GitHub remains the source of repository identity, commit objects, branch refs, workflow execution, and remote history. NINO adds repository-specific impact analysis and evidence requirements; neither side is treated as proof of correctness by itself.

This design extends the existing `tools/check.js`, `tools/ci-gate.sh`, `tools/verify-all.sh`, Script Water Treatment, and capability-map work. It must not create a parallel general-purpose test runner or duplicate existing checks.

## Candidate lifecycle

1. **Candidate preparation** — create a short-lived candidate branch from an exact current `main` SHA. The candidate is not a PR and must not write to `main`.
2. **Fast gate** — run cheap deterministic checks first: syntax, JSON, file-role coverage, generated-file consistency, and duplicate/necessity checks already provided by repository tooling.
3. **Parallel gate** — run independent architecture, capability, security-scope, regression-scope, and targeted test checks concurrently where their inputs do not depend on one another.
4. **Deep gate** — add runtime, permission-boundary, credential, Android, and independent-review checks when the changed paths or dependency graph touch high-risk surfaces.
5. **Evidence evaluation** — bind every result to the exact base SHA, candidate head SHA, current main SHA, and a digest of the reviewed diff. Missing, skipped, stale, or mismatched required evidence is not a pass.
6. **Atomic promotion** — only after acceptance, move `main` to the candidate commit using a non-force fast-forward update with an expected old SHA. If main advanced, stop and rebuild/retest the candidate against the new base. Never force-update or rewrite history.

## Risk tiers

| Tier | Default scope | Required approach |
|---|---|---|
| Fast | Documentation-only changes | Common deterministic checks and file-role/generated-file checks |
| Standard | Ordinary source, tests, configuration, and tools | Fast checks plus architecture, capability, security-scope, regression, and targeted tests |
| Deep | Security, credentials, permissions, native bridge, Android runtime, workflow, release/update, or unknown path classes | Standard checks plus deep security, runtime compatibility, and independent review |

The classifier is intentionally conservative: unknown path classes are Deep, not Fast. Deep requirements cannot be downgraded by a candidate-authored label. A trusted dependency-impact map may raise a tier; it must never lower a tier without independently validated evidence.

## Evidence and cache rules

- Evidence is immutable and keyed by the exact commit/diff inputs and gate version.
- A result for a different head SHA, base SHA, diff digest, policy version, or dependency input is stale.
- Cache reuse is allowed only for deterministic gates whose complete input fingerprint matches exactly.
- Never reuse an LLM judgement as a correctness certificate. AI reviews are advisory evidence; source inspection, executable tests, and reproducible observations remain necessary.
- A skipped required gate is not a pass.
- A green GitHub workflow is one evidence source, not an automatic ACCEPT decision.
- A candidate-authored test cannot independently certify the behavior introduced by the same candidate.

## Outcomes

- **ACCEPT** — all required evidence is complete, current, and independently supportable; candidate may be promoted.
- **QUARANTINE** — evidence is missing, stale, ambiguous, or a required check is inconclusive; candidate remains outside main.
- **REJECT** — the change is unnecessary, duplicative, violates policy, or has a confirmed unacceptable defect.

## Phase 1 implementation boundary

`tools/admission-policy.js` provides pure, deterministic risk classification and stale-evidence rejection. The candidate implementation adds `tools/admission-scheduler.js`, which is designed to run from the trusted `main` checkout after the existing focused tests, trusted Water Treatment, and generated-metadata phase have completed.

The scheduler runs only the two independent post-metadata groups in parallel:
- strict repository checks, non-browser CI, and Android core tests;
- Android Gradle unit tests.

This ordering is deliberate: Water Treatment and focused tests remain mandatory preflight gates, and trusted metadata regeneration remains between preflight and parallel final gates. The scheduler verifies exact candidate/base/main SHAs, checks that candidate worktree changes are limited to the trusted generated-metadata allowlist, snapshots the generated-workspace content around the parallel gates, rejects missing/skipped/duplicate/failing evidence, and writes a bounded exact-SHA evidence record outside both worktrees. It never promotes refs.

The existing trusted workflow on `main` is still the active production workflow until this candidate's workflow integration is independently reviewed, explicitly approved, and promoted. The current candidate branch's successful admission run validates its code and tests using the existing trusted workflow; it does **not** prove that the new scheduler is already active as the trusted orchestrator.

It does **not** yet:
- fetch and independently verify GitHub compare/check-run evidence beyond the workflow's exact-SHA checkout and gate results;
- build a dependency-impact graph;
- store or reuse content-addressed evidence cache entries;
- obtain a confirmed independent Claude session review or owner decision;
- update the `main` ref or perform promotion.

Do not describe this candidate implementation as a complete automated admission or promotion system until the trusted workflow is active on main and a fresh candidate run proves every phase on the same exact SHA.

## Safety invariants

- PR #205 and immutable ancestor `f562900cbbc67c802f9220d23c72e933d97a62ba` remain untouched.
- Remote Git history is preserved; no force push, history rewrite, or remote pruning.
- Candidate branches are disposable workspaces only; no PR is required.
- Promotion must use exact expected-SHA compare-and-swap semantics and fast-forward only.
- If the expected main SHA changes, promotion stops and relevant gates rerun.
- Existing `tools/merge-guard.js` remains a legacy PR compatibility check until a separately verified replacement covers its use cases; it must not be mistaken for the direct-promotion gate.
- Do not claim APK/runtime deployment from repository policy or documentation changes.

## Next phases

1. **Trusted workflow activation:** review the candidate workflow integration, obtain explicit owner approval, promote it without rewriting history, then run a fresh candidate against the new main SHA. Do not treat candidate-branch tests as proof that the modified workflow is already active.
2. **GitHub evidence collector:** independently verify changed paths, workflow/check-run conclusions, exact SHAs, and diff digest against GitHub's API.
3. **Dependency impact:** derive affected consumers from repository-owned manifests and verified imports; unknown edges raise risk.
4. **Evidence ledger/cache:** persist content-addressed evidence with policy version, exact inputs, tool versions, result, and source. Reuse only exact deterministic matches.
5. **Promotion adapter:** implement non-force expected-SHA fast-forward update, then verify resulting main SHA and trigger push workflows. No PR API is involved.
6. **Independent evaluation:** obtain a real independent review and test false-pass, stale evidence, concurrent main updates, missing checks, path-classification bypass, and candidate-authored test manipulation.

A phase is not complete until its implementation, tests, exact-SHA execution evidence, and known limitations are recorded.
