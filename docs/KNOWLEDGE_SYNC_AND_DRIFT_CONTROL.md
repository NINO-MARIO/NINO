# NINO Knowledge Synchronization & Drift Control

Status: **initial deterministic capability; advisory, evidence-backed, and incrementally extensible**.

## Purpose

NINO work can progress across independent lanes, PRs, agents, runtime modules, and documentation. This control reduces the chance that a source change silently leaves its operating knowledge behind.

It complements (does not replace) PR review, the documentation-impact sentinel, generated-state tooling, lane governance, and Council checkpoints.

## Operating model

1. **Source-to-knowledge map** — `docs/knowledge-map.json` records explicit relationships between source paths and the knowledge documents that explain or govern them.
2. **Change-triggered impact assessment** — the trusted-base PR Watchdog compares changed paths with the map and reports mapped documents that should be reviewed in the same change.
3. **Evidence and provenance** — reports identify the changed source paths and affected knowledge paths. The PR head SHA and workflow run remain the evidence anchors.
4. **Advisory reconciliation** — the detector reports impact; it does not rewrite documentation, decide semantic correctness, block merges, or alter branches.
5. **Continuous expansion** — add mappings only after checking the actual source/document relationship and current ownership. Unknown or malformed map data must be reported as unknown, never as clean.

## Map contract

Each entry has:
- `id`: stable unique relationship identifier;
- `sourcePaths`: exact file paths or directory prefixes ending in `/**`;
- `knowledgePaths`: exact documentation/knowledge files expected to be reviewed when a source path changes;
- `ownerLane`: accountable lane identifier;
- `rationale`: why this relationship exists.

The map is deliberately explicit. It does not infer semantic dependencies from filenames or pretend that every code change needs a manual update.

## Result states

- `update-required`: a mapped source changed but none of its mapped knowledge files changed.
- `knowledge-updated`: mapped source and at least one mapped knowledge file changed together.
- `no-mapped-impact`: no registered source path was changed; this is not a claim that all documentation is current.
- `unknown`: map or changed-file evidence is malformed.

## Safety and limitations

- The Watchdog uses the trusted base-branch copy of the map; PR-head code and configuration are treated as data, not executed.
- The check is advisory and does not create a merge gate.
- A changed document is not proof that its content is correct. Human/Council review and tests remain necessary.
- Missing mappings are a known limitation. Expand coverage incrementally from verified architecture and ownership records.
- Generated files remain owned by their generators. Do not hand-edit `NOW.md` or other generated snapshots.
- No paid service, third-party action, daemon, extra token scope, or external runtime is required.

## Reconciliation cadence

Run on PR open/synchronize/reopen/edit through the existing trusted PR Watchdog. Use the existing scheduled freshness scan and Council checkpoints to review map coverage, stale references, and unresolved impacts. After integration, verify the exact merge commit and update knowledge through a follow-up PR when required.

## Extension rule

When adding or changing a subsystem, update the map only after confirming:
1. the authoritative source path;
2. the knowledge document that explains the behavior or policy;
3. the owning lane and any dependent lanes;
4. the regression test that protects the contract.

Do not create duplicate maps in individual agent folders. This file and `docs/knowledge-map.json` are the shared starting point; future registries should link here rather than fork it.
