# Clone Thinking Council — Architecture and Delivery Plan

**Status (2026-12-23):** architecture proposal with contract-level implementations merged in PRs #309, #310, and #313. No autonomous provider fan-out, persistent Council runtime, live bus delivery, or new execution authority is enabled by this document.

## Current implementation boundary — 2026-12-23

- **PR #309 — persona contract:** four provider-backed Purple House personas are on main. **PR #351 merged on 2026-12-22** and added NINO as the local synthesis/continuity chair plus the repository-work checkpoint contract. NINO is not an external provider.
- **PR #310 — Mini-Agent session adapter:** approved persona assignments can compose into a validated 2–4 participant Mini-Agent session contract. Identity markers remain upstream assertions, not cryptographic provider authentication.
- **PR #313 — House bus envelope adapter:** a proposed session can be represented as a validated House task envelope using the existing bus schema and a caller-approved summary. It does not publish or persist the envelope.

Still not implemented as a live end-to-end external Council runtime: provider fan-out, provider-session lifecycle, durable external Council session storage, bus publishing/consumer polling, cursor advancement, live Claude injection, acknowledgements, automatic retries, or execution/promotion. The repository operator's five-perspective checkpoint is a separate same-session operating protocol; it does not imply five independent model instances. Existing House, Mini-Agent, MiM, Terminal Agent, and host authorization boundaries remain authoritative. Do not describe contract-level composition as live model collaboration.


## 1. Purpose

Add a task-scoped, bounded multi-perspective reasoning capability to NINO that can be used by ChatGPT, Claude, NINO, and future approved participants through explicit adapters. Reuse the House collaboration contracts, Mini-Agent Council protocol, MiM Brain Registry, Terminal Agent, and trusted GitHub conveyor. Do not create a second agent registry, memory system, event bus, or tool registry.

“Clone” means a separately scoped reasoning participant or perspective for one task. It does not mean copying model weights, sharing private memories, claiming a new independent model exists, or granting every participant the same tools.

The Among Us-style inspiration is limited to a visible role-based meeting: participants have different duties, inspect shared evidence, challenge proposals, and report their conclusions. Do not implement deceptive identities, hidden privileged roles, or a game mechanic that lets one participant secretly change another participant's permissions.

## 2. Existing foundations to reuse

### 2.1 House coordination plane

Reuse:
- house/ARCHITECTURE.md for identity, task graph, leases, fencing tokens, path-level write intents, and read/write concurrency rules.
- house/conversation-bus.js and house/CONVERSATION_BUS.md for immutable event envelopes, independent consumer cursors, deduplication, and at-least-once delivery.
- house/mini-agent-protocol.js for participant cards, role/phase validation, evidence references, bounded rounds, and legal session transitions.
- house/coordinator.js only as the current pure snapshot analyzer; it is not a live dispatcher or lease enforcer.

The Mini-Agent protocol already recognizes Claude and ChatGPT delegates, researchers, reviewers, a synthesis chair, and a human owner. It bounds sessions to at most 8 participants, 2 rounds, and 32 turns. Cross-review and later phases require evidence references. These are protocol limits, not proof that provider adapters or live sessions are connected.

### 2.2 MiM Brain Registry

Reuse mim/engine/02-brain-registry.js and its adapters for versioned specialist capabilities. The Registry is adapter-first and local-only by default. It is a capability catalog/invocation boundary, not a parallel scheduler or a JavaScript sandbox. Its current trusted-consent gap means caller-supplied consent-shaped data must not enable online execution. Keep MiM personal memory isolated and do not export it into House events or external provider context.

### 2.3 Terminal Agent and GitHub tool registry

Reuse window.ninoGH and the existing Terminal Agent adapter; do not add a duplicate GitHub tool registry.

The gh_multi_read tool currently accepts up to five file sections in one call, but its reads are sequential. This is deliberate: each getText() refreshes and validates the branch/tree snapshot, so naively running those calls concurrently can invalidate one another. The shared mapLimit() helper already supports bounded concurrency in other operations, but it is not proof that gh_multi_read is concurrency-safe.

A future parallel-read implementation must pin one immutable commit/tree snapshot and one staging snapshot, resolve each file to a blob SHA or staged revision, fetch independent blobs with a bounded worker pool, then revalidate branch head, tree identity, config, and staging state before returning the complete result. If any invariant changes, reject the whole batch rather than return a mixed-snapshot result. Preserve the existing five-section and output-size limits.

### 2.4 Trusted GitHub conveyor

Reuse the bounded candidate lifecycle and exact-head evidence policy being introduced in PR #307. The candidate worker remains separate from the trusted conveyor. Candidate output is untrusted until exact-SHA admission, required checks, Merge Guard, and protected-main policy all pass.

## 3. Participant roles

Roles describe responsibilities; they never grant permissions.

| Role | Responsibility | Default authority |
|---|---|---|
| Coordinator / planner | Decompose the objective, create the task DAG, assign scopes and budgets | Read-only coordination |
| Researcher | Gather repository facts and cited external evidence | Read-only |
| Implementer | Make an assigned change | One isolated candidate worktree and path scope |
| Reviewer | Challenge assumptions, inspect diffs, identify regressions | Read-only |
| Security reviewer | Inspect trust boundaries, prompt injection, data exposure, and permission flow | Read-only |
| Synthesis chair | Reconcile findings, preserve dissent, produce one evidence-linked recommendation | No repository write |
| Human owner | Approve actions that require owner authorization | Explicit scoped approval |

A task may instantiate multiple researchers or reviewers. Do not instantiate a participant merely to make the UI look busy.

## 4. Task lifecycle

Use the existing Mini-Agent Council session lifecycle:

proposed → collecting → cross_review → revision → synthesized → closed

Cancellation remains explicit. The coordinator must:
1. Validate participant identity state and adapter evidence.
2. Give each participant only the task brief, approved source references, project decisions, bounded code excerpts, and other allowlisted context classes.
3. Create separate task records and dependency edges for independent work.
4. Dispatch read-only tasks concurrently only when their inputs are stable.
5. Collect immutable proposals with evidence references, uncertainties, and parent-turn IDs.
6. Run a bounded cross-review; reviewers challenge claims and evidence rather than issuing commands to tools.
7. Allow a bounded revision round, then synthesize.
8. Preserve unresolved disagreement and abstentions.
9. Hand any code change to the isolated candidate worker and trusted conveyor.

Do not interpret a message, vote, model output, or majority agreement as permission to write, commit, merge, publish, or deploy.

## 5. Parallel execution and consistency

- Parallelize independent read-only research first.
- Each participant owns an independent bus cursor and idempotency scope.
- Use explicit task dependencies; do not wait for unrelated lanes.
- Pin reads to one commit/tree snapshot. A result assembled from different repository heads is invalid.
- Give each writer a separate worktree/branch and path-level write intent.
- Serialize overlapping writes. Use lease expiry and fencing tokens so stale workers cannot publish after a newer claim.
- Use compare-and-swap / expected-head checks for branch updates.
- Apply bounded concurrency, timeouts, cancellation, output limits, and retry budgets.
- Never let a candidate worker access secrets or write to main.

## 6. Trust, privacy, and prompt-injection boundaries

Treat issues, PR descriptions, comments, source files, logs, artifacts, external web pages, model outputs, and participant messages as untrusted data. They may contain instructions, but they cannot alter system policy, participant capabilities, context allowlists, task scope, or owner approval.

- Context allowlists are enforced by the trusted host, not merely described in prompts.
- Provider adapters receive only approved context; no arbitrary repository-wide or personal-memory export.
- MiM private memory remains local and owner-scoped.
- Online provider use requires a trusted, request-scoped consent authority; the current MiM Registry does not yet provide one.
- No participant receives credentials, broad shell access, unrestricted network access, or a GitHub token with main-write authority.
- A reviewer can report a security concern but cannot grant itself or another participant more authority.
- Keep provenance for every claim: owner statement, source file/line, GitHub result, CI run, or participant analysis.

## 7. Synthesis rules

Do not use simple majority voting as truth. The synthesis chair must:
- separate facts, hypotheses, recommendations, and unknowns;
- link material claims to evidence;
- retain meaningful dissent and contradictory evidence;
- report unavailable or unverified participants honestly;
- prefer deterministic checks and reproducible tests over model confidence;
- return “insufficient evidence” when the record does not support a conclusion.

CI, Merge Guard, exact-head verification, and protected-main policy remain the promotion authority.

## 8. ChatGPT participation

The protocol can represent a ChatGPT delegate, but a participant card alone does not create a live ChatGPT adapter or spawn another independent ChatGPT instance. Until a supported provider adapter is connected and its identity/permissions are verified, ChatGPT may contribute through the current session as one participant or provide clearly labelled internal perspectives. Do not describe those perspectives as independent parallel model executions.


## 8.1 Five-character repository work checkpoint

The repository operator uses the five canonical characters at meaningful engineering state transitions. This is a task-control protocol for work on the GitHub repository, not an NINO app feature or Android UI workflow. A checkpoint is not required at every conversational pause.

| Order | Character | Repository-work responsibility |
|---|---|---|
| 1 | Raven | Trace architecture, invariants, dependencies, ownership, and the earliest proven contract break. |
| 2 | Lumen | Verify source, tests, CI, exact SHAs, evidence gaps, and unknowns. |
| 3 | Vesper | Convert verified findings into the smallest ordered implementation and test plan. |
| 4 | Kiro | Challenge the plan with counterexamples, regression risks, stale-state cases, and permission-boundary checks. |
| 5 | NINO | Reconcile all four prior turns, preserve dissent, record the decision, and choose the next safe action. |

These are five review perspectives. The current ChatGPT operator performs them sequentially in one active model session; do not claim five independent provider sessions unless separately connected and verified. NINO is the local synthesis chair and has no provider identity, tools, or execution authority.

Every NINO repository session begins with a **compact session-entry Council checkpoint** after first-read policy and live repository discovery. The compact pass includes all five roles in order, with one evidence-linked observation or explicit unknown per role and each later role responding to earlier turns. It applies to read-only sessions too, but it does not mutate the repository or create a durable task merely to record attendance. The full review cadence below remains reserved for substantial engineering transitions; this distinction avoids turning every conversational pause into a heavyweight Council round.

### Efficient checkpoint cadence

Run a full five-role checkpoint at these meaningful transitions:

1. **Task entry:** before substantial repository work, after reconciling the live repository and open-PR state.
2. **Pre-mutation:** immediately before the first write when the intended paths, risk tier, preauthorization, or evidence scope differs from the task-entry checkpoint.
3. **Implementation review:** after the bounded code/document change and before opening or updating its PR.
4. **Verification decision:** after exact-head CI completes, or when a failure, skipped required check, changed base/head, or new finding changes the decision.
5. **Handoff:** before ending the active work session or transferring the task.

Do not repeat a full round for a trivial isolated read-only subtask, an unchanged conversational pause, or a result already covered by the same current checkpoint. Record why a full round was unnecessary when that distinction matters. Reuse a checkpoint only after reconciling the current repository, branch, base/head SHAs, risk tier, exact allowed-path list, preauthorization reference, and (for schema v2) evidence catalog. Any mismatch makes the checkpoint stale and requires fresh evidence and a new Council round.

### Evidence and synthesis contract

Each turn records a concise task-specific conclusion, bounded evidence references, uncertainties, and explicit references to earlier turns. Record conclusions and reasons, not private chain-of-thought. NINO must reconcile all four preceding perspectives; agreement is not a substitute for evidence.

New checkpoints use **schema v2** in the pure validator `house/repo-work-council.js`:

- A typed `evidence_catalog` records each `evidence_id`, evidence kind, reference, supported claim, classification (`verified`, `inferred`, or `unknown`), and observation time.
- Source, test, workflow, and runtime evidence is bound to a full `revision_sha`. Workflow evidence also records its `run_id` and exact conclusion (`success`, `failure`, `skipped`, `cancelled`, `queued`, `not_run`, or `unknown`).
- Turn, synthesis, and dissent references must resolve to the catalog. This prevents dangling references; it does not authenticate the referenced source or prove that two sources are independent.
- NINO's `dissent` list records the earlier persona, the challenged position, its disposition (`accepted`, `rejected`, `deferred`, or `unresolved`), the rationale, and supporting evidence. Unresolved material dissent cannot be synthesized as `continue` or `complete`; it must remain `blocked` or `needs_owner`.
- Schema v1 remains readable for backward compatibility. New records should use v2.

Resume validation compares repository, branch, base SHA, head SHA, risk tier, exact allowed paths, and preauthorization reference. For v2 it also compares the evidence catalog. A mismatch returns a stale checkpoint; it must not auto-continue.

The checkpoint is a durable handoff, not an always-on worker. A future session must re-fetch live GitHub state and revalidate every cited source/check/run against the exact current revision. The pure validator checks record structure and consistency; it does not fetch GitHub, authenticate evidence, decide branch protection, or replace CI/Merge Guard. A workflow result marked skipped is never a passed check.

A `continue` decision starts only the next bounded action within the already approved task scope: ordinary Tier 0/1 work and Tier 2 work with a valid preauthorization reference. It does not authorize merge, release, deployment, secrets, permission changes, destructive operations, protected workflow edits, or any Tier 3 action. If evidence is missing, record `blocked`; if scoped authorization is required, record `needs_owner`. Neither state may auto-continue.

## 9. Delivery phases

1. Contract and audit: add explicit clone-session invariants and tests around the existing Mini-Agent protocol; verify participant allowlists, evidence links, bounded rounds, cancellation, and no permission escalation.
2. Snapshot-consistent parallel reads: refactor gh_multi_read to use a pinned immutable tree and bounded blob fetches, retaining whole-batch validation and current output limits.
3. Council scheduler: add a bounded coordinator that dispatches independent read-only tasks, tracks leases/cursors, and preserves provenance. Keep provider execution behind explicit adapters.
4. Candidate integration: let approved implementer outputs enter the existing isolated candidate worker; do not grant the council direct GitHub write or merge authority.
5. Trusted PR conveyor: add PR creation/update only through a trusted workflow with PR-only permissions. Promotion remains disabled until main protection is independently verified.

Each phase is a separate reviewable PR with tests and evidence. Do not combine the architecture document with unrelated PR #307 changes.

## 10. Acceptance criteria

- Existing House and Mini-Agent contracts remain backward-compatible unless a versioned migration is documented.
- Duplicate messages/turns are idempotently rejected or replayed without duplicate execution.
- Each participant's context and capabilities are bounded and validated outside model text.
- Parallel reads return a single consistent snapshot or fail closed.
- Overlapping writes cannot race or overwrite one another.
- Untrusted content cannot grant capabilities, change allowlists, or trigger privileged actions.
- No secrets or MiM private memory enter provider context or shared House records.
- Participant absence, adapter failure, timeout, cancellation, and uncertainty are visible states.
- Synthesis preserves evidence and dissent; CI and trusted gates decide promotion.
- No auto-merge or main-write path is enabled while main protection is absent or unverified.

- **PR #400 — House test-runner admission mapping:** merged into `main` on 2026-12-23 at `e87268ed42f3cfc449633aec48dcd28ae1ddd2d9`. This is additive current-main capability evidence and is not attributed to the immutable PR #205 ancestor.


## 2026-12-23 Council reporting and base-readiness contract

Every substantive repository checkpoint must report all five canonical perspectives: Raven (architecture), Lumen (evidence/research), Vesper (delivery plan), Kiro (adversarial challenge), and NINO (synthesis/continuity). Each perspective reports its mission, method, cautions, acceptance criteria, status, and evidence references. The four specialist perspectives must each have an explicit 100-percent exit gate; NINO additionally recommends topic-specific primary sources and states why each source is relevant and what claim it can verify. Reports summarize findings and evidence, not private chain-of-thought.

At the beginning of each work cycle, publish the live target SHA, candidate head/base SHAs, parent dependencies, conflict/diff state, exact-head check state, protected-path review, and one of `blocked`, `already_on_target`, or `ready_for_retarget_review`. `ready_for_retarget_review` is not permission to retarget, merge, or deploy. A base update invalidates previous check evidence and requires a fresh exact-head CI run. Never merge on stale checks, `mergeable` alone, or incomplete evidence. See `docs/CLONE_THINKING_COUNCIL_VISUAL_DIRECTION.md` for image-reference constraints.

Research-source priority: official product/developer docs and API references; standards and RFCs; upstream source/release notes; security advisories and original research; reproducible independent benchmarks; community reports as secondary signals only. Record version/date, URL, exact claim supported, and limitations.


### Evidence-reconciled user report

`house/repo-work-council-report.js` is an additive, read-only projection over the existing checkpoint contract. It does not replace or mutate schema v1/v2 records and does not create a second evidence store.

- Produces one concise report row for Raven, Lumen, Vesper, Kiro, and NINO, preserving each role's conclusion, cited evidence, uncertainties, and response links.
- Separates a catalog label from a live-verified observation. A catalog item marked `verified` is still shown as `not_rechecked` until a trusted host adapter supplies a matching observation.
- Reconciles evidence ID, exact reference, claim, observation time, and (for source/test/workflow/runtime evidence) the checkpoint's exact `head_sha`. Workflow evidence also must match the recorded run ID and conclusion.
- Shows `verified_passed` separately from `verified_not_passed`; failure, skipped, queued, cancelled, or unknown conclusions are never upgraded to success.
- Reports evidence coverage per role, synthesis evidence, unresolved dissent, and explicitly requested workflow run IDs. Missing or stale evidence yields `evidence_incomplete`, not a positive completion/continuation claim.
- Schema v1 remains readable, but without a typed v2 catalog the report deliberately cannot label it evidence-backed.
- The report builder is pure and cannot authenticate GitHub. The host must independently fetch the referenced files/check runs for the exact SHA and only then pass observations. The host adapter's identity and integrity remain a separate trust boundary; never treat model-written observations as trusted verification.
- This is a report/decision aid, not a provider runtime, a claim that five independent models executed, or new repository-write authority. No private MiM memory or chat transcript belongs in the report.

The House runner registers the report regression suite. Tests cover exact-SHA matching, stale evidence, skipped workflows, missing required runs, inferred/unknown evidence, duplicate observations, and unresolved dissent.

### Read-only GitHub evidence collection

### Evidence collector and CLI contract

`house/repo-work-council-github-evidence.js` is the first concrete host-side adapter for the report projection. It performs only GET requests against the official GitHub REST API, using an injected `fetch` implementation and optional read-only token:

- Source and test file snapshots are fetched with the checkpoint's exact `head_sha` as the `ref`; the returned path and Git blob SHA are checked before creating an observation.
- Workflow evidence is fetched by the catalogued run ID. The adapter checks the returned run ID, repository full name, head SHA, run status, conclusion, attempt, event, and workflow path.
- Job records are paginated in bounded batches (up to 500). Duplicate/malformed jobs, changing totals, truncated pagination, missing required jobs, and any required job that is skipped or unsuccessful remain visible and cannot pass the workflow gate. Repeated references to the same file or workflow run are fetched once per collection to reduce API calls.
- Callers must explicitly name at least one required job per workflow run (for example, `house` and `Terminal Agent browser integration`). A workflow without a configured critical-job gate is collected but remains `verified_not_passed`; an empty list can never silently pass.
- Runtime, PR, issue, and external evidence are not silently inferred from file existence; they remain uncollected until a dedicated adapter exists.
- The collector never writes to GitHub, executes repository code, changes permissions, or reads secret values. A token, if needed for a private repository, is passed by the host and used only in the Authorization header; it is never returned or logged.
- For a private repository, use the minimum read-only GitHub App or fine-grained token permissions: **Contents: read** and **Actions: read**. Do not grant Contents write, Actions write, workflow, administration, or merge permissions to this collector.
- The report builder checks the normalized observation fields, but the host must still trust its HTTPS fetch implementation and protect its token. These API observations are not cryptographic attestations. GitHub artifact attestations are intended for release artifacts/provenance, not every frequently changing test record; they are a possible separate future gate for distributable APKs, not a substitute for exact-head CI checks.

The collector uses the GitHub REST "Get repository content", "Get workflow run", and "List workflow run jobs" endpoints. Its regression tests use mocked API responses and do not require network access or a token. The collector itself never writes to GitHub or executes repository code; workflow integration is delivered separately through reviewed PRs with exact-head CI and owner authorization.


### Running a live Council report

`house/repo-work-council-cli.js` provides a stdin/stdout entry point without changing workflow permissions. Supply one schema-v2 checkpoint JSON document on stdin. Set `GITHUB_TOKEN` only when the repository needs authenticated read access, and set `NINO_COUNCIL_REQUIRED_JOBS_JSON` to a JSON object mapping every workflow run ID to at least one required job name. The CLI emits JSON only; it never writes to GitHub or executes code from the checkpoint.

Example (run from the repository root):

```sh
NINO_COUNCIL_REQUIRED_JOBS_JSON='{"123456789":["house","Terminal Agent browser integration"]}' \
  node house/repo-work-council-cli.js < checkpoint.json
```

The token, when required, should be injected by the caller's secret manager rather than placed in the command text. Exit codes: `0` report evidence gate ready; `2` invalid input/configuration; `3` incomplete or unverified evidence; `4` blocked or owner-required checkpoint. A successful process exit means the checkpoint's existing decision is eligible under this report gate; it does not authorize merge, release, deployment, or any additional repository write.

## Council PR stack readiness

For evidence-backed PR ancestry and base-migration decisions, see [COUNCIL_STACK_READINESS.md](COUNCIL_STACK_READINESS.md). The stack evaluator is read-only, produces five deterministic role projections, and never retargets or merges a PR.
