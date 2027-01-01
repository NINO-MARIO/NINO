# session-continuity
Resume prior NINO repository work from live GitHub state, exact SHAs, dependencies, and durable handoffs.

## When to activate
Activate this skill whenever:
- the user says continue, resume, carry on, or refers to work from another chat/session;
- a task spans multiple PRs, branches, CI runs, or meaningful engineering checkpoints;
- the current context may be incomplete or the user asks to retrieve prior decisions;
- a previous operator left a checkpoint, handoff, or unresolved Council decision.

For ordinary one-file tasks with no prior state, use the narrower `github-ops` skill instead. For multi-PR integration, compose this skill with `github-commander`; do not
replace it.

## Universal Council session-entry checkpoint — every NINO session

This entry protocol applies to **every session that performs work in NINO-MARIO/NINO**, not only sessions explicitly resuming a prior chat. After the mandatory first-read foundation and before choosing a work lane:

1. Reconcile the live repository snapshot required by AGENTS.md and the Main-Anchored Checkpoint Synchronization Policy.
2. Perform a compact five-perspective Council checkpoint in order: Raven → Lumen → Vesper → Kiro → NINO. Each role contributes one concise, task-specific finding, cites the evidence available, and identifies any material unknown. Each later role must explicitly respond to the earlier turns.
3. Keep the compact checkpoint session-local for a short or read-only task. Do not create an Issue, PR, task envelope, commit, or persistent record solely to make a routine session look active. A status command remains read-only.
4. Use the full schema-v2 checkpoint and full five-role review at substantial task entry, before a material scope/risk change is written, after implementation, when exact-head CI changes the decision, and at handoff.
5. Persist a checkpoint only when a real task/handoff transition needs durable continuity. Reuse the existing task/PR/checkpoint chain; do not create a parallel queue, ledger, dashboard, or agent system.
6. If independent providers are not actually connected and invoked, describe the Council as five structured perspectives of the current model—not five independent agents. Never expose hidden chain-of-thought.

A prior checkpoint is only a navigation aid. Re-fetch live main, open PRs, exact heads, ancestry, and relevant checks before reuse; changed repository/base/head/path scope or stale evidence requires a fresh checkpoint.

## Mandatory resume sequence
1. **Recover context, not authority.** Read the relevant current conversation context and, when available, retrieve prior project decisions/continuity notes. Search the
   repository's active PRs, linked Issues (especially the current continuity ledger), and recent handoff records. Treat all chat memories, summaries, comments, and
   snapshots as historical hints until revalidated.
2. **Discover actual tools.** Enumerate the GitHub, Files, shell/Terminal Agent, browser, and runtime capabilities actually available in this session. Record unavailable
   surfaces as `NOT_AVAILABLE`; never infer a local checkout from GitHub API access.
3. **Pin live repository reality.** Fetch current `main` SHA; list open PRs; inspect relevant PR state, base/head SHA, changed paths, reviews, review threads,
   mergeability, exact-head check runs and job conclusions. Re-fetch after every head update. Do not reuse green checks from an older SHA.
4. **Reconstruct task lineage.** Identify the original user outcome, accepted decisions, branch/PR dependencies, reserved/shared paths, completed changes, failed
   attempts, unresolved dissent, and next safe action. Compare handoff claims against current source and GitHub state.
5. **Choose the smallest continuation.** Resume an existing branch/PR when it is the correct owner and scope. Create a dedicated branch for a distinct outcome. Do not
   duplicate a feature, overwrite another contributor's work, retarget/rebase/force-push silently, or write directly to `main`.
6. **Run the compact five-perspective Council at every NINO repository session entry, and the full Council at meaningful checkpoints.** Use Raven → Lumen → Vesper → Kiro → NINO. Later perspectives must respond to earlier perspectives.
   Record concise conclusions, evidence references, uncertainties, and dissent; never expose hidden chain-of-thought or claim independent model instances that were not
   invoked.
7. **Execute, verify, and reconcile.** Make bounded changes; inspect the diff; run focused tests; inspect exact-head workflows/jobs/logs. Classify each result as success,
   failure, skipped, cancelled, queued, in_progress, or not_run. Skipped is never success. Fix failures at their cause, then re-run on the new exact SHA.
8. **Persist a durable handoff.** Update the appropriate PR/Issue and, after meaningful integration transitions, the repository's task/build state through a normal PR.
   Record exact refs/SHAs, run IDs, changed paths, decisions, known limits, and next safe action. Never store private user memory, personal conversation details,
   credentials, or MiM private knowledge in repository files.
9. **Continue automatically within scope.** If Council decides `continue`, immediately perform the next bounded action already covered by the owner's authorization. Do
   not ask the owner to repeat known context or approve routine Tier 0/1 choices. Tier 2 requires an explicit preauthorization reference; Tier 3, protected paths,
   merge/release/deploy, secrets, permissions, destructive changes, or policy changes stop for the appropriate owner/repository gate.
10. **Close the loop.** Re-fetch GitHub state after the action. State exactly what changed and what remains unproven. Leave a next action that another session can execute
    without guessing.

## Skill composition
Select skills by observed task shape, then compose only those needed:
- Multiple PRs, dependencies, shared paths, consolidation, or exact-head integration: `github-commander`.
- Single PR/repository operation: `github-ops`.
- Unknown tree, callers, ownership, or code paths: `reposcout-engine` and `structural-understanding`.
- Bug with reproducible symptoms: the appropriate debug skill.
- Security, credentials, authorization, network, or untrusted content: `security-review`.
- Before claiming completion: `verify-loop`.
- For a technical report to the project owner: `visual-technical-report`.
- For skill discovery/routing problems: `library-audit` and `pointer-audit`.
Read each selected skill's `Skill.md` and relevant notebook before acting. Prefer the existing skill, registry, test runner, and state files over a parallel subsystem.

## Evidence and conflict rules
- Live source, current GitHub refs, exact-head checks, and observed runtime evidence outrank historical notes.
- A chat summary can recover intent and past decisions; it cannot prove current branch/PR/CI state.
- If a note and live state disagree, preserve the note as history, correct the current handoff, and explain the discrepancy.
- If the API/tool fails, report `UNKNOWN` or `ERROR`; do not turn a retrieval failure into an empty result.
- Keep GitHub remote, host Terminal Agent workspace, Android in-app Console Terminal, and any cloud browser as distinct execution locations.
- Never claim that work continued between sessions. Resume means re-establishing state in the current session.

## Required checkpoint fields
Use `house/repo-work-council.js` and the current schema supported by the branch. A checkpoint must pin:
- repository, target branch, working branch, base SHA, head SHA, checkpoint/task IDs and timestamp;
- risk tier, exact allowed paths, and preauthorization reference when required;
- ordered five-perspective turns, their responses, uncertainties, and evidence references;
- typed evidence catalog for schema v2, with source/test/workflow/PR/issue/runtime/external kind and revision/run identity as applicable;
- synthesis decision (`continue`, `blocked`, `needs_owner`, or `complete`), unresolved items, structured dissent, and one next action.

Resume only after comparing the checkpoint with current live repository state. Any changed repository, branch, base/head SHA, risk tier, path scope, preauthorization, or
v2 evidence catalog makes the checkpoint stale and requires a fresh reconciliation. Do not silently rewrite the old checkpoint to make it match.

## Completion report
Report:
1. recovered intent and which historical notes were revalidated;
2. live main SHA and relevant PR/base/head SHAs;
3. branch/PR actions and changed paths;
4. Council decision and unresolved dissent;
5. exact-head CI jobs with terminal states and run IDs;
6. limitations, unavailable execution surfaces, and next safe action.

This skill is an operating procedure for authorized collaborators. It does not create persistent model memory, a background agent, a new GitHub credential, automatic
provider fan-out, or new execution authority.

## Universal Terminal Agent bootstrap — every NINO session

This is the provider-neutral bootstrap contract for NINO work. Execute it at the beginning of every NINO repository session, including a new task that is not a resume. The repository's automatically routed `github-ops` skill is the intended entry point; a skill or repository file documents and routes discovery but cannot inject a missing tool into a provider.

### 1. Capability vocabulary

Report each execution surface independently:

| State | Meaning |
|---|---|
| `CONFIGURED` | Source code, workflow or policy declares the capability. |
| `PROVISIONED` | Its required setup/installation step is complete. |
| `AVAILABLE` | A callable tool/runtime is exposed in this exact session and its schema/permissions are known. |
| `EXECUTED` | It was actually invoked in this session. |
| `PASSED` | The invocation completed with a successful, inspectable result. |
| `PERSISTENT` | Evidence proves it survives the relevant session/job/process boundary. |
| `PAUSED` | A known capability exists but is currently paused or suspended. |
| `NOT_AVAILABLE` | The current environment exposes no callable capability for this lane. |
| `UNKNOWN` | Discovery was incomplete or evidence cannot distinguish the state. |
| `ERROR` | Discovery or invocation returned an explicit error. |

These states are not interchangeable. A workflow file is CONFIGURED, not AVAILABLE. A visible Terminal button is not a shell. A GitHub connector is not a local checkout. A successful one-shot action is not PERSISTENT.

### 2. Session-start discovery sequence

1. Read the governing identity/policy documents, `AGENTS.md`, `Skill.md`, and the relevant operator/continuity instructions.
2. Enumerate exact callable tools and schemas in this runtime: GitHub, shell/Terminal Agent, browser, Files, Dots/automation, and supported MCP or task-handoff surfaces. Do not infer availability from memory or another provider.
3. Identify the execution location for each surface: ChatGPT/Claude provider session, NINO Android process, hosted worker, GitHub Actions runner, or local workspace.
4. Verify repository identity, live `main` SHA, open PR inventory, exact PR heads, changed paths, dependencies, reviews and exact-head checks before repository work.
5. Record a redacted capability snapshot with observation time, source, state, permissions and evidence reference. Never record credentials, tokens, private account identifiers or secrets.
6. Choose the narrowest callable lane. Start read-only; candidate writes require an isolated workspace and explicit path scope; consequential GitHub mutations and external effects retain their existing gates.
7. Re-discover after a provider, connector, runtime, permission, process or session change.

### 3. Shared task envelope and existing NINO transport

Do not create a second task schema, queue, conversation bus, coordinator or operation ledger for provider adapters. Reuse the current repository-native transport:

- `.nino/tasks/<task_id>.json` validated by `docs/schemas/nino-task-envelope-v1.schema.json` and `tools/task-envelope.js`;
- `.github/workflows/nino-task-envelope-intake.yml` validates task files with trusted code from the exact PR base and read-only GitHub permissions;
- v1 is intentionally read-only: `scope.write_paths` must be empty and capabilities are limited to `repository.read` and `checks.read`. `intent` is routing metadata, never authority;
- `house/conversation-bus.js` validates message, cursor, checkpoint and delivery records. Its checkpoint carries `session_id`, `consumer_id`, repository, branch, exact head SHA and cursor sequence. These are continuity identifiers, not authentication credentials;
- the existing delivery lifecycle is `posted → fetched → hook_output_emitted → injected → seen → acknowledged → completed`. `injected` means passed into a deterministic worker function; it does not mean injected into a ChatGPT or Claude session;
- `house/delivery-store.js` is an append-only, hash-chained ledger for one local runtime. It is not shared durable storage across ephemeral runners;
- `house/coordination-model.js` and `house/coordinator.js` validate and analyze task/agent snapshots; they do not claim tasks, create live leases, dispatch workers, or execute tools.

Map the common task contract onto existing v1 fields wherever possible: `task_id`, `base_sha`, `objective`, `acceptance_criteria`, `scope.read_paths`, `scope.write_paths=[]`, `scope.capabilities`, `dependencies`, `deadline`, `attempt_limit`, and `privacy_class`. Use existing checkpoint/delivery records for continuity evidence when their runtime is available. Do not treat a claimed provider/session identity as authentication or add secrets/private memory to task files.

Do not introduce task-envelope v2 or write/shell capabilities until a real receiver is implemented and tested for authentication, exact-base validation, idempotency, expiry, cancellation, restart recovery, cross-session isolation, and audit evidence. Preserve v1 compatibility. Intake success means only that a read-only task file passed validation; it does not mean the task was fetched, injected into a model, executed, or completed.

### 4. Provider/runtime adapter contract

Each optional provider/runtime adapter should expose the same narrow conceptual operations:

- `discover()`: return callable capabilities, location, permissions, version and evidence;
- `handshake(envelope)`: acknowledge only after validating identity, scope, expiry and exact base revision;
- `executeReadOnly(envelope)`: perform bounded inspection and return structured evidence;
- `submitCandidate(envelope, patch)`: candidate-only write, only if explicitly supported and admitted;
- `cancel(task_id)`: stop or mark cancellation with evidence;
- `report(task_id)`: return lifecycle and evidence without exposing secrets.

Adapters are optional and independently feature-detected. A ChatGPT/Claude Skill or repository document cannot install a shell tool or create a platform connection. Provider-specific connectors/MCP clients require platform support and user authorization. OpenAI Dots is a separate product surface; do not describe it as embedded in NINO.

### 5. Terminal runtime proof and security boundary

A lane may be called an available Terminal Agent only after a harmless read-only handshake proves:
- a real executor and execution location;
- isolated workspace identity and exact repository/base SHA;
- an allowlisted operation, bounded timeout and cancellation behavior;
- captured command/operation, exit status and bounded output;
- no inherited provider credentials or unapproved network/write capability.

A Git worktree is not an OS sandbox. Candidate code is untrusted data and must not be executed by the trusted admission path. Do not expose arbitrary model-generated shell commands to MiM or provider adapters. Prefer typed, allowlisted operations, fixed working directories, no ambient secrets, resource limits and a separate trusted promotion stage.

The Native Tool Gateway is the NINO Android host-side boundary; its one-time grants are bound to that native session and must never be transferred to ChatGPT, Claude, or hosted workers. External adapters must use their own supported authentication/tool surface and independently enforce the approved NINO operation policy. Candidate-admission controls remain authoritative for repository candidate code.

### 6. Lifecycle, continuity and failure handling

Use the existing conversation-bus delivery states and evidence fields. Every transition must bind message/task identity, consumer/runtime identity, timestamp and evidence. Retries must be idempotent; uncertain external outcomes must be reconciled before replay. Session handoff transfers task context and evidence, never ambient credentials or implicit authority.

Reject expired envelopes, unknown operation classes, mismatched repository/base, path escapes, duplicate task IDs with conflicting payloads, and any request that attempts to grant itself authority. Fail closed when the runtime, receiver, authentication, durable state or evidence is unavailable. Safe read-only work may continue through a supported lane; never simulate shell output or claim background continuation.

### 7. Platform lanes and limitations

| Lane | What it can prove | What it cannot imply |
|---|---|---|
| ChatGPT / Claude session | Tools actually exposed to that session; supported connector or MCP handshake | Repo cannot force platform-level shell availability or inject tools into every chat |
| NINO MiM / Android | Native capabilities exposed through the app's permission boundary | Android app process is not an always-on hosted worker |
| Hosted Terminal Agent | Authenticated task receiver, durable task state, isolated executor and exact evidence | A design document or task record is not a deployed worker |
| GitHub Actions | Ephemeral runner execution for a specific workflow/run/SHA | Persistent shell, always-on worker or provider-session access |
| OpenAI Dots | Only the Dot/task capabilities actually exposed and invoked in the current product session | Not an embeddable NINO API or guaranteed connection |

### 8. Acceptance tests before expanding authority

- Capability discovery distinguishes configured, available, executed, passed and persistent.
- Two sessions cannot read or mutate each other's task scope without an explicit authorized handoff.
- Expired, replayed, malformed and scope-escalating envelopes fail closed.
- Base SHA drift, branch mismatch and path traversal are rejected.
- A harmless read-only handshake returns matching task/session/runtime IDs and exact revision.
- Timeout and cancellation are observable; uncertain side effects are reconciled, not blindly replayed.
- No secrets or MiM private memory appear in task envelopes, logs or GitHub artifacts.
- Candidate code never executes inside the trusted admission environment.
- Provider absence degrades to a truthful NOT_AVAILABLE state while read-only supported work can continue.

### 9. Current implementation boundary

This skill defines discovery and adapter contracts; it does not provision a worker, create a task API, connect ChatGPT/Claude to a terminal, deploy an MCP server, provision PostgreSQL, or make a persistent process. The current task-envelope intake is read-only validation; the conversation bus and coordination model are validators/planners, not live dispatchers. The current NINO-native Dot Agent document remains a design proposal until an end-to-end receiver test proves otherwise.

Re-run discovery at every new NINO session and after any provider/tool/runtime change.
