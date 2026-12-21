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


## 12. Native cancellation/concurrency audit: request-scoped fix is in main

The original global-stop cross-request hazard described in the first audit is **resolved in the current main source**. Do not treat the old finding below as a current code defect.

Verified current implementation:

- `NativeBridge.kt` keeps LLM operation flags in `llmCancels` separately from generic bridge cancellation flags.
- The `cancel` dispatcher disconnects only the matching HTTP job, calls `llm.cancelGeneration(targetId, targetFlag)` only when that target has an LLM-owned flag, and sets only the target's generic flag.
- `NinoLlm.chat()` serializes model use under its model lock, claims the active slot with the exact request ID, and releases it in `finally`.
- `ActiveLlmGeneration` synchronizes `begin`, `cancel`, and `finish`. Native stop is called only for the exact active request ID; queued, unrelated, repeated, and stale cancellations cannot stop another request.
- Native cancellation state is reset inside the ownership gate before a new owner is published, preventing a cancel/reset race from erasing a newly issued cancellation.
- Bridge request IDs include a page-lifetime nonce, and `BridgeRequestRegistry` prevents duplicate in-flight IDs from replacing the original owner.

The single native model remains serialized. This is request-scoped cancellation, **not parallel inference**.

### Regression evidence

The following focused tests exist in main:

- `android/app/src/test/java/app/nino/ActiveLlmGenerationTest.kt`: non-owner, queued, active, stale, repeated, begin/cancel race, reset ordering, failed reset/stop retry, and single-slot ownership cases.
- `android/app/src/test/java/app/nino/BridgeRequestRegistryTest.kt`: ID validation, duplicate ownership, stale completion, and concurrent reservation.
- `tools/test/web.test.js`: page-lifetime request-ID isolation.

PR #205's exact head `d73e242114e7a2cbb5c504c7d96c29f44716d791` ran the Android local unit-test job successfully, alongside Static checks and tests; the Flux-Sim API 34 emulator workflow and House/Terminal Agent workflows also completed successfully. This is CI evidence for that PR head, not proof of physical-device behavior.

### Remaining native boundary limitation

The packaged native inference library is present as `libadtra_inference.so`; its C/C++ cancellation implementation is not available for source inspection. The Kotlin gate proves request identity and lock-level ordering, but does not establish the native library's exact cancellation latency or behavior on every device. The physical ARM64 validation checklist remains required. Do not enable parallel inference or claim a measured device cancellation latency without those results.

## 13. Cancellation ownership implementation checkpoint

The request ownership gate, bridge ID hardening, and corresponding unit tests are already merged into main. The design checkpoint is therefore implemented; it is not a pending proposal.

The model lifecycle remains:

- **QUEUED:** request exists but has not acquired the native model slot.
- **ACTIVE:** exact request ID owns the native generation slot.
- **TERMINAL:** generation completes, fails, or is cancelled; ownership is released in `finally`.

The implementation preserves these boundaries:

- QUEUED requests cancelled before acquiring the model lock do not call native stop.
- Only the exact ACTIVE owner can call native stop.
- Finishing an old request cannot release a newer owner.
- Cancellation has one terminal delivery owner: the async worker observes cancellation and sends the terminal response.
- The model lock continues to serialize inference; no parallel generation is introduced.

The remaining release gate is physical ARM64/native-library validation, not the existence of the ownership gate.

## 14. Request-scoped cancellation implementation in main

The request-scoped cancellation implementation is merged into main:

- Added pure Kotlin ActiveLlmGeneration ownership gate with synchronized begin/cancel/finish operations.
- Added JUnit 4 tests for non-owner cancellation, queued cancellation, active cancellation, repeated cancellation, stale cancellation after ownership changes, and identity-scoped finish.
- NinoLlm.chat now receives the bridge request ID, checks cancellation before claiming the generation slot, and releases ownership in finally.
- NativeBridge cancellation now passes the exact target ID and its registered cancellation flag. The previous unconditional global stopGeneration() call was removed.
- The Android APK workflow now runs :app:testDebugUnitTest before building the APK, so these local unit tests become part of that build path.

### Verification status and remaining checks

PR #205 ran the Android local unit-test job successfully on its exact head, and its Static checks, Flux-Sim API 34 emulator, and House/Terminal Agent workflows also succeeded. This is CI evidence for that PR head. It is not a signed release APK result, physical ARM64-device validation, or a measured native cancellation-latency result.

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

The Android workflow has a pull_request trigger for main/master-targeted PRs. On pull_request events the build planner sets release outputs to false, so PR validation cannot publish an OTA bundle or APK. The read-only PR jobs include static/web/core checks, Android local unit tests, and the build planner. The Android test job installs the pinned Android 34 platform/build-tools and runs :app:testDebugUnitTest on Java 17 / Gradle 8.9.

PR #205's exact head completed the Android local unit-test job successfully. The APK and OTA publish jobs were skipped as intended for PR validation. The later PR #287 workflow also passed static and emulator checks, but its Android local unit-test and APK jobs were skipped because that PR did not require an Android build. Never treat a skipped job as a pass.

## 17. Local focused checks (not a substitute for CI)

A local Kotlin compiler was available in the editing environment. I compiled the ActiveLlmGeneration implementation with a small standalone harness and exercised non-owner cancellation, queued cancellation, active cancellation, duplicate cancellation, stale-ID isolation, and 1,000 concurrent begin/cancel races. The harness passed.

A separate Node VM harness exercised the page-nonce ID construction and verified that two page lifetimes produce different request IDs and that cancel targets the originating request. That focused harness passed.

These are focused checks of the pure gate and ID-generation logic only. They are not the Android Gradle/JUnit task, do not compile NativeBridge/NinoLlm against the Android SDK, do not execute the complete tools/test/web.test.js suite, and do not exercise libadtra_inference.so. CI and emulator/device validation remain required.


## 18. Opt-in provisional stream at the local-native JavaScript boundary

The local Android producer already sends incremental native chunks through the request-scoped bridge. The branch implementing this section adds an opt-in consumer callback at `NINOLocalLLM.generate({ onStreamEvent })`; it does not change the legacy Promise result or the one-shot `onChunk` callback.

Event contract:

- The bridge Promise exposes its exact request ID as `requestId`; all events for that generation use the same ID and a monotonically increasing `seq`.
- `answer.start` declares `mode: provisional`.
- `answer.chunk` contains only newly received preview text. A chunk-boundary-aware filter withholds and removes `<think>...</think>` blocks before any preview callback, including tags split across native callbacks.
- After the complete raw output passes the existing `checkCode()` gate, `answer.replace` supplies the canonical cleaned answer with reason `validated-final`, followed by one `answer.complete`.
- Validation failure emits `answer.error`; request abort emits `answer.cancelled`. Neither path emits a validated replacement or completion. The consumer must discard the provisional preview on either terminal failure event.
- Observer callback exceptions are isolated and cannot change generation success/failure.
- The WebAssembly backend remains explicitly non-streaming: this callback is not invoked there, and no completed response is sliced to simulate token streaming.

This is only a producer/API seam. It is **not yet connected to MiM's ChatNode, the NINO speech bubble, or the conversation persistence layer**. Do not describe it as end-to-end bubble streaming. It does not authorize code execution, tool use, memory writes, or online calls. The canonical Promise result remains the compatibility result.

The browser regression suite covers request identity and sequence order, private think-block suppression, validated replacement, validation rejection, and cancellation. These tests use the native bridge mock; they do not replace real Android JNI/device measurements.


## 12. Main focus-chat presentation integration (separate from MiM)

The main NINO focus-chat path now has a dedicated presentation consumer in
\`js/answer-stream.js\`. It is loaded by \`chat.html\` before \`js/focus-chat.js\`
and is intentionally not imported by \`mim/mim.js\` or \`mim/engine/50-chat.js\`.

- \`geminiGenerate\` forwards the optional \`onStreamEvent\` callback only to the
  explicitly permitted local-model fallback. Remote providers keep their existing
  provider-specific streaming path; WASM remains one-shot and is not simulated.
- The consumer validates the first \`answer.start\`, request ID, contiguous sequence,
  event type, per-chunk and total size limits, and the validated-final replacement
  boundary. Delayed events from another request and duplicate/old sequence numbers
  are ignored; sequence gaps fail closed and clear the preview.
- Thai grapheme carry buffering prevents a chunk boundary from exposing a detached
  combining mark. The final \`answer.replace\` replaces the provisional preview with
  the canonical text that passed the native \`checkCode()\` gate.
- The temporary chat message is tied to its originating object, so delayed events
  cannot write into a newer message after cancellation or supersession. The UI
  labels provisional content as a temporary example and labels the post-\`checkCode\`
  replacement as preliminary validation; the ordinary final chat result still
  passes through the caller's remaining post-processing before it is returned.
- Error, cancellation, malformed event streams, and stale messages cannot be
  committed as a final answer. The legacy Promise and one-shot \`onChunk\` behavior
  remain compatible. MiM's ChatNode, knowledge store, and personal memory are
  unchanged and remain isolated from this presentation path.

Automated tests cover the consumer and a deterministic focus-chat integration
harness. The real native producer remains covered by the separate browser test
\`tools/test/llm-native.test.js\`; neither test substitutes for ARM64 device testing.
