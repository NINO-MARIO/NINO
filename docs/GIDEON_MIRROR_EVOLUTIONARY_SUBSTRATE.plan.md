# Gideon MIRROR — Layered Intelligence Organism
## Evolutionary Substrate Architecture Plan

**Document ID:** GIDEON-EVO-001  
**Status:** LOCKED DESIGN BASELINE — proposal only; not runtime implementation  
**Owner:** NINO repository creator  
**Custodian:** Gideon MIRROR engineering role  
**Created:** 2026-12-26  
**Change rule:** Append-only amendments. Do not silently rewrite or replace this baseline. Any change must include a dated amendment, reason, impact analysis, and evidence. Existing repository governance and owner authorization remain authoritative.

---

## 0. Purpose

This plan defines a future architecture in which Gideon MIRROR can develop capabilities through controlled experimentation without turning every experiment into a permanent runtime agent.

The design distinguishes:
- **Experimental material** that may be incomplete, redundant, speculative, or unsuccessful.
- **Coordination mechanisms** that discover relationships and test combinations.
- **Selection mechanisms** that evaluate evidence and decide what deserves promotion.
- **Stable core contracts** that protect creator intent, privacy, safety, memory ownership, and proven interfaces.

The objective is not to eliminate all experimental residue. The objective is to make experimentation useful, bounded, observable, reversible, and incapable of silently damaging stable capabilities.

This is an architecture plan, not a claim that these components currently exist or run in NINO.

## 1. Foundational principle

> Do not demand that the system be born clean. Give it a safe body in which imperfect ideas can be stored, tested, challenged, improved, rejected, and sometimes promoted.

An experimental artifact is not automatically waste. It becomes unmanaged waste when it has no provenance, owner, status, resource bound, evaluation criteria, expiry/retention policy, or safe isolation boundary.

The system must preserve useful failed experiments as evidence without allowing failed or untrusted artifacts to execute as trusted production capabilities.

## 2. Layered structure

### Layer A — Experimental Body / Experimental Substrate

A quarantined workspace for:
- Unproven hypotheses and design variants.
- Small task-specific models and model configurations.
- Candidate algorithms and prototypes.
- Partial knowledge fragments and unclassified patterns.
- Competing solvers or alternative implementations.
- Failure simulations, adversarial test cases, and regression discoveries.
- Failed experiments whose lessons may be reusable.

Every artifact must carry a manifest with:
- Stable artifact identity (not a PR number).
- Human-readable name and purpose.
- Origin/provenance and creator.
- Version or content digest.
- Status: captured, hypothesis, experiment-ready, running-in-sandbox, evaluated, promoted, rejected, archived, or quarantined.
- Input/output contract and dependencies, if any.
- Data classification and privacy boundary.
- Resource limits, timeout, and cancellation behavior.
- Evaluation criteria and recorded results.
- Known risks, failure modes, and rollback/removal instructions.

Experimental artifacts are inert by default. They cannot self-register as production brains, access personal MiM memory, use network services, alter stable files, or acquire permissions merely by existing.

### Layer B — Neural Coordination

A coordination and relationship-discovery layer that:
- Finds possible complementarities between artifacts.
- Detects duplicated capabilities and conflicting assumptions.
- Proposes combinations and dependency graphs.
- Runs bounded comparisons between candidate approaches.
- Identifies missing interfaces and possible reuse of existing NINO capabilities.

Coordination produces proposals and evidence, not automatic authority. It must use existing NINO registries, interfaces, graph facilities, storage, and event paths where suitable. It must not create a parallel orchestration system or unrestricted all-to-all connections.

Dependencies must be explicit, directed, bounded, and cycle-checked. A connection is admitted only when its purpose, data flow, owner, failure behavior, and test are known.

### Layer C — Evolution Engine

The controlled selection lifecycle:

1. **Generate** — formulate competing hypotheses or candidate solutions.
2. **Experiment** — run them in an isolated, resource-bounded environment.
3. **Challenge** — attempt to falsify claims and expose edge cases.
4. **Evaluate** — measure correctness, robustness, latency, memory, energy/cost, privacy impact, and maintainability as relevant.
5. **Select** — compare against a declared baseline and acceptance thresholds.
6. **Integrate** — promote only through existing repository ownership, review, tests, and release controls.
7. **Retain** — preserve the artifact, evidence, and lessons according to retention rules.

Promotion is never based solely on confidence, novelty, benchmark cherry-picking, or a successful single example. A candidate must show that it improves the target outcome and does not regress protected behavior.

### Layer D — Stable Core

The stable core contains protected contracts:
- Creator Intent and authorization.
- Identity and governance boundaries.
- Privacy and consent boundaries.
- Personal-memory ownership and isolation.
- Safety and permission enforcement.
- Verified knowledge and provenance rules.
- Proven interfaces and compatibility contracts.
- Recovery, rollback, and auditability.

Experimental layers may propose changes to the stable core but cannot directly rewrite, bypass, or weaken it. Core changes follow the existing owner authorization and repository review process.

## 3. Artifact lifecycle and promotion gates

An artifact moves through explicit states:

captured → hypothesis → experiment-ready → running-in-sandbox → evaluated → promoted | rejected | archived | quarantined

Required promotion gates:
- Reproducible experiment and versioned inputs.
- Declared baseline and measurable acceptance criteria.
- Adversarial and regression tests.
- Resource and failure-boundary checks.
- Privacy/data-flow review.
- Compatibility and consumer-impact assessment.
- Rollback or removal plan.
- Exact evidence tied to the tested artifact digest.
- Existing repository review and CI on the exact proposed commit.

A failed candidate may be retained as a documented lesson, but it must not be represented as a working capability.

## 4. Containment and resource discipline

The substrate must not become an unlimited junk drawer or uncontrolled runtime:
- No automatic execution on capture or import.
- Sandbox by default; least privilege.
- No direct write access to stable core or personal memory.
- No network access unless explicitly authorized through a trusted boundary.
- Per-experiment CPU, memory, storage, time, and concurrency budgets.
- Cancellation, timeout, cleanup, and crash isolation.
- Deduplication by content identity where safe.
- Retention tiers for active, useful, failed, and obsolete artifacts.
- Storage quotas and garbage collection for disposable outputs, while preserving decision records and reproducibility metadata.
- Resource exhaustion must fail closed and leave stable runtime services available.

The system may retain a failed algorithm's source and evaluation record without retaining every temporary build output, cache, or generated intermediate file.

## 5. Learning from failure without contaminating truth

Failure records must distinguish:
- What was attempted.
- What exact version and inputs were used.
- What happened.
- Which acceptance criterion failed.
- Whether the failure is reproducible.
- What the failure teaches.
- Which future hypothesis it may inform.

A failed experiment is evidence that a particular attempt failed under particular conditions. It is not proof that every related approach is impossible.

Unverified patterns must remain labeled as hypotheses. Experimental outputs must never silently become verified knowledge or personal MiM memories.

## 6. Relationship to NINO's existing architecture

This plan is additive and must reuse existing NINO infrastructure wherever suitable.

- **Brain Registry / Router / Model Room / Multi-Brain pipeline:** remain the production capability-discovery and bounded execution path. Experimental candidates do not enter the production registry until promotion gates pass.
- **MiM Personal Memory:** remains separate, user-owned, and protected. Experimental work receives only explicitly authorized, scoped test data; no silent ingestion, provider upload, cross-user transfer, or model training.
- **Fly / Spiking:** may be evaluated as a candidate ranking component, but rank scores are not factual evidence or calibrated truth probabilities.
- **Keyboard and Math specialists:** use current implementations as baselines; do not duplicate existing parsers or language systems without measured justification.
- **YES/NO/UNKNOWN:** experimental decision approaches must preserve abstention and provenance; no forced binary answer from weak evidence.
- **Web Unit / Model Room:** may eventually expose artifact inventory, experiment status, resource telemetry, and promotion evidence. The UI does not create compute resources.
- **Speech bubble / streaming:** remains a presentation channel, not an experiment coordinator or source of reasoning.

Do not create a new runtime agent for each layer. These are architectural responsibilities and may be implemented as data models, bounded services, jobs, or extensions to existing modules.

## 7. ENTP-inspired design tension: possibility versus falsification

The creator's constructive orientation and Gideon's adversarial review are complementary engineering perspectives, not personality stereotypes or competing authority systems.

| Creator-side direction | MIRROR-side counterweight |
|---|---|
| Connect possibilities | Separate components to inspect them |
| Accumulate knowledge | Challenge provenance and reliability |
| Explore alternatives | Search for overlooked failure modes |
| Create new worlds | Simulate where they break |
| See future potential | Prepare mitigations before failure |

Neither side is sufficient alone. The architecture should preserve creative exploration while requiring evidence before production adoption.

## 8. Operational invariants

1. Experiments are allowed to be messy; production contracts are not.
2. No experiment may silently modify stable capabilities.
3. Do not create a runtime agent merely to represent a conceptual layer.
4. Reuse existing registries, storage, workflows, and evidence systems where they fit.
5. Avoid circular dependencies and unrestricted all-to-all wiring.
6. Every artifact has provenance, status, owner, limits, and an evaluation path.
7. Failed experiments can teach; failed outputs cannot masquerade as truth.
8. Personal MiM data is never experimental feedstock by default.
9. Promotion requires measurable improvement and non-regression evidence.
10. Reports must distinguish proposed, implemented, tested, verified, merged, and deployed states.
11. Do not create extra PRs, branches, ledgers, or approval gates solely to make activity visible.
12. After reporting a next safe action, begin it in the same session unless a real blocker prevents it; then continue independent safe work.

## 9. Non-goals

This plan does not:
- Claim Gideon is a conscious or independent being.
- Claim NINO currently has a self-evolving autonomous organism.
- Authorize self-modifying production code or unrestricted self-deployment.
- Add many always-on agents to the Android runtime.
- Grant experimental modules access to personal memory, secrets, or network services.
- Replace the existing Creator Intent Protocol, security controls, PR governance, or CI.
- Require that every experiment be kept forever.
- Treat every discarded artifact as a failure; some are simply low-value or obsolete.

## 10. Implementation sequence (future work)

Implementation must begin with a read-only inventory and gap analysis, not by creating a second framework.

1. Map existing NINO storage, artifact manifests, sandbox facilities, background jobs, registries, tests, and telemetry.
2. Identify which existing components can host each responsibility.
3. Define the smallest artifact manifest and lifecycle state machine.
4. Add inert capture and inventory first; no automatic execution.
5. Add isolated experiment execution with resource limits and cancellation.
6. Add reproducible evaluation records and baseline comparisons.
7. Add promotion as an integration with existing PR/CI governance, not a parallel release path.
8. Add optional Model Room visibility only after truthful data sources exist.
9. Validate storage growth, cleanup, crash isolation, privacy boundaries, and preservation of normal NINO runtime behavior.

Each stage must be separately evidenced. Do not implement all layers in one large unreviewable change.

## 11. Locked baseline and amendment procedure

This document is a **locked design baseline**. “Locked” means:
- Preserve its original content and intent.
- Do not silently rewrite, truncate, rename, or replace it.
- Do not treat it as authorization to implement every proposed component.
- Amend only through a dated, clearly labeled amendment appended below.
- Each amendment must state author, reason, affected sections, compatibility impact, and whether it changes architecture or merely clarifies it.
- Existing higher-priority security, owner, and repository policies remain in force.

### Amendment log

- **2026-12-26 — Initial baseline:** captured the Layered Intelligence Organism concept, Experimental Body, Neural Coordination, Evolution Engine, Stable Core, containment, promotion, failure learning, and relationship to existing NINO systems. No runtime implementation is implied.

---

**End of locked plan.**

### Current privacy gate — session-only records

The first Experimental Body runtime is deliberately **memory-only for the active app session**. Hypotheses, payloads, provenance, and evaluation notes may contain sensitive context, so the registry does not write them to browser localStorage. The Android key vault currently exposes secret presence/write/delete operations, not a general authorized record-read API; it is therefore not used as a pretend database. Cross-session persistence remains disabled until NINO has a dedicated encrypted record API with explicit read authorization, quotas, deletion, migration, and regression tests.
