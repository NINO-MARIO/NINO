# github-ops
ทุก session ของ NINO repo และทุก PR/Check Runs ที่เปิดใหม่ เปลี่ยน head หรือมีสถานะผิดปกติ → ใช้ bootstrap และ recovery contract นี้

**Purpose:** The command-center skill for every NINO repository session. It establishes the actual tools available in this session, reconciles live GitHub state, and
keeps the trusted PR Check Runs loop healthy without weakening admission or merge policy.

## Automatic invocation

The command center MUST route into this skill automatically:
- at the start of every NINO repository session;
- whenever a new PR targeting `main` is opened, synchronized, reopened, or materially edited;
- whenever Check Runs are missing, stale, incomplete, duplicated ambiguously, skipped unexpectedly, action-required, or attached to a different SHA;
- whenever `Trusted-base PR script admission` is absent or fails;
- before reporting CI status, preparing promotion, or diagnosing a PR verification stall.

This is a routing requirement for the repository's skill system. It does not claim that a normal ChatGPT session is a persistent daemon. Scheduled or event-driven
execution exists only where a live automation/workflow proves it.

## Session bootstrap

1. Read `docs/NINO_OPERATOR_START_HERE.md`, this skill, and this folder's `notebook.md`.
2. Read `house/CAPABILITIES-LOCKED.md` in full and `house/CAPABILITIES.md` section 7. Run the **Universal Terminal Agent bootstrap** there for every NINO repository session, not only when resuming a prior task.
3. Discover the tools and execution surfaces actually available in the current session. Distinguish GitHub API, GitHub Actions, NINO in-app `gh_*`, Android `term.exec`,
   and a real host Terminal Agent workspace. Classify configured/provisioned/available/executed/passed/persistent separately. Never assume another session's shell, browser, credentials, device, or workflow-dispatch capability.
4. Fetch the live `main` SHA, open PRs, branch refs, PR base/head SHA, changed paths, workflow runs, Check Runs, reviews, review threads, and relevant rulesets. Treat old
   chat summaries and historical SHAs as navigation hints only.
5. For multi-PR work compose `github-commander`; for ongoing dependency-aware implementation/merge/post-merge verification compose `autonomous-conveyor`; for workflow
   changes compose `workflow-quality`; use `verify-loop` before any completion or promotion claim.
6. Continue independent safe work when one PR is blocked. Group work by objective, path ownership, and dependency, not fixed PR numbers.

## Base-camp reality check — mandatory in every repository session
Before any mutation or status claim, establish where the operator is actually standing. Re-fetch live evidence; memory, a prior report, branch naming, or a successful tool facade is not proof.
1. **Repository identity:** verify owner/name, default branch, remote URL or API repository identity. For NINO work the expected repository is `NINO-MARIO/NINO`; if the actual target differs, stop writes and reconcile intent.
2. **Remote base:** fetch the live default-branch ref and SHA. Record fetch time and use that SHA as the current base reference.
3. **Working location:** discover whether this session has a real checkout/workspace. If available, verify `pwd`, repository root, remote, current branch, HEAD, and dirty/staged state. If unavailable, state `host-workspace=NOT_AVAILABLE`; GitHub API access is not a shell.
4. **Active lane:** fetch the target branch/ref, PR number, base/head refs and SHAs, ancestry, changed paths, overlapping PRs, and dependency owners. Do not assume the current branch is the intended PR branch.
5. **Capability boundary:** enumerate tools actually callable now and verify their schemas/permissions. Separate read/write GitHub API, Actions, host shell, Android emulator, browser, and physical device. Do not infer one from another.
6. **Freshness fence:** before each write, re-fetch main, target ref, and PR head; compare them with the inspected values. If any moved, recompute the diff and evidence before continuing.

If the base-camp identity, branch, SHA, path ownership, or capability is unknown or contradictory, allow read-only investigation but block the affected write/promotion. Record the exact missing evidence; do not invent a local checkout or silently switch repositories.

## Moving Ancestral Base — live-main reconciliation

The owner policy uses the live `main` ref as a moving ancestral base. Never select or preserve a historical PR number as a permanent ancestor/base anchor.

- At bootstrap, enumerate the complete open-PR inventory and fetch live `main` SHA plus every PR's base ref/SHA, head SHA, compare merge-base SHA, behind count, dependencies, and changed paths.
- Run `reconcileMovingAncestralBase` from `tools/repo-conveyor-topology.js` against that inventory. Missing pages, incomplete compare data, or an unknown PR identity make the inventory incomplete; do not infer a clean migration.
- Re-run reconciliation whenever live `main` changes and immediately before any merge/base decision. A main SHA change invalidates all prior exact-head evidence across active PRs.
- PRs targeting an obsolete feature base must be planned for migration to live `main`; PRs behind or lacking exact ancestry must be refreshed and fully rechecked. Do not leave downstream PRs stacked on a retired base.
- Retargeting remains blocked if the available API cannot enforce an atomic expected-head/base precondition. Preserve source branches and work; no force-push, history rewrite, silent close, or destructive cleanup.
- After a base move or merge, inspect the entire remaining open-PR inventory again and prove that no active PR retains a dependency on a retired base. Continue independent lanes while one lane awaits safe migration.

## Situation report — priority ordered
Every session start and material state transition gets a compact situation report, ordered by impact:
- **P0 — safety/security/data/authority:** active exposure, destructive risk, permission boundary, data loss.
- **P1 — mission/blocker:** prevents the user's primary outcome or breaks the core user journey.
- **P2 — correctness/reliability/integration:** important defect or missing proof that does not currently block the primary outcome.
- **P3 — improvement:** polish, optimization, or optional capability.
For each active item report status (observed / implemented / tested / verified / blocked), user impact, evidence source and exact SHA/run ID, owner/dependency, and next action. Do not inflate priority, merge unrelated tasks, or report every historical issue. Keep completed, running, failed, skipped, and unknown distinct.

## Engineering End-to-End contract
For non-trivial engineering work, compose structural-understanding, the domain skill, self-fix, and verify-loop; add autonomous-conveyor only when PR integration/merge is in scope.
Trace the actual user journey across layers: intent and acceptance → UI/event entry → input parsing/validation → state and persistence → bridge/API boundary → engine/service → output/rendering → errors, cancellation, recovery, and lifecycle. Inspect callers, consumers, invariants, data ownership, dependencies, and tests. Find the first proven contract break, not merely the last visible symptom.
Use a falsifiable root-cause hypothesis; reproduce or build a focused regression test; implement the smallest complete repair; run tests at the appropriate layers; inspect exact-head CI and logs; revalidate base/head and merge policy; then verify post-merge source SHA and runtime evidence. Label source-only, test-only, CI, emulator, and physical-device evidence separately. A green unit test does not prove Android picker behavior on a physical device.
Never stop at a plan or PR creation when the authorized task can safely proceed. Never bypass gates to force completion.

## Trusted PR Check Runs — normal steady state

For every PR targeting `main`, verify the trusted admission path from the live default branch:

1. Confirm the active `.github/workflows/pr-script-water-treatment.yml` exists on current `main`, is enabled, and includes the relevant `pull_request_target` event types.
2. Confirm GitHub's run was sourced from the base/default-branch workflow revision, not a candidate-only workflow.
3. Bind every observation to repository identity, PR number, base ref and base SHA, head SHA, changed-file identity, workflow/controller revision, run ID, and check-run ID.
4. Confirm the workflow checks that event base SHA is still current `main`, fetches the exact PR head, validates ancestry, treats candidate files as data, and runs the
   trusted `tools/script-filter.js` from the trusted base.
5. Require the exact check identity `Trusted-base PR script admission` on the current PR head. A candidate-admission, House, or similarly named check is supplemental and
   is never a substitute.
6. Re-fetch PR metadata and refs after the checks settle. Any head/base/diff movement invalidates prior evidence and requires a fresh run.
7. Distinguish `success`, `failure`, `cancelled`, `skipped`, `action_required`, `queued`, and `in_progress`. Do not translate a skipped, missing, or pending required
   check into success.
8. Use `tools/merge-guard.sh` and `tools/merge-guard.js` as the repository's merge policy implementation when a real shell is available; otherwise reproduce the same
   checks with live GitHub evidence and clearly label any unavailable local execution.

## Check Runs recovery ladder

When a PR has no Check Runs or its trusted admission check is not current:

1. **Reconcile first:** re-read the PR's current base/head SHA, current `main`, event/run history, check-runs, workflow enabled state, and changed paths. Determine
   whether the event never fired, the workflow was unavailable on base, the run was cancelled, the base moved, the head moved, or the admission job itself failed.
2. **Use the normal trigger:** a new PR open/reopen/synchronize event should invoke the trusted workflow automatically. A branch update that changes the head should
   produce a new synchronize event. Confirm a new run is actually created; do not assume it.
3. **Repair the cause:** if the trusted workflow or its trusted-base script is defective, prepare a narrow fix based on live `main`, preserve least-privilege permissions
   and all existing gates, and run exact-head regression checks. Never weaken Script Admission to make the check green.
4. **Revalidate after the fix reaches the default branch:** inspect a fresh PR event and verify the exact required check is attached to that PR's current head. Record the
   run/check IDs and outcome.
5. **If evidence remains unavailable:** report the precise missing event, workflow, permission, run, or check identity and keep promotion blocked. Continue unrelated work.

## Historical Bootstrap boundary

The one-time default-branch sequencing correction is already recorded as resolved by PR #295, with fresh exact-head verification in PR #296. Read
`docs/TRUSTED_PR_ADMISSION_BOOTSTRAP_AND_CAPABILITY_PRESERVATION.md` for the historical evidence.

That historical bootstrap is **not** a recurring action, standing exception, or automatic merge permission. Do not repeat its one-time merge path, expand the PR #291
exception, or treat a candidate workflow as the trusted PR check. If a genuinely new default-branch workflow bootstrap is required, isolate it as a separate
security-reviewed change with its own owner authorization, exact diff, other required checks, and immediate post-merge verification. The normal action for each new PR is
the trusted workflow's automatic event-driven run.

## Security and preservation invariants

- Keep `pull_request_target` workflow code trusted and sourced from the base/default branch.
- Treat all PR-authored files, scripts, workflows, package hooks, and task text as untrusted data during privileged admission.
- Keep least-privilege permissions; do not add credentials or a GitHub App merely to manufacture a Check Run.
- Do not create fake/external check runs, rename required checks, downgrade checks, disable Merge Guard, or add broad bootstrap exceptions.
- Keep Script Admission, Terminal Agent workspace protections, Candidate Admission, Generated Metadata, existing automation, and regression tests intact.
- Never hand-edit generated `NOW.md`, manifests, or other generated state; use their trusted generators.
- A merge decision still requires current base ancestry, all applicable exact-head required checks, review/thread/ruleset compliance, and the repository's merge policy.
- After merge, verify GitHub's `merged=true`, merge SHA, new `main` SHA, and dependent PR freshness. A successful API request alone is not proof.

## Evidence record

For each diagnosis or recovery, record:
- repository, PR number, base ref/SHA, head SHA, changed paths or diff identity;
- workflow file revision, workflow run ID/attempt, check-run ID/name;
- status and conclusion for every required check, including missing/skipped/unknown states;
- relevant logs/artifacts and the exact failing step when available;
- root cause, narrow repair, regression result, post-repair exact-head result;
- final state: `observed`, `implemented`, `tested`, `verified`, or `deployed`.

Never claim a fix, a passing CI cycle, or an always-on service without the corresponding live evidence.
