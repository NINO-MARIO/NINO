# Terminal Agent Admission Pipeline

## Purpose

Use one controlled path for Terminal Agent work. ChatGPT supervises repository
tasks and evaluates evidence; Terminal Agent performs bounded repository work.
Existing repository checks remain the implementation of their own domains.
Water Treatment is the script-specific admission filter, and Adaptive Admission
Gate evaluates the complete evidence set. Do not create parallel copies of
existing checkers.

## Shared flow

1. Refresh the local main tracking ref using the depth-100 workspace helper.
2. Record the exact origin/main SHA and create a named candidate worktree.
3. Inspect candidate changes as data. Do not execute candidate-provided scripts,
   tests, build hooks, package lifecycle hooks, or workflows before admission.
4. Run trusted-main Water Treatment against the candidate worktree. It checks
   the immutable PR #205 tree/archive, exact base-to-head diff, per-script
   admission records, capability preservation, test references, duplicates,
   and page-global declaration collisions.
5. Classify risk using the Adaptive Admission Gate. Run existing repository
   gates required for that risk tier; bind each result to exact base SHA,
   candidate HEAD SHA, and reviewed diff digest.
6. Missing, skipped, stale, or mismatched evidence means QUARANTINE. Confirmed
   policy violations or unacceptable defects mean REJECT.
7. ACCEPT only when all required evidence is current and supportable. Submit an
   ACCEPT candidate through a normal non-draft Pull Request into `main`; require
   `pull_request` and `synchronize` checks on the exact PR head, then merge with
   a merge commit only after every required gate passes. If main advances, merge
   the new main into the PR branch without rewriting history and rerun checks.

## Security boundary

A Git worktree is a separate directory and branch, NOT an operating-system
sandbox. It does not isolate processes, credentials, network, filesystem access,
or resource consumption. Never execute untrusted candidate code merely because
it is in a candidate worktree. Any required execution must occur in a separately
provisioned OS/container sandbox with no repository write credentials, no
secrets, restricted network, and resource/time limits. This helper does not
create or prove that OS sandbox.

The Water Treatment filter must be executed from the trusted main workspace,
not from the candidate. The candidate is supplied only as data via --root.
The filter must fail closed when the trusted filter, PR #205 snapshot, archive
ref, capability map, test evidence, or workflow evidence is unavailable.

## Depth-100 and immutable history

Depth 100 applies only to the local Terminal Agent workspace. GitHub remote
history remains authoritative and complete. Older objects are fetched on
demand. PR #205 and merge commit
f562900cbbc67c802f9220d23c72e933d97a62ba are immutable; never delete,
rewrite, force-push, or change their ancestry. The archive ref must resolve to
that exact SHA.

## Current integration boundary

This entrypoint provides workspace and candidate-worktree operations plus a
trusted-filter invocation point. It does not claim that the Android WebView
agent or a hosted Terminal Agent service already invokes it. Runtime wiring
must be verified in the actual host before claiming end-to-end integration.

It does not yet perform automatic parallel gate scheduling, collect GitHub
check-runs, calculate a diff digest, maintain an evidence cache, or promote
main. Those remain explicit implementation phases; do not infer completion
from this document or from a green single test.

## Trusted candidate CI

The default branch now contains
`.github/workflows/terminal-agent-candidate-admission.yml`, a read-only
workflow scoped to this candidate branch. It checks JavaScript and shell
syntax, then runs the three focused candidate test files. It has only
`contents: read`, does not persist checkout credentials, and cannot publish
an APK/OTA or promote `main`.

A missing workflow run is not a pass. Admission remains QUARANTINED until a
workflow run is observed for the exact candidate HEAD and every required job
has a successful conclusion. A run for an earlier commit is stale evidence.


## Android in-app terminal boundary (verified against current main)

The existing Android terminal is a different execution surface from the host
workspace helper:

- `js/term.js` sends commands through `NINO_NATIVE.call('term.exec', ...)`.
- `android/app/src/main/java/app/nino/NativeBridge.kt` handles
  `term.exec`, asks for user consent, applies `Shell.dangerous`, and runs
  through the app's `app.shell.exec` implementation with bounded timeout and
  output.
- The in-app agent's GitHub directive allowlist is read-only. Repository tasks
  are explicitly prevented from falling back to shell RUN commands when GitHub
  read tools are unavailable.

Therefore the host helper requiring Git and Node must not be invoked as if it
were a native Android command. This candidate integrates the repository-side
Terminal Agent workflow under ChatGPT's repository supervision; it does not
grant the Android in-app agent GitHub write access or claim Android runtime
integration. Any future bridge needs a separately reviewed host execution
service, explicit user authorization, least-privilege credentials, audit
records, and a clear consent boundary.


## Generated metadata promotion

Candidate CI regenerates `NOW.md`, manifests, and `house/state.json` using
trusted copies of the repository generators. The test job has read-only
permissions and uploads only a fixed allowlist of generated files. A separate
`workflow_run` workflow on `main` commits those files to the candidate branch
only after the exact candidate run succeeds. That write-capable job does not
execute candidate scripts, verifies the candidate branch still equals the
tested SHA, and uses a normal non-force push. State-only refreshes are not
committed repeatedly; the state snapshot is committed alongside other
generated metadata when source-derived outputs actually change.


## Bounded autonomous candidate loop (2026-12-22)

See `docs/NINO_AUTONOMOUS_CANDIDATE_LOOP.md` for the closed-loop lifecycle, three-attempt repair ceiling, risk-tier promotion policy, hostile-input threat model, and missing trusted PR-creation stage. `tools/terminal-agent-loop-policy.js` is a pure policy/state-machine primitive; it is not a connected agent runtime and performs no GitHub, shell, push, PR, or merge operation. Automatic main promotion remains blocked until a real main ruleset is active and verified. Workflow YAML remains owner-upload-controlled.
