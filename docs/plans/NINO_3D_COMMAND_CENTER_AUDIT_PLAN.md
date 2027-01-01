# NINO 3D Command Center — Discovery Plan & Audit Baseline

**Plan ID:** NINO-3D-COMMAND-CENTER-PLAN-001  
**Status:** DRAFT — READ-ONLY DISCOVERY / ARCHITECTURE BLUEPRINT  
**Companion prompt:** [NINO 3D Command Center Discovery Prompt](../prompts/NINO_3D_COMMAND_CENTER_DISCOVERY_PROMPT.md)  
**Repository:** `NINO-MARIO/NINO`  
**Snapshot revision:** `e70c843480ce74a7ce468a3538f42c601a1b9951`  
**Snapshot observation:** 2026-12-31, approximately 00:57 UTC (source report supplied for this plan)  
**Implementation status:** NOT STARTED

> This document records the supplied discovery activity and converts it into a staged plan. Its snapshot values are historical observations, not a guarantee of current state. Refresh GitHub, provider, runtime, and device evidence before making implementation or deployment decisions.

---

## 1. Mission

Create **NINO 3D Command Center** as an evidence-backed, mobile-first, explorable 3D headquarters for inspecting NINO. It must represent the real repository and runtime—not a decorative simulation of agents.

The intended visual experience includes:
- One female-presenting Agent avatar at a large primary workstation.
- A large main display and multiple secondary screens.
- Physical-looking policy binders, documents, task folders, skills, checkpoints, and reports.
- Dedicated rooms for major NINO subsystems.
- Touch-first navigation suitable for a phone.
- Evidence drill-down from every meaningful status to its authoritative source.

The avatar is a presentation of a verified actor/runtime. It must never imply that an Agent is working when no authenticated runtime/task evidence supports that state.

### Non-goals for this discovery phase

- No Godot project or scene implementation.
- No new server, API, database, queue, registry, dashboard, or status producer.
- No deployment, hosting changes, migrations, provider mutations, or device installation.
- No shell/terminal execution or privileged control surface inside the 3D scene.
- No exposure of private MiM memory, secrets, signing material, or raw personal data.

## 2. Operating mode and policy provenance

This phase is **READ-ONLY AUDIT + ARCHITECTURE BLUEPRINT**.

The supplied audit reports that:
- `docs/HUMAN_FOUNDATION_AND_EMPLOYEE_ID_POLICY.md` was present on the inspected main revision and read.
- `docs/EMPLOYEE_OPERATING_POLICY.md` and `docs/AGENT_AND_SKILL_ARCHITECTURE_POLICY.md` were found on the branch associated with PR #556, not on the inspected main snapshot.
- `docs/EXTERNAL_INFRASTRUCTURE_BOUNDARY_POLICY.md` requires repository-first work and specific authorization before external resource changes.

At plan assembly, live GitHub reads again showed that the two operating-policy files were absent from `main` and available on the policy branch `policy/owner-authority-precedence-2026-12-30`. Do not claim that those policies are merged into main unless a later live check proves it.

Required reading for a future NINO work session:
1. Human Foundation & Employee Identity Policy.
2. Employee Operating Policy, from the authoritative merged revision or the explicitly identified candidate branch.
3. Agent & Skill Architecture Policy, from the authoritative merged revision or the explicitly identified candidate branch.
4. `AGENTS.md`, `Skill.md`, `NOW.md`, `TASK_STATE.md`, and `BUILD_STATE.md`.
5. Command Center, security, external infrastructure, and relevant subsystem policies.

A policy file, prompt, tool connection, or existing provider resource is not proof of runtime enforcement or permission.

## 3. Repository snapshot and coverage

### 3.1 GitHub snapshot supplied by the preceding audit

| Item | Observed value |
|---|---|
| Repository | `NINO-MARIO/NINO` |
| Default branch | `main` |
| Main SHA | `e70c843480ce74a7ce468a3538f42c601a1b9951` |
| Recursive tree entries | 3,025 |
| Tree truncated | No |
| Godot project files | Not found |
| Open PRs | 5 |

The SHA is the revision inspected at that time, not a permanent current-main assertion.

### 3.2 Subsystem tree inventory

These are tree-entry counts, not counts of tested or healthy systems.

| Subsystem | Entries |
|---|---:|
| Android | 166 |
| MiM | 167 |
| House | 79 |
| Runtime | 38 |
| Tools | 508 |
| Skills | 232 |
| Docs | 93 |
| GitHub Workflows | 24 |
| JavaScript (`js/`) | 97 |
| Games | 1,471 |
| Research | 30 |
| Third-party | 13 |

### 3.3 Root-directory coverage register

| Root directory | Entries | Inspection level in supplied audit |
|---|---:|---|
| `.agents` | 1 | NOT_TESTED |
| `.github` | 22 | Workflows / CI inspected |
| `.nino` | 2 | Partial report/task contracts |
| `ai` | 2 | NOT_TESTED |
| `android` | 118 | Main source and WebView inspected |
| `assets` | 19 | NOT_TESTED |
| `css` | 1 | NOT_TESTED |
| `datasets` | 1 | NOT_TESTED |
| `docs` | 89 | Main documents inspected |
| `games` | 1,445 | Tree only |
| `house` | 75 | Main source inspected |
| `icons` | 2 | NOT_TESTED |
| `js` | 96 | Selected core modules inspected |
| `legacy` | 3 | NOT_TESTED |
| `local-ai` | 5 | NOT_TESTED |
| `mim` | 159 | Architecture and selected source inspected |
| `packs` | 1 | NOT_TESTED |
| `patches` | 3 | NOT_TESTED |
| `plans` | 1 | NOT_TESTED |
| `research` | 27 | NOT_TESTED |
| `runtime` | 35 | Worker/security partially inspected |
| `schemas` | 2 | Status schemas inspected |
| `services` | 1 | NOT_TESTED |
| `skills` | 150 | Selected operating skills inspected |
| `third_party` | 6 | NOT_TESTED |
| `tools` | 466 | Selected collectors / validators / guards inspected |

**Coverage summary:** tree inventory 26/26; deep source inspection 11/26; tree-only / NOT_TESTED 15/26; tests executed by the auditor in that session 0. The counts above come from different inventory groupings and should not be added together.

Do not describe this as a full-system audit passed. NOT_TESTED means unknown, not failed and not healthy.

## 4. Existing architecture and reuse decisions

The audit identified five logical planes:

1. **Application Plane:** Android/Home, Web UI, MiM/Brain Registry, NDS.
2. **Intelligence Plane:** House/Council, Conveyor, Runtime Agent.
3. **Trust & Evidence Plane:** Security/Policy, evidence/task records, Realtime Status Bot.
4. **Source-of-Truth Plane:** GitHub main/PR/Actions and the canonical `nino-live-status` feed.
5. **Presentation Plane:** existing SVG dashboard and the proposed 3D Command Center.

Target data flow (some edges are design targets, not verified live connections):

```mermaid
flowchart TB
  subgraph APP["Application Plane"]
    AND["Android / Home"]
    WEB["Web UI"]
    MIM["MiM / Brain Registry"]
    NDS["NDS"]
  end
  subgraph INTEL["Intelligence Plane"]
    HOUSE["House / Council"]
    CONV["Conveyor"]
    RUNTIME["Runtime Agent"]
  end
  subgraph TRUST["Trust & Evidence Plane"]
    SEC["Security / Policy"]
    LEDGER["Evidence / Task Ledger"]
    STATUS["Realtime Status Bot"]
  end
  subgraph SOURCE["Source of Truth"]
    GH["GitHub Main / PR / Actions"]
    FEED["nino-live-status"]
  end
  subgraph UI["Presentation"]
    GODOT["3D Command Center"]
    SVG["Existing SVG Dashboard"]
  end
  AND --> WEB
  WEB --> MIM
  WEB --> NDS
  HOUSE --> LEDGER
  CONV --> RUNTIME
  RUNTIME --> SEC
  RUNTIME --> LEDGER
  GH --> STATUS
  STATUS --> FEED
  FEED --> GODOT
  FEED --> SVG
  LEDGER --> GODOT
  SEC --> GODOT
```

Do not interpret every arrow as an existing runtime connection. Each edge must be traced to source, caller, contract, and runtime evidence before being labelled LIVE.

### 4.1 Existing components to reuse

- Android Home already has `HomeActivity.kt`, `MainActivity.kt`, `NativeBridge.kt`, `NinoApp.kt`, and `android/app/src/main/assets/home/index.html`.
- The Home surface has CSS-based 3D room elements, doors, 8-direction character sprites, animation, touch interactions, and a Kotlin/WebView bridge. This is not a Godot scene or proof of an existing 3D engine.
- House coordinator / coordination model / conversation bus include task and agent metadata validation, dependency analysis, lifecycle-envelope validation, cursor and checkpoint validation. The coordinator is read-only; a complete live bus consumer lifecycle was not established.
- Runtime source includes worker, HTTP adapter, audit log, heartbeat, browser provider, policy engine, and Docker sandbox provider. Source presence does not prove a caller, deployment, authenticated ingress, or live execution.
- Existing 2D sprites and room/door assets under `android/app/src/main/assets/home/` can inform 3D art direction. They are references, not 3D models.
- Existing Conveyor contracts include dependency DAG, topology planning, execution fence, path leases, idempotency, checkpoint chain, confidence evaluation, and stable work IDs. Reuse them; do not create a second queue, lease manager, checkpoint engine, or scheduler.
- Existing SVG visualization and the deployed Repository Intelligence Dashboard should remain the canonical 2D/status presentation. The 3D view is an additional presentation client, not a competing status producer.

### 4.2 Subsystem ownership and evidence level

| Subsystem | State owner / interface | Supplied evidence level |
|---|---|---|
| Android Home | Android Activity / WebView | Source verified |
| Web UI | Browser application state | Source verified |
| MiM | Private memory and Brain state | Source + tests present; runtime partial/unknown |
| House | Agent/task snapshots | Read-only coordinator |
| Conversation Bus | Message envelope / cursor contract | Validator; live consumer unverified |
| Conveyor | Task topology / dependency | Source and tests |
| Runtime | Execution lifecycle | Source present; live deployment unknown |
| Security | Capability / policy | Source and policy; live enforcement needs proof |
| CI | Build / test / release evidence | GitHub Actions evidence |
| Doraemon | Repository status reporting | Live feed evidence |
| Skills | Agent operating procedures | Source present; runtime selection needs proof |
| Tools | Validation / admission / reporting | Partial inspection |
| Godot | No owner yet | Not present in inspected tree |

## 5. Runtime truth and evidence rules

The Command Center must distinguish these layers:

- **Source:** code or configuration exists.
- **Loaded:** the relevant application/runtime actually loads it.
- **Tested:** a named test passed on an exact revision.
- **Packaged:** it is included in a build/artifact.
- **Deployed:** the intended deployment is live.
- **Live runtime:** an authenticated, current observation proves the behaviour is running.

A value at one layer never implies the next.

### 5.1 Agent presence states

| State | Minimum evidence |
|---|---|
| RUNNING | Verified actor/runtime identity + active Task ID + authenticated fresh heartbeat |
| IDLE | Authenticated runtime online and authoritative confirmation of no active task |
| BLOCKED | Identified blocker event tied to the active task/runtime |
| FAILED | Execution failure event tied to the task and revision |
| COMPLETED | Completion event plus reconciled output/evidence |
| UNKNOWN | Missing, stale, unauthenticated, contradictory, or incomplete evidence |

No heartbeat or no registry entry must not be interpreted as zero agents or as proof of safety. Missing evidence is UNKNOWN.

### 5.2 Evidence record

Every displayed evidence item should identify:
- Evidence ID and source type.
- Canonical source URI and exact repository revision (where applicable).
- Observed timestamp and freshness.
- Integrity digest or source-provided immutable identifier.
- Verification result and verification method.
- Privacy classification and redaction status.

### 5.3 Freshness and consistency

Use explicit states: `FRESH`, `STALE`, `FUTURE_TIMESTAMP`, `UNKNOWN`, and `OUT_OF_SYNC`.

Never replace unavailable data with zero. Verify full main SHA, feed revision, schema version, observation time, and domain coverage. A feed snapshot is not a substitute for subsystem runtime probes.

## 6. Status Bot, Dashboard, Dots, and provider observations

These are inherited observations from the supplied audit and must be refreshed before implementation.

### 6.1 Realtime Status Bot

- Feed: [nino-live-status](https://github.com/NINO-MARIO/NINO/tree/nino-live-status).
- Supplied coverage: 12 Verified / 20 domains — Partial.
- Main SHA reportedly matched the GitHub snapshot.
- `observed_at`: `2026-12-31T00:51:51.886Z`.
- Repository, main, branches, PRs, workflows, releases, rulesets, and code scanning were reported Verified.
- Main checks, runs, artifacts, and events were Partial.
- Dependabot, secret scanning, branch protection, and Agent Runtime were Unknown.

This is evidence that a repository intelligence producer/feed exists; it does not prove all NINO subsystems are healthy.

### 6.2 Existing Render dashboard

The supplied audit reported:
- Existing Static Site: `nino-repository-intelligence-dashboard`.
- Source repository NINO, tracking `main`, auto-deploy enabled.
- Latest inspected deployment was live.
- IP allowlist was `0.0.0.0/0`.
- Dashboard URL: https://nino-repository-intelligence-dashboard.onrender.com

Do not create another dashboard or expose private evidence through this public surface. Verify current deployment, access policy, data redaction, and cost before relying on it. No Render mutation is authorized by this plan.

### 6.3 Neon

The supplied audit reported project `nino-production`, region `aws-ap-southeast-1`, PostgreSQL 17, two branches, and two idle compute endpoints. This proves a project was observed, not that Android or MiM uses it at runtime. Idle does not prove zero cost.

Do not make the first Command Center release depend on Neon. Trace actual callers and cost/persistence guarantees first. No provisioning, migration, restart, or configuration change is authorized.

### 6.4 Dots and Automations

- Dots was reported `NOT_AVAILABLE` in the inspected ChatGPT session; no Dots task/runtime reference was available to probe.
- Three Automations were reported PAUSED: “พัฒนา NINO ตลอดไป”, “NINO Repo Health Check”, and “World Tech Watch”.
- Automations are not Dots and do not prove a Dots worker is running.
- Do not claim a task was submitted, received, acknowledged, executed, or completed without a real supported handoff and corresponding evidence.
- Recheck current Dots availability only through a supported product surface. Never invent a Dots API or infer availability from historical configuration.

## 7. PR snapshot and delivery caution

The supplied audit listed five open PRs at its observation time:

| PR | Work | Snapshot observation |
|---:|---|---|
| #558 | Dots integration | Draft; Android/Static/House passed; OTA skipped |
| #557 | Audit Intelligence | Non-draft; Android APK/Static/House/Rust passed; OTA skipped |
| #556 | Operating policies | House and Static checks failed |
| #555 | Conveyor policy | Main checks passed |
| #554 | Neon Sync | Draft; Trusted Script Admission failed |

Reported failure causes:
- #556: historical `pr205-system-registry.test.js` expected a different `skills/library/make/skill-writer/Skill.md` SHA; Static gate also found Skill library / missing-gate references.
- #554: Trusted Script Admission did not include the Neon Sync regression test in the trusted GitHub Actions workflow.

At plan assembly, PR #557 was live-read as open, non-draft, with head `763a907bf007db7e6826b5ade63c9e169e4c8a6c`, base `e70c843480ce74a7ce468a3538f42c601a1b9951`, and GitHub `mergeable=true`. This metadata is not proof that required checks, trusted admission, branch rules, ancestry, or Merge Guard all pass. No merge was attempted.

Refresh the complete open-PR inventory and exact-head checks before any later delivery decision. Do not add a PR/task card just to track this plan; continue within the existing authorized work lane.

## 8. Godot architecture decision record (provisional)

### 8.1 Options considered

| Option | Strength | Risk / cost |
|---|---|---|
| Godot native Android | Full Godot renderer and editor workflow; native app integration | Higher Android integration/package complexity |
| Godot Web export | Reuse WebView and HTML shell; CI can export static assets | Web renderer constraints, WebAssembly/WebGL2/WebView compatibility |
| Three.js | Direct JavaScript/WebView integration | Scene tooling and editor workflow must be assembled |
| Babylon.js | Web 3D engine with richer built-in tooling | Additional integration and bundle/runtime complexity |

### 8.2 Provisional direction

**Candidate:** Godot 4.8 Stable + existing NINO Android WebView, with a compatibility spike before committing to the renderer.

The supplied research reported Godot 4.8 Stable dated 2026-12-10 and 4.9 as a development release. Re-verify the supported stable version and official docs at implementation time.

Godot Web constraints to test:
- WebAssembly and WebGL 2.0 support.
- Compatibility renderer for Web; Forward+/Mobile renderers are not Web export targets.
- Start with single-threaded export; do not enable SharedArrayBuffer unless required and justified.
- Test Godot's actual export CSP requirements against NINO's restrictive `default-src 'self'`, `script-src`, and `connect-src`.
- Do not broaden network permissions unnecessarily.

If the Web export fails the actual NINO Android WebView spike or mobile performance budget, compare Godot native Android and Three.js with measured evidence. Do not treat the provisional choice as final.

### 8.3 Proposed integration boundary

```text
NINO Android
  HomeActivity
    WebViewAssetLoader
      Godot Web export (3D scene / avatar / rooms / displays)
      HTML evidence panels and accessible navigation
    Narrow Kotlin read-only adapter
      repository snapshot / PR summary / runtime presence
      evidence references / freshness / consistency
```

Proposed interface only—not implemented:
- `getRepositorySnapshot()`
- `getPullRequestSummary()`
- `getRuntimePresence()`
- `getEvidenceReferences()`
- `getFreshness()`

Do not expose the existing broad `HomeBridge` to Godot. Create a narrow read-only contract only after the compatibility and security design is approved. Preserve WebViewAssetLoader, URL allowlists, JavaScript bridge validation, and CSP.

## 9. Scene and room blueprint

### 9.1 Main Command Hall

- One avatar at a large central workstation.
- Main wall display for Repository, Main SHA, PRs, CI, and system health.
- Secondary screens for MiM, House/Council, Conveyor/Runtime, and Security.
- Policy/document shelves and physical folders.
- A clear evidence-access area and doors to subsystem rooms.
- The scene should remain compact and legible on a phone; do not start with a huge city or sprawling facility.

### 9.2 Proposed rooms

| Room | Data owner | Display responsibility |
|---|---|---|
| Command Hall | Repository Intelligence | Main SHA, PR, CI, health |
| MiM Laboratory | MiM | Brain registry, model capability, evaluation; never raw private memory |
| House Chamber | House | Council and Agent/Task contracts |
| Conveyor Room | Conveyor / Runtime | DAG, leases, execution evidence |
| Security Vault | Security / Policy | Policies, capabilities, findings |
| Android Platform | Android | Activities, WebView, app lifecycle |
| Build Observatory | GitHub Actions | APK, WASM, workflows |
| Archive Library | Skills / Docs | Policies, Skills, checkpoints |
| External Gateway | Provider adapters | Render, Neon, external integrations; read-only until explicitly authorized |

### 9.3 Mobile interaction

- Portrait-first; landscape supported.
- Isometric camera, initial angle approximately 30–40 degrees (to validate for legibility).
- Tap an object to open a bottom sheet with summary, freshness, and evidence links.
- Drag to rotate; pinch to zoom; double-tap to enter a room; Back returns to the hall.
- Provide accessible HTML navigation and a 2D fallback. Data inspection must not depend on moving the avatar.
- Respect reduced motion, low-memory devices, background/resume, and touch target sizes.

## 10. Screen-to-subsystem mapping

| Object | Data | Canonical source |
|---|---|---|
| Main Display | Main SHA | GitHub API + status feed |
| PR Monitor | PR, head/base, checks | GitHub REST |
| CI Monitor | Workflow runs | GitHub Actions |
| MiM Display | Brain capability/tests | `mim/**` and verified runtime contracts |
| House Display | Agent/task snapshots | `house/**` plus live lifecycle evidence |
| Runtime Display | Task execution | `runtime/agent/**` plus authenticated runtime |
| Security Display | Capability/policy | `runtime/security/**` and policy |
| Archive | Documents/Skills | `docs/**`, `skills/**` |
| Bug Cabinet | Bugs/worms | `house/BUGS-WORMS.md` and structured ledger |
| Evidence Monitor | Source/test/check references | Canonical evidence sources |

All screens should reuse the same canonical status/evidence model as the existing dashboard. Do not invent a second dataset to make the scene appear active.

## 11. Security and privacy model

| Threat | Required control |
|---|---|
| Prompt injection from README/PR/comments | Treat as untrusted data; never as authority |
| XSS through PR/title/log text | Escape text; do not render untrusted HTML |
| Path traversal | UI cannot submit arbitrary repository paths |
| Token leakage | No credentials in Godot/JS assets |
| Fake heartbeat | Authenticated actor/runtime identity and signed or otherwise verifiable telemetry |
| Replay | Timestamp, sequence, event ID, and bounded replay protection |
| Stale feed | SHA and freshness validation |
| Private MiM memory exposure | Separate storage and permissions; no raw-memory route |
| Shell execution | No terminal execution in 3D scene |
| Unauthorized actions | Read-only adapter for initial releases; existing confirmation gates for any later controls |

Public feed data must be redacted and treated as public. Private evidence must not be copied into a public dashboard or static asset bundle.

## 12. Mobile-first delivery plan

The owner has only a phone. The development path should therefore use repository source and GitHub Actions for build/export; the phone is the inspection and verification device.

Proposed flow:

```mermaid
flowchart TD
  A["Godot project in GitHub"] --> B["GitHub Actions"]
  B --> C["Headless import"]
  C --> D["Godot tests"]
  D --> E["Web export"]
  E --> F["Artifact + SHA-256"]
  F --> G["WebView integration tests"]
  G --> H["APK build"]
  H --> I["Release candidate"]
  I --> J["Owner verifies on phone"]
```

Candidate source layout (not created):
```text
command-center/
  project.godot
  scenes/
  scripts/
  assets/
  tests/
  export_presets.cfg
```

Exported files would be a separate generated artifact, potentially under `android/app/src/main/assets/home/command-center/`, only after path and packaging ownership are confirmed. Do not hand-edit generated output.

Hosting order:
1. Bundle local scene assets for NINO Android/offline use.
2. Reuse the existing public dashboard for redacted public status.
3. Add hosting only if a verified requirement cannot be met by existing repository/GitHub surfaces and the owner explicitly authorizes the exact provider/resource/action and cost.

## 13. Phased implementation gates

| Phase | Work | Acceptance gate |
|---:|---|---|
| 0 | Complete deep audit and contracts | Coverage, ownership, runtime truth, policy provenance, and owner-approved architecture |
| 1 | Empty Godot room + one avatar | Headless import/build and real Android WebView rendering |
| 2 | Main display | Reads verified live feed; SHA/freshness shown |
| 3 | Evidence drill-down | Every meaningful value opens exact source/revision |
| 4 | Subsystem rooms | Every room maps to a real data owner and contract |
| 5 | Runtime presence | Authenticated heartbeat/task evidence; no fake activity |
| 6 | Optional controls | Only through existing permission/confirmation gates and separately authorized scope |

Recommended first implementation experiment is Phase 1 compatibility spike only. Do not build multiple rooms or add controls before it passes.

## 14. Test and acceptance plan

| Test | Expected result |
|---|---|
| Godot headless import | PASS |
| Godot Web export | PASS |
| WebAssembly load | PASS |
| WebGL2 support | PASS |
| NINO Android WebView | PASS on target device |
| Touch interaction | PASS |
| Portrait / landscape | PASS |
| Offline scene | PASS |
| Cached stale feed | STALE |
| Main SHA mismatch | OUT_OF_SYNC |
| Missing feed | UNKNOWN |
| No live Agent evidence | UNKNOWN |
| Fake heartbeat | Rejected |
| Invalid signature | Rejected |
| Malformed JSON | No scene crash; safe UNKNOWN |
| XSS payload | Rendered as inert text |
| Private memory access | Denied |
| WebView renderer crash | Recoverable |
| Background / resume | State remains consistent |

Performance targets to measure (not achieved results):
- 30 FPS minimum target; 60 FPS stretch target.
- No continuous jank caused by data refresh.
- Pause non-essential animation in background.
- Provide low-quality rendering preset.
- Measure memory, startup, thermal/battery impact, and asset download size on the actual phone.

## 15. Findings register

| ID | Severity | Finding | Next proof / action |
|---|---|---|---|
| NINO3D-001 | High | Full recursive tree confirms no Godot project or Godot scene assets on the inspected main SHA | Keep implementation unstarted until the compatibility and architecture gates pass |
| NINO3D-002 | Medium | Existing Home 3D is CSS-based | Trace Home lifecycle and renderer boundary |
| NINO3D-003 | High | Status feed coverage reported 12/20 | Inspect producer schema and missing domains |
| NINO3D-004 | Critical | Runtime source and CI tests exist, but no deployed worker or authenticated live heartbeat is proven | Verify a real worker deployment, authenticated heartbeat, and active task before showing RUNNING |
| NINO3D-005 | High | House coordinator is read-only; bus lifecycle contracts exist, but no live consumer completing the lifecycle is evidenced | Prove fetched → injected → acknowledged → completed from a real consumer |
| NINO3D-006 | Medium | Dots unavailable in inspected session | Recheck supported Dots surface; no invented API |
| NINO3D-007 | High | Godot Web/CSP/WebView compatibility untested | Run bounded compatibility spike |
| NINO3D-008 | Medium | Asset provenance/licensing incomplete | Audit asset origin and licenses |
| NINO3D-009 | Medium | Neon project is a preview-only encrypted-sync workstream, not a proven Runtime or Command Center backend | Keep it out of the 3D control path unless an authorized, tested caller is later demonstrated |
| NINO3D-010 | High | Directory-level inventory of 16 remaining root directories is complete; code-level review remains selective, not exhaustive | Continue targeted source/dependency review for security, callers, assets, and device integration |

Severity is provisional and should be recalibrated against impact, exploitability, and actual exposure during the deep audit.

## 16. Known unknowns to resolve

- Is an Agent Runtime process actually running?
- Is `NINO_AGENT_STATUS_URL` configured and consumed by an authenticated caller?
- Does House delivery have a live consumer completing the full lifecycle?
- Do all MiM Brain Registry entries have actual callers, or are some registrations only?
- Are Blood/WASM modules loaded and functioning in Android runtime?
- Is Runtime Worker deployed, or only present in source/tests?
- Is Docker Sandbox invoked by a real runtime caller?
- Does Android/Web actually call Neon?
- Does Godot Web export pass the exact NINO CSP and Android WebView?
- Is 3D performance acceptable on the owner's phone?
- Are all `games/**` and `third_party/**` assets licensed for reuse?
- What are the effective main branch protection/ruleset requirements?

## 17. Council checkpoint (analytical roles, not process claims)

This is a structured review, not a claim that five separate Agent processes ran.

| Perspective | Challenge / conclusion |
|---|---|
| Raven — Architecture | Preserve Home as NINO's Command Center; do not combine all execution into Home. |
| Lumen — Evidence | Canonical feed exists, but coverage is Partial; runtime domains remain Unknown. |
| Vesper — Plan | Run Godot Web compatibility spike before building rooms. |
| Kiro — Adversarial review | CSP, WebView, fake heartbeat, and public-data exposure are key risks. |
| NINO — Synthesis | Existing systems own state; 3D is a presentation layer with evidence drill-down. |

## 18. Decision and next safe step

**Blueprint status: DRAFT — NOT APPROVED FOR IMPLEMENTATION.**

Reasons:
1. Deep source audit is incomplete (15/26 root directories not deeply inspected).
2. Agent runtime and House live-delivery lifecycle lack sufficient live evidence.
3. Godot Web export has not been tested in NINO's Android WebView.
4. Status feed coverage is Partial.

Next sequence:
1. Refresh live main SHA, open PR inventory, exact-head checks, and policy provenance.
2. Complete deep audit of the 15 untested root directories, following their actual dependencies and relevant tests.
3. Prove or disprove Agent Runtime, House delivery, MiM callers, Docker sandbox caller, and Neon call paths.
4. Inspect the existing feed producer and close domain-coverage gaps where authorized.
5. Run a bounded Godot Web/CSP/WebView compatibility spike only after the audit and architecture gate is accepted.
6. Submit a final implementation blueprint with measured device constraints and explicit owner decisions.

The intended headquarters may contain empty rooms. An empty or UNKNOWN room is more truthful and useful than a visually busy room that invents agents or activity.

---

## 19. Activity record and scope

The preceding audit reported these activities:

| Activity | Reported result |
|---|---|
| Read main and policy sources | Completed, with two policies sourced from PR #556 branch rather than main |
| Recursive tree inventory | Completed; 3,025 entries, not truncated |
| Open PR inventory | Completed; five open PRs at snapshot time |
| Exact-head checks | Inspected; results were mixed and some jobs still running/skipped |
| Status Bot / feed | Inspected; Partial coverage |
| Render inventory | Read-only inspection |
| Neon inventory | Read-only inspection |
| Dots availability | NOT_AVAILABLE in that session |
| Godot official documentation | Reported reviewed; refresh version/docs before implementation |
| Create Godot project | NOT DONE |
| Create server | NOT DONE |
| Repository mutation in that audit | NOT DONE |
| Open PR in that audit | NOT DONE |
| Deploy / provider mutation | NOT DONE |
| Physical-device test | NOT DONE |
| Tests executed by auditor | 0 |

This plan was added separately to the existing Audit Intelligence work lane. Adding this document does not mean the audit is complete, the Blueprint is approved, or implementation has begun.

---

## 20. Follow-up evidence update — 2026-12-31

This section supersedes the earlier supplied snapshot wherever newer live evidence below differs. It does not approve implementation or change the read-only scope.

### 20.1 Repository and PR evidence

- Live main: e70c843480ce74a7ce468a3538f42c601a1b9951.
- Recursive Git tree: **3,025 entries, not truncated**.
- The 16 remaining root directories were enumerated at tree level: .agents, .nino, ai, assets, css, datasets, games, icons, legacy, local-ai, packs, patches, plans, research, services, and third_party. This completes the directory inventory, **not** an exhaustive source audit of every file in those trees.
- Five open PRs were verified: #554–#558. Existing plan carrier PR [#557](https://github.com/NINO-MARIO/NINO/pull/557) remains OPEN, not merged; head 581b1a217e3a044933f3154832e9247d8db3b646, base e70c843480ce74a7ce468a3538f42c601a1b9951, 27 commits ahead / 0 behind. This update stays on the same PR and same plan file.

### 20.2 Runtime: source and tests are real; live deployment is not proven

- Main contains a persistent Node Runtime implementation: runtime/agent/worker.js, http-adapter.js, runtime-agent.js, heartbeat-reporter.js, client.js, Dockerfile, Compose configuration, systemd unit, journal, and security providers.
- .github/workflows/runtime-agent.yml runs syntax checks, Runtime regression tests, Docker image build, and a container health smoke test. It has **no deployment step**.
- house/test.js invokes Runtime security, agent/server/client, worker, heartbeat, worker-pool, GitHub observer, deployment, command-handler, repair-supervisor, and browser-session tests. The exact PR #557 head's **NINO Repository Intelligence Tests** run completed successfully; its workflow runs node house/test.js. This proves CI tests ran at that revision, not that a worker is deployed.
- Current Render inventory: 8 services (6 static sites, 2 web services), **no Background Worker**, no Render Workflow, and no Render Postgres or Key Value instance. The nino-browser-api web service belongs to the separate NINO-Browser repository; it is not the NINO persistent Runtime worker.
- Therefore: **RUNTIME SOURCE = VERIFIED; CI TEST PATH = VERIFIED; DEPLOYED WORKER = NOT VERIFIED; LIVE AGENT = UNKNOWN.** No source file, successful test, Docker image, or web service should be presented as a live Agent.

### 20.3 House and Android execution boundaries

- house/coordinator.js explicitly has no filesystem, network, session hooks, capability grants, or task execution. It validates and plans from supplied snapshots.
- house/conversation-bus.js defines delivery states through posted → fetched → hook_output_emitted → injected → seen → acknowledged → completed; house/delivery-store.js is a local append-only delivery ledger. No authenticated live consumer completing the whole lifecycle was evidenced in this audit.
- Android Shell.java starts process-backed /system/bin/sh sessions inside the app process. The UI asks before opening a real terminal and applies command filters, but this is not the Node Runtime, not a Docker sandbox, and not a remote persistent worker. The 3D scene must not expose this shell or infer worker presence from an Android terminal session.

### 20.4 3D and visual asset evidence

- The recursive tree contains no project.godot, .tscn, .tres, .glb, .gltf, .blend, .fbx, or generic .obj scene assets.
- Existing Android Home is a **CSS 3D** four-wall room: .scene uses perspective, .room uses transform-style: preserve-3d, and wall transforms rotate around the Y axis. Existing character assets are 2D sprite/direction and walk/run/sit sets.
- tools/nds-rust/src/gpu3d.rs and render3d.rs implement the Nintendo DS emulator's specialized 3D pipeline; they are not a reusable Godot scene project or a general Command Center renderer.
- assets/ is primarily PNG/WebP/MP4/SVG scene media; games/ is a large web-game tree dominated by raster assets; third_party/wllama includes a WASM runtime. These do not establish a Godot project.
- The existing Home remains the preferred integration host; the 3D layer should be presentation-only and consume the existing evidence feed rather than create another status producer.

### 20.5 Neon, local AI, and gateway boundaries

- Live Neon inventory shows project nino-production in aws-ap-southeast-1, with branches main and nino-neon-sync-pr-2026-12-30; both listed compute endpoints are idle/suspended.
- Open PR #554 is a draft for **opt-in encrypted memory sync**. Its own scope states that the Function source is not deployed and the client encryption helper is loaded but not called by the app; no user memory was uploaded. This is not a Command Center or Runtime backend.
- No database query was run: inspecting a suspended branch's schema through the available read-only database inspection would wake its compute. No Neon resource was changed.
- services/nino-team-gateway/README.md says the Remote MCP gateway is design-only with no executable server or public endpoint. local-ai/ is a browser-side adapter for a user-supplied OpenAI-compatible endpoint, not a hosted NINO Agent Runtime.
- No Dots-specific tool surfaced in this session's connected tool catalog. This is a session capability observation, not proof that the user's product account lacks Dots.

### 20.6 Status feed and coverage

- The latest fetched nino-live-status/repo-intelligence.json in this audit reports Main SHA e70c843..., **Partial coverage (12/20 domains)**, and agent_runtime=Unknown because the Agent Sentinel status endpoint and operator credential are not configured.
- Its observation timestamp is 2026-12-31T01:17:44.652Z. Treat it as a historical observation once outside its freshness window; do not label it live merely because its branch exists.
- The exact PR #557 Repository Intelligence workflow run inspected in this session completed successfully, but only its own covered test suite is verified. Missing protection, Dependabot, and secret-scanning evidence remain Unknown where the feed reports API 403.

### 20.7 Updated decision

**Blueprint remains DRAFT — IMPLEMENTATION NOT STARTED.**

The audit has improved the evidence boundary: Runtime source and CI are proven, but deployed worker and live Agent remain Unknown; House has contracts but no proven live consumer; Neon is an unrelated preview-only sync branch; and Godot is absent from the current source tree. The remaining implementation gate is a bounded Godot Web export + exact NINO CSP + Android WebView compatibility spike, preceded by targeted review of security boundaries, asset provenance, and existing Home lifecycle. Do not provision infrastructure, deploy a worker, wake Neon compute, add a new status service, or expose shell controls as part of this phase without the specific required authorization.

**No Godot project, scene, server, workflow, issue, or new PR was created in this follow-up audit.**
