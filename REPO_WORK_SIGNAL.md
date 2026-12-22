# Repository Work Signal

> Persistent session-activation marker for the repository operator. This file tells the next session which operating system to use; it is not itself a live status database.

- **Mode:** `repo-work-council-v1`
- **Status:** `ACTIVE`
- **Repository:** `NINO-MARIO/NINO`
- **Checkpoint contract:** `house/repo-work-council.js`
- **Durable work ledger:** GitHub Issue #166
- **Live snapshot workflow:** `.github/workflows/repo-work-signal.yml`

## Mandatory startup

At the beginning of every NINO repository session:

1. Read this file, `NOW.md`, and `docs/NINO_OPERATOR_START_HERE.md`.
2. Fetch the live `main` SHA, all open PRs, relevant open Issues, exact PR head/base SHAs, check-runs, and latest workflow runs. Do not use an old chat summary as current evidence.
3. Open the latest **Repository Work Signal** workflow run and its `repo-work-signal.json` artifact when available. Check its `generated_at` and `repository.main_sha`; if missing or stale, query GitHub directly.
4. Audit related closed PRs/Issues when they appear to be prerequisites or blockers. A closed item is not proof that its intended capability shipped; verify the successor in current `main`.
5. Run the five-character Council at each meaningful pause point: Raven → Lumen → Vesper → Kiro → NINO. Later turns respond to earlier turns, and NINO reconciles dissent and selects the next action.
6. When NINO decides `continue`, immediately perform the next bounded action in the same active session. Do not stop at a progress report or ask the owner to choose routine implementation details already covered by the authorized task scope.
7. Record a structured, evidence-linked checkpoint in Issue #166. Re-fetch live state before resuming any saved checkpoint.

## Event-driven freshness

The Repository Work Signal workflow is a **read-only status monitor**:

- Refreshes on pull-request and issue lifecycle events.
- Refreshes after the selected CI/admission workflows complete.
- Refreshes on pushes to `main`.
- Runs a 15-minute scheduled fallback and supports manual dispatch.
- Publishes a short-lived `repo-work-signal.json` artifact and a workflow summary.

This is near-real-time event-driven visibility, not a hard real-time service guarantee. GitHub may delay scheduled runs. The artifact is a snapshot, not authority: before any repository write, merge, or promotion, fetch the current refs and check-runs again.

## Operating boundaries

- The five perspectives are performed sequentially by the current ChatGPT model; they are not five independent provider sessions.
- ChatGPT does not continue coding in the background after a chat turn/session ends. The workflow above monitors repository state; it is not an always-on AI worker.
- Never execute candidate-controlled code in the read-only signal workflow. It uses only read permissions and does not write repository files, issues, PRs, or branches.
- Do not enable auto-merge, change branch rules, add write-capable credentials, release, or deploy through this signal system.
- Tier 3 and protected-path actions still require the scoped owner authorization defined by the repository policy.
- `NOW.md` remains a generated navigation snapshot. Do not hand-edit it or mistake it for live GitHub state.

## Candidate delivery path

For a bounded implementation, create or update `candidate/<task-id>` from the exact current `main` SHA. A push to that namespace triggers **Terminal Agent Candidate Admission**; the trusted metadata workflow then regenerates allowlisted metadata and emits exact-SHA admission evidence. Only after that evidence is accepted should the operator open a normal PR. Candidate Admission does not create a PR or merge it, and the PR still needs its own exact-head checks.
