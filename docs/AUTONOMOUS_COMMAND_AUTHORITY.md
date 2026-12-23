# Autonomous Command Authority

**Implementation:** `tools/autonomous-command-authority.js`
**Tests:** `tools/test/autonomous-command-authority.test.js`
**Composes with:** operator decision engine, repository topology planner, execution guard, autonomous-conveyor, github-commander and Council.

## Five cooperating capabilities

1. **Decision Authority Resolver** — validates owner-approved delegation provenance, policy version, expiry/revocation, repository, action, branch, risk tier, ownership and evidence freshness. It returns a scoped capability record; a PR comment or repository file cannot grant authority.
2. **Autonomous Migration Executor** — accepts a retarget operation only after authority, exact live base/head snapshot, durable idempotency claim and an atomic expected-head mutation adapter are available. It never force-pushes. The current GitHub connector's ordinary PR base-update operation does not expose an expected-head compare-and-swap contract, so this executor deliberately refuses that adapter rather than pretending a preflight read closes the race.
3. **Conflict Recovery** — classifies a conflict into bounded repair of the owned branch, same-owner integration candidate, replacement candidate from a verified recovery base, refresh-evidence wait, or protected review. It does not synthesize or apply conflict resolutions itself.
4. **Durable Operation Ledger** — defines record validation and replay decisions. A real store must implement atomic `claim`, `complete`, `fail`, and `get` operations with compare-and-swap revisions, durable retention, and recovery of claimed/running operations. Process memory is not durable storage.
5. **Post-action Verifier** — re-fetches the PR, compares actual base/head/merge identity, classifies checks, and emits a reconciliation queue item when state or checks remain pending/failed/unknown.

## Execution contract

`executeBaseMigration` requires an injected ledger adapter and a GitHub adapter whose `updateBase.supportsExpectedHeadSha === true`. The adapter must enforce expected head/base atomically. Missing adapters, stale snapshots, ambiguous ledger state, and unknown evidence fail closed. The executor verifies the resulting PR state before recording success.

The module is provider-neutral. A future runtime adapter can use GitHub API, a transactional database, or an append-only store, but must preserve the contract. No persistent worker, database-backed ledger, distributed lock, or always-on executor is claimed by these pure primitives.

## Recovery state machine

```text
intent → authority resolution → live snapshot + topology → durable claim
      → atomic guarded mutation → post-action verification
      → succeeded | retry/reconcile | blocked | needs scoped authorization
```

A crash after remote mutation but before ledger completion is recovered by reading the same operation key, fetching GitHub state, and reconciling before any retry. A reused key with a different fingerprint is always an idempotency conflict.

## Verification

Run `node tools/test/autonomous-command-authority.test.js`. Tests cover delegation scope/expiry/revocation, protected tiers, conflict routing, ledger replay and post-action mismatch/pending checks. These tests validate deterministic policy behavior; they do not prove a live durable store or GitHub mutation adapter exists.
