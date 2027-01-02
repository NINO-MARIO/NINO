# Current operational checkpoint — 2027-01-02 (post-merge consolidation)

- Repository: NINO-MARIO/NINO; canonical integration branch: main.
- snapshot_main_sha: 31d70be9bfa7111b739557e53d3acc3e5a38c35f.
- observed_at: 2027-01-02T06:37:10.714Z (UTC).
- Live refs/heads/main was fetched immediately before checkpoint assembly and matched the snapshot SHA.
- Open-PR inventory: 3; first-page REST inventory returned exactly these three open PRs. No open Issues were returned. No Draft PRs were present.

## Recent verified integrations

- PR #567 — REA/Aider/LLM research/evidence workflow integration; merged 2027-01-02T04:42:57Z as 7a7fab35d7cec91fe0edf8ffe8810d09260ccce6. Exact-head CI passed before merge. The Android content-URI security change is a candidate fix; do not claim CodeQL alert #93 individually cleared without alert evidence.
- PR #566 — Codex skill-only integration; merged 2027-01-02T05:07:47Z as 2d7a2ad01b7f317aef331a2dd70572b3e7055e9b. This adds repository skill guidance, not a live Codex App Server/CLI runtime.
- PR #559 — Native Trusted Tool Gateway; merged 2027-01-02T05:28:37Z as 5079de7786f9c876cbb8c698228262e4654826de.
- PR #560 — universal Council and Terminal capability bootstrap; merged 2027-01-02T06:23:59Z as 31d70be9bfa7111b739557e53d3acc3e5a38c35f. Fixed the NDS workflow mirror divergence; the two workflow files were identical by blob SHA 6579064d3ed2f8280f3a5cb0073c31bc4588dffc. It also expanded the policy/skill-only Java/Kotlin CodeQL workflow trigger.
- Current main includes all four merge commits above; live main was verified at 31d70be9bfa7111b739557e53d3acc3e5a38c35f.

## Live open-PR inventory at snapshot

1. PR #565 — https://github.com/NINO-MARIO/NINO/pull/565 — Open, not Draft. Base 31d70be9bfa7111b739557e53d3acc3e5a38c35f; head 464a110c9cbaa63d568c8cd275477884622154ce; 34 ahead / 0 behind; merge-base equals current main. Exact head checks: Static tests, Rust/WASM, Chromium/Firefox/WebKit, Rust-core browser integration, JS/TS CodeQL, NINO Required CodeQL, Trivy, Docker connectivity, House, Terminal Agent browser integration, Script Filter, repository intelligence, trusted admission, base freshness, status/Doraemon and Android APK all have successful runs on this head. The Java/Kotlin CodeQL rerun after the main baseline completed successfully (check-run 164938621666). However GitHub Advanced Security aggregate check-run 164937142886 remains Failed and reports 43 new High alerts (43 annotations). Trivy separately reports no new alerts in changed files; that does not override CodeQL. Individual alert locations were not accessible through the connected GitHub operations. The PR body was updated with the exact current base/head and blocker. Do not merge until the 43 findings are individually reviewed and any introduced High/Critical issues are fixed or otherwise validly triaged, and every applicable latest exact-head gate is complete. A duplicate APK check triggered by the PR description refresh was cancelled; the earlier exact-head Android APK workflow completed successfully. OTA/release publication was skipped on the PR event.
2. PR #554 — https://github.com/NINO-MARIO/NINO/pull/554 — Open, not Draft. Base e70c843480ce74a7ce468a3538f42c601a1b9951; head 8c11f22910a59d6e1ccd4e89424a60432a4b7619; 39 ahead / 57 behind; merge-base c79d7f3d77b313a62e7bd4116f3354ffdc8c0eb6; GitHub reported mergeable=false. It is a preview-only encrypted Neon sync foundation with overlapping chat/registry/test paths relative to #565; the UI is not wired for sync and the README says it is not deployed. Keep parked until reconciled to current main, overlaps are reviewed, user consent UX is complete, and any external Neon action is separately authorized. No Neon service, database, credential, branch or deployment was changed in this session.
3. PR #562 — https://github.com/NINO-MARIO/NINO/pull/562 — Open, not Draft. Base e70c843480ce74a7ce468a3538f42c601a1b9951; head 9a07c8261ea61dffa4b1418654e7f0bc711c4e67; 3 ahead / 57 behind; merge-base c79d7f3d77b313a62e7bd4116f3354ffdc8c0eb6. It contains a personal Thai New Year letter. Do not merge/publish this private personal material into the public repository without explicit owner consent. No automatic rebase or merge was performed.

## Active bugs and worms — unchanged

- BUG-STATUS-001: High, fix_in_progress. The actual ChatGPT/GIDEON status response still needs the viewer integrated and verified in its real response path.
- BUG-ANDROID-001: High, confirmed. Emulator/ADB post-tap snapshot failure remains unresolved; APK build success is not Flux-Sim evidence.
- WORM-STATUS-001: Medium, investigating. Independently operated provider handoff still needs verification.
- WORM-AGENT-CAPABILITY-001: High, investigating. Live runtime inventory remains UNKNOWN; do not call structured Council roles separate agents or claim a sandbox without evidence.
- WORM-HOUSE-RUNTIME-OBSERVABILITY-001: High, confirmed. Authenticated per-instance heartbeat/identity telemetry remains absent.
- Source of truth: house/bugs-worms.json blob 5faa5c69fb7cdf75cf278edb6634bb79d9c334a7. No bug/worm was closed by implication.

## Session capability and permission boundaries

- GitHub repository read/write: available through connected GitHub operations.
- Dots/automations: NOT_AVAILABLE in this session; no Dot task was invoked.
- Host shell/local Git checkout: NOT_AVAILABLE. No local build/test execution is claimed.
- Physical ARM64 phone install/upgrade: NOT PERFORMED.
- Flux-Sim on this exact main SHA: NOT RUN / not evidenced in the inspected post-merge push workflow inventory.
- Live independently operated provider/agent instance inventory: UNKNOWN, not zero.
- No Render, Neon, external API account, secret, third-party deployment, database or production service was changed. GitHub Actions generated its existing CI artifacts and prereleases only.
- Generated CODEMAP artifact was produced by the main build workflow, but no generated repository file was hand-edited. NOW.md, house/CODEMAP.md and house/state.json must only be refreshed by their documented generators.

## Council checkpoint (structured perspectives of this model; not independent agents)

- Raven: The four recent merges preserve a main-anchored chain; PR #565 is a separate 14-path provider integration and must not bypass the native credential boundary.
- Lumen: Verified main SHA 31d70be9bfa7111b739557e53d3acc3e5a38c35f; the PR inventory has three open non-Draft PRs; Java/Kotlin rerun 164938621666 passed, while CodeQL aggregate 164937142886 still reports 43 High annotations.
- Vesper: Keep #565 blocked and obtain alert-level evidence before changing the security gate; do not merge #554 or #562 while stale/consent conditions remain.
- Kiro: A successful Java/Kotlin workflow or Trivy result does not prove the separate 43-alert CodeQL aggregate is false positive; a stale base cannot be repaired by a green check alone.
- NINO: Decision = continue on safe repository-only work; #565 remains blocked pending security triage, #554 remains parked pending freshness/consent and overlap review, and #562 remains private pending explicit consent.

## Next actions, ordered by impact

1. Obtain and inspect the 43 CodeQL annotations for #565 using an authorized alert-level GitHub security view; classify each finding, fix true introduced issues at source, then rerun all affected exact-head gates.
2. Finish the latest duplicate checks on #565; do not merge while the aggregate security failure remains.
3. Reconcile #554 only after #565 is settled and only after explicit, service-specific approval for any Neon mutation; review UI consent/passphrase and SQL role setup before any future deployment.
4. Keep #562 private unless the owner explicitly approves publishing the letter; if approved later, rebase from live main and revalidate.
5. Continue BUG-STATUS-001, BUG-ANDROID-001 and the three active worms against their explicit evidence/closure criteria.
6. Refresh generated repository views only through documented generators; do not hand-edit generated files.

## Checkpoint delivery

- This snapshot is delivered separately by a documentation-only PR that changes TASK_STATE.md and BUILD_STATE.md only; it does not alter application source or imply a new application build.
- Fetch live main again before the checkpoint PR merge. If main advances, rebase/reconcile the documentation branch without rewriting shared history and rerun all relevant checks.

---
# Current operational checkpoint — 2026-12-30 (verified after MiM/SystemOne consolidation)

- Repository: `NINO-MARIO/NINO`, canonical branch `main`.
- `snapshot_main_sha`: `adce9df418b48e1ff6795b0d810506db65cb6463`.
- `observed_at`: `2026-12-30T07:28:11.682Z` (UTC).
- Live `refs/heads/main` was fetched and confirmed at the snapshot SHA immediately before this checkpoint was prepared.
- Open-PR inventory: **0**. The complete first-page REST inventory returned no open PRs.
- Consolidation: PR [#542](https://github.com/NINO-MARIO/NINO/pull/542) merged into main as `adce9df418b48e1ff6795b0d810506db65cb6463`. PR [#541](https://github.com/NINO-MARIO/NINO/pull/541) was closed as superseded by #542; its valuable SystemOne dataset/adapter/threshold/test work was consolidated, while the unsafe cache-scan exclusions and root file-role manifest rewrite were intentionally not carried forward.
- No new application Issue or application work PR was created for this consolidation. This checkpoint is documentation-only and will be delivered separately; it does not change application source.
- Exact post-merge workflow evidence on `adce9df418b48e1ff6795b0d810506db65cb6463`:
  - [NINO Android APK · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819617): **success**. Android local unit tests, APK build, APK validation, signing-key requirement, artifact upload, and release publication all succeeded.
  - [Browser, Security and Service Lab · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819620): **success**; Chromium, Firefox, WebKit, real Rust-core browser integration, Java/Kotlin CodeQL, Docker service connectivity, and Trivy succeeded.
  - [Required CodeQL · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819667): **success**.
  - [Repository Intelligence Tests · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819605): **success**.
  - [GitHub Workflow Quality · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819627): **success**.
  - [PR Freshness Watchdog · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819636): **success**; no open PRs remained.
  - [House / Doraemon notification · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819635): **success**.
  - Realtime Status Bot push run `52701819674` was **cancelled**; subsequent workflow_run bot runs include successful runs. Do not count the cancelled push run as a pass.
- Active bug/worm ledger remains unchanged; do not close by implication:
  - Bugs: `BUG-STATUS-001`, `BUG-ANDROID-001`.
  - Worms: `WORM-STATUS-001`, `WORM-AGENT-CAPABILITY-001`, `WORM-HOUSE-RUNTIME-OBSERVABILITY-001`.
  - The emulator/ADB post-tap snapshot issue remains unresolved; this APK CI success is not Flux-Sim evidence.
- Outstanding operational work, ordered by impact:
  1. Verify/fix the actual ChatGPT/GIDEON four-view status response integration for `BUG-STATUS-001`; repository SVG renderer tests alone do not prove chat-host rendering.
  2. Run Flux-Sim on this exact source SHA and obtain the required post-tap UI snapshot before considering `BUG-ANDROID-001` resolved.
  3. Refresh generated `house/CODEMAP.md` using `node tools/gen-codemap.js --write`; do not hand-edit it.
  4. Refresh generated `NOW.md` using `node tools/make-now.js`; do not hand-edit it.
  5. Refresh generated `house/state.json` using `node house/build.js --write`; do not hand-edit it.
- Session capabilities: GitHub repository read/write through connected GitHub operations: available. Host shell/local checkout and direct generator execution: **NOT_AVAILABLE**. Physical ARM64 phone install/upgrade: **NOT PERFORMED**. Live agent/provider instance inventory: **UNKNOWN**, not zero.
- Checkpoint carrier: this documentation-only PR, created from `adce9df418b48e1ff6795b0d810506db65cb6463`; its PR number, head SHA, checks, and merge result must be recorded separately after creation/merge.

---

## Current operational checkpoint — 2026-12-29 (verified after PR #535 merge)

- Repository: `NINO-MARIO/NINO`, branch `main`.
- `snapshot_main_sha`: `17c1f36259b64596c3828531e6c3dbd13200f879`.
- `observed_at`: `2026-12-29T12:58:00Z` (UTC).
- PR [#535](https://github.com/NINO-MARIO/NINO/pull/535), **reusable SVG Visualization Engine**, merged at `2026-12-29T12:43:32Z` as `17c1f36259b64596c3828531e6c3dbd13200f879`. The live `refs/heads/main` was fetched and confirmed to point to this exact merge commit; GitHub reports the merge commit signature as verified.
- Open-PR inventory at the source snapshot: **0**. No new Issues or application work items were created for this delivery.
- Checkpoint carrier: [PR #536](https://github.com/NINO-MARIO/NINO/pull/536), branch `docs/post-merge-svg-checkpoint-2026-12-29`; documentation-only update to `TASK_STATE.md` and `BUILD_STATE.md`, based on the snapshot SHA above. This is a separate documentation delta and does not change application source.
- Consolidated application delivery (PR #535; 16 files, 223 additions / 48 deletions):
  - Added `house/svg-visualization.js`, a bounded, deterministic SVG renderer for progress rings, bar/line/pie charts, system maps, and 16-colour pixel grids.
  - Added input bounds and escaping for chart values, labels, graph references and pixel indices; external markup, URLs and user styles are not accepted.
  - Added reduced-motion-aware animation and integrated the shared renderer into GVSI status sessions and the self-contained Repository Intelligence dashboard/viewer.
  - Added renderer safety/regression tests and `docs/SVG_VISUALIZATION_ENGINE.md`.
  - No new runtime dependency or external service was introduced.
- Exact post-merge workflow evidence on `17c1f36259b64596c3828531e6c3dbd13200f879`:
  - [NINO Android APK · run #3064](https://github.com/NINO-MARIO/NINO/actions/runs/52523156176): **success**; all five jobs succeeded, including static checks, native/WASM cores, OTA web bundle and Android APK.
  - [NINO Browser, Security and Service Lab · run #1106](https://github.com/NINO-MARIO/NINO/actions/runs/52523155257): **success**; Chromium, Firefox, WebKit, real Rust-core Chromium integration, Java/Kotlin CodeQL, Docker service connectivity and Trivy all succeeded.
  - [NINO Required CodeQL · run #1234](https://github.com/NINO-MARIO/NINO/actions/runs/52523155806): **success**.
  - [NINO Repository Intelligence Tests · run #255](https://github.com/NINO-MARIO/NINO/actions/runs/52523155600): **success**.
  - [House / Doraemon report · run #4900](https://github.com/NINO-MARIO/NINO/actions/runs/52523155362): **success**; House, Terminal Agent browser integration and Doraemon report jobs succeeded.
  - [PR Freshness Watchdog · run #2090](https://github.com/NINO-MARIO/NINO/actions/runs/52523156106): **success**; open-PR inventory remained zero.
  - A separate `NINO Realtime Status Bot` push run (`52523155348`) concluded **cancelled**; it is not counted as a pass. The House workflow's Doraemon report job above did pass.
  - Combined status endpoint returned no legacy commit statuses; the named GitHub Actions workflow runs above are the verification evidence.
- Known scope boundaries and remaining validation:
  - Physical ARM64 phone installation/upgrade: **NOT PERFORMED**. The successful APK build and CI checks do not prove physical-device behavior.
  - A separate Android emulator/Flux-Sim run was not present in the inspected push-run inventory for this SHA; do not claim emulator validation from this delivery.
  - `BUG-STATUS-001` remains active: the end-to-end ChatGPT/GIDEON four-view status response path has not yet been verified as a rendered interactive report. The renderer integration is not proof that the complete chat response contract is finished.
  - The generated `house/CODEMAP.md` still needs a documented-generator refresh to include the new House renderer. It must not be hand-edited; this session has no host shell to run `node tools/gen-codemap.js`.
  - Existing active bug/worm ledger entries remain active unless their own exact evidence and closure criteria are met; this merge does not resolve them by implication.
- Session capability: host shell/local checkout **NOT_AVAILABLE**; GitHub repository edits and CI evidence were obtained through connected GitHub operations.
- Next action: finish the outstanding status-response integration and generated CODEMAP refresh only through their documented ownership/generator paths. Do not create placeholder tasks or split the already-merged visualization change into additional application PRs.

## Current operational checkpoint — 2026-12-28 (verified after PR #524 merge)

- Repository: `NINO-MARIO/NINO`, branch `main`.
- `snapshot_main_sha`: `f38e31a93905deb97eee5c22afe6f20ef83e7b5e`.
- `observed_at`: `2026-12-28T06:50:07.075Z` (UTC).
- PR #524, **fix(mim): normalize unsafe lexicon frequency weights**, merged at `2026-12-28T06:41:00Z` as `f38e31a93905deb97eee5c22afe6f20ef83e7b5e`. Live `main` was re-read and verified to point to the exact merge commit.
- Open-PR inventory: **0**. Open Issues created for this delivery: **0**. This checkpoint is one consolidated documentation update for the merge/build evidence; it is not a new application work item.
- Consolidated application change (PR #524; four files):
  - The existing MiM JavaScript and Rust/WASM lexicons now accept only positive, finite numeric frequency weights; invalid values use the existing default weight of 1.
  - Both implementations cap accepted weights at JavaScript's maximum safe integer so the two paths remain consistent.
  - Existing Rust/WASM parity coverage now exercises zero, negative values, NaN, positive/negative infinity, numeric strings, oversized values, valid weights, and a representative Thai phrase through the JavaScript fallback and real Rust/WASM implementation.
  - Existing Lexicon API, Thai Unicode boundaries, Viterbi behavior, lazy Rust routing, JavaScript fallback, and local-only memory boundary are preserved. No new runtime, workflow, dependency, or task queue was introduced.
- Exact post-merge verification on `f38e31a93905deb97eee5c22afe6f20ef83e7b5e`:
  - [NINO Android APK · run #2734](https://github.com/NINO-MARIO/NINO/actions/runs/52241410092): **success**; production APK workflow, signing/compatibility checks, and the APK job's Android local unit tests passed.
  - [Required CodeQL · run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410109): **success**.
  - [NINO Browser, Security and Service Lab · run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410191): **success**; Chromium, Firefox, WebKit, real NDS Rust/WASM browser integration, CodeQL Java/Kotlin, Docker service connectivity, and Trivy passed.
  - [House / Terminal Agent · run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410200): **success**.
  - [PR Freshness Watchdog · run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410162): **success**; open-PR inventory remained zero.
  - [Flux-Sim · run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410146): **success**; Android Emulator API 34 and API 35 runtime tests and screenshot collection passed.
  - Exact merge-commit check snapshot: 19 check-runs returned out of 19; all applicable required checks succeeded. The separate PR-only Android unit-test check was skipped on this push event; the APK job's own Android local unit-test step ran and passed.
- Published outputs from the same merge commit:
  - APK prerelease: [`apk-2734`](https://github.com/NINO-MARIO/NINO/releases/tag/apk-2734), [direct `NINO.apk`](https://github.com/NINO-MARIO/NINO/releases/download/apk-2734/NINO.apk), 65,442,200 bytes; SHA-256 `4ea690ea66bd678b471492b257e164d50afe11bb448ed52bc45698ec0a53234e`.
  - OTA web prerelease: [`web-f38e31a`](https://github.com/NINO-MARIO/NINO/releases/tag/web-f38e31a), [`web-bundle.zip`](https://github.com/NINO-MARIO/NINO/releases/download/web-f38e31a/web-bundle.zip), 34,849,683 bytes; SHA-256 `20bcc38efe89089db458f79cde3ec42215ca5844e96e022db50826cfa94bd167`. Bundle signature was published and the workflow's phone-equivalent verification passed.
- Emulator validation: API 34 and API 35, x86_64, **success**. Physical ARM64 phone installation/upgrade: **NOT PERFORMED**; emulator evidence is not physical-device validation.
- Host shell/local checkout in this ChatGPT session: `NOT_AVAILABLE`; repository edits and integration used GitHub operations, while test/build evidence came from GitHub Actions.
- Scope boundary: this change hardens MiM's existing lexicon frequency handling; it does **not** claim that every Brain Router, Memory, Task Queue, UI, or Android Bridge subsystem has been migrated to Rust.
- Next safe action: install/upgrade the published APK on a physical ARM64 phone and verify app startup, MiM persistence, and normal use. Keep that device result separate from CI/emulator evidence. Do not create placeholder tasks or split this completed change into additional application PRs.

---

# NINO Task State

## Historical operational checkpoint — 2026-12-28 (verified after PR #522 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `f54a36ec6d0023790af65104031063e2fcd700d6`.
- `observed_at`: `2026-12-28T05:49:04.277Z` (UTC).
- PR #522, **Fix MiM Rust Core retry and build verification**, merged at `2026-12-28T05:39:34Z` as `f54a36ec6d0023790af65104031063e2fcd700d6`. Live `main` was re-read and verified to point to this exact merge commit.
- Open-PR inventory at snapshot time: **0**. No open Issues or application PRs were created for this delivery. This operational checkpoint is being delivered as one docs-only branch, `docs/post-merge-checkpoint-2026-12-28`, to keep task/build evidence synchronized; it is not another application work item.
- Consolidated application delivery (PR #522):
  - MiM Rust/WASM loader now retries after transient import or initialization failure, including a cache-busted local module URL.
  - MiM warm-up retries on later opens, shares an in-flight promise, and marks Rust ready only after a runtime loads successfully. JavaScript fallback remains available.
  - Service Worker ignores retry query strings for the local MiM Rust precache paths, preserving offline resolution.
  - Executable regression coverage exercises loader recovery, MiM warm-up state, and Service Worker cache matching; Android CI runs the loader test directly.
  - Shared web/APK preparation now gates packaging on Rust native unit tests and JavaScript/Rust-WASM lexicon parity.
  - Merge Guard's expected Rust workflow check name now matches GitHub's exact emitted check identity; its regression test passed.
- Post-merge verification on exact `main` SHA `f54a36ec6d0023790af65104031063e2fcd700d6`:
  - NINO Android APK workflow [run #2721](https://github.com/NINO-MARIO/NINO/actions/runs/52233285731): **success**; OTA and production APK both built and published.
  - Rust native tests, NDS WASM build, MiM WASM build/parity and NDS browser integration: **success**.
  - Static checks, House, Terminal Agent browser integration, CodeQL JavaScript/TypeScript and Java/Kotlin, Trivy, Chromium/Firefox/WebKit, Docker service connectivity, Actionlint/zizmor, Workflow Quality and PR Freshness Watchdog: **success**.
  - [Flux-Sim run](https://github.com/NINO-MARIO/NINO/actions/runs/52233285804): API 34 and API 35 Android emulator runtime tests and screenshot collection: **success**.
- Published outputs from the same merge commit:
  - Production APK release: [`apk-2721`](https://github.com/NINO-MARIO/NINO/releases/tag/apk-2721), [direct `NINO.apk`](https://github.com/NINO-MARIO/NINO/releases/download/apk-2721/NINO.apk), 65,439,328 bytes; SHA-256 `b42be18a13c8ca70870e0488e8699bbb6f62804d5f08cd08e866b023fd2e649f`.
  - OTA web release: [`web-f54a36e`](https://github.com/NINO-MARIO/NINO/releases/tag/web-f54a36e), `web-bundle.zip` 34,846,825 bytes; SHA-256 `bda3c86236d9cabb30b8897906df5b2c753b4352f46bf8b4d20399a8fedb8f91`. Bundle signature asset was published and the workflow's phone-equivalent bundle verification passed.
- Physical ARM64 phone installation/upgrade: **NOT PERFORMED**. API 34/35 evidence is from x86_64 Android emulators; it is not physical-device validation.
- Host shell/local checkout in this ChatGPT session: `NOT_AVAILABLE`; changes and merge were performed through GitHub tools, while build/test evidence came from GitHub Actions.
- Scope boundary: this delivery hardens MiM's existing Rust/WASM lexicon integration and the shared packaging gates. It does **not** claim that every Brain Router, Memory, Task Queue, UI or Android Bridge subsystem has been migrated to Rust.
- Next safe action: preserve this checkpoint and wait for the next explicitly authorized application scope. Do not create placeholder tasks or split follow-up application work into extra PRs.

---

## Historical operational checkpoint — 2026-12-27 (verified after PR #508 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `8c5ba2879d821e28f1700e7fb44543582aa64b3e`.
- `observed_at`: `2026-12-27T03:22:54.485Z` (UTC).
- Main SHA at the last application-code merge: `8c5ba2879d821e28f1700e7fb44543582aa64b3e` (PR #508). This PR #513 carries the operational checkpoint refresh plus the main-anchored checkpoint policy; it is documentation-only and does not change application source. Always fetch live `main` at session start.
- Open PR inventory at snapshot time: 1 — [PR #513](https://github.com/NINO-MARIO/NINO/pull/513), open, non-draft, base `main` at `8c5ba2879d821e28f1700e7fb44543582aa64b3e`, observed head `6ad19fd141bd8991768cbb48d0d821bf83efc2f8`; it is a documentation-only checkpoint delivery, not an application work item. At `observed_at`, exact-head checks were in progress/rerunning after policy synchronization; re-fetch live checks before merge. Open application PR inventory: zero. No new Issues or task cards were created.
- Watchdog repair chain:
  - [PR #507](https://github.com/NINO-MARIO/NINO/pull/507) merged as `00a2b120654563835ea30629775021fc2b9e6687` (NDS real Rust/WASM player integration and Android/Flux-Sim guard repair).
  - [PR #509](https://github.com/NINO-MARIO/NINO/pull/509) merged as `ab7191214972ed12b6827e9bd3666813d6c7b113` (repair undeclared live-main SHA variable; add executable event-path tests and Watchdog/conveyor policies).
  - [PR #510](https://github.com/NINO-MARIO/NINO/pull/510) merged as `f769287f75c501dcfc094b456ad4fe583f1b296a` (align Watchdog with actual GitHub Compare REST response; bind exact head SHA through compare URL and PR snapshot).
  - [PR #511](https://github.com/NINO-MARIO/NINO/pull/511) merged as `6c01181dd7b767ca0bae77eab8aee0c3f3a762bd` (state-only continuity refresh).
  - [PR #508](https://github.com/NINO-MARIO/NINO/pull/508) was subsequently merged by repository owner `NINO-MARIO` at 2026-12-27T03:10:55Z as `8c5ba2879d821e28f1700e7fb44543582aa64b3e`. This assistant did not merge PR #508. It delivered the status dashboard preview, machine-readable bug/worm ledger, browser regression coverage, and associated policies.
- Current Watchdog behavior is verified on live `main`:
  - [PR Freshness Watchdog run #1320](https://github.com/NINO-MARIO/NINO/actions/runs/52048867185) completed successfully on `8c5ba287`.
  - It scanned the complete open-PR inventory and found zero open PRs; no stale-PR warning remained.
  - GitHub Compare REST has no top-level `head_commit`; the Watchdog binds the requested head SHA through the exact compare URL and the PR snapshot.
  - Regression suite: 11 ancestry/evidence cases plus 4 executable event paths (`pull_request_target`, `push`, `schedule`, `workflow_dispatch`). The push-path fixture includes an open PR and verifies the final inventory recheck.
  - The Watchdog is read-only. It never rebases, retargets, force-pushes, approves, closes, or merges PRs.
- Post-merge verification on the last application-code merge SHA:
  - [NINO Android APK run #2459](https://github.com/NINO-MARIO/NINO/actions/runs/52048867365): success (Static checks, NDS core, OTA web bundle, Android APK).
  - [Required CodeQL run #656](https://github.com/NINO-MARIO/NINO/actions/runs/52048867300): success.
  - [NDS Browser, Security and Service Lab run #747](https://github.com/NINO-MARIO/NINO/actions/runs/52048867252): success (Chromium, Firefox, WebKit, real Rust core browser integration, NDS CodeQL, Trivy, Docker service-container).
  - [Workflow Quality run #473](https://github.com/NINO-MARIO/NINO/actions/runs/52048867177): success.
  - [House / Terminal Agent run #3411](https://github.com/NINO-MARIO/NINO/actions/runs/52048867260): success.
  - [PR Freshness Watchdog run #1320](https://github.com/NINO-MARIO/NINO/actions/runs/52048867185): success, zero open PRs.
- Physical ARM64 phone installation/upgrade was not performed. CI build, signature, compatibility, and emulator evidence must not be presented as physical-device validation.
- Host shell/local checkout: NOT_AVAILABLE in this ChatGPT session. Changes and merges were performed through GitHub APIs; CI evidence comes from GitHub Actions.
- Next safe action: finish the single authorized documentation/checkpoint delivery in PR #513, verify its merge and post-merge workflows, then wait for the next explicitly authorized scope. Do not create placeholder task cards or duplicate PRs.
---

> Historical operational snapshot, not the authority for live GitHub state. Dated PR numbers, URLs, SHAs, and status labels below are archival evidence only—not a work queue, development-base selector, rollback target, or instruction to reopen old work. At the start of every session, fetch live `main`, discover open PRs, and verify exact heads, checks, and workflow runs again. Current `main` is the operational source of truth.

## Snapshot

- Updated: 2026-12-22, after PR #338 merge and workflow #952 completion.
- Repository: NINO-MARIO/NINO
- Last verified main SHA: 38b97d659c695eb2542a71b0b06a9e747c896d28
- Last verified merge: PR #338, merge commit 38b97d659c695eb2542a71b0b06a9e747c896d28.
- Feature PR #338: merged. See https://github.com/NINO-MARIO/NINO/pull/338
- State-refresh branch: docs/cip-runtime-status-2026-12-22 (PR #339; open)
- Host Terminal Agent shell in this ChatGPT session: NOT_AVAILABLE (GitHub API connector only; no local shell/checkout exposed).
- Host terminal cwd / checkout root / local branch / worktree list: NOT_AVAILABLE.
- Android in-app Console Terminal: separate app runtime; not attached to this ChatGPT session.
- Documented default host workspace: ~/.cache/nino-terminal-agent, overridable by NINO_WORKSPACE; not verified to exist in this session.

## Verified recent integration

| PR | Result | Base SHA | Head SHA | Merge commit |
|---|---|---|---|---|
| [#327](https://github.com/NINO-MARIO/NINO/pull/327) | Merged; Android UI/memory resilience | pre-merge main | fd9a81576c7fb71e9afb950e50a367ec8f1ae270 | 3d4421646b4390ce3b7ba8aaa9b87bb7ed652697 |
| [#328](https://github.com/NINO-MARIO/NINO/pull/328) | Merged; docs/operator continuity | 3d4421646b4390ce3b7ba8aaa9b87bb7ed652697 | see live PR | 95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6 |
| [#329](https://github.com/NINO-MARIO/NINO/pull/329) | Merged; Project Operating System, README and location tracking | 95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6 | d445959ef3238724426bd4235e51cefec0d0f634 | 2896670e67977b5e8e8c3fffd2161249ee026b5d |
| [#332](https://github.com/NINO-MARIO/NINO/pull/332) | Merged; Claude House lane contract and bus ownership | 92086f40df55339f69fd9c5d96625622995f8e84 | becfb4e9c3b3d86e563d5e29cc8d53e1a0e0b9a1 | 9937cf59875f1867a67a1160754f1e26c107e272 |
| [#334](https://github.com/NINO-MARIO/NINO/pull/334) | Merged; ChatGPT Tools lane contract | 9937cf59875f1867a67a1160754f1e26c107e272 | 37824377669027b844356721f40f914dd16a9fef | 1f60968e245a42340aeae0fde2e3d0409fa8434c |
| [#335](https://github.com/NINO-MARIO/NINO/pull/335) | Merged; NINO Project Intelligence, CIP and six-lane governance | 1f60968e245a42340aeae0fde2e3d0409fa8434c | acb44e9aed59ae6917b08284169816f27359ba49 | 102668114c3fe614b7fbe68cfb3566e0f6d244ea |
| [#336](https://github.com/NINO-MARIO/NINO/pull/336) | Merged; ChatGPT product routing guard and Thai/English regression tests | 102668114c3fe614b7fbe68cfb3566e0f6d244ea | 59deb4f559867e8138b53efe23b84f4fbde93c7d | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 |
| [#337](https://github.com/NINO-MARIO/NINO/pull/337) | Merged; post-route-guard task/build state refresh | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 | 94f639209b4d4ed9af432c15e4cd31f66571777d | 773b5a4df7bc7ff4bf4d78977dec01293426c120 |
| [#338](https://github.com/NINO-MARIO/NINO/pull/338) | Merged; orchestrator ingress guard before GitHub routing | 773b5a4df7bc7ff4bf4d78977dec01293426c120 | e9e3f71c50f0e236b0c5f158787a3ea88ddb0a0f | 38b97d659c695eb2542a71b0b06a9e747c896d28 |

PR #329 used a merge commit. GitHub confirmed merged=true and main advanced to the merge SHA above. Its exact-head checks passed: Static checks, House, NDS WASM probe/build, Android local unit tests (PR only), Terminal Agent browser integration, and Trusted-base PR script admission. APK and OTA jobs were skipped in the PR workflow; post-merge OTA is recorded in BUILD_STATE.md.

## Required location marker — verified for this session

Do not infer a local terminal from a remote branch or previous chat.

| Field | Required value |
|---|---|
| GitHub repo | NINO-MARIO/NINO |
| Remote main branch + SHA | `main` · `38b97d659c695eb2542a71b0b06a9e747c896d28` |
| Host terminal available? | NO — NOT_AVAILABLE (GitHub API only) |
| Host terminal cwd | NOT_AVAILABLE |
| Git checkout root | NOT_AVAILABLE |
| Current local branch | NOT_AVAILABLE |
| Worktree status | NOT_AVAILABLE |
| Worktree list | NOT_AVAILABLE |
| Terminal Agent workspace | NOT_AVAILABLE; documented default `~/.cache/nino-terminal-agent` is unverified |
| Candidate branch/PR | `docs/cip-runtime-status-2026-12-22` · [PR #339](https://github.com/NINO-MARIO/NINO/pull/339) · base `38b97d659c695eb2542a71b0b06a9e747c896d28` · fetch the live PR head before use |
| Current task | Record PR #338 integration and document the two merged ChatGPT product-routing guards; broader CIP authorization remains planned. |
| Next safe action | Wait for PR #335 exact-head checks, then verify and merge only if every required gate passes. |

## PR lifecycle checklist

### Before opening or updating a PR
- Fetch live main and record its exact SHA.
- Record branch name, base SHA, head SHA, changed files and PR URL/number.
- Confirm work is isolated from main.
- Re-fetch the PR head after every push/update.
- Check all required workflows on that exact head; stale green checks do not count.

### After every PR merge
- Re-fetch the PR and verify merged=true, merge commit SHA, base branch and merged timestamp.
- Re-fetch main; record the new main SHA and verify it contains the merge commit.
- Record PR number, URL, merge method and commit SHA.
- Record the actual terminal/worktree location, or explicit NOT_AVAILABLE.
- Inspect all merge-triggered workflow runs, job conclusions, skipped jobs, artifacts and releases.
- Update TASK_STATE.md and BUILD_STATE.md in a normal PR. A state snapshot is a checkpoint; live GitHub state always takes precedence on the next session.
- Do not say APK is current unless an APK job built and published an artifact from the claimed source SHA.

## Current project status

- PR #332 (Claude House lane), PR #334 (ChatGPT Tools lane), PR #335 (Project Intelligence/CIP foundation), PR #336 (auto-route guard), PR #337 (state refresh) and PR #338 (orchestrator ingress guard) are merged.
- Root project entry files now include PROJECT_MAP.md, ARCHITECTURE.md, SKILLS.md, TASK_STATE.md and BUILD_STATE.md; DECISIONS.md remains the durable decision ledger.
- README contains the owner-requested “ตัวแบกหลักของโปรเจกต์ NINO” overview, five supplied image references, and the new NINO Project Intelligence section.
- Operator Start Here now routes non-trivial work through Creator Intent Protocol and PR Lane Governance; GitHub remote, host Terminal Agent workspace and Android in-app Console Terminal remain distinct.
- Runtime enforcement now includes a deterministic ChatGPT product-only guard in `js/auto-route.js` and a second guard in `js/orchestrator-tools.js` before GitHub routing. Full typed entity resolution and authorization checks at every privileged mutation boundary remain outstanding.
- Physical ARM64 install/upgrade, existing-app data preservation, MiM persistence, app handoff, memory-pressure and WebView renderer recovery remain device-validation items; no physical-device pass is claimed.

## Evidence and handoff

- Live main SHA `38b97d659c695eb2542a71b0b06a9e747c896d28` was fetched after PR #338 merged.
- Main workflow #952 and House/Browser workflow #1733 completed successfully on that exact SHA; Flux-Sim post-merge run #707 was still in progress at this checkpoint. Details and artifact/release evidence are in BUILD_STATE.md.
- Terminal Agent browser integration workflow #1708 completed successfully.
- No host shell or local checkout was exposed in this ChatGPT session. GitHub API operations must not be described as local terminal execution.
- PR #339 is the current runtime-status/state refresh PR. Always fetch live main before treating the recorded SHA as current.


---

## ChatGPT operator session start — 2026-12-23 20:56 +07:00

- Live `main`: `1c9913c77a7f1f19b6f5174d81634a21697eff75`.
- Open PR inventory: 25 PRs. Live metadata captured in this session; base/head refs, SHAs and draft states are recorded in this session evidence. Per-PR changed-path inventory is not yet collected.
- Host shell: `HOST_TERMINAL=NOT_AVAILABLE` (GitHub connector is available; no host shell was exposed in this session).
- Operator proposal received: `CHATGPT_DECISION_RULES.md` v2. It is not yet present on `main`; proposed rules are not treated as active policy until owner review and merge.
- Immediate guardrails: no direct commits to `main`; no edits to `.github/**`, protected CI/guard scripts, `house/build.js`, `android/signing/**`, repository settings, rulesets or secrets. Any such path is owner-only.
- Current conveyor: PR #407 is open against the live main SHA above. Its head is `4b667317e921f5580a1e0442113f322c3c648c9a`; required CI was pending at session start. 24 other PRs are open, several stacked on feature branches.
- Next action: review v2 against existing governance docs, then open at most one documentation-only PR. No PR retarget, close, rebase, or merge is authorized by this session-start record.

## Decision Rules v2 review outcome — 2026-12-23

- Added `docs/CHATGPT_DECISION_RULES.md` as a **proposed, documentation-only** supplement and linked it from `docs/NINO_OPERATOR_START_HERE.md`.
- Review adjustments: bootstrap exception for TASK_STATE; unknown facts fail closed; dependency HOLD precedes retarget; >20 commits precedes ordinary rebase; >7-day no-progress precedes KEEP; KEEP requires no conflict; PR limit applies only to operator-attributable PRs; rebase is restricted to isolated operator-owned branches.
- No workflow, guard, CI, secret, ruleset, branch-protection, signing or runtime files changed.
- Existing governance already requires fresh-main branches, shared-file collision review, non-draft PRs, exact-head checks and parent-first dependencies. C3/C4 remain owner decisions; proposed rules do not override current policy.
- Current main rechecked: `1c9913c77a7f1f19b6f5174d81634a21697eff75`. Open PR count rechecked: 25. Changed-path inventory for every open PR remains incomplete; no PR lifecycle mutation was made.
- PR #407 current head: `4b667317e921f5580a1e0442113f322c3c648c9a`, base: `1c9913c77a7f1f19b6f5174d81634a21697eff75`. Latest observed check snapshot: 30 completed check runs; pending: 0. Per-check results are available from the exact-head GitHub Check Runs; skipped/cancelled results are not passes.
- Next action: open one documentation-only PR for owner review. Do not merge it or treat the proposal as active policy without owner decision on C1–C4.


---

## Consolidated Terminal Agent / GitHub conveyor candidate — 2026-12-23

- Owner-authorized consolidation candidate: [PR #409](https://github.com/NINO-MARIO/NINO/pull/409), draft, base `main`.
- Candidate branch: `integrate/gideon-terminal-agent-conveyor-2026-12-23`; starting main SHA: `1c9913c77a7f1f19b6f5174d81634a21697eff75`.
- Consolidates verified useful source changes from owner-attributed PRs #391–#398, Council evidence/report PR #399, and Gideon decision-engine PR #408 into one clean main-based candidate. Source PRs remain open and unchanged for traceability until this candidate passes exact-head validation.
- Includes Terminal Agent workspace/lifecycle, bounded repair and evidence/dependency policy; GitHub Agent feature-branch-only targeting; untrusted tool-output boundary; security trust policy; conveyor topology/idempotency/recovery/bottleneck logic; Council evidence report and read-only GitHub stack collector; Gideon decision engine and non-deferrable Terminal Agent protocol gate.
- House test registration and `tools/file-roles.json` were reconciled; file-role registry contains 559 entries. Current main versions of shared docs were preserved where the old stacked branches were stale.
- `house/CODEMAP.md` was refreshed from the canonical-generator output in the Terminal Agent source branch after verifying identical generator SHA and equivalent root/`js` inputs; House CI must confirm the result against `tools/gen-codemap.js`.
- Candidate currently has 54 changed files. CI must be checked against the latest exact PR #409 head; all source-PR check results are stale for this integrated head.
- Host shell/local checkout remains NOT_AVAILABLE in this session. GitHub API file operations are not a claim of running Terminal Agent locally.
- No merge, force-push, protected workflow change, secret/settings change, release, or deployment was performed.
- Next action: run and inspect exact-head House, Terminal Agent browser integration, Android local unit tests, and applicable trusted admission/Merge Guard checks; resolve any integration failures before marking the PR ready.


## Terminal Agent GitHub read-only integration test repair — 2026-12-23

- Consolidation PR #409 now includes the Terminal Agent GitHub read-only browser test `tools/test/term-agent-github.test.js` in the file-role registry.
- The first exact-head browser run passed shell safety, then failed two newline assertions in the GitHub read-only test. The implementation uses real newline joins (`join('\\n')`); the test was serializing message payloads with `JSON.stringify` and comparing over-escaped sequences. The test now decodes the payload before asserting actual newline versus literal backslash-n, rather than weakening the runtime output contract.
- The follow-up exact-head run must pass both `gh_outline` and `gh_grep` separator assertions, plus the complete Terminal Agent GitHub read-only suite. Do not treat the test fix as verified until that run finishes.


## Terminal Agent newline assertion follow-up — 2026-12-23

- The second browser run showed that serialized Gemini history still represents newline characters as escaped JSON sequences, so assertions against that serialized history were not valid tests of the raw GitHub tool result.
- The GitHub read-only regression now calls `window.ninoGH.run('gh_outline')` and `window.ninoGH.run('gh_grep')` directly and checks their raw result strings for actual newline separators and absence of literal backslash-n text.
- The history serialization checks remain limited to content/heading presence; they no longer claim to validate the raw tool output format.
- This test adjustment is not yet verified. Re-run the exact-head Terminal Agent browser integration and require the full GitHub read-only suite to pass.


## Extended CI toolchain expansion (2026-12-24)

Owner approved adding the full proposed CI toolchain even where capabilities overlap. Work was added to the existing consolidation branch/PR #409; main was not modified.

- Expanded the existing `.github/workflows/nds-room-tests.yml` (rather than leaving a second overlapping workflow): Playwright browser matrix (Chromium, Firefox, WebKit) runs the complete eight-script NDS regression suite; CodeQL covers JavaScript/TypeScript and Java/Kotlin; Trivy filesystem scan reports vulnerability, misconfiguration, and secret findings as SARIF; ephemeral PostgreSQL 16 and Redis 7 service containers have connectivity checks. The temporary standalone workflow was removed to avoid duplicate CI runs.
- Updated the eight NDS browser tests to select the engine through `NINO_BROWSER`; Chromium remains the default and the original Chromium workflow remains intact.
- Expanded Android emulator simulation from API 34 to API 34/35 matrix, with per-API artifact names to prevent collisions.
- Added `docs/CI_EXTENDED_TOOLCHAIN.md` and registered the new workflow/docs/tests in `tools/file-roles.json` (567 entries).
- CodeQL and Trivy steps have read-only repository permissions plus security-events write only for SARIF publication; service containers use test-only credentials. No signing/release secrets or repository write permissions are granted.
- These jobs are CI capabilities, not proof of production PostgreSQL/Redis dependencies, Safari parity, persistent workers, or release APK publication.
- Exact-head CI must verify the browser matrix, CodeQL/Trivy, service lab, API 34/35 emulator jobs, existing House and Terminal Agent tests. Keep PR #409 Draft and unmerged until those results and merge requirements are reviewed.


## PR-only command-centre evolution and runner environment inventory (2026-12-24)

Owner requested that protocol, command-centre, and GitHub Actions environment upgrades remain on the existing owned PR branch and never be written directly to main. Added the mandatory delivery invariant to `docs/CHATGPT_STRUCTURAL_OPERATOR_CONTRACT.md` and linked it from the operator start guide.

- PR #409 remains the active integration candidate; all changes in this round are targeted to `integrate/gideon-terminal-agent-conveyor-2026-12-23`, not `main`.
- Expanded `.github/workflows/nds-room-tests.yml` with a lightweight hosted-runner baseline inventory step inside the existing static-detective job that records the image identifiers, architecture, and presence/version of common runner tools. It does not install those tools or allocate an extra runner VM.
- Restricted the feature workflow's `push` trigger to `main`; feature-branch PRs are validated by `pull_request`. This prevents duplicate push+PR executions of the same matrix for one PR commit while preserving post-merge main validation.
- Updated the service-lab setup to detect `psql` and `redis-cli` first and install only missing clients; it skips apt entirely when both are present.
- Expanded `docs/CI_EXTENDED_TOOLCHAIN.md` with the three-way resource classification: runner-image preinstalled, workflow-installed, and ephemeral service containers, plus caching/cost/security guidance.
- The browser job still installs the pinned Playwright package and selected browser revision; CodeQL and Trivy remain provisioned by their pinned actions; PostgreSQL 16 and Redis 7 remain isolated service fixtures. No existing CI job was removed.
- This inventory is a baseline sample from its own fresh runner, not proof that every parallel job uses the same image revision. Each job's own runner-image log remains authoritative.
- No CI result is claimed for the new head until the final PR head's workflow runs complete.

## 2026-12-24 — focused GitHub workflow quality tooling

- Owner-approved addition: Actionlint 1.7.12 and zizmor 1.33.1.
- Added `.github/workflows/workflow-quality.yml`, triggered only by workflow-definition or zizmor-policy changes, plus manual dispatch and main-branch updates. It does not fan out the existing NDS browser, Android, CodeQL, Trivy, or service-container matrix for workflow-only edits.
- Actionlint archive integrity is checked against the publisher's release checksum file before execution.
- zizmor runs in an isolated Python virtual environment and emits medium+ GitHub annotations in baseline mode (`--no-exit-codes`); findings are visible but do not yet block while the initial baseline is triaged. Runtime/tool errors still fail.
- Least privilege: `contents: read`, checkout credentials not persisted, no secrets, no write permissions, no SARIF upload.
- Branch/PR: `integrate/gideon-terminal-agent-conveyor-2026-12-23`, PR #409, base main. Exact-head workflow evidence must be fetched again after commit.

- First exact-head run 51447184833: Actionlint archive checksum passed and binary executed. It reported no workflow syntax/expression errors, but the job exited non-zero on existing ShellCheck informational/style/warning findings in four other workflow files. Updated the invocation to disable only Actionlint's optional ShellCheck subprocess (`-shellcheck=`) so this gate remains scoped to workflow validation; ShellCheck cleanup remains separately visible for future review. zizmor was not reached in the first attempt and must be verified on the next exact head.

## 2026-12-24 — Actionlint and zizmor operator skill

- Added `skills/system/repo-self/workflow-quality/Skill.md` and `notebook.md` with activation conditions, pinned-tool usage, exact-head evidence rules, finding triage, baseline-to-enforcement progression, and explicit limits of static analysis.
- Added `docs/GITHUB_WORKFLOW_QUALITY_PLAYBOOK.md` with concise commands and interpretation of Actionlint, ShellCheck integration, zizmor annotations, and no-exit-codes baseline behavior.
- Routed the skill from `SKILLS.md` and `skills/_gates.md`; registered all new files in `skills/manifest.json` and `tools/file-roles.json`.
- This adds reusable repository instructions for future authorized sessions; it does not alter model weights, grant tool permissions, or prove a local terminal exists.
- Official references: Actionlint usage https://github.com/rhysd/actionlint/blob/v1.7.12/docs/usage.md ; zizmor quickstart https://docs.zizmor.sh/quickstart/ ; usage https://docs.zizmor.sh/usage/ ; integrations https://docs.zizmor.sh/integrations/ .


## 2026-12-24 — full tool capability inventory and routing

- Added `skills/system/repo-self/tool-intelligence/Skill.md` and `notebook.md` to require runtime discovery and evidence-aware routing across the complete capability surface.
- Added `docs/NINO_TOOL_CAPABILITY_CATALOG.md` covering the known CI toolchain (Playwright/browser engines, Android emulator/toolchain, CodeQL, Trivy, Actionlint, zizmor, ShellCheck boundary, PostgreSQL, Redis, runner utilities), all current workflow lanes, repository-resident agents, session-connected ChatGPT integrations, and the skill library.
- Updated `SKILLS.md`, `skills/_gates.md`, and `docs/CI_EXTENDED_TOOLCHAIN.md` so the catalog is discoverable and operationally routed.
- The catalog distinguishes configured/provisioned/available/executed/passed/persistent. It does not claim that ChatGPT connectors are embedded in NINO or that source files prove persistent agents.
- Exact PR head before this change: 76d4421baa4674fa8945e0b16dac5b2fd14c86aa. Exact-head validation is pending for the new commit; no CI pass is claimed here.


## 2026-12-24 — five-part autonomous command authority

- Added `tools/autonomous-command-authority.js` with Decision Authority Resolver, adapter-gated Autonomous Migration Executor, Conflict Recovery planner, durable-ledger record/replay rules, and Post-action Verifier.
- Added `tools/test/autonomous-command-authority.test.js` and `docs/AUTONOMOUS_COMMAND_AUTHORITY.md`.
- Integrated the five-part protocol into `github-commander`, `autonomous-conveyor`, and `docs/AUTONOMOUS_ENGINEERING_CONVEYOR.md`.
- Registered all three new artifacts in `skills/manifest.json` and `tools/file-roles.json`.
- Important runtime boundary: policy and test code are implemented, but a real durable atomic ledger adapter and an expected-head atomic GitHub base-update adapter are not present in the current connector surface. The executor therefore refuses live migration without those adapters; no persistent worker, crash-safe storage or live autonomous retarget is claimed.
- Exact-head CI and test execution remain pending after these commits; no pass is claimed.


## 2026-12-24 — PostgreSQL durable ledger and reconciliation queue

- Added `tools/autonomous-operation-ledger-postgres.js` and `tools/sql/autonomous-operation-ledger.sql`: transactional operation claims, idempotency fingerprint conflicts, row-lock serialization, revision-CAS completion/failure and durable deduplicated post-action recheck queue.
- Added `tools/test/autonomous-operation-ledger-postgres.test.js` and focused workflow `.github/workflows/autonomous-command-authority.yml` for syntax and deterministic tests.
- Updated the command authority executor to carry ledger revisions and persist post-action recheck requests. Missing/empty check evidence now remains unknown rather than being called verified.
- Runtime boundary: schema/adapter are implemented but no PostgreSQL instance or persistent worker is provisioned/connected in this PR. The base-update connector still has no atomic expected-head compare-and-swap; live PR retarget remains blocked until a conforming adapter exists.
- Exact-head workflow evidence is pending; no tests are claimed as passed until the new workflow reports success on the latest SHA.


## 2026-12-24 — exact-head GitHub PR mutation adapter

- Added `tools/github-pr-mutation-adapter.js`: forwards expected head SHA to merge; explicitly refuses to claim atomic base-retarget support.
- Added `executePrMerge` to `tools/autonomous-command-authority.js`: Routine delegation, exact-head checks, exact-head review/dependency evidence, durable ledger claim, expected-head merge and post-merge SHA verification.
- Pending/failed pre-merge evidence is queued for refresh; post-action mismatches and unknown checks are queued for reconciliation.
- Added adapter regression test and included it in the focused Node 20 workflow.
- No live PR was merged or retargeted by this implementation. Live execution requires a provisioned PostgreSQL pool and a trusted runtime adapter; exact-head merge can then use GitHub's expected-head merge contract. Base retarget remains blocked due lack of an atomic expected-head precondition.


- Tightened exact-head merge preflight: GitHub must explicitly report `mergeable === true`; null/unknown mergeability is not treated as ready. CI, review and dependency evidence must reference the same expected head SHA.


- Security hardening: `resolveDecisionAuthority` now requires a trusted injected provenance verifier and fails closed without it. A policy record in the same unmerged feature PR cannot authorize its own merge; the runtime verifier must validate an owner-approved source outside the candidate branch.


## 2026-12-24 — mainline governance integration and exact-head repair checkpoint

- PR #410 (Allied AI Accession Protocol, Coexistence Handbook, coordinator skill, notebook, README entry point and file-role registrations) was merged to `main` by squash at `e501bbcf5ac23f2d467b74183d7c888312f83f1d`. This records the policy landing only; no external AI admission or runtime permission change is claimed.
- The Terminal Agent integration branch now contains `main` as a second parent through merge commit `a69b5bbb05e3afa2c8db0f6cdf60a673fb5bf1a5`; compare reports 170 commits ahead and 0 behind. Existing branch work was preserved, and the mainline file-role registry was combined with the candidate registry while retaining candidate descriptions for overlapping paths.
- Repaired the PostgreSQL ledger test double so its pool-level recheck-queue INSERT is handled and deduplication is exercised.
- Corrected the tool-intelligence and workflow-quality skill index headings/triggers to the exact skill-library format; clarified the workflow-quality routing conditions.
- Updated the ancestor registry test model to preserve historical ancestor blob evidence while separately recording the current candidate blob SHA for the intentionally evolved github-commander skill.
- Focused authority/ledger test and Actionlint/zizmor workflow passed on the preceding candidate SHA; all results must be rerun on the latest head. House, Android, browser, security, service-lab, and trusted-base checks are pending or running on the refreshed integration head.
- PR #409 remains Draft until every applicable check is complete on its exact current head and merge readiness is re-confirmed. Source PRs #391–#398 and #408 remain open for traceability; no source lane has been closed or discarded.


## Live checkpoint — 2026-12-24 after PR #444

- Verified live `main` SHA: `da97aef497845f1738ee808820af90bdf2a20616`; GitHub compare reports `main` identical to the PR #444 squash merge commit.
- PR [#444](https://github.com/NINO-MARIO/NINO/pull/444) is merged (squash); merge commit `da97aef497845f1738ee808820af90bdf2a20616`.
- The merged change includes the bounded Runtime worker pool, self-repair supervisor, optional self-hosted Browserless adapter/session broker, native append-only hash-chained Runtime LOGS, resource stewardship policy, and capability-preservation policy.
- Post-merge evidence on this exact SHA:
  - Runtime Container run #21: success.
  - NINO Android APK workflow run #1571: static checks, NDS WASM build/probe, and OTA web bundle publication succeeded; Android APK job was skipped by the build planner, and PR-only Android unit tests were skipped on push.
  - Claude House notifier run #2520: House and Terminal Agent browser integration jobs succeeded.
- Latest host shell/local checkout remains NOT_AVAILABLE in this ChatGPT session. GitHub API activity is not local terminal execution or proof of host deployment.
- The current live PR search returned 29 open PRs. They are not 29 independent merge candidates: several are stacked, based on older feature branches, or overlap shared paths. Preserve them while mapping dependencies and unique capability.
- High-priority open PR evidence reviewed:
  - PR #441 (Council/conveyor omnibus; head `47432e52a039f3c7c1b6dae0485f875cfa3c88dc`, base SHA `48998391d65787a9ea1f614736cd1dc6b0a66e70)): exact-head Browser/WebKit suite and Flux-Sim API 35 failed; API 34 and other listed jobs passed. Do not merge until failures and base freshness are reconciled.
  - PR #442 (Math Brain adapter; head `5e1ab55c588f7103af25f3e66672995f97090a36`): adapter regression returned `abstain` where test expected `ok`; House legacy adapter test failed on the same contract. Investigate actual adapter contract before changing expected behavior.
  - PR #443 (documentation-impact/workflow reporting; head `5ded9f928a0294372c03a69a67f161590be58561`): knowledge-drift test expected `update-required` but received `no-mapped-impact`; Flux-Sim Native Vault host-policy check and Terminal Agent static gate also failed. Fix against current main before considering merge.
- Other open PRs include stacked Council, continuity, topology, execution-fencing, trust-boundary, cache, orchestrator recovery, Vaelthir, and YES/NO specialist work. Do not close or discard them merely because they are stale or overlapping; inventory and port their distinct benefits onto current main in focused, testable increments.
- Next action: prioritize reconciling the #441 Council/conveyor integration with current main, then repair the concrete Math Brain and documentation-impact failures on their own lanes. Re-fetch exact PR heads and checks before every mutation. Update this snapshot again after the next meaningful merge.


## ChatGPT operator checkpoint — 2026-12-26

- Live source-of-truth `main`: `1e7e4da6753bae3a7f6fe27839b0cd5cd1df6cc8` (verified before branch creation).
- Host terminal/local checkout: NOT_AVAILABLE; this session has GitHub API connector only.
- Open PR inventory: fetched live (all open PRs authored by NINO-MARIO); many candidate heads are materially behind current main. No stale head/check result is accepted as merge evidence. Candidate decisions must be recalculated against live main and exact head SHA.
- Current focused task: fix Flux-Sim ADB guard so an empty/transient Activity snapshot is an inspection failure, not a transport disconnect. Preserve transport state and allow bounded follow-up inspections; simulator must still fail if its required final activity state cannot be verified.
- Evidence: main CI Flux-Sim run on the recorded SHA shows boot readiness recovering after one initial `device offline` response; later the Activity inspection wrapper marks ADB globally unavailable and subsequent taps/screen reads are suppressed. The emulator job then reports missing UI evidence, so those checks are downstream failures rather than proof of an app crash.
- Work branch: `fix/adb-inspection-transport-isolation-2026-12-26`, created from the exact live main SHA above. No source changes have been made yet at this checkpoint.
- Merge boundary: no direct main writes, no branch-protection bypass, no merge until a fresh-base candidate has exact-head required checks and Merge Guard evidence.


### ADB inspection/transport fix — implementation checkpoint

- Updated `tools/ci/lib/adb-guard.sh`: missing Activity snapshots are recorded as inspection failures without setting the global transport-unavailable state; command failures only poison transport on timeout or explicit transport diagnostics. Cleanup still fails closed if an Activity snapshot remained unverified.
- Updated `tools/test/sim-test-adb-guard.test.sh`: verifies that empty and non-transport-failed Activity snapshots leave ADB usable, allow a subsequent `adb devices` call, and still fail cleanup rather than permitting an unverified simulator handoff.
- Kept `tools/ci/sim-test.sh` unchanged because trusted-base admission has no direct capability evidence for modifying that ancestor script; the existing runner remains on its trusted baseline.
- Changes are isolated on `fix/adb-inspection-transport-isolation-2026-12-26`, based on the recorded live main SHA. Local shell is unavailable; exact-head CI is required before any merge.
