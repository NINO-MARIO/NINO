# MiM — LLM-first architecture and training workspace

Status: architecture contract and implementation sequence. This document does not claim that a conversational model has already been trained or embedded.

## 1. Creator direction

MiM is to become a genuine offline personal conversational LLM system. The LLM being developed by the creator is the primary Language Brain. MiM must not be represented as a rule-based knowledge manager, a retrieval-only chatbot, or a wrapper around an unrelated ready-made model.

This direction is additive. Existing systems that were built under earlier interpretations remain in the repository and are not removed or rewritten merely because the target has changed. New orchestration must coexist with them, preserve stored user data, and migrate behavior only after replacement paths are proven.

## 2. Target runtime topology

```text
User message
    |
MiM Chat / Turn Controller
    |
Brain Router
    +--> Primary Language Brain (creator's trained LLM; local/offline)
    +--> Math Brain (deterministic specialist)
    +--> YES/NO Brain (trained specialist; YES / NO / UNKNOWN)
    +--> Fly / Spiking Brain (specialist signal or pattern work)
    +--> Memory Context (private, local, opt-in, bounded)
    |
Answer Validator
    |
Language Output / streaming
    |
MiM Chat UI
```

The router selects and coordinates specialists; it is not itself the language model. Specialist results remain attributable and cannot silently replace the primary LLM. The Answer Validator checks structure, provenance, unsupported claims, and task-specific constraints before output.

## 3. Separate the three planes

### Training plane

Owns datasets, tokenizer/vocabulary, model configuration, training runs, checkpoints, evaluation reports, and export artifacts. Training is an explicit development workflow; it must not run unexpectedly while a user is chatting.

### Inference plane

Owns model discovery, consent-aware first download where needed, integrity verification, loading, generation, cancellation, memory budgeting, and offline operation. Once the model is cached and verified, inference must not require a network connection.

### Personal memory plane

Owns private user memory and any user-controlled local context. It is separate from training datasets and model weights. Do not upload personal memory, chat transcripts, credentials, device identifiers, or private files into repository datasets, CI logs, public artifacts, or general model training.

## 4. Model lifecycle contract

1. Discover the configured MiM model manifest and compatible runtime.
2. If the creator's model artifact is not present, explain the required size, source, license, and network transfer; ask for consent before the first download.
3. Download only through the repository's existing approved model-download owner. Do not add direct network fetches inside `mim/`.
4. Verify the complete artifact against a pinned SHA-256 and manifest metadata before making it loadable.
5. Load through the supported browser or Android native backend; report unsupported hardware/runtime honestly.
6. Cache the verified artifact persistently. Subsequent launches should detect and reuse it without asking the user to download it again.
7. Inference after successful caching must work offline. Network fallback is disabled unless separately enabled by the user.
8. On corruption, incompatible format, memory exhaustion, cancellation, or missing weights, fail closed and preserve the previous working model.

A model being listed, downloadable, or cached is not proof that it can load or generate. Report these states separately: `not-configured`, `not-downloaded`, `downloaded-unverified`, `verified`, `loaded`, `generating`, `failed`, and `unsupported`.

## 5. Training workspace contract

A real training run must be reproducible and produce durable evidence:

- Dataset manifest: immutable version, source/license/provenance, language coverage, deduplication report, and train/validation/test split.
- Tokenizer: versioned vocabulary and deterministic encode/decode tests. Character-level research models remain experiments, not assumed production tokenizers.
- Model config: architecture, parameter count, context length, precision, seed, and runtime requirements.
- Trainer: actual forward/loss/backward/optimizer steps; no simulated progress bars or fake checkpoints.
- Checkpoints: resumable optimizer/model state, step, seed, dataset fingerprint, and config fingerprint.
- Evaluation: held-out loss/perplexity plus task evaluations for Thai/English dialogue, instruction following, factual abstention, context retention, and regression tests.
- Export: a documented inference format with tokenizer, model config, weights, checksum, and compatibility metadata.
- Promotion gate: a model cannot become MiM's primary Language Brain until export, load, generation, offline, cancellation, and regression gates pass.

Pretraining, supervised fine-tuning, and specialist training are distinct run types and must not be conflated. A routing dataset is not a language-model corpus. A model-generated answer is not automatically a gold label.

## 6. Specialist model contracts

- **Language Brain:** creator-developed conversational LLM; primary generator.
- **Math Brain:** retain deterministic arithmetic as the trusted baseline; learned math models may propose but must not override verified calculation.
- **YES/NO Brain:** separate trained decision model with exactly three outcomes: YES, NO, UNKNOWN. Missing, conflicting, malformed, or insufficient evidence must produce UNKNOWN. A model verdict is not source authentication.
- **Fly / Spiking Brain:** separate specialist with a bounded input/output contract; do not force its representation into the Language Brain.
- **Answer Validator:** independent validation stage. It may reject or request revision; it must not fabricate supporting evidence.

All specialists use a shared versioned request/response envelope with request ID, task, model/version, status, value, evidence/provenance, cancellation, and bounded metrics. No shared personal memory by default.

## 7. Ruch and Blood language support

The architecture reserves tokenizer, parser/codec, dataset adapters, and model adapters for both Ruch and Blood. Their actual syntax, semantics, compiler/runtime, and intended role must be sourced from their authoritative specifications before implementation. Do not silently reinterpret Ruch as Rust or Blood as a replacement for the LLM.

Blood's existing verification role remains useful for invariants, state transitions, conformance, lifecycle, and differential checks. It is not treated as a conversational model or as a replacement for Rust's existing runtime responsibilities.

## 8. Current repository evidence and limits

- `research/llm/` contains NumPy research implementations, including autodiff and configurable Transformer training. Existing notes describe small, domain-limited corpora and character-level experiments. These are valuable foundations but are not yet a production conversational LLM.
- Existing character, cluster, n-gram, and transformer weights in `mim/` serve autocomplete/research paths; they must not be relabeled as a chat model.
- `js/local-llm.js` owns existing GGUF download/runtime paths. Its currently documented model choices are external models and are not the creator's own trained weights.
- Existing Brain Registry, Router, Model Room, Specialist Dispatcher, YES/NO Brain, and specialist chat bridge provide partial orchestration contracts. They do not yet prove that the primary chat path invokes a creator-trained LLM.
- Legacy user-taught knowledge, spelling assistance, and learning UI exist. This document does not authorize deleting their code or stored data. The new LLM-first path must be implemented alongside them first; any later UI retirement must preserve data and be explicitly migration-safe.

## 9. Delivery sequence

1. **Inventory and freeze compatibility:** identify every MiM entry point, legacy data key, chat route, model API, native bridge, loader order, and test. Do not modify private user data.
2. **Training workspace:** create versioned dataset/config/run/checkpoint/evaluation/export contracts and connect the real NumPy trainer where appropriate. Mark limitations of available compute and corpus.
3. **Model interface:** define a provider-neutral local Language Brain API with streaming, cancellation, bounded context, structured errors, and capability reporting.
4. **Inference integration:** connect the creator's exported artifact to the existing approved download/cache owner and supported inference backend; do not claim integration before a real artifact exists.
5. **MiM primary route:** add an additive LLM-first route. Keep specialists as supporting brains and preserve legacy fallback during staged rollout.
6. **Validator and evaluation:** test routing, Thai/English dialogue, hallucination/UNKNOWN behavior, context limits, cancellation, privacy, model corruption, and offline reload.
7. **Cutover:** only after end-to-end evidence, make the creator's LLM the default Language Brain. Keep a reversible compatibility path and never erase legacy knowledge.

## 10. Acceptance criteria

The work is complete only when all of the following are demonstrated against an exact repository revision and a real model artifact:

- A model produced by the creator's training pipeline has a reproducible dataset/config/checkpoint lineage.
- Exported weights and tokenizer load through MiM's real inference backend.
- A fresh install asks for consent before a first network download; subsequent launches reuse the verified cache.
- After first successful download, MiM can generate a conversational answer with network disabled.
- The primary chat route actually calls this model and streams its output.
- Math, YES/NO, and Fly specialists can be invoked independently without leaking private memory.
- The validator can reject malformed or unsupported outputs and preserve UNKNOWN.
- Cancellation, low-memory, corrupted artifact, retry, and reload tests pass.
- Existing user-taught data remains intact and is not silently uploaded or overwritten.

Until these criteria pass, status must remain partial or planned rather than complete.
