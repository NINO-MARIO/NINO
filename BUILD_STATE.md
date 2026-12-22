# NINO Build State

> Build evidence snapshot. Update after every main merge that triggers CI, and whenever a build/artifact/release changes state. Always bind claims to the exact source SHA.

## Latest verified main workflow

- Repository: **NINO-MARIO/NINO**
- Main SHA at snapshot: **95c6fa4cd0f0fee23efe82ad4bae2ed1cd3a53f6**
- Workflow run: [NINO Android APK · run #921](https://github.com/NINO-MARIO/NINO/actions/runs/51049537269)
- Conclusion: workflow succeeded.
- Static checks/tests: passed.
- NDS core WASM probe/build: passed.
- OTA web bundle: passed and published.
- Android APK job: **skipped**.
- Android local unit test PR-only job: **skipped**.
- Interpretation: this push was documentation/operator-only. A skipped APK job is not an APK build and must not be reported as one.

## Latest verified APK release

- Workflow run: [NINO Android APK · run #920](https://github.com/NINO-MARIO/NINO/actions/runs/51049416899)
- APK job: success, including signing-key restore/requirement, Android local unit tests, APK build, APK validation, metadata summary, artifact collection and release publication.
- Source SHA built: **3d4421646b4390ce3b7ba8aaa9b87bb7ed652697** (PR #327 merge commit).
- Release: [NINO APK v1.0.1 · run 920](https://github.com/NINO-MARIO/NINO/releases/tag/apk-920)
- Asset: [NINO.apk](https://github.com/NINO-MARIO/NINO/releases/download/apk-920/NINO.apk) — 66,712,462 bytes.
- Asset SHA-256: **6652efd6516849f13b2ccc4a9823884be68b7bb88a9a29a682f7269282bae01a**.
- Metadata asset: [apk.json](https://github.com/NINO-MARIO/NINO/releases/download/apk-920/apk.json).
- The APK source SHA predates PR #328's documentation-only merge. The current main at this snapshot is **95c6fa4...**; do not describe the APK as byte-for-byte built from that later SHA.

## Validation boundaries

- CI Android local unit tests are not physical-device installation tests.
- No physical ARM64 device install/upgrade, existing-app data preservation, MiM persistence, app handoff, memory-pressure, or WebView renderer recovery is claimed here.
- A successful signed release does not prove that an APK installs correctly on every device.
- When a later main push skips APK, the latest published APK remains the last successful APK release above until a new APK workflow succeeds.

## Update protocol

For each build, record: workflow name/run number/URL, exact head_sha, each job conclusion, skipped jobs, artifact names and sizes, release tag/URL, APK asset URL and digest, and any device validation separately. If the workflow is still queued/in progress, say so. If the APK job is skipped or absent, do not claim a new APK was built.
