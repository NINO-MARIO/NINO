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

## 7. Existing repository evidence already identified (not a complete audit)

The following findings were observed in the repository during the initial exploration. They must be rechecked against the current branch/head before implementation decisions:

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
