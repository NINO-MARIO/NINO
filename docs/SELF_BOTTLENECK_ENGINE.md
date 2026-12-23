# Self-Bottleneck Detection & Autonomy Engine

**Status:** Proposed deterministic advisory engine. It is not a background daemon and does not grant new authority.

## Purpose

Detect why NINO's engineering conveyor is slowing or blocked, distinguish recoverable workflow friction from security/authority boundaries, and keep independent safe work moving.

## Signals

- GitHub Actions queue delay and queued-run age.
- Slow jobs and repeated failures followed by success on the same workflow/job/head SHA (possible flakiness).
- Stale PR evidence when checked head SHA differs from current head.
- Unverified PR dependencies.
- Failed hard checks.
- Explicit task blockers classified as engineering or protected.
- Capacity utilization and pressure.

The thresholds are configurable and are starting heuristics, not universal SLOs. GitHub Actions exposes queue time, job/run duration and failure metrics; use live run/job timestamps when available. Aggregate averages alone can hide a saturated dependency.

## Autonomy without repeated owner prompts

Routine engineering decisions do not need a new owner prompt when they remain inside the already-delegated scope: inspect evidence, classify a bottleneck, choose an independent ready lane, refresh stale evidence, prepare a measured optimization, and continue focused tests. The system should explain the selected route in its audit record.

A one-shot retry candidate is allowed only for explicitly classified transient infrastructure failures, on the same exact head SHA, when the operation is idempotent and no hard/security gate failed. The policy caps this at one retry candidate and does not invoke GitHub itself. A trusted adapter must still validate run/job identity and use the existing GitHub permission boundary.

Owner/security gates remain non-bypassable: identity, credentials/secrets, signing, protected paths, branch/ruleset changes, release/deployment, destructive operations, and security-policy changes. These are not engineering friction and must never be silently converted into an autonomous action.

## Autonomous recovery classes

| Class | Autonomous behavior |
|---|---|
| Queue delay / slow CI | Continue independent work; profile measured slow steps |
| Possible flaky job | Diagnose attempts on the same SHA; do not retry indefinitely |
| Stale evidence | Refresh evidence for the current exact SHA; never reuse stale green checks |
| Dependency wait | Keep dependent PR blocked; continue independent lanes |
| Engineering-only block | Schedule independent work only after dependency and path-disjointness evidence |
| Capacity pressure | Apply backpressure and avoid retry amplification |
| Failed hard gate | Stop promotion; repair and rerun |
| Identity, owner authorization, protected path, destructive or security boundary | Stop; never bypass |

## Safety invariants

1. The module is pure and advisory: no GitHub calls, filesystem writes, branch mutations, retries, merges, or permission changes.
2. Autonomy is bounded by existing repository authority. It may choose another eligible task, but cannot make an ineligible task eligible.
3. Every finding carries evidence references and an explicit recommendation.
4. Exact SHA changes invalidate prior CI/review/admission evidence.
5. Retries must be bounded and classified; a failure followed by success is a flake signal, not proof the failure can be ignored.
6. Preserve task/run identity and audit events; do not store hidden model reasoning. Store observable task, tool, check and outcome metadata only.
7. Unknown evidence is not success.

## Runtime integration roadmap

- Phase 1: pure analyzer + regression tests + topology-aware recovery planner (this PR). The planner can identify ready, path-disjoint lanes while keeping dependent and protected tasks blocked.
- Phase 2: trusted adapter collects GitHub workflow, job, PR, dependency and path facts; validates timestamps and exact SHAs.
- Phase 3: conveyor uses findings to select another already-authorized independent lane, then revalidates all gates before any candidate write or PR action.
- Phase 4: persist append-only, redacted bottleneck events and measure recovery time.

Until phases 2–4 are implemented, do not claim continuous self-monitoring or automatic background recovery. The analyzer only evaluates snapshots supplied by a trusted caller.

## Research references

- [GitHub Actions metrics](https://docs.github.com/en/actions/concepts/metrics): queue time, run/job duration, failures and usage are useful performance signals.
- [Google Cloud: Designing Better Loops for Multi-Agent Coding (2026-12-12)](https://cloud.google.com/blog/topics/developers-practitioners/designing-better-loops-how-to-build-reliable-guardrails-for-multi-agent-coding): independent validation and explicit guardrails matter; self-reported completion is insufficient.
- [Datadog: How agent scale breaks shared platform capacity](https://www.datadoghq.com/blog/operating-shared-platforms-agent-scale/): monitor queue depth, oldest-event age, worker availability, concurrency, retries, capacity headroom and correlated audit events.
- [DORA: Generative AI impact report](https://dora.dev/ai/): fast feedback loops and build/test reliability should be measured as delivery signals.
