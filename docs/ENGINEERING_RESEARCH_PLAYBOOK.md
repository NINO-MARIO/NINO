# NINO Engineering Research Playbook

Purpose: evolve NINO by adapting practices that have evidence behind them, rather than copying fashionable tools or adding duplicate systems. This is a decision guide, not a claim that NINO already implements every practice below.

## Findings worth adopting

### 0. AI productivity needs delivery guardrails — DORA 2024

The 2024 DORA report draws on more than 39,000 professionals. It reports that AI adoption can improve individual productivity, flow, and job satisfaction while also creating tradeoffs for software delivery stability and throughput. Its practical message is to preserve fundamentals such as small batch sizes, robust testing, user-centricity, and stable priorities while adopting AI.

**NINO adaptation**
- Use multiple AI systems as bounded contributors, not as independent authorities.
- Give every contribution a task scope, shared base SHA, change diff, and evidence contract.
- Measure merged, verified outcomes and regressions—not the number of agents or suggestions.
- Keep priorities stable: repair a broken integration path before starting another architecture layer.

Source: https://dora.dev/research/2024/dora-report/

### 1. Continuous integration in small batches — DORA

DORA's continuous-integration guidance emphasizes frequent integration to the shared mainline, fast automated feedback, short-lived branches, comprehensive unit tests that complete in minutes, and fixing a broken build before continuing feature work. Its continuous-delivery guidance adds test automation, deployment automation, trunk-based development, version control for production artifacts, and maintainability.

**NINO adaptation**
- Keep changes small and independently mergeable; group related low-risk documentation changes rather than creating a separate PR for every tiny edit.
- Keep one fast feedback tier for documentation and deterministic checks; run focused unit tests early, then parallelize independent deeper jobs.
- Treat a failed mainline build as the next priority. Do not add new layers while the shared pipeline is broken.
- Measure elapsed time from candidate creation to trustworthy result, not number of commits, files, agents, or diagrams.

Sources:
- https://dora.dev/capabilities/continuous-integration/
- https://dora.dev/capabilities/continuous-delivery/
- https://dora.dev/research/2021/dora-report/2021-dora-accelerate-state-of-devops-report.pdf

### 2. Reproducible release engineering and canaries — Google SRE

Google's release-engineering guidance emphasizes reproducible builds, automated builds, automated tests, automated deployment, and small releases. Its canarying guidance compares a limited rollout with a control population before wider rollout, and highlights observability and rollback as part of release safety.

**NINO adaptation**
- Bind every test and artifact to source SHA, base SHA, dependency inputs, toolchain version, and workflow version.
- Keep generated metadata deterministic and verify outputs before committing them.
- For releases that can be staged, use a small, reversible rollout with explicit health signals before wider distribution.
- Keep rollback instructions and artifact provenance with the release record; do not call a build "deployed" merely because it compiled.

Sources:
- https://sre.google/sre-book/release-engineering/
- https://sre.google/workbook/canarying-releases/

### 3. Hermetic actions, dependency graphs, parallelism, and cache correctness — Bazel engineering

Bazel documents that hermetic build actions can be identified by their inputs. This enables safe cache reuse, parallel execution, reproducibility, and multiple consistent toolchains. Remote execution distributes independent actions across workers, but requires disciplined build rules.

**NINO adaptation without a disruptive Bazel migration**
- First represent existing NINO checks as a dependency DAG: metadata generation → static admission; then static admission and isolated regression can run in parallel; evidence aggregation waits for both.
- Record each gate's complete input fingerprint: source/base SHA, diff digest, relevant file hashes, tool versions, environment image, and policy version.
- Cache only deterministic gates when the full fingerprint matches. A different SHA, tool version, policy, dependency lock, or environment invalidates the cache.
- Keep cache and artifact roles separate: caches accelerate regeneration and must be treated as untrusted inputs; artifacts preserve outputs/evidence for inspection or transfer. Never place secrets in caches or allow a low-trust run to seed data later executed by a privileged job.
- Derive affected tests from verified imports/manifests and the PR #205 capability map. Unknown dependency edges increase risk; they must not silently skip tests.
- Do not introduce Bazel solely for fashion. Consider it only if existing Gradle/Node workflows cannot deliver reproducibility, parallelism, and cache reuse efficiently.

Sources:
- https://bazel.build/basics/hermeticity
- https://bazel.build/remote/rbe

### 4. Build provenance and supply-chain trust — SLSA

SLSA defines increasing build-provenance assurance levels: provenance records how an artifact was built; higher levels add signed provenance and stronger build-platform protections. It is useful to distinguish "artifact exists" from "artifact has verifiable origin and inputs."

**NINO adaptation**
- Produce a machine-readable record for every candidate and release: source SHA, base SHA, workflow run ID, diff digest, toolchain, dependency inputs, artifact digest, and gate results.
- Keep untrusted candidate execution away from jobs holding write credentials or secrets.
- Keep workflow permissions minimal and pin third-party Actions to full commit SHAs.
- Treat a workflow artifact as expiring evidence, not as a permanent ledger. A future ledger should be append-only or tamper-evident and content-addressed.
- Do not claim SLSA conformance unless every requirement for the claimed level is actually met and verified.

Sources:
- https://slsa.dev/spec/v1.1/levels
- https://docs.github.com/en/actions/reference/security/secure-use
- https://docs.github.com/en/actions/concepts/workflows-and-actions/dependency-caching
- https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching

## NINO resource stewardship: build capability without accumulating overhead

Research is an input to engineering judgment, not a shopping list. A pattern may be widely used and still be the wrong fit for NINO's current workload, device constraints, budget, or ownership model.

For every proposed dependency or new subsystem, record:
- the demonstrated capability gap and the existing NINO component responsible for the domain;
- repository/dependency-graph inspection and the reuse or extension options considered;
- the smallest viable internal implementation and any external adapter alternative;
- direct/transitive dependency count, size, license, security posture, maintenance health, and exit cost;
- expected and measured effects on startup, latency, CPU, memory, storage, network, build time, and operational burden;
- the concrete consumer, integration point, tests, owner, and removal/review trigger.

Adoption is justified when the added capability provides a material benefit that outweighs its full lifecycle cost. Prefer built-in platform/runtime features and existing NINO owners when they provide equivalent reliability and maintainability. Prefer optional adapters over making a third-party service a mandatory foundation. New packages or services without a concrete consumer and verified value remain research candidates, not production architecture.

Apply data minimization alongside dependency minimization: retain only information needed for a stated product, security, runtime, or continuity purpose; prefer bounded structured events and references over duplicating raw content; define access, retention, and cleanup for durable stores. Observability should answer operational questions without becoming a second product or collecting user content by default.

Performance review should be proportional to the affected path. Benchmark representative workloads and constrained devices when relevant; keep optional work off hot paths; use lazy loading and bounded resource policies where appropriate. Preserve useful existing behavior and parallel lanes. Revisit components whose usage, maintenance cost, or measured overhead no longer justifies their place.

## NINO's target structure

Use one shared admission model and reuse existing domain checkers. Do not create a second test runner, duplicate script scanner, or parallel policy vocabulary.

```text
Repository change
  └─ exact base/head + diff digest
      └─ risk classification (existing admission-policy.js)
          ├─ Fast: docs / metadata consistency
          ├─ Standard: existing static checks + targeted regression
          └─ Deep: security + runtime + PR #205 capability regression
               └─ dependency-aware test selection
                    ├─ trusted static checks
                    └─ isolated executable tests
                         └─ evidence aggregator
                              ├─ ACCEPT
                              ├─ QUARANTINE
                              └─ REJECT
```

The implementation should be incremental:

1. **Repair the trusted controller first.** A source candidate passing is not sufficient; post-merge workflow_run jobs must complete.
2. **One gate registry.** Map each gate to its owner script, input fingerprint, risk tiers, timeout, and evidence schema. Existing `tools/verify-all.sh`, `tools/ci-gate.sh`, `tools/check.js`, and domain tests remain the implementations of their checks.
3. **Dependency impact.** Build a conservative graph from tracked imports, manifests, workflow dependencies, and the PR #205 capability map. Unknown edges force a higher tier.
4. **Parallel DAG.** Execute only independent gates concurrently; metadata generation precedes checks that consume generated outputs; evidence aggregation follows all required jobs.
5. **Exact cache.** Reuse only deterministic results whose full input fingerprint matches. Never cache AI opinions as proof.
6. **Durable evidence.** Persist append-only candidate/release records with hashes and policy/tool versions. Expiring workflow artifacts are transport, not the system of record.
7. **Promotion last.** A future promotion adapter may only use expected-SHA compare-and-swap and non-force fast-forward. If main moves, stop and re-evaluate.

## Measures that prevent another "frozen" repository

Track a small set of operational metrics:
- time from candidate push to first useful feedback;
- total time to complete required trusted gates;
- percentage of runs blocked by stale/missing evidence;
- cache hit rate for exact deterministic inputs;
- number of tests selected versus tests actually run;
- time main remains red;
- number of documentation-only changes that required code-heavy CI.

Do not optimize for green status by skipping tests. Optimize the graph, test selection, deterministic inputs, runner setup, and feedback order while preserving required evidence.

## Scope and non-goals

- Do not edit PR #205 or rewrite its ancestry.
- Do not weaken admission or silently downgrade unknown paths.
- Do not make independent cross-Issue/PR review a mandatory merge gate.
- Do not change repository rulesets or protected branch settings without a separate, explicit authorization.
- Do not automatically deploy or publish APK/OTA from an admission result.
- Do not add decorative README images for each small change. Keep README as a stable entrypoint; generated repository inventory belongs in `NOW.md`, and engineering details belong in `docs/`.


## GitHub Topics research and adoption decisions

The ZIP audit, scoped GitHub Topics survey, representative repositories, NINO capability cross-check, and adoption/defer/reject decisions are maintained in [GitHub Topics Research & NINO Adoption](GITHUB_TOPICS_RESEARCH_AND_NINO_ADOPTION.md). Use it as a pattern catalogue, not a dependency approval list. The current decision is to reuse NINO's existing orchestrator, memory, retrieval, Evaluation Fabric, House Bus, CODEMAP and admission owners; no new agent framework, vector store, scheduler, telemetry vendor or untrusted ZIP code is adopted by default. The highest-value candidate for a separate implementation task is a deterministic, read-only AST/dependency index connected to existing CODEMAP and test-impact selection, subject to a demonstrated coverage gap and exact-head regression evidence.
