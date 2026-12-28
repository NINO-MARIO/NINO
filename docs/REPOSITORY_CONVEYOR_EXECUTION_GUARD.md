# Repository Conveyor Execution Guard

**Status:** Normative policy for safe execution under concurrent repository changes.
**Implementation:** \`tools/repo-conveyor-execution-guard.js\`.
**Regression tests:** \`tools/test/repo-conveyor-execution-guard.test.js\`.
**Composes with:** \`REPOSITORY_CONVEYOR_TOPOLOGY.md\`, the dependency resolver and the confidence evaluator.

## 1. Why this layer exists

A correct topology plan can become unsafe between planning and execution. Another worker may update a branch, change a shared file, complete the same operation, or invalidate the evidence. This layer detects that time-of-check/time-of-use drift and defines safe retry behavior.

## 2. Snapshot fence

Before an authorized write, compare:
- expected and observed base SHA;
- expected and observed head SHA;
- expected and observed plan fingerprint;
- evidence base/head SHAs against the observed pair;
- verified dependency state;
- path-claim reservation state;
- all hard-gate outcomes.

Any mismatch stops the write and requires a fresh topology plan and evidence collection. The helper returns a decision only; it never performs a GitHub mutation.

## 3. Path leases

Claims are normalized and compared using directory-aware overlap. An active claim on \`docs/\` conflicts with \`docs/guide.md\`, while unrelated \`src/\` work may proceed. Leases include owner, task, plan fingerprint, acquisition time and expiry.

The current helper is an in-memory policy evaluator, not a distributed lock service. A production coordinator must persist leases atomically, use compare-and-swap or transactions, define renewal/release behavior, and fail closed when the store is unavailable. Two independent processes must never assume that local in-memory grants coordinate with each other.

## 4. Idempotent retries

Remote actions may time out after GitHub has accepted them. Retrying blindly can create duplicate branches, comments, or PRs. Every mutating operation therefore needs a stable operation key and a request fingerprint.

- No record: execute once.
- Same key/fingerprint with a successful record: reuse the recorded result.
- Same key/fingerprint currently running: wait and reconcile.
- Same key with a different fingerprint: conflict; never replay.
- Failed operation: retry only when explicitly marked retryable and after checking live GitHub state.

The helper evaluates records; a durable adapter must atomically claim keys and persist outcomes.

## 5. Append-only checkpoints

A run's checkpoint chain has one stable run identity, contiguous sequence numbers, unique event IDs, predecessor links, and monotonic timestamps. A malformed or discontinuous chain blocks continuation based on that history.

This is structural validation, not cryptographic tamper evidence. A production audit ledger should add authenticated integrity (for example, signed records or a trusted append-only store), retention policy, and access controls.

## 6. Fail-closed rules

- If live base/head SHAs differ from the plan, re-plan.
- If a required path lease cannot be acquired or verified, do not write those paths.
- If idempotency state is ambiguous, reconcile before retrying.
- If the checkpoint chain is invalid, do not silently skip or rewrite history.
- If durable storage or GitHub observation is unavailable, allow safe reads but block writes.
- Never claim a lock, durable ledger, cryptographic integrity, or successful mutation unless the corresponding adapter has actually provided and verified it.

## 7. Verification

Run \`node tools/test/repo-conveyor-execution-guard.test.js\` and the trusted House suite. Tests cover stale SHA fences, path contention and expiry, idempotent replay/conflict, and checkpoint-chain invariants.
