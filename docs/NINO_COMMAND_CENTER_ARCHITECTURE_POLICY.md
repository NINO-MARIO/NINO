# NINO Command Center Architecture Policy

**Policy ID:** NINO-COMMAND-CENTER-001  
**Status:** Owner-directed target architecture; implementation is incremental and evidence-gated.  
**Applies to:** NINO Home, Android Launcher integration, app routing/lifecycle, shared runtime, Rust core, Blood/WASM modules, and every NINO app experience.

## 1. Owner intent — preserve this meaning

**NINO Home is the Command Center / base station for the whole NINO installation. It is not merely an app picker, a theme screen, or a decorative launcher.**

Home may retain its Android Launcher role and visual identity while evolving into the central coordination layer for app discovery, routing, lifecycle coordination, shared capabilities, resource governance, health/status, and recovery. Every app experience belongs to one coherent NINO platform.

The product direction is **one NINO installation with multiple app experiences**. NINO Chat, MiM, NDS, Games, Store, Settings, and future experiences may each expose their own Android Launcher entry/activity while sharing the NINO package, installation, approved runtime services, and local data boundaries. A launcher entry does not imply a separately installed APK, a separate Android package, or a separate process.

Do not reduce Home to a menu, and do not turn it into a mandatory synchronous bottleneck through which every app operation must pass.

## 2. Target architecture

The following diagram is the owner's requested target architecture. It is a design contract, **not evidence that every connection or runtime is already implemented**.

~~~mermaid
flowchart TB
    OS[Android OS]
    CORE[NINO Command Center]
    RUST[Rust Core Runtime]
    BLOOD[Blood / WASM Modules]
    ROUTER[App Lifecycle & Routing]
    RESOURCE[Resource Manager]
    NINO[NINO Chat]
    MIM[MiM]
    NDS[NDS]
    GAMES[Games]
    STORE[Store]
    SETTINGS[Settings]

    OS <--> CORE
    CORE <--> RUST
    RUST <--> ROUTER
    RUST <--> RESOURCE
    CORE <--> BLOOD
    ROUTER --> NINO
    ROUTER --> MIM
    ROUTER --> NDS
    ROUTER --> GAMES
    ROUTER --> STORE
    ROUTER --> SETTINGS
~~~

### 2.1 Responsibilities and boundaries

- **Android OS:** remains the authority for Activity/task lifecycle, process scheduling, permissions, notifications, package installation, and platform APIs.
- **NINO Command Center (Home):** owns the platform-facing coordination contract and user-facing home experience. It exposes stable commands/events and status, but should remain lean and must not own every app's private state.
- **Rust Core Runtime:** a candidate for bounded shared core logic such as routing policy, resource accounting, scheduling decisions, and high-performance native services. Reuse existing Rust work where suitable. Rust adoption is not a mandate to rewrite all Android or UI code.
- **Blood / WASM Modules:** provide modular, capability-bounded components where sandboxing, portability, or controlled extension is valuable. A WASM module must not gain Android OS privileges merely because it is loaded by the Command Center.
- **App Lifecycle & Routing:** resolves app identity, validates launch requests, dispatches to the correct Android entry point, tracks lifecycle events, and handles unavailable/failed targets. It must preserve direct Android lifecycle behavior and avoid routing loops.
- **Resource Manager:** coordinates shared resource budgets and telemetry where the host exposes them. It must not pretend to create extra CPU/GPU/RAM, and must not monopolize the main/UI thread.
- **App experiences:** NINO Chat, MiM, NDS, Games, Store, and Settings remain separately addressable destinations with clear ownership and failure boundaries. Each experience must continue to work when unrelated experiences are unavailable.

### 2.2 Control plane versus app execution

The Command Center is the **control plane**, not the only execution path. Android continues to launch and manage Activities. Apps should be able to run their own UI and work without a synchronous round-trip through Home for every interaction. Shared services may be called directly through narrow, versioned contracts.

A Home restart, UI crash, or unavailable optional WASM module must not unnecessarily crash or corrupt other app experiences. Persisted state belongs to its owning app/service, not to transient Home UI objects.

### 2.3 Platform and capability security

- Android/Kotlin remains the trusted adapter for Android framework APIs, Activity lifecycle, OS permissions, and user-consent prompts.
- Rust and WASM components receive only the capabilities explicitly granted by their host interfaces. No module may bypass Android permissions or user consent.
- Validate app IDs, route arguments, message sizes, resource requests, and module manifests at boundaries.
- Keep personal MiM memory local-first and isolated. Generic app routing/resource services must not receive private memory contents unless an explicitly authorized capability requires it.
- Cloud services are optional consumers/extensions, not a prerequisite for the local Command Center. Do not require a user-owned LLM API key for core navigation, routing, or offline app operation.
- Log lifecycle and performance metadata with request/app identifiers where useful; do not log secrets or private memory contents.

## 3. Architecture decision rules

1. **Inspect before replacing.** Read the existing HomeActivity, Android manifest, bridges, Rust crates/JNI bindings, Blood/WASM host, build integration, and tests before choosing a migration.
2. **Measure before moving code.** Identify actual bottlenecks with repeatable profiles. Do not assume Rust or WASM is automatically faster than Kotlin/Java or the existing WebView implementation.
3. **Reuse before duplicating.** Extend current runtime, routing, registry, event, resource, and test systems where they fit. Do not create parallel routers or duplicate lifecycle managers.
4. **Keep the hot path short.** UI launch and input must not wait on nonessential telemetry, network access, module discovery, or a full-system scan.
5. **Bound all coordination.** Define timeouts, queue limits, cancellation, backpressure, memory budgets, and deterministic fallback behavior.
6. **Fail independently.** An app or module failure should be contained to its owner and reported accurately; do not cascade failure across the installation.
7. **Preserve existing behavior.** Migration is additive by default. Keep a working fallback until parity and regression coverage are demonstrated.
8. **Do not claim implementation from a diagram.** Label each component as planned, source-present, loaded, tested, packaged, emulator-validated, or device-validated based on evidence.

## 4. Required staged engineering path

### Stage A — establish the real baseline

- Capture the live main SHA and inspect open PRs and exact-head checks.
- Read this policy, AGENTS.md, Skill.md, NOW.md, TASK_STATE.md, BUILD_STATE.md, and relevant Android/security policies.
- Map HomeActivity, Android manifest entries, WebView/native bridges, app destinations, game entrypoints, and shared state ownership.
- Inventory existing Rust code, native bindings, Blood/WASM runtime/host, and build/test wiring.
- Identify current direct-launch paths and dependencies on Home.

### Stage B — profile and define contracts

Measure on the supported target device and controlled emulator where available:
- cold and warm launch latency, app-to-app switching latency, and UI frame pacing/jank;
- Home and per-app CPU and memory use, including peak and idle conditions;
- resource contention with multiple app experiences active;
- startup/recovery behavior when Home, Rust services, or a WASM module is unavailable;
- offline behavior, battery/thermal impact, and long-session stability.

Define versioned route, lifecycle-event, resource-budget, health, and capability contracts before implementation. Record the device, build SHA, conditions, and raw measurement method.

### Stage C — incremental implementation

- Keep the Android platform adapter responsible for OS integration.
- Extract only measured, well-bounded shared logic into Rust where benchmarks justify it.
- Host Blood/WASM modules behind a narrow, sandboxed capability interface.
- Separate app routing from Home UI rendering so app launches do not depend on Home remaining in the foreground.
- Add shared resource governance only where telemetry and enforcement can be measured.
- Expose each approved app experience through its own launcher entry as required, while preserving the one-installation model.

### Stage D — acceptance and regression gates

A migration is accepted only when:
- existing app launch paths and launcher entries still work;
- each app can launch directly and does not require Home UI to remain alive;
- route validation, permission boundaries, cancellation, timeouts, and failure isolation are tested;
- Rust/WASM integration has reproducible host and Android build evidence;
- cold/warm launch, switching, memory, responsiveness, and offline results are compared against the baseline;
- no material regression is hidden by averages; report p50/p95 and peak resource use where sample size permits;
- emulator and physical-device results are reported separately;
- fallback/rollback remains available until the replacement is verified.

No numeric performance target is implied by this policy until a baseline and target-device measurement protocol are recorded.

## 5. App experience map

The Command Center routes to these platform destinations:

| Destination | Meaning |
|---|---|
| NINO Chat | Main conversational app experience |
| MiM | Personal offline-capable companion experience; memory remains separately owned |
| NDS | NDS app experience |
| Games | Game experiences; individual games may receive direct launcher entries |
| Store | NINO store experience |
| Settings | Platform and app settings |

Games shown on Home are intended to become directly addressable app experiences, not remain trapped as buttons inside Home. Their display names and launcher labels must be derived from the actual game identity and approved product naming; do not silently invent or rename shipped games during a technical migration.

## 6. Session continuity requirement

For any task involving Home, Launcher, app routing/lifecycle, shared resource management, Rust Core Runtime, or Blood/WASM integration, every AI/agent MUST:

1. Read this policy before proposing or changing the relevant architecture.
2. Recheck live main, current open PRs, exact PR heads/checks, and the current app/runtime source.
3. Treat this diagram as the owner's durable intent, not as proof of current implementation.
4. Preserve one-installation/multiple-experiences semantics and the control-plane boundary.
5. Record decisions, measured evidence, implementation state, and unresolved risks in the repository's approved continuity files.
6. Never change unrelated PR scope or add work to an existing PR without explicit direction.

## 7. Non-goals and prohibited shortcuts

- Rewriting all of Home in Rust or Blood/WASM without profiling and parity evidence.
- Turning Home into a required synchronous proxy for every app action.
- Treating each launcher entry as a separate APK/package by default.
- Giving WASM modules ambient Android permissions or unrestricted native access.
- Moving private MiM memory into a global shared store for convenience.
- Requiring a cloud LLM, paid API key, or external infrastructure for core platform navigation.
- Claiming smoothness, isolation, offline capability, or device compatibility without reproducible tests.

**Owner direction:** Home is NINO's Command Center/base station. Improve the architecture around that purpose; do not reduce or replace the purpose itself.



## 8. Command Center operating contract

The Command Center has three cooperating responsibilities. Keep them distinct so the Home screen remains responsive and does not become a monolithic application manager.

### 8.1 Command Center — platform control plane

- Preserve Home's Android Launcher role while making it the coordination surface for the NINO installation.
- Coordinate app discovery, launch/switch requests, lifecycle observations, system health, user-visible status, and notification entry points.
- Expose a narrow internal API for approved app experiences and shared services. The API must be versioned, typed, documented, and validated at every boundary.
- Route requests to the owning app/service; do not make Home UI the mandatory synchronous hop for ordinary app work.
- Keep the Home UI lightweight. Nonessential indexing, telemetry, network work, and module discovery must not block first render, input, or app launch.
- Android remains authoritative for Activity/task lifecycle, process scheduling, background execution limits, permissions, and notification delivery. The Command Center observes and coordinates; it does not replace Android's system services.

### 8.2 App lifecycle, routing, and internal API

- Every launch target has a stable app ID, declared entry point, supported API version, and explicit owner.
- Validate app IDs, route parameters, caller identity/capabilities, payload sizes, and requested operations before dispatch.
- Define bounded timeouts, cancellation, queue limits, backpressure, duplicate-request handling, and deterministic fallback/error responses.
- Lifecycle events should describe states such as requested, starting, foreground, background, stopping, stopped, unavailable, and failed. Do not infer that an app is alive merely because it appears in the catalogue.
- Preserve direct Android launch paths. Routing must not create loops between Home and an app's entry Activity.
- Shared services should be called through narrow contracts with least-privilege capabilities. Do not expose unrestricted native bridges or broad filesystem/network access to every app.
- App-private state remains owned by that app. In particular, generic routing, status, and resource services must not ingest MiM private-memory contents.
- App-to-app communication is opt-in and contract-based; one app must not inspect or mutate another app's private state by default.

### 8.3 Resource Manager, WebView, notifications, and health

- Separate resource policy/telemetry from Home UI rendering. The Resource Manager may observe CPU time, memory use, WebView counts/footprints, queue depth, and lifecycle pressure where the platform exposes reliable measurements.
- Android's scheduler and memory manager remain the enforcement authorities. NINO cannot promise to reserve arbitrary CPU/RAM, prevent Android from reclaiming a process, or make a device exceed its hardware limits.
- Use measured per-app budgets, bounded caches, admission/defer decisions, and graceful degradation. Never block the UI thread for resource scans or nonessential reporting.
- Treat WebView instances as resource-bearing app components with explicit ownership and lifecycle. Avoid one mutable global WebView shared across unrelated app experiences unless isolation, navigation state, and lifecycle behavior are proven safe. Pooling, reuse, eviction, and destruction policies must be benchmarked rather than assumed.
- Coordinate notifications through Android notification APIs and channels, respecting runtime permission, user settings, and app ownership. The Command Center may aggregate status but must not silently bypass Android notification controls.
- Health/status events must be lightweight, timestamped, attributable to an app/service, and distinguish healthy, degraded, unavailable, failed, stale, and unknown. Do not report a missing heartbeat as proof that an app is stopped or safe.

## 9. Technology selection and migration rules

| Technology | Intended responsibility | Boundary |
|---|---|---|
| Kotlin / Android | Launcher and Activity integration, Android framework APIs, permissions, notifications, package/intent integration, and lifecycle adapters | Remains the trusted native platform adapter; do not move OS authority into a portable runtime |
| Rust | Candidate shared core for deterministic routing logic, resource accounting/policy, bounded queues, and performance-sensitive reusable services | Adopt only where profiling and parity tests show a meaningful benefit; keep JNI/FFI contracts narrow and versioned |
| Blood / WASM | Candidate modular UI or app modules that benefit from portable execution and sandboxed capability access | No ambient Android privileges; host grants explicit capabilities and enforces resource, memory, and execution limits |

Decision rules:

1. Inspect the current Kotlin Activities/manifest, WebView bridge, Rust crates and JNI bindings, Blood/WASM host, existing routers, resource code, and tests before proposing replacement.
2. Reuse existing components and contracts where they already meet the need. Do not create parallel routers, lifecycle managers, resource managers, or event buses.
3. Keep Android-specific operations in Kotlin/native adapters. Rust and WASM must request such operations through validated host interfaces.
4. Move only bounded logic whose performance, portability, or isolation benefit is measurable. Language preference alone is not an engineering justification.
5. Keep a working fallback during migration. Require behavioral parity, security-boundary tests, and reproducible measurements before removing it.
6. A WASM sandbox is only as strong as its host imports, memory/fuel limits, filesystem/network grants, and runtime configuration. Verify the actual Blood/WASM host implementation; do not infer isolation from the .wasm file format alone.

## 10. One installation, multiple app experiences — including games

- NINO remains one installation/package by default. Multiple app experiences may have separate Android Launcher entries implemented through suitable Activities or Activity aliases within the same package, subject to manifest and device validation.
- A launcher entry is an entry point, not a separate APK, package, install lifecycle, or guaranteed process boundary. Do not create separate packages merely to obtain separate icons.
- NINO Chat, MiM, NDS, Store, Settings, and Games are first-class destinations in the app registry, each with a stable identity, entry point, lifecycle contract, and private-state owner.
- Games surfaced from Home should be directly addressable app experiences rather than buttons that only work inside the Home screen. A game may have its own launcher entry while sharing the NINO installation and approved runtime services.
- Names such as **NINO Arcade**, **NINO Outlaw**, and **NINO Zombie** are proposal examples only. They are not approved renames, package IDs, or evidence of implemented entries. Preserve shipped game identity and require explicit product naming approval before changing visible names.
- Keep each game's save data, settings, and runtime state under its own ownership boundary. A game failure must not corrupt unrelated app data.
- Verify each entry on supported Android versions: launcher discovery, labels/icons, direct cold start, warm start, task/back-stack behavior, orientation, process recreation, and upgrade compatibility.
- Do not claim that multiple launcher entries are independent apps or processes unless the manifest, package metadata, runtime behavior, and tests establish that fact.

## 11. Home failure isolation and acceptance measurements

The intended resilience property is that an app experience does not depend on the Home UI remaining visible or continuously alive. The implementation must respect Android's actual process model:

- App launch and active work should not require a synchronous callback to the Home Activity after dispatch.
- Home Activity recreation or UI failure should not invalidate another app's owned persistent state or corrupt its session.
- If Home and an app share one Android process, a fatal process crash can still terminate both. Do not promise process-level isolation without a deliberately separate process/service boundary and tests proving it.
- Add process separation only when it solves a demonstrated failure or resource problem and its IPC, memory, startup, and lifecycle costs are measured.
- Recovery must re-read authoritative app/service state and tolerate duplicate or interrupted lifecycle events.

Before selecting a migration or claiming improvement, establish a repeatable baseline and compare the same scenarios on the same build/device conditions:

- Home first-render and input responsiveness;
- cold and warm app launch latency, plus app-to-app switching latency (report p50/p95 where sample size supports it);
- frame pacing/jank during Home interaction and app transitions;
- Home and per-app CPU use, idle and peak memory, and WebView instance/memory counts;
- behavior under concurrent app activity and memory pressure;
- crash/ANR rates, queue wait, timeout/cancellation behavior, and recovery after Home Activity recreation or process restart;
- battery/thermal impact and offline operation over a representative session.

Record device model, Android version, build/source SHA, app state, test procedure, sample count, raw measurements, and whether results came from emulator or physical device. Emulator and physical-device evidence must remain separate. No numeric performance target is implied until the baseline and supported-device target are documented.

A migration is accepted only when the relevant direct-launch, API-boundary, capability, lifecycle, resource-pressure, failure-isolation, offline, and regression tests pass on the exact candidate revision, and measurements show no material regression. Report unavailable measurements as NOT RUN/UNKNOWN rather than filling gaps with estimates.
