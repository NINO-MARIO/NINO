# GVSI notebook

## 2026-12-29 — Shared visualization engine

- Added one deterministic data-only SVG component library shared by the Repository Intelligence dashboard and GVSI status-session renderer.
- Supported primitives: progress ring, bar/line/pie charts, bounded dependency map, and fixed-palette pixel grid.
- Added input bounds, XML escaping, prototype-safe graph lookup, finite pie totals, bounded canvas geometry, and reduced-motion-aware ring halo.
- Repository Intelligence now derives evidence-coverage and exact check-outcome visuals from the same snapshot; no second collector or external service was introduced.
- Added regression coverage through the existing House and Repository Intelligence test entrypoints.

## 2026-12-27 — Initial implementation

- Owner intent: the Thai trigger "สเตตัส" must route every AI agent into one shared evidence-first status and SVG dashboard protocol.
- Required shared workspace tree is documented verbatim in AGENTS.md, this skill, and the protocol document.
- Runtime workspace is temporary and separate from the repository. Raw evidence/model/render files are deleted only after display confirmation; a minimal redacted manifest and cleanup result remain.
- SVG is generated from a constrained evidence-bound model with XML escaping and active-content rejection. ImageGen is not used.
- This skill does not grant tools, permissions, persistent daemons, or automatic access to live data.
- Follow-up learning must be based on failing/passing tests and actual runtime observations, not assumptions.
