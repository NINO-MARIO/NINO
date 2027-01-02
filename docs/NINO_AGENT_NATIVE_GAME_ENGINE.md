# NINO Agent-Native Game Foundry

**Status:** Research-backed architecture proposal and v1 scene contract. This document does not claim that a playable game editor, renderer, physics runtime, or export pipeline is already implemented.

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
| 1 — Scene core | Pure JS scene validator, stable IDs, deterministic patch engine, revision/CAS and undo. | Unit tests for malformed input, cycles, stale revisions, bounds and deterministic output. |
| 2 — Preview | Offline 2D/isometric preview for primitive geometry, then WebGL 3D preview. | Browser tests, exact-revision screenshot, Android WebView smoke test and performance budgets. |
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

At this stage, NINO has an architecture decision and a machine-readable scene contract only. The actual scene editor, renderer, physics runtime, Orchestrator tool integration, project persistence, export and Android game-authoring UX remain **NOT IMPLEMENTED** until their source paths and tests are added.
