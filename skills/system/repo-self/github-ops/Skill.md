# github-ops

NINO repository session bootstrap and GitHub operations policy. Use this skill at the start of **every session that reads, reviews, edits, tests, or coordinates NINO repository work**. It selects the real execution surface available now; it does not grant tools to a session.

## 0. Every-session bootstrap

1. Read `docs/NINO_OPERATOR_START_HERE.md` first. Use `NOW.md` and `HANDOFF.md` as navigation/handoff aids, not as substitutes for live GitHub state. Read the relevant subsystem contract before changing it.
2. Reconcile live GitHub state: current `main` SHA, open PRs, each relevant PR's base/head SHA, changed files, merge state, and exact-head checks. Reuse an existing branch/PR for the same task instead of duplicating it.
3. Inspect this session's actual runtime tools and schemas. Record only the categories and observed result: GitHub read/write, local checkout/terminal, browser/device, Actions dispatch versus rerun, web research, and file access. Capabilities differ by session and may change.
4. If a local shell is actually available, inspect the filesystem before claiming a checkout exists: `pwd`, `git rev-parse --show-toplevel`, `git status --short`, `git remote get-url origin`, `git --version`, and `node --version`. Confirm that the repository remote is exactly `https://github.com/NINO-MARIO/NINO.git`.
5. Never infer shell, adb, emulator, Playwright, BrowserStack, workflow dispatch, or access to another agent's session from a README, capability snapshot, previous chat, or tool name. Distinguish tool availability from a successful operation. Never record tokens, keys, passwords, or private user data.

## 1. Select the correct NINO execution surface

These surfaces are different and must not be described as interchangeable:

- **Host Terminal Agent workspace:** when this session has a real host shell, Git, Node, and access to the repository helper, use `bash tools/terminal-agent-workspace.sh init`, then `refresh` and `status` as appropriate. The helper refuses to reset/overwrite an existing workspace. For candidate work, follow `docs/TERMINAL_AGENT_WORKSPACE.md` and `docs/TERMINAL_AGENT_ADMISSION_PIPELINE.md`.
- **NINO in-app GitHub Agent (`gh_*`):** use only when those exact tools exist in the current in-app runtime. Start with `gh_grep`/`gh_outline`, then narrow `gh_read`; group edits where safe; inspect `gh_diff` before `gh_commit`. Protected writes must pass the real owner-confirmation gate. Never fabricate `confirm:true` or bypass it.
- **External GitHub connector/API:** it can read/write GitHub objects, branches, commits, files, PRs, and available check evidence. It is not a local checkout or terminal. A GitHub API commit is not proof that local tests/builds ran.
- **Android in-app terminal (`term.exec`):** this is an app-scoped, consented shell surface, not the host workspace helper and not proof that a NINO Git checkout is mounted. Do not treat it as a way to bypass the in-app GitHub Agent's repository policy.

If the host Terminal Agent is unavailable in this session, say so plainly. Continue with the available GitHub connector and exact-head CI only when safe; mark local tests, device checks, and terminal execution as not run. Never claim that another session's terminal was used.

## 2. Safe host workspace and candidate flow

1. The workspace helper's default local checkout is `~/.cache/nino-terminal-agent`; its 100-commit depth is a local optimization, not remote history cleanup.
2. Use `candidate-create <safe-name>`, `candidate-status <safe-name>`, and `candidate-check <safe-name>` only after reading the workspace and admission pipeline contracts.
3. Candidate worktrees are separate directories, **not OS/container security sandboxes**. Candidate code, tests, package hooks, and workflows remain untrusted data until admitted. Do not execute candidate-controlled scripts with trusted credentials.
4. The trusted Script Water Treatment must run from the exact trusted base. Missing base/filter/archive/evidence means quarantine, not pass.
5. Keep work on a branch based on current `main`; preserve remote history and the immutable PR #205 ancestor. Never force-push, reset a user's workspace, delete remote refs, or weaken a checker/ruleset to make a candidate pass.
6. The candidate loop is bounded by `docs/NINO_AUTONOMOUS_CANDIDATE_LOOP.md`. Its policy module is not a connected agent runtime and cannot itself run shell/GitHub operations or promote `main`.

## 3. GitHub and in-app `gh_*` operating rules

- Use the GitHub connector for GitHub API actions only when that connector is actually available; use `gh_*` only inside the NINO app runtime. Do not silently switch surfaces.
- Inspect exact file content and current blob SHA before updates. On one branch, perform writes sequentially to avoid branch-head races.
- Keep changes narrow and reuse existing registries, checkers, workflows, and tests. Generated files must be regenerated from their authoritative inputs, never hand-edited.
- Check the diff against the exact base. Keep secrets, tokens, private MiM knowledge, and personal conversation data out of commits, logs, and PRs.
- Verify workflow runs, jobs, and steps against the exact current head SHA. A stale run, missing run, queued/in-progress run, failed/cancelled run, or unexplained skipped required check is not a pass.
- Distinguish Android SIM/emulator, debug APK, release-CI artifact, and production-signed APK/OTA. Emulator x86_64 does not prove physical ARM64 behavior.
- Do not merge, publish, release, deploy, change secrets/permissions, or alter branch protection merely because the owner said to continue. Preserve the review and approval boundaries recorded in the repository.

## 4. Cross-session handoff

After meaningful work, leave a compact, append-only handoff in the appropriate repository journal/PR:
- repository and observed `main` SHA;
- branch, base SHA, head SHA, and PR link/state;
- files/capabilities changed;
- exact tests/workflows actually run and their result;
- tests/device/runtime work not run and why;
- blockers, risks, and one next safe action.

For ChatGPT-specific reasoning continuity, append to `house/CHATGPT_CONTINUITY_LOG.md` only when there is a meaningful decision, correction, or handoff. Never rewrite another agent's entry. Re-fetch GitHub state in the next session; historical SHAs and CI runs are not current evidence.

## 5. Project constraints

- Reuse NINO's existing Terminal Agent, RepoScout, GitHub Commander, House, and guardrails before proposing another execution system.
- Preserve the owner's offline-first and privacy boundaries. Do not send MiM personal memory online or merge it into unrelated model context.
- Respect the project's zero-cost constraint; do not add paid services, accounts, or dependencies without separate approval.
- When a tool is unavailable, report the limitation and choose a safe supported alternative. Do not imitate a missing capability or lower a safety boundary.
