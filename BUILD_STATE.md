# NINO Build State

> Build evidence snapshot. Update after every main merge and build transition. Every claim must identify the exact source SHA. A skipped job is not a build.

## Latest verified main workflow

- Repository: NINO-MARIO/NINO
- Source SHA: `7c6d312055a858e10e52ad969205a3cc7f8883d4` (PR #351 merge commit).
- Workflow: [NINO Android APK · run #1038](https://github.com/NINO-MARIO/NINO/actions/runs/51195198542).
- Workflow conclusion: success.
- Static checks and tests: success.
- NDS core WASM build and engine probe: success.
- OTA web bundle: success, signed, verified and published as [web-7c6d312](https://github.com/NINO-MARIO/NINO/releases/tag/web-7c6d312).
- OTA release assets: `bundle.json` 398 bytes; `bundle.json.sig` 512 bytes; `web-bundle.zip` 36,184,646 bytes.
- Actions artifact: [NINO-web-bundle.zip · artifact 17603793555](https://github.com/NINO-MARIO/NINO/actions/runs/51195198542/artifacts/17603793555), uploaded size 35,806,117 bytes; artifact archive SHA-256 `25e64ab44a1e7bcef3e6b9d74434615b475d0390e0bf16723633867e36699439`.
- Android APK: SKIPPED by the build planner (the merge changed House/operator code and tests, not Android packaging inputs).
- Android local unit tests (PR only): SKIPPED on this push event.
- Interpretation: latest main workflow passed and a signed OTA web bundle was published; no new APK was built from this SHA.

## Browser integration for the same merge

- Workflow: [บ้านของ Claude: แจ้งเตือนสถานะรีโป · run #1820](https://github.com/NINO-MARIO/NINO/actions/runs/51195198056).
- Source SHA: `7c6d312055a858e10e52ad969205a3cc7f8883d4`.
- House job: success.
- Terminal Agent browser integration: success.

## Lane and CIP merge checkpoints

| PR | Merge commit | Main workflow | House / Browser workflow | Result |
| [#351 Repository work Council](https://github.com/NINO-MARIO/NINO/pull/351) | 7c6d312055a858e10e52ad969205a3cc7f8883d4 | [#1038](https://github.com/NINO-MARIO/NINO/actions/runs/51195198542) | [#1820](https://github.com/NINO-MARIO/NINO/actions/runs/51195198056) | Exact-head PR gates passed; post-merge OTA published; APK skipped |
|---|---|---|---|---|
| [#332 Claude House](https://github.com/NINO-MARIO/NINO/pull/332) | 9937cf59875f1867a67a1160754f1e26c107e272 | [#936](https://github.com/NINO-MARIO/NINO/actions/runs/51063136033) | [#1717](https://github.com/NINO-MARIO/NINO/actions/runs/51063135904) | All required jobs success; OTA published; APK skipped |
| [#334 ChatGPT Tools](https://github.com/NINO-MARIO/NINO/pull/334) | 1f60968e245a42340aeae0fde2e3d0409fa8434c | [#938](https://github.com/NINO-MARIO/NINO/actions/runs/51064091908) | [#1719](https://github.com/NINO-MARIO/NINO/actions/runs/51064091698) | All required jobs success; OTA published; APK skipped |
| [#335 Project Intelligence/CIP](https://github.com/NINO-MARIO/NINO/pull/335) | 102668114c3fe614b7fbe68cfb3566e0f6d244ea | [#942](https://github.com/NINO-MARIO/NINO/actions/runs/51066187130) | [#1723](https://github.com/NINO-MARIO/NINO/actions/runs/51066187405) | All required jobs success; OTA published; APK skipped |
| [#336 Auto-route guard](https://github.com/NINO-MARIO/NINO/pull/336) | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 | [#946](https://github.com/NINO-MARIO/NINO/actions/runs/51069093764) | [#1727](https://github.com/NINO-MARIO/NINO/actions/runs/51069093741) | All required main/browser jobs success; OTA published; APK skipped |
| [#337 State refresh](https://github.com/NINO-MARIO/NINO/pull/337) | 773b5a4df7bc7ff4bf4d78977dec01293426c120 | [#949](https://github.com/NINO-MARIO/NINO/actions/runs/51071097089) | [#1730](https://github.com/NINO-MARIO/NINO/actions/runs/51071096981) | Main success; House rerun success after initial MiM E2E timeout |
| [#338 Orchestrator ingress guard](https://github.com/NINO-MARIO/NINO/pull/338) | 38b97d659c695eb2542a71b0b06a9e747c896d28 | [#952](https://github.com/NINO-MARIO/NINO/actions/runs/51074097860) | [#1733](https://github.com/NINO-MARIO/NINO/actions/runs/51074097948) | Main and browser success; OTA published; APK skipped |

## Repository Work Signal migration

- Persistent activation marker: `REPO_WORK_SIGNAL.md` (on the candidate work branch; not yet merged).
- Read-only event-driven workflow: `.github/workflows/repo-work-signal.yml` (on the candidate work branch; not yet merged).
- The signal workflow is designed to refresh on PR/Issue events, selected workflow completions, main pushes and a 15-minute fallback. It emits a short-lived JSON artifact and does not write repository state or execute candidate code.
- This is near-real-time visibility, not a strict real-time guarantee and not an always-on AI worker. Exact refs/checks must still be fetched live before mutation.

## Flux-Sim post-merge status

- Workflow: [Flux-Sim · run #707](https://github.com/NINO-MARIO/NINO/actions/runs/51074097976).
- Source SHA: 38b97d659c695eb2542a71b0b06a9e747c896d28.
- Status at this checkpoint: **in progress**; do not treat the emulator result as passed until the workflow completes.
- PR #338's exact-head Flux-Sim run #706 passed before merge.

## Published OTA web bundle

- Release: [NINO web v1.0.1 · run 952](https://github.com/NINO-MARIO/NINO/releases/tag/web-38b97d6).
- Tag: `web-38b97d6`.
- Source SHA: `38b97d659c695eb2542a71b0b06a9e747c896d28`.
- Assets:
  - [bundle.json](https://github.com/NINO-MARIO/NINO/releases/download/web-38b97d6/bundle.json) — 397 bytes; SHA-256 `da56450e6901fc94bb182c09b4f9c327be7e8900d081d1e34e5269d5743f1a4e`.
  - [bundle.json.sig](https://github.com/NINO-MARIO/NINO/releases/download/web-38b97d6/bundle.json.sig) — 512 bytes; SHA-256 `62a2122d0b2839b4e5530435df7d6d1acf5e23d61078c7a2a14c84f6584ac99a`.
  - [web-bundle.zip](https://github.com/NINO-MARIO/NINO/releases/download/web-38b97d6/web-bundle.zip) — 36,166,475 bytes; SHA-256 `f910d689f10a0d7c94643d2f229322c5248f1f3c41f3afe429239caf255b8a07`.

## Latest verified APK release

- APK workflow: [NINO Android APK · run #920](https://github.com/NINO-MARIO/NINO/actions/runs/51049416899).
- APK job: success, including signing-key restore/requirement, Android local unit tests, APK build, APK validation, metadata summary, artifact collection and release publication.
- Source SHA built: 3d4421646b4390ce3b7ba8aaa9b87bb7ed652697 (PR #327 merge commit).
- Release: [NINO APK v1.0.1 · run 920](https://github.com/NINO-MARIO/NINO/releases/tag/apk-920).
- Asset: [NINO.apk](https://github.com/NINO-MARIO/NINO/releases/download/apk-920/NINO.apk) — 66,712,462 bytes.
- Asset SHA-256: 6652efd6516849f13b2ccc4a9823884be68b7bb88a9a29a682f7269282bae01a.
- Metadata asset: [apk.json](https://github.com/NINO-MARIO/NINO/releases/download/apk-920/apk.json).
- The APK source SHA predates PR #328 and #329, which were documentation/operator changes. No newer APK release exists in this evidence snapshot.

## Validation boundaries

- CI Android local unit tests are not physical-device installation tests.
- No physical ARM64 device install/upgrade, existing-app data preservation, MiM persistence, app handoff, memory-pressure, or WebView renderer recovery is claimed.
- A successful signed release does not prove that an APK installs correctly on every device.
- When a main push skips APK, the latest published APK remains the last successful APK release above until a later APK workflow succeeds.

## Update protocol

For each build, record workflow name/run number/URL, exact head SHA, every job conclusion, skipped jobs, artifact names and sizes, release tag/URL, asset URLs and digests, and device validation separately. If a job is queued or in progress, say so. If APK is skipped or absent, do not claim a new APK was built.
