# PR #205 Capability-to-Test Map

## Authority and safety
- Immutable ancestor: PR #205 merge `f562900cbbc67c802f9220d23c72e933d97a62ba`.
- This map describes the relationship between ancestor source modules and tests already present at that exact ancestor.
- It does not edit, copy forward, or redefine PR #205. The map itself is a derived index, not a new source of architectural truth.
- A test reference is not proof of a current passing run. CI evidence must always be tied to an exact commit and workflow run.
- Status meanings: **direct** = named test cases exercise the capability contract; **partial** = only structural or indirect coverage exists; **gap** = no sufficient direct evidence has been identified.

## Coverage summary
| Capability | Source | Existing evidence | Status |
|---|---|---|---|
| Shared conversation bus and delivery lifecycle | `house/conversation-bus.js`, `house/delivery-store.js` | `house/test.js`: envelope, deduplication, cursor/checkpoint, delivery transitions, hash-chain and recovery cases | Direct |
| Agent/task contracts and read-only coordination | `house/coordination-model.js`, `house/coordinator.js` | `house/test.js`: agent/task validation, lease/fencing, transitions, dependencies, path conflicts and advisory batches | Direct |
| Learning Campus contracts | `house/learning-campus-model.js` | `house/test.js`: thread, lesson provenance, council bounds and context allowlist lifecycle | Direct |
| Mini-Agent Council protocol | `house/mini-agent-protocol.js` | `house/test.js`: identity, bounded sessions/turns, cross-review and evidence-backed transitions | Direct |
| Resource advisory model | `house/agent-resource-model.js` | `house/test.js`: capacity, duplicate IDs, stale heartbeat, limits and no-write planner | Direct |
| Brain Registry | `mim/engine/02-brain-registry.js` | `mim/tests/brain-registry-test.js`: registration, duplicate rejection, routing, privacy and fail-closed invocation | Direct |
| Compatibility adapters | `mim/engine/63-adapters.js` | `mim/tests/brain-registry-adapters-test.js`, `mim/tests/loader-order-test.js` | Direct |
| Learned brain policy | `mim/engine/60-brain-policy.js` | `mim/tests/brain-policy-test.js`: baseline behavior, feedback, persistence and turn-scoped IDs | Direct |
| Android LLM generation ownership | `ActiveLlmGeneration.kt` | `ActiveLlmGenerationTest.kt`: stale/non-owner cancellation, reset races and retry | Direct |
| Android bridge request ownership | `BridgeRequestRegistry.kt` | `BridgeRequestRegistryTest.kt`: ID validation, duplicate ownership and concurrency | Direct |
| House status builder | `house/build.js` | `house/test.js`: inbox/transcript parsing, newest transcript selection and state assembly | Direct |
| NOW repository status map | `tools/make-now.js` | `tools/test/web.test.js`: deterministic build, role coverage, skill inventory and exact NOW.md synchronization | Direct |
| MiM thinker/chat end-to-end | `37-thinker.js`, `50-chat.js` | Current evidence is mainly loader-order coverage | Partial |

## Explicit gaps
1. MiM thinker/chat needs dedicated deterministic tests for each thinking stage, retrieval/composition/fallback, teaching and forgetting, evidence references, and event ordering.
2. Android bridge integration needs end-to-end coverage from WebView/native bridge through generation ownership, callback lifecycle, cancellation races and JNI failures.
3. Tests of pure models do not prove that a live provider participated, that a production resource was reserved, or that a deployment path is safe.
4. No capability is considered proven solely because it appears in a `preserves` admission field.

## Admission rule enforced by the current filter revision
The current filter no longer accepts free-form preservation prose. A changed ancestor script must:
- reference one or more valid capability IDs;
- reference the exact existing test paths listed for those IDs, or add a reviewed new test;
- pass the referenced tests in CI on the exact PR head;
- fail closed if a capability ID, source path, test path, or evidence anchor is unknown;
- mark uncovered capabilities as `partial` or `gap`, never silently upgrade them to `direct`.

The filter enforces the stable-ID/source-path/test-anchor contract. In trusted-base mode, it reads the capability map and evidence anchors from the trusted base checkout, not the PR worktree. This still does not prove every runtime behavior: CI must execute the referenced tests on the exact PR head, and the explicit partial/gap entries remain quarantined.
