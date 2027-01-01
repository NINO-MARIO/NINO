# สมุดจดของ code-analysis# สมุดจดของ code-analysis

## 2027-01-02 — Static hotspots vs measured performance

- Reviewed [SmokingGun](https://github.com/morluto/smokinggun) at upstream main `55ab5e55b01abe4a47df190e4d3a924dab04802e` (MIT): read-only snapshot scanning, Blood/WASM + Tree-sitter structural findings, separate imported measurement evidence, truthful coverage, and findings treated as candidates.
- Reviewed [Flameox](https://github.com/morluto/flameox) at upstream main `e81e15fc7f90a9b97f2d01db2527b6be70d279ee` (MIT): explicit artifact/argv capture, absolute working directory, bounded evidence, provenance, and observed/derived/inferred distinctions. It requires a host-side Python 3.12+ environment; it is not an Android runtime dependency.
- NINO already has `tools/repo-bottleneck-engine.js` for CI queue/job/PR/task bottlenecks and Blood/WASM infrastructure under `mim/blood-core`; neither fact proves SmokingGun's scanner or Flameox profiling is integrated.
- Decision: adopt the evidence model and validation discipline in this Skill; defer importing either runtime until a measured NINO use case, compatibility audit, dependency/license review, and exact-SHA benchmark justify it.
- Validation status: source/README review only. No scanner, profiler, benchmark workload, or performance change was run; no performance improvement is claimed.

