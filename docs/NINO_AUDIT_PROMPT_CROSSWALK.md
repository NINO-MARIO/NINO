# NINO Audit Prompt Crosswalk

Source reviewed: [ohmiler/awesome-web-audit-prompts](https://github.com/ohmiler/awesome-web-audit-prompts) README and prompt catalogue. The source describes 29 prompts: 26 topic audits plus Quick Audit, Full Audit, and Re-Audit. NINO adopts the evidence-led workflow and adapts the topic coverage; it does not copy the source prompt corpus.

| Source prompt / topic | NINO adaptation | Decision |
|---|---|---|
| Feature Verification | Trace user journey through UI, adapter, model/service, persistence, and visible result | Adopt |
| Business Logic | Verify permissions, state transitions, quotas, idempotency, and calculations with synthetic fixtures | Adapt; no commerce assumptions |
| Architecture | Map Android/Kotlin, Rust HTTP transport, NDS Rust/WASM, Web Unit, MiM Registry, APIs and storage; distinguish implemented routing from design-only brains | Adopt |
| Frontend | Inspect web/chat/home rendering, accessibility, responsive layouts, and error states | Adapt |
| Backend | Inspect Kotlin/native bridges, the Rust HTTP transport, NDS Rust/WASM interfaces, workers and server functions actually present | Adapt |
| Database | Inspect local stores and optional Neon schemas, RLS, migrations, ownership | Adapt |
| API Contracts | Validate bridge/API schemas, version compatibility, error contracts | Adopt |
| Integration | Trace cross-layer data flow and failure propagation | Adopt |
| Accessibility | Keyboard, screen-reader semantics, focus, contrast, reduced motion | Adopt |
| I18n / Localization | Thai/English strings, Unicode, dates, locale and timezone handling | Adopt |
| SEO | Public documentation/site discoverability only; N/A for private app surfaces | Conditional |
| PWA / Offline | Offline-first behavior, cache consistency, recovery after network loss | Adapt |
| Files & Media | Import/export, local media handling, path validation, size limits | Adapt |
| Email & Notifications | Android notifications and any explicitly implemented outbound notifications | Conditional; no sending during audit |
| Analytics & Tracking | Privacy-preserving telemetry, event correctness, opt-out and minimization | Adapt |
| AI Features | Real model routing, adapter behavior, grounding, tool permissions, fallback, honest capability claims | Adopt |
| Security Code Review | Static review of trust boundaries, authz, input handling, secrets, IPC and sandbox | Adopt; not a penetration test |
| Security Controls | Map controls to policy and revision-bound evidence | Adapt |
| Privacy | Collection, purpose, retention, deletion, export, consent and data minimization | Adopt |
| Testing & QA | Test quality, negative cases, false-green paths, fixture realism and coverage gaps | Adopt |
| Performance | Measure startup, memory, latency, CPU and model-load cost on named hardware | Adopt; no invented thresholds |
| Reliability & Observability | Failure detection, logs redaction, retry bounds, recovery and state integrity | Adopt |
| DevOps | CI provenance, artifact integrity, rollout/rollback workflow definitions | Adapt; audit only |
| Infrastructure Cost | Budget and provider-cost evidence where external services are actually used | Conditional; no provider changes |
| Production Readiness | Candidate SHA, gates, rollback, backup, privacy and operational readiness | Adopt; never release |
| Post-Deployment | Compare telemetry/operations evidence before and after a release | Conditional; requires supplied records |

## Three workflow prompts

| Workflow | NINO use |
|---|---|
| Quick Audit | One changed journey, one failure/recovery path, and one adjacent regression surface |
| Full Audit | Plan topic coverage by actual architecture; skip only with explicit N/A reason; do not imply exhaustive runtime coverage |
| Re-Audit | Reuse Case and Finding IDs, original acceptance criteria, comparable conditions, and new-SHA evidence |

## Adaptation rules

NINO architecture correction: the Android native HTTP client is Rust-backed, while the NDS core is a distinct Rust/WASM subsystem. The Multi-Brain design documents local specialist routing but explicitly leaves general Language Brain, Answer Validator, synthesis, and production streaming as gaps. The audit must preserve those distinctions and classify design-only or not-yet-wired paths as BLOCKED/NOT_TESTED rather than implemented.

The source's Quick, Full, and Re-Audit prompts share the same core rules: authorized material only, preserve the project, inspect scripts before running, isolate synthetic fixtures, no live side effects, one evidence ledger, and explicit status reasons. NINO adopts those rules but deliberately removes the source's default report-file persistence instruction because repository writes must follow NINO's approved output path.

- Replace web-only assumptions with NINO's verified runtime topology; never invent Android/Rust/WASM components.
- Do not copy source instructions that ask the agent to write a report automatically; NINO's validator is read-only and report creation must follow the task's authorized output path.
- No live endpoint probing, account access, production credentials, messages, payments, deployment, migration, or service restart during audit.
- Do not reproduce prompt text wholesale. Use the source's general audit concepts and NINO-specific requirements.
- MIT license notice is retained separately in `third_party/licenses/awesome-web-audit-prompts-MIT.txt`.
