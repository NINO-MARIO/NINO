# NINO Permanent Identity — PR #205 Ancestry and System Registry

**Status:** Canonical preservation and integration charter  
**Repository:** `NINO-MARIO/NINO`  
**Immutable PR #205 merge ancestor:** `f562900cbbc67c802f9220d23c72e933d97a62ba`  
**Permanent archive ref:** `archive/pr205-immutable-ancestor` (created directly at the immutable ancestor SHA)  
**Forward development:** `main` and reviewed integration branches only

## 1. Non-negotiable ancestry rule

PR #205 is the permanent ancestral source of NINO's original capabilities, structures, scripts, skills, contracts, and engineering history.

- Never delete PR #205, its merge commit, its ancestry, or its historical evidence.
- Never rewrite, force-push over, amend, retarget, or otherwise mutate PR #205 or its ancestors.
- The exact immutable merge commit is `f562900cbbc67c802f9220d23c72e933d97a62ba`.
- The branch `archive/pr205-immutable-ancestor` is an additional stable Git reference to that exact commit. It is not a substitute for the original PR or its merge history.
- All new work must move forward from current `main`; migration means audited forward-porting, adaptation, or explicit reuse—not rewriting the ancestor.
- Do not weaken repository branch protection or rulesets as part of this charter.

## 2. What “remember NINO's identity” means

Every NINO subsystem must be discoverable through a traceable registry that records:

1. **Identity:** stable system ID, name, purpose, owner/boundary, and lifecycle status.
2. **Source:** canonical source paths and their historical PR #205 provenance where applicable.
3. **Dependencies:** imports, runtime entry points, producers, consumers, adapters, and native bridges.
4. **Capabilities:** what it can actually do, and what it explicitly cannot do.
5. **Evidence:** tests, workflows, exact commit SHA, device/browser observations, and known limitations.
6. **Privacy and authority:** data classification, local/online boundary, consent, permissions, and execution gates.
7. **Evolution:** current successor, migration decision, compatibility contract, and regression obligations.

A filename, design document, schema test, PR description, or passing unrelated CI job is not proof of runtime capability. Registry states must distinguish at least `verified-runtime`, `verified-contract`, `partial`, `planned`, `deprecated-with-successor`, and `unknown`.

## 3. Immutable source inventory and provenance

The repository's checked-in baseline `tools/baselines/pr205-tree.json` is the machine-readable path-and-blob-SHA inventory for the PR #205 ancestor:

- Ancestor tree SHA: `1411a64818a30b03f76e4046d2ce08611d40d972`
- Snapshot records: **2,349 files**
- PR #205 changed paths: **77**
- The baseline records each path, Git mode, blob SHA, and size. It is a provenance manifest, not a second copy of all file bytes; the Git ancestor and archive ref preserve the actual content.

The ancestor spans the Android application and native bridge, WebView/UI, JavaScript systems, MiM, House coordination and delivery, tools and CI, skills, research/docs, and game/assets. The inventory includes, among others, 120 files under `skills/`, 109 under `mim/`, 107 under `android/`, 94 under `js/`, 22 under `house/`, and 345 under `tools/`. Large asset families are part of the historical identity too; they must not be silently omitted from a completeness audit.

## 4. PR #205 capability map — starting evidence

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

- Inventory all files from the ancestor snapshot, not only files changed by PR #205. The 77 changed paths identify the PR delta; the 2,349-file tree identifies the full ancestral repository state.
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

**Preservation statement:** PR #205 and commit `f562900cbbc67c802f9220d23c72e933d97a62ba` remain the immutable historical source. This registry is a forward-only map for understanding and selectively integrating the complete NINO system without erasing its identity or history.
