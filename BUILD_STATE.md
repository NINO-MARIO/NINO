# NINO Build State

> Build evidence snapshot. Update after every main merge and build transition. Every claim must identify the exact source SHA. A skipped job is not a build.

## Latest verified main workflow

- Repository: NINO-MARIO/NINO
- Source SHA: 2896670e67977b5e8e8c3fffd2161249ee026b5d (PR #329 merge commit).
- Workflow: [NINO Android APK · run #927](https://github.com/NINO-MARIO/NINO/actions/runs/51056019412)
- Workflow conclusion: success.
- Static checks and tests: success.
- House: success.
- NDS core WASM build: success.
- NDS engine probe: success.
- OTA web bundle: success, signed, verified and published.
- Android APK: SKIPPED by the build planner (documentation/metadata-only change).
- Android local unit tests (PR only): SKIPPED on this push event.
- Interpretation: latest main workflow passed; no new APK was built from this SHA.

## Browser integration for the same merge

- Workflow: [บ้านของ Claude: แจ้งเตือนสถานะรีโป · run #1708](https://github.com/NINO-MARIO/NINO/actions/runs/51056019306)
- Source SHA: 2896670e67977b5e8e8c3fffd2161249ee026b5d.
- House job: success.
- Terminal Agent browser integration: success, including browser/web, OTA reboot, MiM UI, provider and Terminal Agent shell/read-only GitHub integration test steps.

## Published OTA web bundle

- Release: [NINO web v1.0.1 · run 927](https://github.com/NINO-MARIO/NINO/releases/tag/web-2896670).
- Tag: web-2896670.
- Assets:
  - [bundle.json](https://github.com/NINO-MARIO/NINO/releases/download/web-2896670/bundle.json) — 382 bytes; SHA-256 242c111f7eee1b63a089f45f8a4c2f42a4f8117ef735efe9571482f8abdf8c15.
  - [bundle.json.sig](https://github.com/NINO-MARIO/NINO/releases/download/web-2896670/bundle.json.sig) — 512 bytes; SHA-256 fde12725c62fb2a0cfdd1c89eee9998ce125d5324047ee6d5ab8a3860349e410.
  - [web-bundle.zip](https://github.com/NINO-MARIO/NINO/releases/download/web-2896670/web-bundle.zip) — 36,148,599 bytes; SHA-256 1bfe727b54662203f77ff890a0afc410fd848ba09d441c1bd67fe4731eb208d0.
- Workflow artifacts: NINO-web-bundle 35,769,702 bytes; nds-core-wasm 604,185 bytes; nds-engine-wasm-probe 1,833 bytes.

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
