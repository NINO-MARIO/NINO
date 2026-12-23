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

- Phase 1: pure analyzer + regression tests (this PR).
- Phase 2: trusted adapter collects GitHub workflow, job, PR, dependency and path facts; validates timestamps and exact SHAs.
- Phase 3: conveyor uses findings to select another already-authorized independent lane.
- Phase 4: persist append-only, redacted bottleneck events and measure recovery time.

Until phases 2–4 are implemented, do not claim continuous self-monitoring or automatic background recovery. The analyzer only evaluates snapshots supplied by a trusted caller.
