# NINO Historical Integration Ledger

**สถานะเอกสาร:** Historical integration archive from the consolidation period, not the live PR queue. PR numbers, URLs, branch names, statuses, and SHAs in this file are preserved as historical audit metadata only. They must never be used as a current task selector, development base, rollback target, or instruction to reopen/recreate work. Discover current PRs and verify exact base/head SHAs and checks directly from GitHub before acting. Old `Open`/`Draft` labels and bootstrap notes are not current remote state.

วันที่ snapshot เดิม: 2026-12-22  
เป้าหมายในเวลานั้น: บันทึกการรวบรวมความสามารถจาก PR ที่เปิดอยู่และ PR เก่าที่ปิดแบบไม่ merge โดยรักษา immutable ancestor, historical integration checkpoint และประวัติการรวมงานในช่วงนั้น

## Immutable history and integration lane

- Immutable historical-ancestor merge commit: `f562900cbbc67c802f9220d23c72e933d97a62ba`. It remains in Git ancestry and is never rewritten.
- PR #290 merge commit / current main baseline at branch creation: `aabafd5ac3b337c99b3393808430bfdc492de7b2`. Keep this checkpoint for rollback/reference.
- PR #291 branch: `integration/nino-consolidation-291`, based directly on the recorded main SHA above.
- No force-push, reset, rebase of main, remote-ref deletion, or commit-history rewrite is part of this consolidation.

## Open PR disposition

| PR | Capability | Disposition in #291 or current main | Boundary / evidence |
|---|---|---|---|
| #212 | ChatGPT ↔ Claude continuity log, including Claude Entry 006 | Partially integrated; main contains Entries 001–005, but the unique Claude-authored Entry 006 on current PR #212 head `bb9a848c2cce9da7c412325cce7f038018e0cfc4` is not present on main | PR #212 is based on the old historical-ancestor head `a7803a4d1f890012ef8b53ec3b2833cced9d318e`. Keep open until Entry 006 is reviewed/imported as a historical append or the owner elects to archive it; do not overwrite earlier authors' entries. |
| #213 | Perspective Log and bounded call-budget primitives | Integrated in #291: `house/perspective-log.js`, tests, House test entrypoint | In-process advisory only; not a provider-call security boundary |
| #220 | APK metadata summary | Closed / Unmerged as superseded after verification | Both workflow mirrors on main contain the same signer-summary step using `NINO_APK_CERT_SHA256`; a PR comment records the evidence. |
| #224 | RepoScout/Multi-Brain audit and skill notebooks | Selected audit and notebook improvements integrated in #291; operator/plan docs updated with a fresh #291 status note | Stale generated `ai/manifest.json` was not copied; current status is explicitly marked proposed |
| #225 | Evidence-backed skill candidate matching | Integrated in #291 | Candidate matching is separate from reading/executing; no automatic skill execution |
| #226 | Context package expiry/newest-evidence validation | Integrated in #291 | Exact current-main implementation preserved and regression coverage retained |
| #227 | Deterministic Task Graph | Integrated in #291 | Structural/read-only graph only; no task claim, lease, dispatch, or worker execution |
| #228 | Worker Coordination v1 design | Integrated in #291 as `docs/WORKER_COORDINATION_V1.md` | Design-only; no autonomous dispatch or resource reservation |
| #245 | Same-task collaboration and fail-closed lane checker | #291 integrates the upgraded `lane-check.py`, `lanes.json` same-task contract, and offline self-test wired into House CI | Path groups are technical collision boundaries, not task ownership. Coordination was posted to Issue #204 (comment `7920481051`) and shared-path review was declared in Issue #166; posting is not acknowledgement. |
| #251 | Script Water Treatment, immutable-ancestor baseline, capability-to-test map, plus focused MiM/Android cancellation regressions | #291 integrates the all-main-PR trusted admission workflow, MiM uncertainty/cancellation regression, request-scoped `BridgeLlmCancellationRegistry` with JVM tests, and admission records for every changed script including exact ancestor capability-preservation IDs | Main's existing trusted admission workflow only triggers on `candidate/**` pushes. The new `pull_request_target` workflow is sourced from trusted main and starts protecting subsequent PR events after #291 merges; it cannot execute from its own unmerged workflow file. |
| #252 | NINO DEATH CODE and Repo Café documentation | NINO DEATH CODE integrated in #291 and linked from README | Repo Café image assets were not copied because their original bytes were not available in the text-only workflow |
| #253 | Terminal Agent 100-commit workspace | Workspace implementation already present on main; updated current behavior guide added in #291 | Main helper additionally supports candidate worktrees and trusted Script Water Treatment; remote history remains full |
| #255–#260 | Parallel admission scheduler, worktree/evidence hardening, and scheduler tests | Not integrated; no separate scheduler added | Current trusted workflow already verifies the source run, exact candidate/main SHAs, branch head, diff digest, clean worktrees and generated-path symlinks, then runs `trusted-static-admission` and `trusted-regression` as independent parallel jobs. The proposed scheduler repeats static/core and Android-unit gates and adds a separate evidence artifact; its canonical output-path protection only applies to that new artifact, which the current DAG does not need. Reconsider only if a measured gap remains after the existing job evidence is audited. |
| #261 | Replace candidate workflow's serial post-metadata steps with scheduler | Not integrated | The proposed scheduler is a candidate-workflow optimization and repeats gates already run by the trusted default-branch workflow. It does not replace the trusted `workflow_run` admission authority; the existing static and regression jobs already execute in parallel with independent exact-SHA evidence. |
| #262 | Bootstrap-only trusted post-metadata scheduler primitive | Not integrated | The current trusted workflow already has separate parallel static-admission and regression jobs plus SHA/diff/worktree verification. The bootstrap adds an extra local evidence JSON but no missing product/runtime capability; do not activate duplicate orchestration without a demonstrated gap and independent review. |
| #263 | APK metadata summary workflow fix plus generated House/manifest snapshot | Partially superseded; workflow change is already on main, but branch-specific `house/state.json` / `ai/manifest.json` snapshot was not copied | PR #263's state snapshot records candidate branch `candidate/android-apk-summary-fix-2026-12-21` and is stale for the current integration head. Do not copy its generated bytes; regenerate with the trusted metadata generator if a current snapshot is required. Keep open until that decision is resolved. |
| #264 | Admission-gate threat model, trusted-controller boundary, adversarial tests, and promotion hold | #291 ports the missing threat-model/adversarial/ownership sections into the current main document and corrects stale claims about candidate artifact copying | Main already had the current workflow/controller implementation and lifecycle sections, but not the full threat model. #291 documents the actual trusted metadata regeneration flow, the new all-PR Script Water Treatment gate, and remaining limits; do not copy PR #264's obsolete candidate-artifact claim. |
| #265 | Android lifecycle/shared LLM ownership | Closed / Unmerged as superseded after exact implementation review | Main has app-scoped LLM ownership, WebView-triggered NativeBridge disposal, bounded executor, cancellation-aware async work, disposed guard and request registry. A PR comment records the evidence; no stale branch code was merged. |
| #266 | Optional OpenAI Responses provider | Deferred / not integrated; keep source PR open | `gpt-6-luna` is a valid official Responses API model (https://developers.openai.com/api/docs/models/gpt-6-luna), but API usage is billed separately by token. Native Vault and the OpenAI-host allowlist are positive controls; the current call boundary has not proven that MiM personal memory is excluded or that text/image payloads require explicit per-request consent. Keep Gemini as the default; require a clear data-consent boundary and adult/guardian billing review before activation. Review note posted on PR #266 (comment `7920826798`). |
| #291 | Consolidation | Current integration PR; 150 commits ahead, 0 behind, 56 files, +3,695 / -176 at exact head `91511c6dcd058bfded0dab547f781af561f62755` (2026-12-22 UTC+7) | PR is open and ready for review (not draft, not merged). On this exact head, all 8 applicable required checks passed: House, Terminal Agent browser integration, Static checks and tests, Decide what to build, Android local unit tests (PR only), NDS probe-engine, NDS WASM, and Flux-Sim API 34 x86_64 (run `50862189542`, emulator job success). Android APK and OTA publication jobs were skipped by PR policy and are not treated as release evidence. Trusted PR Script Admission remains a documented bootstrap exception for #291 only; it is required for subsequent main-targeted PRs. The Merge Guard implementation includes latest-check-run selection and final metadata/check-run snapshot revalidation; a new head requires fresh CI and guard validation. |

## Closed-unmerged PR disposition

| PR | Capability | Current disposition / evidence |
|---|---|---|
| #3 | Classroom evidence threshold reduced to one | Already present: current `js/learn.js` and `js/research.js` match the reviewed PR source blobs |
| #24 | MiM live thinking tokens, raw draft display, Stop/cancel | Present in evolved main: `handleLive`, token events, cancellation and regression coverage |
| #26 | Verified drafts, retries, 75% model-choice threshold, draft history | Present in evolved main: three attempts, model-choice/lexicon thresholds, draft history and tests |
| #28 | Larger NumPy Transformer research | Research implementation and tests remain in `research/llm/`; this is research code, not an app runtime upgrade |
| #157 | Trial bot push workflow | Intentionally rejected: workflow had `contents: write` and pushed a probe commit to `trial/protected`; not a safe product feature |
| #160 | Cross-session GitHub operations skill | General evidence-based rules were refreshed in the #291 `github-ops` skill; stale environment-specific run notes were not copied |
| #174 | Gemini Native Vault exact-origin policy | Already present on main and covered by `NativeVaultPolicyTest` |
| #176/#177 | GitHub grep regex complexity guard | Already present on main with bounded-pattern logic and browser regression tests |
| #178 | Durable Native Vault writes and decrypt verification | Already present on main: synchronous `commit()`, decrypt validation and serialized writes |
| #189 | Multi-Brain registry and turn-scoped policy feedback | Foundation is already present on main; no stale branch cherry-pick |
| #191/#192 | Native bridge request-ID ownership and cancellation safety | Superseded by main's `BridgeRequestRegistry`, active-generation ownership and current bridge lifecycle tests |
| #193 | Consolidated Multi-Brain/native request safety | Main contains the architecture, registry, request ownership, cancellation and related tests |
| #194 | Physical ARM64 cancellation checklist | Already present as `docs/ANDROID_ARM64_CANCELLATION_TEST.md`; it does not claim a physical test has run |
| #196 | Installable debug APK workflow | Already present on main: `assembleDebug` and `apksigner` validation |
| #199 | GitHub Commander skill | Already present on main |
| #201 | Queued/running main CI visibility | Already present in House status reporting and tests |
| #214 | Context-package evidence consistency | Integrated through the #226 change in #291 |
| #216 | Multi-Brain runtime reachability audit | Later audit content is present on main; #224 audit refresh and #291 status note retain the current limitations |
| #217 | Claude.ai Remote MCP Gateway Phase 0 | Design docs integrated in #291; no endpoint, OAuth, secrets, Render deployment or live connection is claimed |
| #218 | RepoScout intelligence-fabric Phase 1 docs | Partially superseded by #224 and #291 RepoScout status updates; no stale generated manifest copied |
| #221 | Machine-readable System Map | Already present on main through the merged System Map implementation |
| #246 | File Guardrails, Task Graph, perspective log, collaboration checks | Guardrail policy/checker and compatible House features integrated in #291 |
| #247 | Runtime File Guardrails on GitHub Agent writes | Runtime checks integrated in #291 for edit/create/delete/move/restore/stageText and commit; exact-head behavior tests/review remain required |
| #248 | Honey Room admission contract | Integrated in #291; policy assessment always returns no grant and does not authenticate providers |
| #249 | Claude Code same-task inbox bridge | Integrated in #291 as opt-in read-only hook and tests; not installed or activated automatically |
| #254 | NINO architecture/integration map | Already committed to main by the superseding direct-to-main commit recorded in that PR |
| #281/#282/#285 | Synchronous Fly ranking through bounded Brain Registry | Already present on main with `invokeSync`, Fly adapter, bounded input/candidate rules, Thinker integration tests and fallback |

## Deliberately excluded capabilities

1. **No destructive history cleanup.** Commit ancestry is not a PR list. Squashing or deleting old commits would rewrite provenance and risk the required historical ancestry/integration checkpoints.
2. **No unsafe trial bot.** The #157 workflow's write-capable probe push is not included.
3. **No unverified paid provider.** #266 remains out until its model/default, billing implications, API contract and exact-head tests are corrected and explicitly approved.
4. **No duplicate scheduler.** The current trusted admission workflow already separates static admission and regression into independent jobs after metadata generation. A new scheduler must demonstrate a real missing capability before it can be justified.
5. **No false runtime claims.** Worker dispatch, durable leases, live Claude.ai/Claude Code injection, physical ARM64 performance, and 20 tok/s are not established by documentation or source presence alone.

## Closure rule

After PR #291 has exact-head CI success, review, and merge evidence, close redundant source PRs only after confirming each unique capability is either:
- present on main with source and tests,
- integrated by #291 and verified after merge, or
- explicitly rejected/deferred above with its reason preserved.

Do not delete Git history or force-update branches. If a redundant branch is later deleted, keep the PR record and this ledger as the audit trail.


## Exact-head merge gate

- `tools/merge-guard.js` now requires these PR checks to exist exactly once and conclude `success`: `house`, `Terminal Agent browser integration`, `Static checks and tests`, `Decide what to build`, `Android local unit tests (PR only)`, `nds-core / probe-engine`, and `nds-core / build-wasm`, and (after bootstrap) `Trusted-base PR script admission`.
- Flux-Sim is additionally required when changed paths match the trigger set in `.github/workflows/android-sim.yml`; `tools/merge-guard.sh` derives this from the complete PR files list and fails closed if the number of fetched paths differs from GitHub's `changed_files`.
- Only `Android APK` and `OTA web bundle` are explicitly optional for pull requests; they may be `skipped` or `neutral`. For repeated check names (such as workflow reruns), the newest run by `started_at` and then check-run ID is authoritative. The latest required run must be completed with `success`; missing or ambiguous ordering, or a latest required run that is queued, in-progress, failed, skipped, or neutral, blocks the guard.
- `tools/test/merge-guard.test.js` is wired into the Android static-check workflow. The guard remains a CLI pre-merge check, not GitHub server-side branch protection; no branch protection is claimed.
- The new trusted `pull_request_target` admission workflow is a bootstrap addition in #291 and cannot run from its own unmerged workflow file. `merge-guard.sh` exempts only PR #291 from that one check; every subsequent main-targeted PR must have `Trusted-base PR script admission` conclude `success`.


## Verified continuation after the PR #291 snapshot (2026-12-22)

The following milestones were verified against GitHub PR metadata while refreshing the operator handoff. Merge SHAs are historical anchors; they are not substitutes for current-main or exact-head checks.

| PR | Result | Verified merge commit / current note |
|---|---|---|
| #291 | Merged | `c5280851687e0015b12294595bd1b3b52f8233a0` |
| #295 | Merged | `259aa8c9e69b19c748ba12dcc988f7fdeaaef8c1`; one-time `PR_BASE_SHA` bootstrap correction |
| #296 | Merged | `baddde6b2eac422820281c44a64b74c35e6d688e`; fresh trusted-admission exact-head verification |
| #297 | Merged | `965899af7523ec1af6afa5daa0a0bc9cdddbce62`; NINO-first collaboration evolution plan |
| #298 | Merged | `a79c519d700e791eee6a50e9c38ae20754974e7d`; Phase 0 reality map |
| #299 | Merged | `0e182b8a72891c7aed3cddcd5765f6bc9cc03fab`; retro-sci-fi kawaii UI typography and workflow regression coverage |
| #300 | Closed / superseded | Documentation changes were carried forward without loss to PR #301 after main advanced with PR #299 |
| #301 | Open at refresh time | Operator start guide, handoff clarification, and historical ledger refresh; check current head and exact-head CI on GitHub |

For any later session, the live GitHub PR list is authoritative. This table is a dated continuation note and must be refreshed or superseded when those PRs change state.

## Verified continuation after the PR #291 snapshot — 2026-12-22 09:45 UTC+7

This note supplements the historical snapshot above. The dated tables are preserved; live GitHub state remains authoritative.

- Current `main`: `ac4166a9c79d4309256983530017b1bdb8c45d19`.
- PR #301 is merged at `a43caf20d129801656492e1ba7a4fae1a071972a`; the earlier “Open at refresh time” row above is historical.
- PR #307 is merged at `967516df773fa4be0db7d18c9e640ccae59b0104` (bounded Terminal Agent candidate-loop policy).
- PR #309 is merged at `2247a8f6fd16a078fbed0c3547d43a389e3d1f0a` (Purple House persona contracts).
- PR #310 is merged at `ac4166a9c79d4309256983530017b1bdb8c45d19` (persona-to-Mini-Agent session adapter). Its exact-head required checks passed; APK and OTA publication were skipped by PR policy. Post-merge main checks were still running at this note's capture time.
- PR #311 was closed unmerged as superseded after main advanced; its documentation changes are preserved in the clean-main-based PR #312. The old branch/history was retained.
- PR #312 is the current documentation clarification PR, based on the exact current main SHA above. Its intended changes are the trusted-bootstrap history, candidate-loop promotion boundary, and this dated ledger continuation; exact-head CI must be checked live before merge.

### Open issue scope at this checkpoint

- Issue #166 remains the parent implementation/audit record; its old checklist is not a list of wholly unimplemented work.
- Issue #204 remains open only for live Claude Code hook/session receipt and acknowledgement evidence. The opt-in read-only hook and tests already exist; no live injection is claimed.
- Issue #250 remains open for the distinct server-side `main` ruleset/promotion-governance gap. The PR-level trusted Check Runs loop is operational. Runner benchmarking is optional and not a PR admission prerequisite.

Do not use this continuation note as live CI evidence. Re-fetch current PR heads, base SHAs, changed-file lists, check-runs, and branch/ruleset state before any merge or promotion.

## Verified continuation after the PR #291 snapshot — 2026-12-22 10:05 UTC+7

This note supplements the historical snapshot and the earlier continuation above. The dated tables are preserved; live GitHub state remains authoritative.

- Current `main`: `ef24a88c3f1bad20158aac241f1bf811ab5c5c95`.
- PR #301 is merged at `a43caf20d129801656492e1ba7a4fae1a071972a`; the earlier “Open at refresh time” row above is historical.
- PR #307 is merged at `967516df773fa4be0db7d18c9e640ccae59b0104` (bounded Terminal Agent candidate-loop policy).
- PR #309 is merged at `2247a8f6fd16a078fbed0c3547d43a389e3d1f0a` (Purple House persona contracts).
- PR #310 is merged at `ac4166a9c79d4309256983530017b1bdb8c45d19` (persona-to-Mini-Agent session adapter; 12/12 adapter assertions passed).
- PR #313 is merged at `ef24a88c3f1bad20158aac241f1bf811ab5c5c95` (Council-to-House-bus envelope adapter; 6/6 adapter assertions passed).
- PR #311 and #312 were closed unmerged as superseded after main advanced. Their documentation changes are preserved in this clean-main-based documentation PR; their branches and commit history were retained.
- This PR is the current documentation refresh, based on the exact current main SHA above. It records the restored PR Check Runs loop, the separate main ruleset gap, the Council-to-Mini-Agent and Council-to-Bus contract adapters, and the remaining absence of live bus publishing/consumer delivery.

### Open issue scope at this checkpoint

- Issue #166 remains the parent implementation/audit record; old phase checklists are not a list of wholly unimplemented work.
- Issue #204 remains open only for live Claude Code hook/session receipt and acknowledgement evidence. The opt-in read-only hook and tests exist; no live injection is claimed.
- Issue #250 remains open for the distinct server-side `main` ruleset/promotion-governance gap. The PR-level trusted Check Runs loop is operational. Runner benchmarking is optional and not a PR admission prerequisite.

Do not use this continuation note as live CI evidence. Re-fetch current PR heads, base SHAs, changed-file lists, check-runs, and branch/ruleset state before any merge or promotion.
