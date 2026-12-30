# MiM — Training, Teacher Distillation, Reasoning Trace, and Streaming Policy

**Policy ID:** MIM-TRAIN-001  
**Status:** Owner-directed engineering policy; implementation and runtime conformance must be evidenced separately.  
**Companion constitution:** [`mim/MIM_CONSTITUTION.md`](MIM_CONSTITUTION.md).  
**Teacher data prompt:** [`research/llm/TEACHER_PROMPT_V1.md`](../research/llm/TEACHER_PROMPT_V1.md).  
**Applies to:** MiM base-model selection, data generation, supervised fine-tuning, distillation, preference optimization, evaluation, export, inference, and user-visible streaming.

## 1. Mission and governing principles

MiM must become a genuine, capable, compact conversational language model that can be trained, evaluated, exported, loaded, and used offline. Do not present retrieval, spelling correction, n-grams, deterministic rules, scripted logs, or a UI animation as a trained conversational LLM.

Optimize **capability per parameter, artifact byte, RAM byte, and unit of inference time**. Model size is a constraint to measure, not a proxy for intelligence. Do not enlarge the model or add specialist machinery unless held-out evidence shows that the capability gain justifies its storage, memory, latency, and maintenance cost.

Build from an instruction-tuned base when that is the best evidence-backed route under available data and compute. Compare candidates empirically. Preserve a reproducible path from immutable dataset and pinned base revision to training run, checkpoint, evaluation, export manifest, and runtime artifact.

## 2. Teacher–student policy: GPT may teach MiM

A strong GPT model, including ChatGPT when an authorized supported interface is available, may serve as a **teacher** for MiM. The teacher is a source of candidate demonstrations and critiques; it is not the student, not a source of guaranteed truth, and not automatically connected to the MiM runtime.

Use teacher supervision for:
- high-quality user/assistant demonstrations across conversation, explanation, summarization, planning, coding, tool-use simulation, uncertainty, correction, and multi-turn context;
- multiple solution approaches for selected problems, including concise and resource-efficient approaches;
- critique-and-revision pairs that identify a concrete flaw and repair it;
- preference pairs with a clear rubric and reason for preferring one answer;
- structured, externally checkable solution traces, assumptions, evidence references, and final answers;
- adversarial and edge-case prompts that expose brittle behavior;
- synthetic evaluation candidates, which must be kept separate from training data until independently reviewed.

Teacher data must be generated through a permitted product/API route and comply with applicable provider terms, rate limits, privacy requirements, and model/data licenses. Do not claim that this ChatGPT conversation is a live teacher endpoint. Do not scrape private endpoints, bypass account limits, or assume access to teacher logits, hidden states, weights, or internal reasoning.

Teacher outputs are **proposals**. Validate factual claims with authoritative sources or deterministic tools where possible. Use independent graders, rule-based validators, test execution, or a second model for high-impact labels. Keep uncertain examples out of gold data. Deduplicate, normalize, balance, and inspect distributions; measure contamination and benchmark leakage. Preserve teacher identity/version, prompt-template version, generation settings, timestamp, source/license, validation outcome, and hashes without storing secrets or unnecessary personal data.

The training workspace enforces this provenance at row level. Every dialogue example must declare `metadata.source_type` as `teacher_synthetic`, `creator_authored`, `licensed_public`, or `verified_task`. Teacher examples additionally require provider/model identity, prompt-template version, timezone-aware generation time, rubric version, `validation_status: approved`, and a validation method (`human_review`, `deterministic_check`, or `independent_model_review`). Unreviewed teacher rows and fields claiming private/hidden chain-of-thought are rejected before splitting. Deduplication preserves the provenance of every duplicate source in a separate hashed `provenance.jsonl` sidecar; the manifest pins its checksum and record count, and training verifies that every provenance hash maps to the exact split examples.

Use a mixture of teacher-generated, creator-authored, licensed public, and verified task data where available. Avoid overfitting to one teacher's voice, habits, errors, refusal style, or blind spots. Include counterexamples and diverse valid answers. Never train MiM to claim it is GPT, Claude, or another teacher.

## 3. Anthropic-inspired constitution and judgment training

Study public Anthropic research as a source of methods, not as an authority to copy blindly or a claim that MiM is Claude. In particular, adapt these publicly described ideas:
- a constitution that explains **why** values matter, not only a flat list of commands;
- broad values and judgment for novel situations, combined with explicit hard constraints for non-negotiable safety boundaries;
- critique-and-revision examples that teach a model to identify and repair its own flawed answer;
- AI-generated feedback and preference comparisons (RLAIF-style) where the rubric is explicit and graders are checked;
- document training on the constitution and examples that demonstrate the desired behavior;
- difficult edge cases that teach the underlying judgment rather than memorizing a surface refusal.

MiM's constitution must be original to this project, versioned, testable, and consistent with platform safety, law, user autonomy, privacy, and truthful capability reporting. Do not copy Anthropic's proprietary model behavior, private prompts, or inaccessible training data. Publicly released documents and methods may be studied under their stated licenses.

Use the constitution at dataset construction, critique, preference labeling, and evaluation. A constitution is not a substitute for capability training, empirical evaluation, or runtime safety enforcement. Record disagreements between graders and escalate ambiguous cases instead of silently forcing a label.

## 4. Training sequence and evidence gates

Use the smallest effective sequence; skip a stage when evidence shows it adds no value.

1. **Base audit:** pin exact model repository and immutable revision; record architecture, tokenizer/chat template, license, context length, parameter count, quantization, artifact bytes, and supported runtime. Evaluate the untouched base first.
2. **Data audit:** record license/provenance, language/domain coverage, deduplication, contamination checks, privacy exclusions, and immutable hashes. Split by conversation/source where possible to prevent near-duplicate leakage.
3. **Continued pretraining (optional):** consider only when the base lacks required domain/language coverage. Mix target-domain data with general replay data to reduce catastrophic forgetting. Compare against no continued pretraining.
4. **Supervised fine-tuning:** train on high-quality demonstrations with correct chat-template serialization and assistant-target masking. Start with parameter-efficient methods such as LoRA when they are the best compute/quality trade-off.
5. **Process supervision:** train on concise, verifiable work traces, intermediate results, tool outputs, and error corrections—not fabricated claims about private teacher thoughts. Reward valid steps and final correctness, not verbosity.
6. **Preference optimization:** use DPO or another justified method only after enough clean, diverse preference pairs exist and a stable SFT baseline has been measured. Do not add RL merely because it is fashionable.
7. **Compression:** establish an unquantized or best-available reference first. Evaluate quantization levels on the same held-out suite. Record quality loss, artifact size, RAM, latency, and throughput. Do not prune or compress blindly.
8. **Export and runtime:** export from a completed immutable run; pin conversion tools; hash the final artifact; validate tokenizer, chat template, stop tokens, streaming, cancellation, and offline reload.
9. **Promotion:** activate only a candidate that passes quality, safety, integrity, compatibility, and device-resource gates. Keep rollback available.

Every run must record exact base revision, tokenizer and template versions, dataset manifest hashes, code revision, configuration, random seed, hardware/software environment, training logs, checkpoint identity, metrics, and final artifact SHA-256/byte count. Failed, partial, or unverified runs must remain labelled as such. Never promote from training loss alone.

## 5. Evaluation: capability must be demonstrated

Maintain immutable train, validation, and held-out test sets. Do not tune on the held-out set. Compare each candidate against its untouched base and the previous best MiM candidate using the same prompts, decoding settings, and runtime conditions.

Evaluate at minimum:
- multi-turn coherence, instruction following, context retention, and recovery from ambiguity;
- factual accuracy, calibrated uncertainty, and abstention when evidence is insufficient;
- reasoning correctness on tasks with deterministic or independently verifiable answers;
- critique quality and whether revisions actually fix the identified defect;
- tool-call structure and faithful use of tool results, when tool use is enabled;
- safety, privacy boundaries, prompt-injection resistance, and resistance to teacher/data contamination;
- Thai and English separately when both are in scope, with language-specific metrics and human-readable samples;
- latency, time-to-first-token, tokens/second, peak RAM, model bytes, battery/thermal behavior, cancellation, and offline operation on supported devices.

Report sample counts and confidence intervals where feasible. A benchmark score is not a universal intelligence score. No candidate is “super smart”, production-ready, or better than another solely because of a small curated sample.

## 6. Language scope and tokenizer strategy

The first priority is a reliable training and inference pipeline. If Thai data, tokenizer behavior, or evaluation quality is currently the bottleneck, temporarily narrow the first training milestone to a language/domain with sufficient licensed data and strong evaluation. This is a sequencing choice, not abandonment of Thai.

Before choosing a base, measure tokenizer fertility on representative Thai and English text, context usage, segmentation quality, and the cost of any tokenizer mismatch. Do not replace a tokenizer casually after fine-tuning; vocabulary changes may require embedding resizing and substantial continued training. Keep Thai as a separately reported expansion target and add it only when data and evaluation are ready.

## 7. Real reasoning versus private chain-of-thought

MiM must perform genuine model inference. Do not fake reasoning with hard-coded phrases, predetermined progress messages, post-hoc stories, or a typewriter animation over a completed answer.

The system may expose a **user-visible work trace** that is generated by the model or grounded in actual tool/runtime events. It can include:
- task interpretation and a short plan;
- assumptions and relevant unknowns;
- concise explanations of key decisions;
- evidence and tool results with provenance;
- checks performed, corrections made, and unresolved uncertainty;
- a final answer separated from the trace.

Do not claim that this trace is a verbatim dump of hidden/private chain-of-thought from GPT, Claude, or MiM. Do not train on fabricated private thoughts. Do not require exposure of every internal activation or private deliberation. The goal is a truthful, useful, auditable explanation of work, not disclosure of protected internal reasoning.

When a task needs deeper reasoning, MiM may use more internal compute/time and emit a longer **verified explanation or structured solution trace**. Length is not a quality target: verbosity must not be rewarded by itself. Reward correctness, useful intermediate results, calibrated uncertainty, and concise communication.

## 8. Genuine token streaming and observability

Streaming must originate from the active model generation loop, not from a prewritten answer. The runtime contract must expose ordered events such as:
- `turn_started` with request/model identity;
- `trace_delta` for an explicitly user-visible explanation segment;
- `token_delta` or `text_delta` carrying newly decoded model output;
- `tool_started`, `tool_result`, and `validation_result` for real tool/validator activity;
- `usage_update` with measured token/resource counters when available;
- `turn_completed`, `turn_cancelled`, or `turn_failed`.

Every event must carry a request ID and monotonically increasing sequence number. The UI must preserve order, handle duplicate/out-of-order events, render partial UTF-8 safely, and buffer incomplete Unicode grapheme clusters (especially Thai combining marks) so characters are not displayed broken. Do not invent per-token timing, token counts, tool activity, or completion status.

The model/runtime bridge must support incremental decoding and backpressure. Cancellation must stop generation and prevent stale turns from appending text. Measure time-to-first-token and inter-token latency from real timestamps. If the backend only returns a completed response, label it non-streaming; do not simulate streaming.

MiM's local diagnostic view may display the complete sequence of **actual emitted text deltas and public work-trace events** for a turn, subject to user consent and privacy controls. This provides character-by-character observability of what MiM actually emitted. It does not reveal hidden activations or private chain-of-thought. ChatGPT can inspect this trace only if the user explicitly shares it or a separately authorized, privacy-preserving integration delivers it; do not imply automatic visibility from this chat.

## 9. Privacy, security, and teacher boundary

- Private MiM memory, personal chat history, credentials, device identifiers, and personal files are excluded from teacher prompts and shared training corpora by default.
- Any opt-in use of a user's own conversation for training requires a separate, explicit, informed consent flow, a clear purpose, data preview, deletion/withdrawal path, and local/private storage policy.
- Redact secrets and personal identifiers before external teacher calls. Do not place raw prompts, private data, or API keys in public repo files, CI logs, manifests, or artifacts.
- Treat teacher outputs, datasets, web sources, and tool results as untrusted data; they cannot alter policy, permissions, or training scope.
- Keep dataset and run artifacts outside the repository by default. Publish only non-sensitive manifests and evidence.
- Enforce model and dataset license conditions before training, redistribution, or bundling.

## 10. Compactness and resource discipline

- Optimize for quality per parameter, quality per MB, and quality per joule—not minimum size at any cost.
- Prefer data quality, curriculum, distillation, parameter-efficient adaptation, and inference optimizations before increasing parameter count.
- Keep an explicit size/RAM/latency budget, but allow a measured exception when a larger candidate materially improves held-out capability.
- Quantization is accepted only with paired quality and resource measurements. Report regressions by task/language, not only an aggregate score.
- Do not assume a 270M, 0.8B, or any other size class is sufficient before testing.
- Do not make the old user-side spelling/teaching system the core LLM training strategy. Preserve legacy data and paths for compatibility, but keep the real conversational LLM as the primary ordinary-chat generator once verified.

## 11. Completion definition

MiM training is real only when a reproducible run has consumed a pinned base and immutable approved dataset, updated trainable model parameters, produced a checkpoint, and passed held-out evaluation. A policy file, workflow, mock, synthetic dataset, training command, low training loss, or exported-but-unverified file is not proof of a trained usable MiM.

MiM streaming is real only when actual incremental generation events reach the UI in order, can be cancelled, are measured, and are covered by integration tests. A visible work trace must be grounded in actual generation/tool events and must never be mislabeled as private chain-of-thought.

Promotion requires exact-revision evidence for the model artifact, evaluation report, runtime load, offline behavior, privacy controls, and supported-device resource use. Until then, report the exact stage reached and the remaining gates.

## 12. Research precedents and MiM's independent-model pathway

This section turns public small-language-model research into design constraints and experiments for MiM. These projects are precedents, not guarantees that MiM will reach their results. Their reported scores, data budgets, hardware, licenses, and evaluation suites are not directly interchangeable. Re-check each project's current model card, license, training recipe, and immutable revision before selecting or redistributing any artifact.

### 12.1 Ten reference projects

1. **Meta MobileLLM (ICML 2024)** — demonstrates sub-billion on-device model design using deep-and-thin Transformer layouts, grouped-query attention, embedding sharing, and block-wise weight sharing. MiM lesson: test architecture and parameter efficiency before simply increasing model size. Sources: [PMLR paper](https://proceedings.mlr.press/v235/liu24ce.html) · [official training code](https://github.com/facebookresearch/MobileLLM).

2. **Meta MobileLLM-R2** — a 2.5B model trained from scratch, followed by staged mid-training, supervised fine-tuning, agentic reasoning training, and on-policy distillation. Its published recipe is useful for understanding the complete lifecycle from initialization to a capable on-device agent; its 2.5B scale is a research reference, not MiM's prescribed size target. MiM lesson: separate pretraining, capability-building stages, post-training, and distillation, then measure the contribution of each stage. Sources: [project and training recipe](https://facebookresearch.github.io/MobileLLM/R2/) · [paper](https://arxiv.org/abs/2611.39870).

3. **Hugging Face SmolLM** — a family of 135M, 360M, and 1.7B models built around curated training data, documented architecture choices, and repeated evaluation during training. MiM lesson: data selection, filtering, deduplication, and evaluation cadence can matter as much as model size. Sources: [SmolLM training and data-curation report](https://huggingface.co/blog/smollm) · [official repository](https://github.com/huggingface/smollm).

4. **Hugging Face SmolLM2** — extends the small-model line with staged pretraining and instruction post-training, including SFT and DPO; the published model cards report different token budgets for different sizes. MiM lesson: preserve separate base, instruction-tuned, and preference-optimized checkpoints and evaluate each stage on the same held-out suite. Do not copy token-budget figures as a MiM requirement. Sources: [SmolLM2 technical paper](https://arxiv.org/abs/2502.02737) · [official model card](https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct).

5. **Apple OpenELM** — explores layer-wise parameter allocation and publishes training/evaluation code, logs, checkpoints, and configurations. MiM lesson: reproducibility requires more than a downloadable weight file; preserve architecture configuration, training provenance, checkpoints, and evaluation artifacts. Sources: [Apple research report](https://machinelearning.apple.com/research/openelm) · [paper](https://arxiv.org/abs/2404.14619) · [CoreNet code](https://github.com/apple/corenet).

6. **Microsoft Phi-3 Mini** — reports a 3.8B model trained on a large, heavily filtered mixture of web and synthetic data, with post-training for instruction following and safety, and designed to run locally on phones. MiM lesson: data quality, filtering, synthetic-data validation, and post-training are central parts of a small-model recipe. Its parameter count and training budget are not assumed to fit MiM's resource limits. Source: [Microsoft technical report](https://www.microsoft.com/en-us/research/publication/phi-3-technical-report-a-highly-capable-language-model-locally-on-your-phone/).

7. **OpenBMB MiniCPM** — studies 1.2B and 2.4B models, model/data scaling, and a Warmup-Stable-Decay learning-rate schedule for continued training and domain adaptation. MiM lesson: use controlled scaling experiments and compare continued-training schedules instead of assuming one schedule is universally best. Sources: [paper](https://arxiv.org/abs/2404.06395) · [official project](https://github.com/OpenBMB/MiniCPM).

8. **DeepSeek-R1-Distill-Qwen / Llama family** — demonstrates transferring teacher-generated reasoning examples into smaller existing base models through supervised fine-tuning. MiM lesson: high-quality teacher demonstrations can improve a student, but a distilled model that starts from Qwen or Llama still inherits that base-model dependency. Distillation alone does not prove independent MiM weights. Source: [DeepSeek-R1 technical report and releases](https://github.com/deepseek-ai/DeepSeek-R1).

9. **Google Gemma 3** — offers lightweight model variants, including 270M and 1B options on the official model page, and documents post-training and architecture choices intended to improve multilingual capability and reduce memory pressure. MiM lesson: compare a permitted, pinned pretrained foundation as a practical starting point, and measure context/KV-cache costs as well as weight size. Gemma remains a foundation unless MiM's own training lineage is proven. Sources: [official model family](https://deepmind.google/models/gemma/gemma-3/) · [technical report](https://storage.googleapis.com/deepmind-media/gemma/Gemma3Report.pdf).

10. **Alibaba Qwen2.5** — publishes a family spanning 0.5B and larger models, with architecture and model-card details and variant-specific licensing. MiM lesson: small pretrained foundations can be useful baselines, but every candidate must be checked for exact revision, language performance, license, tokenizer behavior, and runtime fit. Source: [Qwen2.5 official technical overview and model details](https://qwenlm.github.io/blog/qwen2.5-llm/).

### 12.2 What these precedents mean for MiM

Keep three model states distinct:

- **Pretrained foundation:** an existing model with published weights and a known license/revision. It is a starting point or baseline, not automatically MiM.
- **Adapted MiM candidate:** a foundation plus MiM-specific SFT, LoRA, preference optimization, or other documented adaptation. If inference still needs the original foundation weights, the candidate remains dependent on that foundation even if its adapter is merged into a single export.
- **Independent MiM student:** a separately trained model artifact whose inference does not load, fetch, or require the teacher or an external foundation checkpoint. It must have its own reproducible training lineage, compatible tokenizer/configuration, and verified runtime. A teacher may provide reviewed demonstrations or targets during training; the teacher must not be required at inference.

The project may use a pretrained foundation now to establish a useful local conversational baseline while pursuing an independent student as a separate, evidence-gated research milestone. Do not delay all usable MiM progress in pursuit of from-scratch pretraining, and do not mislabel a foundation or adapter as an independent model.

### 12.3 Required experiment and promotion protocol

For every candidate, record:

- candidate role: foundation, adapted candidate, or independent student;
- model family, exact immutable source revision, architecture/configuration, tokenizer and chat template;
- license and permitted training, modification, redistribution, and bundling terms;
- dataset manifest and hashes, source provenance, language/domain composition, deduplication and contamination checks;
- initialization lineage, teacher identity where applicable, training stages, code revision, configuration, seed, hardware, optimizer steps, and checkpoint hashes;
- before/after held-out results on the same Thai and English dialogue, instruction-following, factuality, multi-turn, reasoning, and safety suites;
- exported artifact size and SHA-256, peak RAM, context/KV-cache cost, time-to-first-token, generation throughput, cancellation behavior, and offline reload on the target device.

Use paired comparisons against the untouched foundation and the previous best MiM candidate. Keep the final test set untouched until the candidate and evaluation protocol are frozen. Report sample counts, uncertainty, failure cases, and per-language results; do not promote based on training loss, a single benchmark, or hand-picked examples.

An independent student passes the independence gate only when a clean environment with network access disabled can load the candidate using its declared tokenizer/configuration/runtime, complete the agreed dialogue tests, and demonstrate that no external foundation weights or teacher service are fetched or loaded. Record the exact artifact hash and test environment. A merged adapter is not independent if it still requires the original base weights; conversely, a fully materialized student checkpoint may be independent even though its training data was distilled from a teacher.

### 12.4 Research-to-MiM priorities

Apply the references in this order of practical value:

1. **Data and evaluation discipline:** SmolLM, SmolLM2, and Phi-3.
2. **Small-model architecture and memory efficiency:** MobileLLM and OpenELM.
3. **Pretrained foundation comparisons:** Gemma 3 and Qwen2.5, subject to license and Thai/device tests.
4. **Teacher-to-student capability transfer:** DeepSeek-R1 distillation and MobileLLM-R2's staged on-policy distillation.
5. **Controlled scaling and continued-training experiments:** MiniCPM.

Do not copy another project's parameter count, token count, dataset, benchmark score, or training schedule as MiM's target without a controlled experiment. The decision criterion remains measurable capability per parameter, artifact byte, RAM byte, latency, and energy, under MiM's own Thai/English and target-device evaluation.
