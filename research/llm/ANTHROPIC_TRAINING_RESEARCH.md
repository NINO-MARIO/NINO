# MiM training research: Anthropic methods and open-source routes

**Status:** Research synthesis for implementation decisions; not evidence that MiM has been trained.
**Reviewed:** 2026-12-30
**Scope:** Public Anthropic training disclosures, OpenThai-SystemOne, and open-source training/evaluation frameworks.

## 1. What to learn from Anthropic

Anthropic's public materials describe a training system rather than one magic fine-tuning method. MiM should borrow the experimental structure, not copy Claude's private data, prompts, weights, or inaccessible infrastructure.

### 1.1 Constitution as both target and training material

Anthropic's December 2026 Constitution v2 is published under CC0 1.0. Anthropic says the constitution has two roles: define the intended character/behavior and contribute to training. They train models to predict and understand the constitution, and use constitution-derived documents and targeted examples during training.

**MiM adaptation**
- Maintain the original, versioned MiM Constitution in [MIM_CONSTITUTION.md](MIM_CONSTITUTION.md). Version 0.1 is a draft for owner review and is not yet approved as training data.
- Use it to author SFT examples, critique-and-revision pairs, preference rubrics, and held-out behavioral evaluations.
- Do not treat the constitution as a replacement for factual training, capability evaluation, privacy controls, or runtime safety checks.
- Keep every training example's provenance, rubric version, validation result, and content license.

### 1.2 Constitutional AI: critique, revision, and AI feedback

The original Constitutional AI work describes a supervised phase in which a model critiques and revises responses against written principles, followed by an AI-feedback preference phase (RLAIF). This can reduce reliance on large volumes of human preference labels, but the AI-generated labels remain fallible and require checks.

**MiM adaptation**
- Generate a first answer, a short critique tied to explicit criteria, and a revised answer.
- Store only the observable answer, concise critique, cited evidence/check result, and revision. Do not target hidden private chain-of-thought.
- Validate factual claims with deterministic tools, authoritative sources, tests, or a separate reviewer.
- Keep disagreement/uncertainty out of gold labels instead of forcing a convenient answer.

### 1.3 Capability training and behavior shaping

Anthropic's public alignment-training overview describes pretraining, then SFT on model transcripts and alignment documents, followed by RL. It describes two RL phases: a longer capability-focused phase and a shorter phase focused on behavior and communication. Reward sources include programmatic checks, narrow penalties, LLM graders, and a preference model. Anthropic also notes that broad LLM-grader rewards are less robust under heavy optimization and can be exploited.

**MiM adaptation**
- First establish capability baselines with programmatically checkable tasks.
- Keep behavior/alignment objectives separate from capability objectives so a style reward cannot hide a capability regression.
- Use executable checks for math, code, schemas, and tool contracts wherever possible.
- Use LLM graders only with written rubrics, calibration examples, disagreement audits, and adversarial reward-hacking tests.
- Do not begin RL until the SFT baseline, reward checks, and evaluation suite are stable.

### 1.4 Documents and targeted examples

Anthropic reports training on documents created to shape model behavior, including constitution-based documents, and generating targeted examples for desirable behavior.

**MiM adaptation**
- Create compact, versioned training documents that explain why a rule exists and show both correct and incorrect applications.
- Balance ordinary cases, edge cases, counterexamples, and situations where the right action is to abstain.
- Test generalization on unseen scenarios rather than merely checking that the model repeats the document.

### 1.5 Interpretability and oversight

Interpretability research can help investigate model behavior, but feature visualizations or attribution graphs are partial evidence, not a complete explanation of a model's internal computation.

**MiM adaptation**
- Start with observable probes: controlled input changes, option-order permutations, ablations, calibration curves, and failure clusters.
- Add mechanistic interpretability only when it answers a concrete question and can be independently checked.
- Do not equate a readable trace or a confident rationale with correctness.

## 2. OpenThai-SystemOne is the right first decision-model candidate

Official upstream materials describe OpenThai-SystemOne as a Thai/English decision model built on the text tower of Qwen3.5-0.8B. Its LM head is replaced by a 256-slot decision head. It supports:
- `choice`: choose among up to 255 offered options;
- `score`: score across 2–10 ordered levels;
- `noul`: return a yes probability;
- slot 255: abstain / none of the offered options.

The upstream repository publishes the data format, data builders, training scripts, calibration config, evaluation script, and release tooling. Its documented original recipe includes about 5B Thai-heavy continued-pretraining tokens and millions of decision examples; the original large training run used H100 compute.

**Important semantic distinction for MiM:** `noul` is a yes-probability interface, not a guaranteed three-state answer. To represent YES / NO / UNKNOWN directly, use a `choice` question with YES and NO options and preserve slot-255 abstention, or apply a separately calibrated abstention policy whose threshold is selected on held-out data. Do not invent a confidence threshold or map every low-confidence answer to UNKNOWN without evaluation.

SystemOne is a decision/classification model, not a free-form reasoning model. It can rank options based on the supplied state; it does not authenticate evidence sources or independently prove that the supplied evidence is true. MiM therefore needs evidence acquisition and validation around it.

## 3. Upstream training pipeline to reuse before rewriting

Prefer the upstream implementation for the first SystemOne experiment:
1. Base preparation / text-tower surgery.
2. Optional continued pretraining, only if language/domain evaluation proves it is needed.
3. Decision dataset construction.
4. Decision-head supervised training.
5. Calibration with proper scoring rules and per-question-type temperatures.
6. Held-out evaluation and latency measurement.
7. Export and artifact verification.

Relevant upstream files:
- `scripts/03_decision_data.py`: public-data conversion to unified decision records.
- `scripts/04_decision_train.py`: decision-head SFT and calibration training.
- `configs/sft.yaml` and `configs/calib.yaml`: separate training stages.
- `scripts/06_eval.py`: per-source accuracy, macro-F1, MAE, ECE, Brier, and latency.
- `openthai_systemone/formatting.py`: typed question format, answer positions, slot mapping, and abstention.
- `openthai_systemone/modeling.py`: decision model and slot head.

Pin the upstream repository commit and model revision before any run. Do not train from a moving `main` reference. Do not repeat the 5B-token CPT stage unless a controlled comparison shows it is necessary.

## 4. Open-source framework map

Use one primary implementation per lane. These projects overlap; installing all of them would create dependency and configuration confusion.

| Project | Best MiM use | Decision |
|---|---|---|
| OpenThai-SystemOne upstream | Native 256-slot decision-head training and calibration | Primary for Decision Brain v1 |
| Hugging Face TRL | SFT, DPO, KTO, GRPO and preference/RL experiments | Primary candidate for Language Brain post-training |
| torchtune | PyTorch-native recipes, LoRA/QLoRA, distillation and controlled architecture experiments | Alternative research lane |
| Axolotl | Config-driven SFT, LoRA/QLoRA, DPO and related recipes | Alternative, not a parallel default |
| Unsloth | Lower-memory/faster fine-tuning where the exact model and method are supported | Performance alternative; benchmark before adoption |
| LLaMA-Factory | Broad fine-tuning workflow and method coverage | Alternative for rapid baseline comparison |
| OpenRLHF | Distributed RL after reliable reward environments exist | Later-stage option; not a starting dependency |
| lm-evaluation-harness | Repeatable benchmark evaluation across base and trained candidates | Evaluation companion |

The framework list is a candidate map, not an instruction to install everything. Verify each project's current license, supported model architecture, dependency versions, and exact training method before adopting it.

## 5. MiM training sequence

### Stage 0 — immutable baseline
- Pin exact SystemOne model revision, upstream code commit, tokenizer, config, license, and artifact hashes.
- Run untouched-model evaluation on Thai, English, mixed-language, YES/NO/UNKNOWN, contradiction, option-order, and abstention tasks.
- Record artifact bytes, peak RAM, latency, and device/backend.

### Stage 1 — dataset foundation
- Use the NINO decision dataset gate to require license, provenance, immutable source revision, approved privacy review, opaque group IDs, and teacher validation.
- Split by source groups and co-locate normalized duplicate states.
- Keep a separate untouched evaluation set. Semantic near-duplicate detection still needs a separate audit.
- Keep private MiM memory, private chat transcripts, credentials, and personal files out of shared training data.

### Stage 2 — Decision Brain SFT
- Start from the published SystemOne decision checkpoint, not from a generic causal-LM trainer.
- Use the upstream decision-head trainer and data schema.
- Train explicit evidence-supported YES, evidence-supported NO, insufficient evidence/abstention, contradiction, and adversarial distractor examples.
- Shuffle choice-option order and measure order bias.
- Compare full fine-tuning, head-only tuning, and any parameter-efficient alternative only if the architecture supports it correctly.

### Stage 3 — calibration and verification
- Calibrate on a separate calibration split, not the final test set.
- Report accuracy, macro-F1, false-YES, false-NO, abstention precision/coverage, Brier score, ECE, and performance by source/language/task.
- Test conflicting evidence and forged source identifiers. SystemOne's output alone is not source authentication.

### Stage 4 — student distillation
- Use the 0.8B model as a teacher only after its outputs pass independent checks.
- Train smaller students on validated labels and, where available, calibrated soft probabilities.
- Compare parameter count, artifact bytes, RAM, latency, and quality on the same held-out suite.
- Keep a student only if it reaches a measured quality/resource target; smaller is not automatically better.

### Stage 5 — Language Brain
- Establish a base-model baseline first.
- SFT with correctly serialized multi-turn dialogue and assistant-target masking.
- Add critique-and-revision and preference pairs after factual validation.
- Use DPO only when diverse, high-quality preference pairs exist and a stable SFT baseline has been measured.

### Stage 6 — RL (optional, last)
- Start only with narrow, verifiable environments and reward checks that are hard to game.
- Separate capability rewards from behavior/communication rewards.
- Include reward-hacking, reward-tampering, shortcut, and distribution-shift tests.
- Stop if reward rises while held-out task quality, calibration, or user-facing behavior worsens.

## 6. Required evidence for every training run

A run is not complete unless it records:
- immutable base model and code revisions;
- dataset manifest and split hashes;
- full config, seed, dependency lock, and hardware/backend;
- optimizer steps actually completed and trainable parameter count;
- pre/post trainable-weight hashes and a checkpoint hash;
- training/validation curves and independent test results;
- calibration and abstention metrics;
- exported artifact hash, size, format, and runtime compatibility;
- known failures and a rollback target.

A downloaded base checkpoint, a configured training script, a successful dry run, or a generated dataset is not a trained MiM model.

## 7. Primary public sources

- Anthropic, [Updating Claude's constitution](https://www.anthropic.com/news/updating-claudes-constitution), 2026-12-21; constitution v2 is CC0 1.0.
- Anthropic, [Alignment training interventions](https://alignment.anthropic.com/training/interventions/), public overview of pretraining, SFT, two RL phases, reward sources, and grader limitations.
- Anthropic, [Claude's Constitution](https://github.com/anthropics/claude-constitution), public constitution repository.
- Anthropic, [Constitutional AI: Harmlessness from AI Feedback](https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback), critique/revision and AI-feedback training.
- iApp, [OpenThai-SystemOne source](https://github.com/iapp-technology/openthai-systemone), public decision model, data format, training scripts, and configs.
- iApp, [OpenThai-SystemOne model card](https://huggingface.co/iapp/OpenThai-SystemOne), architecture, model limitations, and license.
- Hugging Face, [TRL](https://github.com/huggingface/trl).
- Meta PyTorch, [torchtune](https://github.com/meta-pytorch/torchtune).
- [Axolotl](https://github.com/axolotl-ai-cloud/axolotl).
- [Unsloth](https://github.com/unslothai/unsloth).
- [LLaMA-Factory](https://github.com/hiyouga/LLaMA-Factory).
- [OpenRLHF](https://github.com/OpenRLHF/OpenRLHF).
- EleutherAI, [lm-evaluation-harness](https://github.com/EleutherAI/lm-evaluation-harness).
