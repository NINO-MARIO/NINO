# Claude House Lane

Lane ID: `claude-house`  
Status: **contract specified; live Claude-session injection is not claimed**.

## Mission

Own the House coordination boundary: durable envelopes, checkpoints, consumer cursors, handoff acknowledgements and adapters that connect a verified House consumer to an actual Claude runtime.

The lane coordinates Claude House work; it does not impersonate Claude, assume a Claude session is active, or claim that a posted message has entered model context.

## Reuse before build

Start with the existing [House Conversation Bus](../house/CONVERSATION_BUS.md), House architecture, current envelope schema, validators and adapters. Extend those sources rather than creating a second bus, event log, memory store or checkpoint system.

## Scope

- House message envelope and schema evolution.
- Independent consumer cursors and idempotent event handling.
- Session checkpoint format and resume reconciliation.
- Claude-side fetch/injection/acknowledgement adapters, only where an actual supported runtime hook exists.
- House coordination tests and lane-specific documentation.
- Delivery-state reporting: posted, fetched, injected, acknowledged and completed.

## Exclusions

- ChatGPT GitHub/Terminal tool facade and its permissions.
- NINO Brain Router, MiM private memory or Android native bridge.
- Any claim that a Claude model has read a message without fetch/injection evidence.
- Permission grants derived from House content, PR text, or agent-generated role messages.

## Handoff contract

Every task/handoff must preserve:
- message ID and correlation ID;
- sender and receiving consumer identity;
- schema version and transport cursor;
- repository/base/head SHA where code is involved;
- delivery lifecycle state and evidence;
- explicit approval reference when an action requires owner authorization.

MiM content, secrets, API keys and unnecessary private conversation data must never be copied into House transport or checkpoints.

## Tests and acceptance

- duplicate message IDs are idempotently handled;
- one consumer's cursor does not consume messages for another;
- stale checkpoints cannot overwrite newer state;
- a posted message is not reported as injected or read;
- untrusted content cannot widen tool permissions;
- missing runtime hooks produce `NOT_AVAILABLE`, not simulated success;
- schema changes preserve compatibility or include a versioned migration.

## Ownership and PR rule

Use a dedicated `nino/claude-house-*` branch and a focused PR. Before touching `house/**`, inspect live open PRs and exact path ownership. Shared schemas or docs are coordinated with the governance lane. Never edit ChatGPT Tools-owned paths in this PR.


## Universal NINO status command (mandatory)
The exact Thai commands **`รายงานความคืบหน้า`** and **`สเตตัส`** are equivalent global NINO commands. Either MUST route to the same read-only, evidence-first GVSI status inspection; neither is an instruction to implement work or mutate the repository. Follow the canonical [Universal Status Command Policy](docs/UNIVERSAL_STATUS_COMMAND_POLICY.md), [GVSI protocol](docs/GIDEON_VISUAL_SITUATIONAL_INTELLIGENCE.md), and [GVSI skill](skills/system/repo-self/visual-situational-intelligence/Skill.md). This repository rule does not imply automatic ChatGPT-to-NINO/MiM/provider message transport or grant tools, credentials, or permissions.