# NINO Phase 0 — Reality Map (initial evidence snapshot)

**Status:** Initial read-only reconnaissance; not a claim of complete runtime integration.
**Observed main:** `965899af7523ec1af6afa5daa0a0bc9cdddbce62` (PR #297 merge).
**Historical anchor:** PR #205 merge `f562900cbbc67c802f9220d23c72e933d97a62ba`.
**Scope:** Map existing assets, actual source entry points, consumers, tests, and explicit runtime boundaries before proposing implementation changes.

## 1. Executive findings

1. NINO already has a shared GitHub tool implementation: `github-agent.js` owns the internal `T` registry and exports `window.ninoGH`. Do not create a second GitHub tool engine.
2. At the inspected source snapshot, two concrete consumers were found: Terminal Agent (`js/term.js`) and Code-mode Orchestrator (`js/orchestrator-tools.js`). The prior RepoScout audit also reports that a distinct Code Explorer consumer was not found. Treat Code Explorer as unverified/planned until a real entry point and caller are located.
3. Terminal Agent's in-app GitHub directive path has an exact read-only allowlist in `js/term.js`. The broader registry contains write-capable tools, but registry presence is not consumer authorization.
4. The host workspace helper (`tools/terminal-agent-workspace.sh`) is a separate host-side capability. The admission documentation explicitly says it is not proven to be invoked by the Android WebView agent or a hosted Terminal Agent service.
5. House contains substantial bus, task, learning-campus, council, and resource-advisory contracts. Its architecture and tests explicitly distinguish pure validation/advisory models from live dispatch, provider participation, production leases, or message injection.
6. MiM contains a large local brain/knowledge pipeline and multiple specialist modules. Existing registry evidence describes contracts and loader order; it does not establish that every brain is an independently live provider or that every pipeline stage participates in every normal chat turn.
7. The system registry's `snapshot.current_main_commit` is pinned to `4a1007f9...`, while the live main observed for this map is `965899af...`. Its test also explicitly pins the older value and its 49-path delta. This is a historical registry snapshot, not a live current-main inventory. Do not update the snapshot field or its test blindly; first identify its intended provenance and whether a separate current-state index is needed.

## 2. Evidence and capability map

| Area | Existing source / entry point | Consumers and tests found | Evidence classification | Known boundary |
|---|---|---|---|---|
| GitHub tool registry | `github-agent.js`: `T.gh_*`, `run`, `window.ninoGH` export | `js/term.js`, `js/orchestrator-tools.js`; `tools/test/term-agent-github.test.js` | Verified source + browser test suite exists | Tool inventory does not grant permission to every consumer; exact live user session was not observed here |
| Terminal Agent GitHub reads | `js/term.js`: `ghReadOnly`, `GH.run` | `tools/test/term-agent-github.test.js` | Verified source contract and named browser test | Allowlist is read-only; do not widen it in a mapping task |
| Code-mode orchestration | `js/orchestrator-tools.js`: `dispatchGH`, `readText`, `ensureTree`, active-turn handling | Existing browser and orchestration tests require further mapping | Verified source consumer | Has separate adapters and write/approval paths; not equivalent to Terminal Agent |
| RepoScout | Skill `skills/system/repo-self/reposcout-engine/Skill.md`; audit and shared-tooling docs | Guidance for read-only discovery and reuse-first analysis | Verified documentation/skill | Not itself proof of a separately running RepoScout service or independent runtime |
| Terminal Agent host workspace | `tools/terminal-agent-workspace.sh`; admission workflow and docs | `tools/test/terminal-agent-workspace.test.js`; candidate admission workflow | Verified host-side helper and tests | Worktree is not an OS sandbox; no proof Android/hosted runtime invokes this helper |
| House coordination | `house/conversation-bus.js`, `delivery-store.js`, `coordination-model.js`, `coordinator.js`, learning/council/resource modules | `house/test.js` and focused tests | Verified contract/model coverage | No proof of live multi-agent dispatch, provider participation, server-enforced leases, or external session injection from model tests alone |
| MiM | `mim/engine/*`, `mim/mim.js`, `chat.html` | `mim/tests/*`, including brain registry, router, model room, pipeline, tool brain, fallback, loader-order tests | Verified code and contract/loader evidence | Per-module contracts do not prove every normal-chat caller or external provider participation; private user knowledge remains out of GitHub |
| Android native bridge | `android/app/src/main/java/app/nino/NativeBridge.kt` and request/generation registries | Kotlin/JVM tests and Android CI | Verified native source and unit contracts | Physical ARM64/device lifecycle evidence must be reported separately from JVM/emulator checks |
| Generated maps | `NOW.md`, `house/CODEMAP.md`, manifests, House state | `tools/check.js`, generators and CI | Verified generated-source discipline | Generated outputs must be regenerated from authoritative inputs, never hand-edited |

## 3. RepoScout / shared GitHub path

Observed source references:

- `github-agent.js` defines the `T.gh_*` implementations and exports the `window.ninoGH` facade, including `run`, `readText`, `stageText`, `ensureTree`, and tool metadata.
- `js/term.js` defines the Terminal Agent read-only set: `gh_tree`, `gh_outline`, `gh_read`, `gh_grep`, `gh_history`, `gh_multi_read`, `gh_read_func`, and `gh_diagnose`.
- `js/orchestrator-tools.js` has a distinct Code-mode consumer and adapter path.
- `docs/REPOSCOUT_AUDIT_2026-12-20.md` records the same reuse-first conclusion and explicitly says Code Explorer was not found in the inspected tree.

Decision: retain the shared implementation and consumer-specific adapters. A future capability-profile change must be deny-by-default, preserve the Terminal Agent's exact current allowlist, and prove no write path is reachable from read-only consumers. First close the consumer inventory and map all callers before proposing runtime refactoring.

## 4. Terminal Agent boundaries

- In-app Android terminal commands travel through `NINO_NATIVE.call('term.exec', ...)` and the native bridge applies consent and shell-danger checks.
- In-app GitHub directives are separately allowlisted as read-only. Repository tasks must not fall back to shell RUN when GitHub read tools are unavailable.
- The host workspace helper supports depth-100 workspace operations and isolated candidate worktrees, but the worktree is not a security sandbox.
- Trusted candidate admission inspects candidate content as data from a trusted base; it must not execute candidate-controlled scripts merely because they are in a worktree.
- Existing documentation says automatic parallel gate scheduling, GitHub check collection, diff-digest calculation, evidence caching, and main promotion are not implemented by the helper. These must not be described as completed capabilities.

## 5. House and MiM: contract versus runtime

House architecture describes several modules as pure validation, read-only coordination, or advisory planning. Their test suites are meaningful evidence for those contracts, not evidence of live provider calls, worker dispatch, production lease enforcement, or real-time shared session injection.

MiM's registry, adapters, router, model room, multi-brain pipeline, tool-brain, and primary fallback have distinct responsibilities. The registry records explicit limitations: e.g. Router fan-out is bounded, Model Room does not select a winning brain or write the final answer, Tool Brain is proposal-only with `executionAuthority=false`, and fallback is constrained to the local Thai Primary specialist. Keep those boundaries intact and do not label all specialist systems as a fully integrated multi-provider runtime.

## 6. Registry and generated-data handling

- `house/NINO_SYSTEM_REGISTRY.json` records PR #205 ancestry, ancestor blob provenance, a 49-path main delta, capability entries, and a pinned skill inventory.
- Its `current_main_commit` value is `4a1007f9...`; `tools/test/pr205-system-registry.test.js` explicitly asserts that value and the 49-entry delta. The registry is therefore not a live snapshot of the current main at this report's baseline.
- `NOW.md` and `house/CODEMAP.md` are generated. Their authoritative inputs include source files, `tools/file-roles.json`, `tools/lanes.json`, and manifests. Never edit generated outputs manually.
- The PR #205 ancestor and archive ref remain immutable. Do not rewrite ancestor history or restore old blobs merely to make a descendant match an old snapshot.

## 7. Gaps to close before runtime changes

1. Complete the current consumer/caller inventory for `window.ninoGH`, `readText`, `stageText`, and `dispatchGH`; explicitly prove whether Code Explorer exists or remains only a plan.
2. Reconcile the meaning of the pinned system registry snapshot. Decide whether to preserve it as an ancestor-era provenance artifact and create a separate generated current-state view, or update it through a deliberate schema/test migration. No silent mutation.
3. Map House delivery from producer through bus/store to an actual consumer and identify which steps are contract-only versus observed runtime.
4. Map MiM's real normal-chat entry points and caller coverage for each specialist pipeline stage, preserving the local/private knowledge boundary.
5. Map Android native bridge request lifecycle from WebView call to native callback, cancellation, and error recovery; keep JVM, emulator, and physical-device evidence separate.
6. Inspect all generators and workflow promotion paths before changing any generated registry or manifest.

## 8. Proposed next bounded work

The next safe implementation candidate is not a new engine. It is a **read-only evidence/consumer inventory** with stable references and explicit state labels. If existing maps already support it, extend those sources rather than creating a duplicate registry. Only after consumer and ownership coverage is complete should we consider a narrow capability-profile contract test.

## 9. Verification status

This report is based on repository source and documentation reads on main at `965899af7523ec1af6afa5daa0a0bc9cdddbce62`. It does not claim that a local Android app, hosted Terminal Agent, external provider, physical device, or live House/MiM session was operated during this audit.

The report itself is documentation only. It does not change runtime behavior, permissions, workflows, scheduler, Merge Guard, or Terminal Agent implementation.
