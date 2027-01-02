# NINO Agent-Native Game Foundry

**Status:** Research-backed architecture plus staged implementation. Stage 0 contract, Stage 1 Scene Core and Stage 2 offline static preview are implemented on PR #574's branch and are not yet merged to main. This is not yet a playable game engine.

## Decision

Evolve NINO toward an **agent-native game creation app**: the owner describes a game or object, the existing NINO Orchestrator turns that intent into a deterministic, editable project, the app previews the result, and the same agent can revise any named part without rebuilding the whole project by hand.

Use Clay Engine as the product/interaction reference, not as a dependency. As of 2026-12-28, Clay's own statement says its engine is closed source; its product is desktop-only today. Its agent-first TypeScript workflow, hot reload, native game loop, physics, animation, navigation, UI and automated playtesting are valuable design references, but copying or embedding its implementation is not an option under the published terms.

The implementation should be NINO-owned, local-first, zero-budget by default, Android/WebView-compatible, and progressively accelerated by the existing Rust/Blood/WASM work where profiling justifies it.

## Research findings

| Project | What is useful | Constraints / decision |
|---|---|---|
| [Clay Engine](https://clayengine.com/) / [docs](https://docs.clayengine.ai/) | Agent-first TypeScript authoring, Three-compatible scene APIs, hot reload, native game loop, physics, navigation, animation, UI and headless automation. | Closed source per its [open-source statement](https://blog.clayengine.com/open-source/); desktop-only currently. Learn from the workflow; do not vendor or depend on its private engine. |
| [Kiln](https://github.com/instruktlabs/kiln) | MIT-licensed code-authored geometry/material helpers, named parts, editable source revisions, parameter sweeps, rendered review, structural QA, GLB export, CLI/MCP/SDK. Strong reference for “AI edits the whole model by code”. | Node/Bun local toolchain, not an Android runtime. Its own [isolation notes](https://github.com/instruktlabs/kiln/blob/main/docs/isolation.md) explicitly say default local evaluation is not a security sandbox. Reuse concepts and study interfaces; do not execute untrusted model-authored JS in NINO's WebView or Orchestrator worker. |
| [Greenware](https://github.com/instruktlabs/greenware) | Successor direction to Kiln; Python SDK, MCP, agent skills, importer helpers, asset bundles and real-reader validation for Three.js/Godot/Blender/Unity/Unreal. | Python 3.11+ and WebGPU-capable preview environment; Blender optional. Useful as an asset-pipeline compatibility reference, not a direct Android embed. Verify the exact license/version before any code reuse. |
| [sand3d](https://github.com/Sandflow-ai/sand3d) | Apache-2.0; concise Python programs for named parts, solids, frames, joints and assemblies; deterministic procedural output and compact LLM-facing API. | Built over Blender `bpy`; Python/Blender execution is not a suitable on-device NINO runtime. Study its named-part and deterministic-program ideas. |
| [Procedura](https://github.com/SpatiaOS/Procedura) | MIT; MCP workflow that creates editable parametric programs part-by-part, adds materials, checks geometry and can produce motion/assembly outputs. | Setup installs Python, Blender and OpenSCAD; optional physics validation needs Isaac Sim. Not a lightweight Android dependency. |
| [AssetStudio](https://github.com/ling-kong-ran/AssetStudio) | Apache-2.0; MCP workflow across modeling, motion, VFX, audio and UI, with delivery bridges for Godot, Unity, Unreal and Blender. | Desktop/Python/Blender and optional image/model providers; larger than NINO's zero-cost mobile baseline. Use its delivery matrix as a reference, not as a runtime dependency. |
| [Godot Agent](https://github.com/aigengame/godot-agent) | Structured CLI/Skill/MCP automation, headless operations and live runtime control. | A Godot-specific adapter, not a replacement for NINO's own runtime. Evaluate as an optional export/test adapter later. |

Topic discovery covered GitHub's procedural-modeling, text-to-3D, blender-mcp, game-engine, game-development, game-assets and 3d topics. These topics contain hundreds or thousands of repositories; topic membership is discovery evidence, not proof of quality, maintenance, compatibility or license.

## Product architecture

### 1. One creator workflow, not another agent

Reuse the existing NINO Orchestrator, tool-capability gateway, task/evidence lifecycle and MiM context boundaries. Game Foundry is a domain capability and editor/runtime surface, not a new agent, queue, scheduler, model or memory system.

The owner remains the source of creative intent. The Orchestrator may plan and author within the active project scope, but it cannot widen permissions, run arbitrary host commands, or change unrelated repository/application files.

### 2. Source-first project format

Keep the editable source as the canonical artifact. Every scene entity and model part has a stable ID and human-readable name. Store transforms, geometry parameters, materials, parent-child relationships, animation tracks and physics metadata as versioned structured data. The v1 contract is `schemas/game-scene-v1.schema.json`.

The first authoring surface is declarative and data-only. Do not execute arbitrary model-generated JavaScript, Python, shell, shader code or plugins. A later typed gameplay language may be added only behind a separately reviewed capability boundary and a real isolation mechanism.

### 3. Build pipeline

1. **Intent** — natural-language brief, references and constraints.
2. **Plan** — scene outline, asset inventory, target device budget and acceptance checks.
3. **Author** — generate or patch the structured scene and named parts.
4. **Validate** — schema, stable IDs, graph acyclicity, finite transforms, geometry bounds, material references, asset budgets and compatibility.
5. **Preview** — render from the exact scene revision; keep preview revision-bound.
6. **Critique and revise** — inspect preview/measurements, patch specific part IDs, and preserve revision history.
7. **Playtest** — deterministic input scripts, physics/collision checks, frame capture and regression assertions.
8. **Export** — portable glTF/GLB assets and a project bundle; add engine-specific packaging only after target validation.

### 4. Runtime layers

- **Authoring/control:** existing Orchestrator and typed tool gateway; project and scene contracts; bounded patches and audit history.
- **Asset/model layer:** deterministic procedural geometry, named parts, materials, pivots, joints and reusable prefabs.
- **Renderer:** first a small, offline-capable preview surface in the existing WebView; later a real-time 3D renderer selected only after Android WebView compatibility, memory, GPU and license tests. No CDN dependency.
- **Simulation:** fixed-step update, input, collision and physics adapters. Keep simulation separate from rendering and AI planning.
- **Acceleration:** use Rust/Blood/WASM for measured hot paths such as geometry processing, mesh validation, collision or serialization. Keep a tested JavaScript fallback and parity tests.
- **Delivery:** source project plus glTF/GLB assets; later web/Android/native game builds. Do not promise desktop-native exports from the Android app until a verified build toolchain exists.

### 5. AI editing contract

The agent should receive typed operations such as:

- create or inspect a project/scene;
- add, rename, transform, parameterize or remove a named part;
- change material, pivot, parent, joint or animation;
- inspect bounds, node graph, render result and validation findings;
- compare revisions and revert a specific change;
- request a preview or deterministic playtest.

Each operation must carry project ID, scene revision, target part ID where applicable, bounded arguments and an idempotency key. Writes use expected-revision checks to prevent stale edits. Validation failures return machine-readable diagnostics that the agent can repair. Preview and test results must identify the exact scene revision.

### 6. Mobile-first constraints

- Offline-capable after app installation; no required paid model, asset API, hosted MCP or cloud renderer.
- Lazy-load the editor and renderer; keep NINO chat and home responsive.
- Provide a 2D workflow and lightweight 3D preview before high-fidelity rendering.
- Enforce budgets for nodes, vertices, textures, draw calls, memory and preview time.
- Use deterministic seeds and explicit low/medium/high quality profiles.
- Support touch-first selection, transform handles, undo/redo and a text/code inspector.
- Keep source and assets in user-controlled local project storage; never mix game assets with private MiM memory.

## Staged implementation

| Stage | Deliverable | Acceptance evidence |
|---|---|---|
| 0 — Contract | This architecture and strict v1 scene schema. | JSON/schema checks and architecture review. |
| 1 — Scene core | `game-foundry/scene-core.js`: data-only validation, stable IDs, bounded atomic patches, revision/CAS, idempotency, undo/redo and deterministic serialization. | the Game Foundry regression section embedded in `tools/test/web.test.js`, already invoked by trusted Android CI; exact-head CI is required. |
| 2 — Preview | Offline 2D/isometric SVG preview for v1 primitives, with a mobile-first JSON preview surface. Real-time WebGL 3D remains a later stage. | Renderer and launcher regression in `tools/test/intro-lobby.test.js`; Playwright phone-width and service-worker offline-route checks; exact-head CI. Physical Android WebView/device smoke is still NOT RUN. |
| 3 — Agent tools | Typed Orchestrator tools for inspect/create/patch/validate/preview. | End-to-end tool-call tests, gateway authorization and untrusted-output tests. |
| 4 — Game runtime | Fixed-step loop, input, scene lifecycle, animation and physics adapter. | Deterministic headless playtests and Android device validation. |
| 5 — Export and editor | GLB/glTF export, asset library, visual editor and build targets. | Import/reopen tests in each declared target engine; reproducible export receipts. |
| 6 — Acceleration | Rust/Blood/WASM geometry/physics hot paths where profiling proves value. | JS/WASM parity, benchmarks and graceful fallback tests. |

## Explicit non-goals for v1

- No Clay binary/source copy, private API dependency, reverse engineering or trademark reuse.
- No external hosting, Render/Neon changes, paid model APIs, cloud MCP or background workers.
- No arbitrary `eval`, `new Function`, Python/shell execution or user-supplied plugin loading.
- No claim that schema/blueprint files constitute a playable game engine.
- No forced migration of NDS, Outlaw, existing games, MiM or the current Android shell.
- No new agent, task queue, scheduler, memory store or parallel orchestration layer.

## Licensing and provenance

Research notes describe public project capabilities and do not copy implementation code. Before importing any code, package, sample, dataset, model or asset, pin its exact upstream revision, license, notices, transitive dependencies and platform constraints. Dataset/model licenses are separate from repository code licenses. Preserve upstream attribution and notices for any approved reuse.

## Current implementation truth

Stage 0's architecture decision and scene schema remain in place. Stage 1 has a pure JavaScript scene core in `game-foundry/scene-core.js`: it validates v1 scene data, stable entity IDs, parent hierarchy, animation/joint references and bounded geometry; applies an allowlisted set of atomic operations with expected-revision checks and idempotency; and provides monotonic undo/redo plus deterministic serialization. Its regression cases remain in `tools/test/web.test.js`, an existing trusted-CI entrypoint.

Stage 2 adds `game-foundry/scene-preview.js`, a deterministic, bounded isometric SVG renderer for box, sphere, cylinder, cone, plane and torus primitives, plus camera/light/marker indicators. It applies parent transforms and XYZ Euler radians, supports Y-up and Z-up scenes, and renders only validated/canonicalized data. It does not execute scene code, load external assets, simulate animation/physics, or evaluate camera projection/dynamic lighting. Rendering is limited to 512 source nodes, at most 32 geometry segments, a 900,000-character SVG output and fixed 640×480 preview dimensions by default.

The preview UI in `game-foundry/preview-ui.js` is loaded from the existing `index.html` entrypoint and mounted only for `?game-foundry=1`. The existing intro lobby exposes a secondary **Game Foundry · ทดลองฉาก** entry. Users can edit Scene v1 JSON, preview the sample or their own valid scene, and return to the normal NINO lobby. Input is capped at 256 KB. SVG is embedded using a local Blob URL; the UI uses DOM text APIs, keeps the last valid preview on parse/validation errors, and revokes replaced URLs. It does not persist projects, save/export assets, or generate scenes through an agent.

The existing Service Worker discovers local scripts from `index.html`; its navigation fallback now preserves the Game Foundry query route by matching the cached index document while retaining the requested URL. Playwright regression covers the 390 px mobile layout, deterministic SVG safety, edit/invalid-input behavior and an offline query-route reload. The feature is **not yet connected to the Orchestrator or chat runtime**. Real-time WebGL/3D, full camera and lighting, animation/physics/gameplay, project persistence, GLB export, agent authoring tools and physical Android WebView/device smoke remain **NOT IMPLEMENTED / NOT RUN**.

## Agent engineering references: morluto portfolio audit (2027-01-02)

The current public projects listed by [morluto](https://github.com/morluto) were reviewed for reusable ideas. This is a design audit, not an endorsement of every project or a request to install every tool. The profile also contains many unrelated repositories and forks; the review focuses on the projects described as active builds and directly adjacent public projects.

| Project | Verified useful idea | License / runtime note | NINO decision |
|---|---|---|---|
| [LeanToken](https://github.com/morluto/leantoken) | Read-only code retrieval with explicit token budgets, stable receipts, known-fragment hashes, focused ranges and honest coverage gaps. | README declares MIT OR Apache-2.0; Rust 1.95+ CLI/MCP and local database. | Reuse the retrieval contract and budget/receipt ideas in the existing RepoScout/context path. Do not add a second index, MCP server or retrieval engine. |
| [GitContribute](https://github.com/morluto/gitcontribute) | Research repository guidance, related issues/PRs, competing work, code context and baseline-vs-candidate validation before patching. It explicitly reports incomplete coverage and does not write to GitHub. | MIT; Go 1.26+ CLI/MCP with local SQLite corpus. | Reuse the evidence checklist in NINO's existing repository research and Conveyor workflow. No parallel SQLite corpus, issue queue or PR writer. |
| [SmokingGun](https://github.com/morluto/smokinggun) | Read-only static complexity analysis; separates findings, estimates, imported measurements and behavioral evidence. Its Blood/WASM worker and Tree-sitter reuse are especially relevant to NINO's existing Blood direction. | MIT; Node 22.18+ package, bundled Blood/WASM worker; static scans do not execute repository code. | Candidate for a later CI/authoring diagnostic adapter. First prove language coverage, size/runtime cost and parity with existing NINO checks; do not vendor it blindly. |
| [flameox](https://github.com/morluto/flameox) | Bounded profiler/benchmark evidence with provenance, typed evidence, coverage, limitations and optional content-addressed preservation. | MIT; Python 3.12+ CLI/MCP and local profiling ecosystem. | Use its evidence model for imported benchmark/profile receipts. Keep profiler execution outside the Android app and require explicit approval for workload commands. |
| [Jacobian](https://github.com/morluto/jacobian) | Searchable vocabulary of semantically narrow, typed mathematical operations with explicit postconditions and exact/approximate result distinctions. | MIT; Python 3.12+ MCP/CLI/API. | Borrow the typed-operation contract for future geometry, transform and bounds tools. Do not embed a Python math server in the mobile runtime. |
| [REA](https://github.com/morluto/rea) | Evidence-backed inspection of authorized app/game behavior and artifacts. | MIT; desktop-oriented native-analysis adapters may require external tools. | Already covered by the repository's earlier REA/Aider/research workflow integration (PR #567). Reuse that path; do not add a duplicate skill or agent. |
| [nac](https://github.com/morluto/nac) | Thread/episode handoffs: a planner decomposes work while execution workers return structured outcome summaries. | Apache-2.0; local web app and model-provider authentication. | Existing NINO Orchestrator + Conveyor already own decomposition, execution and checkpoint delivery. Adopt only the concise episode/evidence summary shape where useful; no second harness or provider dependency. |
| [internalcot](https://github.com/morluto/internalcot) | Makes working notes visible in an agent transcript. | MIT; CLI/skill integration. | Do **not** expose or persist hidden chain-of-thought. NINO should expose auditable plans, decisions, assumptions, uncertainty, evidence and verification outcomes instead. |
| [Generate Social Preview](https://github.com/morluto/generate-social-preview) | Repository-grounded visual direction and thumbnail readability checks for project preview cards. | No SPDX license was detected in the repository metadata reviewed. | Useful as a workflow reference for a future Game Foundry cover/thumbnail generator; do not copy or vendor its skill until licensing is verified. |
| [Awesome Reverse Engineering](https://github.com/morluto/awesome-reverse-engineering) | Curated discovery index for software analysis resources. | CC0-1.0. | Discovery reference only; not a runtime dependency. |
| [erdos-81](https://github.com/morluto/erdos-81) | Formal mathematics/Lean proof research. | No directly relevant game-engine capability identified. | Not in the Game Foundry implementation path. |

### Integration rules

1. **Keep one owner per capability.** RepoScout owns repository context discovery; the Orchestrator and Conveyor own task decomposition, leases, checkpoints and delivery; the Game Foundry owns scene authoring. New upstream projects must not create parallel owners for these responsibilities.
2. **Prefer contracts over dependencies.** Reuse bounded context receipts, explicit coverage, typed operation schemas, immutable evidence and revision-bound validation. A new external runtime is justified only by measured capability that NINO cannot provide economically.
3. **Preserve zero-cost/mobile-first operation.** The listed Go, Rust, Python and desktop MCP tools are not automatically suitable for the Android app. Optional developer/CI adapters must remain outside the app's critical path and must not require paid model APIs.
4. **Keep analysis read-only by default.** Static scans must not execute repository code. Benchmark/profile execution must use an explicit, bounded command contract and record its exact target, environment and provenance.
5. **Expose evidence, not private reasoning.** User-facing and persisted traces should contain task intent, plan, tool/action records, decisions, assumptions, evidence, uncertainty and verification—not hidden chain-of-thought.
6. **No upstream code was copied and no package dependency was added by this audit.** Any future code import requires exact revision pinning, license/notice review, transitive dependency review, platform testing and provenance records.

### Updated Game Foundry application

- **Stage 1 — Scene Core:** use LeanToken-style bounded source/context receipts when the existing retrieval path is insufficient; use GitContribute-style competing-work and coverage checks before implementation. These are workflow contracts, not new services.
- **Stage 2 — Preview and diagnostics:** add read-only static scene complexity findings first. Consider a SmokingGun-compatible Blood/WASM analyzer only after a measured comparison with current NINO checks.
- **Stage 3 — Typed agent tools:** use Jacobian's narrow-operation/postcondition model for scene operations; keep Orchestrator authorization and revision/CAS checks authoritative.
- **Stage 4+ — Playtest and optimization:** import flameox-style benchmark/profile evidence with exact scene revision, build identity, workload and limitations. Never infer improvement from static estimates alone.
- **Optional asset investigation:** reuse the already-integrated REA research path for authorized reference behavior only. Do not copy third-party code, protected game assets, or proprietary implementation details.

