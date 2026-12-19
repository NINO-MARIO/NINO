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
