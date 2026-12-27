# Flexible SVG Status Reporting

**Status:** Implemented as a pure source generator; host rendering remains an integration responsibility.

## Delivery modes

The dashboard model is the single source of truth. A host may deliver the same SVG in three ways:

- `source`: return the complete SVG source so a chat client can place it in a fenced `svg` code block for copy/edit/save.
- `rendered`: pass that exact source to a trusted SVG-capable renderer and show the preview.
- `both`: show the preview and provide the exact source separately.

The generator returns source text in all modes. The `rendered` label means the caller requested a rendered presentation; it does **not** claim that this pure module rendered or displayed an image. The caller must confirm renderer success before saying a preview was displayed.

## Model contract

`house/status-dashboard-svg.js` accepts a plain object with optional `title`, `subtitle`, `revision`, and bounded arrays: `metrics`, `findings`, `evidence`. Each row requires a label and one explicit status: `verified`, `passed`, `failed`, `blocked`, `running`, `unknown`, or `proposed`. Details are optional. Links are accepted only for HTTP(S).

The generator:
- XML-escapes all dynamic text and attributes;
- rejects malformed collections and unsupported statuses;
- limits each collection to 24 entries and text fields to 240 characters;
- renders explicit status words so color is never the only signal;
- marks missing evidence/revision as missing, never inventing values;
- uses deterministic output and has no network, filesystem, or GitHub access.

## Chat presentation contract

When a rendered preview is supported, place it beside/above its source. When preview rendering is unavailable or fails, fall back to the complete SVG source in a fenced `svg` code block. Do not put SVG source in a generic JavaScript/JSON block. Keep the source copyable and complete; never truncate it silently. For large source, offer a verified file artifact instead of an incomplete code block.

A source code block is useful text, not proof that the SVG was rendered. State separately:
- `Source generated`: generator returned valid-looking SVG text;
- `Preview rendered`: host renderer confirmed successful rendering;
- `File saved`: a file was actually created and its path verified.

## Evidence boundary

This module formats supplied model data; it does not verify that claims are true. Evidence collection, exact-SHA reconciliation, freshness, and causal analysis remain upstream responsibilities. Never turn a catalog entry into live-verified evidence merely because it appears in the dashboard. Keep failed, skipped, running, stale, missing, and unknown states distinct.

## Tests

Run `node house/status-dashboard-svg.test.js`. Tests cover determinism, delivery modes, XML escaping, unsafe URL rejection, bounded input, missing evidence, and invalid models.
