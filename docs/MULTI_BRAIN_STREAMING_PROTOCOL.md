# NINO Multi-Brain Streaming Protocol
**Status:** design contract; not yet implemented as final-answer token streaming  
**Date:** 2026-12-19  
**Scope:** MiM answer generation -> ChatNode -> Bus -> Bubble renderer

## 1. Verified current behavior

The inspected MiM path has three different kinds of visible updates. They must not be conflated:

1. `think.begin`, `think.step`, and `think.end` expose real internal workflow milestones through the Bus.
2. `think.token` is used for draft characters emitted by the local character-model drafting path. These are explicitly provisional draft text, not accepted final-answer tokens.
3. The final `chat.out` event carries the completed answer. `mim.js` then uses `streamInto()` to reveal the already-complete text by Thai grapheme clusters with CSS animation.

Therefore, the current final-answer bubble effect is **type-on presentation**, not proof that the answer generator streams final tokens. Keep this distinction visible in logs and documentation.

## 2. Required event contract

Introduce a separate final-answer stream namespace. Do not repurpose `think.token`.

Every event must carry:
- `requestId`: unique ID for one user submission, generated before model work starts.
- `seq`: monotonically increasing integer within that request.
- `type`: one of the event types below.
- `payload`: bounded structured data; no executable content.

Events:

| Type | Payload | Meaning |
| --- | --- | --- |
| `answer.start` | `{ source, mode }` | A final-answer stream has started. |
| `answer.chunk` | `{ text }` | Newly generated final-answer text, not a replay of accumulated text. |
| `answer.replace` | `{ text, reason }` | Explicitly replace provisional output when a verifier/reviser changes it. |
| `answer.complete` | `{ finishReason }` | The final answer is complete. |
| `answer.error` | `{ code, recoverable }` | Stream failed; code is safe and non-sensitive. |
| `answer.cancelled` | `{ reason }` | User or system cancelled this request. |

The existing `chat.out` remains the compatibility/final metadata event during migration. It must not be emitted as a second full answer that causes the bubble to duplicate streamed text. Define one explicit migration mode: either streamed chunks followed by metadata-only `chat.out`, or legacy `chat.out` only.

## 3. Ordering and stale-event rules

- A renderer accepts events only for its active `requestId`.
- Ignore events with a different request ID, duplicate sequence number, or sequence number lower than the last accepted event.
- A new request supersedes the previous visual stream, but must not silently mutate the previous conversation record.
- After `answer.complete`, ignore further chunks for that request.
- `answer.error` and `answer.cancelled` close the stream exactly once.
- A timed-out/cancelled producer must stop where its underlying model API supports cancellation. UI cancellation alone is not proof that native inference stopped.

## 4. Thai text rendering

- Buffer incoming fragments before display; a model chunk may end in the middle of a Thai grapheme cluster.
- Segment the accumulated pending text with `Intl.Segmenter('th', { granularity: 'grapheme' })` when available.
- Keep the final potentially incomplete grapheme in a carry buffer until the next chunk or completion event.
- On completion, flush the carry buffer as-is; never drop user-visible characters.
- Preserve exact concatenated text: concatenating accepted chunks in order must equal the final answer string.
- Do not apply spelling correction or normalization to emitted chunks unless the generation pipeline explicitly emits an `answer.replace` event and records the reason.

## 5. Privacy and source policy

- Offline/local generation is the default.
- A stream event is presentation data, not permission to invoke an online provider.
- Online generation must be authorized by the app's trusted consent authority, with a visible scope and clear indication to the user. Caller-supplied request JSON alone is not a trusted consent source.
- MiM personal knowledge remains local and separate. Do not put private MiM records into telemetry, generic model training, or online prompts without a separate explicit user-approved design.
- Do not log full prompt or answer text in diagnostics by default. Log request IDs, event types, sequence numbers, durations, and bounded error codes.

## 6. Layer responsibilities

1. **Generator/native inference adapter:** emits only newly generated answer chunks and supports cancellation when available.
2. **ChatNode:** owns request lifecycle, source metadata, ordering, cancellation, and compatibility with existing `chat.out`.
3. **Bus:** transports typed events; it does not generate or infer text.
4. **JS bridge (if native producer):** validates event shape, size, request ID, and sequence before forwarding to the page.
5. **Bubble renderer:** buffers Thai graphemes, appends safe text nodes, handles completion/error/cancel, and never uses HTML injection for generated text.

The Web Unit/Model Room may inspect stream state and timings; it must not be described as adding compute capacity.

## 7. Required tests before enabling by default

### Producer and ChatNode
- Chunks are emitted in exact order and are not cumulative snapshots.
- Empty chunks, oversized chunks, malformed events, and unknown event types are rejected safely.
- Request IDs isolate concurrent, repeated, and superseded turns.
- Cancellation before first chunk, during generation, after completion, and timeout are each covered.
- Producer errors close the stream once and do not leave the UI in a permanent busy state.
- Legacy non-streaming `chat.out` behavior remains unchanged when no stream-capable producer is configured.

### Thai renderer
- Chunk splits inside Thai consonant + vowel + tone-mark sequences render identically to the unsplit string.
- Leading vowels, sara am, stacked combining marks, punctuation, emoji, and mixed Thai/Latin/digits are covered.
- Concatenated rendered text exactly matches the source text after completion.
- No detached combining mark is displayed as an independent visible unit during incremental rendering.

### Android bridge
- Native-to-JS events are delivered on the correct WebView thread.
- The bridge rejects malformed, stale, oversized, and wrong-request events.
- Cancellation is propagated to the native inference session when the native API supports it.
- WebView teardown/navigation cannot deliver late events into a new page or request.
- Offline mode produces no network request.

### End-to-end
- Test a real stream-capable local generator, not a fake timer that slices a completed string.
- Capture time-to-first-token, inter-token latency, total duration, memory use, cancellation latency, and dropped/stale event counts.
- Run automated emulator checks and separately benchmark on the owner's physical Android device before making performance claims.

## 8. Implementation sequence

1. Identify the actual local model generation entry point and whether it exposes token callbacks or an iterator. Do not infer this from the existence of the native bridge.
2. Add a pure event validator and ChatNode request lifecycle with unit tests.
3. Add the bridge transport only after its native producer callback is confirmed.
4. Add a grapheme-carry renderer while preserving the current legacy type-on path as a fallback.
5. Add browser and Android integration tests.
6. Enable for one local producer behind a feature flag; compare exact output and cancellation behavior.
7. Expand to other brains only after the protocol is stable.

## 9. Explicit non-goals

- Do not OCR/scrape the rendered bubble or screen to recover generated text.
- Do not treat `think.step` as generated answer content.
- Do not present provisional character-model drafts as verified final answers.
- Do not simulate streaming by splitting an already-complete answer and call it token streaming.
- Do not rewrite the existing MiM knowledge store or change its privacy boundary as part of this work.


## 10. Newly verified native streaming path (main branch audit)

The Android repository already contains a genuine incremental native-generation path for the on-device LLM:

- `NinoLlm.chat(..., onChunk)` documents that `onChunk` receives text as it is produced.
- `NativeLlama.Sink` forwards byte callbacks into `Utf8Stream`, which preserves incomplete UTF-8 byte sequences across native callbacks before emitting text.
- `NativeBridge.kt` handles `llm.chat` and sends each emitted text piece as a bridge message containing `chunk`; the final operation result is sent separately with `done=true`.
- `js/native-bridge.js` keeps a pending callback per request ID and invokes the supplied event callback for each bridge message until completion.
- The native bridge checks main-frame origin against the app's trusted WebView origin before dispatching requests.

**Important limitation:** `js/local-llm.js` currently appends each native `chunk` to a local `text` accumulator and returns the completed string after the native operation finishes. It does not currently expose those chunks to its caller as a final-answer stream. Thus native generation is incremental, and the bridge transports incremental chunks, but the existing higher-level JS chat integration may still consume the result as one completed string. The MiM `ChatNode` path is a separate subsystem and has not yet been shown to call this native stream path.

### Integration opportunity and safety conditions

The lowest-risk next step is not to rewrite the native generator. Preserve the working native byte/UTF-8 stream and bridge transport, then add an opt-in higher-level callback/event path at the JS local-LLM boundary. Before connecting it to MiM or the Bubble:

1. Trace all callers of the local-LLM API and preserve the existing Promise-returning API for compatibility.
2. Add a separate optional `onChunk` callback or async-iterator interface; never make callers depend on global mutable "latest stream" state.
3. Carry the bridge request ID into the UI-level request lifecycle and add a separate monotonically increasing event sequence.
4. Ensure the UI receives chunks only for its active request, and ensure completion/error/cancellation closes the stream exactly once.
5. Do not duplicate streamed text when the existing completed answer arrives; define whether the final result is metadata-only or is used as a final integrity check.
6. Keep Thai grapheme buffering in the renderer. Native UTF-8 decoding protects byte boundaries, but it does not guarantee that a chunk ends at a Thai grapheme boundary.
7. Test that cancellation reaches `NativeLlama.cancel(handle)`, and verify how concurrent LLM operations are serialized. The current `NinoLlm.chat` synchronizes on a model lock; the bridge's global `stopGeneration()` behavior should be covered by concurrency tests.
8. Treat this as the local LLM streaming path only. It does not prove that MiM's deterministic/knowledge-based ChatNode can stream a final answer from its own generator.

### Verified source locations

- `android/app/src/main/java/app/nino/NinoLlm.kt`: `chat`, `NativeLlama.Sink`, `Utf8Stream`, `stopGeneration`.
- `android/app/src/main/java/app/nino/NativeBridge.kt`: `llm.chat` dispatch and request-ID-correlated bridge messages.
- `js/native-bridge.js`: pending request callback transport and `ninoNative.call`.
- `js/local-llm.js`: native `llm.chat` call currently accumulates chunks into `text` and returns after completion.
- `mim/engine/50-chat.js`: MiM ChatNode workflow emits `think.*` milestones and a completed `chat.out`; no direct connection to `ninoNative.call('llm.chat')` was established in this audit.


## 11. Caller audit: the current JavaScript callback is not truly incremental

A follow-up audit of the default-branch callers found an important distinction that narrows the implementation seam:

- `js/llm-providers.js` already forwards its optional `onChunk` argument to `NINOLocalLLM.generate(...)` when the local model is selected. This is the correct existing public seam to preserve.
- However, `js/local-llm.js` currently calls `a.onChunk(out)` only once, after `generateNative()` has received the entire native response, run `checkCode()`, and cleaned the response.
- The WebAssembly runner path also calls `a.onChunk(text)` once after its non-streaming `createChatCompletion()` resolves.
- Therefore the callback contract exists at the provider boundary, but the local LLM implementation currently delivers one completed callback rather than incremental chunks on either backend.
- `mim/mim.js` has a separate `draftWithLocalModel()` helper which calls `NINOLocalLLM.generate()` without an `onChunk` callback. The ordinary MiM ChatNode path emits its own `think.*` workflow events and completed `chat.out`; no direct use of this local LLM stream was established.

### Critical validation boundary

The local LLM implementation runs `checkCode()` against the full raw model output before returning the cleaned response. Emitting raw chunks as committed/final answer text before this check would bypass an existing safety/quality gate and could display output that is later rejected.

The implementation must distinguish provisional preview from validated final output:

1. If early display is desired, label chunks as provisional and associate them with a request ID. They must not trigger code execution, persistence as a trusted answer, or downstream brain actions.
2. After the full response is assembled, run the existing validation and cleanup exactly once.
3. On success, send an explicit commit/finalize event containing the validated canonical answer (or a documented integrity/final replacement contract).
4. On validation failure, cancellation, timeout, or generation error, clear/discard the provisional preview and emit the appropriate terminal event. Never leave a partial rejected answer looking complete.
5. Keep the current Promise result and current one-shot callback behavior compatible for existing callers. Introduce streaming as a separately documented opt-in contract rather than silently changing callback meaning.
6. For the WebAssembly backend, true streaming requires selecting or implementing a streaming-capable runner API; do not simulate it by slicing the completed response.

### Next implementation checkpoint

Before changing production code, inspect the native bridge's operation lifecycle and concurrency/cancellation behavior, then define tests for:
- native chunks arrive before `done` and remain correlated to the initiating request;
- no provisional chunk is marked validated;
- final validation success commits exactly one canonical answer;
- validation failure clears provisional output and rejects the Promise;
- abort/timeout stops generation and closes the stream once;
- legacy callers without streaming opt-in retain their existing result and callback semantics;
- WebAssembly is explicitly reported as non-streaming until a real streaming API is available.


## 12. Native cancellation/concurrency audit: global-stop cross-request hazard

Source audit of `NativeBridge.kt` and `NinoLlm.kt` found a cancellation-isolation issue that must be resolved before exposing concurrent streaming:

- Each `llmOp` receives its own `AtomicBoolean` and is stored in `cancels[id]`. The LLM chat path passes that flag into `NinoLlm.chat(..., cancel, onChunk)`.
- `NinoLlm.chat()` serializes model use with `synchronized(lock)`. Its native byte sink checks the operation's own cancellation flag before forwarding a chunk.
- However, the generic bridge `cancel` operation always calls `llm.stopGeneration()`, regardless of the target operation's type or whether that target is the currently active LLM chat.
- `stopGeneration()` calls `NativeLlama.cancel(handle)` against the model's single current handle whenever `generating == true`. It is not correlated to the target request ID.
- Consequence: cancelling an unrelated HTTP/other bridge request while an LLM generation is active can stop that LLM generation. Cancelling a queued LLM chat can also stop a different chat currently holding the model lock. The target's own flag does not scope the native stop.

### Required correction before concurrent streaming

1. Track the active LLM operation ID at the native bridge/model boundary.
2. Invoke native stop only when the cancel target is confirmed to be the active LLM chat. Cancelling HTTP or another operation must never stop model generation.
3. A queued LLM request whose own flag is set must exit when it acquires the model lock without cancelling the active request.
4. Clear active request ownership in `finally` and ensure a stale cancel cannot stop a later request (generation epoch / identity check).
5. Preserve cooperative cancellation and return one terminal cancelled result for the target request.
6. Add deterministic tests for cancelling HTTP during LLM generation, cancelling a queued chat, cancelling the active chat, stale cancel after completion, and simultaneous completion/cancel races.

Do not add parallel native generation until these semantics are explicit and tested. The synchronized model lock means generation is serialized; request-ID-aware streaming must not imply parallel inference.

## 13. Cancellation ownership design checkpoint (before code changes)

The source audit and existing Android test layout support a small, isolated correction rather than a broad bridge rewrite. The Android app already has JUnit 4 local unit tests (android/app/src/test/java/app/nino) and the module declares JUnit 4. There is not currently a dedicated NativeBridge / NinoLlm cancellation test in that directory.

### Required request lifecycle

Treat the bridge request ID as the cancellation identity all the way into NinoLlm. The model remains single-flight under its existing synchronized model lock; this design does not add parallel inference.

States for one llm.chat request:

- **QUEUED:** its bridge operation and AtomicBoolean exist, but it does not own the native model.
- **ACTIVE:** after acquiring the model lock and passing a cancellation check, it owns the active-generation slot.
- **TERMINAL:** generation completed, failed, or was cancelled; ownership has been cleared.

Transitions:

- QUEUED -> ACTIVE only if its own cancellation flag is still false.
- QUEUED -> TERMINAL if cancelled before it acquires the model lock. It must not call native cancel.
- ACTIVE -> TERMINAL on completion, failure, or cancellation. Ownership is cleared in finally.
- A cancel for any request other than the active owner may set that request's cooperative flag, but must never call native cancel on the active owner.

### Atomic ownership/cancel gate

Use a tiny, independently unit-testable gate (or equivalent synchronized state in NinoLlm) with these semantics:

1. begin(requestId, cancelFlag) checks the flag and claims the active slot atomically. If already cancelled, it returns false and does not claim ownership.
2. cancel(requestId, cancelFlag, nativeStop) sets that request's flag while holding the same gate lock. It invokes nativeStop only if requestId is exactly the active owner.
3. finish(requestId) clears ownership only if the same request still owns it.
4. The active-owner check and native stop call must be one critical section relative to finish and the next begin. This prevents a delayed/stale cancellation from passing an identity check and stopping a later generation that reuses the same native handle.
5. The model lock continues to serialize load, chat, and unload. Keep lock ordering one-way: acquire the model lock before the ownership gate in chat; the cancellation path acquires only the ownership gate and must never wait for the model lock.

The bridge cancellation dispatcher should pass the target ID and its registered flag to this request-aware cancellation method. It must not call a global no-argument stopGeneration() for every operation. HTTP cancellation continues to disconnect only its matching HTTP job and set only its own flag. Calling the request-aware LLM cancellation method for a non-LLM ID is harmless only because the active owner is matched by exact unique request ID; alternatively, maintain an explicit set/type map for active LLM operation IDs.

### Terminal delivery and map cleanup

- Keep the existing single async completion path as the sole owner of the final done/error response.
- Cancellation should request a stop and set state; it should not independently send a second terminal response.
- The worker observes the flag/native return, maps it to one safe CANCELLED terminal result, and removes its registry entries in finally.
- A cancellation arriving after terminal completion is a no-op with respect to native state.
- Bridge request IDs must be unique per in-flight operation. Reject or safely handle duplicate IDs rather than allowing one request to replace another request's cancellation flag.

### Deterministic unit-test seam

Test the pure ownership gate with fake callbacks; do not require a loaded model or invoke JNI:

1. Cancelling a non-owner (HTTP-like) ID while request A is active sets only the supplied flag and does not invoke native stop.
2. Cancelling queued request B sets B's flag; begin(B, flagB) returns false after A finishes, and native stop for A was never requested by B.
3. Cancelling active request A invokes native stop exactly once for A.
4. Finishing A then issuing a stale cancel for A does not invoke native stop after request B has become active.
5. Repeated cancellation is idempotent and cannot invoke native stop more than once.
6. A cancel/begin race is deterministic under the gate: either cancellation wins and begin refuses ownership, or begin wins and cancellation sees that exact request as active and stops it.
7. Completion/cancel races clear ownership once and never transfer cancellation to the next request.

Add a separate bridge-level regression proving that cancelling an HTTP request does not call the LLM stop path. If NativeBridge is too Android/WebView-coupled for a local unit test, extract the operation-type/dispatch decision into a pure helper and test that helper instead of constructing a WebView.

### Implementation boundary

Do not change JS streaming callbacks, Bubble rendering, the local-llm.js validation path, or MiM routing in the same patch. First land the cancellation gate and regression tests on this PR branch. Then verify the Android unit-test task and the existing repository CI on the exact resulting PR head. Only after those pass should the opt-in provisional-stream API be implemented as a separate change.

## 14. First implementation landed on the working PR branch

The first request-scoped cancellation patch is now present on this branch:

- Added pure Kotlin ActiveLlmGeneration ownership gate with synchronized begin/cancel/finish operations.
- Added JUnit 4 tests for non-owner cancellation, queued cancellation, active cancellation, repeated cancellation, stale cancellation after ownership changes, and identity-scoped finish.
- NinoLlm.chat now receives the bridge request ID, checks cancellation before claiming the generation slot, and releases ownership in finally.
- NativeBridge cancellation now passes the exact target ID and its registered cancellation flag. The previous unconditional global stopGeneration() call was removed.
- The Android APK workflow now runs :app:testDebugUnitTest before building the APK, so these local unit tests become part of that build path.

### Verification status and remaining checks

This is a first implementation, not yet a verified release. No Android Gradle test or APK build has been run in this editing session, and the new commit has not yet received an associated GitHub Actions run. The next verification must run the Android local unit-test task and compile the APK on the exact PR head.

The existing model lock still serializes inference. The ownership gate prevents a request with a different ID from stopping the active request and prevents stale IDs from stopping a later request. Device-level cancellation latency and the native library's behavior when cancellation races the very start of JNI generation still require emulator/device verification. Do not treat this patch as proof of parallel inference or final-answer streaming.

Do not connect the provisional JS stream to MiM or Bubble until the Android unit tests pass and the cancellation-start race has been measured against the actual native library.

## 15. Request identity hardening and race-test improvement

A follow-up review found that request IDs in js/native-bridge.js were page-local counters (n1, n2, ...). A WebView reload resets that counter. If a delayed cancellation message from an older page were delivered after a new page had reused the same ID, identity-scoped cancellation alone would not distinguish the two operations.

The bridge now prefixes each request ID with a page-lifetime nonce (Web Crypto random values where available, with a timestamp/random fallback), followed by the page-local sequence. The cancellation message continues to target the exact ID returned by its originating request. A regression was added to tools/test/web.test.js and is included in the existing web unit-test command.

The Kotlin gate race test was also upgraded from a sequential illustration to a two-thread CountDownLatch race. It asserts the only valid outcomes: cancellation wins before begin (no owner, no native stop), or begin wins first and the exact owner is stopped once.

### Remaining native boundary uncertainty

The packaged native inference library is present only as libadtra_inference.so in this repository; its C/C++ cancellation implementation is not available for source inspection. The Kotlin gate can prove request identity and lock-level ordering, but cannot prove whether NativeLlama.cancel(handle) is safely latched if it arrives in the narrow interval after ownership is claimed and before the native generate call has entered its cancellable section, or immediately after native generation returns but before Kotlin clears ownership.

Therefore the next release gate must include emulator/device tests against the packaged library for:
- cancel before the queued request enters the model lock;
- cancel immediately after native generation begins;
- cancel near normal completion;
- repeated cancel and cancel after completion;
- confirm that a subsequent generation still runs normally after each cancellation case.

If the packaged library does not latch early cancellation safely, the native layer needs a per-generation cancellation token/epoch or an explicit native "generation started" handshake. Do not try to paper over this race with an arbitrary sleep, and do not enable concurrent inference.

## 16. PR verification workflow

The Android workflow now has a pull_request trigger for main/master-targeted PRs. On pull_request events the build planner explicitly sets both release outputs to false, so PR validation cannot publish an OTA bundle or APK. Three PR jobs are read-only: static/web/core checks, Android local unit tests, and the planner. The Android test job installs the pinned Android 34 platform/build-tools and runs :app:testDebugUnitTest on Java 17 / Gradle 8.9.

Push and manual release behavior remains on its existing paths. The APK build path also retains the Android unit-test step before packaging. This gives PR #189 a direct CI route for the Kotlin cancellation tests without granting write access to the PR test jobs or publishing release artifacts.

The workflow change itself still needs a GitHub Actions run on the updated PR head before it can be considered validated. No CI result is inferred from the YAML being present.

## 17. Local focused checks (not a substitute for CI)

A local Kotlin compiler was available in the editing environment. I compiled the ActiveLlmGeneration implementation with a small standalone harness and exercised non-owner cancellation, queued cancellation, active cancellation, duplicate cancellation, stale-ID isolation, and 1,000 concurrent begin/cancel races. The harness passed.

A separate Node VM harness exercised the page-nonce ID construction and verified that two page lifetimes produce different request IDs and that cancel targets the originating request. That focused harness passed.

These are focused checks of the pure gate and ID-generation logic only. They are not the Android Gradle/JUnit task, do not compile NativeBridge/NinoLlm against the Android SDK, do not execute the complete tools/test/web.test.js suite, and do not exercise libadtra_inference.so. CI and emulator/device validation remain required.
