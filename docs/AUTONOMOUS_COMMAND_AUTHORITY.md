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


## PostgreSQL durable ledger adapter

Implementation: `tools/autonomous-operation-ledger-postgres.js`.
Schema: `tools/sql/autonomous-operation-ledger.sql`.
Tests: `tools/test/autonomous-operation-ledger-postgres.test.js`.

The adapter uses a caller-supplied PostgreSQL pool and database transactions. Operation keys are primary keys; request fingerprints prevent key reuse for a different intent; row locks serialize claims; revisions provide compare-and-swap for completion/failure; successful operations replay their recorded result; in-flight operations return `reconcile_inflight`; retryable failures require a fresh claim. Post-action reconciliation requests use a unique dedupe key in a durable queue table.

Provision the schema once on a dedicated PostgreSQL database, then construct the adapter with a PostgreSQL pool in the trusted worker runtime. No credentials or database are provisioned by this repository change. Do not store user MiM memories, access tokens, or signing secrets in this operations ledger.

## Runtime activation boundary

The PostgreSQL adapter is implemented and covered by deterministic adapter tests, but it is not connected to a provisioned database or a persistent worker in this PR. It becomes durable in operation only after a trusted runtime supplies a real PostgreSQL pool and runs the schema. The PR base-update API still lacks atomic expected-head compare-and-swap, so the migration executor continues to refuse live retargets. A preflight read followed by ordinary REST update is not an atomic guard.


## GitHub PR mutation adapter and merge path

Implementation: `tools/github-pr-mutation-adapter.js`.
Tests: `tools/test/github-pr-mutation-adapter.test.js`.

The adapter forwards the expected head SHA to the GitHub PR merge operation, which supports an expected-head precondition. `executePrMerge` additionally requires fresh exact-head CI evidence, verified dependencies, a scoped Routine delegation, a durable ledger claim and post-merge verification of the actual merge SHA. Reviewer approvals are not an unconditional agent-side prerequisite: the GitHub merge endpoint enforces the active target-branch ruleset and classic branch protection, so a target branch with zero required approvals does not acquire a synthetic approval queue. If GitHub rejects a merge because a real review requirement is unsatisfied, the adapter returns an unconfirmed result and the ledger is not completed. Failed/pending pre-merge evidence is persisted to the recheck queue for refresh.

The adapter explicitly marks PR base retarget as **not** supporting atomic expected-head protection. This preserves a real capability distinction: exact-head merge is implementable through the merge endpoint, while safe atomic base migration remains unavailable through the current PR update API.


The automatic merge executor also requires GitHub to report `mergeable === true`; null/unknown and false states are not accepted. Check and dependency evidence must be explicitly tied to the exact PR head SHA before mutation. Review requirements are enforced by the target branch's actual GitHub rules; never let a caller-supplied false flag waive a server-required review.


## Trusted delegation provenance

The resolver requires an injected `authorityVerifier.verify(policy)` implementation and fails closed when it is absent or returns anything other than literal `true`. The verifier must load the approved delegation from a trusted source (for example, an owner-approved policy on the protected default branch or a signed external authority record), validate its provenance/version/revocation/expiry, and compare it to the requested operation. A policy object supplied by the same feature PR, an issue, a PR comment, or a tool result is not a trust anchor and cannot authorize itself. Tests use a stub verifier only to exercise the deterministic policy logic; that stub is not a production verifier.
