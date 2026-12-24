# NINO LOGS Architecture and Operating Contract

## Purpose

NINO already has several logging and evidence components. This document defines how they cooperate, what each source can prove, and how to keep diagnostics useful without turning logs into a second copy of private conversations.

LOGS is an operational observability and evidence layer. It is not a transcript store, a hidden-reasoning viewer, a security boundary, or proof that an action succeeded.

## Existing components and ownership

| Component | Responsibility | Persistence / limit |
| --- | --- | --- |
| `js/obs.js` | Captures WebView errors and warnings, accepts deliberate operational events, keeps the web ring buffer, and builds a diagnostic report. | In-memory, 300 events per page lifetime; older evictions are counted. |
| `js/console-ui.js` | Presents the existing Console Logs tab, native log tail, runtime metrics, crash report, and copyable diagnostics. | Presentation and user-invoked export; it is not a log database. |
| Native `log.add`, `log.tail`, `log.crash` bridge | Receives deliberate sanitized web events and exposes native diagnostics. | Retention and access controls are owned by the Android implementation; do not infer them from the WebView UI. |
| `android/app/src/main/java/app/nino/core/RingLog.java` | Scrubs native messages, keeps the native in-memory ring, writes rotating log files, counts warnings/errors, and writes crash reports. Android `MainActivity` also forwards WebView console warnings/errors here. | `NinoApp` configures 2,000 in-memory entries, a 512 KiB active file plus four rotated files, and at most five crash reports; `lastCrash()` reads at most 60 KiB. Files are under the app-private `filesDir/logs`. |
| `js/thought-filter.js` | Applies deterministic rules and emits warning/info flags about answer-readiness. | It returns flags only; raw internal reasoning must not be persisted or displayed. |
| `js/dateManager.js` | Maintains the separate `history.log` helper and Bangkok time formatting. | Local storage, maximum 500 entries; callers must not pass private conversation or MiM content. |
| `house/perspective-log.js` | Holds bounded, per-participant evidence notes and call-budget state for a Council run. | In-memory per instance, maximum 100 notes; advisory, not durable or an authorization boundary. |
| Council checkpoint v2 | Records concise decisions, dissent, typed evidence references, revision SHAs, and workflow run conclusions. | Checkpoint artifact; it stores evidence references and summaries, not private chain-of-thought. |

These components have different lifetimes and trust boundaries. Do not merge them into one unbounded history array or assume that a UI panel implies durable storage.

## Web diagnostic event contract

The web observability ring uses a versioned event envelope:

- `v`: schema version (currently `1`).
- `id`: monotonically increasing sequence number within the current page lifetime.
- `t`: event time in Unix milliseconds.
- `l`: severity, one of `D`, `I`, `W`, or `E`.
- `tag`: bounded source/category label.
- `msg`: bounded, sanitized operational summary.

The ring is capped at 300 records. When it reaches capacity, the oldest event is evicted and the eviction counter increases. Sequence IDs are not global IDs and do not prove that events from separate processes are ordered.

Sanitization happens before web-buffer storage and before deliberate `log.add` forwarding. It redacts common credential forms, sensitive key/value fields, and sensitive URL query parameters; it also neutralizes control characters and bounds message size. The Console sanitizes native log-tail and crash text again before display or copy.

## Privacy and content boundaries

Operational logs should describe *what the system did and what happened*, not reproduce the content it processed.

Never add these to LOGS, Council evidence, task envelopes, GitHub artifacts, or diagnostic exports:

- API keys, access/refresh tokens, passwords, cookies, session identifiers, or authorization headers.
- Raw user prompts, assistant responses, hidden reasoning, or private MiM memories.
- Personal, health, financial, or other sensitive user data.
- Full URLs containing credentials or sensitive query parameters.
- Unnecessary source-code fragments or complete request/response bodies.

Use a short event name, subsystem tag, safe error class, status, and a reference to independently accessible evidence when needed. The thought filter may report rule codes and warning levels; it must not store the text it inspected.

A diagnostic report is copied only after the user invokes the copy action. There is no automatic upload, telemetry exporter, external collector, or third-party log destination in this design.

## Reliability and evidence semantics

- Logging is best-effort and must not block ordinary app behavior. A native logging failure must not prevent the web ring from recording an event or break the caller.
- A missing log is not proof that an event did not happen. A log entry is not proof that a requested action succeeded.
- The web ring is volatile and bounded. The Android implementation has verified app-private rotating-file retention (active log plus four backups at 512 KiB each) and at most five crash reports; this is local diagnostic retention, not a remote backup or tamper-proof archive.
- Native `RingLog.scrub()` also redacts credential fields, bearer/basic authorization values, URL user-info and sensitive query parameters, and neutralizes control characters before storing or formatting native events.
- Sanitization in the WebView and native `RingLog` protects their normal logger paths; any future native producer that bypasses `RingLog` still requires a separate source audit.
- The ring, native log, and Council notes are not cryptographically tamper-proof. Do not describe them as immutable security evidence.
- Exact workflow claims must still be tied to the GitHub run ID and exact commit SHA. A local LOGS entry cannot replace GitHub Actions evidence.

## External standards and installation decision

NINO adopts the useful interoperability ideas from the OpenTelemetry Logs data model: stable fields, timestamps, severity, source/resource context, and correlation where it is actually available. The current implementation is a small native/WebView logger, not a complete OpenTelemetry SDK or collector.

Grafana Loki is a capable log aggregation backend, but it introduces a separately operated service, storage, retention configuration, network transfer, and maintenance. Its documentation also recommends low-cardinality labels rather than indexing per-event identifiers. For NINO's zero-budget, offline-first constraints, installing Loki or another hosted collector now would add an operational dependency without solving the immediate gaps. Keep the event contract export-friendly and revisit a collector only when there is a concrete owner-approved hosting and privacy plan.

References:
- OpenTelemetry Logs data model: https://opentelemetry.io/docs/specs/otel/logs/
- OpenTelemetry log concepts and structured fields: https://opentelemetry.io/docs/concepts/signals/logs/
- OWASP Logging Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- Grafana Loki labels and cardinality guidance: https://grafana.com/docs/loki/latest/get-started/labels/

## Verification contract

The existing web regression suite must verify:

1. Credential redaction for bearer tokens, API-key-like values, sensitive object keys, and URL query parameters.
2. Sanitization of diagnostic errors, native log summaries, and crash-report text before export.
3. Monotonic page-local event IDs and the explicit 300-entry cap/eviction counter.
4. Existing diagnostic report sections remain present.
5. Existing Logs UI continues to use text nodes/textContent and never inserts log content as HTML.

Any future native storage, remote export, alerting, or cross-device aggregation is a separate capability with its own privacy review, retention policy, consent boundary, and tests. It must not silently become a dependency of the existing app.
