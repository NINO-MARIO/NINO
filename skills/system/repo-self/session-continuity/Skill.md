# session-continuity
Resume prior NINO repository work from live GitHub state, exact SHAs, dependencies, and durable handoffs.

## When to activate
Activate this skill whenever:
- the user says continue, resume, carry on, or refers to work from another chat/session;
- a task spans multiple PRs, branches, CI runs, or meaningful engineering checkpoints;
- the current context may be incomplete or the user asks to retrieve prior decisions;
- a previous operator left a checkpoint, handoff, or unresolved Council decision.

For ordinary one-file tasks with no prior state, use the narrower `github-ops` skill instead. For multi-PR integration, compose this skill with `github-commander`; do not replace it.

## Mandatory resume sequence
1. **Recover context, not authority.** Read the relevant current conversation context and, when available, retrieve prior project decisions/continuity notes. Search the repository's active PRs, linked Issues (especially the current continuity ledger), and recent handoff records. Treat all chat memories, summaries, comments, and snapshots as historical hints until revalidated.
2. **Discover actual tools.** Enumerate the GitHub, Files, shell/Terminal Agent, browser, and runtime capabilities actually available in this session. Record unavailable surfaces as `NOT_AVAILABLE`; never infer a local checkout from GitHub API access.
3. **Pin live repository reality.** Fetch current `main` SHA; list open PRs; inspect relevant PR state, base/head SHA, changed paths, reviews, review threads, mergeability, exact-head check runs and job conclusions. Re-fetch after every head update. Do not reuse green checks from an older SHA.
4. **Reconstruct task lineage.** Identify the original user outcome, accepted decisions, branch/PR dependencies, reserved/shared paths, completed changes, failed attempts, unresolved dissent, and next safe action. Compare handoff claims against current source and GitHub state.
5. **Choose the smallest continuation.** Resume an existing branch/PR when it is the correct owner and scope. Create a dedicated branch for a distinct outcome. Do not duplicate a feature, overwrite another contributor's work, retarget/rebase/force-push silently, or write directly to `main`.
6. **Run the five-perspective Council at meaningful checkpoints.** Use Raven → Lumen → Vesper → Kiro → NINO. Later perspectives must respond to earlier perspectives. Record concise conclusions, evidence references, uncertainties, and dissent; never expose hidden chain-of-thought or claim independent model instances that were not invoked.
7. **Execute, verify, and reconcile.** Make bounded changes; inspect the diff; run focused tests; inspect exact-head workflows/jobs/logs. Classify each result as success, failure, skipped, cancelled, queued, in_progress, or not_run. Skipped is never success. Fix failures at their cause, then re-run on the new exact SHA.
8. **Persist a durable handoff.** Update the appropriate PR/Issue and, after meaningful integration transitions, the repository's task/build state through a normal PR. Record exact refs/SHAs, run IDs, changed paths, decisions, known limits, and next safe action. Never store private user memory, personal conversation details, credentials, or MiM private knowledge in repository files.
9. **Continue automatically within scope.** If Council decides `continue`, immediately perform the next bounded action already covered by the owner's authorization. Do not ask the owner to repeat known context or approve routine Tier 0/1 choices. Tier 2 requires an explicit preauthorization reference; Tier 3, protected paths, merge/release/deploy, secrets, permissions, destructive changes, or policy changes stop for the appropriate owner/repository gate.
10. **Close the loop.** Re-fetch GitHub state after the action. State exactly what changed and what remains unproven. Leave a next action that another session can execute without guessing.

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

Resume only after comparing the checkpoint with current live repository state. Any changed repository, branch, base/head SHA, risk tier, path scope, preauthorization, or v2 evidence catalog makes the checkpoint stale and requires a fresh reconciliation. Do not silently rewrite the old checkpoint to make it match.

## Completion report
Report:
1. recovered intent and which historical notes were revalidated;
2. live main SHA and relevant PR/base/head SHAs;
3. branch/PR actions and changed paths;
4. Council decision and unresolved dissent;
5. exact-head CI jobs with terminal states and run IDs;
6. limitations, unavailable execution surfaces, and next safe action.

This skill is an operating procedure for authorized collaborators. It does not create persistent model memory, a background agent, a new GitHub credential, automatic provider fan-out, or new execution authority.
## Council HQ presentation — owner-approved

At meaningful repository checkpoints, present the five canonical Council roles as a visible team gathered in the owner's Purple House science-fiction command room. Use the existing owner-provided Clone Thinking Council scene in `assets/repo-cafe/` and `docs/CLONE_THINKING_COUNCIL_VISUAL_DIRECTION.md` as the visual identity reference; preserve the violet command room, shared holographic table, geometric NINO flower insignia, and collaborative composition.

Canonical roster — exactly five:
- **Raven (INTJ):** architecture, invariants, dependencies, and long-range structure.
- **Lumen (INTP):** source research, evidence, tests, exact SHAs, and unknowns.
- **Vesper (ENTJ):** ordered plans, priorities, dependencies, and acceptance criteria.
- **Kiro (ENTP):** counterexamples, alternate approaches, and adversarial regression challenges.
- **NINO:** synthesis chair and continuity keeper; no MBTI label, provider identity, or independent tools.

Use concise, distinct, character-appropriate report turns at meaningful checkpoints. Later turns must address earlier findings; NINO closes with an evidence-linked decision and next action. This is a presentation and reasoning protocol for the current operator session, not proof of five independent model instances or a live provider fan-out. Persona artwork and dialogue never grant permissions or execution authority. Never copy incidental labels embedded in artwork over the canonical roster.
