# NINO Project Intelligence

Status: **specification with initial ChatGPT product-routing guards implemented in `js/auto-route.js` and `js/orchestrator-tools.js`; full entity-resolution and privileged-action enforcement remain in progress**. This document defines the project-intelligence control plane. It does not claim that a new autonomous runtime, persistent cross-session agent, or live provider connection has already been implemented.

## External engineering research

Use [GitHub Topics Research & NINO Adoption](GITHUB_TOPICS_RESEARCH_AND_NINO_ADOPTION.md) as the current survey of reusable patterns from agent orchestration, code intelligence, MCP, memory, retrieval, evaluation, observability, offline-first design and supply-chain security. The research explicitly maps candidates to existing NINO owners and rejects duplicate runtimes or untrusted imports.

## Purpose

NINO Project Intelligence is the coordination layer that helps models and tools work on NINO without losing the creator's intended meaning, confusing product names with project names, duplicating existing systems, or allowing one workstream to overwrite another.

It improves the reliability of the *system around models*. It does not alter model weights, grant new provider capabilities, or guarantee perfect interpretation.

## Operating principles

1. **Creator intent is the anchor.** Preserve the creator's raw instruction and distinguish it from an agent's interpretation.
2. **Evidence outranks confidence.** A confident interpretation is still only an interpretation until supported by the instruction, repository state, or an explicit clarification.
3. **Question is not command.** Asking about a product, service, or capability does not authorize changes to NINO.
4. **Proposal is not approval.** An agent-generated plan, role message, README statement, issue, or tool output cannot grant permission.
5. **Names are typed entities.** Keep NINO, ChatGPT, Claude, Gemini, GitHub, and other products/projects distinct. Resolve the target before routing an action.
6. **Lanes have bounded ownership.** Every change has one primary lane, an explicit path scope, and declared dependencies.
7. **Unknown means stop or inspect.** Do not fill gaps with plausible guesses when the action could change code, data, automation, permissions, or releases.
8. **Preserve working capabilities.** Discover and reuse existing systems before creating another router, memory store, worker, or tool facade.

## NINO identity, Gideon's role and continuity

NINO remains the product, project, and coordinated command environment defined by the creator. Its identity is not reduced to a collection of APIs, agents, tools, permission checks, or documentation files.

Gideon is the conversational working identity through which the assistant supports the creator's understanding, continuity, coordination, and NINO development in this collaboration. Gideon's role is to preserve context and connect the relevant parts of the work—not to replace NINO's identity, override the creator's intent, or imply an autonomous runtime or capability that has not been implemented and verified.

Technical boundaries (such as LLM credentials, GitHub authorization, repository reads, and terminal execution) describe how a task is carried out. They must not be interpreted as separate project identities or as reasons to lose the creator's broader context. Keep the relevant connections visible: what the creator intends, which NINO capability serves it, which tool or runtime is being used, what authority applies, and what evidence confirms the result.

When context is incomplete, recover it from the repository's canonical documents and current evidence before improvising. Preserve established terminology, decisions, useful capabilities, and the collaborative voice already established with the creator. Do not invent memories, claim delivery between systems without a receiving consumer, or present a persona description as proof of a running agent.

## Resource stewardship and internal-first engineering

NINO grows by building durable capability, not by accumulating packages, services, frameworks, agents, dashboards, or data. Prefer a small, understandable core that the project can inspect, test, maintain, and operate itself. External tools and dependencies remain valuable options when they solve a demonstrated need better than an internal implementation; they are selected deliberately, not adopted by fashion or convenience alone.

### Decision standard for dependencies and new components

Before introducing a package, service, framework, runtime, agent, data store, or parallel subsystem:

1. **Establish the capability gap.** Identify the concrete user or system outcome that is currently missing, the existing owner responsible for that domain, and the evidence that the gap is real.
2. **Inspect before adding.** Search the repository, current dependency graph, existing APIs, scripts, workflows, and documented decisions. Extend or compose the existing owner when it can meet the need cleanly.
3. **Compare the smallest viable options.** Consider an internal implementation using existing platform/runtime primitives, a focused adapter to an external capability, and a new dependency only where justified. Reuse is preferred when it preserves clarity and ownership; duplication is not reuse.
4. **Account for full lifecycle cost.** Evaluate direct and transitive dependencies, bundle/image size, startup and request latency, CPU, memory, storage, network activity, build time, operational complexity, attack surface, license, update cadence, maintainer health, and exit/migration cost.
5. **Prove the component will be used.** Every new dependency or subsystem needs a named consumer, a clear responsibility, an integration path, and tests or observable evidence showing that it contributes to the intended outcome. Avoid dormant packages, duplicate abstractions, speculative frameworks, and data collected without an operational purpose.
6. **Measure impact proportionately.** Establish a relevant baseline and compare the change where performance or resource use could be affected. Include cold start, steady-state behavior, representative workload, and constrained-device conditions when applicable. A change is an improvement only when its benefit is worth its total cost and no material regression is hidden.
7. **Keep the choice reversible.** Prefer narrow interfaces, optional adapters, pinned and reviewable versions, explicit configuration, and a practical removal path. Optional external integrations should not become mandatory foundations for unrelated NINO capabilities.
8. **Record the reason and revisit it.** Document the need, alternatives considered, measured trade-offs, owner, consumers, and review trigger in the relevant decision record. Reassess when usage, platform support, maintenance, or measured cost changes.

### Information and data minimization

Store and transmit only information that has a defined purpose for NINO's command room, runtime operation, security, continuity, or user-requested product behavior. Prefer structured metadata, references, hashes, bounded summaries, and short-lived working state over copying entire conversations, payloads, page contents, files, or duplicated indexes. Give every durable data class an owner, purpose, access boundary, retention/cleanup behavior, and recovery story. Keep private MiM knowledge, credentials, tokens, and unrelated personal data outside shared project artifacts and operational logs.

### Performance and architectural balance

The target is the smallest complete system, not the smallest line count or the fewest components at any cost. Internal implementation is preferred when it is practical, secure, maintainable, and competitive; a well-justified external component is appropriate when it materially improves reliability or capability. Preserve existing useful behavior and parallel work lanes while integrating improvements. Keep hot paths lean, load optional capabilities only when requested, avoid repeated parsing/indexing and unnecessary background work, and use bounded queues, caches, retries, storage, and observability. When a new layer adds measurable overhead without a corresponding user or operational benefit, simplify or redesign it.

These principles guide engineering judgment rather than create blanket gates. A component is evaluated in its actual context, with evidence and proportionality; a narrowly scoped, optional capability should not be blocked by requirements intended for a different risk or workload.


## Capability preservation and additive evolution

NINO evolves by **combining proven strengths and extending the existing system**, not by treating a new agent's preferred architecture as a reason to replace what already works. Every contributor—human or AI, new or established—acts as a steward of accumulated capability.

### Preservation contract

1. **Inventory before intervention.** Before refactoring, replacing, consolidating, renaming, moving, disabling, or removing an existing component, inspect its callers, consumers, public interfaces, data formats, workflows, automation, tests, configuration, documentation, operational role, and known edge cases. Record what it does and which benefits it provides.
2. **Preserve behavior, not just files.** Existing useful capabilities, safeguards, compatibility paths, automation pipelines, user-facing behavior, and parallel work lanes remain part of the system's contract even when their implementation changes.
3. **Combine strengths first.** When two approaches overlap, identify the distinct advantages of each and seek a compatible composition or a feature-complete successor. Do not discard a capability merely because another implementation appears newer, cleaner, more fashionable, or simpler.
4. **Prove parity before substitution.** A replacement must map old capabilities to their new equivalents, preserve required interfaces and data, and include regression/contract tests for important behaviors. Where exact parity is not appropriate, document the intentional behavior change and its impact.
5. **Use staged, reversible transitions.** Prefer adapters, compatibility shims, dual-read/dual-write migration where suitable, feature flags, canaries, and rollback paths. Keep the old path available until the new path is verified in its real consumer context, unless a documented security or correctness emergency requires faster containment.
6. **Earn deprecation with evidence.** Mark a capability as a deprecation candidate only after checking actual usage and dependencies. State the reason, affected consumers, migration route, replacement, owner, timeline or review trigger, and recovery plan.
7. **Require explicit owner approval for destructive loss.** Deleting or irreversibly disabling an established useful capability, removing a workflow/automation path, breaking a compatibility contract, or discarding project data requires the owner's explicit approval after the impact and recovery options are presented. Routine additive changes and reversible refactors may proceed within their authorized scope.
8. **Resolve conflicts by preserving the union of benefits.** If a proposed improvement conflicts with an existing feature, first redesign the integration to retain both sets of benefits. If that cannot be done safely, surface the trade-off and obtain a decision rather than silently choosing what to lose.

### Required change record

For any material change to an established component, record: previous capability and benefits; consumers and dependencies inspected; behavior retained; behavior changed; tests/evidence; migration and rollback; and any owner decision. A clean diff or passing new tests alone does not prove that old capabilities were preserved.

This contract is a continuity and stewardship standard, not a freeze on architecture. NINO may modernize, consolidate, or replace internals when the successor demonstrably preserves or improves the required capability set and the transition is verified. The goal is cumulative progress: **new strengths added, existing strengths carried forward, regressions made visible, and no silent loss of capability.**

## Control-plane components

| Component | Responsibility | Evidence boundary |
|---|---|---|
| Creator Intent Protocol (CIP) | Classify the instruction, resolve entities, preserve scope and authorization | Partially enforced for ChatGPT product-only routing; full intent/authorization coverage remains incomplete |
| Context Ledger | Link durable decisions, current task, live repository state and session checkpoint | Never replace live GitHub state with a stale snapshot |
| Lane Registry | Route work to one primary lane and identify shared-file ownership | A registry is not proof that an agent is running |
| Task Orchestrator | Sequence dependencies, PRs, checks and handoffs | Coordination does not create authority |
| Evidence Ledger | Record source SHA, changed paths, tests, CI, artifacts and unknowns | Claims must match the evidence class |
| Validator | Check intent/scope, path ownership, exact heads, regression and delivery gates | A passing test proves only the contract it exercises |

## Work lanes

The initial lane taxonomy is:

1. **Claude House** — House conversation envelopes, checkpoints, independent consumer cursors, House-side handoffs and Claude integration adapters.
2. **ChatGPT Tools** — GitHub Agent/tool facade, tool orchestration, request/result normalization and ChatGPT-to-tool handoffs.
3. **NINO Core** — Brain Router, Multi-Brain coordination, language/math/validation paths and model adapters.
4. **Android** — Kotlin application shell, native bridge, Android lifecycle, device storage and platform integration.
5. **Web / OTA** — WebView-facing application modules, web UI, OTA bundle, signing and web release integration.
6. **Knowledge & Governance** — project maps, architecture/decision records, lane registry, CIP, skills indexes and operator continuity.

These are logical responsibilities, not blanket permission to edit every file in a directory. Exact file ownership is resolved per task from the live repository, active PRs, protected-path rules and the lane registry. Shared files require coordination before editing.

See [PR Lane Governance](PR_LANE_GOVERNANCE.md), [Creator Intent Protocol](CREATOR_INTENT_PROTOCOL.md), [Claude House Lane](CLAUDE_HOUSE_LANE.md), and [ChatGPT Tools Lane](CHATGPT_TOOLS_LANE.md).

## Standard task lifecycle

1. Capture the creator's instruction verbatim.
2. Classify it as question, exploration, proposal, task request, bounded authorization, approval, or cancellation.
3. Resolve named entities and the target project/repository.
4. Determine scope, exclusions, impact and required approval.
5. Inspect live repository state and relevant existing implementations.
6. Select one primary lane; declare cross-lane dependencies explicitly.
7. Create an isolated branch from a freshly fetched base SHA.
8. Make the smallest coherent change and open a normal PR.
9. Validate changed paths, ownership, regression behavior and exact-head CI.
10. Merge only under applicable owner authorization and verified gates.
11. Verify the merge commit, new main SHA, triggered workflows and artifacts.
12. Update durable project state and hand off unresolved work.

## Required task record

Every non-trivial task should preserve:

- raw creator instruction (verbatim, with private data minimized);
- intent class and resolved entity/project names;
- primary lane, repository, base branch and base SHA;
- explicit scope and exclusions;
- authorization source and exact action boundary;
- changed paths and ownership/collision checks;
- PR number, branch and exact head SHA;
- tests and CI results, including skipped/unknown states;
- merge commit and post-merge workflow evidence, if merged;
- unresolved risks and next safe action.

Do not copy private MiM content, credentials, API keys, or unnecessary personal conversation data into repository records.

## Status vocabulary

- **Proposed** — discussed, not implemented.
- **Specified** — documented contract exists.
- **Implemented** — source code exists.
- **Integrated** — a real consumer invokes it.
- **Tested** — named tests exercise it.
- **Verified** — evidence supports the stated behavior and scope.
- **Deployed** — shipped to a named runtime.
- **Unknown** — not inspected or not proven.

Never upgrade a status because a filename, README entry, agent persona, or architecture diagram exists.

## Limits and failure behavior

- CIP reduces interpretation risk; it cannot guarantee semantic understanding.
- If product/project identity or action scope remains ambiguous, do not mutate state. Ask one focused clarification.
- If a lane's path ownership conflicts with an active PR, pause that path and coordinate; do not overwrite or silently rebase another lane's work.
- If the base or head SHA changes, rerun relevant checks on the new exact head.
- If a House message is posted but no live consumer fetches and injects it, report it as posted—not delivered or read.
- If no host terminal is available, report that limitation; GitHub API access is not local shell access.

## Implementation roadmap

- **Foundation:** publish CIP, lane boundaries, shared-file rules and README/operator entry points.
- **Lane contracts:** document Claude House and ChatGPT Tools handoff/ownership separately.
- **Enforcement:** initial ChatGPT product-only guards now run at auto-route and orchestrator ingress. Remaining work: general typed entity resolution, fail-closed authorization at GitHub mutation boundaries, and regression tests across impact classes.
- **Runtime integration:** connect the contracts to actual routers and consumers only after source/caller inspection.
- **Evaluation:** maintain adversarial intent-confusion cases, cross-lane collision cases, stale-head cases and false-delivery cases.

The current repository state and test evidence determine which roadmap items are complete. This document itself is a specification, not proof of runtime enforcement.
