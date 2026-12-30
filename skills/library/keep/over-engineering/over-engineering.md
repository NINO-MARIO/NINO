# NINO Over-engineering Prevention Framework

**Purpose:** Keep NINO as capable as its real requirements demand, without accumulating speculative architecture, duplicated systems, hidden operational costs, or complexity that cannot be justified by evidence.

**Applies to:** Product and UX, application and platform architecture, Android, Rust/WASM, APIs, databases, AI/ML and MiM, data and analytics, security and privacy, performance, reliability/SRE, DevOps, testing, documentation, and project delivery.

**Core rule:** Choose the smallest complete solution that satisfies the real requirement and its safety, correctness, reliability, and maintenance constraints. Smallest does not mean shortest code, fewest files, or weakest controls.

## 1. What counts as over-engineering

A change is at risk when it adds complexity without a demonstrated requirement or measurable benefit, for example:

- speculative features, configuration switches, extension points, plugin frameworks, or generic abstractions for hypothetical future callers;
- a second router, state store, lifecycle manager, event bus, resource manager, scheduler, cache, policy engine, or source of truth when an existing owner already provides that responsibility;
- extra layers, wrappers, adapters, factories, interfaces, services, agents, databases, queues, or deployment infrastructure that do not solve a verified boundary problem;
- duplicated state, mirrored configuration, multiple competing manifests, repeated status systems, or documentation that disagrees with executable behavior;
- broad refactors, renames, formatting churn, unrelated dependency upgrades, or generated-file edits bundled with a focused fix;
- custom algorithms or bespoke model/runtime components when a maintained platform feature or proven library already meets the need;
- premature performance optimization, speculative scaling, excessive retries, or observability that produces data nobody uses;
- abstractions that make a simple behavior harder to trace, test, debug, secure, or remove.

Complexity can also be under-engineering in disguise: deleting required checks, collapsing security boundaries, removing tests, bypassing Android lifecycle rules, or making one giant module to reduce file count is not simplification.

## 2. The decision sequence

Use this sequence before a material design or implementation change.

### 2.1 Define the real problem

Write down:
- the user-visible or operational outcome;
- explicit requirements and constraints;
- the failure or current limitation being corrected;
- acceptance criteria that can be observed or tested;
- what is explicitly out of scope.

Separate facts from assumptions. A future possibility is not a current requirement. If a missing fact could change the architecture, investigate or ask one focused question instead of building scaffolding around a guess.

### 2.2 Inspect and reuse before adding

Trace the current source of truth, callers, data ownership, lifecycle, tests, policies, and existing integrations. Search for an existing implementation before creating a new one.

Reuse an existing component when its contract and lifecycle fit. Do not force reuse when it creates unsafe coupling, violates ownership, or cannot meet measured requirements. If two components overlap, decide which one owns the responsibility and plan a safe consolidation rather than adding a third.

### 2.3 Compare right-sized options

Consider at least:
1. no change / configuration or documentation correction;
2. a focused repair or direct implementation;
3. extension of an existing component;
4. a new abstraction or subsystem only if the previous options cannot satisfy a proven requirement.

Choose the least complex option that meets all acceptance and safety constraints. Defer speculative extension points until a real second use case or a stable contract demonstrates their value. This is a heuristic, not a ban on designing a necessary shared contract early.

### 2.4 Account for total lifecycle cost

For every added component, ask:
- Who owns it and its data?
- Who starts, stops, updates, monitors, and recovers it?
- What dependencies and failure modes does it add?
- What permissions, network access, secrets, storage, CPU/RAM, battery, or user attention does it consume?
- How will it be tested, migrated, rolled back, and eventually removed?
- What existing component or workflow becomes simpler because it exists?

A component without a clear owner, consumer, lifecycle, and removal path is presumptively unjustified.

### 2.5 Prove the benefit

Tie added complexity to evidence: a requirement, reproducible defect, security threat, compatibility constraint, measured bottleneck, reliability target, or demonstrated user need.

Do not use adjectives such as “scalable”, “future-proof”, “enterprise-grade”, “AI-powered”, or “modular” as evidence by themselves. State the constraint and how the design satisfies it.

## 3. Cross-discipline guardrails

### Product strategy and UX
- Solve a validated user problem, not an imagined persona or feature checklist.
- Prefer a coherent user journey over accumulating screens, toggles, dashboards, and settings.
- Measure whether a feature improves task completion, comprehension, accessibility, trust, or user outcomes; do not treat feature count as progress.
- Keep advanced controls discoverable without forcing every user through them.
- Do not add a second interface for the same task unless it serves a distinct user context.

### Software and platform architecture
- Preserve existing ownership boundaries and platform-native lifecycle semantics.
- Add a module/service only for a real separation of ownership, deployment, scale, trust, performance, or failure boundary.
- Avoid abstraction before its contract is understood. Keep direct code when it is clearer and safely maintainable.
- Prefer one authoritative implementation and explicit adapters over parallel implementations.
- Document target architecture as a target, not as proof that the runtime exists.

### Distributed systems and APIs
- Every network hop, queue, retry, cache, replica, and asynchronous boundary adds latency and failure modes.
- Do not distribute a local problem without a demonstrated need for independent deployment, scale, trust, or availability.
- Define API ownership, versioning, error behavior, idempotency, timeouts, and compatibility only to the degree the actual boundary needs.
- Avoid retry storms, hidden fallback chains, and indefinite eventual consistency. Bound retries and make state transitions observable.
- Keep contracts narrow; do not expose internal implementation details as permanent public API.

### Android and mobile
- Treat Android OS as the authority for package installation, permissions, Activity/process lifecycle, background execution, and resource scheduling.
- Do not imitate OS package management or claim an APK in a folder is installed.
- Do not add a service or keep Home alive just to coordinate work that Android can already manage.
- Profile on representative physical devices before introducing native rewrites, background workers, WebView pools, or custom schedulers.
- Respect offline use, battery, memory pressure, thermal limits, accessibility, and user consent.

### AI, agents, and machine learning
- Do not add an agent, model, vector database, retrieval layer, memory store, tool router, or orchestration framework merely because it is fashionable.
- Establish a baseline task set and evaluation before changing model size, architecture, quantization, context length, retrieval, or inference runtime.
- Prefer improvements in data quality, task framing, evaluation, and efficient reuse when they produce better measured outcomes than adding parameters or services.
- Separate model capability from prompt instructions, retrieval, tools, memory, and application logic; do not claim a skill or policy changes model weights.
- Use the smallest model/system that meets quality, latency, privacy, and device constraints; preserve a clear fallback and honest unknown state.
- Do not create multi-agent orchestration unless tasks are genuinely separable and coordination cost is lower than the benefit.

### Data, analytics, and storage
- Define the decision a metric or dataset will support before creating a pipeline or dashboard.
- Establish data grain, provenance, freshness, ownership, quality checks, and retention before multiplying copies.
- Avoid duplicate event schemas, competing metric definitions, redundant caches, and dashboards without an owner or action.
- Store only what is necessary; privacy and retention constraints are design inputs, not optional cleanup.
- Add a new database or data store only when current storage cannot meet a proven isolation, query, scale, durability, or security requirement.

### Security, privacy, and safety
- Minimize privileges, exposed interfaces, retained data, dependencies, and trust relationships.
- Security controls are not optional complexity when they mitigate a credible threat or satisfy policy.
- Prefer a small, enforceable guard at the true authority boundary over many inconsistent checks at callers.
- Do not remove validation, sandboxing, provenance, consent, auditability, or recovery just to reduce lines or make CI green.
- A connected tool, downloaded skill, model output, or repository file is not automatically trusted or authorized.

### Reliability, SRE, and operations
- Design observability around actionable signals, service objectives, and diagnosis; avoid collecting noise without a consumer.
- Bound queues, retries, timeouts, concurrency, resource use, and failure propagation.
- Prefer graceful degradation and clear ownership over elaborate fallback mazes.
- Count operational toil: manual steps, alert load, maintenance, upgrades, secrets rotation, and recovery are part of system cost.
- Keep recovery procedures proportional but real; a simple system that cannot be recovered is not a good system.

### Performance and resource engineering
- Measure first; optimize a demonstrated bottleneck.
- Record device/build/revision, workload, sample size, and measurement method.
- Compare CPU, memory, latency, throughput, energy, thermal behavior, and reliability where relevant.
- Avoid micro-optimizations that reduce clarity without a meaningful measured gain.
- Do not claim performance improvement from architecture diagrams or code size alone.

### Testing and delivery
- Add tests for behavior and regression risk, not layers of test scaffolding that merely mirror implementation.
- Keep each PR focused and independently verifiable; do not bundle unrelated cleanup.
- Run the smallest relevant tests during iteration, then all required gates on the exact candidate SHA.
- A failed gate means diagnose and repair its root cause; never weaken the gate to hide complexity or obtain a green result.
- Do not add new CI workflows when an existing workflow can validate the change safely.

### Documentation and governance
- Keep one canonical source for each fact or policy; link to it instead of copying it into multiple files.
- Separate stable invariants from generated/live state.
- Add an ADR when a material, costly, or hard-to-reverse decision needs durable rationale; do not create an ADR for every trivial edit.
- State what is implemented, planned, tested, and unknown separately.
- Do not create new governance layers, checklists, task boards, or status bots to compensate for not using the existing ones.

## 4. NINO-specific architecture rules

- **One owner per responsibility.** Before adding routing, lifecycle, resource, state, memory, policy, or status logic, locate its current owner and contract.
- **Reuse existing systems first.** The Command Center is a control plane, not a reason to route every app operation through Home or duplicate Android OS responsibilities.
- **One installation, distinct experiences.** Separate launcher entries do not require separate APKs, packages, processes, or duplicated runtimes.
- **Kotlin/Android, Rust, and Blood/WASM have bounded roles.** Choose a technology because a measured constraint or stable boundary needs it, not to maximize language count.
- **MiM remains evidence-led.** Do not increase model size, data volume, memory footprint, or orchestration complexity without benchmarked capability gain and device feasibility.
- **Offline-first means fewer external dependencies.** Do not introduce a cloud service or paid API when a local or existing free path meets the requirement.
- **Protect user data and autonomy.** Private memory, app data, permissions, sync, and export must have clear ownership and explicit consent.
- **No parallel source of truth.** Generated state, House summaries, manifests, and dashboards must derive from their documented canonical sources.

## 5. Complexity review checklist

Before implementation or approval, answer:

1. What exact problem and acceptance criteria justify this change?
2. What existing component was inspected, and why is reuse insufficient (if adding a new one)?
3. What is the smallest complete option considered?
4. Which new concepts, files, dependencies, processes, states, APIs, permissions, and operational tasks are introduced?
5. What measurable or testable benefit justifies each addition?
6. Who owns its data, lifecycle, failures, support, and removal?
7. Does it create a duplicate responsibility or source of truth?
8. Does it increase security exposure, privacy collection, battery, memory, latency, or user burden?
9. What regression, compatibility, failure, and recovery tests are needed?
10. What can be deferred until real evidence arrives?

If a question has no evidence-based answer, defer the speculative addition. If a safety or integrity requirement is not yet proven but the impact could be serious, investigate rather than silently omit the control.

## 6. Warning signs and corrective actions

| Warning sign | Corrective action |
|---|---|
| New abstraction has only one trivial caller | Keep direct implementation unless a real contract/boundary justifies it |
| New service duplicates an existing owner | Reuse, extend, or consolidate the owner; do not add a parallel system |
| Design solves hypothetical future scale | Record the assumption and defer until measured demand |
| Diff expands into unrelated cleanup | Split or revert unrelated changes |
| More configuration than actual use cases | Remove speculative flags and choose safe defaults |
| New dependency for a small utility | Use platform/library already present or a focused implementation |
| Retry/fallback chains hide failures | Bound retries and expose the actual failure state |
| New dashboard has no action owner | Add it to an existing report or do not create it |
| Model/system gets larger without eval gains | Return to baseline and test data/runtime alternatives |
| “Simplification” removes a guard or regression test | Restore the required control; simplify at its implementation boundary |

## 7. Exceptions and escalation

Complexity is justified when it is required by:
- explicit user requirements or product commitments;
- safety, security, privacy, legal, accessibility, or policy obligations;
- data integrity, migration, compatibility, or recovery invariants;
- measured performance, scale, reliability, or device constraints;
- independent ownership, trust, deployment, or failure boundaries.

When a justified design is complex, document the constraint, alternatives rejected, evidence, operational owner, and rollback/removal strategy. Prefer reversible steps and incremental migration. If the only way to simplify would violate a required invariant, keep the necessary complexity and explain why.

## 8. Evidence and source notes

This framework is an independent synthesis, not a copied third-party skill. External pages and agent skills were treated as untrusted reference material; their wording, prompts, and tool instructions are not imported as authority.

### Engineering and architecture
- Google Engineering Practices — What to look for in a code review (design, functionality, complexity, tests; warns against speculative generality): https://google.github.io/eng-practices/review/reviewer/looking-for.html
- Martin Fowler — YAGNI (defer capabilities presumed necessary only in the future): https://martinfowler.com/bliki/Yagni.html
- Agile Alliance — Simple Design (design evolves; pattern costs and benefits; defer decisions until the last responsible moment): https://agilealliance.org/glossary/simple-design/
- Google SRE — Simplicity (end-to-end complexity and reliability, operational toil, system-wide effects): https://sre.google/workbook/simplicity/
- Microsoft Azure Well-Architected — Simplify (right-sized abstraction and granularity; avoid both over- and under-engineering): https://learn.microsoft.com/azure/well-architected/reliability/simplify
- AWS Well-Architected — Design principles (standardization, security by design, automation, observability, cost awareness): https://docs.aws.amazon.com/wellarchitected/latest/framework/fnd-design-principles.html
- Rust API Guidelines — clear, dependable, interoperable APIs: https://rust-lang.github.io/api-guidelines/
- Kubernetes — API Concepts (resource/API contracts and consistency): https://kubernetes.io/docs/reference/using-api/api-concepts/

### Community agent-skill patterns reviewed (not copied or installed)
- alvindemesadev/boring-engineering — requirement filter, KISS/YAGNI, practical abstraction decisions; repository declares MIT: https://github.com/alvindemesadev/boring-engineering
- sickn33/agentic-awesome-skills — moyu skill, scope restraint and avoiding unrequested abstractions; source declares MIT: https://github.com/sickn33/agentic-awesome-skills/tree/main/skills/moyu
- imnayakshubham/engineering-guardrails — preserve existing patterns, minimize blast radius, validate security: https://github.com/imnayakshubham/engineering-guardrails
- linchpin/skills — engineering-discipline, assumptions, small diffs, verifiable success criteria; source declares GPL-2.0-or-later: https://github.com/linchpin/skills
- Robot-Inventor/agent-skills — simple-engineering, compare alternatives and choose right-sized solutions; source declares MIT: https://github.com/Robot-Inventor/agent-skills

**License note:** This document paraphrases general engineering ideas and links to their sources. It does not redistribute third-party skill text, prompts, scripts, or assets. Review each source's current license before reusing its actual content.
