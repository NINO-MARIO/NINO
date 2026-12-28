# GitHub Topics Research & NINO Adoption Plan

**Research date:** 2026-12-22  
**Repository baseline:** `NINO-MARIO/NINO` main at `2a4ccac8de57406a998a9bcc382a4b8d8ee9eef5`  
**Purpose:** Extract useful engineering patterns from the supplied ZIP and relevant GitHub Topics, then map each pattern to NINO's existing owners and systems. This is a research/adoption record, not a claim that every proposed runtime capability is implemented.

## Executive decision

1. **Do not import or execute the supplied `chatgpt-6-pro-client-main.zip`.** Its claimed feature list is not substantiated by a conventional buildable project structure in the archive. The source is not trusted.
2. **Do not replace NINO's current orchestration, retrieval, memory, evaluation, or admission systems with a third-party framework.** NINO already has substantial owners and contracts for these domains.
3. **Adopt patterns, not dependencies:** explicit task state, source-attributed knowledge, deterministic codebase indexing, durable handoff receipts, evaluation datasets, traceable tool calls, least-privilege capability contracts, and reproducible evidence.
4. **The highest-value next implementation is a read-only, incremental code/dependency intelligence index connected to the existing CODEMAP and admission/test-impact path.** It must be proven to reduce missed dependencies or unnecessary test work before becoming a required gate.
5. **No new database, vector store, agent framework, MCP gateway, telemetry vendor, or scheduler is authorized by this research alone.** Reuse existing owners and prove a concrete gap first.

## 1. Supplied ZIP audit

Archive: `chatgpt-6-pro-client-main.zip`  
Inspection method: list archive entries, inspect file headers/content, compare file hashes, inspect configuration and source text. No executable, DLL, encrypted payload, or script was run.

### Observations

- 33 archive entries, including directories.
- No `README.md`, `package.json`, `Cargo.toml`, Electron application manifest, lockfile, or conventional reproducible build entry point was present.
- `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, and `license.md` have identical byte length and identical SHA-256 content. Their contents are promotional project copy rather than five distinct policy documents.
- Files named `.dll` begin with readable C source text (for example, `#include <windows.h>`), not a normal Windows PE/DLL header. The extension therefore does not match the inspected content.
- Two `.enc` files declare AES-256-GCM encrypted payloads. Their plaintext, key provenance, nonce/tag handling, and purpose cannot be verified from the archive.
- Large Rust, Python, C, and Go files contain many opaque/generated-looking identifiers. Their behavior, dependency graph, tests, and buildability cannot be established from names or marketing text.
- The changelog claims Electron, SQLite, PDF chat, code sandbox, streaming, prompt templates, and image generation, but the archive does not provide sufficient project manifests and test evidence to verify those claims.

### Disposition

**Quarantine / do not use.** This is not a finding that the archive is malware; it is a finding that provenance, buildability, implementation claims, and safety are unverified. Do not run, load, decrypt, compile, or copy its payloads into NINO. Keep the archive outside the repository and use only independently re-designed ideas listed below.

### Ideas worth retaining as requirements (not code)

- Multiple conversation workspaces/tabs and folder organization.
- Local, durable conversation history with explicit export/backup and recovery behavior.
- Document ingestion with citations and source-aware question answering.
- Reusable prompt/task templates.
- A restricted code-preview environment, only if a real isolated execution boundary is available.
- Streaming UI with cancellation and clear task status.
- Themes and focus-oriented presentation.

NINO already has chat/session memory, knowledge stores, classroom/library retrieval, tool dispatch, and Android/WebView UI. These ideas should be mapped to those existing owners before any new feature is designed.

## 2. GitHub Topics surveyed

GitHub Topics are discovery indexes, not quality, safety, maintenance, or license certifications. Search results change over time. The following survey is scoped to NINO's needs rather than every repository on GitHub.

| Topic family | Examples discovered | Useful pattern | NINO disposition |
|---|---|---|---|
| AI agents / multi-agent | [ai-agents](https://github.com/topics/ai-agents), [multi-agent](https://github.com/topics/multi-agent), [agent-framework](https://github.com/topics/agent-framework), [agent-orchestration](https://github.com/topics/agent-orchestration) | Specialized roles, explicit routing, durable work state, bounded delegation | Reuse NINO's orchestrator, House Bus, six PR lanes and task envelopes; do not add another agent framework |
| MCP and tool integration | [mcp-server](https://github.com/topics/mcp-server), [mcp-servers](https://github.com/topics/mcp-servers) | Standardized tools/resources/prompts; local stdio or remote HTTP transports; client adapters | Continue the single-Gateway / client-profile design already specified in the Cognitive Operating Layer; keep server-side authorization |
| Code intelligence / graph | [knowledge-graph](https://github.com/topics/knowledge-graph), [code-analysis](https://github.com/topics/code-analysis) | Deterministic AST parsing, symbol/reference edges, explainable dependency maps, impact-aware retrieval | Extend CODEMAP and the existing dependency/test-impact plan; start read-only and deterministic |
| Memory / context | [agent-memory](https://github.com/topics/agent-memory), [agentmemory](https://github.com/topics/agentmemory) | Source-attributed notes, local-first storage, ranked retrieval, shared project logs with explicit ownership | Preserve NINO's separate session memory, user-taught knowledge, book pages, and private MiM; share only permitted project facts |
| RAG / retrieval | [agent-framework](https://github.com/topics/agent-framework), [knowledge-graph](https://github.com/topics/knowledge-graph) | Modular retrieval pipelines, source filters, reranking, evidence-aware synthesis | Reuse BM25, Hybrid RRF, MiM retrieval and current adapters; evaluate before adding a new retriever |
| Evaluation / observability | [llm-evaluation](https://github.com/topics/llm-evaluation), [llm-observability](https://github.com/topics/llm-observability), [observability](https://github.com/topics/observability) | Correlated traces, prompt/agent/tool spans, offline evals, regression datasets, redacted metadata | Extend the existing offline Evaluation Fabric and task evidence; consider a lightweight trace contract before any vendor |
| Workflow / durable execution | [workflow-engine](https://github.com/topics/workflow-engine), [agent-orchestration](https://github.com/topics/agent-orchestration) | Dependency DAGs, checkpoints, retry limits, cancellation, idempotency, resumable jobs | Reuse existing orchestrator and candidate-loop design; do not add a second scheduler |
| Offline-first | [offline-first](https://github.com/topics/offline-first), [offline-first-sync](https://github.com/topics/offline-first-sync) | Local writes, explicit sync state, idempotent replay, conflict handling, backup/restore | Preserve NINO's local-first behavior; audit actual storage/sync callers before changing schemas |
| Static analysis / CI | [static-code-analysis](https://github.com/topics/static-code-analysis), [ci-cd](https://github.com/topics/ci-cd), [ci-cd-security](https://github.com/topics/ci-cd-security) | Deterministic lint/security gates, exact-input evidence, dependency-aware test selection | Reuse current trusted admission, static checks, domain tests and PR #205 capability mapping |
| Skill / supply-chain security | [security-scanner](https://github.com/topics/security-scanner), [supply-chain-security](https://github.com/topics/supply-chain-security) | Inspect agent skills/plugins before installation; detect prompt injection, data exfiltration, unsafe dependencies | Strengthen intake review for external skills, MCP servers, scripts and archives; never treat README claims as proof |

### Representative repositories reviewed

These are examples for pattern study, not dependencies selected for installation:

- [Graphify](https://github.com/Graphify-Labs/graphify) — deterministic codebase-to-knowledge-graph approach, AST-oriented relationships and source-explainable edges.
- [DeusData/codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp) — local code intelligence connecting code, documentation, schemas and infrastructure, with change-aware test selection.
- [LangGraph](https://github.com/langchain-ai/langgraph) — graph-based agent orchestration and stateful workflow concepts.
- [Haystack](https://github.com/deepset-ai/haystack) — modular retrieval and pipeline composition with explicit control over retrieval, routing and generation.
- [Model Context Protocol reference servers](https://github.com/modelcontextprotocol/servers) — examples of capability exposure through MCP.
- [Langfuse](https://github.com/langfuse/langfuse) — tracing, evaluation and prompt/skill management concepts with OpenTelemetry.
- [Promptfoo](https://github.com/promptfoo/promptfoo) — declarative prompt/agent/RAG regression and security evaluation.
- [NVIDIA SkillSpector](https://github.com/NVIDIA/skillspector) — security-review pattern for agent skills and supply-chain inputs; verify current project availability and license before any future use.

## 3. Cross-check against NINO's existing architecture

The repository already documents and/or contains owners for most of these domains:

| Domain | Existing NINO owner / evidence | What must not be duplicated |
|---|---|---|
| Orchestration | `js/orchestrator-core.js`, `js/orchestrator-tools.js`, `js/modes-session.js` | A second agent runtime or competing task router |
| Context budget | `js/context-manager.js` | A second prompt/context budget manager |
| Session memory | `js/memory.js`, `js/chat-memory.js` | A universal store that erases lifecycle distinctions |
| User-taught knowledge | `js/knowledge.js` | Merging user-owned knowledge with private MiM or project docs |
| Book/page retrieval | `js/knowledge-pages.js`, `js/knowledge-search.js`, `js/hybrid-rrf.js` | A parallel RAG engine or vector DB without measured need |
| MiM | `mim/engine/30-retrieval.js` and `mim/*` | Exporting or merging private MiM memory into shared project memory |
| Evaluation | `mim/tests/evaluation-fabric-runner.js` and existing eval suites | A second test/evaluation runner |
| GitHub and tools | `github-agent.js`, `js/term.js`, `js/orchestrator-tools.js` | A new unrestricted tool facade or permission bypass |
| House coordination | `house/conversation-bus.js`, `house/coordinator.js` | A competing message bus or false live-delivery claims |
| Repo navigation | `house/CODEMAP.md`, file-role registry, skill manifest | A second hand-maintained repository map |
| Admission / CI | `tools/verify-all.sh`, `tools/ci-gate.sh`, `tools/check.js`, trusted admission and PR #205 capability map | Duplicate scanners, weakened gates, or stale green-check reuse |

The detailed Cognitive Operating Layer remains the authoritative source for the full inventory and known integration gaps. This research does not supersede it.

## 4. NINO adoption decisions

### Adopt as design rules now

1. **One task envelope across lanes.** Every delegated task carries task ID, creator intent class, target repository, base SHA, allowed paths/capabilities, lane owner, deadline, cancellation state, expected outputs, and evidence references.
2. **Explicit state transitions and receipts.** Preserve the distinction between planned, started, posted, fetched, injected, acknowledged, completed, failed, cancelled and expired. A state transition requires evidence from its actual owner.
3. **Provenance-preserving retrieval.** Every retrieved item carries source ID, owner/scope, revision, timestamp and bounded excerpt. Retrieval failure is explicit; private MiM remains separate.
4. **Deterministic-first evaluation.** Run code/schema/security gates before optional model-based quality judging. Model judges may explain or rank; they do not replace hard safety gates.
5. **Traceable operations.** Correlate request → plan → retrieval → tool call → verification → report using a stable ID. Redact secrets and private memory; do not store raw hidden reasoning.
6. **Least-privilege capability contracts.** Each client/lane sees only the tools it needs. A registry entry is descriptive, not a permission grant. Authorization is enforced by the capability owner.
7. **Reproducible and resumable work.** Checkpoint exact input fingerprints, idempotency keys, retry ceilings, cancellation and partial-completion status. Never replay side effects without deduplication.

### Prioritized engineering candidates

| Priority | Candidate | Integration point | Acceptance evidence | Status |
|---|---|---|---|---|
| P0 | Task/agent event receipt schema | Existing orchestrator + House Bus + evidence handoff | Contract tests for duplicate, stale, missing, reordered, cancelled and replayed events | Proposed |
| P0 | Privileged-action authorization coverage | CIP + GitHub write/commit/PR/merge/release/deploy boundaries | Negative tests prove every mutation fails closed without matching authorization and exact scope | Gap already identified |
| P1 | Read-only AST/dependency intelligence | CODEMAP + file-role registry + admission/test-impact selection | Deterministic output, explainable edges, stable hashes, false-negative tests; unknown edges increase test tier | Candidate |
| P1 | Evaluation corpus for routing/retrieval/tool safety | Existing Evaluation Fabric | Held-out positive/negative/adversarial cases; no evaluation-data leakage; exact regression results | Candidate |
| P1 | Minimal structured trace envelope | Existing task/evidence logging owners | End-to-end correlation across one real browser workflow; redaction and retention tests | Candidate |
| P2 | Offline sync/recovery audit | Existing Android storage and sync paths | Multi-session restart, idempotent replay, conflict, backup/restore and data-preservation tests | Requires source tracing |
| P2 | MCP client-profile contract | Existing remote Gateway proposal | Authenticated handshake, per-client allowlist, source scope, revocation and invocation evidence | Proposed; not live |

### Explicitly defer or reject

- **Reject importing the ZIP's source/binaries/encrypted payloads.**
- **Defer adopting LangGraph, Haystack, Langfuse, Promptfoo, or a new graph database as runtime dependencies.** Borrow design patterns first; add a dependency only after a measured gap, license/security review, footprint analysis and owner approval.
- **Defer broad agent swarms and self-modifying agents.** NINO needs reliable task boundaries and receipts before increasing parallel autonomy.
- **Reject any claim that a candidate worktree is a sandbox.** Executable untrusted code requires a separate ephemeral OS/container boundary with no secrets and constrained resources.
- **Do not auto-promote retrieved web content, model outputs, agent notes, or generated plans into pinned memory or permissions.**
- **Do not move private MiM content, raw conversation history, credentials, or secrets into GitHub artifacts or shared traces.**

## 5. Target composition — reuse, do not replace

```text
Creator request
  -> CIP / typed target + scope + authorization
  -> existing orchestrator and task envelope
  -> existing context manager
       -> session memory (its owner)
       -> user-taught knowledge (its owner)
       -> book/page retrieval (its owner)
       -> MiM (private owner; separate boundary)
       -> repository intelligence (read-only, source-attributed)
  -> lane-specific capability adapter
       -> least-privilege tool call
       -> durable event/receipt + correlation ID
  -> existing admission and deterministic tests
  -> existing Evaluation Fabric + evidence report
  -> owner-authorized PR lifecycle
```

The repository-intelligence node is a candidate extension, not an existing verified service. The composition diagram is a target architecture, not proof of end-to-end runtime integration.

## 6. Implementation sequence and closure criteria

1. Keep this research as a linked design decision; no third-party package or untrusted archive is imported.
2. Next runtime task: inspect the current CODEMAP generator, tracked import/manifests, file-role registry, PR #205 capability map and test selection. Propose the smallest deterministic dependency-index extension only if a specific coverage gap is demonstrated.
3. In a separate focused task, close CIP authorization at privileged mutation boundaries with negative tests. Do not mix that security-critical change with a documentation/research PR.
4. Add task event receipts and trace correlation only after identifying the existing event/log owners and proving no suitable contract already exists.
5. Evaluate offline sync/recovery only after tracing actual storage callers and schema migration behavior.
6. For each implementation, use the normal non-draft PR lifecycle, exact-head CI, post-merge verification and state update.

**This research task is closed when:** the ZIP disposition is recorded; the topic survey and representative patterns are documented; each candidate is mapped to an existing NINO owner; duplication and security risks are explicitly rejected/deferred; README and the Engineering Research Playbook link to this record; and the documentation PR passes its exact-head checks and is merged. Runtime candidates remain separate tasks and must not be marked complete by this document.

## 7. Sources

### GitHub Topics
- https://github.com/topics/ai-agents
- https://github.com/topics/multi-agent
- https://github.com/topics/agent-framework
- https://github.com/topics/agent-orchestration
- https://github.com/topics/mcp-server
- https://github.com/topics/knowledge-graph
- https://github.com/topics/code-analysis
- https://github.com/topics/agent-memory
- https://github.com/topics/llm-evaluation
- https://github.com/topics/llm-observability
- https://github.com/topics/workflow-engine
- https://github.com/topics/offline-first
- https://github.com/topics/static-code-analysis
- https://github.com/topics/ci-cd
- https://github.com/topics/ci-cd-security
- https://github.com/topics/security-scanner
- https://github.com/topics/supply-chain-security

### Representative project repositories
- https://github.com/Graphify-Labs/graphify
- https://github.com/DeusData/codebase-memory-mcp
- https://github.com/langchain-ai/langgraph
- https://github.com/deepset-ai/haystack
- https://github.com/modelcontextprotocol/servers
- https://github.com/langfuse/langfuse
- https://github.com/promptfoo/promptfoo
- https://github.com/NVIDIA/skillspector

### Existing NINO contracts
- `docs/NINO_COGNITIVE_OPERATING_LAYER.md`
- `docs/ENGINEERING_RESEARCH_PLAYBOOK.md`
- `docs/NINO_ARCHITECTURE_INTEGRATION_MAP.md`
- `docs/NINO_PROJECT_INTELLIGENCE.md`
- `docs/CREATOR_INTENT_PROTOCOL.md`
- `docs/NINO_OPERATOR_START_HERE.md`


## 8. Global research update — long-horizon reliability (2026-12-23)

**Research scope:** Recent academic and primary research on agent orchestration, context lifecycle, long-horizon verification, and production evaluation. These sources are candidate evidence, not proof that a particular technique will improve NINO. No new runtime, dependency, paid service, or permission is introduced by this review.

### Findings

1. **Workflow boundaries deserve first-class engineering.** An empirical study of developer-reported agent-system problems finds persistent difficulty around orchestration, runtime execution, workflow behavior, and memory/retrieval. Its practical recommendation is to prioritize explicit control flow, observability, and defensive execution over simply increasing autonomy. This independently supports NINO's existing focus on handoff receipts and interrupted-task recovery.
2. **Context compaction is an execution concern, not only summarization quality.** Microsoft's CompactionBench/APEC preprint studies long-running coding-agent sessions and reports that synchronous compaction can delay foreground work and disrupt prefix-cache reuse. The proposed direction is progressive asynchronous preparation of indexed summaries. For NINO, this is a research candidate only: measure context size, latency, retained decisions, and recovery quality before adding a compactor.
3. **Verification should challenge agreement as well as disagreement.** VeriHarness (Google/Cambridge research) reports a verifier workflow that investigates claims on which candidate outputs disagree and challenges claims they all share. The transferable lesson is to make verification evidence-seeking and adversarial, not a vote among personas. NINO should reuse its Evaluation Fabric and Council checkpoint process rather than create a second agent swarm.
4. **Short isolated benchmarks can hide long-chain failure.** RAMP argues for production-grounded evaluation of serial workflows, tool interactions, dependencies, and recovery after partial failure. AgentArch evaluates combinations of orchestration, agent style, memory, and thinking tools, finding architecture preferences vary by model and task. Therefore, NINO should test complete workflows and avoid assuming one universal agent architecture.
5. **Memory must have a lifecycle.** The empirical study identifies memory/retrieval as a long-lived difficulty. A durable memory design needs provenance, freshness, supersession, validation, and controlled pruning—not merely a larger vector store. This reinforces keeping session memory, user-taught knowledge, project evidence, and private MiM in their existing ownership boundaries.

### Adoption matrix

| Opportunity | Existing NINO owner to extend | Smallest useful experiment | Acceptance evidence | Decision |
|---|---|---|---|---|
| End-to-end handoff trace | Task Orchestrator, Context Ledger, Evidence Ledger, House Bus | Trace one real task from raw intent through tool result, consumer acknowledgement, verification and final delivery using one correlation ID | No missing transition; each state has producer evidence; stale/duplicate/reordered events are rejected; secrets/private MiM are absent | **P0 — validate against existing PR #350 and lane contracts first** |
| Interrupted-work recovery corpus | Existing orchestrator/session persistence and Terminal Agent regression suites | Add deterministic scenarios for crash before dispatch, during external side effect, after result, and during checkpoint write | No unsafe automatic replay; unknown outcomes require reconciliation; completed results are not lost or duplicated | **P0 — extend existing tests, do not create another runtime** |
| Adversarial verifier | Existing Evaluation Fabric and five-role Council checkpoint | For a small held-out set, have a verifier challenge both disputed claims and claims shared by all candidate summaries | Every accepted claim links to evidence; unsupported consensus is caught; false rejection and false acceptance are measured | **P1 — experiment offline first** |
| Progressive context compaction | Existing Context Manager, session checkpoint and prompt cache | Compare current context handling with precomputed, source-indexed summaries on long multi-step tasks | Preserve raw task, approvals, decisions, constraints, pending work, tool receipts and unknowns; measure latency/tokens and task success | **P1 — no runtime change until a measurable benefit is shown** |
| Long-horizon workflow benchmark | Existing Evaluation Fabric and CI | Build a small serial task suite with context rollover, tool failure, branch/head changes, cancellation and resume | Report completion by stage, recovery correctness, regression rate, tool-call count and time; test exact repository SHA | **P1 — add as an evaluation suite, not a production agent** |
| Memory lifecycle controls | Existing memory owners and project evidence records | Test source attribution, freshness, supersession, user correction and safe pruning on synthetic data | No cross-contamination between private MiM and shared project records; stale facts are marked; deletion/supersession is auditable | **P1 — preserve separate stores and ownership** |
| Model-specific architecture selection | Existing model picker, orchestrator and Evaluation Fabric | Compare a small number of existing configurations on the same held-out tasks | Reproducible per-task outcomes and cost/latency; no architecture selected from a single aggregate score | **P2 — no framework migration** |

### Engineering guardrails

- The research supports **better control flow and evidence**, not unlimited autonomy or indiscriminate multi-agent parallelism.
- A role/persona response is not independent evidence. A Council review is a structured challenge process; it must not be represented as five separately executing models unless that actually happened.
- A summary is not a replacement for raw creator intent, authorization, exact SHAs, tool receipts, or unresolved unknowns. Preserve links to the source records.
- Do not add a new vector database, scheduler, workflow engine, telemetry vendor, or agent framework until an existing owner is shown to be insufficient by a reproducible test.
- Treat academic preprints and reported benchmark gains as provisional. Reproduce the relevant task locally/through trusted CI before using a result as a release gate.
- A successful unit test does not establish that a background worker is deployed or that work continues after the app/session closes.

### Recommended next implementation order

1. Reconcile the live state and dependencies of PRs #350 and #358. PR #350 already attempts write-ahead checkpoints and unknown-outcome recovery; do not build a parallel implementation. Its base and exact-head checks must be refreshed before it can be considered current.
2. Extend the existing recovery regression suite with the long-horizon failure cases above, after its trusted-base admission dependency is satisfied.
3. Add a small offline adversarial-verification dataset to the existing Evaluation Fabric; measure evidence-grounded corrections before considering runtime integration.
4. Prototype context compaction only after collecting a baseline from representative long tasks. Keep the original task and durable receipts authoritative.
5. Reassess the priorities after results. Do not promote a candidate from proposed to implemented/integrated/verified based on this document alone.

### Primary research sources

- Ouyang et al., *What challenges do developers face in AI agent systems? An empirical study on Stack Overflow & GitHub issues* (2026): https://www.sciencedirect.com/science/article/pii/S0164121226003419
- Liu et al., *Benchmarking Long-Horizon Agent Context Compaction with CompactionBench* (Microsoft Research preprint, 2026): https://www.microsoft.com/en-us/research/wp-content/uploads/2026/10/CompactionBench_preprint.pdf
- Zhang et al., *VeriHarness: Scaling Agentic Verification for Long-Horizon Tasks* (Google/Cambridge research, 2026): https://veriharness.com/assets/paper.pdf
- Ouyang et al., *Benchmarks are Not Enough: RAMP for Runtime Assessing of Agentic Models in Production Systems* (2026): https://arxiv.org/abs/2605.27492
- Bogavelli et al., *AgentArch: A Benchmark for Evaluating Agent Architectures in Enterprise Workflows* (AACL 2026): https://aclanthology.org/2026.aacl-long.44/
- *Agent Harness Engineering: A Survey* (2026): https://openreview.net/pdf?id=eONq7FdiHa

**Research status:** surveyed and mapped; runtime adoption remains pending controlled experiments and exact-head evidence.
