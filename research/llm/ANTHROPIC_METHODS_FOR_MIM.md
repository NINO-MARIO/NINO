# Anthropic research notes for MiM

**Purpose:** Adapt publicly documented training methods, not Anthropic's private prompts, model weights, or proprietary training data.

## Findings from public sources

1. **A constitution explains reasons, not just rules.** Anthropic's December 2026 constitution describes the target character and says the document is used both to define intended behavior and to generate parts of training data. The December 21 update says Claude is trained on model-generated constitution documents and targeted examples. MiM should use its own versioned constitution in document-style training, demonstrations, critiques, and evaluation.
2. **Values plus hard constraints.** Anthropic describes a preference for broad values and judgment in unfamiliar situations, while retaining hard constraints for high-stakes behaviors. MiM should keep hard safety and privacy constraints separate from judgment examples so a learned preference cannot override runtime boundaries.
3. **Three broad post-training forms.** Anthropic publicly describes continued document-style training on synthetic documents, supervised fine-tuning on desired conversation and agent behavior, and reinforcement learning. Its alignment-interventions write-up describes pretraining, SFT, then two RL phases: capability-oriented followed by behavior/alignment-oriented. MiM should not copy the scale or assume RL is appropriate at our data/compute scale.
4. **Critique-and-revision and AI feedback.** Constitutional AI research uses principle-guided critique/revision and AI-generated feedback for preference learning. For MiM, teacher outputs are candidate labels only. Validate factual claims, use deterministic checks where possible, measure grader disagreement, and keep ambiguous labels out of gold data.
5. **Training quality is a systems property.** Anthropic's public alignment interventions emphasize filtering, alignment documents/transcripts, environment quality, and broad behavioral rewards. MiM should audit not only model responses but also dataset composition, reward signals, benchmark leakage, and the incentives created by its training environment.

## MiM adaptation sequence

- Base audit and untouched baseline first.
- Dataset/provenance/privacy gate; group split and held-out test.
- SFT/LoRA on validated demonstrations and concise public work traces.
- Critique/revision examples for correction behavior.
- Preference optimization only after a stable SFT baseline and enough diverse, independently checked preference pairs.
- RL only when a measurable task environment and reliable reward exist; otherwise skip it.
- Quantization/export only after paired quality, RAM, latency, and device tests.

## Non-negotiable evidence

A model is not MiM-trained because it has a new name, prompt, constitution, UI, or retrieval layer. Require exact base revision, immutable dataset manifest, before/after trainable-weight hashes, positive optimizer steps, checkpoint SHA-256, held-out metrics, export SHA-256, and runtime reload evidence.

## Sources

- Anthropic, Updating Claude's constitution, 2026-12-21: https://www.anthropic.com/news/updating-claudes-constitution
- Anthropic, Claude's Constitution, December 2026: https://www.anthropic.com/constitution
- Anthropic Alignment Blog, Alignment training interventions, December 2026: https://alignment.anthropic.com/training/interventions/
- Anthropic, Claude's new constitution, 2026-01-22: https://www.anthropic.com/news/claude-new-constitution
- Anthropic Alignment Blog, Teaching Claude why, 2026: https://alignment.anthropic.com/2026/teaching-claude-why/

The December 2026 public constitution is released under CC0 1.0. MiM's constitution remains an original project document; no claim of equivalence to Claude is made.
