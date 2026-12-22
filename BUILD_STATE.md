# NINO Build State

> Build evidence snapshot. Update after every main merge and build transition. Every claim must identify the exact source SHA. A skipped job is not a build.

## Latest verified main workflow

- Repository: NINO-MARIO/NINO
- Source SHA: 1f60968e245a42340aeae0fde2e3d0409fa8434c (PR #334 merge commit).
- Workflow: [NINO Android APK · run #938](https://github.com/NINO-MARIO/NINO/actions/runs/51064091908)
- Workflow conclusion: success.
- Static checks and tests: success.
- NDS core WASM build and engine probe: success.
- OTA web bundle: success, signed, verified and published as [web-1f60968](https://github.com/NINO-MARIO/NINO/releases/tag/web-1f60968).
- Android APK: SKIPPED by the build planner (documentation-only lane contract).
- Android local unit tests (PR only): SKIPPED on this push event.
- Interpretation: latest main workflow passed and a new OTA web bundle was published; no new APK was built from this SHA.

## Browser integration for the same merge

- Workflow: [บ้านของ Claude: แจ้งเตือนสถานะรีโป · run #1719](https://github.com/NINO-MARIO/NINO/actions/runs/51064091698)
- Source SHA: 1f60968e245a42340aeae0fde2e3d0409fa8434c.
- House job: success.
- Terminal Agent browser integration: success.

## Lane PR merge checkpoints

| PR | Merge commit | Main workflow | House / Browser workflow | Result |
|---|---|---|---|---|
| [#332 Claude House](https://github.com/NINO-MARIO/NINO/pull/332) | 9937cf59875f1867a67a1160754f1e26c107e272 | [#936](https://github.com/NINO-MARIO/NINO/actions/runs/51063136033) | [#1717](https://github.com/NINO-MARIO/NINO/actions/runs/51063135904) | All required jobs success; OTA published; APK skipped |
| [#334 ChatGPT Tools](https://github.com/NINO-MARIO/NINO/pull/334) | 1f60968e245a42340aeae0fde2e3d0409fa8434c | [#938](https://github.com/NINO-MARIO/NINO/actions/runs/51064091908) | [#1719](https://github.com/NINO-MARIO/NINO/actions/runs/51064091698) | All required jobs success; OTA published; APK skipped |

## Published OTA web bundle

- Release: [NINO web v1.0.1 · run 938](https://github.com/NINO-MARIO/NINO/releases/tag/web-1f60968).
- Tag: `web-1f60968`.
- Source SHA: `1f60968e245a42340aeae0fde2e3d0409fa8434c`.
- Assets:
  - [bundle.json](https://github.com/NINO-MARIO/NINO/releases/download/web-1f60968/bundle.json) — 400 bytes; SHA-256 `432c14a2c2165b59cbd7e341df5d5bb149b363a2a653c67badb5cc8ace63bf84`.
  - [bundle.json.sig](https://github.com/NINO-MARIO/NINO/releases/download/web-1f60968/bundle.json.sig) — 512 bytes; SHA-256 `8eb539912e71b2a9d3ff7b3cc77478fbf1b1cb9739a4aadd52c36dec8cea991f`.
  - [web-bundle.zip](https://github.com/NINO-MARIO/NINO/releases/download/web-1f60968/web-bundle.zip) — 36,152,882 bytes; SHA-256 `a7c78bf39c10f43ef245dc6728599ab439be3137e6b7624731bb7fb647a42990`.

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
