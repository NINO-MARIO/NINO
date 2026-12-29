# MiM — LLM-first architecture and embedded model delivery

Status: implementation contract. This document distinguishes existing code from work not yet verified.

## 1. Creator direction

MiM is to become a genuine offline personal conversational LLM system. A real language model must generate ordinary chat replies; a router, retrieval store, rule engine, or autocomplete model is not a substitute.

The creator accepts a suitable pretrained base such as Gemma, or a model fine-tuned with carefully prepared examples, provided the result is capable, usable, transparent about its base, and can run locally. The long-term goal remains a creator-directed MiM model, not a misleading rebrand of an unrelated model.

This direction is additive. Preserve existing code, local records, and user data. Do not delete or rewrite the old teach/spelling paths merely because the product direction changes. Stop making those paths the primary user experience only after the LLM route is proven and migration-safe.

## 2. Product requirements

- **No manual model handling:** users should not have to find a model file, choose a quantization, open a developer console, or press a separate download control. MiM should prepare the selected model automatically.
- **First-run consent:** before any model bytes are transferred, show the model identity, approximate download size, source/license, storage requirement, and network requirement. A user may decline or cancel.
- **Persistent cache:** verify the artifact before activation, reuse it on later launches, and do not download it again unless missing, corrupt, or deliberately updated.
- **Offline after setup:** after a successful verified load, ordinary MiM inference must work with network access disabled.
- **Size target:** aim for a model artifact no larger than 200 MB. Treat this as a strong optimization target, not a reason to ship a model that fails dialogue quality tests. Report model bytes, runtime bytes, and peak RAM separately. If a larger model is materially more useful, show the measured trade-off rather than silently lowering quality.
- **Hardware adaptation:** use the available supported CPU/GPU backend; CPU must remain a valid fallback. Never claim GPU acceleration unless runtime telemetry confirms it.
- **Real model:** do not relabel character-level autocomplete, n-gram, retrieval, or rule-based logic as a conversational LLM.

“Embedded” means the model is integrated into MiM's normal first-run and launch lifecycle. It may be packaged with the app or provisioned automatically in the background after consent; the user must not have to manage a separate model download. If the weights are not included in the installer, an initial network transfer is still technically required.

## 3. Candidate model and size/quality trade-off

The repository already lists Gemma 3 270M IT QAT GGUF, UD-IQ3_XXS, at approximately 185 MB in `js/local-llm.js`. This is a viable **size-budget baseline**, not yet an approved quality winner.

- Source: `unsloth/gemma-3-270m-it-qat-GGUF`
- Pinned candidate revision: `2381883e0c83694f8c61ade1c15072854e40208b`
- Candidate file: `gemma-3-270m-it-qat-UD-IQ3_XXS.gguf`
- Published SHA-256: `6e27702216951e83da3b93a795f2ba5bb15b7dda0adb40980b7218a788a360ee`
- Approximate artifact size: 185 MB; exact byte count must be read from the artifact metadata before adding a release manifest.
- License: Gemma Terms of Use; acceptance and redistribution conditions must be checked before packaging or redistributing.

The same 270M family has higher-quality 4-bit files around 241–253 MB. That exceeds the 200 MB target but may be preferable if evaluation shows a meaningful improvement. Google describes 270M as efficient and fine-tunable, while warning it is not intended for complex conversational use. Therefore, test Thai dialogue, instruction following, coherence, refusal/abstention, and latency before promoting it to MiM's default.

Do not choose solely by parameter count or file size. Compare at least the best under-200-MB candidate against a higher-quality reference. A tiny model that cannot hold a coherent conversation does not satisfy the product requirement.

## 4. Runtime topology

```text
User message
    |
MiM Chat / Turn Controller
    |
Brain Router
    +--> Primary Language Brain (real local conversational LLM)
    +--> Math Brain (deterministic specialist)
    +--> YES/NO Brain (YES / NO / UNKNOWN; evidence-bounded)
    +--> Fly / Spiking Brain (bounded specialist)
    +--> Private Memory Context (local, opt-in, bounded)
    |
Answer Validator
    |
MiM Chat UI / output stream
```

The LLM is the primary generator for ordinary conversation. The router only selects work; it is not the LLM. Specialists contribute bounded results and provenance. The Answer Validator may reject or request revision, but must not invent evidence.

## 5. Rust and Blood roles

- **Rust:** native execution/runtime layer for performance-sensitive work, including model/runtime bridges, bounded concurrency, downloads, and platform integration where the existing architecture supports it.
- **Blood:** verification and invariant layer for state transitions, permissions, lifecycle, conformance, differential checks, and reliability properties.
- **LLM:** the conversational model. Rust and Blood are programming languages and platform technologies, not languages to train the LLM on.

Do not replace Rust with Blood, do not treat Blood as a conversational brain, and do not force every specialist into one implementation language. Preserve existing Rust and Blood work and integrate them through explicit interfaces.

## 6. Separate training, inference, and private memory

The binding teacher, distillation, constitution-inspired judgment, real reasoning-trace, and streaming requirements are defined in [`mim/MIM_TRAINING_POLICY.md`](MIM_TRAINING_POLICY.md). That policy governs synthetic-data quality, authorized teacher use, process supervision, evaluation, and the distinction between visible work traces and private chain-of-thought. The original MiM values and hard constraints are in [`mim/MIM_CONSTITUTION.md`](MIM_CONSTITUTION.md), and the reusable GPT teacher dataset prompt is in [`research/llm/TEACHER_PROMPT_V1.md`](../research/llm/TEACHER_PROMPT_V1.md).


### Training plane

Owns licensed datasets, tokenizer/version, model configuration, fine-tuning runs, checkpoints, evaluation reports, and export artifacts. Training is an explicit development workflow and must never run unexpectedly during a user's chat.

Prefer adapting a suitable instruction-tuned base model over training a conversational LLM from random initialization under the current compute and data constraints. The optional local LoRA supervised-fine-tuning path now lives in `research/llm/workspace.py train-dialogue`: it requires an immutable model commit SHA, validates licensed chat-message JSONL, creates deterministic train/validation/test splits, masks user/system tokens from loss, records untouched-base held-out metrics before training, validation metrics for checkpoint selection, and fine-tuned held-out metrics afterward. A separate `export-dialogue` path safely merges a completed PEFT adapter and converts it through a clean, SHA-pinned llama.cpp checkout into a quantized GGUF with an exact SHA-256/byte manifest. It imports torch/transformers/accelerate/peft only when explicitly invoked. Neither training nor export has yet been run on an approved real dialogue corpus, trained adapter, or training machine. Synthetic examples produced by an AI teacher are candidate training data, not automatically correct labels; they need filtering, deduplication, provenance, and held-out evaluation.

Keep the existing NumPy character Transformer as a reproducible research exercise. It is not the production conversational trainer.

### Inference plane

Owns model discovery, first-run consent, automatic provisioning, integrity verification, loading, generation, cancellation, memory budgeting, and offline operation. Use the repository's existing model-download owner; do not add direct network fetches inside `mim/`.

The lifecycle must distinguish `not-configured`, `awaiting-consent`, `downloading`, `downloaded-unverified`, `verified`, `loaded`, `generating`, `failed`, and `unsupported`. A model being listed, downloaded, or cached is not proof that it can load or generate.

### Personal memory plane

Private user memory and chat history remain separate from model weights and training datasets. Do not upload private MiM memory, chat transcripts, credentials, device identifiers, or private files into repository datasets, CI logs, public artifacts, or general model training. Context supplied to the model must be bounded and local by default.

## 7. Existing repository evidence

- On baseline `main`, `js/local-llm.js` owns GGUF model loading and caching but ordinary MiM chat does not use it. This PR changes the module to pin the approximately 185 MB Gemma IQ3 candidate, pre-download into the existing cache, verify the actual cached bytes against SHA-256, and expose model-specific consent/auto-load APIs. The MiM bridge requests consent in chat on first use and reuses only the previously consented model cache.
- The browser GGUF path uses the repository's bundled wllama runtime. Its actual Gemma-on-device behavior and artifact integrity path must be verified before MiM relies on it.
- Android's native model path is owned by `NinoLlm.kt` and `LlmDownloadService.kt`, with pinned SHA-256 verification. Its currently catalogued models are substantially larger than 200 MB; do not add Gemma to this native catalog until the GGUF architecture, quantization type, exact byte count, and native runtime support are verified.
- On baseline `main`, ordinary MiM chat falls through to the legacy knowledge engine after specialist classification. This PR adds `mim/engine/73-language-brain-bridge.js` before the unchanged specialist bridge, so Math and evidence-bounded YES/NO remain specialist routes while ordinary chat uses the local Language Brain, with bounded recent-turn context, cancellation, stale-turn protection, and fail-closed behavior instead of silently falling back to the legacy knowledge engine. Exact-head CI and real-device inference are still required.
- `mim/engine/40-language.js` is a character n-gram adapter, not a conversational model.
- `research/llm/` contains NumPy research implementations and a reproducible workspace around a character-level Transformer. These experiments do not establish instruction-following dialogue training or production export.
- Legacy teach, self-study, spelling, and knowledge paths remain in source and may contain user data. Do not erase them. They must not remain the primary ordinary-chat experience after the new LLM path is proven.

## 8. Integration sequence

1. Preserve the current PR #540 training-workspace work and correct its architecture contract to this Rust/Blood and model-size direction.
2. Reuse the existing `NINOLocalLLM` downloader/cache owner; expose a narrow MiM adapter rather than adding a second downloader.
3. Load the local model module on the MiM page without downloading weights at page load.
4. On the first MiM chat, present one clear first-run consent prompt; after consent, automatically provision and load the selected model. On later launches, silently reuse only the previously consented, verified cache.
5. Route ordinary chat through the local Language Brain. Preserve the existing specialist path for Math and YES/NO, with explicit request ownership, cancellation, and stale-turn suppression.
6. Keep the model's system prompt and output validation appropriate for MiM; do not leak NINO code-mode rules into ordinary conversation.
7. Add tests for consent, automatic resume, offline reload, missing/corrupt model, cancellation, context bounds, Thai dialogue, ordinary-chat routing, and ordered incremental token streaming. The MiM bridge now forwards native and bundled-wllama stream events into the chat bus; the UI consumes validated request-scoped events and buffers incomplete Thai grapheme clusters. This is implementation evidence only: exact-head CI, real model generation, and supported-device verification are still required. A backend that returns only a completed response must remain labelled non-streaming.
8. The optional reproducible LoRA dialogue fine-tuning and pinned GGUF export commands are implemented in `research/llm/workspace.py`. Next, execute them only with a separately approved licensed dialogue corpus and suitable training machine, then compare the exported model against the under-200-MB GGUF baseline. The real training run, export, and runtime load remain unverified.
9. Promote a candidate only after real model-load and dialogue-evaluation evidence on supported Android/browser targets. Keep the previous working path reversible and preserve user data.

## 9. Acceptance criteria

MiM is complete only when all of these are demonstrated against an exact repository revision and a real model artifact:

- Ordinary chat is generated by a real conversational LLM through MiM's primary route.
- Users do not need to locate, choose, or manually download model files.
- First-run transfer is explained and consented; later launches reuse the verified cache.
- The selected model artifact is at or below 200 MB, or a documented quality evaluation justifies a measured exception.
- A fresh installation can provision the model, load it, and answer a Thai conversation; subsequent inference works offline.
- The model's source, license, revision, quantization, SHA-256, exact byte count, and runtime compatibility are pinned.
- CPU fallback works; GPU use is claimed only when confirmed.
- Math and YES/NO specialists remain independent and evidence-bounded; personal memory is not silently shared with training or tools.
- Cancellation, low-memory, corrupt artifact, retry, and reload tests pass.
- Existing user data remains intact and no private chat content is silently uploaded or overwritten.

Until these gates pass, report the work as partial. A design document, model catalogue entry, or mocked test is not proof of a working embedded conversational model.
