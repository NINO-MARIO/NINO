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
