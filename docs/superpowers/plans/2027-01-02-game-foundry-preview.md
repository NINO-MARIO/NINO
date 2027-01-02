# Game Foundry Stage 2 — Offline Preview Implementation Plan

> **Execution:** inline in the existing Game Foundry PR branch; no new PR or independent reviewer queue. Tasks use test-first changes and exact-head GitHub Actions evidence.

**Goal:** Give NINO a small, offline, touch-friendly scene preview that renders the existing declarative Game Scene v1 contract without executing generated code.

**Architecture:** A pure JavaScript isometric SVG renderer consumes validated Scene Core snapshots. A separate, data-only preview screen is reached from the existing intro lobby using a query route; the screen accepts editable JSON, validates it, and displays a revision-bound SVG Blob. The existing service worker already discovers local scripts from index.html, so no new cache service or infrastructure is needed.

**Tech Stack:** Existing JavaScript, JSON Scene Core, SVG, Blob URLs, existing GitHub Actions/Playwright. No package or runtime dependency.

**Spec:** `docs/NINO_AGENT_NATIVE_GAME_ENGINE.md` — Stage 2 Preview.

## Global Constraints

- Repository-only work on `nino/agent-native-game-foundry-2027-01-02`; never write to `main`.
- Preserve the current Scene v1 schema and Scene Core CAS/validation contract.
- No arbitrary JS/Python/shell, eval, Function constructor, external assets, CDN, network fetch, or new dependency.
- Keep the renderer deterministic, bounded, offline-capable and safe for Android WebView.
- Stage 2 is a static preview only: no game loop, animation/physics simulation, project persistence, export, or Orchestrator tool wiring.
- Avoid active shared paths from PR #565/#554 (`chat.html`, `tools/test/web.test.js`) and #572/#573 (root `tools/file-roles.json`); use the existing Game Foundry registry shard and the lobby entrypoint.

## Approaches

1. **Extend the status SVG dashboard renderer:** rejected because its contract is charts/maps/pixel grids, not scene geometry, transforms, parent hierarchies or materials. Coupling scene rendering to evidence dashboards would blur ownership.
2. **Canvas 2D renderer:** lightweight and offline, but raster-only output makes deterministic SVG inspection and safe embedding less direct.
3. **Dedicated data-only isometric SVG renderer (selected):** pure, deterministic, crisp at phone sizes, easy to test, and requires no GPU, CDN or third-party package. The existing dashboard renderer remains unchanged.

## Review Focus

- Hostile names/labels and XML-sensitive characters must remain text, never markup or attributes.
- Invalid, oversized, non-finite, or unsupported scene data must fail closed with bounded diagnostics.
- Parent transforms and Euler rotation in radians must be applied consistently.
- Large geometry/segment counts must not create unbounded SVG output or stall a phone.
- Offline entry, Blob URL replacement/cleanup, Escape/back navigation, and narrow viewport layout must remain reliable.

## Task 1: Renderer contract (RED)

**Files:** Modify `tools/test/intro-lobby.test.js`; create this plan.  
**Interface:** `renderSvg(scene, options?)` returns `{ok, errors, svg, width, height, sceneRevision, nodeCount, renderedNodeCount, notes}`.

- [ ] Add regression assertions for deterministic empty/non-empty scenes, all six v1 primitives, parent transforms, radians, invalid scenes, hostile labels, output bounds and fixed viewport limits.
- [ ] Run the trusted browser regression and confirm it fails because the renderer is absent.

## Task 2: Offline renderer (GREEN)

**Files:** Create `game-foundry/scene-preview.js`; update the Game Foundry role/admission shards.
- [ ] Validate with `NINOGameSceneCore.validateScene`, canonicalize input, and render only allowlisted SVG primitives.
- [ ] Support box, sphere, cylinder, cone, plane, torus, plus non-executable camera/light/marker indicators.
- [ ] Apply parent transforms and XYZ Euler radians; use a fixed isometric orthographic camera and bounded geometry tessellation.
- [ ] Re-run the focused regression and verify the full static/web suite on the new exact SHA.

## Task 3: Preview surface and offline launcher

**Files:** Modify `index.html`, `js/intro-lobby.js`, `tools/test/intro-lobby.test.js`; create `game-foundry/preview-ui.js`.
- [ ] Add a secondary Game Foundry entry to the existing lobby; use `?game-foundry=1` to show the preview screen without changing the normal intro flow.
- [ ] Provide sample scene, editable JSON, validate/preview, error feedback and a return link. Use DOM text APIs and Blob URLs; never inject user text as HTML.
- [ ] Keep UI mobile-first and label the static-preview limitations. Do not save user content or claim project persistence.
- [ ] Verify launcher → preview → edit → invalid input → back in Playwright at 390 px, with no external requests or page errors.

## Task 4: Offline delivery and exact-head verification

**Files:** Modify `.github/workflows/house-notify.yml`, `docs/NINO_AGENT_NATIVE_GAME_ENGINE.md`, `tools/file-roles.d/game-foundry.json`, and `tools/script-admission.d/game-foundry-scene-core.json`.
- [ ] Run the existing lobby/preview browser regression in the existing Terminal Agent browser integration job; do not create a new workflow lane.
- [ ] Confirm index.html's local script list is already consumed by the service worker's existing precache discovery; do not add a second cache mechanism.
- [ ] Run Actionlint/zizmor through the existing workflow-quality gate, Android static/tests, browser integration, security and trusted admission on the final exact head.
- [ ] Update architecture truth to distinguish implemented preview from unimplemented 3D/WebGL, gameplay, persistence, export and agent integration.

## Council checkpoint — entry decision

- **Raven:** Keep one Scene Core owner; renderer is a read-only consumer of the same v1 contract.
- **Lumen:** Main `c5d1f6a89a04ab4a5f33657d1099984ff0ad15f3`; PR #574 head `33f191cde243fd2d39e29e117c5fc4316874b056`. Avoid known shared paths with active PRs.
- **Vesper:** Reuse the existing lobby and service-worker discovery; implement renderer, then UI, then exact-head checks.
- **Kiro:** Attack XML injection, prototype-sensitive JSON, excessive tessellation, transform cycles, offline cache gaps and stale preview revisions.
- **NINO:** Decision `continue`; repository-only scope, no Dots handoff available, no external infrastructure or production changes.
