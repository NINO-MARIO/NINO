# NINO Multi-Brain Audit — Checkpoint 1

**Date:** 2026-12-19  
**Repository:** `NINO-MARIO/NINO`  
**Scope:** Read-only source audit of the current `main` branch. This is not a runtime/device validation report.

## Executive summary

The MiM engine scripts are explicitly included in `chat.html` as deferred classic scripts. This confirms the page declares them for loading in a defined order; it does not prove that every script executes successfully in the packaged Android WebView or that every exported API is called.

The existing test harness `mim/tests/engine-tests.js` loads a curated `CORE_FILES` list. That list includes the main graph/retrieval/thinker/chat path, but omits the FlyBrain data and the newer modules `55-spell.js`, `57-primary.js`, `58-feedback-log.js`, `59-brain-stats.js`, `60-brain-policy.js`, `61-spiking.js`, and `56-nextword.js` / `58-suggest.js`. Therefore the current core test suite does not provide integration coverage for those omitted modules.

## Confirmed source evidence

### 1. Page loading order

In `chat.html`, the deferred script list includes the following relevant order:

1. `mim/engine/00-core.js`
2. Text, seed, profile, lexicon, graph, store, calibration, retrieval, language, intent, links
3. `mim/engine/37-thinker.js`
4. Manners, text pipeline, learning, composition, self-study, sources, web candidates, coin, Thai data, skills
5. `mim/engine/50-chat.js`
6. `55-spell.js`, `57-primary.js`
7. `mim/data/flybrain-neuropil.js`
8. `59-brain-stats.js`
9. `60-brain-policy.js`
10. `61-spiking.js`
11. `58-feedback-log.js`
12. `56-nextword.js`, `58-suggest.js`
13. MiM UI/data/model-inference scripts and `mim/mim.js`

Because these are classic scripts marked `defer`, their document order is the declared execution order after parsing. Runtime execution still needs to be verified in the shipped WebView.

### 2. Thinker ↔ Spiking connection

In `mim/engine/37-thinker.js`, when there are multiple alternative choices and `NINO.Spiking` is present, the thinker calls:

```js
NINO.Spiking.rerank(
  NINO.Spiking.tokensOf(input),
  choices.map(c => c.entry.q)
)
```

It then sorts the candidate choices using the returned order. This is a confirmed source-level call site for Spiking reranking. It is conditional on multiple choices and the API being present.

The follow-up audit confirms source-level calls to `NINO.Spiking.present`, `bind`, and conditional `feedback` from `50-chat.js`; this still does not prove runtime execution or learning quality.

### 3. FlyBrain data and policy modules

- `mim/data/flybrain-neuropil.js` declares 78 neuropil records with `id`, `pre`, and `post` values.
- `mim/engine/59-brain-stats.js` exports `NINO.BrainStats.compute`.
- `mim/engine/60-brain-policy.js` exports `NINO.Brain` with `decide`, `onFeedback`, `state`, `oracleReply`, `statsReply`, `priors`, and `weights`.
- The policy source reads FlyBrain records, stores its own learned state, and uses the statistics module for stats replies.
- `53-skills.js` calls `NINO.Brain.oracleReply` and `statsReply` for matching informational questions.
- `50-chat.js` calls `NINO.Brain.onFeedback` from explicit answer feedback.
- However, no ordinary chat call to `NINO.Brain.decide` was found in the inspected path. Since `onFeedback` only updates a previously stored `last` decision for the same question, the current path may call it without a preceding decision. This is a confirmed integration gap to test, not a claim that all possible callers are absent.

The 78 records are source data. Their presence alone does not establish that the policy improves general reasoning or reproduces a complete biological fly connectome.

### 4. Feedback log

`mim/engine/58-feedback-log.js` exports `NINO.FeedbackLog.record/list/stats/exportData`. Its header explicitly says it is not yet connected to the question-answering path and does not alter existing MiM behavior. Integration callers have not been confirmed.

### 5. Test harness coverage

`mim/tests/engine-tests.js` loads `CORE_FILES` in a VM sandbox. Its list includes `00-core.js`, retrieval, language, thinker, skills, and chat, but omits the FlyBrain data and the newer FlyBrain/spelling/suggestion/next-word modules listed above. Existing tests validate the older core graph/chat path, not the full multi-brain integration.

## Preliminary audit matrix

| Component | Source status | Runtime / integration status |
|---|---|---|
| Core graph, store, retrieval, thinker, chat | Present and included in core test loader | Core tests exercise this path; packaged WebView still needs verification |
| Spiking reranking | Present; conditional call from Thinker confirmed | Runtime execution and effect on answer quality unmeasured |
| FlyBrain neuropil data | 78 records present and script included in chat page | Data availability in packaged runtime not device-verified |
| BrainStats | Present and script included | Used by Brain policy source; runtime behavior not device-verified |
| Brain policy | Present and script included | Ordinary chat call sites not yet confirmed |
| FeedbackLog | Present and script included | Header says not connected to answer path; callers not confirmed |
| Spell / next-word / suggestions | Present and scripts included | Omitted from core test loader; runtime path needs separate audit |
| Full brain integration | Not established | Unknown; needs integration tests and device verification |

## Next audit actions

1. Inspect the actual message and feedback event paths in `50-chat.js`, `57-primary.js`, `mim.js`, and the UI handlers.
2. Trace every call site for `NINO.Brain`, `NINO.Spiking`, and `NINO.FeedbackLog` using direct source inspection; GitHub code-search results may be incomplete and a zero-result search is not proof of no caller.
3. Inspect the Android asset/build pipeline to verify `chat.html` and all referenced scripts are packaged.
4. Run the existing Node test suite and add isolated tests for each omitted module before writing adapters.
5. Add integration tests for multiple-choice reranking, feedback learning, policy decisions, storage isolation, missing-module behavior, and Thai text suggestions.
6. Verify offline/network boundaries in actual request paths.
7. Only after source and test evidence is complete, propose the smallest adapter/interface changes.

## Scope and safety

- No runtime source code was changed in this checkpoint.
- No MiM personal knowledge or localStorage data was accessed or modified.
- No claim is made that all modules work on the Android device.
- No performance claim is made.


## Checkpoint 2 — message path, specialist reachability, and APK web packaging

**Audit date:** 2026-12-19  
**Scope:** Additional read-only inspection of the current `main` sources and the existing architecture branch. No runtime/device test was performed in this checkpoint.

### 6. Actual MiM message and feedback path

- `50-chat.js` registers `chat.in` → `handle`, `chat.stream` → `handleLive`, and `chat.feedback` → `feedback`.
- In the normal enabled MiM answer flow, it normalizes/fixes the question, calls `NINO.Spiking.present(...)` when available, runs `thinker.think(...)`, stores the selected entry, then binds Spiking to the selected question.
- `37-thinker.js` conditionally calls `NINO.Spiking.rerank(...)` when more than one candidate exists. These are two distinct Spiking roles: question observation/binding in ChatNode and candidate reranking in Thinker.
- On explicit user feedback, `50-chat.js` rewards the MiM thinker, calls `NINO.Brain.onFeedback(q, ok)` when Brain exists, and calls `NINO.Spiking.feedback(entry.q, ok)` only if Spiking is bound to that same entry. It then saves the MiM store.
- The Brain feedback call is not yet proven to update policy state: `60-brain-policy.js` only updates when its stored `last` decision matches the question. The inspected ordinary answer path does not call `NINO.Brain.decide` before returning an answer. This is a likely dead-end feedback edge and must be covered by a regression test before we claim policy learning is integrated.
- The UI route is now source-confirmed: `mim.js` creates the Bus and ChatNode, renders feedback buttons when `chat.out.entryQ` is present, and each button emits `chat.feedback` with the same question and a boolean verdict. `50-chat.js` listens for that event. A browser test is still needed to prove the runtime state changes and persistence.

### 7. Keyboard / Thai primary specialist reachability

- `57-primary.js` exports `NINO.Primary.answer`, using the verified Thai primary data table.
- `53-skills.js` directly calls `NINO.Primary.answer(c)` in its ordered skill matcher. Therefore this specialist is not merely loaded; a source-level call path is confirmed.
- `53-skills.js` also runs its deterministic arithmetic matcher before the general text normalization path. This is a currently integrated Math-like specialist, although supported syntax and edge cases still need tests.
- The same Skills matcher calls `NINO.Brain.oracleReply` and `statsReply` only for explicit informational patterns. It does not call `NINO.Brain.decide` as part of ordinary chat routing.
- The primary data file documents that some vowel sound descriptions have not yet been checked against an authoritative phonetic table. Treat those fields as provisional descriptions, not fully validated phonetic notation.

### 8. FeedbackLog remains disconnected

- `58-feedback-log.js` explicitly documents that it is not connected to the answer path.
- Direct source inspection of `50-chat.js`, the Skills matcher, and the MiM UI event path did not reveal a caller of `NINO.FeedbackLog.record`. GitHub code search also returned no matches, but its index may be incomplete.
- Classification remains: **present + loaded; caller not confirmed; not integrated into answer feedback**. Do not wire it in blindly: first define whether it is an audit/event ledger, a separate learning signal, or both, and ensure it cannot double-count the existing thinker/Spiking feedback.

### 9. Bubble output is presentation animation, not model-token streaming

- `50-chat.js` emits live thinking steps and draft-related events while processing.
- `mim.js` renders the final `chat.out` answer into the bubble. Its `streamInto` helper segments the already complete final string into grapheme clusters and animates their visibility.
- Therefore the final answer bubble's type-on effect is **display animation of a complete answer**, not proof that the answer generator streams newly generated token chunks into the bubble.
- Thai grapheme-aware segmentation is already used for that display effect via `Intl.Segmenter('th', { granularity: 'grapheme' })` when supported, with a code-point fallback. That is useful UI behavior, but it is not a substitute for a future explicit streaming event protocol with request IDs, ordered chunks, cancellation, and completion/error events.

### 10. Android APK web asset pipeline

- `MainActivity.kt` serves `/app/...` through `LiveBundleHandler`; the handler first checks the active on-disk bundle and then falls back to built-in APK assets under `assets/web`.
- `MainActivity.startUrl()` opens `/app/chat.html` for the chat entry path.
- The Android app module uses the standard `android/app/src/main/assets` location. The repository does not keep the entire current root web app at that directory in the source tree; it is assembled during CI.
- `.github/workflows/android.yml` runs `tools/ci/prepare-web.sh`, then copies the prepared web tree to `android/app/src/main/assets/web` before Gradle assembles the APK.
- `tools/ci/prepare-web.sh` copies the repository web files (excluding Android/build/tool directories), verifies that `index.html` and `chat.html` exist, runs web preparation/static checks, and writes build metadata. This establishes the declared build pipeline for packaging the web UI; it does not prove a particular published APK contains the expected files unless that APK artifact is inspected.

### Updated audit matrix

| Component | Source presence | Reachability evidence | Remaining proof |
|---|---|---|---|
| MiM ChatNode | Present + loaded | `chat.in`, `chat.stream`, `chat.feedback` listeners in `50-chat.js` | End-to-end browser/WebView test |
| Spiking observation/binding | Present + loaded | `present` and `bind` calls in normal chat path | Runtime and persistence tests |
| Spiking reranking | Present + loaded | Thinker calls `rerank` for multiple choices | Controlled ranking tests and baseline comparison |
| Spiking feedback | Present + loaded | Explicit feedback calls `feedback` when bound question matches | Verify correct binding, persistence, no cross-question leakage |
| Thai Primary | Present + loaded | Skills matcher calls `Primary.answer` | Thai coverage, normalization, missing-data tests |
| Math-like Skills | Present + loaded | Skills matcher invokes arithmetic handler before normalization | Syntax/precision/overflow tests |
| Brain Policy informational APIs | Present + loaded | Skills calls Oracle/statistics replies | Runtime tests and output correctness |
| Brain Policy decision learning | Present + loaded | Feedback call exists; preceding decision in ordinary chat not established | Fix/define routing and add same-question feedback test |
| FeedbackLog | Present + loaded | No caller confirmed; module header says disconnected | Define role and add explicit integration tests |
| Final bubble rendering | Present + loaded | Complete answer passed to bubble; grapheme animation | Distinguish UI animation from true generation streaming |
| APK web asset packaging | Build pipeline confirmed in source | CI prepare/copy step + LiveBundleHandler fallback | Inspect built APK contents and run on device |

## Revised next actions

1. Add focused tests for the real ChatNode → Thinker → Spiking → feedback sequence, including wrong-question feedback and persistence isolation.
2. Decide whether Brain Policy is meant to participate in normal answer routing. If yes, define the exact point where `decide` is relevant and what its output changes; do not call it merely to make a dashboard look active.
3. Decide the purpose of FeedbackLog and prevent duplicate feedback accounting.
4. Add tests for `Primary.answer` and arithmetic Skills, including Thai normalization, malformed input, boundaries, and uncertain/missing table entries.
5. Inspect the actual UI feedback-button handler and run a browser integration test that clicks it and verifies the bus event and state change.
6. Inspect a produced APK's ZIP entries for `assets/web/chat.html` and all referenced MiM scripts; then perform WebView smoke tests. Source pipeline alone is not artifact verification.
7. Specify the real streaming contract separately from the existing grapheme type-on animation.
8. Keep implementation changes minimal until these tests identify the exact missing links.


## Checkpoint 3 — UI feedback event route

**Audit date:** 2026-12-19  
**Scope:** Read-only source trace from MiM bootstrap to answer feedback controls.

- `mim.js` creates `NINO.Bus`, `NINO.Graph`, `KnowledgeStore`, `RetrievalNode`, `LanguageNode`, `ThinkNode`, and `ChatNode` in its `boot()` function.
- The `chat.out` listener adds feedback controls only when the returned message includes `entryQ`.
- `feedbackButtons(q)` emits `chat.feedback` with `{ q, ok }`; both controls are disabled after the click.
- `50-chat.js` registers a listener for `chat.feedback` and forwards the payload to `ChatNode.feedback`.
- Therefore the click → bus event → ChatNode listener route is **confirmed at source level**. What remains unproven is browser execution, whether all expected buttons appear for the intended answer types, and whether the resulting learning state persists correctly after reload.

### Revised feedback classification

| Feedback target | Source-level route | Current confidence |
|---|---|---|
| MiM KnowledgeStore / Thinker reward | UI button → Bus → ChatNode.feedback → thinker.reward → store.save | Connected in source; needs interaction/persistence tests |
| Spiking | Same ChatNode feedback method; only if bound question matches | Connected conditionally; needs same-question and cross-question tests |
| Brain Policy | ChatNode.feedback calls onFeedback, but ordinary answer path does not establish a matching decision first | Call exists; effective learning likely disconnected pending decision-path design |
| FeedbackLog | No record call in inspected path; module self-documents as disconnected | Not integrated |

No code behavior was changed in this checkpoint.

## Checkpoint 4 — regression-test coverage and integration hazards

**Audit date:** 2026-12-19  
**Scope:** Read-only inspection of mim/tests/engine-tests.js and the exact specialist implementations on main. Tests were not executed in this checkpoint.

### 11. Core test harness coverage gap

- mim/tests/engine-tests.js loads a curated CORE_FILES array into a VM sandbox. It includes 53-skills.js and 50-chat.js, but it does not load 57-primary.js, mim/data/thai-primary.js, mim/data/flybrain-neuropil.js, 59-brain-stats.js, 60-brain-policy.js, 61-spiking.js, or 58-feedback-log.js.
- The existing test file has no direct test cases referencing NINO.Skills, arithmetic parsing, NINO.Primary, Spiking, Brain Policy, or FeedbackLog. It therefore cannot establish correctness for those specialists even though Skills itself is loaded.
- The test file header gives the intended command as node tests/run-tests.js, but a repository-root package.json and mim/tests/run-tests.js were not found at the inspected paths. Do not assume the command is runnable until the actual workflow/script path is located.

### 12. Spiking feedback lifecycle risk

- Spiking.present overwrites a single global lastTokens set on every observation; bind separately stores a single lastAnswer.
- ChatNode.feedback checks that boundTo() === entry.q before calling Spiking.feedback, which reduces cross-question leakage for the normal most-recent answer.
- However, the state is a single latest-turn slot, not a per-turn record. Feedback for an older still-visible bubble is ignored after a newer answer is bound. This behavior should be explicit in UI/product expectations and tested. If users are meant to rate older bubbles, replace the single slot with request/turn-scoped observations rather than weakening the guard.
- Spiking.feedback itself receives only an answer key and reads whichever lastTokens happen to be stored. The caller currently supplies the binding guard; a safer future interface would pass and validate a turn identifier or immutable observation handle at the module boundary.

### 13. Brain Policy is loaded but not used as a normal answer router

- The 60-brain-policy.js header describes a decision for the related versus alt branch when there is no exact answer but there are related candidates.
- The inspected ordinary ChatNode answer path does not invoke NINO.Brain.decide. It only calls onFeedback after the user rates a known answer.
- onFeedback returns false unless decide previously stored a last record whose question matches. Therefore the current ordinary feedback call does not demonstrate policy learning and is likely a no-op for normal answers.
- Do not add a call to decide to every question. The intended decision point is specifically the branch where Thinker has related alternatives but no exact answer. Inspect that result shape and behavior first, then wire the policy only there if it safely maps to the documented related / alt choice.

### 14. Primary and arithmetic specialist validation needs

- 57-primary.js is a strict table lookup for consonants, vowels, and tone marks. It returns null when the question format or key is not in the data table, which is the correct fail-closed behavior for a specialist.
- 53-skills.js evaluates arithmetic before text normalization, because normalization removes mathematical symbols. The parser supports basic two-operand arithmetic and explicitly rejects division by zero.
- Neither Primary nor arithmetic has dedicated assertions in the current engine test file. The Thai primary data file itself marks some vowel sound descriptions as not yet verified against an authoritative phonetic table; those descriptions must remain provisional until independently checked.
- Numeric edge cases still need a defined policy: very large values, floating-point precision, non-finite results, and unsupported expressions should not silently produce misleading answers.

### Updated priority order

1. P0 — test harness: locate the canonical CI test command and add all specialist scripts/data to an isolated integration-test fixture in the correct load order.
2. P0 — Brain Policy: verify the Thinker result shape for exact / fuzzy / related / fallback cases; add a test proving decide only runs on the intended related-alternatives branch and onFeedback updates only the matching decision.
3. P0 — Spiking turn safety: test latest-turn feedback, stale-bubble feedback, same-question repeated turns, and persistence after reload. Consider turn IDs before enabling feedback on historical bubbles.
4. P1 — Primary / Math: add deterministic table-lookup and arithmetic tests, including Thai normalization, unknown entries, zero division, overflow and precision.
5. P1 — FeedbackLog: only integrate after defining whether it records the same yes/no feedback independently of learning, and whether it records kept only after an explicit timeout or action. Avoid inferred kept events.
6. P1 — APK proof: inspect the generated APK artifact and WebView runtime; source packaging steps alone are insufficient.


## Correction to Checkpoint 4 — dedicated specialist tests exist, but CI does not run them

A broader directory listing found dedicated tests that were not visible from the core test harness. The earlier statement that there are no specialist test cases was too broad. Corrected classification:

- Dedicated test files exist: mim/tests/brain-policy-test.js, feedback-log-test.js, feedback-test.js, feedback-ui-test.js, flybrain-stats-test.js, primary-test.js, skills-test.js, and spiking-test.js.
- These tests are separate from mim/tests/engine-tests.js. The core harness still omits the specialist files from CORE_FILES and does not directly exercise them.
- brain-policy-test.js proves the policy module's isolated decide → matching onFeedback learning and persistence behavior. It does not prove ChatNode invokes decide before ordinary answer feedback.
- spiking-test.js covers deterministic ranking, learning, persistence, and bind()/boundTo() independently. It does not prove a full ChatNode answer → UI feedback → Spiking feedback cycle, stale-bubble behavior, or request-scoped isolation.
- primary-test.js covers the Thai table lookup and unknown-entry behavior. skills-test.js covers arithmetic and several rule-based skills, including division by zero and chat enable/disable behavior.
- feedback-log-test.js covers the log module's isolated storage behavior. It does not make the module integrated with the actual answer feedback route.
- feedback-test.js and feedback-ui-test.js cover the MiM feedback path at engine and browser layers. They do not assert Spiking or Brain Policy learning side effects.
- The inspected android.yml workflow's “MiM engine and Nadia tests” step runs engine-tests.js, nadia-test.js, learn-test.js, and eval-retrieval.js --gate. It does **not** run the dedicated specialist tests listed above. Therefore the tests exist, but the current CI gate does not automatically protect these modules from regressions.
- The android-sim workflow builds and runs the app on an emulator for selected web/Android changes, but its path filter and runtime checks do not replace specialist JS unit tests.

### Corrected priority

1. Add the existing dedicated specialist test files to the main CI test step, after checking each test's runtime assumptions and ensuring no hidden network dependency.
2. Extend integration tests, rather than duplicating isolated unit tests, for ChatNode → Brain Policy and ChatNode/UI → Spiking feedback.
3. Add turn-scoped feedback tests for old answer bubbles; preserve the current guard until a safe per-turn contract exists.
4. Keep FeedbackLog isolated until a product-level event definition is agreed; its unit test suite is already present.
5. Keep APK and physical-device verification separate from JavaScript unit-test claims.


## Checkpoint 5 — specialist test suite added to CI

**Audit date:** 2026-12-19  
**Change:** The main Android workflow's existing offline MiM test step now has a separate specialist-test step that invokes the seven Node-only test files:

- brain-policy-test.js
- feedback-log-test.js
- feedback-test.js
- flybrain-stats-test.js
- primary-test.js
- skills-test.js
- spiking-test.js

The browser-based feedback-ui-test.js was deliberately not added to this workflow because the inspected check job does not install Playwright or Chromium. It remains a separate browser integration test and should only be wired into a job that explicitly provisions the required browser runtime.

The change only adds test invocations; it does not modify runtime app code or user data. The tests have **not** been executed locally in this session. The CI result for the exact PR head is the acceptance evidence still required. If any test fails, diagnose the failure rather than weakening or skipping the assertion.

### Next steps

1. Inspect CI results for the exact PR head and address real failures.
2. Add browser feedback UI coverage to an existing browser-capable job only after confirming its Playwright/Chromium setup and offline routing.
3. Build integration coverage for ChatNode + Brain Policy and ChatNode + Spiking; isolated unit tests do not prove those cross-module paths.
4. Keep Brain Router design behind these verified contracts; do not change live routing yet.


## Checkpoint 6 — CI trigger correction and PR-level test wiring

The first attempt to add specialist tests to android.yml was not sufficient for PR validation: inspection of that workflow showed it is configured for push to main/master and manual dispatch, not pull_request. Its path-ignore rules also exclude workflow-file-only pushes. That change has been reverted so the Android build workflow remains scoped to its original purpose.

The tests are now wired into the existing `house-notify.yml`, which already runs on pull_request opened/synchronize/reopened:

- The standard Node job runs the seven offline specialist suites: Brain Policy, FeedbackLog, Feedback, FlyBrain stats, Thai Primary, Skills, and Spiking.
- The Playwright/Chromium browser job runs `mim/tests/feedback-ui-test.js` after installing the browser runtime.
- The browser harness routes all external URLs to abort, so the feedback UI test is intended to remain local/offline.
- No app runtime source code or personal MiM data was changed.

**Acceptance status:** The workflow edits are committed to the PR branch. They are not yet proven passing until the House Notify run for the exact latest head completes. A pending or failed House Notify job must not be described as a passed test suite.


## Checkpoint 7 — specialist CI pass; static-gate metadata repair

**Date:** 2026-12-19  
**PR head tested:** `5d3493c1cba0e4063d2b8f0b7ebea31bff1c1658`

### Verified CI results

- The `house` job completed successfully.
- Its `MiM specialist unit and integration tests (offline)` step completed successfully. All seven invoked suites passed: Brain Policy, FeedbackLog, Feedback, FlyBrain stats, Thai Primary, Skills, and Spiking.
- The browser job installed Playwright and Chromium successfully, but stopped at `node tools/check.js` before reaching the Web unit or MiM feedback UI tests.
- The static-gate failure was specific and actionable: `docs/MULTI_BRAIN_ARCHITECTURE.md` and `docs/MULTI_BRAIN_AUDIT.md` lacked entries in `tools/file-roles.json`. The gate reported one problem across 1,163 checks.
- No specialist test was skipped or weakened. Browser feedback coverage remains pending because the static gate correctly blocks later browser steps.

### Repair committed

Added concise file-role entries for both architecture/audit documents in `tools/file-roles.json`. This is metadata/documentation registration only; no runtime behavior or MiM personal data changed.

### Next acceptance gate

Wait for the new CI run on the exact latest PR head. Confirm:
1. Static Gate passes.
2. Web unit tests pass.
3. MiM feedback UI browser integration passes.
4. Existing provider, vault, terminal, and GitHub read-only browser checks still pass.
5. Specialist test job remains green on the same exact head.

Do not merge while any required job is pending or failing. This checkpoint does not claim the browser integration has passed.


## Checkpoint 8 — browser workflow failure analysis and Brain Policy path correction

**Date:** 2026-12-19  
**PR head observed:** `a1c9ee41f71a51400e97ef64dfe9c8ae582fa4ae`

### Browser workflow findings

- The repaired file-role metadata allowed the Static Gate to pass: **1,164 checks, all clear**.
- The Web unit test then failed one assertion: its baseline strict-gate fixture expected generated manifests to be current, but `home.json` and `ai/manifest.json` in the checked-out branch were stale. The failure was not caused by the new specialist tests.
- To make the browser job's strict fixture deterministic, the workflow now runs the repository's canonical `python3 tools/make-manifests.py` before the Static Gate and Web unit tests. This refreshes generated manifests in the ephemeral CI checkout; it does not silently commit generated files or alter the user's installed app.
- The next exact-head CI run must confirm that this resolves the Web unit test without masking any other test failures. The MiM feedback browser test has not yet been reached on the failed run.

### Correction: Brain Policy is conditionally called from Thinker

A fresh direct comparison of `mim/engine/37-thinker.js` on `main` and this branch found an existing call that earlier notes had overlooked:

- Thinker computes `altOpts` when a related knowledge entry exists, no hard match exists, and `NINO.Brain` is available.
- When there is at least one actual alternative, it calls `NINO.Brain.decide(input)` to choose between returning the related answer or offering alternative routes.
- This call is conditional; Brain Policy is not a universal router for every chat request.

The remaining integration gap is the feedback route:

- `ChatNode` only sets `entryQ` for `answer` or `composed` results.
- The UI creates feedback buttons only when `entryQ` exists.
- The `related` result that records a Brain Policy decision therefore does not expose a feedback control.
- The `alt` branch returns a `fallback` with alternatives and likewise does not expose a policy-decision feedback control.
- The current generic feedback handler calls `Brain.onFeedback(q, ok)` with the knowledge-entry question. Brain Policy expects the original decision question. These identifiers can differ, so the policy feedback may be ignored even when a feedback event is raised.

**Conclusion:** Thinker → Brain Policy decision routing is source-confirmed for the related/alt fork. User-visible feedback → the matching Brain Policy decision is not yet integrated. Do not claim policy learning from ordinary user ratings until the event carries a turn-scoped decision identifier and a matching regression test proves it.

### Next safe work

1. Verify the manifest-refresh workflow change on the exact latest PR head.
2. Run the MiM feedback UI browser test and all remaining browser suites.
3. Design a turn-scoped feedback payload that distinguishes the knowledge entry being rated from the original policy decision question. Preserve stale-bubble protection and prevent one rating from updating a newer decision.
4. Add tests for both `related` and `alt` outcomes before changing the live feedback UI.
## Checkpoint 9 — turn-scoped Brain Policy feedback integration

**Date:** 2026-12-19  
**Scope:** First runtime integration for the already-audited Thinker → Brain Policy related/alternative fork.

### Problem being addressed

The Thinker could make a Brain Policy decision, but the UI feedback event carried only the knowledge-entry question. That key is not necessarily the original policy decision question, and Brain Policy previously retained only one global latest decision. Repeated questions and delayed feedback from an older bubble could therefore fail to train the intended decision or be confused with a newer turn.

### Changes made

- `60-brain-policy.js` now provides `decideWithContext(question)`, returning the existing action plus a unique, persisted `decisionId`. The existing `decide(question)` string-returning API remains for compatibility.
- Brain Policy stores a bounded list of pending decision records and exposes `onDecisionFeedback(decisionId, ok)`. A rating consumes only the matching record; duplicate or unknown IDs are rejected. Rating an older decision does not clear or overwrite a newer `last` decision.
- `37-thinker.js` carries the decision ID through both outcomes of the related/alternative fork: `related` and the `fallback` that presents alternative routes. It uses the new API when available and retains a compatibility path for older Brain Policy implementations.
- `50-chat.js` carries the policy decision ID to `chat.out` and accepts it on `chat.feedback`. It keeps the knowledge-entry key (`q` / `entryQ`) separate. When both are present, the rating can update the shown knowledge entry and the exact policy decision; policy-only feedback works for alternative-route bubbles.
- `mim.js` renders feedback controls when either target exists and sends both fields independently. Existing knowledge-only feedback remains supported.

### Regression coverage added

- Brain Policy tests cover distinct IDs for repeated identical questions, independent feedback to an older pending decision, one-time consumption, preservation of a newer latest decision, and persistence across reload.
- Chat feedback tests cover entry + policy targets together, policy-only feedback, exact ID forwarding through the event bus, and avoidance of the legacy latest-question policy path when a decision ID is supplied.
- Existing specialist and browser feedback tests remain in the PR workflow.

### Boundaries and remaining verification

- Brain Policy pending records remain local in its existing localStorage key; no network or online-provider path was added.
- The existing Spiking guard remains unchanged: Spiking feedback is still accepted only when its latest bound knowledge entry matches.
- The UI currently has one verdict pair; a verdict on a related answer may update both its displayed knowledge entry and its originating policy decision, while an alternative-route bubble updates the policy decision only. These are separate identifiers and separate code paths, not one overloaded question string.
- The bounded pending list retains the newest 50 unrated decisions. Feedback for an evicted/unknown ID is rejected by the engine. UI success-state behavior for that rare stale case should be reviewed separately if product expectations require visible failure acknowledgement.
- No Android APK build, emulator test, or physical-device benchmark is claimed by this checkpoint. The new code awaits exact-head CI.

## Checkpoint 10 — actual MiM script loading and adapter-first interface

**Date:** 2026-12-19  
**Scope:** Recheck the shipped chat page's script sequence and refine the common Brain Interface from observed source structure.

### Confirmed source findings

- `index.html` is the lobby page. It does not load MiM engine modules. The actual chat runtime is `chat.html`.
- `chat.html` references all 33 files in `mim/engine/*.js) as ordered classic scripts, then loads `mim/mim.js`, followed by `app.js`.
- The primary MiM graph created in `mim/mim.js` has four nodes: Retrieval, Language, Thinker, and Chat.
- `00-core.js` provides Bus, Node, and Graph. Graph describes declared topic inputs/outputs, but it is not yet a capability registry and does not impose a common versioned `run(request)` interface.
- Specialist capabilities such as Brain Policy, Spiking, Thai Primary, Skills, Spell, NextWord, Suggest, BrainStats, and FeedbackLog are exported as global `NINO.*` APIs. Some are called directly by Thinker, ChatNode, or Skills rather than being graph nodes.
- The Service Worker extracts local script paths from both `index.html` and `chat.html` to build its cache list. Cache errors are caught and skipped; a script reference alone is not proof of successful on-device caching.
- `mim/mim.js` lazy-loads five model-weight assets on first MiM open. These are distinct from the initial engine script sequence.

### New regression test

Added `mim/tests/loader-order-test.js` and included it in the PR's House workflow. It verifies:
1. Every `mim/engine/*.js` file is referenced exactly once in `chat.html`.
2. Every local script path in `chat.html` exists in the repository.
3. Critical dependencies load in the required order (core, text/store/retrieval/thinker, language, BrainStats/Brain Policy/Spiking, then MiM UI and app).
4. Lazy model-weight assets exist.
5. The Service Worker retains the script-source discovery mechanism.

This test validates repository references and declared order only. It does not execute the scripts in an Android WebView, prove every module's runtime behavior, or prove every service-worker cache request succeeds on a device.

### Architecture decision

The existing graph should remain intact as the legacy conversation pipeline. The new Brain Registry should be additive and adapter-first:
- keep stable legacy APIs unchanged;
- add a descriptor with id, version, kind, capabilities, privacy classification, availability check, and run method;
- pass a bounded request envelope and explicit context references, not the entire MiM store or unrestricted globals;
- default every request to local-only;
- require explicit user approval for any online-capable adapter;
- support abstain, unavailable, cancelled, and error results without guessing;
- emit structured events with requestId and monotonic sequence for progress/streaming.

No global registry or runtime adapter implementation has been added yet. The next step is to implement and test the smallest registry contract in isolation, then wrap one deterministic specialist first. Do not wire all brains at once.

### Verification boundary

- The new loader test has been added to CI but awaits the exact latest PR-head result.
- No Android APK build, WebView runtime test, emulator run, or physical-device benchmark is claimed by this checkpoint.
- PR #189 remains open and unmerged pending exact-head CI and review.

## Checkpoint 11 — first Brain Registry implementation

**Date:** 2026-12-19  
**Scope:** Add the smallest registry core without changing legacy specialist behavior.

### Runtime changes

- Added `mim/engine/02-brain-registry.js`, loaded after `00-core.js` and before text/specialist modules on `chat.html`.
- Registry descriptor requires a valid ID, version, kind, capability list, privacy classification, availability function, and run function.
- Duplicate IDs and malformed descriptors are rejected.
- Public `get()` and `list()` expose metadata only; implementation functions remain private inside the registry.
- `invoke()` validates request envelopes and capability membership, checks availability, applies a 30-second default deadline (maximum 120 seconds), supports cooperative cancellation, and returns structured status/result/error envelopes.
- Online-capable descriptors are blocked unless the request explicitly declares `user-opted-online` and carries a consent record scoped to that exact brain ID with a timestamp.
- Registry event callbacks carry requestId, brainId, and monotonically increasing sequence numbers. UI callback exceptions do not break the brain result.
- The registry does not expose the MiM KnowledgeStore and does not replace `NINO.Graph`.

### Compatibility boundary

No existing specialist module is auto-registered yet. `NINO.Brain` remains the legacy Brain Policy API. The new `NINO.BrainRegistry` is a separate catalog/invocation boundary. This intentionally avoids changing Thinker, ChatNode, or stored personal knowledge until each adapter has dedicated parity tests.

### Tests added

- `mim/tests/brain-registry-test.js`: registration validation, duplicate rejection, metadata-only public views, capability filtering, explicit online consent, unavailable state, success envelopes, ordered events, cancellation, timeout, thrown errors, malformed outputs, and listener-failure isolation.
- `mim/tests/loader-order-test.js`: now also verifies the registry is loaded immediately after core and before specialist modules.
- House workflow runs both new tests offline.

### Personal-data and online boundary observed

- MiM knowledge storage uses existing keys `nino_local_ai_kb_v1`, `nino_local_ai_set_v1`, and `nino_local_ai_mind_v1`.
- Brain Policy, Spiking, and FeedbackLog use separate keys: `nino_mim_brain_v1`, `nino_mim_spiking_v1`, and `nino_mim_feedback_v1).
- Nadia's opt-in state is stored separately at `nino_mim_nadia_v1`. Enabling it requires a confirmation dialog that explicitly warns the question and related knowledge will be sent to the app-configured API. Nadia attaches up to six nearby knowledge entries (bounded to 3,000 characters) only on that enabled path. API output is marked unconfirmed until the user explicitly saves it.
- If the online path is unavailable, the caller returns to offline MiM; the new registry has no provider fallback.

### Verification status

- The prior exact-head run `50495797594` passed both House and Browser jobs, including Loader Test, specialist tests, Static Gate, Web Unit Tests, MiM Feedback UI, provider/vault tests, and Terminal Agent browser tests.
- The Brain Registry runtime/test additions in this checkpoint are newer than that green run and therefore await a fresh exact-head CI result.
- No Android APK build, Android WebView runtime test, emulator run, or physical-device benchmark is claimed.

## Checkpoint 12 — first adapter registration and CI/emulator verification

**Date:** 2026-12-19  
**Scope:** Reconcile the audit with the first explicit compatibility adapter and the completed CI run for PR #189.

### Runtime registration update

- `mim/engine/63-adapters.js` explicitly registers `thai.primary` with `NINO.BrainRegistry` after the legacy Thai Primary module and the Registry are loaded.
- The Registry itself still does not auto-discover or auto-register legacy modules. Registration is performed by this separate adapter script.
- The adapter declares `local-only`, exposes only `thai.primary.answer`, normalizes the supplied text, and calls the existing `NINO.Primary.answer` API.
- A supported answer returns structured evidence pointing to `mim/data/thai-primary.js`; an unsupported question returns `abstain`.
- The adapter does not read MiM personal knowledge, invoke an online provider, or alter the existing ordinary chat route. It is callable through the Registry but is not yet part of normal chat routing.
- The chat-page loader-order test confirms that the Registry loads after core, and the adapter loads after Thai Primary and before `mim/mim.js`.

### Exact-head verification

PR #189 remained open and unmerged at head `52f030fb5cab088bff98e60d310820cc77657c9b` when checked.

- House workflow run `50496500225`: **success**.
- Browser integration job `155810686383`: **success**, including Static Gate, Web Unit Tests, MiM Feedback UI, provider/vault tests, Terminal Agent safety checks, and GitHub read-only integration.
- Android Sim workflow run `50496500224`, job `155810308698`: **success**. APK assembly, release-path checks, emulator execution on API 34 / x86_64, and result/screenshot collection all completed successfully.

These results verify the workflow's emulator smoke-test path. They do not establish that every brain is exercised in the emulator, do not replace a physical-device test, and do not provide a throughput benchmark.

### Next verification step

- Extend the real-browser MiM feedback test to assert that the chat runtime exposes the Registry and the `thai.primary` descriptor after MiM opens.
- Keep adapter invocation contract tests as the deterministic test for supported-answer and abstain behavior.
- Continue one specialist adapter at a time. Do not connect Registry invocation to normal chat routing until the integration contract, parity tests, and user-visible behavior are reviewed.
- Update the architecture record so it no longer says there are no registered adapters.


## Checkpoint 13 — Registry invocation browser proof and exact-head CI

**Date:** 2026-12-19  
**PR head tested:** `73a58a3b95e95f9f6fa4e9245c30bbb766b9d395`

### Browser integration extension

The real-browser MiM feedback UI test now invokes the registered `thai.primary` adapter through the public `NINO.BrainRegistry.invoke()` API after the chat runtime opens:

- Known question `ก คืออะไร` returns `status: ok`, a Primary result, answer text, and evidence source `mim/data/thai-primary.js`.
- Unsupported question `คำถามที่ไม่มีในตารางแน่นอน` returns `status: abstain` with a null value.
- The existing test also verifies the single adapter's metadata and `local-only` privacy declaration, alongside the feedback UI path.

This proves the adapter's public invocation contract in the browser harness. It does not prove normal chat routing uses the Registry; that integration remains intentionally deferred.

### Exact-head CI results

All three required jobs completed successfully on the exact head above:

- Browser job `155815239388`, run `50498137381`: **success**. Static Gate, Web unit tests, MiM feedback UI + Registry invocation, provider/vault checks, Terminal Agent shell safety, and GitHub read-only integration all completed.
- House job `155815238948`, run `50498137381`: **success**. House rules, Brain Registry contract tests, legacy adapter tests, loader-order test, and MiM specialist unit/integration suites all completed.
- Android Sim job `155815239798`, run `50498137555`: **success**. Web asset preparation, Native Vault host policy, APK assembly, release-path checks, Android Emulator API 34 / x86_64 execution, and result/screenshot collection all completed.

### Review and remaining boundaries

- PR #189 remained open and unmerged when checked. No submitted PR reviews were present at that check.
- These CI results establish the configured automated test and emulator smoke-test paths, not full device compatibility, every brain's runtime integration, or a physical-device performance benchmark.
- The Registry remains additive; `thai.primary` remains a callable local-only adapter and is not yet connected to ordinary chat routing.
- MiM personal knowledge remains outside the Registry request surface; no online fallback or personal-memory upload was added.
- Next work: audit the Keyboard/Thai text specialist APIs and their existing call sites, then define a separate adapter only where there is a distinct capability not already covered by `thai.primary`. Add unit and browser contract tests before considering any router integration.

## Checkpoint 14 — Keyboard specialist audit and exact-head CI completion

**Date:** 2026-12-19  
**PR head tested:** `3a6a63dc56052517de002316f4c34d75e6076d87`

### Exact-head CI results

The PR head was re-read from GitHub after the workflows completed and still matched the SHA above. All configured jobs completed successfully:

- House run `50500140574`: House job `155821462075` — **success**, including Registry contract tests, adapter tests, loader-order test, and MiM specialist suites.
- Browser integration job `155821462497`, run `50500140574` — **success**, including Static Gate, Web unit tests, MiM feedback UI, Provider endpoint/API and Vault tests, Terminal Agent shell-safety tests, and GitHub read-only integration.
- Android Sim job `155821459915`, run `50500140579` — **success**. Native Vault host-policy test, APK assembly, Release path check, artifact collection, Android Emulator API 34 / x86_64 execution, and result/screenshot collection all completed.

These are automated workflow and emulator smoke-test results. They do not establish physical-device compatibility, real-world typing quality, all-brain integration, or a tokens-per-second benchmark.

### Keyboard specialist audit findings

Inspected the existing specialist modules and their runtime wiring:

- `mim/engine/55-spell.js` exposes `NINO.Speller` and `NINO.typoFix`. The correction engine uses a lexicon, known-word and curated-pair checks, and conservative confidence/tie rules. It returns proposed changes; the chat correction path uses the base lexicon. There is no verified integration with a user's private MiM vocabulary.
- `mim/engine/56-nextword.js` exposes a CPU-only bigram model. It can train from supplied token lines, but the current suggestion setup trains from the bundled `NINO_PACK_TH` entries. Do not describe it as learning from the user's private conversations or personal MiM store.
- `mim/engine/58-suggest.js` exposes a separate UI suggestion decision API. It prioritizes high-confidence spelling suggestions after a trailing space, then a next-word suggestion; without a trailing space it tries the available character models. Its fallback availability now correctly includes the local lexicon/speller/next-word path.
- The suggestion UI is currently wired in the MiM popup. The ordinary chat typo-correction path and the popup suggestion path are distinct; neither is yet proof of a unified Keyboard Brain routed through `NINO.BrainRegistry`.
- Thai segmentation is used by the lexicon-based spell and next-word helpers, but a complete segmentation-quality audit, sentence-construction capability, and personal-vocabulary contract are still outstanding.

### Privacy and integration boundary

No personal MiM entries, private vocabulary, or conversation history were connected to the keyboard model during this audit. No new data-sharing path was introduced. Keep personal vocabulary isolated and local by default; any future learning source must be explicit, user-controlled, testable, and must not be sent to an online provider without a separate explicit opt-in.

### Review and next step

- PR #189 remains **open and unmerged** at the time of this checkpoint.
- The latest review query returned no submitted reviews and no inline review threads. Passing CI alone is not sufficient to merge.
- Next: audit Thai segmentation and the ordinary-chat `typoFix` call site end-to-end; define a narrow Keyboard adapter contract that does not read personal MiM data; add deterministic unit and browser tests for the adapter and its UI boundary. Only then consider router integration after parity and regression checks.


## Checkpoint 15 — turn-scoped Spiking feedback and emulator verification

**Date:** 2026-12-19  
**PR head tested:** `a1cf7667322a2e9d4367d5ec125c65e76a9e8367`

### Problem and correction

The prior Spiking feedback path depended on one mutable global `lastTokens` slot. `present()` replaced that slot for every new question, while `bind()` associated only the latest answer key. The ChatNode guard reduced ordinary cross-question mistakes, but repeated identical answer keys and delayed feedback from an older visible bubble could still associate feedback with the newest observation rather than the observation that produced the rated bubble.

The interface now uses a per-observation identity:

- `Spiking.present()` creates a unique `observationId` and stores the corresponding token observation in a bounded queue (newest 50).
- `Spiking.bind(answerKey, observationId)` binds the exact observation to the selected answer.
- `Spiking.feedback(answerKey, reward, observationId)` validates both identifiers and consumes that observation once. Unknown IDs, missing IDs, mismatched answer keys, and already-consumed observations are rejected.
- `50-chat.js` captures the observation ID in the current answer flow and carries it with the outgoing bubble payload. The feedback handler passes that exact ID to Spiking rather than relying on a global latest-turn binding.
- `mim/mim.js` preserves the observation ID in the rendered bubble's feedback metadata and returns it with the user's verdict.
- Legacy global compatibility fields remain, but they are no longer the source of truth for feedback learning.

### Regression coverage

- `mim/tests/spiking-test.js` covers independent training for two observations sharing the same answer key, one-time consumption, missing-ID rejection, and answer/observation mismatch rejection.
- `mim/tests/feedback-test.js` verifies that the exact observation ID is forwarded through both direct ChatNode feedback and the Bus/UI feedback route.
- House run `50504346582`, job `155834404394`: **success**. Spiking tests reported 17/17 passing; the feedback integration suite passed.
- Browser run `50504346582`, job `155834404601`: **success**, including Static Gate, Web Unit Tests (162/162), MiM Feedback UI (12/12), provider/vault checks, Terminal Agent shell safety (24/24), and GitHub read-only integration (78/78).

### Android emulator verification

- Android Sim run `50504346629`, job `155834446214`: **success**.
- APK assembly, release-path check, artifact collection, Android Emulator API 34 / x86_64 execution, and result/screenshot collection all completed successfully.
- This confirms the configured emulator workflow for this PR head. It does not establish physical-device compatibility, all-brain runtime integration, or a performance benchmark.

### Remaining boundaries

- Spiking's bounded pending-observation queue is an exact-turn feedback mechanism, not proof of improved general answer quality.
- The legacy graph and specialist routing remain unchanged; no global Brain Registry routing was introduced.
- Personal MiM knowledge remains outside the Spiking feedback payload and no online transmission path was added.
- PR #189 remains open and unmerged at this checkpoint. Passing CI does not replace formal review; do not merge until required checks pass on the exact latest head and review is complete.

### Next audit actions

1. Continue the Keyboard Brain audit at the Thai segmentation and ordinary-chat `typoFix` call sites.
2. Verify the Thai grapheme boundary rules against adversarial and realistic mixed-script inputs, including combining marks, punctuation, whitespace, and malformed sequences.
3. Define the narrowest local-only Keyboard adapter contract without reading private MiM knowledge or conversation history.
4. Add deterministic unit and browser tests before considering any normal-chat Registry routing.


## Checkpoint 16 — Keyboard Brain data-flow and Thai text-boundary audit

**Date:** 2026-12-19  
**Scope:** Re-read the exact Keyboard specialist source, training data, ordinary chat path, and focused Node tests on the architecture branch. No keyboard runtime behavior was changed in this checkpoint.

### Confirmed data flow

- The ordinary chat path in `50-chat.js` calls `NINO.typoFix(text)` before Thinker retrieval. Thinker receives the corrected search string, while the original typed text remains the value passed to `store.logQuestion` and the original question is retained in the chat node's `_asked` field. The UI metadata reports any correction as `from → to`.
- `55-spell.js` uses the bundled base lexicon and curated spelling pairs. It does not load private MiM knowledge or a user's conversation history. Known words are not corrected; short words, tied candidates, and candidates below the confidence threshold abstain. The ordinary chat helper returns proposed changes as a separate result and does not rewrite the stored original question.
- `58-suggest.js` is a separate UI decision layer. The popup's accepted action is a user action; the engine returns a replace/append proposal rather than mutating the input itself.
- `56-nextword.js` trains its bigram from supplied lines. The current popup's `assist()` trains only from bundled `NINO_PACK_TH.entries`, using the base lexicon. It does not train from private MiM entries.
- The popup calls `predict()` (bigram-only) for a trailing-space next-word proposal. The separate `next()` API has a unigram fallback, but that fallback is not used by the popup. The dedicated test explicitly measures `predict()` coverage separately from `next()` accuracy; documentation and UI expectations must not conflate the two.
- Character completion is attempted through ready local character-model assets in the documented priority order. The suggestion threshold is a source constant (`MIN_PROB = 0.1`), not a threshold validated through real-world typing trials.

### Thai segmentation boundary evidence

- `35-lexicon.js` segments by Unicode letter/mark, Latin/digit runs, and other non-whitespace characters. Dictionary matches are required to end at a recognized cluster boundary, preventing a known consonant from being selected while detaching its following Thai combining mark.
- The focused segmentation test currently verifies three cases: a whole known Thai grapheme-word wins over a tempting consonant/mark split; an unknown consonant-plus-mark remains intact; and `ภาษาไทย` can split at the valid dictionary boundary `ภาษา|ไทย`.
- `55-spell.js` separately uses `Intl.Segmenter('th', {granularity:'grapheme'})` where available, with a fallback that groups combining marks and ZWJ sequences. Its tests check Thai combining-mark behavior and a representative Thai string.
- These are targeted boundary regressions, not a complete Thai orthographic syllable segmenter or proof of high-quality segmentation for all real-world Thai text. The lexicon cluster scanner and the spell distance grapheme helper are distinct implementations and should not be described as one shared segmentation engine.

### Existing validation and limitations

- The spelling suite uses a deterministic synthetic typo generator and excludes cases where policy requires abstention (short inputs and ambiguous top candidates). The recorded eligible-case result of 207/207 with zero wrong suggestions is limited to that synthetic eligible set; it is not a real-world Thai typing accuracy claim.
- The next-word evaluation uses a small bundled corpus and documents a limited held-out sample. It is not evidence of broad language-model quality.
- No personal MiM vocabulary or private conversation text was connected to either the spelling index or next-word training path in the inspected code.
- No online provider or network call is introduced by these keyboard helpers.

### Next actions

1. Add adversarial Thai segmentation fixtures for leading vowels, stacked combining marks, sara am, punctuation adjacency, and mixed Thai/Latin/digit input. Assert exact token boundaries and preservation of the original input.
2. Add popup tests proving punctuation-only tokens are never presented as a suggested “next word”, and that the UI uses bigram-only behavior intentionally when no pair exists.
3. Keep the private vocabulary boundary explicit. If personal vocabulary is ever added, make its source and opt-in local-only, and test that no private entries enter bundled training or online requests.
4. Keep ordinary chat typo correction and popup suggestions separate until parity tests demonstrate that a shared Keyboard Brain contract preserves both behaviors.


## Checkpoint 17 — Thai segmentation hardening and exact-head CI completion

**Date:** 2026-12-19  
**PR head tested:** `6662591fba8cc7d7f7a205301bf99ed70aac9bfc`

### Thai cluster-boundary changes

- `mim/engine/35-lexicon.js` now groups Thai preposed vowels (`เ แ โ ใ ไ`) with the following consonant and its marks.
- The same cluster expression keeps postposed dependent Thai vowels, including sara am (`ำ`), attached to their base consonant, along with combining marks.
- Dictionary candidates remain valid only when they end at a recognized cluster boundary. This prevents dictionary entries from splitting an orthographic unit into a consonant and a detached vowel/mark.
- The scanner preserves the original text across the tested mixed-script cases. This is a targeted orthographic boundary rule, not a complete Thai syllable/word segmentation solution.

### Regression coverage added

- `mim/tests/lexicon-segmentation-test.js` now covers leading-vowel clusters (`เก่ง`), sara am (`กำ`), postposed dependent vowels (`ภาษาไทย`), stacked marks (`ก่้`), punctuation adjacency, and Thai/Latin/digit mixtures.
- An adversarial lexicon containing tempting partial entries verifies that dictionary scoring cannot split the tested leading-vowel or sara-am clusters.
- Tests assert exact cluster endpoints, preservation of all input code units, non-empty tokens, and no detached leading combining-mark token.
- `mim/engine/58-suggest.js` rejects a trailing token that contains no Unicode letter or number before asking the bigram model for a next-word proposal.
- `mim/tests/suggest-engine-test.js` checks punctuation and symbol endings (comma, exclamation mark, ellipsis, and emoji) do not produce a next-word suggestion.
- During development, one intermediate test run exposed an over-escaped Unicode property expression in an assertion. The assertion was corrected to use the actual Unicode property escape before the final exact-head CI run; the corrected test is present in the passing head.

### Exact-head CI results

All configured jobs completed successfully for the exact PR head above:

- House run `50506547832`, job `155841367872`: **success**.
- Browser integration run `50506547832`, job `155841367769`: **success**, including Static Gate, Web Unit Tests, MiM feedback UI, provider/vault browser tests, Terminal Agent shell safety, and GitHub read-only integration.
- Android Sim run `50506547835`, job `155841309384`: **success**. Native Vault host-policy test, APK assembly, Release path check, artifact upload, Android Emulator API 34 / x86_64 execution, and result/screenshot collection all completed successfully.

These results establish the configured automated test and emulator smoke-test paths on this commit. They do not establish complete Thai language accuracy, physical-device compatibility, all-brain integration, or a performance benchmark.

### Review and remaining boundaries

- PR #189 remains open and unmerged. The latest review query returned no submitted reviews.
- Keyboard popup suggestions and ordinary chat typo correction remain separate paths. No normal-chat Brain Registry routing was introduced.
- The next-word popup still uses the bigram-only `predict()` path; do not imply that its separate unigram fallback is used by the popup.
- Personal MiM knowledge and private conversation history remain outside the keyboard lexicon and training inputs. No online provider or silent network fallback was added.
- Continue with realistic Thai segmentation and suggestion edge cases, including malformed sequences and whitespace/punctuation transitions. Consider a Keyboard Registry adapter only after defining a narrow local-only contract and adding parity tests for both the ordinary chat correction path and popup behavior.
- Do not merge until required checks pass on the exact latest PR head and formal review is complete.


## Checkpoint 18 — distinction between Thai orthographic clusters and spell graphemes

**Date:** 2026-12-19  
**PR head verified:** `81ce5623bc9cf5facda214113fd8db8f12d49d79`

### Focused source/runtime review

- Re-read `35-lexicon.js`, `55-spell.js`, `56-nextword.js`, `58-suggest.js`, and their focused segmentation/spelling/suggestion tests.
- Confirmed that the lexicon scanner's Thai orthographic clusters and the speller's Unicode grapheme units are intentionally distinct implementations. The lexicon scanner groups a preposed vowel with its following consonant and attaches postposed dependent vowels for dictionary-boundary safety.
- The speller uses `Intl.Segmenter('th', {granularity:'grapheme'})` when available. In the current Node runtime, representative results are `เก่ง → เ | ก่ | ง`, `กำ → กำ`, and `ภาษาไทย → ภ | า | ษ | า | ไ | ท | ย`. The existing spell regression test explicitly asserts the latter Unicode-grapheme behavior. Do not describe the spell helper as sharing the lexicon's orthographic-cluster scanner.
- The speller's fallback groups combining marks and ZWJ sequences; it is not a full Thai orthographic segmentation fallback. Its current behavior is retained because the test suite defines the existing Unicode-grapheme contract and the synthetic typo evaluation is built around it. Any future change must update the expected contract and re-run the spelling quality gates rather than silently changing edit-distance units.
- The popup's trailing-punctuation guard is confirmed to reject a final token without a Unicode letter or number. The popup continues to call bigram-only `predict()`; no unigram fallback was introduced.
- The ordinary chat typo-correction helper and popup suggestion engine remain separate, and neither reads private MiM knowledge or conversation history.

### Exact-head CI and PR state

All configured workflows completed successfully on exact head `81ce5623bc9cf5facda214113fd8db8f12d49d79`:

- House + Browser run `50507177875`: House and Browser jobs both **success**. House specialist/Registry/MiM suites passed; Browser Static Gate, Web Unit, feedback UI, provider/vault, and Terminal Agent checks passed.
- Android Sim run `50507177857`: **success**. Native Vault host policy, APK assembly, release-path validation, artifact collection, Android Emulator API 34 / x86_64 execution, and result/screenshot collection completed.
- The PR head still points to this exact commit. PR #189 remains open and unmerged; the review query returned no submitted reviews.

### Remaining boundary

This confirms the configured automated suites and emulator smoke path, not real-world Thai typing quality, complete orthographic segmentation, physical-device compatibility, or performance. Keep the PR open pending formal review. Continue with edge-case audit and focused tests without merging to `main`.


## Checkpoint 19 — Thai boundary regression completion and exact-head CI

**Date:** 2026-12-19  
**PR head tested:** `c62125b640629f9ea76ac73c3a2995cda4cd8de2`

### Thai segmentation and suggestion regressions

- `35-lexicon.js` keeps Thai preposed vowels with their following consonant and attaches postposed dependent vowels (including sara am) and combining marks to the base consonant for dictionary-boundary matching.
- The focused lexicon tests now include the special independent Thai characters/signs `ฤ`, `ฦ`, `ฯ`, and `ๆ`, verifying that these remain preserved as independent units rather than being incorrectly absorbed by the consonant-cluster rule.
- Adversarial lexicon fixtures continue to verify that tempting partial entries cannot split tested valid clusters or emit detached leading combining-mark tokens.
- The suggestion engine rejects punctuation/symbol-only trailing context. The Browser Registry-level test exercises the public `BrainRegistry` API with `ภาษาไทย , ` and verifies an abstention with a null suggestion.
- The lexicon orthographic-cluster scanner remains distinct from the speller's Unicode-grapheme distance helper. These targeted tests do not establish complete Thai orthographic or word-segmentation correctness.

### Exact-head CI results

GitHub confirmed the PR head remained the exact SHA above when checked. All configured jobs completed successfully:

- House run `50508004018`, job `155845799178`: **success**, including House rules, Brain Registry contract and legacy adapter tests, loader-order checks, Thai lexicon segmentation, Keyboard Brain specialist tests, and MiM specialist unit/integration suites.
- Browser integration run `50508004018`, job `155845798867`: **success**, including Static Gate, Web Unit Tests, MiM feedback UI browser integration, Provider endpoint/API regression, Provider credential Vault, Terminal Agent shell safety, and GitHub read-only integration.
- Android Sim run `50508003985`, job `155845829270`: **success**, including Native Vault host-policy tests, APK assembly, release-path validation, artifact collection, Android Emulator API 34 / x86_64 execution, and result/screenshot collection.

These results confirm the configured CI and emulator workflow for this exact PR head. They do not prove physical-device compatibility, complete brain integration, broad Thai typing quality, or a real-device performance benchmark.

### PR and privacy boundaries

- PR #189 remains **open and unmerged**. The latest review query returned no submitted formal reviews.
- Do not merge until required checks pass on the exact latest head and formal review is complete.
- No ordinary-chat routing through Brain Registry was introduced by this checkpoint.
- Private MiM knowledge and conversation history remain outside Keyboard lexicon/training inputs; no online transmission or silent provider fallback was added.

### Next audit actions

1. Continue with realistic mixed Thai/Latin/digit, malformed-mark, whitespace, and punctuation transition cases without overstating full Thai segmentation correctness.
2. Keep the ordinary-chat typo-correction and popup suggestion contracts separate until parity tests demonstrate a safe shared adapter.
3. Continue the Keyboard Brain interface audit and add narrow contract tests before considering any normal-chat Registry routing.
4. Keep the PR open pending formal review; re-run all required checks after any further commit.

## 18. NativeLlama binding provenance and cancellation contract boundary

**Audit date:** 2026-12-20  
**Scope:** Read-only inspection of the exact PR head's Android source tree, Gradle module, JNI wrapper, and packaged native-library paths.

### Confirmed provenance

- `android/app/src/main/java/com/avendrasolviera/adtraphone/NativeLlama.kt` is the Kotlin JNI wrapper. Its companion object loads `adtra_inference` with `System.loadLibrary("adtra_inference")` and declares the native `generate(handle, ..., sink)` and `cancel(handle)` methods.
- The exact PR tree contains `android/app/src/main/jniLibs/arm64-v8a/libadtra_inference.so` (4,414,472 bytes). The recursive tree contains no checked-in C/C++ implementation, CMake file, or other native source for this library.
- `android/app/build.gradle.kts` declares JUnit and AndroidX dependencies but no Maven/AAR dependency that supplies NativeLlama. The Android module's `jniLibs` directory is therefore the repository-visible packaged native-library input.
- The wrapper's class comment states that calls for one handle must not run simultaneously, that NinoLlm serializes them, and that `cancel()` may be called from another thread while `generate()` runs.

### What this proves — and what it does not

The Kotlin wrapper explicitly intends cross-thread cancellation during an active generation. This is useful evidence that the call is not designed to require the model lock. However, neither the wrapper declaration nor the packaged binary's presence documents the native implementation's exact synchronization semantics.

In particular, source inspection cannot establish whether `cancel(handle)`:
- latches a cancellation request made just before `generate()` enters its native cancellable section;
- returns promptly or waits for generation to stop;
- is safe when called immediately as native generation is returning; or
- guarantees that a later generation on the same handle starts with a cleared cancellation state.

The native implementation is not available in this repository for source-level review. The current ownership gate's synchronized call to native `cancel()` therefore still has a theoretical lock-order risk if native cancellation blocks until the generation thread exits and that thread must acquire the same gate in `finish()`. This is not evidence that a deadlock occurs; it is an unresolved contract question.

### Required verification before changing the gate or enabling streaming

1. Obtain the native library's matching source/build revision or an authoritative JNI contract from its publisher.
2. If source/contract is unavailable, run controlled Android emulator/device tests against this exact packaged `.so` for cancellation during active generation, at generation start, near normal completion, repeated cancellation, and cancellation after completion.
3. Measure whether `NativeLlama.cancel()` returns while generation is still unwinding; verify a subsequent generation on the same handle succeeds after every case.
4. Do not move the native stop call outside the ownership gate, add sleeps, or alter lock ordering based only on speculation. Any gate redesign must preserve protection against stale cancellation reaching a subsequent generation.
5. Keep final-answer streaming and MiM/Bubble integration blocked until the cancellation behavior is proven and the exact PR head passes Android unit tests and CI.

No production code was changed by this audit checkpoint. No APK build, emulator test, or physical-device test was performed.

## 19. Packaged native binary metadata inspection

**Audit date:** 2026-12-20  
**Artifact:** `android/app/src/main/jniLibs/arm64-v8a/libadtra_inference.so` at PR head `582a14c0e0cc225f8dbf3f0795b44ab57b77a9c5`.

### Directly observed ELF metadata

- The file is an ELF shared object, ELF64, little-endian, with machine value 183 (`EM_AARCH64`). This matches the repository's `arm64-v8a` ABI folder.
- GNU build ID note is present: `9fffe8d96548314f11f0d3c1a2f0b1e91a82c82c`.
- The ELF `.comment` section identifies the Android LLVM toolchain as Clang 12.0.9 and LLD 12.0.9. It includes Android toolchain build identifiers, but does not identify the exact NDK package release or the source revision used for this library.
- The dynamic strings/symbols include JNI exports for `NativeLlama.create`, `load`, `generate`, `cancel`, `reset`, `unload`, and `destroy`, along with llama.cpp / ggml API and implementation symbols (for example `llama_backend_init`, `llama_model_load_from_file`, `llama_decode`, `ggml_backend_cpu_buffer_type`).
- This corroborates that the binary contains an AArch64 Android JNI bridge and llama.cpp/ggml-related code. It does not establish the exact upstream llama.cpp commit, build flags, licensing bundle, or cancellation semantics.

### Provenance conclusion

The binary contains useful compiler and build identity metadata, but no reliable embedded upstream llama.cpp version/commit was found in the inspected metadata and printable strings. GitHub repository code search for the library filename, JNI package, and distinctive library name returned no matching public source result. That search result is not proof that no upstream source exists; it only means this audit has not located it.

The binary's build ID and SHA/blob identity should be recorded when a reproducible native build pipeline is established. Do not infer a llama.cpp release from API symbols alone: those symbols can persist across many revisions.

### Next required action

1. Locate the original native build repository or obtain its exact source archive, commit, build script, and NDK version from the binary's supplier/maintainer.
2. Rebuild the same JNI library reproducibly from pinned sources and compare exported JNI methods, ABI, behavior, and artifact identity. A byte-for-byte match may not be possible if build paths/timestamps differ; document the comparison method.
3. Review the actual `cancel(handle)` implementation and its synchronization with the generation loop. Verify early-cancel, in-flight cancel, completion-race, repeated cancel, and next-generation reset behavior on Android.
4. Until that evidence exists, retain the current conservative gate and keep true streaming / MiM-Bubble integration blocked.

No native binary, production Kotlin, or JS behavior was modified in this checkpoint. The inspection was static ELF metadata/string inspection only; no binary execution, emulator test, APK build, or device test was performed.

## 20. Native library repository-history provenance

**Audit date:** 2026-12-20

GitHub's path-specific commit history for both:
- `android/app/src/main/jniLibs/arm64-v8a/libadtra_inference.so`
- `android/app/src/main/java/com/avendrasolviera/adtraphone/NativeLlama.kt`

returns the same first/only path-introduction commit currently visible in history: `aa634f563ec56547440d321c2689236be6f45ed1` (2026-12-05), authored/committed by `github-actions[bot]`, message `Update NINO from zip`.

This establishes that the wrapper and native binary entered this repository together through an automated ZIP update. It does **not** identify the ZIP's original author, source repository, native source commit, or build pipeline. The commit is unsigned, so it is not a provenance attestation for the binary.

### Provenance status

- Repository-visible wrapper source: present, but first imported together with the binary.
- Native source/build recipe: not located.
- Original supplier/source repository: unknown.
- Upstream llama.cpp commit/version: unknown.
- Toolchain metadata: Android Clang/LLD 12.0.9 (from ELF `.comment`).
- Binary identity: GNU build ID `9fffe8d96548314f11f0d3c1a2f0b1e91a82c82c`; Git blob SHA `9d2f67365cb689b3841d0baaa2d49820ac3f0d5d`.
- Runtime cancellation contract: unverified.

### Follow-up

The most efficient provenance route is to inspect the ZIP/update source or ask the maintainer who supplied the original Android package for the native source repository and exact build revision. Do not assume the GitHub Actions bot authored or compiled the native library merely because it committed the ZIP contents.

No production behavior was changed. This remains a repository-history and metadata audit only.

## 21. ZIP import workflow and native-library supply-chain path

**Audit date:** 2026-12-20

Further inspection of `.github/workflows/unpack-zip.yml`, its mirrored `android/ci/unpack-zip.yml`, and the native license file clarifies the likely repository import path:

- The workflow selects the newest root-level ZIP, unpacks it, copies its contents into the repository, runs `tools/ci-gate.sh`, then commits the resulting tree as `Update NINO from zip` using `github-actions[bot]`.
- The workflow does not compile `libadtra_inference.so`, invoke CMake/NDK for this library, or attach native source provenance. It imports the already-built binary from the ZIP.
- This matches the path-history result in checkpoint 20: the wrapper and binary appeared together in the bot's ZIP-import commit.
- `android/app/src/main/assets/licenses/llama-cpp.LICENSE` contains the MIT license text with copyright attributed to the ggml authors (2023–2026). This is evidence that a llama.cpp license notice is bundled; it does not establish the exact source revision, prove the binary was built from a particular upstream release, or satisfy a full source/build provenance record by itself.
- The repository's `android-native` skill directs Android builds to GitHub Actions and explicitly says not to assume local Kotlin compilation/build success. This reinforces that no native build result should be inferred from repository source inspection.

### Supply-chain conclusion

The most likely import path is: externally prepared NINO ZIP → `NINO unpack zip` workflow → bot commit. The exact origin of the native binary is upstream of that ZIP and remains unknown. The ZIP workflow is an importer, not a native reproducible-build pipeline.

### Actionable provenance requirement

For the next native release, require a small provenance manifest alongside the binary containing:
- upstream llama.cpp repository URL and exact commit SHA;
- any local JNI wrapper source and patch revision;
- NDK/toolchain version and ABI/build flags;
- build command or CI workflow run URL;
- binary SHA-256 and ELF GNU build ID;
- license/NOTICE inventory.

The manifest must be generated by the build pipeline from pinned source inputs, not manually guessed from ELF symbols. Do not replace the existing binary or alter runtime cancellation behavior until the native source and tests are available.

No production code or binary was changed. This checkpoint inspected repository workflow/docs and license text only; it did not build or execute the library.


## 22. Historical HANDOFF revision clue cross-checked against upstream llama.cpp

**Audit date:** 2026-12-20

A previously existing note in `HANDOFF.md` (the 2026-11-26 native-library observation) states that the packaged `libadtra_inference.so` was built against “llama.cpp commit `44c51e52`”. This is a materially stronger clue than the ELF-symbol-only evidence recorded above, and it had not been carried into the earlier provenance conclusion.

The abbreviated SHA resolves in the official `ggml-org/llama.cpp` repository to:

- Repository: `https://github.com/ggml-org/llama.cpp`
- Full commit: `44c51e526b1f51dd9906cb49858eac9722829a0c`
- Commit date: 2026-03-25
- Subject: `model : allow causal_attn and pooling_type on all architectures (#20973)`
- GitHub commit verification: `verified` (valid signature)

The full SHA and metadata were resolved directly against the official upstream GitHub commit endpoint. The exact full hash is therefore identifiable, rather than merely inferred from a short prefix.

### Evidence boundary

This establishes that the repository's earlier HANDOFF documentation explicitly recorded `44c51e52` as the intended llama.cpp base revision, and that the prefix identifies the upstream commit above. It does **not** independently prove that the current packaged binary was compiled from that commit: the note is a repository-maintained historical statement, not a signed build attestation, and the ZIP-import history still does not connect the binary bytes to a source checkout or build run.

Still missing:
- the original native build repository/source archive and its JNI wrapper patch;
- the exact NDK package release and complete CMake/compiler/linker flags;
- a build log or CI run tying the source revision to the packaged binary;
- a reproducible rebuild and comparison against the current binary;
- direct validation of `NativeLlama.cancel()` semantics on the exact packaged library.

### Updated provenance assessment

- **Reported upstream base revision:** `ggml-org/llama.cpp@44c51e526b1f51dd9906cb49858eac9722829a0c` (documented in HANDOFF; upstream commit verified).
- **Binary-to-source linkage:** unverified.
- **JNI wrapper patch/source:** unknown.
- **Toolchain/build flags:** partial only (ELF reports Android Clang/LLD 12.0.9; exact NDK package and flags unknown).
- **Native cancellation contract:** unverified.

Do not describe the binary as reproducibly built from this revision until a source-to-artifact build record or equivalent reproducible comparison is obtained. Keep the existing conservative cancellation gate and streaming integration block in place.

No production code, Kotlin behavior, JavaScript behavior, or native binary was changed. This checkpoint updates documentation based on the existing HANDOFF note and upstream commit metadata only; it does not execute or rebuild the native library.


## 23. Historical build-workspace clue and native rebuild prerequisite

**Audit date:** 2026-12-20

A targeted reread of the existing `HANDOFF.md` section dated 2026-11-26 surfaced an additional native provenance clue that was not captured in checkpoints 18–22:

- The note identifies the packaged file `android/app/src/main/jniLibs/arm64-v8a/libadtra_inference.so` and reports that its embedded printable strings included 130 occurrences of a developer-machine build-workspace path associated with a project named `mysite-adtra-native` and a `.runtime` directory.
- The same note says no build script for this native library was present in the NINO repository at that time.
- The recorded decision was not to modify the already-shipped binary, and to wait for the owner to locate the original build script, rebuild with path-remapping options such as `-fdebug-prefix-map`, then repeat the binary audit.
- The historical note also reports that its then-current audit found no socket/connect imports, no embedded URL in code (apart from comment links), and no commonly recognized key. These are historical static-scan observations only, not a comprehensive security certification and not a substitute for source review.

### What this changes

The upstream revision clue in checkpoint 22 is now complemented by a likely build-workspace/project identifier: `mysite-adtra-native`. This gives a concrete lead for locating the original native build repository or archive. It does not prove that a particular currently accessible repository is the source, nor that the packaged binary was built from the reported llama.cpp revision.

A repository-tree inspection of the current NINO PR branch found no root-level ZIP archive and no checked-in native build script corresponding to `libadtra_inference.so`. The `NINO unpack zip` workflow is manually dispatched and expects the owner to upload a root-level ZIP; it imports the prebuilt contents and does not compile this native library. The ZIP itself is therefore not available in the current tracked tree for direct provenance inspection.

### Required next action

1. Locate the original `mysite-adtra-native` source project or the exact archive used to produce the imported NINO package.
2. Recover its pinned llama.cpp checkout, JNI wrapper source, NDK/toolchain package, build scripts, flags, and CI/build logs.
3. Confirm the source-to-binary relationship by rebuilding and comparing the output, including JNI exports and ELF build identity; record differences if byte-identical reproduction is not possible.
4. Use compiler path-remapping (for example `-fdebug-prefix-map`) to avoid embedding developer-machine paths in future artifacts, then rerun the string/ELF/license audit.
5. Validate the exact `cancel(handle)` implementation and its runtime behavior before changing the current request-ownership gate or enabling streaming.

Do not attempt to reconstruct a native build recipe from symbol names, and do not replace the shipped binary with an unverified rebuild. No production code, Kotlin/JavaScript behavior, or native binary was changed in this checkpoint; this is a documentation and provenance-lead update only.


## 24. NINO ZIP packaging path traced to the local release script

**Audit date:** 2026-12-20

Inspection of `tools/release.sh` identifies the repository's documented ZIP creation step and clarifies the handoff into the manual `NINO unpack zip` workflow.

### Directly observed packaging behavior

- The script defaults to writing `../NINO.zip` relative to the repository checkout; callers may override this with `--out` (the output is required to be outside the project tree).
- Before archiving, it runs `tools/make-manifests.py` three times, runs `tools/make-now.js`, and runs `tools/ci-gate.sh`.
- It then creates the archive using `zip -rqX` over the project directory, excluding `__pycache__`, `*.gguf`, `*Q2_K*`, `tools/perf-baseline.json`, and `.git/*`.
- The default invocation skips the full ZIP test. The optional `--full` path runs `tools/test-zip.sh --full`; optional `--publish` is allowed only together with `--full` and copies the archive after the full test.
- The script does not compile `libadtra_inference.so`, invoke NDK/CMake for that library, or create a source-to-native-binary manifest. Because the archive includes the project tree apart from its explicit exclusions, an already-present `jniLibs/arm64-v8a/libadtra_inference.so` is packaged as-is.

### Combined likely handoff path

The evidence now supports this documented package handoff:

1. A developer/local project checkout contains the current NINO tree, including the already-built JNI library.
2. `tools/release.sh` creates `NINO.zip` outside the checkout after its configured gates.
3. The ZIP is uploaded by the owner to the repository root.
4. The manually dispatched `NINO unpack zip` workflow imports the ZIP contents and commits them as `Update NINO from zip`.
5. The workflow subsequently requests the Android APK build workflow when its signing-key step allows it.

This is a supported description of the repository's documented packaging/import workflow. It still does not prove which earlier command, project, or CI job created the native binary before it entered the local checkout. The 2026-11-26 HANDOFF note's `mysite-adtra-native/.runtime` clue remains the lead for that missing native build stage.

### Release quality implication

The default release script's ZIP path does not run `tools/test-zip.sh --full`; therefore a record that only says `release.sh` completed must not be described as a full ZIP test. For future native provenance, the release pipeline should consume a native artifact produced by a pinned/reproducible native build job, verify its manifest/hash, and only then package it. Do not add a guessed native build to this script until the original JNI source and build recipe are recovered.

No production code, JNI binary, or runtime behavior was changed. This checkpoint documents the existing packaging script and workflow contract only; no ZIP was generated and no build/test was run during this inspection.


## 25. ZIP import gate executes archive-supplied code while privileged secrets are in scope

**Audit date:** 2026-12-20

A security review of the current `.github/workflows/unpack-zip.yml` found a trust-boundary issue in the ZIP import step.

### Directly observed behavior

- The workflow job grants `contents: write` and `actions: write`.
- The step that unpacks and validates the owner-uploaded ZIP declares both `GH_TOKEN: ${{ github.token }}` and `SIGN_PASS: ${{ secrets.NINO_SIGN_PASS }}` in its environment.
- After extracting and copying the ZIP contents into the checkout, the same step runs `bash tools/ci-gate.sh` from that extracted project tree.
- That gate launches multiple Node.js and Python programs from the imported tree, including the imported `tools/check.js`, test files, and manifest scripts. Child processes inherit the step environment unless explicitly cleared.
- Therefore, code supplied by the ZIP is executed while the repository write-capable Actions token is available as `GH_TOKEN`; when configured, the signing secret is also available as `SIGN_PASS`.

This does not show that the current ZIP or any existing project script is malicious. It means the workflow currently relies on the ZIP being fully trusted before its code is executed. A tampered or untrusted archive could expose the step-scoped credentials. The job's declared write permissions make the token especially sensitive.

### Recommended hardening

1. Separate archive extraction and structural validation from privileged repository operations.
2. Run every archive-supplied gate/test in a step or job with no signing secret and no write-capable token in its environment; preferably use a read-only token or no token at all.
3. Do not merely unset secrets immediately before the gate while retaining a step-level secret environment as the only control. Prefer separate steps/jobs so credentials are never placed in the environment of a process that executes imported code.
4. After validation succeeds, use trusted workflow code to perform the commit and dispatch actions. Keep the credentials scoped only to those trusted operations.
5. Review the later APK build trust boundary separately: Gradle and project build scripts from the imported source also execute during a signed build, so signing credentials must be exposed only where required and the source must be treated as trusted owner-approved input.

### Scope and status

This checkpoint records a concrete workflow security finding and a mitigation plan. It does not assert compromise, and it does not change the existing workflow or disable ZIP import. The workflow is security-sensitive and its files are intentionally maintained through the repository's manual workflow-update process; changing that boundary should be reviewed and tested as a dedicated hardening change rather than mixed into the Multi-Brain runtime patch.

No production code, workflow, secret, signing key, or native binary was changed during this audit.


## 26. PR base advanced and the streaming protocol file has an add/add conflict

**Audit date:** 2026-12-20

A fresh compare of PR #189 against the current `main` branch found one new base commit after the PR's recorded base:

- PR recorded base: `4bf3191e139eea54297c6fe15ad3f22f92826860`.
- Current `main`: `158e6282b0d870e3f07aeea4d73f744ae31a70c4`, one commit ahead of that base.
- The new main commit, `158e6282b0d870e3f07aeea4d73f744ae31a70c4`, adds `docs/MULTI_BRAIN_STREAMING_PROTOCOL.md`.
- The PR branch independently added the same path with an expanded protocol and implementation notes.
- The two branch versions are not identical. The main version contains eight cancellation-hazard statements/bullets not found verbatim in the PR version; the PR version contains additional sections and detail.
- GitHub reports the PR as `mergeable=false` and `mergeable_state=dirty`. The compare endpoint reports the branch as 145 commits ahead and one commit behind.

The independently added same-path document is the evident conflict source. This is a documentation-only base advance; the new main commit does not change production code.

### Resolution requirement

Before the PR can be considered mergeable, reconcile the two protocol documents without losing either:
1. Preserve the current PR's expanded stream protocol and implementation/cancellation notes.
2. Ensure the main commit's explicit cancellation hazard and required test cases remain represented.
3. Bring the branch up to date with the current main history using a real merge/rebase operation, then verify GitHub reports a clean merge state.
4. Re-run required checks on the resulting exact head; do not infer CI success from the conflict resolution.

The available GitHub connector actions in this session expose file updates and ref updates, but not a safe merge/rebase operation for this branch. I did not force-move the branch, overwrite either document, or merge PR #189. The conflict is recorded for a deliberate history-preserving resolution.

No production behavior or workflow was changed in this checkpoint.


## 27. PR verification follow-up: metadata gates repaired; strict manifest regression isolated

**Audit date:** 2026-12-20

After resolving the main-branch protocol conflict and making the PR mergeable, the first exact-head CI run exposed three repository-maintenance failures:
- `android/ci/android.yml` was not byte-identical to `.github/workflows/android.yml`.
- `docs/MULTI_BRAIN_STREAMING_PROTOCOL.md` lacked a file-role entry.
- `house/CODEMAP.md` did not reflect the new Kotlin source and current changed-source metrics.

All three were corrected. The next exact-head run confirmed the static gate passed all 1,181 checks, including the workflow mirror, file-role registry, and generated code map.

The same run then reached `tools/test/web.test.js` and found that the strict mutation-test baseline failed because `ai/manifest.json` contained stale SHA-256 values. The home-file list itself was reconciled to the current tree (274 eligible files); the AI manifest's path list was also 274 entries. The 27 changed eligible files were checked against their actual UTF-8 byte sizes and SHA-256 digests, and the stale entries were corrected.

The latest CI run before this checkpoint therefore had:
- Static gate: passed.
- Web unit test job: failed only at the strict baseline manifest consistency check; its remaining 164 assertions reported one failure.
- MiM engine tests and OTA core tests: skipped because the web test job failed.
- Android local unit tests: skipped because the prerequisite check job failed.
- WASM entry build: passed.
- Probe-engine report-only job: completed its regression gate successfully; remaining job completion is tracked separately.

This checkpoint does not claim the manifest repair has passed CI yet. A new run on the corrected exact head is required. No release build, signed APK, emulator test, physical-device test, or device benchmark is claimed.


## 28. Refined JNI cancellation lock-order analysis and exact-head validation

**Audit date:** 2026-12-20  
**PR head reviewed:** `b47529d4c8fe64f4791743ba8d2ac709922e530c`

### Exact-head CI evidence

The exact PR head has completed the following checks successfully:
- NINO Android APK workflow run #235: static checks, web unit tests, MiM/Nadia tests, OTA core JVM tests, Android `:app:testDebugUnitTest`, NDS WASM build, and NDS probe-engine regression gate passed. Production OTA/APK jobs were skipped for the pull request as intended.
- Flux-Sim workflow run #347: debug simulation APK and Android API 34 x86_64 emulator execution passed. This is emulator evidence only; it is not a physical-device test or signed production APK.

### Correction to the earlier lock-order concern

The earlier checkpoint/comment described a possible deadlock if native `cancel(handle)` waits for `generate()` to finish while the generation thread later calls `generationOwner.finish()` under the same monitor. A closer read of the actual Kotlin call sequence narrows that claim:

1. The generation thread enters `NativeLlama.generate()` while holding the separate `NinoLlm.lock` monitor.
2. The generation thread calls `generationOwner.finish(requestId)` only after `NativeLlama.generate()` has returned or thrown.
3. The native sink callback checks the request's `AtomicBoolean` and pushes UTF-8 bytes; it does not acquire the `ActiveLlmGeneration` monitor.
4. The cancellation thread holds the `ActiveLlmGeneration` monitor while invoking `NativeLlama.cancel(handle)`.

Therefore, the specific sequence “cancel waits for generate; generate returns; finish waits for the gate” does not by itself form a circular wait: native generation can return before the generation thread attempts `finish()`, and no gate acquisition is visible inside the generation/sink path before JNI returns. The prior statement should be treated as a conservative hypothetical, not a demonstrated lock-order deadlock. A deadlock would require an additional native/JNI callback or synchronization dependency not evidenced by the available Kotlin source.

This refinement does **not** prove the native cancellation call is safe. The native implementation remains opaque, so it is still unknown whether cancel returns promptly, waits for generation, is re-entrant, or interacts with callbacks in another way. No runtime failure or deadlock has been observed.

### Remaining concrete unknowns

- **Early-cancel race:** after `generationOwner.begin()` and before `NativeLlama.generate()` has entered its native cancellable section, cancellation can call `NativeLlama.cancel(handle)`. If native generation initialization clears a pending cancel flag, this cancellation could be lost. The packaged library's behavior is unknown.
- **Completion race:** a cancellation can arrive while native generation is returning. Request ownership prevents stale IDs from cancelling a later request, but the native call's behavior at that boundary is still unknown.
- **Next-generation reset:** it is unknown whether the native library clears cancellation state before the next generation on the same handle.
- **JNI blocking/callback contract:** no matching native source or authoritative contract is available to determine whether cancel blocks, waits, or re-enters Java callbacks.

### Next verification gate

Obtain the matching `mysite-adtra-native` source/build archive and inspect its exact `cancel(handle)` implementation, or run controlled tests against the exact packaged arm64 library on a supported device. Cover cancellation immediately before native entry, during active generation, near normal completion, repeated cancellation, cancellation after completion, and a subsequent generation after each case. Record whether cancel returns and whether the next generation completes. Do not change the ownership gate, add arbitrary delays, replace the native binary, or enable final-answer streaming until this evidence exists.

No production code, Kotlin behavior, JavaScript behavior, or native binary was changed for this checkpoint. This is a source-level reasoning refinement and a record of already-completed exact-head CI/emulator results.



## 30. ARM64 JNI cancellation flag inspection and per-turn reset fix

**Audit date:** 2026-12-20  
**Source artifact:** Flux-Sim #349, exact PR head `5a6b77a1957479ad86fb3543cd1310359fa0715b`  
**APK artifact:** `NINO-built-apks` (ID `17321692538`)

### Binary evidence

Both APKs in the artifact package the same `lib/arm64-v8a/libadtra_inference.so`:
- Size: 4,414,472 bytes.
- SHA-256: `2732af2268a10c35029f9abd5d52c183c58818b493e0acfd5c25573cfddf53b9`.
- ELF machine: AArch64.
- GNU build ID: `9fffe8d96548314f11f0d3c1a2f0b1e91a82c82c`.

Static disassembly of this exact packaged binary shows:
- JNI `NativeLlama.cancel(handle)` at `0x172484` stores byte value 1 with a release store at `handle + 0x38`, then returns. The function is a short flag-store routine; it does not call into the generation function.
- JNI `NativeLlama.reset(handle)` at `0x172470` clears that byte with a release store at `handle + 0x38`, sets the 64-bit field at `handle + 0x40` to `Long.MAX_VALUE`, then returns.
- JNI `NativeLlama.generate(...)` at `0x172a40` reads the byte at `handle + 0x38` at multiple points in its decode/generation loops. There is no store clearing that byte in the JNI generate function itself.

This is materially stronger than the earlier source-only uncertainty: cancellation is implemented in this binary as a cooperative per-handle flag, and generation polls that flag. It also means the flag remains set after cancellation until `reset(handle)` is called. In the Kotlin path before this checkpoint, `NinoLlm.load()` called reset, but each later `NinoLlm.chat()` did not. The source/binary combination therefore strongly indicates that a cancelled turn could leave the next turn on the same loaded handle immediately cancelled until the model was reloaded.

The Flux-Sim x86_64 emulator did not exercise this library: the APK contains only the AArch64 native library. Emulator success remains limited to app launch, navigation, and WebView smoke checks.

### Narrow corrective change on an isolated branch

Branch: `fix/native-cancel-reset-before-generate-2026-12-20`

- `ActiveLlmGeneration.begin()` now accepts a native-reset callback and runs it while holding the same synchronized ownership gate used by `cancel()`, before publishing the new active request.
- `NinoLlm.chat()` supplies `NativeLlama.reset(handle)` through that callback for every generation.
- A request already cancelled before begin, or a request unable to claim the single native slot, does not invoke reset.
- Running reset under the ownership monitor prevents a cancel operation from interleaving between clearing the native flag and publishing the new owner. A cancel arriving after publication sets the flag for the correct new generation.
- Three JVM tests cover reset after a previous cancellation, skipping reset for cancelled/busy requests, and the reset-vs-cancel race.

This change does not replace or rebuild the native binary, alter the model lock, add parallel inference, or enable final-answer streaming. Reset's exact native behavior is supported by the disassembly above, but the patch still requires exact-head CI and an ARM64 runtime test before it can be considered validated.

### Remaining verification

- Run Android unit tests and the complete exact-head CI on the isolated fix branch.
- Exercise cancel-during-generation followed by a second generation on ARM64 hardware using this exact library hash.
- Also cover cancellation near normal completion, repeated cancel, and cancellation after completion.
- Do not treat the x86_64 Flux-Sim pass as native validation; do not enable production streaming until the ARM64 sequence is verified.

No change was made to `main`, the original PR #189 branch, or the native binary.

## 31. Current main runtime reachability correction

**Audit date:** 2026-12-20  
**Base inspected:** current main SHA `650be25b0994e488c50395bffb6128205f21121f` (after PR #205, #222 and #223 merges)  
**Scope:** Read-only source trace of the current MiM specialist path. This is not a packaged-APK or physical-device runtime report.

### 31.1 Correction to earlier Brain Policy status

The earlier Checkpoint 2 / Checkpoint 4 statements that an ordinary chat decision had no preceding Brain Policy decision are stale for the current main source. The current path now contains a turn-scoped decision and feedback route:

1. `37-thinker.js` calls `NINO.Brain.decideWithContext(input)` only when a related answer exists and there are alternative paths to offer. The decision result carries a `decisionId` into the related/fallback result.
2. `50-chat.js` copies that ID into `chat.out.policyDecisionId` and listens for `chat.feedback` with the same ID.
3. `mim.js` renders feedback controls for an answer carrying either an entry question or policy decision ID, then emits `chat.feedback` with the decision ID.
4. `50-chat.js` calls `NINO.Brain.onDecisionFeedback(decisionId, verdict)`; the policy consumes the matching pending decision rather than relying only on a global latest-question slot.
5. `brain-policy-test.js` covers repeated identical questions, rating an older turn without clearing a newer turn, one-time consumption, and pending-decision persistence across reload.

**Updated classification:** Brain Policy decision learning is source-integrated for the narrow related-vs-alternative branch and has dedicated unit coverage. This does not establish a general-purpose YES/NO decision brain, nor does it prove behavior on a packaged Android device.

### 31.2 Current specialist reachability map

| Specialist / layer | Current source evidence on main | Boundary / remaining gap |
|---|---|---|
| Thai Primary | `57-primary.js` is reached by the ordered Skills matcher; `63-adapters.js` also registers `thai.primary` | The adapter is a second interface to the same specialist; it is not evidence that the Registry routes ordinary chat. |
| Keyboard | `55-spell.js` / typo-fix path is used before the Thinker flow; `58-suggest.js` is exposed through the UI suggestion path and a `keyboard.suggest` adapter | Suggestions are proposed UI actions; they do not autonomously edit user input. Full model-quality claims need measured evaluation. |
| Fly Brain / Spiking | Since PR #286, Thinker first uses bounded synchronous `BrainRegistry.invokeSync('fly.ranker')` for eligible alternatives, validates the complete candidate permutation, and retains direct `NINO.Spiking.rerank` fallback; ChatNode binds feedback using per-turn observation IDs | This is a limited spiking-inspired ranker/policy integration, not a complete biological fly connectome or proof of improved general reasoning. |
| Brain Policy | Direct Thinker decision call and turn-scoped feedback route described above | Applies only to related-vs-alternative routing; not a universal YES/NO classifier. |
| Math | The existing Skills matcher has a deterministic arithmetic path | It is not yet a separately registered Math Brain adapter with the common Brain Registry contract. |
| MiM personal knowledge | Legacy Graph / KnowledgeStore remains the main chat knowledge path | Keep its private store isolated; registry adapters must not receive or expose it implicitly. |
| Brain Registry | `02-brain-registry.js` defines register/resolve/invoke contracts; `63-adapters.js` registers Thai Primary, Keyboard Suggest, and the local Fly ranker; `37-thinker.js` uses `invokeSync('fly.ranker')` for bounded ranking | PR #286 adds a narrow production Fly-ranking call in Thinker's legacy synchronous generator. This is not a general Brain Router or multi-specialist orchestration layer. |
| FeedbackLog | The module remains separately documented as disconnected from answer feedback | Do not connect it until event-ledger semantics and duplicate-learning behavior are specified. |
| Final-answer stream | Existing bubble behavior still animates completed answer text; draft/thinking events are distinct | The typed final-answer stream contract remains a design target until a genuine producer-to-bubble token path is verified. |

### 31.3 Safe implementation sequence

1. Preserve the current legacy chat path and its tested Brain Policy / Spiking feedback semantics.
2. Completed by PR #286: the Registry and Fly adapter are invoked through a narrow synchronous Thinker entry point, with permutation validation and direct Spiking fallback. This does not establish a general Brain Router.
3. Define the Brain Router request/response policy, task routing table, deterministic specialist precedence, abstention behavior, and timeout/cancellation rules.
4. Add Math and YES/NO adapters only after their existing source algorithms and supported input boundaries are audited and tested.
5. Add one production route behind a feature flag, compare its output against the legacy route, and preserve a fallback path that remains offline-only.
6. Keep MiM personal knowledge outside generic adapters unless a separately reviewed, explicit local-only context-reference contract is approved.

### 31.4 Evidence boundary

- This checkpoint is based on source inspection and the presence of dedicated tests in the current main tree.
- It does not claim those tests were run locally in this session; rely on exact-head CI for execution evidence.
- It does not establish APK asset correctness, Android WebView execution, ARM64 model behavior, streaming latency, or physical-device performance.
- System Map v1 is already merged via PR #222; this runtime audit is narrower and does not expand the graph's claims.
- No production code, user data, or MiM knowledge was changed in this read-only audit checkpoint.

## 31. Current main runtime reachability correction

**Audit date:** 2026-12-20  
**Base inspected:** current main SHA `650be25b0994e488c50395bffb6128205f21121f` (after PR #205, #222 and #223 merges)  
**Scope:** Read-only source trace of the current MiM specialist path. This is not a packaged-APK or physical-device runtime report.

### 31.1 Correction to earlier Brain Policy status

The earlier Checkpoint 2 / Checkpoint 4 statements that an ordinary chat decision had no preceding Brain Policy decision are stale for the current main source. The current path now contains a turn-scoped decision and feedback route:

1. `37-thinker.js` calls `NINO.Brain.decideWithContext(input)` only when a related answer exists and there are alternative paths to offer. The decision result carries a `decisionId` into the related/fallback result.
2. `50-chat.js` copies that ID into `chat.out.policyDecisionId` and listens for `chat.feedback` with the same ID.
3. `mim.js` renders feedback controls for an answer carrying either an entry question or policy decision ID, then emits `chat.feedback` with the decision ID.
4. `50-chat.js` calls `NINO.Brain.onDecisionFeedback(decisionId, verdict)`; the policy consumes the matching pending decision rather than relying only on a global latest-question slot.
5. `brain-policy-test.js` covers repeated identical questions, rating an older turn without clearing a newer turn, one-time consumption, and pending-decision persistence across reload.

**Updated classification:** Brain Policy decision learning is source-integrated for the narrow related-vs-alternative branch and has dedicated unit coverage. This does not establish a general-purpose YES/NO decision brain, nor does it prove behavior on a packaged Android device.

### 31.2 Current specialist reachability map

| Specialist / layer | Current source evidence on main | Boundary / remaining gap |
|---|---|---|
| Thai Primary | `57-primary.js` is reached by the ordered Skills matcher; `63-adapters.js` also registers `thai.primary` | The adapter is a second interface to the same specialist; it is not evidence that the Registry routes ordinary chat. |
| Keyboard | `55-spell.js` / typo-fix path is used before the Thinker flow; `58-suggest.js` is exposed through the UI suggestion path and a `keyboard.suggest` adapter | Suggestions are proposed UI actions; they do not autonomously edit user input. Full model-quality claims need measured evaluation. |
| Fly Brain / Spiking | Since PR #286, Thinker first uses bounded synchronous `BrainRegistry.invokeSync('fly.ranker')` for eligible alternatives, validates the complete candidate permutation, and retains direct `NINO.Spiking.rerank` fallback; ChatNode binds feedback using per-turn observation IDs | This is a limited spiking-inspired ranker/policy integration, not a complete biological fly connectome or proof of improved general reasoning. |
| Brain Policy | Direct Thinker decision call and turn-scoped feedback route described above | Applies only to related-vs-alternative routing; not a universal YES/NO classifier. |
| Math | The existing Skills matcher has a deterministic arithmetic path | It is not yet a separately registered Math Brain adapter with the common Brain Registry contract. |
| MiM personal knowledge | Legacy Graph / KnowledgeStore remains the main chat knowledge path | Keep its private store isolated; registry adapters must not receive or expose it implicitly. |
| Brain Registry | `02-brain-registry.js` defines register/resolve/invoke contracts; `63-adapters.js` registers Thai Primary, Keyboard Suggest, and the local Fly ranker; `37-thinker.js` uses `invokeSync('fly.ranker')` for bounded ranking | PR #286 adds a narrow production Fly-ranking call in Thinker's legacy synchronous generator. This is not a general Brain Router or multi-specialist orchestration layer. |
| FeedbackLog | The module remains separately documented as disconnected from answer feedback | Do not connect it until event-ledger semantics and duplicate-learning behavior are specified. |
| Final-answer stream | Existing bubble behavior still animates completed answer text; draft/thinking events are distinct | The typed final-answer stream contract remains a design target until a genuine producer-to-bubble token path is verified. |

### 31.3 Safe implementation sequence

1. Preserve the current legacy chat path and its tested Brain Policy / Spiking feedback semantics.
2. Completed by PR #286: the Registry and Fly adapter are invoked through a narrow synchronous Thinker entry point, with permutation validation and direct Spiking fallback. This does not establish a general Brain Router.
3. Define the Brain Router request/response policy, task routing table, deterministic specialist precedence, abstention behavior, and timeout/cancellation rules.
4. Add Math and YES/NO adapters only after their existing source algorithms and supported input boundaries are audited and tested.
5. Add one production route behind a feature flag, compare its output against the legacy route, and preserve a fallback path that remains offline-only.
6. Keep MiM personal knowledge outside generic adapters unless a separately reviewed, explicit local-only context-reference contract is approved.

### 31.4 Evidence boundary

- This checkpoint is based on source inspection and the presence of dedicated tests in the current main tree.
- It does not claim those tests were run locally in this session; rely on exact-head CI for execution evidence.
- It does not establish APK asset correctness, Android WebView execution, ARM64 model behavior, streaming latency, or physical-device performance.
- System Map v1 is already merged via PR #222; this runtime audit is narrower and does not expand the graph's claims.
- No production code, user data, or MiM knowledge was changed in this read-only audit checkpoint.


---

## 2026-12-21 — Fly / Spiking registry adapter and Thai-safe tokenization

### Merged Fly adapter implementation (PR #278)

- `mim/engine/63-adapters.js` now registers `fly.ranker` with the `fly.rank` capability when the existing `NINO.Spiking` specialist is loaded.
- The adapter is marked `local-only`. It validates a bounded text input (2,048 characters maximum) and 2–16 unique candidate strings (240 characters maximum each).
- It delegates ranking to the existing `NINO.Spiking.rerank` implementation. It does not call `present`, `bind`, or `feedback`, so it does not train or mutate the learned Fly state. It only reads the specialist's existing local state.
- An untrained specialist preserves the caller's candidate order. Empty token input abstains. The adapter reports no calibrated confidence; the registry now preserves explicit `null` confidence rather than coercing it to numeric zero.
- Ranking is heuristic metadata only. It is not factual evidence, a truth score, or a correctness verdict. It is not yet wired into the normal chat pipeline.

### Thai and Unicode boundary correction

- `NINO.Spiking.tokensOf()` now builds bigrams from grapheme clusters rather than UTF-16 code units.
- It uses `Intl.Segmenter('th', { granularity: 'grapheme' })` when available, with a conservative fallback that keeps common combining marks, Thai vowel/tone marks, variation selectors, emoji modifiers, and zero-width-joiner sequences attached.
- Regression tests cover Thai combining marks, supplementary Unicode characters, and the fallback path without `Intl.Segmenter`.

### Contract tests and current verification boundary

- `mim/tests/fly-brain-adapter-test.js` covers local-only registry registration, learned ranking, stable untrained fallback, empty input, input bounds, duplicate rejection, unknown confidence, and zero storage writes.
- `mim/tests/spiking-test.js` covers grapheme-safe tokenization.
- The first CI attempt exposed a test-harness issue: VM-created arrays have a different realm prototype from host arrays. Assertions were normalized through JSON; this was a test-only correction, not a change to ranking behavior.
- PR #278 was merged on 2026-12-21 at merge commit `00f1dda5739e950af12aabad1ba4d90ca652fb17`; the adapter and its tests are now part of main. This historical checkpoint does not establish physical-device, ARM64, or performance results. PR #286 subsequently connects the local-only adapter to Thinker's bounded synchronous Fly-ranking path; it still does not create a general chat router or route personal MiM memory online.
- No physical Android performance claim, normal-chat integration claim, or final-answer streaming claim is made.

## PR #291 integration note (2026-12-21)

The consolidation candidate adds no new live Brain Router, provider runtime, or physical-device capability claim. Its Task Graph and Skill Intelligence changes are repository/House coordination primitives only. MiM memory remains isolated, and the distinction between source-level integration, packaged APK behavior, and physical ARM64 validation remains unchanged. PR #291 is still a proposal until its exact-head checks and review complete.


## 2026-12-21 — Current main correction after PR #286

Audit base: `aabafd5ac3b337c99b3393808430bfdc492de7b2`.

PR #286 merged at `bf0c9cf2d1f4bfd08fa697bce9d134333960329f`. Its exact head `da2ab6b78e3ff5df8dce806a3cd4d998eca4e664` had successful House, Terminal Agent browser integration, Android Static, Android local unit tests, Flux-Sim, NDS probe-engine, and NDS WASM checks; Android APK and OTA publication jobs were skipped for the PR event. The merge commit is an ancestor of the audited main SHA.

Verified current behavior:
- `mim/engine/37-thinker.js` invokes `BrainRegistry.invokeSync('fly.ranker')` in the legacy synchronous generator only for bounded eligible alternative sets; it validates that the result is a complete, unique permutation of the original candidates.
- If the registry or adapter is unavailable, asynchronous, throws, or returns an invalid ranking, Thinker retains the direct `NINO.Spiking.rerank` fallback.
- `mim/engine/63-adapters.js` exposes the local Fly ranker adapter; `mim/engine/61-spiking.js` retains bounded token/history/candidate processing and read-only ranking behavior.
- The adapter and registry do not import or upload personal MiM memory, make network calls, or write learning state as part of reranking.
- House CI includes the Brain Registry, adapter, Fly adapter, Thinker integration, and Spiking tests.

Scope remains narrow: this is one synchronous Fly-ranking route inside the existing Thinker/Graph/ChatNode architecture. It is not a general Brain Router, does not make YES/NO or Math Brain live in ordinary chat, and does not prove physical-device, ARM64, or 20-tokens/s performance.
