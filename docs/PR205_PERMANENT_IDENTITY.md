# NINO Immutable Historical Ancestor — Capability Provenance and System Registry

> **สถานะ ณ 2026-12-27 — HISTORICAL ARCHIVE ONLY (นโยบายเดิมถูกยกเลิกแล้ว)**  
> เอกสารนี้และ snapshot/registry ที่อ้างถึงเก็บไว้เพื่อ provenance และการตรวจสอบย้อนหลังเท่านั้น ไม่ใช่ฐานบรรพบุรุษปัจจุบัน ไม่ใช่ Merge Gate และไม่มีสิทธิ์ตรึงการพัฒนาไว้กับ PR, merge commit, tree SHA หรือ branch ในอดีต  
> ฐานบรรพบุรุษเชิงปฏิบัติการคือ ref `main` ที่อ่านสดเสมอ เมื่อ `main` เคลื่อน ทุก PR ที่ยังเปิดอยู่ต้องถูกประเมินใหม่ตาม SHA ล่าสุด และหลักฐานเดิมต้องหมดอายุ  
> ห้ามใช้ archive นี้บังคับให้ PR ลูกหลานคงอยู่บนฐานเก่า ห้าม force-push หรือ rewrite ประวัติ และห้ามลบข้อมูลประวัติศาสตร์โดยไม่มีการตรวจสอบความจำเป็น


**Status:** Canonical preservation and integration charter  
**Repository:** `NINO-MARIO/NINO`  
**Immutable historical-ancestor commit:** `f562900cbbc67c802f9220d23c72e933d97a62ba`  
**Permanent archive ref:** `archive/pr205-immutable-ancestor` (created directly at the immutable ancestor SHA)  
**Forward development:** `main` and reviewed integration branches only

## 1. Non-negotiable ancestry rule

The immutable historical ancestor is the permanent source of NINO's original capabilities, structures, scripts, skills, contracts, and engineering history.

- Never delete the immutable ancestor's merge commit, ancestry, or historical evidence.
- Never rewrite, force-push over, amend, retarget, or otherwise mutate the immutable ancestor or its ancestors.
- The exact immutable merge commit is `f562900cbbc67c802f9220d23c72e933d97a62ba`.
- The branch `archive/pr205-immutable-ancestor` is an additional stable Git reference to that exact commit. It preserves Git provenance independently of any pull-request record.
- All new work must move forward from current `main`; migration means audited forward-porting, adaptation, or explicit reuse—not rewriting the ancestor.
- Do not weaken repository branch protection or rulesets as part of this charter.

### Immutable ancestry is not a rollback target

The immutable-ancestor tree manifest is **historical provenance**, not a specification of the desired current `main` tree. A path appearing in the ancestor inventory does not mean its descendant implementation must remain byte-for-byte identical, and a failed registry check must never be “fixed” by blindly restoring an old ancestor blob.

- Preserve `ancestor_blob_sha` as historical evidence and track `current_main_blob_sha` / successor evidence separately.
- New capabilities and successor implementations must continue forward on descendants of current `main`; do not collapse them into a copy of the historical ancestor.
- The current registry intentionally pins the root `Skill.md`, `skills/manifest.json`, and 39 existing `Skill.md` definitions. Keep those pinned snapshots unchanged during ordinary feature work. If the owner later authorizes skill-system evolution, use a separate, explicit registry-migration design that retains all original ancestor hashes and historical evidence; never rewrite the historical ancestor.
- A baseline mismatch is a diagnostic signal. Inspect which contract is protected, whether a successor is allowed, and why the mismatch occurred before changing anything. Never weaken a gate or revert useful descendant work merely to make a historical snapshot check green.

This distinction protects both sides of NINO's identity: **the ancestor remains immutable, while the system on current `main` continues to evolve.**

## 2. What “remember NINO's identity” means

Every NINO subsystem must be discoverable through a traceable registry that records:

1. **Identity:** stable system ID, name, purpose, owner/boundary, and lifecycle status.
2. **Source:** canonical source paths and their historical ancestor provenance where applicable.
3. **Dependencies:** imports, runtime entry points, producers, consumers, adapters, and native bridges.
4. **Capabilities:** what it can actually do, and what it explicitly cannot do.
5. **Evidence:** tests, workflows, exact commit SHA, device/browser observations, and known limitations.
6. **Privacy and authority:** data classification, local/online boundary, consent, permissions, and execution gates.
7. **Evolution:** current successor, migration decision, compatibility contract, and regression obligations.

A filename, design document, schema test, PR description, or passing unrelated CI job is not proof of runtime capability. Registry states must distinguish at least `verified-runtime`, `verified-contract`, `partial`, `planned`, `deprecated-with-successor`, and `unknown`.

## 3. Immutable source inventory and provenance

The repository's checked-in baseline `tools/baselines/pr205-tree.json` is the machine-readable path-and-blob-SHA inventory for the immutable ancestor:

- Ancestor tree SHA: `1411a64818a30b03f76e4046d2ce08611d40d972`
- Snapshot records: **2,349 files**
- Ancestor-related changed paths: **77**
- The baseline records each path, Git mode, blob SHA, and size. It is a provenance manifest, not a second copy of all file bytes; the Git ancestor and archive ref preserve the actual content.

The ancestor spans the Android application and native bridge, WebView/UI, JavaScript systems, MiM, House coordination and delivery, tools and CI, skills, research/docs, and game/assets. The inventory includes, among others, 120 files under `skills/`, 109 under `mim/`, 107 under `android/`, 94 under `js/`, 22 under `house/`, and 345 under `tools/`. Large asset families are part of the historical identity too; they must not be silently omitted from a completeness audit.

## 4. Ancestor capability map — starting evidence

The checked-in `house/pr205-capability-test-map.json` records 11 direct source-to-test relationships. “Direct” means the named tests exercise the stated contract; it does not claim every production path is live.

| Stable ID | Capability | Principal source | Evidence / boundary |
|---|---|---|---|
| `HOUSE-BUS-DELIVERY` | Shared conversation bus and delivery lifecycle | `house/conversation-bus.js`, `house/delivery-store.js` | `house/test.js`; envelope, lifecycle, idempotency and hash-chain contracts; external multi-process crash recovery remains unproven |
| `HOUSE-COORDINATION` | Agent/task contracts, leases, fencing and read-only coordination | `house/coordination-model.js`, `house/coordinator.js` | `house/test.js`; advisory/read-only, not an execution engine or server-enforced lock |
| `HOUSE-LEARNING-CAMPUS` | Forum, lesson, council and context-package contracts | `house/learning-campus-model.js` | `house/test.js`; contracts do not prove live provider/forum integration |
| `HOUSE-MINI-AGENT-COUNCIL` | Participant identity, bounded turns, cross-review and session state | `house/mini-agent-protocol.js` | `house/test.js`; protocol tests do not prove named external models participated |
| `HOUSE-RESOURCE-ADVISORY` | Agent capacity, assignment validation and advisory planning | `house/agent-resource-model.js` | `house/test.js`; planner does not reserve resources or dispatch work |
| `MIM-BRAIN-REGISTRY` | Versioned brain registry, capability routing, privacy and fail-closed invocation | `mim/engine/02-brain-registry.js` | `mim/tests/brain-registry-test.js`; online invocation remains fail-closed |
| `MIM-COMPAT-ADAPTERS` | Legacy-compatible Thai Primary and keyboard adapters | `mim/engine/63-adapters.js` | Adapter and loader-order tests; not all future adapters are covered |
| `MIM-LEARNED-BRAIN-POLICY` | Deterministic related/alternate decisions, feedback and persistence | `mim/engine/60-brain-policy.js` | `mim/tests/brain-policy-test.js`; storage stubs do not prove browser quota or cross-device sync |
| `ANDROID-LLM-GENERATION-OWNERSHIP` | Request-scoped native LLM generation ownership and cancellation | `android/app/src/main/java/app/nino/ActiveLlmGeneration.kt` | `ActiveLlmGenerationTest.kt`; physical device/JNI behavior needs device validation |
| `ANDROID-BRIDGE-REQUEST-OWNERSHIP` | Native bridge request-ID validation and owner-scoped release | `android/app/src/main/java/app/nino/BridgeRequestRegistry.kt` | `BridgeRequestRegistryTest.kt`; not every WebView/process-death path is proven |
| `MIM-THINK-CHAT-END-TO-END` | MiM thinker and chat pipeline | `mim/engine/37-thinker.js`, `mim/engine/50-chat.js` | Loader, engine and brain-reference tests; provider integration and every production lifecycle remain unproven |

### Known evidence gaps already recorded in the ancestor map

- **`GAP-MIM-THINKER-CHAT`:** add deterministic tests for each think stage, fallback/no-guess behavior, teach/forget persistence, evidence references, and `think.begin/step/end/chat.out` ordering.
- **`GAP-ANDROID-BRIDGE-INTEGRATION`:** trace NativeBridge-to-generation ownership end-to-end, including callback lifecycle, duplicate IDs, cancellation races, and JNI error propagation.

These gaps must remain visible until closed by exact-source tests and appropriate runtime evidence. Do not relabel contract-only proof as runtime proof.

## 5. MiM identity and privacy boundary

MiM is NINO's user-taught personal knowledge and memory system. It is not to be relabeled as a generic LLM or silently replaced by a provider model.

- Preserve its learning, retrieval, thinker/chat, feedback, lexicon, adapter, and persistence behavior unless a tested successor proves equivalent or better behavior.
- Personal learned content and user-specific memories remain local/private by default. Never commit them to GitHub, include them in CI artifacts, or send them to an online model/provider without explicit, scoped user consent.
- Public repository records may contain generic code, schemas, test fixtures with synthetic data, capability metadata, and privacy rules—not the user's private memory contents.
- An online adapter must fail closed when consent/authority cannot be independently established.
- Audit existing memory stores and retention/export/deletion semantics before combining or migrating them; avoid creating duplicate memory engines.

## 6. Integration rules for every existing and future subsystem

- Inventory all files from the ancestor snapshot, not only the 77 ancestor-related changed paths; the 2,349-file tree identifies the full ancestral repository state.
- For each subsystem, compare ancestor path/blob SHA with current `main`, inspect current source and callers, and classify it as preserved, evolved, migrated, superseded, missing, or not yet audited.
- A successor must declare the predecessor IDs and prove compatibility with focused regression tests before the old capability is considered replaced.
- Preserve original scripts and skills as usable source or explicitly mapped successors. Never import unreviewed scripts merely because they are present in the ancestor.
- Keep source ownership and permission boundaries intact. Shell execution, file writes, GitHub writes, commits, merges, releases, and device operations must use existing authorization/approval gates.
- Do not make Independent Review a mandatory merge gate; deterministic security, provenance, exact-head CI, regression, and owner authorization remain required.
- Do not claim that a model, agent, provider, or external session participated unless there is direct session evidence.

## 7. Live inspection and evidence format

The consolidated integration PR must expose, at minimum:

- exact base/head commit SHAs and changed-path list;
- ancestor source path and blob SHA;
- current successor path(s) and source diff;
- capability status and dependency/consumer map;
- test command, exact run, pass/fail/skipped status, and evidence link;
- privacy/authority boundary and migration decision;
- unresolved risks and next verifiable step.

Update this registry as integrations are proven. Do not mark a subsystem complete merely because it has been copied, documented, or added to a PR.

## 8. First audit sequence

1. Verify the immutable ancestor and archive ref remain at the exact SHA.
2. Reconcile all 2,349 ancestor paths against current `main`; preserve the complete manifest and report missing/evolved paths.
3. Expand the 11 capability entries into a repository-wide system registry covering Android, WebView/UI, JS, MiM, House, tools/CI, skills, research/docs, and assets.
4. Trace actual runtime entrypoints and producer-consumer chains; explicitly distinguish static dependency edges from runtime reachability.
5. Close the two known evidence gaps and add tests for every migrated capability.
6. Implement MiM improvements in small, reviewable increments with exact-head tests and privacy boundaries intact.

---

**Preservation statement:** The immutable historical ancestor and commit `f562900cbbc67c802f9220d23c72e933d97a62ba` remain the immutable historical source. This registry is a forward-only map for understanding and selectively integrating the complete NINO system without erasing its identity or history.


## 9. Verified post-ancestor evolution already present on current main

A Git compare from the immutable ancestor to current `main` reports **117 commits ahead, zero behind, with the exact immutable-ancestor commit as merge base**, and 49 distinct changed paths. This confirms the current line descends from the ancestor; it does not by itself prove every new subsystem is runtime-wired.

The most important MiM evolution found in that delta is a four-part multi-brain pipeline. These are successors/extensions to the ancestor Brain Registry and must be preserved as one coherent capability family:

| Stable ID | Current source | Observed responsibility | Existing evidence | Explicit limit |
|---|---|---|---|---|
| `MIM-BRAIN-ROUTER` | `mim/engine/64-brain-router.js` | Deterministic bounded fan-out through the existing `BrainRegistry`; sorts candidates, caps selection at four, carries cancellation, and keeps specialist results separate | `mim/tests/brain-router-test.js` | Does not synthesize a final answer; contract tests do not prove every production caller |
| `MIM-MODEL-ROOM` | `mim/engine/65-model-room.js` | Bounded, canonicalized evidence collation; validates result identities/statuses and preserves separate specialist records | `mim/tests/model-room-test.js` | Does not choose a winning brain or write a final answer |
| `MIM-MULTI-BRAIN-PIPELINE` | `mim/engine/66-multi-brain-pipeline.js` | Callable Router → Model Room composition with provenance for candidate, invoked, and omitted brain IDs | `mim/tests/multi-brain-pipeline-test.js` | Returns structured results; final answer synthesis remains outside this module |
| `MIM-TOOL-BRAIN` | `mim/engine/67-tool-brain.js` | Proposal-only classification/catalog of existing tool intents with risk/permission metadata | `mim/tests/tool-brain-test.js` | Explicitly does not dispatch tools; execution remains with existing orchestrator/host permission layers |

**Integration invariant:** the new modules extend the existing registry; they are not permission to create a second brain registry, bypass local-only defaults, merge personal memory with external providers, or turn proposal-only tool classification into execution. Preserve the individual brain outputs and provenance through every later stage.

Other notable post-ancestor additions/changes identified by the same exact-base comparison include:

- **House delivery and coordination:** `house/conversation-bus.js`, `house/delivery-store.js`, `house/coordination-model.js`, `house/coordinator.js`, `house/learning-campus-model.js`, `house/mini-agent-protocol.js`, and `house/agent-resource-model.js`; these contracts and read-only aggregators must not be described as a live multi-agent executor.
- **MiM test/evaluation:** `mim/tests/engine-tests.js`, `mim/tests/loader-order-test.js`, `mim/tests/feedback-ui-test.js`, and `mim/tests/evaluation-fabric-runner.js`; retain the test harnesses and map each to the exact engine behavior it exercises.
- **Trusted repository governance:** `tools/script-filter.js`, `tools/script-admission.json`, `tools/admission-policy.js`, `tools/terminal-agent-workspace.sh`, `tools/gen-codemap.js`, `tools/merge-guard.js`, `tools/merge-guard.sh`, their tests, and the trusted candidate-admission / generated-metadata workflows. These are governance infrastructure and must be assessed from trusted-base source and exact workflow evidence.
- **Architecture and operator records:** `docs/NINO_ARCHITECTURE_INTEGRATION_MAP.md`, `docs/NINO_DOT_AGENT_INTEGRATION.md`, `docs/NINO_ADAPTIVE_ADMISSION_GATE.md`, `docs/SCRIPT_WATER_TREATMENT.md`, `docs/TERMINAL_AGENT_ADMISSION_PIPELINE.md`, `docs/ENGINEERING_RESEARCH_PLAYBOOK.md`, and related research/audit notes. Documentation records design and evidence; it does not establish runtime activation.
- **Other product/configuration surfaces:** `ai/manifest.json`, `chat.html`, `home.json`, `house/state.json`, and `README.md`; changes here require checking the actual consumers and generated-file rules.

The complete 49-path list is available from GitHub's exact comparison between `f562900cbbc67c802f9220d23c72e933d97a62ba` and `main`; the checked-in ancestor manifest remains the full 2,349-path baseline. During the next audit, record every changed path with its current blob SHA, status, caller/consumer, tests, and migration disposition rather than treating this summary as a complete subsystem registry.


## 10. Machine-readable repository-wide registry — first complete snapshot

Added **`house/NINO_SYSTEM_REGISTRY.json`** and its integrity test **`tools/test/pr205-system-registry.test.js`**.

The registry is anchored to exact current-main snapshot `4a1007f9b5a610e099318694daa0c63b9b4894e2` and the immutable historical ancestor. It contains:

- **2,349/2,349** ancestral file records, each retaining path, Git mode, byte size, ancestor blob SHA, current-main status, and current-main blob SHA.
- **49** post-ancestor changed paths: **33 additions and 16 modifications**. No deletion was reported in this comparison.
- **12 subsystem families**: Android/native, application core, architecture/AI docs, developer tooling, GitHub governance, House, MiM, product assets, services, skills, third-party, and WebView UI.
- **16 capability records**: the 11 direct source/test mappings from the ancestor capability map, four post-ancestor Multi-Brain modules, and the first PR #274 local primary-fallback integration.
- **39 skill definitions** indexed by stable slug, category, path, summary, and exact Git blob SHA; the skill manifest contains 119 managed paths, and the root `Skill.md` policy has its own separate pinned SHA.
- A clear evidence policy separating contract tests, loader-order proof, and true runtime proof.

The inventory covers every ancestral path, including assets and skills; it is not limited to the 77 ancestor-related changed paths. The current-main comparison is frozen to the recorded snapshot SHA so later main changes cannot silently rewrite historical evidence. A future refresh must create a new dated/sha-pinned snapshot rather than mutate this record in place.

The integrity test checks every ancestral path and blob SHA against the original baseline, checks every current-main delta blob SHA, checks capability-map cardinality, and checks that all four MiM modules are actually referenced by `chat.html` and the loader-order test.

**CI wiring:** the House workflow now runs the registry integrity test and all four Multi-Brain specialist contract tests on PRs and main pushes. These are automated tests; no live device execution or external-model participation is claimed.


## 11. First runtime integration in the consolidated PR

The source audit distinguished **loaded** from **called**: before this integration, modules 64–67 were present in `chat.html` and covered by loader-order and contract tests, but no call site was found in the actual MiM chat path. They were therefore not labeled as live chat behavior.

PR #274 now adds a narrow, forward-only integration:

- `mim/engine/68-primary-fallback.js` exposes a bounded helper that calls the existing `NINO.MultiBrain` pipeline with the explicit `thai.primary.answer` task and `network: local-only` policy.
- `mim/mim.js` invokes it only when the existing MiM thinker returns its normal `fallback` result. The existing thinker remains the primary answer path.
- `mim/engine/50-chat.js` carries the originating question on the transient `chat.out` event so an asynchronous specialist result can be associated with the correct question.
- A result is accepted only when Model Room returns exactly one successful `thai.primary` specialist with evidence pointing to `mim/data/thai-primary.js`. Otherwise the original fallback is preserved.
- The new path does not read or write the user's taught KnowledgeStore, does not save any user-specific data, does not invoke Nadia or an online provider, and does not dispatch tools.
- Unknown content abstains. The local table's answer is displayed with an explicit source reference.

New deterministic test: `mim/tests/primary-fallback-test.js`. The House workflow runs it alongside the Router, Model Room, Multi-Brain Pipeline, and Tool Brain tests. It also registers the module in `chat.html` and verifies loader/Service Worker asset discovery.

Evidence status: `verified-contract`. Exact head `60749dabfbcebd758f519e72c59a42f60e41f97b` passed the House workflow (including the registry, loader, and five Multi-Brain tests), the Android static/web/MiM/OTA checks, Android local unit tests, and Terminal Agent browser integration. This is not a claim of physical Android device validation or complete multi-brain chat orchestration.


## 12. Repository skill and documentation audit — 2026-12-21

### Scope and baseline

This audit inspected the current `main` inventory and the active PR #272 candidate branch. The observed baseline for this audit was:
- `main`: `931a94f9a4b178de8843f5b1dcdd4f2631281ae4`
- immutable historical ancestor: `f562900cbbc67c802f9220d23c72e933d97a62ba`
- PR #272 head at audit start: `4b3e58f1a6311f123a473101fcc4b1d687d152e7`

The repository tree contained 39 skill books with 39 paired `Skill.md` definitions and 39 paired `notebook.md` files. The curated project documentation inventory contained 37 root, `docs/`, `house/`, and `mim/` guide/manual files. The inventory and content of all 39 skill definitions and all 39 notebooks were inspected; the documentation set was fetched and cross-checked for policy, status, provenance, and stale operational instructions.

### Findings that are already sound

- The root `Skill.md`, `skills/manifest.json`, and the 39 skill definitions are pinned by the current system-registry integrity test. Preserve their existing blobs during ordinary development.
- The skill library consistently uses short trigger descriptions, paired notebooks, explicit safety boundaries, and progressive disclosure for longer supporting material.
- `house/CODEMAP.md`, `NOW.md`, and manifests are generated artifacts; use their canonical generators rather than hand-editing them.
- The immutable-ancestor baseline is historical provenance, not the desired current tree. Current successors must be assessed against their actual source, callers, tests, and permissions.
- MiM's user-taught knowledge and private user material remain private by default and must not be committed or exported without explicit, scoped consent.

### Conflicts and stale-status hazards

1. **Merge-method wording in a pinned skill.** `skills/system/repo-self/github-commander/Skill.md` step 7 says squash may be used when appropriate. The current NINO delivery policy is stricter: preserve shared history, use a normal merge commit by default, and allow squash/rebase only under an explicit current repository policy and owner-approved exception. The skill registry is pinned, so this audit records precedence rather than editing the skill.
2. **Old direct-to-main / fast-forward guidance.** Older decision and design records describe direct commits or fast-forward promotion. The current architecture map on the PR #272 branch now specifies a non-draft PR, `pull_request`/`synchronize`, exact-head checks, and a merge commit. The `tools/file-roles.json` description for that map still contains a stale direct-to-main label. It is recorded as a follow-up rather than hand-edited here, because the generated NOW snapshot must be refreshed through its canonical generator in the same change.
3. **Phase-specific Draft and independent-review text.** `docs/CLAUDE_AI_REMOTE_MCP.md` is a design proposal for a separate Gateway phase and contains a Draft/independent-review instruction. It is not the current general NINO delivery policy. Use `docs/GITHUB_WORKFLOW_DELIVERY_POLICY.md` for current PR delivery; optional independent review is not a universal blocker unless actual branch rules or an owner decision require it.
4. **Dated status records are not live state.** `DECISIONS.md`, historical sections of `HANDOFF.md`, `docs/MULTI_BRAIN_AUDIT.md`, `docs/MULTI_BRAIN_STREAMING_PROTOCOL.md`, and dated RepoScout/admission audits contain checkpoint-specific statements such as “not yet implemented” or “not merged”. Keep those records as history; re-fetch GitHub and inspect current source before treating a status as current.
5. **Legacy MiM manual terminology and workflow instructions.** `mim/MANUAL_TH.md` retains an older “Local AI” title/appendix and references older workflow mirroring/upload steps. Treat those portions as legacy context, not a definition of MiM's current identity or an instruction to duplicate workflows without checking the current `.github/workflows/` and Android CI sources.
6. **Admission graph status is branch-sensitive.** `docs/NINO_ADAPTIVE_ADMISSION_GATE.md` describes the dependency-impact graph as incomplete on the audited `main`. PR #272 adds a static dependency-impact implementation on its branch. Do not describe that capability as integrated into `main` until PR #272 is merged and post-merge state is verified.
7. **Generated-file role descriptions can drift.** The architecture-map role text in `tools/file-roles.json` still describes the retired direct-to-main flow, even though the PR #272 version of the architecture map now specifies PR-based delivery. This mismatch is recorded for a follow-up that updates the source role and regenerates `NOW.md` through the canonical generator; this audit does not hand-edit generated output.

### Change-control decisions

- No changes were made to the immutable ancestor, its merge commit, or its ancestry.
- No root `Skill.md`, skill definition, skill notebook, `skills/manifest.json`, or `house/CAPABILITIES-LOCKED.md` was edited.
- No new parallel Git engine or commit subsystem was introduced; the Git commit policy documents the existing Git object/ref model and the connected GitHub Git Database API path.
- The audit does not claim that every design proposal is runtime implemented, that a Terminal Agent shell is connected, or that every ancestral capability has been re-executed.

### Candidate admission result observed during this audit

The trusted Candidate Admission workflow was exercised on the PR #272 descendant to test the repository's trusted metadata path. Runs `50765401511` (base PR #272 head `4b3e58f1a6311f123a473101fcc4b1d687d152e7`) and `50765581937` (audit commit `c763706c6c449905a4e77588aa88e7397f006bb5`) both failed at the trusted-base Script Water Treatment step with the exact finding: `script quarantined: missing admission record for tools/ci-gate.sh`. The failure is present on the original PR #272 head before this documentation change. No gate was bypassed. The candidate branch is not accepted by that trusted admission workflow until the changed ancestor script(s) have valid trusted capability mapping and admission evidence.

### Follow-up rules

1. Keep this audit as a dated checkpoint; append a later audit rather than rewriting its historical observations.
2. When PR #272 merges, update the admission-graph status from “candidate branch” to the exact verified main commit and run.
3. If the pinned skill registry is ever changed, create a separately approved registry migration with explicit versioning and preserved ancestor blob hashes.
4. For every future Git write, record the base SHA, parent SHA, resulting commit SHA, tree, changed paths, exact-head checks, and merge SHA where applicable.