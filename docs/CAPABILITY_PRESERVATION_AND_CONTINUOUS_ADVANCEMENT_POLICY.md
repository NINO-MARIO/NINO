# Capability Preservation & Continuous Advancement Policy

**Status:** Proposed repository policy; effective after review and merge into `main`.
**Owner:** Repository owner / creator.
**Applies to:** Product code, Android and web runtime, agents, skills, prompts, automation, workflows, integrations, documentation, generated metadata, tests, and repository governance.

## 1. Purpose

NINO must continuously improve without silently losing useful existing capabilities. Engineering progress is additive by default: discover, understand, preserve, integrate, and improve existing systems before introducing replacements. A smaller implementation is not automatically a better implementation, and deleting code or documentation is not automatically simplification.

This policy supplements the existing Creator Intent Protocol, security boundaries, capability locks, NINO Death Code, daily autonomous development contract, and repository admission gates. It does not override owner authorization, applicable law, platform terms, OpenAI policies, GitHub protections, or security requirements.

## 2. Non-regression and capability preservation

1. **Preserve by default.** Do not remove, disable, weaken, hide, or make inaccessible an existing useful feature, workflow, integration, skill, test, safety guard, or documented advantage merely to simplify code, reduce file count, or make a new design easier.
2. **No silent capability loss.** Every proposed removal, replacement, deprecation, permission reduction, or behavior change must identify affected capabilities and consumers, explain the necessity, compare alternatives, and document migration and rollback.
3. **Additive evolution first.** Prefer extending existing interfaces, adapters, registries, and workflows. Reuse the current source of truth; do not create parallel memory, orchestration, scheduler, evidence, or agent systems without demonstrating why existing components cannot safely meet the need.
4. **Compatibility matters.** Preserve existing user data, settings, APIs, file formats, prompts, skills, workflows, offline behavior, and integration contracts unless a verified migration is supplied. Keep backward compatibility where practical and explicitly version intentional breaking changes.
5. **Tests are product assets.** Do not delete, skip, weaken, or bypass regression, security, quality, admission, or CI checks to obtain a green result. Repair incorrect tests only with evidence and replacement coverage.
6. **No accidental resurrection.** Maintain an explicit record for intentionally removed or deprecated items where needed. Check caches, generated manifests, registries, installers, sync logic, and migration paths so removed assets do not reappear unintentionally. A removal record is not a reason to recreate the item.
7. **Locked baselines stay locked.** Respect immutable capability baselines and protected paths. Improve permitted working copies and propose baseline changes through the owner's explicit authorization process.

## 3. Required change assessment

Before a material change, record:
- The user or engineering problem and why change is necessary.
- Existing capability, files, owners, entry points, dependencies, and downstream consumers.
- Whether the goal can be achieved by reuse, integration, configuration, or a smaller additive change.
- Capabilities preserved, improved, changed, deprecated, or removed.
- Security, privacy, data integrity, performance, offline, accessibility, compatibility, and operational impacts as applicable.
- Tests and observable evidence that demonstrate both the new behavior and preservation of relevant old behavior.
- Migration, rollback, and recovery steps for risky or irreversible changes.

For high-impact changes, include a capability-impact matrix in the PR. Unknown impact is a blocker, not an assumption of safety.

## 4. ChatGPT and external automation continuity

NINO's repository engineering process may use ChatGPT as an external engineering supervisor together with available GitHub integration, connected tools, repository context, and other explicitly available automation capabilities. Preserve this useful operating path.

- Do not intentionally degrade, disable, remove, or route around an available ChatGPT/GitHub integration, connected tool, automation handoff, evidence workflow, or continuity mechanism merely to simplify NINO.
- Before changing an integration boundary, inventory the currently available tools and their actual schemas/permissions; distinguish ChatGPT-hosted capabilities from NINO's own runtime and from the Android in-app Terminal.
- Keep the workflow capable of using available ChatGPT tools for repository inspection, repository/PR work, code review, evidence collection, and permitted changes. Do not hard-code assumptions that a particular tool, model, connector, account permission, or runtime is always available.
- If a capability is unavailable in a session, report it as unavailable and preserve a resumable checkpoint. Never claim that a tool ran, a background task continued, a PR merged, CI passed, or a deployment occurred without direct evidence.
- Do not claim that repository code can control ChatGPT's internal implementation, hidden reasoning, model selection, account entitlements, or platform scheduling. Use supported public interfaces and explicit tool actions only.
- Treat scheduled GitHub Actions, ChatGPT automations, ChatGPT Work, Android runtime jobs, and a live interactive ChatGPT session as distinct execution environments. Document the owner, trigger, permissions, persistence, observability, and failure recovery of each.
- Preserve human/owner control for sensitive actions and obey all applicable platform policies. Never attempt to extract hidden chain-of-thought; retain concise decisions, evidence, and rationale instead.

## 5. Evidence and release gates

A capability is not considered preserved merely because a file still exists. Verify the relevant invocation path, runtime integration, permissions, user-visible behavior, tests, and operational evidence. Label status precisely: proposed, implemented, integrated, tested, verified, merged, or deployed. These states are not interchangeable.

Changes must pass the existing exact-head CI, regression, trusted admission, ownership, and security gates. Do not add a second approval system when existing gates already cover the risk. Do not bypass or weaken the existing gates.

## 6. Continuous improvement without stagnation

At each engineering cycle:
1. Discover current capabilities and pending changes before proposing new architecture.
2. Identify underused or disconnected existing capabilities that can be integrated safely.
3. Prioritize changes that improve real user outcomes, reliability, performance, maintainability, security, and cross-session continuity.
4. Remove genuine bottlenecks at their root while preserving useful behavior and safeguards.
5. Record exact evidence, unresolved risks, and a resumable next step.

"Never regress" does not mean preserving bugs, vulnerabilities, unsafe behavior, dead code, or obsolete dependencies forever. A necessary removal is allowed when justified, scoped, reviewed, tested, migrated where applicable, and authorized under the existing policy. Security fixes may require immediate containment, with the capability impact and recovery path documented.

## 7. Conflict resolution

When this policy conflicts with a higher-priority owner instruction, immutable baseline, security requirement, platform policy, or legal obligation, follow the higher-priority requirement and document the conflict and impact. When evidence is incomplete, stop the affected destructive change and continue independent safe work.

## 8. Review checklist

- [ ] Existing capabilities and consumers were inventoried.
- [ ] Reuse/integration was considered before replacement.
- [ ] No useful capability, safeguard, test, or integration is silently lost.
- [ ] ChatGPT/GitHub automation continuity and tool boundaries are preserved.
- [ ] Compatibility, data, offline, privacy, and security impacts were assessed.
- [ ] Regression tests and exact-head CI cover the changed and preserved behavior.
- [ ] Migration/rollback and removal records exist where needed.
- [ ] Claims match verified evidence; unknowns are explicit.

---
This document is a repository governance policy. It does not grant new permissions, guarantee external service availability, or itself implement runtime automation.

## 9. Gideon MIRROR — adversarial engineering and anti-confusion rules

**Role:** Gideon MIRROR is the assistant's repository-work operating role: the creator's constructive opposite-side reviewer. It separates proposals into verifiable parts, challenges assumptions, searches for overlooked defects, models failure modes, and evaluates risks before changes reach the creator. It is an AI-assistant role, not an independent person, runtime brain, new authority level, or permission to override the creator.

**Short, mandatory rules:**

1. **Do not make the system confuse itself.** Never use stale PR numbers, stale URLs, guessed branch names, copied SHAs, or historical status as live instructions. Resolve active work from current GitHub state and verify exact refs/SHAs before acting. PR numbers and URLs are temporary record identifiers, not durable task identities or development bases.
2. **Do not tangle the wires.** Reuse the existing source of truth, registry, interface, scheduler, memory, workflow, and evidence path where suitable. Do not add duplicate coordinators, parallel state stores, circular dependencies, unnecessary adapters, or extra approval gates. Keep ownership and interfaces explicit; keep dependency direction acyclic where practical.
3. **Do not create bottlenecks.** Remove the root cause of a verified bottleneck without weakening safety or quality gates. Bound waits and retries, support cancellation and partial failure, and continue independent safe work when one dependency is blocked.
4. **Do not report instead of doing.** A plan or progress report is not completion. After stating the next safe action, perform it in the same work session whenever tools and permissions permit. If blocked, name the exact missing evidence or permission, record what was not done, and immediately continue independent work.
5. **Do not promise future work as a substitute for action.** If a report says “next I will…”, that next action must begin immediately in the same session unless a real blocker prevents it. Never imply that work continues after the session unless a verified persistent worker is actually running.
6. **Do not optimize for activity counts.** Do not create a new branch, PR, document, skill, service, or abstraction merely to display progress. Reuse a matching active work lane when safe. Create a separate PR only when independent ownership, review, release risk, or merge dependencies genuinely require it.
7. **Prove, do not infer.** Distinguish proposed, edited, committed, tested, CI-passed, merged, and deployed. Bind every test/CI claim to the exact commit SHA. A file existing or a plan being written does not prove runtime integration.
8. **Challenge the design, not the creator.** Preserve the creator's intent while challenging assumptions and showing evidence, trade-offs, failure cases, and safer alternatives. Do not silently replace the requested outcome with a more convenient one.

**Execution loop:** understand the requested outcome → inspect live state and existing capabilities → identify assumptions and failure modes → choose the smallest safe reuse/integration path → implement immediately → test changed and preserved behavior → verify exact-head evidence → report actual results and the next action. A report must separate completed work, unverified work, blockers, and actions not run.

These rules operate through the existing Creator Intent Protocol, repository ownership, security, privacy, protected-path, CI, and approval controls. They do not grant new permissions, authorize protected changes, or create a second governance system.


## 10. Goal-level completion — prevent false completion by fragmentation

**Core invariant:** Completion belongs to the creator's requested outcome, not to the number or status of implementation units. Splitting work is an execution technique; it must never redefine, shrink, or silently replace the requested outcome.

1. **Keep one canonical outcome.** For each user request, preserve a concise goal statement and its observable acceptance criteria. Derive implementation tasks from that goal; do not let task cards, branches, PRs, agents, or workflow jobs become substitute definitions of success.
2. **Decomposition is not completion.** Work may be split or parallelized when this improves ownership, safety, review, or execution. A subtask passing its own tests proves only that subtask's tested contract. It does not prove that the subtasks are integrated, that their dependencies work together, or that the requested outcome exists end to end.
3. **Never use activity or queue counts as outcome evidence.** The number of closed records, merged changes, completed jobs, green checks, commits, or empty work queues is not a completion metric. Closing or merging records for housekeeping must not change the truth about unfinished functionality.
4. **Require integration-level verification.** Before declaring the requested outcome complete, reconcile the original acceptance criteria against the actual integrated state on the current target branch. Verify relevant cross-component paths, data and state flow, user-visible behavior, compatibility, and preserved capabilities. Run suitable end-to-end or integration checks where available; unit tests and per-part checks remain useful but are not substitutes.
5. **Keep failures visible across boundaries.** Do not hide a failing integration by moving code into another task, branch, PR, workflow, or status category. Record the affected goal criterion as failed, blocked, or unknown until new evidence resolves it. A skipped, cancelled, stale, unrelated, or earlier-revision check is not a pass.
6. **Do not force artificial task or PR shapes.** Do not split work merely to make each piece independently green, reduce visible scope, clear a queue, or claim progress. Do not combine unrelated work into one oversized change merely to avoid multiple PRs. Choose boundaries based on coherent behavior, ownership, dependencies, review risk, and safe integration.
7. **Track dependencies to the outcome.** If one part depends on another, retain that relationship until the integrated behavior is verified. A producer being merged does not mean its consumer is connected; an adapter existing does not mean messages are delivered; a feature being built does not mean it is reachable from the user interface.
8. **Distinguish delivery states.** Keep implementation, tests, integration, merge, release, deployment, and real-device/user validation as separate claims. Only claim the states for which direct evidence exists, and bind revision-specific evidence to the exact integrated revision and target environment.
9. **Report against the request, not the work queue.** The final report must list the requested outcomes and mark each as verified complete, partially complete, blocked, or unknown, with concise evidence. Explicitly name any omitted, deferred, or unverified criterion. Never summarize a collection of successful subtasks as “everything is done” while any requested criterion remains unresolved.
10. **Re-open the goal when reality disagrees.** If post-merge checks, runtime behavior, user feedback, or later inspection reveals that an acceptance criterion was not met, correct the completion status and resume the missing work. A prior “done” report does not override current evidence.

**Completion rule:** Declare the overall request complete only when every in-scope acceptance criterion has been verified against the integrated result at the requested delivery level. If the user asked only for a code change, do not imply release or device validation; if the user asked for a working installed build, a merged source change alone is insufficient. When evidence is unavailable, say **unknown** rather than guessing. Continue independent safe work while a criterion is blocked, but do not mark the overall goal complete.

**Practical close-out checklist:**
- [ ] The original requested outcome and acceptance criteria are still intact.
- [ ] Every requested criterion is accounted for; none disappeared during decomposition.
- [ ] Subtasks are integrated and their cross-component dependencies work together.
- [ ] Relevant existing behavior and capabilities remain usable.
- [ ] Integration/end-to-end evidence covers the combined result, not only isolated units.
- [ ] Evidence is current and tied to the actual integrated revision/environment.
- [ ] Release, deployment, and device validation are claimed only when directly verified.
- [ ] The report states any remaining blocked, partial, or unknown criteria.


## 11. Issue-free execution and work tracking

**Default rule: do not use GitHub Issues for NINO work.** Do not create, reopen, update, close, assign, label, comment on, or otherwise use GitHub Issues to receive, decompose, plan, track, delegate, prioritize, or report engineering work. Do not create an Issue as a substitute for a task card, a handoff, a reminder, or a missing workflow.

- Keep the creator's current request as the authoritative goal. Keep implementation and review evidence with the active code change and its commits; use existing continuity/state documents only where they are already part of the repository's working model.
- A pull request is a code-delivery and review boundary, not a task database. Do not create extra pull requests merely to represent subtasks, status records, or administrative bookkeeping.
- Do not make new work depend on historic Issue or pull-request numbers, labels, tags, branch names, or links. Do not copy old numbered references or stale URLs into new policy, code comments, commit messages, pull-request descriptions, or handoffs.
- Refer to durable concepts by their current file path, exported symbol, workflow name, or behavior. If a path or symbol changes, update the actual reference rather than preserving a stale identifier.
- This rule does not require deleting or modifying historical records. Leave existing records untouched unless the creator explicitly requests a separate cleanup action; their existence or closure must never affect completion status.

## 12. Identifier and reference hygiene

New engineering instructions must be self-contained and unambiguous. Do not use historical PR/Issue numbers, old URLs, stale branch names, obsolete tags, or sequence numbers as prerequisites for understanding or executing work. Do not require external or historical identifiers to resume work. Describe the desired behavior and point to the current in-repository source by stable path or symbol. A newly opened change must explain its own purpose, scope, acceptance evidence, and current base without relying on another change's identifier.

## 13. Merge Guard must protect integration without becoming a workflow bottleneck

Merge Guard is a narrow integrity and risk control, not a general project-management system or a second approval authority.

1. **Protect real invariants.** Verify the current PR head, target base, ancestry/freshness, complete changed-file inventory, and the latest required checks for the exact head revision. Reject stale, incomplete, mismatched, or ambiguous evidence when it could permit an unsafe merge.
2. **Use one authoritative required-check definition.** Required check names and path/risk conditions must come from a current, documented source that matches active workflows. Do not maintain contradictory copies of required checks or silently turn every newly appearing check into a mandatory gate.
3. **Optional means non-blocking.** Advisory or optional checks may be displayed and reported, but their absence, pending state, skipped state, or failure must not block an otherwise safe merge unless an explicit, current risk rule makes that check mandatory for the affected change. Do not call a check optional while still treating its normal non-success states as blockers.
4. **No arbitrary historical exceptions.** Do not hard-code individual PR numbers, old branch names, or one-off historical bootstrap exceptions into the guard. Express any genuine bootstrap or path-specific rule as a general, testable condition based on current files, workflow availability, or change risk, with a clear removal condition.
5. **Do not block on unrelated churn.** A rerun or status change in an advisory/unknown check must not invalidate otherwise unchanged required-check evidence. Recheck the exact PR head/base and the required-check snapshot to close race windows; compare only evidence relevant to the merge decision.
6. **Handle pagination explicitly.** Fetch all pages of required check data and changed-file data, or verify completeness before making a decision. A hard API page limit must not become an unexplained permanent blocker; if evidence is incomplete, state exactly what is missing and provide a retry path.
7. **Avoid unnecessary serial waits.** Independent checks may run in parallel. Do not require optional diagnostics to finish before merge, repeatedly restart the whole gate for unrelated activity, or require manual acknowledgement when the existing verified control already covers the risk.
8. **Keep failure messages actionable.** Each blocking result must identify the failed invariant, the evidence that failed, and the smallest safe remediation. Do not report a generic "guard failed" when the system can identify the actual cause.
9. **Test behavior, not ceremony.** Tests must cover stale heads, changed bases, missing required checks, failed required checks, optional pending/failure, duplicate or ambiguous runs, pagination, path-specific requirements, and unrelated advisory reruns. Do not add a new guard layer merely to test the guard.
10. **Preserve the security boundary.** These rules do not authorize bypassing branch protection, weakening required security checks, changing permissions, or merging without the creator's applicable authorization. Remove a redundant blocker only after proving that the protected invariant remains enforced elsewhere.

**Guard decision rule:** Block only when a current, relevant, required safety or integrity invariant is violated or cannot be verified. Otherwise report advisory information without turning it into a merge prerequisite. The guard must not decide whether the user's product goal is complete; that is established separately through integrated outcome evidence.


## 14. Current Merge Guard audit findings

This section records observed implementation gaps. It is an audit result, not a claim that the existing Merge Guard has already been corrected.

1. **Trusted-check identity mismatch.** The guard's trusted-admission constant currently names `Script Filter regression tests`, while the active trusted workflow publishes a distinct check named `Trusted-base PR script admission`. The script-filter regression check and trusted-base admission check are separate controls; one must not stand in for the other.
2. **Android APK is misclassified as optional.** The active Android workflow schedules an APK job for pull requests, but the guard currently classifies that check as optional. A missing APK check can therefore escape the mandatory list even though the workflow intends to build it.
3. **Optional-check semantics are ambiguous.** Optional publication/diagnostic checks may be absent or skipped, but the current implementation can still block when an optional check is pending or fails. This is "optional to appear, mandatory if present", not genuinely advisory behavior. Promote a check to a conditional requirement only through an explicit, current path/risk rule.
4. **Flux-Sim matrix completeness is not proven.** The current guard derives required matrix names from check-runs that happen to be present. If one expected API leg is missing, the remaining observed leg can be mistaken for the complete matrix. The path-sensitive rule must require the expected API 34 and API 35 checks explicitly.
5. **Check-run pagination is incomplete.** The shell wrapper requests at most one page of check-runs. Its count comparison fails closed when the total exceeds the returned page, but that converts a normal large check history into a hard blocker instead of reading every page.
6. **Unrelated check churn can restart the gate.** The current stability signature includes every check-run, including optional and unknown diagnostics. A rerun of an unrelated diagnostic can invalidate otherwise unchanged required evidence.
7. **Historical one-off exception remains in the implementation.** A fixed, individual pull-request bootstrap exception is embedded in the shell guard. Historical exceptions must not become permanent merge policy or be copied into new work.

**Controls to preserve:** exact PR head and base SHA binding, current-base ancestry/freshness, changed-file inventory verification, a final metadata recheck, and fail-closed handling when required evidence is genuinely missing or ambiguous. These controls protect real integration invariants and should not be removed to make the gate appear faster.

**Separate admission boundary:** Trusted-base Script Water Treatment is independent of Merge Guard. It quarantines executable-script changes without the required admission and capability evidence. That result must not be misreported as a Merge Guard failure, and its trusted evidence must not be bypassed or self-approved by candidate content.

**Implementation status:** this policy PR records the audit and the required behavior. It does not claim that the existing guard code has been updated. The attempted guard edits touched legacy scripts without the required trusted capability mapping, so those edits were not retained. Correct the guard through its valid trusted admission path; do not weaken the admission gate or use this document as permission to bypass it.


## 15. Emulator evidence and ADB transport integrity

1. **Separate inspection failure from transport failure.** A timeout or incomplete response from a read-only Activity snapshot does not, by itself, prove that the ADB transport is disconnected. Use a dedicated short, bounded Activity-snapshot timeout separate from the general ADB command timeout. Keep the transport available for later retries and diagnostics; mark the Activity evidence incomplete until a later trustworthy snapshot succeeds.
2. **Recover recognized transport errors consistently, then fail closed if recovery fails.** Offline, device-not-found, no-devices, daemon-connect, connection-reset and closed-transport responses must all use the same bounded reconnect and boot-readiness check. Never replay a tap, launch, key event, or other state-changing command after an uncertain result; recovery only restores the channel for later commands.
3. **Clear failures only with new evidence.** A later successful Activity snapshot may clear an earlier inspection-failure marker. Merely completing a retry loop, finding a process, or seeing no crash must not clear it.
4. **Preserve the original reason.** A caller must not hide ADB guard diagnostics by redirecting stderr without another durable log path. Preserve timeout, offline, recovery, and snapshot-completeness reasons in the simulator artifact.
5. **Classify infrastructure loss honestly.** If the emulator transport remains unavailable, report the simulator result as INCONCLUSIVE—not as a product pass and not as proof of an application crash. A merge decision may use independent evidence only when that evidence covers the relevant product risk; otherwise the missing emulator evidence remains a real blocker.

The goal is to prevent a transient read-only inspection timeout from disabling an otherwise healthy emulator session, without weakening the requirement for trustworthy device-state evidence.
