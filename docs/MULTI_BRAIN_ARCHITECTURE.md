# NINO Multi-Brain Architecture — Working Design Record

**Date:** 2026-12-19  
**Repository:** `NINO-MARIO/NINO`  
**Status:** Owner-approved architecture direction; implementation is staged behind repository/runtime audit.  
**Purpose:** Durable handoff record so future sessions and contributors can continue without losing the owner's intent or repeating discovery.

## 1. Product goal

Build NINO's existing MiM brain/algorithm modules into a coordinated, modular, offline-first intelligence system. The goal is not to rename a single model or pretend that a collection of scripts is already a complete AI. Each existing and future brain must have a clear responsibility, an explicit interface, observable behavior, and tests proving that it is actually loaded and working.

The owner wants a modern local system that can accept a message, reason with specialized components, and stream readable words into NINO's speech bubble. The system should reuse and coordinate existing work rather than replace it casually.

## 2. Owner intent and non-negotiable product boundaries

- Preserve the owner's existing concepts and named systems: MiM, Keyboard Brain, YES/NO Brain, Fly Brain, mathematical computation, Web Unit / Model Room, and the speech bubble.
- MiM is the owner's individually taught offline personal “mirror friend” / personal knowledge system. Do **not** describe it as a generic “Local AI” or assume it is a general-purpose LLM.
- MiM's personal knowledge and learned user-specific material must remain isolated from other users and from generic model training. Do not silently upload it, merge it into shared model weights, or inject it into an online provider request.
- Offline-first behavior: no hidden Gemini or other online fallback. Any online use must be visible and explicitly opted into by the user.
- Keep deterministic computation deterministic. Arithmetic should use a tested math engine/parser rather than asking a language model to calculate.
- Do not duplicate a working brain just because its current implementation is hard to find. Audit first, reuse where sound, and document gaps honestly.
- A file existing is not evidence that it is loaded, reachable, correct, or useful at runtime.
- Do not claim target performance (including the previously discussed ~20 tokens/second goal) until measured on the actual Android device under documented conditions.
- Protect current work on shared branches and Claude's unpushed work. Use isolated branches and pull requests; do not overwrite or force-push shared work. Do not merge until the exact PR head has passing required CI and review.

## 3. Proposed brain map

These are logical responsibilities, not a claim that every module already exists.

1. **Brain Router / Orchestrator**
   - Receives a request, classifies the task, chooses relevant brains, manages timeouts and cancellation, and combines structured results.
   - Should not contain all the specialized algorithms itself.
   - Must support graceful partial results and explain when a specialist is unavailable.

2. **Keyboard Brain**
   - Thai/English text handling: segmentation, spelling assistance, word prediction, context-aware candidate scoring, personal vocabulary, and sentence construction.
   - Keep language-specific rules and user-learned vocabulary modular.
   - Avoid breaking Thai grapheme clusters or displaying partial words awkwardly.

3. **Fly Brain**
   - Preserve the owner's Fly Brain concept and audit the existing implementation before changing its name or role.
   - Current confirmed implementation is a simplified LIF-like spiking-neuron-inspired graph/ranking subsystem, not a full biological fly connectome.
   - It may help rank or associate candidate responses; its usefulness must be established through tests and benchmarks, not assumed from the biological analogy.

4. **YES/NO Brain**
   - A decision specialist for binary questions and explicit choices.
   - Use at least three outcomes: **YES**, **NO**, and **UNKNOWN / INSUFFICIENT EVIDENCE**. Do not force a guess when evidence is missing or contradictory.
   - Return evidence/reason codes and confidence/uncertainty in a structured form.

5. **Math Brain**
   - Deterministic parser/calculator for arithmetic and supported mathematical expressions.
   - Validate input, handle errors and bounds, and return machine-readable results plus display text.
   - Expand supported operations only with tests.

6. **MiM Personal Memory**
   - Private, user-specific knowledge storage, retrieval, and learning.
   - Keep ownership, provenance, consent, deletion/export behavior, and data boundaries explicit.
   - Separate personal facts from generic knowledge and model-generated guesses.

7. **Language Brain**
   - Produces natural-language wording from verified facts and structured specialist results.
   - May use an on-device language model when available.
   - Online Gemini/provider use remains opt-in and clearly disclosed; never silently fall back online.

8. **Answer Validator**
   - Checks that the final answer is supported by specialist results, preserves uncertainty, catches malformed output, and prevents a language model from overwriting deterministic results without justification.

9. **Streaming Output**
   - Delivers text chunks/events from the generating component directly to the UI.
   - Include request IDs, sequence/order, completion, cancellation, and error events.
   - Buffer partial Thai grapheme/subword fragments so the visible text remains readable.

10. **NINO Speech Bubble**
    - A presentation component that renders the stream and status.
    - It is not itself a brain and must not scrape/OCR text from the rendered screen to recover the answer.
    - Use a native callback / JavaScript bridge or equivalent explicit event channel.

## 4. Standard Brain Interface

Before integrating more brains, define and document one common contract. Exact field names may be refined after code audit, but the contract should carry:

- brain identifier and version;
- supported capabilities / task types;
- input payload and relevant context references;
- structured output and provenance;
- confidence or uncertainty where meaningful;
- execution status, duration, and resource usage where available;
- timeout, cancellation, and error result;
- privacy/network classification (local-only, user-opted online, or other explicitly declared mode).

Brains should be independently callable and testable. The orchestrator should depend on the interface, not internal implementation details. A brain must not silently access another brain's private storage or network permissions.

### 4.1 Concrete v1 contract proposal (adapter-first)

The first implementation should add a registry and adapters around existing modules. It must not rewrite stable specialist algorithms just to make their internal code look uniform.

**Brain descriptor**
```js
{
  id: 'keyboard.thai',
  version: '1.0.0',
  kind: 'deterministic' | 'ranker' | 'memory' | 'language' | 'validator',
  capabilities: ['spell.correct', 'text.segment'],
  privacy: 'local-only',
  availability(context) => { available: true, reason: null },
  run(request, emit, cancelToken) => result | Promise<result>
}
```

**Request envelope**
```js
{
  requestId: 'unique-per-user-turn',
  task: 'spell.correct',
  input: { text: '...' },
  contextRefs: [],
  constraints: { deadlineMs: 1500 },
  policy: { network: 'local-only', personalMemory: 'none' }
}
```

**Result envelope**
```js
{
  requestId: 'same-as-request',
  brainId: 'keyboard.thai',
  status: 'ok' | 'abstain' | 'unavailable' | 'cancelled' | 'error',
  value: {},
  confidence: null,
  evidence: [],
  metrics: { durationMs: 0 },
  errorCode: null
}
```

Contract rules:

**Consent and trust boundary (v1):** the Registry currently has no trusted consent authority. It therefore rejects all `user-opted-online` adapters, even if a request includes a consent-shaped object. This is intentional fail-closed behavior, not a temporary bypass to work around. A future online integration must obtain scoped approval from a trusted host/native boundary and test that forged request fields cannot authorize network execution. The Registry is an interface boundary, not a JavaScript sandbox: registered adapter code is trusted application code and can otherwise access globals available to the page. Do not register untrusted adapters or treat the `privacy` label as a sandbox guarantee.
- The registry validates non-empty IDs, versions, capability names, and duplicate registrations. Registration must fail closed; an invalid brain is not callable.
- `run` receives only the request envelope, an optional event emitter, and a cancellation token. It does not receive the entire MiM store or arbitrary browser globals.
- Personal-memory access is an explicit capability with explicit context references. Generic brains cannot read MiM storage by reaching into global variables.
- `local-only` is the default. An online-capable adapter must declare that capability and require trusted, request-scoped user approval. **Current v1 limitation:** the Registry has no trusted native/host consent authority, so it fails closed for every online adapter; a caller-supplied `policy.consent` object is untrusted metadata and cannot authorize execution. Do not add network-capable adapters until a trusted consent gate is implemented and tested.
- A specialist may return `abstain` or `unavailable`; the router must not turn missing evidence into a guessed YES/NO.
- Existing modules are wrapped by compatibility adapters. Keep their current APIs until adapter tests prove parity.
- The event emitter carries structured events (progress, token, result, error) with requestId and monotonically increasing sequence numbers. The UI remains a renderer and never becomes a source of model input.
- The first registry version is a capability catalog and safe invocation boundary, not a promise of parallel execution. Scheduling/concurrency is a separate, measured phase.
- The Registry runtime lives in `mim/engine/02-brain-registry.js` and loads immediately after `00-core.js` in `chat.html`. The Registry does not auto-discover legacy modules. The separate `mim/engine/63-adapters.js` script explicitly registers the first tested compatibility adapter, `thai.primary`, after `NINO.Primary` is available and before `mim/mim.js` boots. At this stage the Registry contains one local-only adapter at chat startup; it is callable through `NINO.BrainRegistry.invoke()` but is not yet wired into ordinary chat routing. Existing `NINO.*` APIs remain unchanged. `NINO.Brain` remains the legacy Brain Policy API and is not the Registry.

### 4.2 Repository evidence changes the integration strategy

The current source audit shows that NINO already has a small graph for the main MiM conversation path, but most specialist algorithms are plain global APIs rather than graph nodes. Therefore the new registry should coexist with the legacy graph and wrap existing APIs; it should not replace `NINO.Graph` or force every module to inherit `NINO.Node`.

## 5. Web Unit / Model Room

The Web Unit / Model Room is a management, observability, and control surface — **not an extra source of compute**.

It can:
- show which brains/models are installed, available, loaded, busy, or failed;
- display model metadata, versions, capabilities, and storage footprint;
- manage explicit model download/install/unload actions with consent;
- show CPU/RAM/GPU availability and measured usage where the platform exposes it;
- show request traces: which brains were called, in what order, elapsed time, errors, and source/provenance;
- run repeatable benchmarks and show device-specific results;
- expose privacy/network state and make online consent visible.

Actual computation runs on the phone's CPU/GPU/NPU or on a separately connected external machine/server. A web interface alone does not create additional compute capacity.

## 6. Request and streaming flow

Proposed high-level flow:

1. Speech bubble submits user input with a request ID.
2. Router detects task type and privacy/network policy.
3. Router invokes only the relevant specialists through the standard interface.
4. Deterministic specialists (for example Math Brain) return structured results.
5. MiM retrieval may contribute only authorized personal knowledge, with provenance and privacy boundaries preserved.
6. Fly Brain / Keyboard Brain may rank or refine candidates when appropriate.
7. Language Brain turns supported results into readable text without inventing missing evidence.
8. Answer Validator checks support, uncertainty, and formatting.
9. Streaming Output emits ordered chunks/events to the speech bubble.
10. Bubble renders text and status; it does not read back pixels or OCR its own display.

The system should support cancellation, timeout, empty results, unavailable brains, malformed outputs, and partial completion without hanging the UI.

## 7. Existing repository evidence and current source audit

The initial observations below are historical. The following items were rechecked on the current PR branch on 2026-12-19; source inspection confirms structure and references, not successful execution inside the packaged Android WebView:

- `index.html` is the lobby entry page; it loads the intro/lobby scripts and does not load MiM. The actual chat runtime is `chat.html`.
- `chat.html` includes 33 JavaScript files under `mim/engine/` as ordered classic scripts, followed by `mim/mim.js`. The current script list also loads MiM data files and inference adapters. `mim/mim.js` is loaded after the engine modules and before `app.js`.
- `mim/mim.js` creates the legacy graph with exactly four nodes: `RetrievalNode`, `LanguageNode`, `ThinkNode`, and `ChatNode`. The graph is used for the primary conversation path.
- `00-core.js` provides `Bus`, `Node`, and `Graph`; `Graph.describe()` reports nodes and declared topic inputs/outputs. It does not provide a brain capability registry, versioned module descriptors, privacy policy enforcement, or a common `run(request)` API.
- Many specialist modules are global APIs rather than graph nodes. Source-confirmed examples include `NINO.Brain`, `NINO.Spiking`, `NINO.Primary`, `NINO.Skills`, `NINO.Speller` / `NINO.typoFix`, `NINO.NextWord`, `NINO.Suggest`, `NINO.BrainStats`, and `NINO.FeedbackLog`. Thinker and ChatNode call some of these directly. This is the reason to use compatibility adapters instead of a graph rewrite.
- `service-worker.js` reads local script `src` values from both `index.html` and `chat.html` and adds them to its cache list. Individual cache failures are caught and skipped, so source inclusion is not proof every asset was successfully cached on a device.
- `mim/mim.js` lazy-loads five model-weight files when MiM is opened. They are not part of the initial static engine script list.
- The new `mim/tests/loader-order-test.js` checks that every `mim/engine/*.js` file is referenced by `chat.html`, local script paths exist, critical dependency order is preserved, and lazy weight files exist. This is a source/packaging regression test, not a real Android WebView execution test.


- `mim/engine/61-spiking.js` exists on main (observed blob SHA: `63a9c09af1dfaee86086d16f64c76a6f6006ec34`). Its header describes an LIF-like spiking brain on a graph that learns from reward and punishment. It uses localStorage key `nino_mim_spiking_v1` and exposes `NINO.Spiking` methods including `present`, `feedback`, `thoughtReply`, `tokensOf`, `bind`, `boundTo`, `rerank`, and `state`.
- `mim/engine/37-thinker.js` exists on main (observed blob SHA: `40090e9312107a9bab809232b6c32ab1f6f259ae`). It calls `NINO.Spiking.rerank(...)` when multiple candidate choices exist, then sorts candidates. This is a confirmed source-level integration point, but runtime loading and behavior still need verification.
- `mim/mim.js` exists on main (observed blob SHA: `a2f3c1d465da2d386310fde70a555d7052e39135`). It dynamically loads model-weight assets listed as `charlm-weights.js`, `clustlm-weights.js`, `ngramlm-weights.js`, `transformer-weights.js`, and `transformer-big-weights.js`. This file alone does not establish how all engine modules are loaded.
- `mim/engine/56-nextword.js` is a next-word prediction component; do not mistake it for a complete general-purpose language model.
- `mim/engine/50-chat.js`, `mim/engine/20-store.js`, and `mim/engine/00-core.js` are known candidate files for chat, storage, and core initialization respectively; their exact runtime responsibilities and load order remain to be audited.
- `mim/MANUAL_TH.md` documents some historical modules and may be stale. Compare it with actual source and runtime behavior before treating it as authoritative.
- The bootstrap path needs tracing from `index.html` through `js/boot.js` and any loader/manifest/build pipeline. Do not assume guessed paths such as `js/app.js` or `mim/engine-loader.js` exist.

## 8. Audit plan — first implementation work

Perform a read-first audit before adding or replacing brain code:

1. Record the current main commit and relevant active branches/PRs.
2. Trace boot sequence from `index.html` through `js/boot.js`, script manifests, dynamic imports, and build packaging.
3. Inventory every `mim/engine/*.js` module: purpose, exported API, dependencies, storage, network access, and callers.
4. Establish which modules are actually loaded in the shipped app and in what order.
5. Trace current message flow from input to MiM response and speech-bubble/UI rendering.
6. Identify all online-provider paths and prove they are gated by explicit user consent.
7. Identify personal-memory storage boundaries and confirm that data is not shared or silently uploaded.
8. Run existing tests and add focused tests for loader order, missing dependencies, brain APIs, and offline/network policy.
9. Produce an audit matrix: **confirmed working / source-only / disconnected / broken / unknown**, with evidence for each.
10. Propose the smallest safe integration changes based on the audit; do not duplicate modules or rewrite stable code without evidence.

## 9. Staged delivery plan

**Phase A — Audit and architecture contract**
- Complete repository/runtime inventory.
- Document Brain Interface, capability registry, request/event schema, privacy boundaries, and sequence diagrams.
- Identify reusable modules and gaps.

**Phase B — Core orchestration and deterministic specialists**
- Implement or adapt the Router and common Brain Interface.
- Integrate Keyboard Brain and YES/NO Brain only after auditing existing code.
- Add Math Brain deterministic tests and clear unsupported-expression behavior.

**Phase C — Existing brain integration**
- Connect Fly Brain, MiM Personal Memory, and existing prediction/chat components through adapters.
- Preserve legacy behavior behind compatibility adapters until replacement is proven.
- Add isolated unit tests and integration tests.

**Phase D — Streaming and UI**
- Implement explicit event streaming to the speech bubble.
- Ensure ordered chunks, cancellation, errors, and Thai text boundary handling.
- Keep rendering separate from reasoning.

**Phase E — Model Room / Web Unit**
- Add brain/model status, controls, privacy indicators, trace inspection, and benchmarks.
- Do not imply that the UI adds compute resources.

**Phase F — Device validation**
- Test on the actual Android device: latency, throughput, RAM, battery/thermal behavior, cancellation, and offline operation.
- Record model/version, quantization, prompt length, device state, warm/cold start, and test repetitions.
- Treat ~20 tokens/second as an aspiration only until measurements demonstrate it.

## 10. Definition of done / acceptance criteria

- Every brain has a documented responsibility and stable interface.
- Every claimed brain is proven to load and execute in the packaged app.
- Unit tests cover each specialist's core behavior and edge cases.
- Integration tests prove correct routing, result combination, streaming order, and graceful failures.
- YES/NO Brain can return UNKNOWN rather than forcing an unsupported answer.
- Math Brain returns correct deterministic results for its documented supported syntax.
- Fly Brain's actual contribution is measurable against a baseline and does not degrade answer quality.
- Thai output is not visibly split into malformed grapheme fragments.
- Speech bubble receives explicit stream events; no OCR/screen scraping loop is used.
- MiM personal data remains isolated and is not silently sent to online services or shared with other users.
- Online provider calls are opt-in, visible, and test-covered.
- Model Room reports real measured resource usage and does not claim to provide compute itself.
- Required CI passes on the exact PR head before merge; physical-device claims are backed by recorded device tests.

## 11. Collaboration and change-control rules

- Work on a dedicated branch and open a PR; avoid direct commits to `main`.
- Preserve Claude's unpushed work and coordinate shared files through clear ownership / PR discussion.
- Before editing a file, inspect its current contents and latest branch head.
- Do not overwrite or force-push a shared branch.
- Keep changes small and reviewable; separate architecture docs, adapters, UI, and performance work where practical.
- Never merge based only on a green older commit. Recheck CI against the exact current PR head.
- If source evidence contradicts this document, update the document with evidence rather than bending the code or claiming the old note was correct.

## 12. Session handoff checklist

At the beginning of a new work session:
1. Read this document first.
2. Recheck main HEAD, active branches, and relevant PRs; this document's SHAs/status are historical observations.
3. Continue the audit from the last verified checkpoint.
4. Report what is confirmed, what is still unknown, and the next safe action.
5. Do not ask the owner to repeat requirements already recorded here.

**Owner approval recorded:** Proceed with the architecture/audit direction described above and keep this document as the durable source of project intent. Large implementation changes remain staged behind the audit and review process; this approval is not permission to bypass tests, privacy boundaries, or PR safeguards.

## 13. Verified runtime audit update — 2026-12-23

**Audit base:** `main` at `c76c7e66ddb13abf586109d651581dd0db8fe5e7`.  
**Method:** read-only inspection of the current `chat.html`, engine source files, and repository test inventory. This confirms source wiring and declared contracts; it does not substitute for executing the packaged app on a physical Android device.

### 13.1 Corrected current architecture state

The earlier note in §4.2 that the Registry had only one adapter is now historical and must not be used as the current inventory. Current `chat.html` explicitly loads the following additive modules in dependency order:

1. `00-core.js` — legacy Bus / Node / Graph.
2. `02-brain-registry.js` — versioned adapter registry and bounded request contract.
3. Existing MiM specialists and their data, including Primary, Fly/Spiking, Spell, NextWord, Suggest, Brain Policy, and Feedback Log.
4. `63-adapters.js` — registers the currently present compatibility adapters.
5. `64-brain-router.js` — bounded capability routing, maximum four brains.
6. `65-model-room.js` — validates/collates specialist results; it does not select a winning brain or write a final answer.
7. `66-multi-brain-pipeline.js` — callable Router → Model Room pipeline.
8. `67-tool-brain.js` — proposal-only tool risk catalog; it has no execution authority.
9. `68-primary-fallback.js` — narrow local deterministic Primary fallback.
10. `69-web-unit.js` — read-only inventory snapshot; it does not invoke brains or add compute.
11. `mim/mim.js` — MiM UI / legacy chat boot after the engine scripts.

### 13.2 Current adapter inventory (source-confirmed)

- `thai.primary` — deterministic Thai Primary table adapter; local-only.
- `keyboard.suggest` — compatibility adapter over the existing suggestion API; returns a proposed UI action and does not edit the input.
- `fly.ranker` — bounded local candidate ranking over the existing `NINO.Spiking` API; ranking is not factual evidence and does not itself teach memory.
- `tool.brain` — static tool-risk catalog; proposal-only, with no dispatch authority.

The Registry source also explicitly fails closed for every `user-opted-online` adapter because there is no trusted native/host consent authority in v1. Caller-supplied consent-shaped fields do not grant online execution.

### 13.3 Existing capabilities that must be reused, not duplicated

- Thai spelling and text suggestions already have legacy specialists (`55-spell.js`, `56-nextword.js`, `58-suggest.js`); the current Registry adapter covers suggestion decisions, not the whole keyboard feature set.
- Deterministic arithmetic already exists in `53-skills.js` as a narrow expression parser. It is not yet registered as a dedicated Math Brain capability.
- The Fly/Spiking subsystem is loaded and used by the legacy Thinker path; the Registry adapter is additive. Its implementation remains a simplified LIF-like spiking-inspired ranker, not a biological fly connectome.
- Brain Policy and Feedback Log are existing decision/feedback components, but neither is equivalent to a general YES/NO evidence specialist.

### 13.4 Remaining gaps — do not claim complete Multi-Brain yet

- No dedicated Registry YES/NO specialist with explicit YES / NO / UNKNOWN evidence semantics has been confirmed.
- No dedicated Registry Math Brain adapter has been confirmed, although the legacy deterministic arithmetic skill exists.
- No general Language Brain or final Answer Validator is wired into this pipeline.
- The current Multi-Brain pipeline collates structured results; it intentionally does not synthesize a final answer.
- `69-web-unit.js` is a read-only inventory API, not yet proof of a complete user-facing Model Room control surface or real CPU/RAM/GPU telemetry.
- Production final-answer streaming to the speech bubble is not established by these modules. Keep it disabled until request ownership, cancellation, validation, and Thai text-boundary behavior are proven end-to-end.
- Source inclusion and unit tests do not prove that all modules execute correctly inside the shipped Android WebView. Device-side checks remain separate.

### 13.5 Existing test inventory discovered

The repository contains focused suites for Registry contracts and adapters, Brain Router, Model Room, Multi-Brain pipeline, Primary fallback, Tool Brain, Web Unit, loader order, Fly adapter, Thinker/Fly integration, Spiking, Keyboard suggestions, spelling, next-word prediction, and Brain Policy. Their presence is evidence of test coverage being authored, not a claim that this audit executed every suite.

### 13.6 Next safe implementation slice

1. Run the existing MiM test entrypoints against the exact current base and capture results.
2. Add a dedicated local-only Math adapter that delegates to the existing deterministic math implementation without duplicating its parser; test divide-by-zero, malformed expressions, numeric bounds, and abstention.
3. Design a separate YES/NO/UNKNOWN evidence contract. Do not infer a binary verdict from Brain Policy's learned preference or Fly ranking.
4. Add Answer Validator only after specialist provenance and uncertainty fields are stable.
5. Keep Language Brain, production streaming, and speech-bubble integration behind separate review and device-validation gates.

This update supersedes older inventory statements above wherever they conflict with the verified 2026-12-23 source state. No personal MiM knowledge, credentials, or private user data is included in this audit record.


## 14. Owner-approved consolidation direction — 2026-12-24

This section consolidates the owner's approved design direction while keeping implementation evidence and branch ownership explicit. It extends the architecture record; it does not declare the whole system implemented.

### 14.1 Integration map and existing work to preserve

Use the existing components as the starting point and add adapters only where a capability is genuinely missing:

- **Brain Registry / Router / Model Room / Multi-Brain pipeline:** retain the existing versioned Registry, bounded Router, result-collating Model Room, and callable pipeline. The current pipeline is not a final-answer generator and must not be described as one.
- **Keyboard Brain:** compose the existing spelling, next-word, and suggestion modules (55-spell.js, 56-nextword.js, 58-suggest.js) through narrow capabilities. A suggestion adapter is not a complete keyboard system; segmentation, personal vocabulary, sentence composition, and Thai grapheme-safe rendering require separate evidence before being claimed.
- **Fly Brain:** preserve the existing Spiking implementation and Fly Ranker adapter. Treat it as a bounded LIF-inspired candidate ranker, not factual evidence, a general reasoning model, or a biological fly connectome. Keep the legacy Thinker path intact until measured parity or improvement is demonstrated.
- **Math Brain:** reuse the deterministic parser in 53-skills.js through the dedicated math.calculate adapter. Do not introduce a second arithmetic parser or silently reroute all legacy chat.
- **YES/NO Brain:** keep the dedicated YES / NO / UNKNOWN specialist separate from Brain Policy and Fly ranking. It summarizes supplied structured evidence only. Distinct caller-provided source IDs are labels, not proof of source authenticity, independence, or truth. Preserve abstention for missing, malformed, duplicate-only, conflicting, or out-of-bounds evidence.
- **Task Classifier:** use conservative classification only. It may identify a specialist candidate; it does not gather evidence, execute tools, grant consent, or itself dispatch a verdict. Ordinary and ambiguous conversation remains on the legacy chat path.
- **MiM Personal Memory:** maintain a separate, explicit personal-memory capability. Generic specialists receive only authorized context references; no broad store/global access, shared training, cross-user transfer, or silent provider upload.
- **Language Brain and Answer Validator:** treat these as future responsibilities until a separately tested implementation is present. Language generation may phrase supported results but must not override deterministic results or turn abstention into certainty.
- **Streaming Output and Speech Bubble:** use explicit request-scoped events/callbacks, not screen scraping or OCR. Require request identity, monotonic sequence, cancellation, completion/error handling, and Thai grapheme-safe buffering before production enablement.
- **Web Unit / Model Room UI:** remain an observability and management surface. It can report only telemetry actually exposed by the device/runtime; it does not create CPU/GPU/RAM or extra compute.

### 14.2 Common request lifecycle

1. UI submits a bounded request with a unique request ID.
2. A conservative classifier proposes zero or more capability candidates; normal chat remains the fallback.
3. Router validates capability, request bounds, privacy class, deadline, and cancellation state.
4. Only the selected local specialists execute. Each returns a structured status, value, provenance, and uncertainty/abstention where applicable.
5. Model Room/pipeline collates results without inventing a winner or fabricating evidence.
6. A separately verified Answer Validator checks consistency and support before any future synthesis step.
7. A Language Brain may render only supported content; deterministic outputs and UNKNOWN remain authoritative.
8. Streaming Output sends ordered events to the bubble. UI rendering is presentation only.
9. Request completion, cancellation, timeout, unavailable specialist, malformed output, and partial results are explicit terminal/observable states.

### 14.3 Cross-cutting reliability requirements

- **Intent and continuity:** persist the owner's intent, architecture decisions, exact implementation state, and next checkpoint in repository documentation; new sessions re-read the current repository and exact PR heads rather than trusting stale summaries.
- **Capability preservation:** additions are additive by default. Before replacing or retiring a capability, identify its callers, behavior, tests, and migration path; preserve the old route until a verified replacement exists.
- **Evidence-first status:** distinguish source-present, loaded-by-page, unit-tested, integration-tested, packaged, emulator-tested, and physical-device-tested. Never collapse these into a single “working” label.
- **Bounded orchestration:** define per-brain deadlines, maximum fan-out, cancellation propagation, output size limits, and deterministic fallback behavior. Avoid unbounded parallelism and duplicated work.
- **Provenance and uncertainty:** every specialist result identifies its producer and input references. Confidence is nullable unless calibrated; ranking scores are not truth probabilities.
- **Privacy by construction:** local-only is the default. Personal MiM context is opt-in per capability and request. Network access remains unavailable unless a trusted native/host consent boundary is implemented and tested; request JSON alone cannot grant consent.
- **Failure isolation:** one unavailable or malformed specialist must not hang or corrupt ordinary chat. Partial results are labeled; retry behavior must be idempotent and cancellation-aware.
- **Observability:** trace request ID, selected capability IDs, execution order, durations, status, provenance, and resource measurements where available, while excluding personal memory contents and secrets from logs.
- **Performance claims:** benchmark warm/cold start, throughput, latency, memory, thermal/battery effects, and offline behavior on the actual target phone. The ~20 tokens/second goal remains an aspiration until measured.

### 14.4 Existing PR boundaries and consolidation policy

The following PRs are complementary work, not interchangeable branches:

- **PR #381** was the historical source of the runtime-audit update. This refreshed section is being carried forward on current main by PR #425; PR #381 itself is superseded by this current-base copy.
- **PR #382** contains the dedicated deterministic Math Brain adapter work and depends on the current Registry/adapter baseline.
- **PR #383** contains YES/NO/UNKNOWN and conservative Task Classifier work, with a dependency on the Math Brain work. Its latest evidence and CI must be checked at its exact current head.
- Keep feature implementations in their owning branches until dependency order, changed-file overlap, and exact-head CI are reconciled. Do not cherry-pick or copy whole branch snapshots into this documentation PR, do not close source PRs merely because their ideas are recorded here, and do not force-push shared branches.
- After a feature PR is merged, refresh this record from the resulting main source and update the inventory. A documented design or open PR is not proof that a capability is already part of main.

### 14.5 Next safe sequence

1. Recheck exact heads, base freshness, changed paths, review threads, and required checks for PRs #382, #383, and #386; their old stacked bases must be reconciled with current main before integration.
2. Run the existing focused suites and resolve failures on each owning feature branch.
3. Reconcile the Math Brain dependency first, then YES/NO/UNKNOWN and specialist dispatch; preserve normal chat behavior. PR #418 has already merged Agent Core, Knowledge Adapter, Workspace and Atomic into main.
4. Only after those contracts stabilize, design and test the answer-validation/synthesis boundary.
5. Implement request-scoped streaming and speech-bubble integration as a separate slice with Thai text-boundary and cancellation tests.
6. Extend Model Room/Web Unit only with truthful controls and telemetry available from the host.
7. Perform emulator and physical-device validation separately; record exact build, device, conditions, and evidence.

**Owner approval:** The owner approved this consolidation direction on 2026-12-24. This approval authorizes careful development within the existing PR/review process; it does not authorize bypassing CI, privacy/consent boundaries, branch ownership, or merge safeguards.


## 15. CI admission diagnosis and recovery — 2026-12-24

The trusted-base PR Script Water Treatment workflow failed on the previous documentation PR because the event's recorded base SHA was not equal to the current `main` SHA. This is a stale-base admission failure, not evidence that the script filter itself rejected the documentation. The workflow deliberately stops before fetching or processing the PR head when the base is stale. Preserve this fail-closed behavior. Recovery is to open a fresh PR whose base is the current `main`, then require the trusted admission check and all relevant checks to pass on that exact PR head. Do not weaken or bypass the current-main equality check, and do not mark a skipped downstream step as a pass.

The repository's Android workflow may legitimately skip OTA/APK build jobs for documentation-only changes; the independent static/unit-test jobs and House/browser regression checks remain the relevant evidence. GitHub Actions publishes Check Runs rather than classic commit statuses, so an empty Commit Status API response is not a complete CI result. Inspect workflow runs and Check Runs by exact head SHA.


## 16. Current-main Math Brain implementation slice — 2026-12-24

- The implementation is ported onto the current `main` baseline after inspecting the earlier Math Brain PR. The older branch is not merged directly because its base predates current main.
- Expose `NINO.Skills.calculate(expression)` as a bounded entrypoint over the existing deterministic arithmetic parser. No second parser is introduced.
- Register `math.calculate` as a local-only Brain Registry adapter with async and synchronous invocation, structured provenance, explicit input/range/divide-by-zero errors, and abstention for unsupported expressions.
- The adapter contract is executed sequentially from the existing House CI adapter-test entrypoint. Touched source and test files are registered in the existing file-role and script-admission ledgers.
- The earlier branch's whitespace compaction expression was double-escaped and caused valid expressions containing spaces to abstain. The current-main port uses the actual whitespace regex and adds regression coverage for spaced expressions.
- Scope boundary: this slice makes Math Brain callable through the Registry; it does not route ordinary chat through Math Brain or claim complete Multi-Brain synthesis. Exact-head CI and review remain required before merge.


## 17. Integrated local specialist routing — 2026-12-26

This section records the implementation now wired into the existing MiM chat path and supersedes earlier notes that Math was only callable through Registry or Dispatcher existed only as an isolated callable component.

- Math reuses the one deterministic parser in `53-skills.js` through the existing `math.calculate` adapter.
- `70-yes-no-brain.js` provides local-only YES/NO/UNKNOWN evidence summaries. It returns binary results only for consistent caller-supplied structured evidence with at least two distinct source labels. Missing, malformed, duplicate-only, conflicting, or over-limit evidence abstains. Source labels do not authenticate sources or prove independence.
- `71-task-classifier.js` recognizes bounded exact arithmetic and explicit factual yes/no forms. Ordinary and ambiguous chat remains on the existing route.
- `72-specialist-dispatcher.js` invokes the existing Multi-Brain pipeline with deadlines, local-only policy, cancellation, request ownership, and stale-turn suppression. It does not read personal MiM memory or call providers.
- `74-specialist-chat-bridge.js` wraps the existing `ChatNode.prototype.handleLive` after ChatNode and Dispatcher load. It sends validated Math results and evidence-required responses through the existing `chat.out`/speech-bubble path. Ordinary chat falls through to the original ChatNode method. `mim/mim.js` and `50-chat.js` remain unchanged.
- `chat.html` loads the modules before MiM UI boot. Loader-order and Service Worker discovery tests cover the script chain.
- The established House adapter test entrypoint runs the YES/NO, classifier, pipeline integration, dispatcher, and ChatNode bridge contract suites. The bridge test verifies the existing handleLive/reply integration contract, ordinary-chat fallback, cancellation, and stale-turn suppression without changing the protected UI controller.

### Remaining boundary

This is an integrated local-specialist routing slice, not the complete Multi-Brain vision. The chat UI does not yet collect or authenticate external evidence for YES/NO, so factual questions remain gated until a trusted evidence flow exists. A general Language Brain, semantic Answer Validator, general-purpose synthesis, and production streaming protocol remain unimplemented.

### 11.1 Gideon MIRROR — engineering verification role, not a runtime brain

Gideon MIRROR is the assistant's adversarial engineering role for NINO repository work. It is the opposite-side review of the creator's constructive vision: decompose systems, challenge assumptions, identify hidden defects, simulate failure cases, and plan risk controls before implementation. It is not a new MiM brain, Android runtime service, independent person, or source of extra compute. Do not add it to the runtime brain registry merely because the name exists in repository governance.

Operating invariants:
- Preserve creator intent while independently testing the design's assumptions and evidence.
- Inspect live repository state and exact refs; never use historical PR numbers/URLs as durable work pointers.
- Reuse the current Multi-Brain Registry, adapters, graph, storage, event channel, and tests where suitable. Do not create parallel orchestration or duplicate registries.
- Keep specialist boundaries explicit and dependencies acyclic; do not let the speech bubble become a reasoning source or make Model Room an imaginary compute provider.
- After reporting a plan, immediately execute the next safe implementation/verification step in the same session. If blocked, record the exact blocker and continue independent work.
- Verify both new behavior and preserved behavior; do not call a module integrated because its file exists or its script tag is present.
- Do not create a new PR for every incremental step. Continue an existing compatible work lane when safe; split only for a real ownership, review, security, or dependency boundary.

This role is an engineering quality practice governed by the Creator Intent Protocol and repository policies; it does not bypass permissions, privacy boundaries, protected files, or CI.

## 12. Session handoff checklist

At the beginning of a new work session:
1. Read this document first.
2. Recheck main HEAD, active branches, and relevant PRs; this document's SHAs/status are historical observations.
3. Continue the audit from the last verified checkpoint.
4. Report what is confirmed, what is still unknown, and the next safe action.
5. Do not ask the owner to repeat requirements already recorded here.

**Owner approval recorded:** Proceed with the architecture/audit direction described above and keep this document as the durable source of project intent. Large implementation changes remain staged behind the audit and review process; this approval is not permission to bypass tests, privacy boundaries, or PR safeguards.

## 13. Verified runtime audit update — 2026-12-23

**Audit base:** `main` at `c76c7e66ddb13abf586109d651581dd0db8fe5e7`.  
**Method:** read-only inspection of the current `chat.html`, engine source files, and repository test inventory. This confirms source wiring and declared contracts; it does not substitute for executing the packaged app on a physical Android device.
