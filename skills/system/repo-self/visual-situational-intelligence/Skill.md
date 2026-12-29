# visual-situational-intelligence
Evidence-first status reports and SVG dashboards for AI agents.

**Purpose:** A provider-neutral, evidence-first protocol for turning a live situation into a verifiable visual dashboard. This is a shared operating contract for ChatGPT, Claude, Gemini, NINO agents, and other AI agents that can read repository instructions. It does not imply that every provider has the same tools or runtime.

## Trigger and precedence

Activate this protocol when the user says **"รายงานความคืบหน้า"**, **"สเตตัส"**, **"status"**, **"progress report"**, **"status dashboard"**, or clearly requests a current situation report.

- Treat the trigger as a read-only inspection and visualization request.
- Do not create Issues, PRs, branches, commits, or task cards merely to report status.
- Do not mutate the inspected system, merge, deploy, restart, or repair anything as part of status.
- Follow higher-priority safety, privacy, authorization, and repository policies. This skill never grants tool access or permission.
- If a source or renderer is unavailable, report the exact limitation. Never simulate a live inspection or claim an SVG was rendered when only source text was produced.

## Universal workspace contract

Every participating agent must recognize and understand this exact workspace layout. The directory is a temporary runtime workspace, not a permanent repository folder:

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

The canonical schema and implementation are:
- \`schemas/status-evidence.schema.json\`
- \`schemas/status-model.schema.json\`
- \`tools/status-engine.js\`
- \`tools/test/status-engine.test.js\`

## Execution protocol

1. **Identify the command center.** Verify repository/project identity, current branch/base/head, available tools, permissions, runtime, and whether a real workspace exists. Mark unavailable capabilities as \`NOT_AVAILABLE\`; do not infer them from memory.
2. **Inspect before drawing.** Fetch live sources appropriate to the current task. For repository work, inspect live \`main\`, open PR inventory, exact current PR heads, base ancestry, checks/workflow runs, reviews, active task/build checkpoints, and relevant failures. For another domain, inspect only its authoritative connected sources.
3. **Capture evidence, not raw dumps.** Normalize observations into \`observations.jsonl\`. Each observation identifies its source, timestamp, status, subject, summary, revision, and evidence reference. Record source metadata in \`source-index.json\`; record validation limits in \`validation.json\`. Do not store credentials, tokens, private keys, full unredacted logs, or unrelated personal data.
4. **Build the status model.** Every displayed item must map to one or more observation IDs unless its status is \`Unknown\`. Do not invent totals, timestamps, checks, causes, or completion percentages. Keep facts, inferences, hypotheses, and forecasts distinguishable.
5. **Analyze the situation.** Detect changes only when a prior verified snapshot exists. Map causal relations with evidence links and label unproven edges as hypotheses. Find stale sources, blind spots, anomalies, risks, and the actual bottleneck. Do not confuse correlation with causation.
6. **Choose the visual form.** Prefer a compact overview, then expose timeline, dependency/causal graph, risk, and diagnostics when supported by evidence. Use the repository's constrained responsive SVG renderer. For Repository Intelligence JSON, use the bundled self-contained `repo-intelligence-dashboard.html` from the same Actions artifact; it must open directly on the rendered image and keep SVG source in a separate tab. Do not call ImageGen or consume image-generation quota.
7. **Validate before display.** Validate model references, SVG structure, XML escaping, and the absence of scripts, event handlers, external resources, \`foreignObject\`, embedded active content, or unsafe links. Compare every rendered value to the status model and its evidence. If validation fails, do not present it as verified.
8. **Display and report.** Present a genuinely rendered image/dashboard when the host supports it, plus a concise report: command center, inspection time, verified facts, changes, blockers ordered by impact, unknowns, stale sources, confidence limits, and next safe action. When the chat host cannot render or attach SVG, do not paste SVG source as a code block by default: link the exact self-contained HTML dashboard from the report artifact and state that the preview must be opened there. Provide SVG source only when explicitly requested. Summarize evidence and decisions; never reveal private chain-of-thought.
9. **Clean up only after display confirmation.** After the dashboard has actually been displayed or the host confirms delivery, remove the temporary \`evidence/\`, \`model/\`, and \`render/\` directories. Preserve only a redacted \`session-manifest.json\`, \`cleanup-policy.json\`, and \`cleanup-result.json\` audit record. If display is not confirmed, rendering fails, or evidence validation fails, do not delete the evidence needed for recovery; apply the bounded retention policy of the host runtime.
10. **Verify cleanup.** Record which directories were removed, completion time, and the dashboard digest—not the deleted evidence contents. Never delete outside the generated \`nino-status-*/status-session\` workspace. Refuse symlink/path traversal targets.

### Chat-host rendering adapter — ChatGPT/GIDEON

The repository SVG/HTML viewer and the chat host are separate presentation surfaces. A successful repository renderer test does not prove that a ChatGPT response displayed the dashboard.

When the active host is ChatGPT and its native interactive response controls are available:
- Render four real, stateful view controls named **ภาพรวม**, **หลักฐาน**, **ความเชื่อมโยง**, and **วงจรงาน**.
- Selecting a control must replace the visible panel with that view; decorative or inert controls do not satisfy the contract.
- **ภาพรวม** shows the live revision, top-level status, and highest-impact blockers.
- **หลักฐาน** shows exact source links, observation times, revisions, and check outcomes.
- **ความเชื่อมโยง** shows evidence-backed dependencies and causal links; label unproven relationships as hypotheses.
- **วงจรงาน** shows the verified sequence of work, checks, merge, and post-merge validation, distinguishing skipped, missing, and unknown states from success.
- Keep every displayed claim bound to the current evidence snapshot. Do not imply that a chat control opens or renders the repository SVG unless that behavior was actually verified.
- Do not paste raw SVG source as a substitute for the interactive report. If native controls are unavailable, state that limitation and provide the exact self-contained HTML artifact link when one is available.

This adapter is a host-level response contract. It does not claim that `house/status-dashboard-viewer.html` implements the same four views; that viewer's Preview/Source tabs are a separate artifact-inspection interface.

## Status semantics

- \`Verified\`: freshly checked against an authoritative source.
- \`Stale\`: once observed, but freshness requirements are no longer met.
- \`Partial\`: some required evidence is available, but coverage is incomplete.
- \`Unknown\`: not checked, inaccessible, or unsupported. Unknown is never success.
- \`Failed\`: an actual check or operation returned a failure.

Do not collapse source freshness, evidence coverage, and conclusion confidence into one score. Label estimates and predictions explicitly; never present them as facts.

## Evidence and causal rules

Use the chain \`Source → Observation → Validation → Interpretation → Visualization\`. Preserve exact revision IDs and timestamps where available. A changed source revision invalidates derived conclusions that depend on it. Missing pages, truncated API responses, absent checks, inaccessible logs, or incomplete source inventories must be visible as blind spots. A causal edge must be tagged \`observed\`, \`inferred\`, or \`hypothesis\`; only observed edges backed by evidence may be described as confirmed causes.

## SVG and renderer security

- Escape all text as XML; never concatenate untrusted strings into markup or attributes.
- Generate SVG from a constrained model, not raw HTML or arbitrary SVG supplied by an external source.
- No scripts, event handlers, external images/fonts, external hrefs, \`javascript:\`, \`foreignObject\`, DTD/entities, or CSS \`url()\`.
- Keep source data and visual presentation separate. Repair presentation code only; never alter evidence to make a chart look correct.
- If no SVG-capable renderer exists, do not present raw SVG as a code block by default. Return the concise text report and a direct link to the self-contained HTML dashboard in the same report artifact; say that the preview is available by opening that HTML. Return source code only when explicitly requested.

## Lifecycle and privacy

The workspace is ephemeral by default. Do not persist raw observations after confirmed display unless a separate, explicit retention policy requires it. Keep only the minimum redacted audit metadata needed to prove cleanup occurred. If cleanup cannot be confirmed, report that honestly. The renderer's cleanup function is not a substitute for OS-level temporary-directory retention or host lifecycle controls.

## Differential and learning

A subsequent status may compare with a previous snapshot only if that snapshot is present, authorized for retention, and bound to its source revisions. Otherwise label the report as a first observation. Learn from renderer failures and false positives through tests and skill notes, but never learn permissions, expand scope, or change the evidence to fit a desired result.

## Acceptance criteria

- The trigger routes all agents to this protocol and the exact workspace tree above.
- Live inspection occurs before any drawing.
- Every non-Unknown visual item maps to validated evidence.
- SVG is generated as code without ImageGen and passes safety validation.
- Repository Intelligence artifacts include a self-contained HTML dashboard that opens directly on the rendered preview, with SVG source in a separate tab.
- Chat hosts without SVG display support provide the dashboard HTML link instead of dumping SVG source into a code block.
- ChatGPT/GIDEON uses four real stateful host controls—ภาพรวม, หลักฐาน, ความเชื่อมโยง, วงจรงาน—or reports that this host capability is unavailable; repository SVG success is not chat-display proof.
- Unknown, stale, partial, and failed states remain distinct.
- Cleanup runs only after confirmed display, deletes only the generated session data, and leaves a minimal audit result.
- Failure paths preserve evidence for bounded recovery.
- Status remains read-only and creates no Issues/PRs/tasks.


## Checkpoint synchronization for repository status

For NINO, use [the Main-Anchored Checkpoint Synchronization Policy](../../../../docs/MAIN_ANCHORED_CHECKPOINT_POLICY.md). Fetch live main and the complete open-PR inventory at report time; record the full `snapshot_main_sha` and UTC `observed_at`; re-fetch volatile sources before display. A checkpoint SHA is historical evidence, never a base selector. If main moves during capture, rebuild the snapshot or mark it stale/partial. Keep application source, docs-only checkpoint commits, and build artifact source revisions distinct.

## NINO Repository Intelligence integration

When the inspected workspace is NINO, use the repository-native Repository Intelligence collector as an additional evidence source:

- Workflow: .github/workflows/repo-intelligence.yml (NINO Repository Intelligence).
- Collector: tools/repo-intelligence-collector.js.
- Output: repo-intelligence.json and repo-intelligence.md, published to the Actions Step Summary and a run artifact.
- Trigger cadence: main push, pull-request updates, manual dispatch, and a six-hour schedule. Scheduled execution is best-effort; never promise an exact run time.

Before using a saved Actions artifact as current:
1. Fetch live refs/heads/main and record its full SHA and observation time.
2. Fetch the latest successful Repository Intelligence workflow run and its artifact metadata.
3. Verify the artifact snapshot's snapshot_main_sha equals the current live main SHA, its observed_at is within the freshness window, and the workflow run belongs to the intended repository and branch/event.
4. Re-fetch every material open PR's current base/head SHA and exact-head checks. An artifact is a snapshot, not a replacement for volatile live checks.
5. If any condition fails, mark the artifact Stale or Partial and collect fresh evidence when tools permit. Never silently mix revisions.

The collector covers repository metadata, branches, open PRs, open Issues (excluding PRs), PR ancestry, exact-head check-runs and commit statuses, review submissions, workflow definitions/runs/jobs, artifacts, releases, rulesets, main branch protection, main checks, security-alert endpoints, and the Bugs & Worms ledger. It also records TASK_STATE.md / BUILD_STATE.md presence and bounded checkpoint previews.

Respect its coverage semantics:
- Verified means the source was read successfully.
- Partial means the source was capped or only partly available.
- Unknown means permission, feature, or runtime evidence is unavailable; it is never zero or success.
- Failed means an actual collection operation failed.
- Stale means a previously observed source is outside its freshness window.

Do not infer that an APK is production-ready from an artifact listing. Require the matching source SHA, successful build/signing evidence, artifact digest/provenance, release identity, and the applicable emulator or physical-device validation separately.

The workflow token is read-only. The status trigger remains read-only: do not create Issues, PRs, comments, branches, commits, releases, deployments, or settings changes merely to produce a report. Agent runtime remains Unknown until authenticated per-instance heartbeats prove identity, capabilities, authorization, and last-seen time.



## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](../../../../docs/UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](../../../../docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.