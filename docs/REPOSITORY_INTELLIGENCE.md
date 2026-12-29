# NINO Repository Intelligence

## Purpose
A read-only GitHub evidence collector that supplements GVSI and the existing House status engine. It does not replace them.

## Architecture
- Collector: tools/repo-intelligence-collector.js
- Snapshot: repo-intelligence.json, bound to observed_at and the live main SHA; the collector re-reads `main` after collection and marks a moving/unconfirmed branch as `Stale`/`Unknown`.
- Human report: repo-intelligence.md, published to GitHub Actions Step Summary and as an artifact
- Scheduler: .github/workflows/repo-intelligence.yml, triggered by main pushes, PR updates, manual dispatch, and every six hours

## Coverage
The collector reads repository metadata, branches, open PRs, open Issues (excluding PRs), workflow definitions/runs, artifacts, releases, rulesets, main branch protection, main status/check-runs, and security alert endpoints when permissions permit.

For up to 50 open PRs it separately reads:
- Current base/head refs and full SHAs.
- GitHub compare result for base...head (ahead/behind and merge base).
- Paginated Check Runs and commit statuses for the exact current head SHA (up to ten pages each); a reached cap is explicitly `Partial`.
- Review submissions and latest review state per reviewer.

It also reads the Bugs & Worms ledger and detects TASK_STATE.md / BUILD_STATE.md presence in the checked-out workspace.

## Optional least-privilege GitHub App adapter

The workflow supports an optional repository-scoped GitHub App installation token. It falls back to the workflow's read-only GITHUB_TOKEN until the repository variable is configured.

Configure only when the repository owner is ready to create and install a dedicated GitHub App:
1. Create a GitHub App owned by the account that owns NINO and install it on **NINO only**.
2. Grant these repository permissions at **Read-only**:
   - Actions
   - Administration (needed for branch-protection/ruleset visibility)
   - Checks
   - Contents
   - Dependabot alerts (GitHub App permission exposed as vulnerability alerts)
   - Issues
   - Pull requests
   - Secret scanning alerts
   - Code scanning alerts (GitHub App permission exposed as security events)
   - Commit statuses
3. Set repository Actions variable `NINO_REPO_INTELLIGENCE_APP_ID` to the App ID.
4. Set repository Actions secret `NINO_REPO_INTELLIGENCE_APP_PRIVATE_KEY` to the App private key using GitHub's secure settings UI. Never paste the key into chat, source files, PR comments, logs, or artifacts.
5. Re-run the Repository Intelligence workflow and confirm each previously Unknown security/admin domain changes to Verified only when the API actually returns data.

The workflow pins `actions/create-github-app-token` to the immutable v3.5.0 commit, scopes the minted token to the current owner and the single repository `NINO`, and requests only read permissions. The token is short-lived and revoked by the action's post-job cleanup. Do not grant Contents write, Administration write, Actions write, Secrets access, or workflow-write permission. The adapter does not change repository settings or enable security products; it only reads endpoints already available to the installed App and account.

If the App is not installed, the permissions are not approved, or either variable/secret is absent, do not claim expanded coverage. The existing GITHUB_TOKEN path remains the default until the App ID variable is set. An incorrectly configured App may cause its token step to fail; fix the App configuration rather than broadening permissions.

## Evidence semantics
- Verified: retrieved successfully from the authoritative API.
- Unknown: permission denied, feature unavailable, endpoint not found, missing credentials, or no runtime proof. Unknown is not zero and is not success.
- Failed: an actual collection operation failed for a reason other than expected access or availability limits.
- Partial: collection completed with explicit caps, incomplete pagination, or a bounded Agent Sentinel view.
- Stale: the `main` ref moved during collection or no longer matches the expected event SHA; a canonical artifact is not published from that run.

The main-ref consistency check is repeated after data collection. For push, schedule, and manual runs on `main`, the workflow also requires the report's initial and confirmed SHA to equal `GITHUB_SHA` before uploading the canonical artifact. PR artifacts remain diagnostic only.

## Agent Sentinel integration (optional)

The collector reuses the existing `tools/claude-proxy/agent-sentinel.js` protocol and `runtime/agent/heartbeat-reporter.js`; it does not create a second heartbeat system. To connect an already-operated Sentinel endpoint, configure the repository Actions variable `NINO_AGENT_STATUS_URL` with its HTTPS origin and the repository Actions secret `NINO_AGENT_STATUS_TOKEN` with the dedicated operator-only status token. The workflow sends only an authenticated `GET /v1/agents/status`. The token is never included in JSON, Markdown, logs, or artifacts. Leave both unset when there is no live registry service; the report then says `Unknown`.

A `live` record means the configured instance sent a recent HMAC heartbeat using its unique key. It does not prove process integrity, binary/source attestation, truthful capabilities, or the presence of unconfigured agents. Capabilities remain self-reported within the server allowlist. `active_count` deliberately remains `null` because the configured-key roster is not a complete runtime inventory. A status endpoint being absent, unreachable, or unauthorized is `Unknown`, never zero.

A missing check inventory remains Unknown. An exact-head report never substitutes an older run or a synthetic merge ref.

## Limits and blind spots
- Branch, PR, and Issue inventories paginate up to ten pages.
- Main and per-PR Check Runs and commit statuses paginate up to ten pages per SHA; truncated check evidence is never labeled complete.
- Recent workflow runs, artifacts, releases, and security alert inventories are capped at three pages.
- PR enrichment is capped at 50 open PRs to bound API use.
- Ruleset, branch protection, and security APIs can be unavailable because of token permissions or product entitlements. The report shows Unknown rather than an invented zero.
- GitHub repository APIs cannot prove that external ChatGPT, Claude, Gemini, Render, or local agent processes are alive. Agent runtime remains Unknown unless the optional authenticated Agent Sentinel status endpoint is reachable; even then it covers configured per-instance keys only, not every provider/session.
- Artifact presence does not prove that an APK is production-ready. Signing provenance, source SHA, release identity, and physical-device validation remain separate evidence gates.

## Run
Set GITHUB_REPOSITORY=owner/name and GITHUB_TOKEN with read access, then run:
node tools/repo-intelligence-collector.js

Run tests:
node tools/test/repo-intelligence-collector.test.js

## Security
The collector uses GET requests only. It never creates comments, Issues, PRs, branches, commits, releases, deployments, or settings changes. Tokens are read from the environment and are not written to snapshots. Keep workflow permissions read-only.


## Cross-AI consumption

The canonical consumer path is the latest successful run of this workflow on `main`, with its head SHA matching the live default branch. Download its unexpired `nino-repository-intelligence-{run_id}-{run_attempt}` Actions artifact and read `repo-intelligence.md` plus `repo-intelligence.json`. Any AI provider with authenticated GitHub Actions read access can consume the same snapshot; PR-run artifacts are not canonical. Artifacts expire after 14 days, so unavailable or SHA-mismatched evidence is reported as Unknown/Stale, never replaced with a guessed current status. The Thai aliases `รายงานความคืบหน้า` and `สเตตัส` only retrieve this report and never mutate the repository.
