# NINO Adaptive Admission Gate

Status: Phase 1 policy primitives exist. This branch hardens generated-metadata handling and aligns deep-risk policy with the owner's review-gate decision. A complete trusted admission controller, evidence ledger, and main-promotion adapter are **not implemented**.

## Purpose and reuse

Provide one risk-adaptive admission policy for candidate changes. Extend the existing `tools/check.js`, `tools/ci-gate.sh`, `tools/verify-all.sh`, Script Water Treatment, PR #205 capability map, and GitHub Actions evidence. Do not create a parallel general-purpose test runner or duplicate existing checks.

GitHub is authoritative for repository identity, commit objects, branch refs, workflow runs, and remote history. Repository policy classifies impact and defines evidence requirements. Neither a green workflow nor an AI judgement alone proves correctness.

## Current trust boundaries

### Candidate Admission workflow

`.github/workflows/terminal-agent-candidate-admission.yml` is triggered by pushes to `candidate/**`. Its workflow definition and candidate-side checks are candidate-controlled. The current job has read-only repository permissions; it is useful validation evidence, but it is **not a trusted root of authority** and must not authorize main promotion.

### Generated metadata writer

`.github/workflows/terminal-agent-generated-metadata.yml` runs from the default-branch workflow definition after a successful candidate admission run. Its hardened behavior is:

1. Accept only a same-repository `push` run on a `candidate/**` branch.
2. Re-fetch the run from GitHub and verify its workflow path, event, conclusion, repository, branch, head SHA, and run ID.
3. Check out the exact candidate SHA and trusted `main`; require the candidate to descend from the exact current main SHA.
4. Re-run only the trusted `tools/make-now.js` and `tools/make-manifests.py` from the trusted checkout against the candidate tree. It does not download or trust candidate-produced artifacts.
5. Permit changes only to the fixed generated metadata allowlist, then re-check both remote refs and push a non-force metadata commit to that candidate branch.

This writer does **not** promote code, update `main`, certify candidate tests, or commit `house/state.json`. A successful candidate workflow can trigger metadata regeneration, but it cannot make candidate-authored artifacts authoritative. The job's `contents: write` permission is limited to this metadata-writing job; the candidate validation job remains read-only.

### What is not yet trusted or complete

- The candidate workflow itself can still be modified by a candidate branch. A future trusted default-branch controller must independently validate changed paths and gate-authority files before executing candidate code.
- No active main-branch scheduler currently proves that all independent checks run in parallel. A scheduler proposed only on a draft branch is not active production behavior.
- There is no complete GitHub check-run collector, content-addressed evidence ledger/cache, dependency-impact graph, or main-promotion adapter.
- The metadata writer is a bounded generated-file writer, not an admission or release system.

## Candidate lifecycle target

1. **Prepare** — create a candidate from an exact current `main` SHA. Candidate branches never write to `main`.
2. **Preflight** — use existing syntax, JSON, file-role, generated-file, necessity, duplicate, and Script Water Treatment checks.
3. **Risk classification** — classify every changed path using trusted policy. Unknown paths are Deep; candidate labels cannot downgrade risk.
4. **Run independent gates** — parallelize only checks with independent inputs; preserve dependencies and explicit skipped/failed states.
5. **Collect evidence** — bind each result to exact base SHA, candidate head SHA, current main SHA, diff digest, policy version, and tool version.
6. **Evaluate** — ACCEPT only complete, current, reproducible evidence; otherwise QUARANTINE or REJECT.
7. **Promote** — only a future explicitly authorized adapter may fast-forward `main` using expected-SHA compare-and-swap. If main moves, stop and rebuild/retest. Never force-update or rewrite history.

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
- A green GitHub workflow is one evidence source, not an automatic ACCEPT decision.
- Candidate-authored tests cannot independently certify behavior introduced by that same candidate.

## Outcomes

- **ACCEPT** — all required evidence is complete, current, and independently supportable; candidate may be considered for promotion.
- **QUARANTINE** — evidence is missing, stale, ambiguous, or inconclusive; candidate remains outside main.
- **REJECT** — the change is unnecessary, duplicative, violates policy, or has a confirmed unacceptable defect.

## Implemented policy boundary

`tools/admission-policy.js` provides pure deterministic path classification and evidence-metadata validation. Deep classification requires `security-deep` and `runtime-compatibility`; independent review is advisory, not a required gate.

Script Water Treatment remains the mandatory script admission layer. It verifies the immutable PR #205 tree, requires explicit admission records for changed scripts, checks regression wiring, preserves mapped ancestor capabilities, and fails closed on missing or stale evidence. PR #267 wires its regression suite into the House workflow; that does not mean every runtime capability has direct coverage.

## Safety invariants

- PR #205 and immutable ancestor `f562900cbbc67c802f9220d23c72e933d97a62ba` remain untouched.
- Preserve remote Git history; no force push, history rewrite, or remote pruning.
- Candidate branches are workspaces only; no candidate-side operation may update `main`.
- Promotion must use expected-SHA compare-and-swap and fast-forward only.
- If the expected main SHA changes, promotion stops and affected gates rerun.
- Existing `tools/merge-guard.js` remains a legacy PR compatibility check until a separately verified replacement covers its use cases.
- Do not claim APK/runtime deployment from policy, workflow, or documentation changes.

## Remaining phases

1. **Trusted evidence controller** — default-branch code validates repository/run identity, exact changed paths, workflow/check-run conclusions, and diff digest before candidate-controlled code can influence an ACCEPT decision.
2. **Dependency impact** — derive affected consumers from repository-owned manifests and verified imports; unknown edges raise risk.
3. **Gate scheduler** — reuse existing checks, parallelize independent work, preserve dependencies, and emit per-gate evidence bound to exact SHAs.
4. **Evidence ledger/cache** — store content-addressed evidence with policy/tool versions, exact inputs, result, and source; reuse only exact deterministic matches.
5. **Promotion adapter** — implement non-force expected-SHA fast-forward update, then verify the resulting main SHA and trigger push workflows. No PR API is required.
6. **Adversarial evaluation** — test false-pass, stale evidence, concurrent main updates, missing/skipped checks, path-classification bypass, candidate-authored test manipulation, and metadata-writer path attacks.

A phase is complete only when implementation, regression tests, exact-SHA execution evidence, and known limitations are recorded.

<!-- temporary candidate admission trigger; removed after validation -->
