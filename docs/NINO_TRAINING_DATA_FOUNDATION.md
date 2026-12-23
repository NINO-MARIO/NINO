# NINO Training & Evaluation Data Foundation

Status: **proposal corpus committed for review; not connected to runtime training or fine-tuning**.

## 1. Purpose

Create a governed, reproducible data foundation for improving NINO's specialist routing and later model adaptation. This first slice is a small **synthetic evaluation seed**, not a claim that any model has been trained.

The initial corpus is `datasets/nino-specialist-routing-v1.jsonl`. It covers three current routing outcomes:

- `math_candidate`: arithmetic-like requests that may be handled by the existing deterministic Math Brain, subject to its supported syntax.
- `factual_yes_no_evidence_required`: factual yes/no requests that must not receive a verdict unless the caller supplies bounded structured evidence.
- `chat`: ordinary, ambiguous, creative, explanatory, and non-specialist requests that remain on the existing chat route.

This is deliberately aligned with the current conservative Task Classifier / Specialist Dispatcher boundary. It does not train or replace the classifier.

## 2. Dataset facts

- Version: `nino-specialist-routing-v1`
- Format: JSON Lines (one JSON object per line)
- Records: 26
- Splits: 18 train, 4 validation, 4 test
- Languages: Thai and English
- Source: synthetic examples authored for NINO; no user conversations, MiM memories, credentials, or personal records
- Labels: three routing labels listed above
- Intended use: initial evaluation fixture and annotation-format prototype; not a production training set

The examples are intentionally small and are not statistically representative. Do not use the current counts to claim model quality or generalization.

## 3. Record contract

Each line contains:

- `id`: stable unique record identifier
- `split`: `train`, `validation`, or `test`
- `locale`: language tag (`th` or `en`)
- `text`: synthetic user utterance
- `label`: expected routing class
- `requires_evidence`: whether a factual verdict requires caller-supplied evidence
- `source`: provenance marker; currently `synthetic`
- `notes`: concise annotation rationale

A future version should add a formal JSON Schema, dataset checksum, creation timestamp, annotator/reviewer record, source/license fields for non-synthetic material, and a versioned label taxonomy before the corpus grows or is consumed by tooling.

## 4. Data governance rules

1. **Provenance first:** record the original source, creator, acquisition date, license/terms, transformations, and intended use for every externally sourced record.
2. **No silent ingestion:** public web availability does not imply permission to train. Exclude material with unclear rights or provenance until reviewed.
3. **Privacy by default:** never ingest private MiM memory, private user conversations, credentials, device identifiers, or personal files into general NINO training data. If a user-specific dataset is ever considered, require explicit scope, consent, minimization, and a separate storage/access boundary.
4. **Separate purposes:** keep knowledge/retrieval documents, classifier evaluation examples, supervised fine-tuning examples, and model-generated synthetic examples in separately identified collections.
5. **Split before augmentation:** deduplicate and split by source/conversation/template before paraphrasing or augmentation. Near-duplicates must not leak across train/validation/test.
6. **Gold labels:** labels must be checked against the actual runtime contract. A synthetic answer is not ground truth merely because a model generated it.
7. **Balanced coverage:** track language, intent, ambiguity, unsupported syntax, abstention, edge cases, and class imbalance. Do not optimize only for headline accuracy.
8. **Safety review:** filter unsafe, biased, sensitive, or age-inappropriate material and keep a documented review trail.
9. **Versioning:** immutable dataset versions; changes create a new version and changelog rather than silently rewriting evaluation baselines.
10. **Evaluation isolation:** test data remains held out and must not be fed into training or prompt examples.

## 5. Evaluation plan

Before any learned router is considered:

- Run the deterministic classifier against the held-out validation/test records.
- Report per-class precision, recall, F1, confusion matrix, abstention behavior, and language-sliced results.
- Include adversarial and ambiguous inputs, including arithmetic embedded in ordinary prose and factual yes/no questions without evidence.
- Compare against the current deterministic baseline.
- Reject a learned model if it increases false specialist dispatch, bypasses evidence requirements, or degrades ordinary-chat fallback.
- Preserve the current conservative dispatcher as the safe fallback.

The current corpus is too small for meaningful statistical claims. It is a fixture for contract tests and annotation workflow design.

## 6. Training is a separate milestone

A future training milestone must identify:

- target model and exact version;
- training method (for example, supervised fine-tuning, classifier training, or retrieval-only);
- hardware/runtime and budget;
- licensed dataset inventory and provenance;
- data split and leakage audit;
- reproducible training command/configuration;
- baseline and post-training evaluation;
- rollback artifact and model-card/change record.

Until those steps are executed and measured, status remains **not trained**.

## 7. Research basis

The following references informed the design:

- Microsoft Azure Well-Architected: training, evaluation, and test data are distinct; recommends preprocessing, deduplication, sensitive-data handling, and versioned lineage.
- AWS Prescriptive Guidance: evaluation datasets should be anchored in verified ground truth; synthetic data can help with controlled coverage but must resemble the intended use.
- UK Government AI-ready data guidance: data quality, metadata, provenance, legal compliance, and responsible lifecycle management are core requirements.
- Nature Machine Intelligence (dataset provenance audit): licensing and attribution metadata across public fine-tuning datasets can be incomplete or misclassified, so provenance must be verified rather than assumed.

## 8. Current limitations and next gate

- This is a small synthetic seed, not a balanced benchmark.
- No automated JSONL validator or dataset loader is added in this slice.
- No runtime classifier, prompt, model weights, or MiM storage is changed.
- Before adding runtime integration, coordinate the required shared file-role/admission manifest updates with other open PRs. Do not bypass repository admission checks to make the dataset appear active.


## 9. Normative record schema (v1)

The following JSON Schema 2020-12 describes the record contract. It is documentation for reviewers and future validators; this PR does not yet include an executable schema file or runtime validator.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://nino-mario.github.io/NINO/schemas/nino-specialist-routing-v1.schema.json",
  "title": "NINO Specialist Routing Record v1",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "split", "locale", "text", "label", "requires_evidence", "source", "notes"],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^nino-route-[0-9]{3,}$"
    },
    "split": {
      "enum": ["train", "validation", "test"]
    },
    "locale": {
      "enum": ["th", "en"]
    },
    "text": {
      "type": "string",
      "minLength": 1
    },
    "label": {
      "enum": ["math_candidate", "factual_yes_no_evidence_required", "chat"]
    },
    "requires_evidence": {
      "type": "boolean"
    },
    "source": {
      "const": "synthetic"
    },
    "notes": {
      "type": "string",
      "minLength": 1
    }
  }
}
```

Cross-record rules that JSON Schema alone does not enforce:

- IDs must be globally unique within a dataset version.
- A factual YES/NO evidence-required label must set `requires_evidence: true`; the other current labels must set it to false.
- Each record must remain in exactly one split. Do not copy or paraphrase a test record into train or validation.
- A future corpus containing non-synthetic examples must use a new schema/version with explicit provenance and license metadata; do not weaken the v1 source constraint silently.

## 10. v1 class distribution and evaluation limits

Observed class counts in the committed v1 corpus:

| Split | Math candidate | Evidence-required | Chat | Total |
|---|---:|---:|---:|---:|
| Train | 7 | 6 | 5 | 18 |
| Validation | 2 | 1 | 1 | 4 |
| Test | 1 | 2 | 1 | 4 |

The small validation/test splits are smoke-test fixtures, not statistically meaningful benchmark samples. Their per-class metrics are unstable and must not be used to claim generalization. Before comparing learned routers, expand and review the corpus, keep near-duplicate templates in one split, and report both aggregate and per-language/per-class outcomes.

A useful future evaluation report should include:

- Confusion matrix and per-class precision, recall, and F1.
- False specialist dispatch rate (especially unsupported arithmetic and unsupported factual verdicts).
- Evidence-gate bypass rate; target must be zero.
- Ordinary-chat false-positive rate.
- Abstention and ambiguous-input handling.
- Thai/English slices and supported/unsupported syntax slices.
- Baseline comparison against the current deterministic classifier on the same frozen evaluation version.

Do not tune prompts, rules, or model weights against the held-out test split. Use validation for iteration and reserve test for final comparison.

## 11. Executable validation is a separate gate

A production-ready data contribution still needs an executable validator integrated through the repository's existing admission/test framework. It should verify JSONL parsing, schema conformance, cross-record uniqueness, label/evidence consistency, split isolation, class counts, and provenance. Because the file-role and script-admission manifests are currently shared by several open PRs, adding a validator or dataset role requires coordinated manifest integration; this PR intentionally does not bypass or independently edit those shared manifests.


## 12. Thai-language source reconnaissance (candidates only)

Reviewed public documentation on 2026-12-23. These are discovery candidates, **not approved training inputs**. No data was downloaded, copied, or added to v1.

| Candidate | Documented scope | Reported license / caveat | NINO decision |
|---|---|---|---|
| PyThaiNLP Corpus | Thai corpora and language resources | The repository README contains both CC0 and CC BY-SA 4.0 statements for project-created resources, and explicitly directs users to individual corpus licenses for bundled third-party corpora. | Do not ingest at project level. Inspect the exact artifact, revision, and license file first. |
| Universal Dependencies Thai-TUD | 3,627 Thai syntactic trees, with manual UPOS and dependency annotations | CC BY-SA 4.0; source text includes Thai National Corpus and Wikipedia material. | Potential Thai language-structure evaluation/preprocessing source, subject to attribution and ShareAlike review and source-level rights review. |
| OPUS SCB_MT_EN_TH | Approximately 988,249 English–Thai sentence pairs | CC BY-SA 4.0 as listed by OPUS. | Potential bilingual alignment/translation evaluation material; not directly suitable as specialist-routing labels without a separate annotation task. |
| OpenThai project datasets | Project-published Thai AI datasets | OpenThai's license page states datasets are CC BY-SA, while model weights and source code are Apache 2.0. The dataset license is not the same as the model license. | Candidate only; inspect the exact dataset card and applicable CC BY-SA version before any use. |
| ThaiTrees | Thai corpus and Universal Dependencies parsing resources | Hugging Face dataset card reports CC BY-SA 4.0 and describes a mixture of news, Wikipedia, speech transcripts, and social media. | Candidate for linguistic analysis only after reviewing source composition, privacy, and ShareAlike obligations. |
| OpenThai 2.0 NLP Core Lite | Thai sentence/clause segmentation, word segmentation, POS, parsing, and NER | Project page reports 31 MB int8 model files, Apache-2.0 code, CC BY-SA 4.0 model files, and Python 3.10 + ONNX Runtime + NumPy requirements. | Interesting offline NLP reference, but not adopted: Android packaging, runtime compatibility, memory, latency, and license obligations have not been measured in NINO. |

### Source register

- PyThaiNLP Corpus repository and license notes: https://github.com/PyThaiNLP/pythainlp-corpus
- Universal Dependencies Thai-TUD corpus card: https://universaldependencies.org/treebanks/th_tud/index.html
- OPUS SCB_MT_EN_TH corpus page: https://opus.nlpl.eu/datasets/SCB_MT_EN_TH
- OpenThai dataset/model license distinction: https://openthai.aieat.or.th/license
- ThaiTrees dataset card: https://huggingface.co/datasets/wannaphong/ThaiTrees
- OpenThai 2.0 NLP Core Lite model/runtime description: https://openthai.ai/en/openthai2p0-nlp-core-lite

### Admission rule for external data

Before any candidate is ingested, record the exact artifact URL and immutable revision, owner/creator, acquisition date, license text and version, attribution requirements, ShareAlike obligations, source dataset lineage, privacy review, transformations, and permitted purpose. If any of these are unclear or contradictory, quarantine the candidate and do not train on it. A model's code license must never be assumed to cover its weights or training data.
