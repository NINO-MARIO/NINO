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



## 13. Runtime architecture audit — historical baseline and current branch status

**Audit baseline:** `main` at `c76c7e66ddb13abf586109d651581dd0db8fe5e7`. This is a dated source snapshot, not a claim that every later PR is already merged into `main`.

### 13.1 Runtime load chain confirmed at the audit baseline

The chat page loads the legacy core and Registry, existing MiM specialists, then the adapter and orchestration layers in dependency order: `63-adapters.js`, `64-brain-router.js`, `65-model-room.js`, `66-multi-brain-pipeline.js`, `67-tool-brain.js`, `68-primary-fallback.js`, `69-web-unit.js`, followed by `mim/mim.js`.

### 13.2 Existing capabilities to reuse

- Thai Primary and Keyboard Suggest are compatibility adapters over existing local specialists.
- Fly Ranker delegates to the existing Spiking subsystem; this is a simplified LIF-like spiking-inspired ranker, not a full biological fly connectome.
- Tool Brain is proposal-only and has no execution/dispatch authority.
- The legacy arithmetic parser lives in `53-skills.js`; it must remain the single deterministic arithmetic implementation.
- Brain Policy is a learned related/alternate preference mechanism, not a general evidence-based YES/NO verifier.

### 13.3 Additions on the current review stack

- PR #382 adds the local-only `math.calculate` Registry adapter by reusing the existing Skills parser.
- PR #383 adds `decision.yes-no`, which summarizes caller-supplied structured evidence and returns UNKNOWN when evidence is absent, malformed, conflicting, or has fewer than two distinct source IDs.
- These additions are on review branches, not on `main` until merged. Distinct source IDs are not proof of source independence or authenticity.
- The new integration contract test in PR #383 exercises both specialists through `NINO.MultiBrain.run()`; it does not establish automatic dispatch from ordinary chat.

### 13.4 Remaining architecture gaps

- No general Language Brain or semantic final Answer Validator is wired into the pipeline.
- The pipeline collates structured specialist results and provenance; it does not synthesize a final natural-language answer.
- The YES/NO specialist does not retrieve, authenticate, or independently verify evidence.
- The Web Unit is a read-only inventory interface; it does not add compute or prove live CPU/RAM/GPU telemetry.
- Production streaming to the speech bubble remains gated on request ownership, cancellation, answer validation, and Thai grapheme-safe output.
- Source wiring and isolated VM tests do not prove parity inside the packaged Android WebView or on a physical device.

### 13.5 Evidence discipline

Treat test files as coverage definitions until the exact current PR-head CI reports success. Treat emulator results as simulator evidence only; do not claim physical ARM64 runtime behavior without device testing. No personal MiM knowledge or credentials belong in this architecture record.

## 14. Math Brain adapter implementation — 2026-12-23

- Added `NINO.Skills.calculate(expression)` as a dedicated entrypoint that delegates to the exact existing arithmetic parser used by legacy MiM chat; no second parser was introduced.
- Added local-only Registry capability `math.calculate` in `63-adapters.js`, with async and explicitly synchronous execution paths.
- The adapter returns structured numeric results and provenance pointing to `mim/engine/53-skills.js`; unsupported syntax abstains instead of guessing.
- Added input length/type checks, operand/result range checks, and explicit divide-by-zero errors.
- Added `mim/tests/math-brain-adapter-test.js` for arithmetic, sync invocation, invalid input, range, divide-by-zero, and abstention; wired it into the House CI workflow.
- This adapter is callable through the Registry. It is not yet automatically invoked by ordinary MiM chat or the general Multi-Brain pipeline.
- Validation status must be taken from the exact PR-head GitHub Actions run; source changes and test presence alone are not proof that tests passed.

## 15. YES/NO Brain evidence-summary adapter — 2026-12-23

- Added `decision.yes-no` as a local-only `BrainRegistry` decision specialist in `mim/engine/70-yes-no-brain.js`.
- It accepts a proposition plus a bounded list of structured evidence records (`sourceId`, `type`, `stance`, `summary`). Supported stances are explicit `YES` and `NO`.
- It returns `YES` or `NO` only when all supplied stances agree and at least two distinct source IDs are present. Missing, single-source/duplicate-source, malformed, over-limit, or conflicting evidence returns `UNKNOWN` with a reason code.
- Confidence remains `null`; no probability is invented. The result explicitly states `provided-evidence-summary-only` and `verification: not-performed`.
- **Trust boundary:** source IDs and stances are caller-supplied labels. This adapter does not authenticate sources, prove their independence, or verify that an evidence statement truly supports the proposition. It must not be presented as a fact-checker or authorization mechanism.
- The module is loaded after Web Unit and before `mim/mim.js`; loader-order and service-worker asset discovery are covered by `mim/tests/loader-order-test.js`.
- Focused contract tests cover YES, NO, UNKNOWN, conflicts, malformed inputs, bounds, provenance, and synchronous invocation in `mim/tests/yes-no-brain-test.js`, included through the existing House CI adapter-test entrypoint.
- This adapter is registered and callable through the Registry; it is **not yet automatically routed from ordinary MiM chat or the general Multi-Brain pipeline**. Integration must preserve the evidence trust boundary above.


## 16. Specialist pipeline integration test — 2026-12-23

- Added `mim/tests/multi-brain-specialist-integration-test.js` and included it in the established House CI adapter-test entrypoint.
- The test loads the real Registry, Math adapter, Router, Model Room, Multi-Brain Pipeline, and YES/NO specialist in dependency order.
- It verifies that `math.calculate` and `decision.yes-no` can be invoked through `NINO.MultiBrain.run()`, not only through direct Registry calls.
- It checks that Math provenance survives the pipeline, unsupported math remains an abstention, YES/NO evidence metadata survives collation, and missing evidence remains UNKNOWN/abstain.
- This is an integration contract test in an isolated Node VM. It does not prove that ordinary user chat automatically classifies and dispatches these tasks, that the final answer is synthesized, or that the Android WebView runtime behaves identically.
- The test is attached to PR #383's branch; its exact-head CI result must be checked after the latest commit. It is not part of `main` until the reviewed PR stack is merged.
- The current `main` architecture audit must not be treated as saying the Math and YES/NO adapters are already in production: PR #382 and PR #383 remain separate Draft review items until merged.


## 17. Conservative Task Classifier — 2026-12-23

- Added `mim/engine/71-task-classifier.js`, loaded after the YES/NO specialist and before MiM initialization.
- The classifier is a pure, local-only intent helper. It recognizes only bounded exact arithmetic forms for a Math candidate and explicit factual-subject yes/no questions as evidence-required.
- Ordinary questions, ambiguous text, empty input, and oversized text remain on the normal chat path.
- A factual yes/no-shaped question is **not** evidence. The classifier returns an evidence-required descriptor with an empty evidence list; it does not invoke the YES/NO Brain or manufacture a verdict.
- The classifier does not execute specialist adapters, inspect MiM personal memory, write storage, call a network/provider, or alter the legacy chat route.
- Focused tests are in `mim/tests/task-classifier-test.js` and are included in the established House CI adapter-test entrypoint. Loader ordering is covered by `mim/tests/loader-order-test.js`.
- This is a classification boundary only. A separately reviewed dispatcher must later decide how to call `NINO.MultiBrain.run()`, present evidence requirements to users, handle cancellation/request ownership, validate final answers, and preserve the normal chat fallback.


## 18. Conservative Specialist Dispatcher — 2026-12-23

- Added `mim/engine/72-specialist-dispatcher.js` as a separate callable bridge from `NINO.TaskClassifier` to the existing `NINO.MultiBrain.run()` pipeline.
- Exact arithmetic candidates are sent to the existing `math.calculate` capability. Factual yes/no-shaped questions return `evidence_required` and do not invoke YES/NO until the caller supplies a bounded structured evidence list.
- Ordinary and ambiguous conversation returns `chat` without invoking the specialist pipeline. **The dispatcher is loaded but is not wired into or replacing the legacy chat route.** This keeps the feature opt-in at the caller boundary until a separately reviewed UI integration is ready.
- Every specialist request is local-only, has no personal MiM memory context, and uses at most one specialist. The dispatcher does not perform web search or provider fallback.
- Request lifecycle: bounded active requests, request-ID collision rejection, per-channel latest-request ownership, cancellation of superseded work, stale event/result suppression, explicit cancel APIs, and cleanup after settlement.
- Caller-supplied evidence remains untrusted structured input. The YES/NO specialist only summarizes those labels; it does not authenticate sources or establish source independence.
- Added `mim/tests/specialist-dispatcher-test.js` to the existing House CI adapter entrypoint and extended loader-order checks. These tests must pass on the exact PR head; source presence is not runtime proof.
- The implementation follows the platform cancellation model using explicit cancellation tokens and stale-result ownership. See MDN AbortController cancellation guidance and GitHub's exact-commit status-check guidance; the current Registry token is used rather than adding a parallel cancellation framework.
- This work is staged in a new PR stacked on PR #383. No direct `main` change or merge was made.
