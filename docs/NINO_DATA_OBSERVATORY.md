# NINO Data Observatory

Status: candidate implementation, read-only.
Entry point: `house/data-observatory.js`.
Contract: `house/data-observatory.json`.

## Purpose

The Data Observatory is a repository-native metadata intelligence module. It connects NINO's canonical registries, manifests, generated files, script admission records, capability evidence, and GitHub workflow definitions into one inspectable lineage graph.

It is not a replacement for `tools/check.js`, Script Water Treatment, PR freshness, CI, House, or the trusted candidate admission workflow. It is a cross-plane integrity lens that makes relationships and broken references visible.

## Design patterns adopted from proven systems

- **DataHub lineage and assertions:** represent sources, derived assets, and relationships as a graph; detect broken references and missing lineage.
- **OpenTelemetry resource identity and semantic conventions:** give each asset a stable repository-relative identity and typed metadata so signals can be correlated consistently.
- **in-toto / SLSA provenance:** bind evidence to source identity and make claims traceable to the exact inputs and derivation path. The local digest is an integrity fingerprint, not a cryptographic signature or external attestation.
- **OpenSSF Scorecard:** prefer repeatable, automated repository checks over subjective health labels.

NINO uses the architectural patterns, not the heavyweight platforms. No hosted database, Kafka, Docker stack, SDK, network service, or new dependency is introduced.

## What it checks

1. Canonical registry JSON parses and has the expected top-level shape.
2. Runtime, skills, and AI manifests point to existing repository paths.
3. Generated artifacts and their declared generator sources both exist.
4. File-role and guardrail declarations are represented in the lineage graph.
5. Script admission entries point to existing scripts and regression tests.
6. Capability records connect source paths to their regression evidence.
7. Workflow files that directly name a test are linked as its execution consumer.
8. Duplicate manifest references are surfaced as warnings; duplicate generated outputs and generator self/cycles are errors.
9. Case-fold path collisions are surfaced because they can behave differently across filesystems.
10. Oversized canonical/generated inputs are still checked for existence and size, with an explicit warning when their inline fingerprint is omitted.
11. Findings are grouped by code and severity in `anomaly_summary`; graph structure and findings receive a deterministic SHA-256 digest; CI source SHA is attached when available.

## Output and use

Run:

```sh
node house/data-observatory.js
node house/data-observatory.js --json
```

The report is read-only. It never edits repository files, changes Git refs, calls external services, executes candidate scripts, or grants capabilities. Errors indicate broken declared contracts; warnings identify incomplete historical evidence or paths requiring review.

The existing `node house/test.js` runner includes synthetic regression cases for healthy lineage, broken manifest references, duplicate references, duplicate generated outputs, and cyclic generator lineage. The established House CI workflow already runs that runner, so no second workflow or test framework is needed.

## Interpretation and limitations

- A graph edge means a relationship was declared or statically observed; it does not prove a runtime caller executed.
- A workflow reference proves the file text names a test path; it does not prove that the workflow run passed.
- The digest is not signed and is not an in-toto attestation. Exact-head CI and GitHub workflow evidence remain authoritative for execution claims.
- Detection is deterministic and rule-based, not machine-learning anomaly detection. Statistical drift needs trustworthy historical snapshots before it can be meaningful; this module does not invent a baseline.
- A warning is a review signal, not proof of corruption. An error means a declared structural contract is broken.
- The scanner reports anomalies only. It never repairs, deletes, rewrites, or changes permissions.
- Missing historical capability paths are warnings, not silent deletions or automatic approvals.

## Safety and compatibility

- Read-only; no filesystem writes or network access.
- Uses Node built-ins only.
- Does not replace or weaken any existing gate.
- Keeps generated metadata owned by the trusted generator workflow.
- Unknown or incomplete evidence is surfaced rather than guessed.
