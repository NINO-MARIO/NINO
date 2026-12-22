# NINO Cognitive Operating Layer

**Status:** Architecture and integration contract; source reconnaissance only. This document does not claim a new runtime coordinator has been implemented.
**Baseline:** `main` at `df22edd5c757a84b0a9748dec327b89a931d7747`.
**Related contract:** `docs/CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md`.
**Purpose:** Compose NINO's existing context, memory, knowledge, retrieval, planning, tools, and evaluation capabilities without replacing them or merging their trust/privacy boundaries.

## 1. Core decision

The Cognitive Operating Layer is a **composition of existing NINO capabilities**, not a new LLM, model-weight modification, universal memory database, or duplicate agent framework.

It should provide a consistent task lifecycle and evidence contract around the existing modules:

```mermaid
flowchart TD
  U[User request] --> O[Existing Orchestrator]
  O --> C[Context selection and budget]
  C --> M[Session memory]
  C --> K[User-taught knowledge]
  C --> P[Library / skill-page retrieval]
  C --> I[MiM personal knowledge]
  M --> A[Evidence-aware task plan]
  K --> A
  P --> A
  I --> A
  A --> T[Existing tool adapters]
  T --> V[Verification and regression]
  V --> R[Result + evidence + handoff]
  V --> E[Offline evaluation fabric]
  E -. reviewed improvements .-> O
```

**Diagram legend:** Existing source areas are shown as inputs/components based on inspected code. The single composition path, evidence-aware plan, and feedback connection are **proposed**, not verified runtime wiring. The diagram is not proof that all sources currently participate in one request.

## 2. Existing capability inventory

| Capability | Existing source | What source inspection establishes | Boundary / unknown |
|---|---|---|---|
| Code-mode task orchestration | `js/orchestrator-core.js`, `js/orchestrator-tools.js`, `js/modes-session.js` | Intent classification, system-prompt construction, file/context handling, checklist/tool dispatch paths exist; `modes-session.js` calls `retrieveContext` and builds the prompt | Source-level call sites are verified; each user-facing mode/turn still needs its own runtime evidence |
| Context budgeting | `js/context-manager.js`, `js/modes-session.js`, `js/orchestrator-core.js`, `app.js` | `modes-session.js` constructs `ContextManager`; orchestration updates prompt size; app exposes a max-token budget setting | Token estimates are character-based; provider-specific runtime accuracy needs measurement |
| Session memory | `js/memory.js`, `js/modes-session.js`, `js/orchestrator-tools.js` | Facts, events, summaries, semantic ranking, context assembly, compaction, task summaries; both session/orchestrator paths call `retrieveContext` | Its persistence/restore lifecycle and all callers must be traced before changing ownership |
| Chat-history summary | `js/chat-memory.js` | Normalizes messages, extractive summary, optional model summarizer, system block | Distinct from project/session memory; do not collapse without lifecycle evidence |
| User-taught knowledge | `js/knowledge.js`, `chat.html` | Stores Markdown in `skills/lab/knowledge/`, chunks and ranks by BM25; `chat.html` loads the module | Must preserve user ownership and its current storage/privacy semantics; do not merge this corpus with skill-book pages |
| Book/page retrieval | `js/knowledge-pages.js`, `js/knowledge-search.js`, `js/knowledge-tools.js`, `chat.html` | `chat.html` loads the pages store, Hybrid RRF, then knowledge search/tools; browser tests exercise `knowledge_search` through the real `dispatchTool` path | Separate corpus and result contract from user-taught knowledge; keep the script load order intact |
| MiM retrieval | `mim/engine/30-retrieval.js` and `mim/*` | Exact-first retrieval, then calibrated similarity against MiM's own store | MiM is not interchangeable with provider LLMs or generic app memory |
| Offline evaluation | `mim/tests/evaluation-fabric-runner.js` and `mim/tests/*eval*` | Aggregates deterministic offline evaluations/contracts; reports networkAccess=false and productionIntegration=false | Does not prove live-provider quality or full app-turn integration |
| GitHub tool capability | `github-agent.js`, `js/term.js`, `js/orchestrator-tools.js` | Shared GitHub implementation with distinct consumer adapters | Registry presence is not permission; Terminal Agent read-only allowlist remains unchanged |
| House coordination contracts | `house/conversation-bus.js`, `house/coordinator.js` | Validated message/cursor/checkpoint and read-only coordination models exist | Tests/models do not prove live dispatch, provider participation, or production leases |

## 2.1 Verified browser load and call order

The inspected `chat.html` script order provides concrete integration evidence:
- `js/context-manager.js` loads before `js/modes-session.js`; the session constructor creates a `ContextManager`.
- `js/memory.js` loads before `js/modes-session.js`; the session/orchestrator code calls `retrieveContext`.
- `js/knowledge.js` loads in the main script sequence.
- `js/knowledge-pages.js` and `js/hybrid-rrf.js` load before the final `js/knowledge-search.js` and `js/knowledge-tools.js` scripts.
- `js/knowledge-tools.js` wraps the existing `dispatchTool` and system-prompt builders; its browser tests exercise that dispatch path and the classroom post-lesson writer.

This establishes **source-level browser wiring and browser-test coverage** for these paths. It does not prove physical Android behavior, every normal chat turn using every knowledge source, or live external-provider participation. Do not reorder these scripts without updating and running the relevant browser tests.

## 3. Non-negotiable separation of concerns

1. **Model/provider:** generates outputs. NINO may supply context, constraints, tools, and evaluations; it cannot edit proprietary GPT-6 weights or hidden model internals.
2. **Orchestrator:** owns the active task lifecycle, intent, plan, tool dispatch, cancellation, and completion state for its actual consumer.
3. **Context manager:** owns budget calculations and history selection. It must not become a second memory store.
4. **Memory:** facts/events/summaries retain their existing owner, persistence, retention, and privacy rules.
5. **Knowledge corpora:** user-taught knowledge, skill-book pages, and MiM's personal knowledge remain separately attributable. Retrieval must retain source identity and provenance.
6. **Tools:** each consumer keeps its own authorization boundary. A shared registry does not grant every consumer every tool.
7. **Evaluation:** offline tests can compare retrieval/behavior deterministically; they do not self-certify production integration or automatically rewrite prompts/knowledge.

## 4. Proposed request contract

A future integration adapter may normalize retrieval outputs without moving the underlying data:

```json
{
  "schema": "nino.cognitive-context.v1",
  "request_id": "stable-request-id",
  "query": "task-specific query",
  "sources": [
    {
      "source_id": "user-knowledge",
      "owner": "current-user",
      "scope": "user-taught",
      "items": [
        {
          "item_id": "stable-source-item-id",
          "text": "bounded evidence excerpt",
          "score": 0.0,
          "provenance": "source path or native reference"
        }
      ]
    }
  ],
  "budget": {
    "max_context_tokens": 0,
    "reserved_output_tokens": 0
  }
}
```

This is a **proposed envelope only**. The example values are placeholders, not runtime defaults. A production schema must define validation, truncation, ordering, cancellation, staleness, source failures, duplicate handling, and compatibility before any consumer uses it.

Required invariants:
- Every item retains source ID, owner/scope, and provenance through ranking, prompt assembly, and reporting.
- Missing or failed sources are explicit; they are not silently represented as empty successful results.
- Retrieval scores from different engines are not assumed comparable without calibration.
- The context budget is applied after source selection and before prompt submission; truncation must preserve provenance and not split structured records.
- Pinned facts and user-directed constraints cannot be displaced by low-confidence retrieval.
- No personal knowledge is copied to a repository, shared corpus, or another user's profile.
- MiM's current fail-closed invocation and consent boundaries remain intact.
- Tool selection is a separate authorization decision, not a side effect of retrieval.

## 5. Target task lifecycle

1. **Intake:** assign request/correlation identity; classify chat, research, code, or other task without prematurely invoking tools.
2. **Scope:** identify user intent, constraints, data sensitivity, allowed sources, and expected completion evidence.
3. **Retrieve:** query only relevant existing sources; keep source ownership and provenance.
4. **Synthesize context:** deduplicate by stable source identity, calibrate/rank within known semantics, apply context budget, and preserve high-priority constraints.
5. **Plan:** express steps, dependencies, affected components, risk, expected outputs, and verification criteria.
6. **Authorize tools:** use the current consumer-specific allowlist/approval path. Read-only consumers remain read-only.
7. **Execute:** perform bounded actions with cancellation, timeout, and state transitions owned by the existing orchestrator.
8. **Verify:** test the changed behavior, inspect exact diffs, and distinguish unit, integration, browser, device, and live-provider evidence.
9. **Report:** return outcome, sources, exact revision, tests, skipped checks, limitations, and next safe action.
10. **Learn safely:** update evaluations or documentation only from reviewed evidence. Never auto-promote uncertain output into pinned memory or user knowledge.

## 6. Integration gaps to close before runtime wiring

| Gap | Why it matters | Required proof before implementation |
|---|---|---|
| Full consumer/caller inventory for memory and knowledge APIs | Prevent dead adapters and duplicate retrieval paths | Source search plus script load order, call sites, and browser tests |
| Shared source/provenance envelope | Prevent source identity loss and accidental cross-scope mixing | Schema tests for valid, invalid, stale, duplicate, and missing-source cases |
| Cross-retriever ranking policy | BM25, RRF, and semantic similarity scores are not automatically comparable | Held-out query set, per-source metrics, calibration and negative cases |
| Context budget ownership | Avoid double trimming or hidden truncation | One owner per budget transition; tests for oversized prompt/history and structured evidence |
| Task plan/evidence lifecycle | Ensure completion claims map to actual tool/test results | State-machine tests for cancellation, retries, failure, partial completion, and handoff |
| Runtime integration | Existing tests are not proof of live participation | Browser/app test and named runtime/provider observation for each claimed path |

Do not close these gaps by creating another memory database, retrieval engine, scheduler, tool registry, or agent roster.

## 7. Phased implementation sequence

### Phase A — Baseline and contracts
- Keep the source inventory current.
- Trace all actual callers and script load order for the existing memory, context, and knowledge modules.
- Define the smallest normalized evidence envelope and ownership rules.
- Add schema/contract tests before wiring a new consumer.

### Phase B — Retrieval adapter
- Add a thin adapter only if caller tracing proves no suitable existing adapter exists.
- Call existing retrieval engines; do not move or duplicate their stores.
- Return source-scoped evidence with stable references and bounded excerpts.
- Add tests proving source isolation, failure transparency, and deterministic ordering.

### Phase C — Context assembly
- Reuse the existing ContextManager and actual prompt owner.
- Make budget allocation observable and single-owned.
- Test that pinned instructions survive, low-confidence items are bounded, and truncation preserves provenance.

### Phase D — Plan and tool lifecycle
- Extend the existing orchestrator only where its current contract lacks a required state.
- Keep read-only discovery, approval, and write execution as distinct permissions.
- Add cancellation, retry, partial-completion, and evidence-link tests.

### Phase E — Evaluation and improvement loop
- Extend the existing Evaluation Fabric rather than adding a second runner.
- Separate retrieval quality, context selection, task completion, tool safety, and runtime integration metrics.
- Use held-out/negative cases; prevent evaluation data leakage.
- Make improvements reviewable and reversible; no automatic model or memory mutation.

## 8. Acceptance criteria

A phase is complete only when:
- Its source owners and consumers are named and verified.
- The contract has positive, negative, boundary, repeated, and failure-path tests appropriate to the phase.
- Existing capabilities remain available and their regression tests pass.
- Privacy, permissions, cancellation, and retention boundaries are unchanged or explicitly reviewed.
- The exact commit/PR head and check outcomes are recorded.
- Skipped, queued, cancelled, and not-run checks remain distinct from passed checks.
- Runtime claims are backed by the named runtime; unit tests alone are not enough.

## 9. Current status

- **Verified:** the source modules and offline evaluation runner listed above exist at the stated baseline.
- **Verified:** the offline evaluation runner explicitly describes itself as offline/read-only and not production-integrated.
- **Proposed:** a single normalized evidence contract and a staged composition path.
- **Unknown:** whether every existing knowledge/memory API is consumed by every normal chat/code turn; this requires full caller and runtime tracing.
- **Not claimed:** a unified cognitive runtime, live multi-agent deliberation, cross-provider memory, persistent background operation, or any modification to GPT-6 weights.

The next code change must target one proven integration gap from Section 6 and include a regression test. Do not implement the whole diagram as a large rewrite.
