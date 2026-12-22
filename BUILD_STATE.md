# NINO Build State

> Build evidence snapshot. Update after every main merge and build transition. Every claim must identify the exact source SHA. A skipped job is not a build.

## Latest verified main workflow

- Repository: NINO-MARIO/NINO
- Source SHA: bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 (PR #336 merge commit).
- Workflow: [NINO Android APK · run #946](https://github.com/NINO-MARIO/NINO/actions/runs/51069093764)
- Workflow conclusion: success.
- Static checks and tests: success.
- NDS core WASM build and engine probe: success.
- OTA web bundle: success, signed, verified and published as [web-bcc7fa2](https://github.com/NINO-MARIO/NINO/releases/tag/web-bcc7fa2).
- Android APK: SKIPPED by the build planner (the merge changed web JavaScript/tests and metadata, not Android packaging inputs).
- Android local unit tests (PR only): SKIPPED on this push event.
- Interpretation: latest main workflow passed and a new OTA web bundle was published; no new APK was built from this SHA.

## Browser integration for the same merge

- Workflow: [บ้านของ Claude: แจ้งเตือนสถานะรีโป · run #1727](https://github.com/NINO-MARIO/NINO/actions/runs/51069093741)
- Source SHA: bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116.
- House job: success.
- Terminal Agent browser integration: success.

## Lane and CIP merge checkpoints

| PR | Merge commit | Main workflow | House / Browser workflow | Result |
|---|---|---|---|---|
| [#332 Claude House](https://github.com/NINO-MARIO/NINO/pull/332) | 9937cf59875f1867a67a1160754f1e26c107e272 | [#936](https://github.com/NINO-MARIO/NINO/actions/runs/51063136033) | [#1717](https://github.com/NINO-MARIO/NINO/actions/runs/51063135904) | All required jobs success; OTA published; APK skipped |
| [#334 ChatGPT Tools](https://github.com/NINO-MARIO/NINO/pull/334) | 1f60968e245a42340aeae0fde2e3d0409fa8434c | [#938](https://github.com/NINO-MARIO/NINO/actions/runs/51064091908) | [#1719](https://github.com/NINO-MARIO/NINO/actions/runs/51064091698) | All required jobs success; OTA published; APK skipped |
| [#335 Project Intelligence/CIP](https://github.com/NINO-MARIO/NINO/pull/335) | 102668114c3fe614b7fbe68cfb3566e0f6d244ea | [#942](https://github.com/NINO-MARIO/NINO/actions/runs/51066187130) | [#1723](https://github.com/NINO-MARIO/NINO/actions/runs/51066187405) | All required jobs success; OTA published; APK skipped |
| [#336 Creator Intent Route Guard](https://github.com/NINO-MARIO/NINO/pull/336) | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 | [#946](https://github.com/NINO-MARIO/NINO/actions/runs/51069093764) | [#1727](https://github.com/NINO-MARIO/NINO/actions/runs/51069093741) | All required main/browser jobs success; OTA published; APK skipped |

## Flux-Sim post-merge status

- Workflow: [Flux-Sim · run #704](https://github.com/NINO-MARIO/NINO/actions/runs/51069093752).
- Source SHA: bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116.
- Status at this checkpoint: **in progress**; do not treat the emulator result as passed until the workflow completes.
- PR #336's exact-head Flux-Sim run #703 passed before merge.

## Published OTA web bundle

- Release: [NINO web v1.0.1 · run 946](https://github.com/NINO-MARIO/NINO/releases/tag/web-bcc7fa2).
- Tag: `web-bcc7fa2`.
- Source SHA: `bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116`.
- Assets:
  - [bundle.json](https://github.com/NINO-MARIO/NINO/releases/download/web-bcc7fa2/bundle.json) — 389 bytes; SHA-256 `e5663b100b16efb56ccd04691a5e747e4796b3ecc86487017fc13ab449296238`.
  - [bundle.json.sig](https://github.com/NINO-MARIO/NINO/releases/download/web-bcc7fa2/bundle.json.sig) — 512 bytes; SHA-256 `e4eb2a24057b6e7c0821530e8321212934e36b40fe00e5d3c509475df7f19b2b`.
  - [web-bundle.zip](https://github.com/NINO-MARIO/NINO/releases/download/web-bcc7fa2/web-bundle.zip) — 36,165,239 bytes; SHA-256 `f9b2b48b46e238d2856be3978de83eabbe0d2a4fb5adc557aa2026f0d29e8e3d`.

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
