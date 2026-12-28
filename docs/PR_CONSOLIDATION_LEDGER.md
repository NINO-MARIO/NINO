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


---

## Draft inventory snapshot — 2026-12-29

**Purpose:** preserve the historical Draft records discovered during the 2026-12-29 consolidation audit. This is an archival inventory, not a task queue and not a statement that every item should be merged. Re-fetch live GitHub metadata, ancestry, changed paths, and current-tree content before acting on any row.

- Search result: 75 Draft PR records in `NINO-MARIO/NINO` at 2026-12-28T23:29:54.384Z.
- State at capture: 1 open Draft (#529), 74 closed Drafts; #387 is verified merged. The remaining closed records must not be presumed merged or lost.
- Live `main` at audit: `36d94b617542641770b5264bcc19ed0d756ccd1c`.
- Current integration: PR #528 is the existing non-Draft integration point for Blood WASM + Native LLM. The 12 changed paths in #529 are represented in #528; #528 adds additional SHA-256 verification in the Android model lifecycle files. The PR histories are not the same ancestry: #529's head is not an ancestor of #528, so do not merge #529 independently or close it until the final tree and exact-head validation are confirmed.
- Verified historical examples:
  - #387 is merged.
  - #482 is closed-unmerged, but its head commit is an ancestor of current `main` (compare reports 0 commits ahead / 514 behind); its content may have arrived through another delivery, so check current tree before classifying it as still active.
  - Several older Draft branches are deeply stale and manually stacked. Examples #391–#398 are based on other feature branches; their heads are hundreds of commits behind current `main` and have independent commits. Do not merge those branch tips wholesale.
  - The closed Drafts are retained as audit records. This inventory does not authorize reopening, deleting, cherry-picking, or merging any of them.

| PR | Draft title | State at capture |
|---|---|---|
| [#529](https://github.com/NINO-MARIO/NINO/pull/529) | feat(android): add native LLM library and background downloads | Open Draft |
| [#482](https://github.com/NINO-MARIO/NINO/pull/482) | Improve NINO knowledge archive search and integrity checks | Closed Draft |
| [#471](https://github.com/NINO-MARIO/NINO/pull/471) | fix(ci): bound Flux-Sim ADB calls after emulator disconnect | Closed Draft |
| [#470](https://github.com/NINO-MARIO/NINO/pull/470) | docs(state): refresh live PR and build evidence after PR 468 | Closed Draft |
| [#469](https://github.com/NINO-MARIO/NINO/pull/469) | test(ci): establish trusted script-admission baseline for PR 464 | Closed Draft |
| [#464](https://github.com/NINO-MARIO/NINO/pull/464) | chore: fix manifest drift (#363), move Issues into repo archive, revert version to 1.0.0 | Closed Draft |
| [#451](https://github.com/NINO-MARIO/NINO/pull/451) | feat(house): add read-only NINO Data Observatory | Closed Draft |
| [#450](https://github.com/NINO-MARIO/NINO/pull/450) | test: guard Skill.md path references against checker false positives | Closed Draft |
| [#448](https://github.com/NINO-MARIO/NINO/pull/448) | feat(runtime): enforce Browserless control-plane origin policy | Closed Draft |
| [#443](https://github.com/NINO-MARIO/NINO/pull/443) | feat(ci): add documentation impact and workflow failure reporting | Closed Draft |
| [#442](https://github.com/NINO-MARIO/NINO/pull/442) | feat(multi-brain): add current-main deterministic Math Brain adapter | Closed Draft |
| [#420](https://github.com/NINO-MARIO/NINO/pull/420) | docs(runtime): preserve full capabilities with layered safety | Closed Draft |
| [#419](https://github.com/NINO-MARIO/NINO/pull/419) | docs: preserve full runtime capabilities with layered safety | Closed Draft |
| [#415](https://github.com/NINO-MARIO/NINO/pull/415) | feat(runtime): add persistent command-base agent core | Closed Draft |
| [#414](https://github.com/NINO-MARIO/NINO/pull/414) | ci: add PR freshness watchdog and recovery guard | Closed Draft |
| [#413](https://github.com/NINO-MARIO/NINO/pull/413) | docs: refresh Multi-Brain audit on current CI base | Closed Draft |
| [#409](https://github.com/NINO-MARIO/NINO/pull/409) | feat(operator): consolidate Terminal Agent and GitHub engineering conveyor | Closed Draft |
| [#398](https://github.com/NINO-MARIO/NINO/pull/398) | feat(conveyor): add self-bottleneck detection and safe autonomy policy | Closed Draft |
| [#397](https://github.com/NINO-MARIO/NINO/pull/397) | feat(security): isolate Terminal Agent external data from task authority | Closed Draft |
| [#396](https://github.com/NINO-MARIO/NINO/pull/396) | fix(security): prevent direct default-branch commits from the app GitHub Agent | Closed Draft |
| [#395](https://github.com/NINO-MARIO/NINO/pull/395) | feat(security): establish AI input trust and Terminal Agent action boundaries | Closed Draft |
| [#394](https://github.com/NINO-MARIO/NINO/pull/394) | feat(conveyor): distinguish native GitHub stacks from manual PR chains | Closed Draft |
| [#393](https://github.com/NINO-MARIO/NINO/pull/393) | feat(operator): add conveyor execution fencing and idempotent recovery | Closed Draft |
| [#392](https://github.com/NINO-MARIO/NINO/pull/392) | feat(operator): add multi-mechanism repository topology planner | Closed Draft |
| [#391](https://github.com/NINO-MARIO/NINO/pull/391) | feat(operator): add cross-session repository continuity system | Closed Draft |
| [#389](https://github.com/NINO-MARIO/NINO/pull/389) | test: consolidate trusted cache and session baseline evidence | Closed Draft |
| [#387](https://github.com/NINO-MARIO/NINO/pull/387) | data: establish governed synthetic routing corpus v1 | Merged |
| [#386](https://github.com/NINO-MARIO/NINO/pull/386) | feat: add conservative local specialist dispatcher | Closed Draft |
| [#383](https://github.com/NINO-MARIO/NINO/pull/383) | feat: add evidence-based YES NO UNKNOWN Brain | Closed Draft |
| [#382](https://github.com/NINO-MARIO/NINO/pull/382) | feat: add deterministic local Math Brain adapter | Closed Draft |
| [#381](https://github.com/NINO-MARIO/NINO/pull/381) | docs: refresh Multi-Brain runtime audit and next implementation slice | Closed Draft |
| [#380](https://github.com/NINO-MARIO/NINO/pull/380) | feat(language): add Vaelthir creator language mode | Closed Draft |
| [#362](https://github.com/NINO-MARIO/NINO/pull/362) | feat(worker): implement durable read-only background task intake | Closed Draft |
| [#360](https://github.com/NINO-MARIO/NINO/pull/360) | docs(worker): decide no-cost durable background worker architecture | Closed Draft |
| [#350](https://github.com/NINO-MARIO/NINO/pull/350) | fix(orchestrator): prevent duplicate tool execution after interrupted sessions | Closed Draft |
| [#308](https://github.com/NINO-MARIO/NINO/pull/308) | docs: define bounded Clone Thinking Council architecture | Closed Draft |
| [#294](https://github.com/NINO-MARIO/NINO/pull/294) | fix(ci): provide PR base SHA to trusted admission step | Closed Draft |
| [#293](https://github.com/NINO-MARIO/NINO/pull/293) | docs(admission): correct trusted boundary and scheduler status | Closed Draft |
| [#292](https://github.com/NINO-MARIO/NINO/pull/292) | feat(admission): bootstrap trusted scheduler from current main | Closed Draft |
| [#266](https://github.com/NINO-MARIO/NINO/pull/266) | feat(android): add secure OpenAI Responses API provider | Closed Draft |
| [#265](https://github.com/NINO-MARIO/NINO/pull/265) | fix(android): prevent duplicate native chat work across WebView restarts | Closed Draft |
| [#264](https://github.com/NINO-MARIO/NINO/pull/264) | docs(security): define trusted admission gate boundary | Closed Draft |
| [#263](https://github.com/NINO-MARIO/NINO/pull/263) | fix(ci): summarize APK metadata in a subsequent step | Closed Draft |
| [#262](https://github.com/NINO-MARIO/NINO/pull/262) | feat(admission): bootstrap trusted parallel scheduler without activation | Closed Draft |
| [#261](https://github.com/NINO-MARIO/NINO/pull/261) | feat(admission): activate trusted parallel post-metadata gates | Closed Draft |
| [#260](https://github.com/NINO-MARIO/NINO/pull/260) | test(admission): integrate scheduler suite into existing trusted test harness | Closed Draft |
| [#259](https://github.com/NINO-MARIO/NINO/pull/259) | fix(admission): reject symlinked evidence output paths | Closed Draft |
| [#258](https://github.com/NINO-MARIO/NINO/pull/258) | fix(admission): canonicalize scheduler evidence output paths | Closed Draft |
| [#257](https://github.com/NINO-MARIO/NINO/pull/257) | fix(admission): verify clean worktrees around parallel gates | Closed Draft |
| [#256](https://github.com/NINO-MARIO/NINO/pull/256) | feat: harden parallel admission scheduler and evidence accounting | Closed Draft |
| [#255](https://github.com/NINO-MARIO/NINO/pull/255) | ci: wire admission scheduler regression suite into trusted candidate workflow | Closed Draft |
| [#254](https://github.com/NINO-MARIO/NINO/pull/254) | docs: add NINO architecture and integration map | Closed Draft |
| [#252](https://github.com/NINO-MARIO/NINO/pull/252) | [Draft] Add NINO DEATH CODE charter and README entry | Closed Draft |
| [#249](https://github.com/NINO-MARIO/NINO/pull/249) | feat(collaboration): add opt-in Claude Code same-task inbox bridge | Closed Draft |
| [#246](https://github.com/NINO-MARIO/NINO/pull/246) | feat: add fail-closed file guardrails and safe integration checks | Closed Draft |
| [#245](https://github.com/NINO-MARIO/NINO/pull/245) | fix(collab): restore same-task collaboration guard | Closed Draft |
| [#228](https://github.com/NINO-MARIO/NINO/pull/228) | docs(house): define Worker Coordination v1 contract | Closed Draft |
| [#225](https://github.com/NINO-MARIO/NINO/pull/225) | feat(skills): add evidence-backed skill candidate matching | Closed Draft |
| [#221](https://github.com/NINO-MARIO/NINO/pull/221) | feat: add deterministic machine-readable NINO System Map | Closed Draft |
| [#220](https://github.com/NINO-MARIO/NINO/pull/220) | fix(ci): repair Android APK metadata summary step | Closed Draft |
| [#218](https://github.com/NINO-MARIO/NINO/pull/218) | docs: connect RepoScout to NINO intelligence fabric phase 1 | Closed Draft |
| [#217](https://github.com/NINO-MARIO/NINO/pull/217) | docs: define Claude.ai-first NINO Team Remote MCP gateway | Closed Draft |
| [#216](https://github.com/NINO-MARIO/NINO/pull/216) | docs: correct current Multi-Brain runtime reachability audit | Closed Draft |
| [#214](https://github.com/NINO-MARIO/NINO/pull/214) | fix(house): enforce context package evidence consistency | Closed Draft |
| [#213](https://github.com/NINO-MARIO/NINO/pull/213) | feat(house): add in-process perspective log and call-budget primitive | Closed Draft |
| [#212](https://github.com/NINO-MARIO/NINO/pull/212) | docs: preserve ChatGPT review checkpoint for perspective budget | Closed Draft |
| [#201](https://github.com/NINO-MARIO/NINO/pull/201) | house: show queued and running main CI status | Closed Draft |
| [#199](https://github.com/NINO-MARIO/NINO/pull/199) | Add GitHub Commander skill for evidence-based PR coordination | Closed Draft |
| [#196](https://github.com/NINO-MARIO/NINO/pull/196) | fix(ci): build a genuinely installable NINO debug APK | Closed Draft |
| [#194](https://github.com/NINO-MARIO/NINO/pull/194) | docs(android): add physical ARM64 cancellation test checklist | Closed Draft |
| [#193](https://github.com/NINO-MARIO/NINO/pull/193) | feat: integrate NINO Multi-Brain and native request safety | Closed Draft |
| [#192](https://github.com/NINO-MARIO/NINO/pull/192) | fix(android): enforce unique in-flight native bridge request IDs | Closed Draft |
| [#191](https://github.com/NINO-MARIO/NINO/pull/191) | fix: harden native bridge request id ownership | Closed Draft |
| [#177](https://github.com/NINO-MARIO/NINO/pull/177) | security: bound GitHub grep regex complexity (rebased) | Closed Draft |
| [#176](https://github.com/NINO-MARIO/NINO/pull/176) | security: bound GitHub grep regex complexity | Closed Draft |


## Complete Draft inventory checkpoint — 2026-12-29 (UTC+7)

**Full remote pagination completed:** GitHub closed-PR pages 1–6 were read (510 records total; final page contained 10), and open PRs were read separately. This replaces the earlier incomplete 11-item checkpoint.

- **75 Draft PRs found in total:** 74 closed Draft PRs plus 1 currently open Draft.
- **73 closed-unmerged Drafts:** preserve as historical source material; none is automatically approved for wholesale merge.
- **1 closed-and-merged Draft:** #387; verify by its actual merge record, not by this ledger.
- **1 open Draft:** #529 (Native LLM Library), whose relevant source files are already represented in the #528 integration tree; keep it open as provenance until #528 has been merged and verified.
- The only active non-Draft PR at this checkpoint is #528, the single consolidated delivery unit.

### Complete PR-number index

| Disposition | PR numbers |
|---|---|
| Open Draft; source content represented in #528, ancestry not merged | **#529** |
| Closed Draft, unmerged; still requires content-level reconciliation against live `main` | **#482, #471, #470, #469, #464, #451, #450, #448, #443, #442, #420, #419, #415, #414, #413, #409, #398, #397, #396, #395, #394, #393, #392, #391, #389, #386, #383, #382, #381, #380, #362, #360, #350, #308, #294, #293, #292, #266, #265, #264, #263, #262, #261, #260, #259, #258, #257, #256, #255, #254, #252, #249, #246, #245, #228, #225, #221, #220, #218, #217, #216, #214, #213, #212, #201, #199, #196, #194, #193, #192, #191, #177, #176** |
| Closed Draft, merged | **#387** |

### Consolidation rules for every indexed Draft

1. Start from the live `main` SHA; never use an old Draft head as the development base.
2. Inspect the PR's complete changed-file list, patch, commit ancestry, and current-main implementation. Classify each capability as already present, partially present, unique and still valid, obsolete, or unsafe.
3. Port only verified unique changes into PR #528. Do not merge stale branch histories or recreate a sub-PR/Draft.
4. Keep historical source PRs and branches intact until the port is verified. Do not close, delete, or force-push as a substitute for review.
5. After each coherent port, run relevant regressions and the full exact-head CI. A copied file is not proof of behavior.
6. If a Draft requires a separate security authority, incompatible release boundary, or independent owner approval, record that exception instead of silently bundling it.

### Current delivery evidence

- Integration PR: [#528](https://github.com/NINO-MARIO/NINO/pull/528), base `main`, non-Draft.
- Open source Draft: [#529](https://github.com/NINO-MARIO/NINO/pull/529), not separately mergeable until #528's final integrated tree is accepted.
- No new PR or Draft was created for this batch.
- The 73 closed-unmerged Drafts remain an explicit reconciliation backlog; this inventory prevents them from being mistaken as forgotten or already integrated.


## Tree-level reconciliation evidence — 2026-12-29

These checks compare complete recursive Git trees to the exact `main` checkpoint `36d94b617542641770b5264bcc19ed0d756ccd1c`. They are content-presence checks, not a claim that every historical commit was merged.

| Historical source | Tree comparison result | Decision |
|---|---|---|
| #471 | 9 paths absent from main; 146 existing paths had different blobs; 123 current-main paths were absent from the stale branch | Do not merge the stale branch. The 9 absent paths are the old Claude/Gemini provider proxy files/tests and NDS BIOS binary/license assets; they are not part of this consolidation. |
| #308 | Same 9 absent paths; 162 existing paths differ; 288 main paths are absent from the old branch | No wholesale port. The branch is substantially behind and its remaining unique paths are the same provider-proxy / BIOS set. |
| #266 | Same 9 absent paths; 176 existing paths differ; 342 main paths are absent from the old branch | The OpenAI/provider proposal is not a missing runtime implementation. Keep provider activation deferred pending consent, secret handling, and billing review; do not import legacy proxy code or BIOS binaries. |
| #255 | Same 9 absent paths; 175 existing paths differ; 342 main paths are absent from the old branch | Scheduler-era snapshot is stale relative to main; do not import its old tree wholesale. |
| #386 | Core MiM/Math/YES-NO/Task Classifier/Dispatcher paths are already present in main; the only absent paths are the same 9 provider-proxy / BIOS files | Do not duplicate specialist brain implementations. Retain current-main versions and the current regression path. |
| #415 | Current main already contains the runtime-agent paths from this branch; only the same 9 provider-proxy / BIOS paths are absent | Durable runtime implementation is present in main; no duplicate service import is needed. |
| #409 | Branch is 717 commits behind main at its merge base; 176 paths differ/add and 191 current-main paths are absent from the old branch | It is a stale stacked umbrella, not a safe merge base. Main contains evolved versions of the conveyor, Council, trust-policy, workflow and NDS code. Do not replace them with older snapshots. |

The repeated nine-path set is: `games/nds/bios-free/LICENSE.txt`, the two `drastic_bios_*.bin` files, `games/nds/bios-hashes.json`, `js/claude-api.js`, `js/gemini-proxy.js`, and their three provider tests. These are deliberately not imported into #528.

This tree audit proves why "merge every Draft branch" is the wrong operation: most branches are stale snapshots of capabilities that already exist in evolved form on main. The remaining work is to reconcile any genuinely unique, owner-approved content—not to replay old commit histories.
