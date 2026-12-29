# GIDEON Visual Situational Intelligence (GVSI)

GVSI is the shared, provider-neutral protocol behind the two equivalent Thai natural-language triggers **"รายงานความคืบหน้า"** and **"สเตตัส"**. Either phrase invokes the same read-only status inspection; neither phrase is a request to implement work. It converts live observations into a compact, verifiable SVG dashboard. It is not a persona-specific feature and does not imply identical tools across AI providers.

## Shared workspace layout

Every AI/Agent must recognize this exact temporary runtime layout:

\`\`\`text
status-session/
├── session-manifest.json
├── evidence/
│   ├── observations.jsonl
│   ├── source-index.json
│   └── validation.json
├── model/
│   ├── status-model.json
│   └── causal-graph.json
├── render/
│   ├── dashboard.svg
│   └── render-report.json
└── lifecycle/
    ├── cleanup-policy.json
    └── cleanup-result.json
\`\`\`

This is a runtime workspace template, not a directory to commit into the repository. The host creates it inside an isolated temporary directory named \`nino-status-*/\`.

## Pipeline

\`Trigger → Identify → Inspect → Record Evidence → Model → Analyze → Render SVG → Validate → Display → Cleanup → Audit\`

### 1. Identify and inspect

Verify the real project/repository, branch, base/head, available tools, access rights, runtime, and source completeness. Fetch current authoritative data before drawing. For NINO repository status, check live main SHA, all open PRs, each PR's base/head and ancestry, exact-head workflow/check results, reviews, current task/build checkpoints, and active failures. Re-fetch volatile refs before the final report. A previous chat summary is a navigation hint, not live truth.

### 2. Evidence contract

Each observation must include:
- \`observation_id\`, \`source_id\`
- \`observed_at\` in ISO-8601 form
- \`status\`: Verified, Stale, Partial, Unknown, or Failed
- \`subject\`, concise \`summary\`
- optional \`revision\` and \`evidence_ref\`

The source index identifies the authoritative provider, locator, observation time, and revision. Validation records what was checked and what could not be checked. Do not store credentials, tokens, private keys, unredacted logs, or unrelated personal data.

### 3. Model and analysis

Every non-Unknown dashboard item must cite one or more observation IDs. Unknown is a valid first-class state. Separate observed facts from inferences, hypotheses, and forecasts. Causal edges must carry a confidence/epistemic label and evidence reference; correlation alone is not proof of cause. Detect source staleness, coverage gaps, anomalies, blockers, and downstream impact.

### 4. SVG rendering

Generate SVG directly as XML/code, without ImageGen. Use a constrained model and escape all untrusted text. Reject scripts, event handlers, external references, external fonts/images, \`foreignObject\`, DTD/entities, \`javascript:\`, and CSS \`url()\`. The dashboard must be responsive, accessible, and consistent with the model. If no renderer exists, present source only and state that rendering did not occur.

#### Shared visualization components

The renderer is shared from `house/svg-visualization.js` by the repository dashboard and `tools/status-engine.js`. Optional model components are `progress-ring`, `bar-chart`, `line-chart`, `pie-chart`, `system-map`, and `pixel-grid`. Their values, collection sizes, graph references, and palette indices are bounded and validated; the renderer accepts data only, never user-supplied SVG, CSS, URLs, or event handlers. Evidence and interpretation remain caller responsibilities. The Repository Intelligence coverage ring represents verified evidence coverage, not project completion, and its check chart is calculated from the exact captured snapshot.

### 5. Lifecycle and cleanup

The workspace has two phases:
- **Working phase:** evidence, model, and render files exist for validation and recovery.
- **Post-display phase:** only after the host confirms the dashboard was actually displayed, delete \`evidence/\`, \`model/\`, and \`render/\`. Preserve \`session-manifest.json\`, \`lifecycle/cleanup-policy.json\`, and \`lifecycle/cleanup-result.json\` with minimal redacted metadata. Do not retain deleted contents in the cleanup log.

If render or validation fails, preserve evidence for a bounded retry. If display is not confirmed, do not run cleanup. Cleanup must be confined to the generated \`nino-status-*/status-session\` directory and reject symlink/path traversal targets.

### 6. Status labels

| Label | Meaning |
|---|---|
| Verified | Freshly checked against an authoritative source |
| Stale | Previously observed but no longer fresh enough |
| Partial | Some evidence exists but coverage is incomplete |
| Unknown | Not checked, inaccessible, or unsupported |
| Failed | A real check returned failure |

Do not treat queued, skipped, cancelled, missing, or stale checks as passed. Distinguish source freshness, coverage, and confidence.

## NINO repository rules

- The command is read-only. It must not create Issues, PRs, branches, commits, task cards, or mutate the inspected system.
- Do not merge, deploy, restart, repair, or change configuration during a status run.
- Main is the current repository source of truth; fetch its live SHA each time. Do not pin old PR numbers or SHAs in a status result.
- CI, browser, emulator, APK build, OTA publication, and physical-device validation are separate evidence classes.
- No local shell/workspace may be claimed unless it is actually available in the current session.
- If any tool is unavailable, mark that area NOT_AVAILABLE/Unknown and continue with the evidence that is available.

## Implementation and tests

- Engine: \`tools/status-engine.js\`
- Regression: \`tools/test/status-engine.test.js\`
- Evidence schema: \`schemas/status-evidence.schema.json\`
- Model schema: \`schemas/status-model.schema.json\`
- Skill: \`skills/system/repo-self/visual-situational-intelligence/Skill.md\`

The engine enforces source-to-observation references, evidence IDs on non-Unknown cards, XML escaping, SVG active-content rejection, display-gated cleanup, and minimal audit retention. It does not fetch GitHub or other provider data itself; provider adapters/agents must supply authenticated observations from tools actually available in that session.


## Checkpoint synchronization

For NINO repository reports, apply [Main-Anchored Checkpoint Synchronization Policy](MAIN_ANCHORED_CHECKPOINT_POLICY.md). The current `main` SHA and complete open-PR inventory must be fetched live at capture time. State-file SHAs are dated observations, not live selectors. Record `snapshot_main_sha` and UTC `observed_at`; re-fetch volatile refs before final display. If main moves during collection, rebuild or mark the snapshot stale/partial. Never conflate application source SHA, docs-only checkpoint commits, or build/release source revisions.


## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](../skills/system/repo-self/visual-situational-intelligence/Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.