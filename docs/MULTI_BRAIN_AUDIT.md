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

The current evidence does not prove that Spiking feedback/learning is called from the ordinary chat feedback path.

### 3. FlyBrain data and policy modules

- `mim/data/flybrain-neuropil.js` declares 78 neuropil records with `id`, `pre`, and `post` values.
- `mim/engine/59-brain-stats.js` exports `NINO.BrainStats.compute`.
- `mim/engine/60-brain-policy.js` exports `NINO.Brain` with `decide`, `onFeedback`, `state`, `oracleReply`, `statsReply`, `priors`, and `weights`.
- The policy source reads FlyBrain records, stores its own learned state, and uses the statistics module for stats replies.
- The policy header describes its own learning and decision behavior, but no confirmed ordinary chat call site for `NINO.Brain.decide` or `NINO.Brain.onFeedback` has yet been established.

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
