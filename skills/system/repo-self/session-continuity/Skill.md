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
6. **Run the five-perspective Council at meaningful checkpoints.** Use Raven → Lumen → Vesper → Kiro → NINO. Later perspectives must respond to earlier perspectives.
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

For every NINO-related session, execute the capability bootstrap before selecting an execution lane. This is discovery and verification, not a promise that every provider can be granted a terminal.

1. **Enumerate the current session surfaces:** list callable tools and inspect schemas for GitHub, shell/Terminal Agent, browser, Files, Dots/automation, and any supported MCP or task handoff. Record exact tool/action names and observed permissions; do not infer from prior sessions.
2. **Classify each capability separately:** `CONFIGURED` (declared in source), `PROVISIONED` (setup completed), `AVAILABLE` (callable now), `EXECUTED` (actually invoked), `PASSED` (successful result), `PERSISTENT` (survives the session/job boundary). Also record `PAUSED`, `NOT_AVAILABLE`, `UNKNOWN`, or `ERROR` where appropriate. Never collapse these states.
3. **Identify the execution location:** ChatGPT/Claude provider session, NINO Android app, hosted worker, GitHub Actions runner, or local workspace. GitHub API access, a Terminal UI, a workflow definition, and a worktree are not proof of an interactive shell runtime.
4. **Bind identity and authority:** use a session-local identity and a unique task ID; attach repository, exact base SHA, permitted paths, operation classes, expiry, cancellation, and evidence requirements. A session identity is not a credential. Never copy provider credentials or secrets between lanes.
5. **Use the narrowest adapter:** call only an adapter that is actually callable and documented for this environment. Start read-only. Candidate writes require an isolated workspace and explicit path scope; consequential GitHub mutations and external effects retain their existing gates.
6. **Verify the handshake:** a configured adapter is not connected. Require a real read-only request and response with matching task ID, session/runtime identity, and exact repository revision before marking the lane available. For terminal execution, require captured command, working directory, exit status, bounded output, timeout/cancellation evidence, and workspace identity.
7. **Fail closed and continue safely:** if no terminal runtime is callable, use available read-only GitHub operations or report the exact blocker. Do not simulate shell output, claim background continuation, or weaken checks to make a lane appear available.
8. **Persist only operational continuity:** record capability state, source, observation time, task/checkpoint ID, and evidence reference in the approved project ledger. Never write private user memory, provider tokens, or conversation secrets to GitHub.

The canonical protocol and rollout contract are in `house/CAPABILITIES.md` under **Universal Terminal Agent bootstrap**. Reuse `.nino/tasks` v1, `house/conversation-bus.js`, and existing coordination/delivery contracts; do not create a parallel task queue or claim live dispatch from a read-only intake check. Re-run discovery at every new session and after any provider/tool/runtime change.
