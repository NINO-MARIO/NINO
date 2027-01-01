# Immediate checkpoint correction — 2027-01-01

- `snapshot_main_sha`: `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`; `observed_at`: `2027-01-01T08:33:40.313Z`; open PR count: 5.
- #556 head `d4f289e319492db83d725b50609415647351647a`, current-main compare ahead (49 ahead / 0 behind; merge-base `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`): **15/15 required checks success**, 0 failed, 0 skipped, 0 pending.
- #559 head `415aa03608e0481ed5a590237f4a0512b1397462`, current-main compare ahead (81 ahead / 0 behind; merge-base `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`): **13/15 required checks success**, 1 pending, 1 skipped, 0 failed. Latest exact-head Android APK is in progress; NDS core, full six-check NDS matrix, static, CodeQL, Script Filter and Trusted-base admission succeeded. Terminal Agent browser integration's latest duplicate is still skipped from `pull_request_target`, although the actual `pull_request` job remains in progress. No complete pass.
- #560 head is now `bcc4c81c3b31048919560dc2272bdd1a059a3ef8` after this checkpoint update; current-main compare ahead (20 ahead / 0 behind; merge-base `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`). The previous **9/9** required checks were on the old head `a6ca3ac7dcf8ddd6f9aa10b2785da15a6ba0d459`; they are stale for the new head. New exact-head checks for `bcc4c81c3b31048919560dc2272bdd1a059a3ef8`: not all check names have appeared yet. Revalidate before any merge decision.
- #554 remains diverged against current main: ahead 39 / behind 2; hold for dependency and shared `tools/file-roles.json` collision reconciliation. #562 remains diverged: ahead 3 / behind 2; personal-letter publication is not authorized; do not merge.
- No merge occurred. Main remains `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`. The local Merge Guard CLI remains NOT RUN because no host checkout/GitHub CLI is available. The base-SHA mismatch and duplicate-check ordering defects remain blockers; do not bypass or treat `mergeable=true` as a pass.
- No new PRs, Issues, external deployments, paid services, physical-device tests, or Dots tasks were created/performed. Generated `NOW.md` was not hand-edited.

---

# PR validation checkpoint — 2027-01-01

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`; `observed_at`: `2027-01-01T08:33:05.707Z`.
- Main application/source build remains the verified source SHA `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c` with the existing GitHub prereleases recorded below. No new main-source APK or OTA artifact was produced in this session; no physical ARM64 device install/upgrade was performed.
- PR #556 exact head `d4f289e319492db83d725b50609415647351647a`: 23 latest named check runs succeeded; required Android APK and NDS browser/security matrix are included. Optional OTA is skipped. No post-merge artifact is claimed.
- PR #559 exact head `415aa03608e0481ed5a590237f4a0512b1397462`: 21 latest named checks succeeded, 1 remain in progress, and 3 latest named check is skipped. Static tests and trusted admission succeeded after the provider-argument forwarding repair. NDS browser/security matrix succeeded; Android APK, nds-core Rust and Terminal Agent browser integration remain in progress. A separate later `pull_request_target` skipped Terminal Agent check-run currently outranks the active PR run under the Merge Guard timestamp algorithm. OTA web bundle is optional and skipped. No APK release/artifact is claimed for this PR head.
- PR #560 exact head `a6ca3ac7dcf8ddd6f9aa10b2785da15a6ba0d459`: 12 latest named check runs succeeded; optional OTA is skipped. The current checkpoint update changes its head and will require a new exact-head CI cycle.
- PR #554 is stale/diverged against live main (ahead 39, behind 2); do not reuse old build evidence for merge.
- PR #562 is documentation-only but includes a personal letter; no publication authorization is recorded. Do not merge or publish it.
- Merge Guard CLI was NOT RUN: host checkout/GitHub CLI are unavailable. Current PR metadata base SHA is historical `e70c843480ce74a7ce468a3538f42c601a1b9951`, while live main is `297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c`; no guard pass or merge is claimed.
- No external Render/Neon deployment, production database change, signing change, or paid service provisioning occurred.

---

# Latest verified build — 2027-01-01 (post-merge PR #557)

- Repository: NINO-MARIO/NINO.
- snapshot_main_sha and application/source SHA: 297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c.
- Workflow: NINO Android APK, run 3529 (https://github.com/NINO-MARIO/NINO/actions/runs/53105247899), event push, head SHA 297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c, completed success.
- Android APK build/validation and OTA web bundle jobs: success. This is CI build/release evidence only; no physical ARM64 device installation or upgrade was performed.
- Android APK prerelease apk-3529 (https://github.com/NINO-MARIO/NINO/releases/tag/apk-3529), target commit 297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c, prerelease=true.
  - NINO.apk (https://github.com/NINO-MARIO/NINO/releases/download/apk-3529/NINO.apk) — 70,448,259 bytes; SHA-256 3adff8cf501e1eed0efc304b845c3defe2754bacae71057d7d147bfab2e4e427.
  - apk.json (https://github.com/NINO-MARIO/NINO/releases/download/apk-3529/apk.json) — 514 bytes; SHA-256 ba74ab62294df4ff12c6bae3fa3577e9b8b40c6f6a4391cfab21f196bbaa7d8f.
- OTA web prerelease web-297a55f (https://github.com/NINO-MARIO/NINO/releases/tag/web-297a55f), target commit 297a55fe6d9ab1cbcbc04c61992a475c0ddeff3c, prerelease=true.
  - web-bundle.zip (https://github.com/NINO-MARIO/NINO/releases/download/web-297a55f/web-bundle.zip) — 35,073,540 bytes; SHA-256 7c80675c2b78ddaadfe3c912cb1ab1a457e2221cd2608b646372f9a6a20afd64.
  - bundle.json (https://github.com/NINO-MARIO/NINO/releases/download/web-297a55f/bundle.json) — 394 bytes; SHA-256 86491962c1a7cfee0bdf53de9dee9b4f1a51e0b0721010cfd8f9100d32932d9d.
  - bundle.json.sig (https://github.com/NINO-MARIO/NINO/releases/download/web-297a55f/bundle.json.sig) — 512 bytes; SHA-256 c9aba2b8eccaf57510388170ad36b9227404dedc0fe51901df88780a8a7ca7a2.
- Both artifacts are GitHub prereleases, not stable releases. No Render/Neon deployment or production data change occurred.
- Model boundary: do not claim a trained MiM model was embedded unless tools/model-release.json and the build's exact model-verification evidence prove it. Physical-device install/upgrade remains NOT PERFORMED.
- Host shell/local checkout: NOT_AVAILABLE in this session. Build and release metadata were verified through GitHub workflow and release APIs.

---

# Latest verified application-source build — 2026-12-30 (PR #542 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `adce9df418b48e1ff6795b0d810506db65cb6463`; `observed_at`: `2026-12-30T07:28:11.682Z` (UTC).
- Application/source SHA: `adce9df418b48e1ff6795b0d810506db65cb6463` (PR #542 merge commit; PR #541 superseded).
- Workflow: [NINO Android APK · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819617), event `push`, head SHA `adce9df418b48e1ff6795b0d810506db65cb6463`, completed **success**.
- Static checks and tests: **success**.
- Native/WASM and MiM SystemOne tests: **success** in the post-merge validation workflow.
- Android local unit tests: **success**.
- Android APK build: **success**; APK validation and signer/production signing-key checks: **success**.
- APK artifact: `NINO-apk`, artifact ID `18220602045`, 63,387,303 bytes; Actions artifact ZIP digest `sha256:3277b1c53b5209c60a8ee7f9c8dc67ac2c2bba518a31fdf26899e8f3f29a0e1a`.
- APK prerelease: [`apk-3275`](https://github.com/NINO-MARIO/NINO/releases/tag/apk-3275), target commit `adce9df418b48e1ff6795b0d810506db65cb6463`.
  - [Direct `NINO.apk`](https://github.com/NINO-MARIO/NINO/releases/download/apk-3275/NINO.apk) — 70,376,383 bytes; SHA-256 `e31b64f0e6cbc3de28e07a5d55def18941b552ca254f7f3b278afa72ed9f47f1`.
  - [`apk.json`](https://github.com/NINO-MARIO/NINO/releases/download/apk-3275/apk.json) — 514 bytes; SHA-256 `fe235a9ad8d72e316cdcc318bfefc0abf3e9ca22bf400fc93dd850697cff342b`.
- OTA web prerelease: [`web-adce9df`](https://github.com/NINO-MARIO/NINO/releases/tag/web-adce9df), target commit `adce9df418b48e1ff6795b0d810506db65cb6463`.
  - [`web-bundle.zip`](https://github.com/NINO-MARIO/NINO/releases/download/web-adce9df/web-bundle.zip) — 35,001,983 bytes; SHA-256 `c577cf18ae414fee3d2f35a57d4da5428b86626e2f198edeff78489adca7c51f`.
  - [`bundle.json`](https://github.com/NINO-MARIO/NINO/releases/download/web-adce9df/bundle.json) — 418 bytes; SHA-256 `611d588f5430d9b10c68fa24e168f3c1a5241b561df112e2d0c51ec31514113f`.
  - [`bundle.json.sig`](https://github.com/NINO-MARIO/NINO/releases/download/web-adce9df/bundle.json.sig) — 512 bytes; SHA-256 `895c68787953d3b2359c2b039f969ad51123af3da313efcb5e9e07228288b120`.
- Other post-merge workflows on the same source SHA:
  - [Browser, Security and Service Lab · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819620): **success**.
  - [Required CodeQL · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819667): **success**.
  - [Repository Intelligence Tests · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819605): **success**.
  - [GitHub Workflow Quality · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819627): **success**.
  - [House / Doraemon · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819635): **success**.
  - [PR Freshness Watchdog · run #3275](https://github.com/NINO-MARIO/NINO/actions/runs/52701819636): **success**; open-PR inventory zero.
- Emulator validation: **NOT RUN / not evidenced** for this exact source SHA in the inspected push-run inventory. Physical ARM64 phone install/upgrade: **NOT PERFORMED**. A successful signed APK build does not prove physical-device installation or upgrade.
- Model boundary: `tools/model-release.json` has no verified `mim-trained` release entry. The workflow's trained-model guard passed without a base-model fallback; do not claim that a trained MiM model was embedded or published.
- Release status: APK and OTA releases are GitHub **prereleases**, not stable releases.
- Host shell/local checkout: **NOT_AVAILABLE** in this session. CI and release metadata were verified through GitHub.
- Checkpoint documentation delta: a separate docs-only PR updates `TASK_STATE.md` and `BUILD_STATE.md`; it does not alter application source or imply a rebuild.

---

## Latest verified application-source build — 2026-12-29 (PR #535 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `17c1f36259b64596c3828531e6c3dbd13200f879`; `observed_at`: `2026-12-29T12:58:00Z` (UTC).
- Application/source SHA: `17c1f36259b64596c3828531e6c3dbd13200f879` (PR #535 merge commit).
- Workflow: [NINO Android APK · run #3064](https://github.com/NINO-MARIO/NINO/actions/runs/52523156176) — event `push`, head SHA `17c1f36259b64596c3828531e6c3dbd13200f879`, completed **success**.
- Build Planner and deliverables: OTA web bundle **success/published**; Android APK **success/published**. All five jobs in this workflow completed successfully.
- Static checks and tests: **success**. NDS Rust native tests, NDS WebAssembly build/browser binding, MiM Rust lexicon tests and JS↔Rust/WASM parity passed.
- OTA web prerelease: [`web-17c1f36`](https://github.com/NINO-MARIO/NINO/releases/tag/web-17c1f36), target commit `17c1f36259b64596c3828531e6c3dbd13200f879`.
  - [`web-bundle.zip`](https://github.com/NINO-MARIO/NINO/releases/download/web-17c1f36/web-bundle.zip) — 34,917,903 bytes; SHA-256 `99ea04405792f2175c950be5c289599a592f38bcda6d4f99b612ee44b2696215`.
  - [`bundle.json`](https://github.com/NINO-MARIO/NINO/releases/download/web-17c1f36/bundle.json) — 416 bytes; SHA-256 `7724271cfe6136853489c0cae3202f0481bbba60ead2d88e868775d0a529602f`.
  - [`bundle.json.sig`](https://github.com/NINO-MARIO/NINO/releases/download/web-17c1f36/bundle.json.sig) — 512 bytes; SHA-256 `fad7df0de7aa0885da91c9122787b670a7f8583b704b40245e674bc3094657e4`.
- Android APK prerelease: [`apk-3064`](https://github.com/NINO-MARIO/NINO/releases/tag/apk-3064), target commit `17c1f36259b64596c3828531e6c3dbd13200f879`.
  - [`NINO.apk`](https://github.com/NINO-MARIO/NINO/releases/download/apk-3064/NINO.apk) — 70,291,987 bytes; SHA-256 `3367ff8c4f2279f18e02078ee7b12c22080c14fea829499044a3bac23ea31dad`.
  - [`apk.json`](https://github.com/NINO-MARIO/NINO/releases/download/apk-3064/apk.json) — 514 bytes; SHA-256 `ca7039e5842490f7139bce44fe1d276fdc6bf464f420183e59163bcf788cb77b`.
- Other post-merge workflow outcomes on the same source SHA:
  - [Browser, Security and Service Lab · run #1106](https://github.com/NINO-MARIO/NINO/actions/runs/52523155257): **success** (Chromium, Firefox, WebKit, real Rust-core browser integration, Java/Kotlin CodeQL, Docker service connectivity, Trivy).
  - [Required CodeQL · run #1234](https://github.com/NINO-MARIO/NINO/actions/runs/52523155806): **success**.
  - [Repository Intelligence Tests · run #255](https://github.com/NINO-MARIO/NINO/actions/runs/52523155600): **success**.
  - [House / Doraemon · run #4900](https://github.com/NINO-MARIO/NINO/actions/runs/52523155362): **success**.
  - [PR Freshness Watchdog · run #2090](https://github.com/NINO-MARIO/NINO/actions/runs/52523156106): **success**.
  - Duplicate `NINO Realtime Status Bot` push run `52523155348`: **cancelled**, not a pass. The Doraemon report job in the House run succeeded.
- Emulator validation: **NOT RUN / not evidenced** for this exact source SHA in the inspected push-run inventory. Physical ARM64 device install/upgrade: **NOT PERFORMED**. CI build/signing/publication does not establish real-device installation or upgrade behavior.
- Build output status: both releases are GitHub **prereleases**, not stable releases.
- Host shell/local checkout: **NOT_AVAILABLE** in this session. Build/test evidence came from GitHub Actions; release names, assets, sizes and SHA-256 digests were checked against GitHub release metadata.
- Checkpoint documentation delta: [PR #536](https://github.com/NINO-MARIO/NINO/pull/536), branch `docs/post-merge-svg-checkpoint-2026-12-29`, updates only `TASK_STATE.md` and `BUILD_STATE.md`; it does not imply a new application build.
- This is an application-source build checkpoint.

## Latest verified application-source build — 2026-12-28 (PR #524 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `f38e31a93905deb97eee5c22afe6f20ef83e7b5e`; `observed_at`: `2026-12-28T06:50:07.075Z` (UTC).
- Application/source SHA: `f38e31a93905deb97eee5c22afe6f20ef83e7b5e` (PR #524 merge commit).
- Workflow: [NINO Android APK · run #2734](https://github.com/NINO-MARIO/NINO/actions/runs/52241410092) — event `push`, head SHA `f38e31a93905deb97eee5c22afe6f20ef83e7b5e`, completed **success**.
- Build Planner: `web=true`, `apk=true`; both deliverables were built, verified, and published.
- Static checks and tests: **success**. MiM native Rust tests and Rust/WASM build/parity passed; NDS Rust/WASM build and browser integration passed.
- OTA web bundle: signed, phone-equivalent verification passed, and published as prerelease [`web-f38e31a`](https://github.com/NINO-MARIO/NINO/releases/tag/web-f38e31a).
  - [`web-bundle.zip`](https://github.com/NINO-MARIO/NINO/releases/download/web-f38e31a/web-bundle.zip) — 34,849,683 bytes; SHA-256 `20bcc38efe89089db458f79cde3ec42215ca5844e96e022db50826cfa94bd167`.
  - [`bundle.json`](https://github.com/NINO-MARIO/NINO/releases/download/web-f38e31a/bundle.json) — 421 bytes; SHA-256 `33eb9e9f9aadd5267479e094ec24476ae514489b625714415c0b6f5bdf263de7`.
  - [`bundle.json.sig`](https://github.com/NINO-MARIO/NINO/releases/download/web-f38e31a/bundle.json.sig) — 512 bytes; SHA-256 `e98e1c455dbd449b255137f4b865289d3b17aef164a7ae57829d2d0837a41c48`.
  - Actions artifact `NINO-web-bundle`, ID `18028017472`, 34,578,812 bytes; this is the Actions artifact ZIP size, not the standalone web-bundle ZIP size.
- Android APK: **success**, including web asset embedding, shared Rust/WASM build and parity, signing-key restore/requirement, Android local unit tests, release build, APK compatibility/signer validation, metadata generation, artifact upload, and publication.
  - Immutable prerelease: [`apk-2734`](https://github.com/NINO-MARIO/NINO/releases/tag/apk-2734).
  - Direct APK: [`NINO.apk`](https://github.com/NINO-MARIO/NINO/releases/download/apk-2734/NINO.apk) — 65,442,200 bytes; SHA-256 `4ea690ea66bd678b471492b257e164d50afe11bb448ed52bc45698ec0a53234e`.
  - Metadata asset: [`apk.json`](https://github.com/NINO-MARIO/NINO/releases/download/apk-2734/apk.json) — 513 bytes; SHA-256 `ee217ec6d81f32da68bf9be75575724582d6ef186b2202c27366a98a95d906fb`.
  - Actions artifact `NINO-apk`, ID `18027838784`, 60,913,457 bytes; this is the Actions artifact ZIP size, not the direct APK size.
  - The separate PR-only Android local-unit-test check was skipped on this push event; the APK workflow's own Android local-unit-test step succeeded.
- Post-merge workflows on this exact source SHA:
  - [NINO Android APK run #2734](https://github.com/NINO-MARIO/NINO/actions/runs/52241410092): success; OTA and APK published.
  - [Required CodeQL run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410109): success.
  - [NINO Browser, Security and Service Lab](https://github.com/NINO-MARIO/NINO/actions/runs/52241410191): success.
  - [House / Terminal Agent run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410200): success.
  - [PR Freshness Watchdog run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410162): success; zero open PRs.
  - [Flux-Sim run](https://github.com/NINO-MARIO/NINO/actions/runs/52241410146): success; API 34 and API 35 emulator runtime tests and screenshot collection succeeded.
- Emulator validation: API 34 and API 35, x86_64, **success**. Physical-device validation: **NOT PERFORMED**. CI/emulator success does not prove installation or upgrade on a physical ARM64 phone, data preservation, or real-device behavior.

## How every AI/agent must interpret build status

--- 

# NINO Build State

## Historical verified application-source build — 2026-12-28 (PR #522 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `f54a36ec6d0023790af65104031063e2fcd700d6`; `observed_at`: `2026-12-28T05:49:04.277Z` (UTC).
- Application build source SHA: `f54a36ec6d0023790af65104031063e2fcd700d6` (PR #522 merge commit).
- Workflow: [NINO Android APK · run #2721](https://github.com/NINO-MARIO/NINO/actions/runs/52233285731) — event `push`, head SHA `f54a36ec6d0023790af65104031063e2fcd700d6`, completed successfully.
- Build Planner: `web=true`, `apk=true`; both deliverables were built and verified.
- Static checks and tests: success.
- Rust/WASM: native Rust tests, NDS Rust/WASM build and browser bind, MiM Rust/WASM build, JavaScript↔Rust lexicon parity, and NDS Rust browser integration: success.
- OTA web bundle: signed, phone-equivalent verification passed, and published as [`web-f54a36e`](https://github.com/NINO-MARIO/NINO/releases/tag/web-f54a36e).
  - [`web-bundle.zip`](https://github.com/NINO-MARIO/NINO/releases/download/web-f54a36e/web-bundle.zip) — 34,846,825 bytes; SHA-256 `bda3c86236d9cabb30b8897906df5b2c753b4352f46bf8b4d20399a8fedb8f91`.
  - [`bundle.json`](https://github.com/NINO-MARIO/NINO/releases/download/web-f54a36e/bundle.json) — 391 bytes; SHA-256 `507f22104ffb0303a6b8aee5d6d65c18113447e7e424b63b75ae6accb0cdaae6`.
  - [`bundle.json.sig`](https://github.com/NINO-MARIO/NINO/releases/download/web-f54a36e/bundle.json.sig) — 512 bytes; SHA-256 `56abaa6e53ee41c64c1213817b4be7bbf9de13eb43db891ee9c10c1cae870c3c`.
  - Actions artifact `NINO-web-bundle`, ID `18025337066`, 34,575,776 bytes; artifact ZIP SHA-256 `1c4a29efbd3058f7fa82f01ae1bda4fa5c012f1ba9fd6bf4bb0918c40e908a7d`. This is the Actions artifact ZIP digest, not the standalone web-bundle ZIP digest.
- Android APK: success, including web asset embedding, signing-key restore/requirement, Android local unit tests, release build, APK compatibility/signer validation, metadata generation, artifact upload, and release publication.
  - Immutable release: [`apk-2721`](https://github.com/NINO-MARIO/NINO/releases/tag/apk-2721).
  - Direct APK: [`NINO.apk`](https://github.com/NINO-MARIO/NINO/releases/download/apk-2721/NINO.apk) — 65,439,328 bytes; SHA-256 `b42be18a13c8ca70870e0488e8699bbb6f62804d5f08cd08e866b023fd2e649f`.
  - Metadata asset: [`apk.json`](https://github.com/NINO-MARIO/NINO/releases/download/apk-2721/apk.json) — 513 bytes; SHA-256 `e29681697a0cceeaa79b2cb6b8d51fec5d699cabc9227fb1be668dac0fa75f8a`.
  - Actions artifact `NINO-apk`, ID `18024323358`, 60,910,658 bytes; artifact ZIP SHA-256 `0e479aea610f019bb25b264cacdc4244badd84f757f8bc312e3b07901f15b178`. This is the Actions artifact ZIP digest, not the APK file digest.
  - The PR-only Android local-unit-test check was skipped on the post-merge push; the APK job's own Android local-unit-test step ran and passed.
- Post-merge workflows on this exact source SHA:
  - [NINO Android APK run #2721](https://github.com/NINO-MARIO/NINO/actions/runs/52233285731): success.
  - [Required CodeQL run](https://github.com/NINO-MARIO/NINO/actions/runs/52233285697): success.
  - [NDS Browser, Security and Service Lab](https://github.com/NINO-MARIO/NINO/actions/runs/52233285780): success.
  - [Workflow Quality](https://github.com/NINO-MARIO/NINO/actions/runs/52233285747): success.
  - [House / Terminal Agent](https://github.com/NINO-MARIO/NINO/actions/runs/52233285692): success.
  - [PR Freshness Watchdog](https://github.com/NINO-MARIO/NINO/actions/runs/52233285741): success; zero open application PRs.
  - [Flux-Sim](https://github.com/NINO-MARIO/NINO/actions/runs/52233285804): API 34 and API 35 emulator jobs completed successfully, including runtime checks and screenshot collection.
- Emulator validation: API 34 and API 35, x86_64, success. Physical-device validation: **NOT PERFORMED**. CI/emulator success does not prove installation or upgrade on a physical ARM64 phone, data preservation, or real-device behavior.
## How every AI/agent must interpret build status

---

## Historical verified application-source build — 2026-12-27 (PR #508 merge)

- Repository: `NINO-MARIO/NINO`.
- `snapshot_main_sha`: `8c5ba2879d821e28f1700e7fb44543582aa64b3e`; `observed_at`: `2026-12-27T03:22:54.485Z` (UTC).
- Application build source SHA: `8c5ba2879d821e28f1700e7fb44543582aa64b3e` (PR #508, the last application-code merge). PR #513 contains the operational checkpoint refresh and main-anchored policy documentation only; it does not change application build inputs. Fetch live `main` for the current branch SHA.
- Workflow: [NINO Android APK · run #2459](https://github.com/NINO-MARIO/NINO/actions/runs/52048867365) — event `push`, head SHA `8c5ba2879d821e28f1700e7fb44543582aa64b3e`, completed successfully.
- Build Planner: `web=true`, `apk=true`; both deliverables were built and verified.
- Static checks and tests: success. NDS Rust native/WASM core build: success.
- OTA web bundle: signed, verified and published as [web-8c5ba28](https://github.com/NINO-MARIO/NINO/releases/tag/web-8c5ba28); [web-latest](https://github.com/NINO-MARIO/NINO/releases/tag/web-latest) advanced to this release.
  - Assets: `web-bundle.zip` (34,746,985 bytes), `bundle.json` (409 bytes), `bundle.json.sig` (512 bytes).
  - Signature validation: valid; bundle ZIP integrity check: passed; unpacked 2,109 files / 54,687,253 bytes.
  - Actions artifact `NINO-web-bundle`: 34,477,563 bytes; artifact ZIP SHA-256 `e4f1a6a7aaafc62fb1fafcd62e0ac6fea93735ada1206fd8d0801c266f29ba08`. This is the Actions artifact ZIP digest, not the standalone web-bundle ZIP digest.
- Android APK: success, including the APK job's own Android local unit tests, release build, compatibility/signer validation, metadata generation, artifact upload and release publication.
  - Immutable build archive: [apk-2459](https://github.com/NINO-MARIO/NINO/releases/tag/apk-2459). Moving pointer: [nino-latest](https://github.com/NINO-MARIO/NINO/releases/tag/nino-latest) (may advance on later builds).
  - Immutable asset: [NINO.apk from run #2459](https://github.com/NINO-MARIO/NINO/releases/download/apk-2459/NINO.apk) — 65,338,367 bytes.
  - APK SHA-256: `f3f51049191fc4cf615f615a1d2ebc48a7bfdbe017ff412960af61e3454e9f9d`.
  - Version `1.0.1`; versionCode `6459`; bridge API `9`; applicationId `app.nino`; minSdk 26; targetSdk 34; native ABI `arm64-v8a`; signed: true.
  - Signer SHA-256: `4A3BC764382113A1B33A0B838CB138A0875DA579A0AD785D12420FCE368754A4`.
  - The separate PR-only Android local-unit-test job was skipped on this push, but the APK job's own Android local-unit-test step succeeded.
- Post-merge workflows on this exact source SHA:
  - [NINO Android APK run #2459](https://github.com/NINO-MARIO/NINO/actions/runs/52048867365): success.
  - [Required CodeQL run #656](https://github.com/NINO-MARIO/NINO/actions/runs/52048867300): success.
  - [NDS Browser, Security and Service Lab run #747](https://github.com/NINO-MARIO/NINO/actions/runs/52048867252): success.
  - [Workflow Quality run #473](https://github.com/NINO-MARIO/NINO/actions/runs/52048867177): success.
  - [House / Terminal Agent run #3411](https://github.com/NINO-MARIO/NINO/actions/runs/52048867260): success.
  - [PR Freshness Watchdog run #1320](https://github.com/NINO-MARIO/NINO/actions/runs/52048867185): success; zero open PRs.
- Scope of this section: it records the latest build corresponding to an application-source change. A docs-only state commit may trigger an identical main APK/OTA workflow run without changing application inputs; consult live Actions for the latest workflow run, but do not create another state-only PR solely to record that redundant docs-triggered build.
- Physical-device validation: NOT PERFORMED. CI build/signing/ABI validation does not prove installation or upgrade on a physical ARM64 phone, data preservation, or runtime behavior.
## How every AI/agent must interpret build status

- Read this newest section first, then inspect live GitHub workflow runs and release assets for the exact current `main` SHA.
- `success`, `failure`, `skipped`, `cancelled`, `queued`, and `not run` are distinct states. A skipped APK job is never an APK build.
- OTA and APK are separate deliverables. An OTA success cannot be used as evidence of an APK build; an APK success cannot be used as evidence of a physical-device install.
- Compare the APK metadata SHA-256 with the downloaded asset before asserting artifact identity. Do not confuse the Actions artifact ZIP digest with the APK file digest.
- Dated sections below are retained history. They must never override this current section or live GitHub evidence.

---

> Build evidence snapshot. Update after every main merge and build transition. Every claim must identify the exact source SHA. A skipped job is not a build.

## Historical main workflow — PR #338 / run #952 (superseded 2026-12-26)

- Repository: NINO-MARIO/NINO
- Source SHA: 38b97d659c695eb2542a71b0b06a9e747c896d28 (PR #338 merge commit).
- Workflow: [NINO Android APK · run #952](https://github.com/NINO-MARIO/NINO/actions/runs/51074097860)
- Workflow conclusion: success.
- Static checks and tests: success.
- NDS core WASM build and engine probe: success.
- OTA web bundle: success, signed, verified and published as [web-38b97d6](https://github.com/NINO-MARIO/NINO/releases/tag/web-38b97d6).
- Android APK: SKIPPED by the build planner (the merge changed web JavaScript/tests and metadata, not Android packaging inputs).
- Android local unit tests (PR only): SKIPPED on this push event.
- Interpretation: latest main workflow passed and a new OTA web bundle was published; no new APK was built from this SHA.

## Browser integration for the same merge

- Workflow: [บ้านของ Claude: แจ้งเตือนสถานะรีโป · run #1733](https://github.com/NINO-MARIO/NINO/actions/runs/51074097948)
- Source SHA: 38b97d659c695eb2542a71b0b06a9e747c896d28.
- House job: success.
- Terminal Agent browser integration: success.

## Lane and CIP merge checkpoints

| PR | Merge commit | Main workflow | House / Browser workflow | Result |
|---|---|---|---|---|
| [#332 Claude House](https://github.com/NINO-MARIO/NINO/pull/332) | 9937cf59875f1867a67a1160754f1e26c107e272 | [#936](https://github.com/NINO-MARIO/NINO/actions/runs/51063136033) | [#1717](https://github.com/NINO-MARIO/NINO/actions/runs/51063135904) | All required jobs success; OTA published; APK skipped |
| [#334 ChatGPT Tools](https://github.com/NINO-MARIO/NINO/pull/334) | 1f60968e245a42340aeae0fde2e3d0409fa8434c | [#938](https://github.com/NINO-MARIO/NINO/actions/runs/51064091908) | [#1719](https://github.com/NINO-MARIO/NINO/actions/runs/51064091698) | All required jobs success; OTA published; APK skipped |
| [#335 Project Intelligence/CIP](https://github.com/NINO-MARIO/NINO/pull/335) | 102668114c3fe614b7fbe68cfb3566e0f6d244ea | [#942](https://github.com/NINO-MARIO/NINO/actions/runs/51066187130) | [#1723](https://github.com/NINO-MARIO/NINO/actions/runs/51066187405) | All required jobs success; OTA published; APK skipped |
| [#336 Auto-route guard](https://github.com/NINO-MARIO/NINO/pull/336) | bcc7fa29cdf75d522fdb9ae4c94bfe28afab4116 | [#946](https://github.com/NINO-MARIO/NINO/actions/runs/51069093764) | [#1727](https://github.com/NINO-MARIO/NINO/actions/runs/51069093741) | All required main/browser jobs success; OTA published; APK skipped |
| [#337 State refresh](https://github.com/NINO-MARIO/NINO/pull/337) | 773b5a4df7bc7ff4bf4d78977dec01293426c120 | [#949](https://github.com/NINO-MARIO/NINO/actions/runs/51071097089) | [#1730](https://github.com/NINO-MARIO/NINO/actions/runs/51071096981) | Main success; House rerun success after initial MiM E2E timeout |
| [#338 Orchestrator ingress guard](https://github.com/NINO-MARIO/NINO/pull/338) | 38b97d659c695eb2542a71b0b06a9e747c896d28 | [#952](https://github.com/NINO-MARIO/NINO/actions/runs/51074097860) | [#1733](https://github.com/NINO-MARIO/NINO/actions/runs/51074097948) | Main and browser success; OTA published; APK skipped |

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

## Historical APK release — apk-920 (superseded 2026-12-26)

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


## Historical post-PR #444 build checkpoint — 2026-12-24

- Source SHA: `da97aef497845f1738ee808820af90bdf2a20616` (PR #444 squash merge; verified identical to live `main`).
- NINO Runtime Container: [run #21](https://github.com/NINO-MARIO/NINO/actions/runs/51548450547) — success, including Runtime regression and Docker container smoke tests.
- NINO Android APK workflow: [run #1571](https://github.com/NINO-MARIO/NINO/actions/runs/51548450231) — workflow completed successfully.
  - Static checks and tests: success.
  - NDS core WASM build and engine probe: success.
  - OTA web bundle: success, signed and published as [web-da97aef](https://github.com/NINO-MARIO/NINO/releases/tag/web-da97aef); `web-latest` was advanced by run #1571.
  - Android APK: SKIPPED by the build planner.
  - Android local unit tests (PR only): SKIPPED on this push event.
  - Artifact [NINO-web-bundle](https://github.com/NINO-MARIO/NINO/actions/runs/51548450231) uploaded; 35,969,538 bytes; SHA-256 `6d0bcec43e1c0657ad95b9baa56a5914a971365342374e0cba503e5746f0fef8`.
  - Additional artifacts: `nds-core-wasm` (604,184 bytes) and `nds-engine-wasm-probe` (1,832 bytes).
- Claude House notifier: [run #2520](https://github.com/NINO-MARIO/NINO/actions/runs/51548450110) — House and Terminal Agent browser integration both succeeded.
- Android APK release was not created by this run. The latest APK evidence remains the prior successful APK release until an APK job actually builds and publishes from a newer source SHA.
- These are GitHub-hosted CI/release results. They do not establish physical-device installation, a live Runtime host deployment, or a running Browserless service.
