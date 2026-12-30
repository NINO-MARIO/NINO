# MiM Decision Brain — OpenThai-SystemOne adapter

## Purpose

MiM has two separately evaluated brains:

- **Decision Brain:** OpenThai-SystemOne 0.8B is the initial candidate for structured choice/score decisions. It is not a free-form reasoning or chat model.
- **Language Brain:** a compact conversational LLM handles natural-language understanding and response composition. The existing dialogue workspace in workspace.py is for Language Brain SFT/LoRA, not SystemOne.

The Decision Brain returns structured decisions. The application must preserve the distinction between an explicit UNKNOWN option and the model's separate slot-255 abstention. For YES/NO/UNKNOWN tasks, use a choice question with three explicit options. The upstream noul head represents p(yes), not a native three-state answer.

## Pinned upstream

- Repository: https://github.com/iapp-technology/openthai-systemone
- Commit: e059961394bbb7979da932be29923b2b9fb3c615
- Training entry point: scripts/04_decision_train.py
- Evaluation entry point: scripts/06_eval.py
- Export entry point: scripts/07_export_release.py

The adapter refuses a different Git commit or remote origin. The model snapshot is separately pinned by an immutable 40-character Hugging Face revision and recorded with a SHA-256 manifest.

## Data preparation

Each JSONL record follows the upstream Record structure: id, source, lang, state, questions, labels, split and meta. MiM additionally requires:

- license, provenance, source_revision and source_type;
- opaque SHA-256 group_id;
- private_data_excluded=true, contains_personal_data=false and privacy_review=approved;
- independently validated teacher metadata for synthetic teacher examples;
- exact matching question/label keys and valid choice/score/noul labels.

The gate rejects sensitive credential/private-memory field names and text-image records. Group IDs and normalized exact duplicate states are unioned before deterministic splitting, preventing exact duplicates or related group records from leaking across train/eval. Semantic near-duplicate detection is not claimed.

Example:

    python -m research.llm.decision_dataset prepare \
      --input approved-records.jsonl \
      --out artifacts/mim-decision-v1 \
      --seed mim-decision-v1 \
      --eval-ratio 0.2

The output is decision.train.jsonl, decision.eval.jsonl and manifest.json. The manifest always says prepared_only_not_trained.

## Pin and prepare the model

Clone the upstream repository over HTTPS and checkout the exact pinned commit:

    git clone https://github.com/iapp-technology/openthai-systemone.git
    git -C openthai-systemone checkout e059961394bbb7979da932be29923b2b9fb3c615

Download the model only after selecting an immutable Hugging Face revision:

    python research/llm/systemone_adapter.py download-base \
      --revision <40-character-model-revision> \
      --out artifacts/openthai-systemone-base

Prepare a run request:

    python research/llm/systemone_adapter.py prepare \
      --upstream-root openthai-systemone \
      --dataset-dir artifacts/mim-decision-v1 \
      --base-dir artifacts/openthai-systemone-base \
      --base-revision <same-40-character-model-revision> \
      --run-id mim-decision-001 \
      --max-steps <explicit-step-count>

Preparation copies only the approved train/eval files, writes pinned SFT/calibration configs and creates a run-request.json. It does not start training.

## Execute only on an authorized training machine

The default is dry-run. Actual training needs the explicit --execute flag:

    python research/llm/systemone_adapter.py train --request <run-request.json>
    python research/llm/systemone_adapter.py train --request <run-request.json> --execute

The first command prints the command only. The second runs the official trainer. CUDA or MPS is required by default; CPU training requires the separate explicit --allow-cpu flag and is intended only for smoke checks, not a claim of useful 0.8B training.

Then run calibration and evaluation explicitly:

    python research/llm/systemone_adapter.py calibrate --request <run-request.json> --execute
    python research/llm/systemone_adapter.py evaluate --request <run-request.json> --execute

Evaluation is recorded as completed_pending_threshold_review. The adapter does not invent pass thresholds or automatically approve the model. Export is local-only and never pushes to a model hub:

    python research/llm/systemone_adapter.py export --request <run-request.json> --out <local-export-dir> --execute

A run remains ineligible for production until a held-out acceptance decision, export verification, runtime reload and device resource measurements are recorded. No SystemOne training run has been executed by this branch.

## Resource reality

The upstream full training recipe is designed around high-end GPU compute. This adapter starts from the published decision checkpoint and avoids repeating upstream continued-pretraining. It does not make 0.8B fine-tuning feasible on an ordinary phone. Keep the data, adapter and evaluation work reproducible; only execute training when a compatible compute device is available.
