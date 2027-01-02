# OpenAI Responses API — NINO reintegration record

**Status:** Implemented on a feature branch; awaiting exact-head CI and review.
**Source provenance:** Recovered from the closed, unmerged OpenAI Responses provider work (historical PR #266). The old branch was not merged or reused as a base because it was stacked on a retired lifecycle branch and diverged substantially from current main.
**Current integration base:** `f623990dbd97126d360b03cd481951ac86b52aa2` (observed live main at start of this task).

## Recovered capabilities

- Dedicated OpenAI Responses API adapter, separate from the OpenAI-compatible 9arm adapter.
- User-selected API model identifier; no fabricated model default.
- Text and image input mapping.
- Non-stream response parsing and SSE text-delta streaming.
- Native Vault credential slot `openai_key`; JavaScript passes only the vault slot identifier after enrollment.
- Exact HTTPS origin and request-path policy for `https://api.openai.com/v1/responses`; no alternate host, custom port, query, fragment, or browser-local key storage.
- Native redirects are already disabled by the shared HTTP bridge.
- Explicit health check and provider settings UI.
- No automatic fallback to Gemini or another provider when OpenAI is selected.

## Existing systems reused

- Existing provider lifecycle and `geminiGenerate` dispatch entrypoint.
- Existing `keyedFetch` transport and Android Native Vault bridge.
- Existing status/model badge and token-usage callbacks.
- Existing provider endpoint policy tests and Native Vault policy tests.

## Safety and cost boundaries

- ChatGPT subscriptions and OpenAI API billing are separate.
- No API key, account credential, or live request is included in this change.
- The provider is opt-in and selected explicitly by the user.
- No key is persisted in WebView localStorage or sent through browser-only mode.
- No external infrastructure, Render, secrets, deployment, or production services were changed.
- Users under 18 must not independently provision paid API access; parent/guardian review and permission are required before any billing-enabled use.

## Validation still required

- Exact-head CI on this branch, including JavaScript syntax, endpoint policy, browser Native Vault integration, Kotlin unit tests, Android build and applicable emulator tests.
- Verify SSE behavior against the actual NativeBridge streaming response implementation; the unit test does not prove a physical Android stream.
- Confirm the model identifier is enabled for the account before any live API call. No model name is guaranteed by this repository.
- Physical-device validation remains separate from CI.

## Reconciliation note

Do not cherry-pick or merge the historical branch wholesale. Its old generated CODEMAP state, removed proxy fields, and lifecycle ancestry are not authoritative for current main. Preserve only the compatible provider capability and its security properties, integrated through current NINO owners and tests.
