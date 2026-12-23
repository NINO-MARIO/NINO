# NINO Durable Background Worker — First Vertical Slice

**Status:** Implemented on a candidate branch; not active on `main` until merged. Exact-head CI and a live GitHub Actions integration run are still required.
**Scope:** Owner-authenticated, read-only task intake and durable lifecycle receipts.
**Related:** Issue #359; PR #360 (architecture decision); PR #361 (local-vs-hosted agent boundary).

## What this delivers

The first hosted worker uses the existing GitHub Issues system as its durable cross-run task record. It does not introduce a paid server, database, second queue, or model API.

- An owner-authored issue whose title begins `[NINO-TASK]` is a task envelope.
- The worker verifies the immutable repository-owner account ID, open issue state, title prefix, bounded objective, acceptance criteria, and `read-only` mode.
- A single serialized GitHub Actions workflow wakes on issue creation/reopen; manual dispatch can target one issue. A periodic schedule is deliberately deferred until the live receiver lifecycle is proven.
- The worker records append-only, machine-readable receipts in issue comments.
- Receipts cover `posted → leased → fetched → injected → checkpointed → acknowledged → completed`.
- Leases expire after ten minutes and use monotonically increasing fencing tokens. A later run waits for an active lease or reclaims an expired one.
- Repeated delivery of the same task body is idempotent. A completed task is not processed again.
- The worker processes at most ten newly completed intakes per run without starving later tasks behind already-completed issues.

## How the owner submits a task from a phone

1. Open the repository's Issues page.
2. Choose **NINO background task (read-only)**.
3. Keep the `[NINO-TASK]` title prefix.
4. Fill in one concrete objective and at least one acceptance-criteria bullet.
5. Leave Mode as `read-only` and submit.

No code, shell command, token, API key, or Git operation is required from the owner. The worker starts when the issue is opened. Periodic polling is a follow-up after live integration acceptance.

## Exact execution boundary

This first slice proves that a task can be submitted, fetched by a background runner, injected into a deterministic worker, checkpointed, acknowledged, and completed in the durable issue ledger.

**Completed means intake lifecycle completed, not that the objective was carried out.** The current worker does not call an LLM, execute issue text, run shell commands, edit repository files, create branches or PRs, merge, release, deploy, or access private ChatGPT tools. Its `injected` receipt means the validated envelope entered the deterministic read-only intake function; it does not mean a task was injected into a ChatGPT session.

The workflow has only `contents: read` and `issues: write` permissions. Checkout credentials are not persisted. Issue bodies and comments are untrusted data; only the task issue's owner identity and strict schema authorize intake.

## Reliability and limits

- GitHub Actions schedules are best-effort, not a 24/7 daemon. Runs may be delayed or dropped under load and scheduled workflows can be disabled after prolonged repository inactivity.
- Each run is bounded by a five-minute timeout, one serialized concurrency group, and a ten-new-task cap.
- The first implementation reads up to 100 open issues and up to 1,000 comments per task. It fails closed when receipt history exceeds that bound.
- If a worker stops after an external API write with an unknown outcome, it re-fetches comments before retrying.
- A GitHub issue is the durable task ledger; the local House delivery store is not treated as shared storage across ephemeral runners.
- No paid Render service or paid LLM provider is required. The deterministic worker remains useful without an LLM.

## Next admission steps

1. Run exact-head Terminal Agent candidate admission and all required checks.
2. Merge only through existing repository protections after exact-head checks pass.
3. Submit a harmless owner-authored smoke-test task and verify the actual workflow run plus all seven receipt states on the issue.
4. Test a stopped/restarted run, active lease, expired lease reclaim, duplicate event, malformed issue, and cancellation.
5. After the live receiver lifecycle passes, add a low-frequency scheduled recovery poll and verify it on main.
6. Extend the worker to read-only repository inspection and exact-SHA CI evidence.
7. Add a provider-neutral optional LLM adapter only after a current no-cost/privacy review. Code-writing remains a separate later admission with existing candidate workspace, tests, owner consent, and promotion gates.

Do not call this autonomous coding, always-on, or deployed until those later capabilities are separately implemented and proven.
