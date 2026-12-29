# NINO Repository Intelligence

## Purpose

A read-only GitHub evidence collector used by one producer: **โดราเอมอน (NINO Realtime Status Bot)**. The human-readable report is the existing **บ้านของ Claude: แจ้งเตือนสถานะรีโป** House Summary. This document describes the collector and its evidence contract; it does not define a second report or status producer.

## Architecture

- Collector: `tools/repo-intelligence-collector.js`.
- Single producer: `.github/workflows/realtime-status-bot.yml`. It reads trusted Main code, observes repository events, collects the current Main/PR evidence, and publishes only meaningful snapshot changes to the dedicated `nino-live-status` branch as `repo-intelligence.json` and `repo-intelligence.md`.
- Snapshot: bound to `observed_at` and the live Main SHA. The collector re-reads `main` after collection and marks a moving/unconfirmed branch as `Stale`/`Unknown`.
- Canonical human report: `.github/workflows/house-notify.yml` and `house/repo-intelligence-summary.js`. House Summary verifies the live feed and is the one shared report surface for ChatGPT, Claude, Gemini, and other agents.
- Dashboard: the existing dashboard reads the live `nino-live-status` feed; it is a presentation consumer, not another producer.
- Test workflow: `.github/workflows/repo-intelligence.yml` is **NINO Repository Intelligence Tests** only. It runs regression tests on PRs and Main pushes; it does not collect live repository evidence, schedule scans, upload status artifacts, or publish a competing report.

The producer uses one concurrency group: one scan runs at a time, at most one pending scan is retained, and a newer event replaces an older pending scan. An active evidence collection is never canceled halfway through publication. Scheduled no-change scans preserve the prior event evidence and do not create another feed commit or artifact.

## Coverage

The collector reads repository metadata, branches, open PRs, open Issues (excluding PRs), workflow definitions/runs and job details, artifacts, releases, rulesets, Main branch protection, Main status/check-runs, and security alert endpoints when permissions permit.

For up to 50 open PRs it separately reads:

- Current base/head refs and full SHAs.
- GitHub compare result for base...head (ahead/behind and merge base).
- Paginated Check Runs and commit statuses for the exact current head SHA (up to ten pages each); a reached cap is explicitly `Partial`.
- Review submissions and latest review state per reviewer.

### Repository event ledger

- The collector reads GitHub's repository Events API and stores only redacted metadata: event ID/type/action, actor, revision time, relevant resource IDs, state, conclusion, ref, and exact SHA where supplied.
- Raw issue titles, comment bodies, review-comment bodies, tokens, and secrets are not copied into the event ledger.
- The Events API exposes only a bounded recent window (maximum 300 records). Its coverage is always `Partial`, even when all available pages were read. Inaccessible history is `Unknown`, never an empty-clean claim.
- The current trigger event is stored as `event_activity`; scheduled/manual no-event scans retain the previous event observation rather than clearing it and creating a false change.
- The status-change detector ignores volatile observation timestamps but detects new event IDs and changed meaningful state. The feed branch history records published snapshot changes.

The collector also reads the Bugs & Worms ledger and detects `TASK_STATE.md` / `BUILD_STATE.md` presence in the checked-out workspace.

## Optional least-privilege GitHub App adapter

The **Doraemon producer** supports an optional repository-scoped GitHub App installation token. It falls back to the workflow's GITHUB_TOKEN until the repository variable is configured. The App token is read-only and used only for collection; the workflow GITHUB_TOKEN remains responsible for publishing the feed branch.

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
5. The Doraemon workflow creates a short-lived token scoped to the single repository and requests only the read permissions above. Confirm each previously Unknown security/admin domain changes to Verified only when the API actually returns data.

Do not grant Contents write, Administration write, Actions write, Secrets access, or workflow-write permission to the App. The adapter does not change repository settings or enable security products; it only reads endpoints already available to the installed App and account.

If the App is not installed, permissions are not approved, or either variable/secret is absent, do not claim expanded coverage. The existing GITHUB_TOKEN path remains the default until the App ID variable is set. An incorrectly configured App may cause its token step to fail; fix the App configuration rather than broadening permissions.

## Evidence semantics

- **Verified:** retrieved successfully from the authoritative API.
- **Unknown:** permission denied, feature unavailable, endpoint not found, missing credentials, or no runtime proof. Unknown is not zero and is not success.
- **Failed:** an actual collection operation failed for a reason other than expected access or availability limits.
- **Partial:** collection completed with explicit caps, incomplete pagination, or bounded event/Agent Sentinel views.
- **Stale:** the `main` ref moved during collection or no longer matches the expected event SHA; a canonical feed snapshot is not published from that run.

The Main-ref consistency check is repeated after data collection. Doraemon publishes only a stable snapshot whose initial and confirmed Main SHA agree. PR-head evidence is independently fetched and bound to each live PR head SHA; an older or synthetic merge SHA is never substituted.

## Agent Sentinel integration (optional)

The collector reuses the existing `tools/claude-proxy/agent-sentinel.js` protocol and `runtime/agent/heartbeat-reporter.js`; it does not create a second heartbeat system. To connect an already-operated Sentinel endpoint, configure the repository Actions variable `NINO_AGENT_STATUS_URL` with its HTTPS origin and the repository Actions secret `NINO_AGENT_STATUS_TOKEN` with the dedicated operator-only status token. The Doraemon workflow sends only an authenticated `GET /v1/agents/status`. The token is never included in JSON, Markdown, logs, or artifacts. Leave both unset when there is no live registry service; the report then says `Unknown`.

A `live` record means the configured instance sent a recent HMAC heartbeat using its unique key. It does not prove process integrity, binary/source attestation, truthful capabilities, or the presence of unconfigured agents. Capabilities remain self-reported within the server allowlist. `active_count` deliberately remains `null` because the configured-key roster is not a complete runtime inventory. A status endpoint being absent, unreachable, or unauthorized is `Unknown`, never zero.

## Limits and blind spots

- Branch, PR, and Issue inventories paginate up to ten pages.
- Main and per-PR Check Runs and commit statuses paginate up to ten pages per SHA; truncated check evidence is never labeled complete.
- Recent workflow runs, artifacts, and releases are capped at the configured history page limit.
- Repository event history is capped at 300 recent GitHub Events API records and always remains Partial.
- PR enrichment is capped at 50 open PRs to bound API use.
- Ruleset, branch protection, and security APIs can be unavailable because of token permissions or product entitlements. The report shows Unknown rather than an invented zero.
- GitHub repository APIs cannot prove that external ChatGPT, Claude, Gemini, Render, or local agent processes are alive. Agent runtime remains Unknown unless the optional authenticated Agent Sentinel status endpoint is reachable; even then it covers configured per-instance keys only, not every provider/session.
- Artifact presence does not prove that an APK is production-ready. Signing provenance, source SHA, release identity, and physical-device validation remain separate evidence gates.

## Run and test

The collector is run by Doraemon. For a local read-only diagnostic run, set `GITHUB_REPOSITORY=owner/name` and `GITHUB_TOKEN` with read access, then run:

```sh
node tools/repo-intelligence-collector.js
```

Regression tests:

```sh
node tools/test/repo-intelligence-collector.test.js
node tools/test/repo-intelligence-dashboard.test.js
node house/status-dashboard-viewer.test.js
```

## Cross-AI consumption

For user-facing status, read the latest **House Summary Job Summary** first. Verify the linked Doraemon live feed at:

- `https://raw.githubusercontent.com/NINO-MARIO/NINO/nino-live-status/repo-intelligence.json`
- `https://raw.githubusercontent.com/NINO-MARIO/NINO/nino-live-status/repo-intelligence.md`

Check `observed_at`, stable Main SHA, live Main SHA, exact PR head SHA, and freshness before reporting. The dashboard is a view of this same feed. If the feed is unavailable, stale, or SHA-mismatched, report `Unknown`/`Stale`; do not fall back to an unrelated six-hour artifact or a PR-run artifact.

The Thai aliases `รายงานความคืบหน้า` and `สเตตัส` only retrieve the House Summary and corroborating live feed; they never mutate the repository. Follow the [Universal Status Command Policy](UNIVERSAL_STATUS_COMMAND_POLICY.md).

## Security

The collector uses GET requests only. It never creates comments, Issues, PRs, commits, releases, deployments, or settings changes. Tokens are read from the environment and are not written to snapshots. Keep collector permissions read-only; the separate trusted publisher uses the minimum write permission needed to update the dedicated feed branch.
