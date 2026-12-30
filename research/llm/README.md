# NINO research | โมเดลภาษาที่เราสร้างเอง

เป้าหมายของโฟลเดอร์วิจัยนี้: เรียนรู้และทดสอบโมเดลภาษาเล็กที่เขียนเอง ส่วน MiM สำหรับบทสนทนาจริงแยกไปใช้โมเดล instruction-tuned ที่ผ่านการตรวจสอบและเชื่อมกับ runtime ในเครื่อง
งานวิจัยตัวอักษรเดิมใช้ NumPy ล้วน ส่วนเส้นทาง MiM LoRA/ส่งออก GGUF เป็นเครื่องมือเสริมที่ต้องติดตั้ง PyTorch, Transformers, PEFT และเครื่องมือ llama.cpp แยกต่างหาก

ส่วนที่เคยส่งเข้าแอปแล้ว: `ngramlm.py` (นับจำนวน), `transformer.py` (Transformer ตัวอักษร) และ `charlm.py` ผ่านสคริปต์ export
ทั้งหมดเป็นเส้นทางแนะนำคำพิมพ์แบบ legacy ที่เก็บไว้เพื่อความเข้ากันได้ ไม่ใช่สมองสนทนาหลักของ MiM และไม่ควรขยายเป็นระบบช่วยสะกดฝั่งผู้ใช้อีก ไฟล์ที่เหลือเป็นงานวิจัยล้วน

## MiM local training workspace

A reproducible local workspace is available in `workspace.py`. It keeps the original NumPy character Transformer as a separate research experiment and adds an optional **real instruction-LLM LoRA fine-tuning path**. All datasets, checkpoints, adapters, GGUF exports, and logs stay outside the repository by default.

### Character-model research (not MiM chat training)

```sh
python3 research/llm/workspace.py prepare --input /path/to/research-corpus.txt --name char-research-v1 --license creator-owned --provenance 'Creator-provided research text'
python3 research/llm/workspace.py train --dataset char-research-v1 --run-id char-exp-001
```

### MiM dialogue fine-tuning

Prepare UTF-8 JSONL with one object per conversation, shaped as `{"messages":[{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}`. An optional initial `system` message is supported. Keep examples licensed and non-private; never use MiM memory, personal chat history, credentials, device identifiers, or personal files.

Every row must include a `metadata` object with an explicit `source_type` (`teacher_synthetic`, `creator_authored`, `licensed_public`, or `verified_task`). For GPT/other teacher-generated examples, The workspace requires teacher identity, prompt-template version, timezone-aware generation timestamp, rubric version, and an explicit `approved` validation status with a human, deterministic, or independent-model review method. Unreviewed teacher outputs are refused. Provenance is written to a separate hashed `provenance.jsonl` sidecar keyed by example hash, including duplicate-source provenance; the manifest pins its checksum and record count, while training split files contain only the message payloads. Training rechecks the sidecar and binds every provenance hash to the exact train/validation/test examples before loading a model. Do not put private chain-of-thought or hidden-reasoning fields in datasets; only `trace_kind: "public_work_trace"` is allowed for an explainable, user-visible work trace.

Example teacher row:
```json
{"messages":[{"role":"user","content":"Explain the difference between a list and a tuple."},{"role":"assistant","content":"A list is mutable; a tuple is immutable. Choose based on whether the collection needs to change."}],"metadata":{"source_type":"teacher_synthetic","teacher_provider":"OpenAI","teacher_model":"GPT-6","prompt_template_version":"mim-teacher-v1","generated_at":"2026-12-30T00:00:00Z","rubric_version":"mim-constitution-v1","validation_status":"approved","validation_method":"human_review","trace_kind":"public_work_trace"}}
```

The training policy and teacher/streaming boundaries are defined in `mim/MIM_TRAINING_POLICY.md`.

```sh
python3 research/llm/workspace.py prepare-dialogue --input /path/to/approved-dialogues.jsonl --name mim-thai-dialogue-v1 --license creator-owned --provenance 'Creator-authored synthetic examples' --exclude-private-data
python3 research/llm/workspace.py train-dialogue --dataset mim-thai-dialogue-v1 --run-id mim-sft-001 --model google/gemma-3-270m-it --revision <40-character-Hugging-Face-commit-SHA>
```

The dialogue path validates roles and sizes, deduplicates examples, deterministically creates train/validation/test splits, hashes each split, and refuses altered data or a missing private-data exclusion attestation. Training uses the base tokenizer's chat template, masks user/system tokens so loss is applied only to assistant responses, and uses LoRA adapters rather than updating all base weights. The untouched base model is evaluated on the held-out test split before training; validation selects the best checkpoint, and the fine-tuned model is evaluated on the same held-out split afterward. The model revision must be a full immutable commit SHA. Gemma access is subject to Google's model terms and Hugging Face access requirements.

The optional training environment needs compatible `torch`, `transformers`, `accelerate`, and `peft` packages; these are not installed by the NINO app and no training happens during chat. GPU is preferred; CPU fallback is supported but may be very slow. The training workflow has not yet been executed on a real dataset or training machine in this session.

Run the workspace contract tests with `python3 -I research/llm/test_workspace.py`. Set `NINO_RESEARCH_OUT` or pass `--root` to choose the artifact directory. Dataset versions and run IDs are immutable. Manifests record source license, non-sensitive provenance, dataset hashes, base-model revision, configuration, base-model held-out metrics, validation metrics, and fine-tuned held-out metrics without recording source filenames or absolute paths.

### Merge and export a completed adapter to GGUF

After a completed training run, use a clean, pinned llama.cpp checkout and the quantizer built from that exact checkout:

```sh
python3 research/llm/workspace.py export-dialogue --run-id mim-sft-001 --export-id mim-thai-q4km-v1 --llama-cpp /path/to/llama.cpp --llama-cpp-revision <40-character-commit-SHA> --llama-quantize /path/to/llama.cpp/build/bin/llama-quantize --quant-type Q4_K_M
```

The command safely merges the saved PEFT adapter into the exact base-model revision, saves a temporary F16 GGUF, quantizes it, and writes an export manifest with the exact output byte count and SHA-256. It refuses unfinished runs, mismatched base-model metadata, a dirty or unpinned llama.cpp checkout, and quantizers outside that checkout. Temporary merged weights and F16 GGUF are removed after successful quantization. Standard llama.cpp quantization does not reproduce Unsloth's `UD-IQ3_XXS` dynamic quant; `IQ3_XXS` is a distinct standard quant type and its resulting size/quality must be measured. The default `Q4_K_M` may exceed the 200 MB target.

**Production boundary:** adapter merge and GGUF export code now exist, but neither has been executed on a real trained adapter in this session. An exported artifact is marked `exported_unverified`, not eligible for activation. MiM's browser inference path must load the exact GGUF, pass Thai dialogue regression/evaluation, and prove offline behavior on a supported device before any model replacement. Do not bundle or activate an unverified artifact.

## ไฟล์
- `charlm.py`: โมเดลระดับตัวอักษร (MLP แบบ Bengio) backprop เขียนเอง Adam ควอนไทซ์ int8 รายคอลัมน์ การสุ่มตัวอย่าง
- `test_charlm.py`: gradient check (ผลต่างสัมพัทธ์ < 1e-5), ค่าเริ่มต้นใกล้ log(V), เรียนรู้รูปแบบซ้ำได้, int8 ผิดไม่เกินครึ่งขั้น, การสุ่มกำหนดได้
- `transformer.py`: Transformer ระดับตัวอักษร 2 ชั้น 3 หัว D=48 บริบท 48 ตัว (48,864 พารามิเตอร์) เทรนด้วย `experiment --steps 6000` (ผลซ้ำได้ทุกไบต์ ค่า seed 0) แล้วส่งออกด้วย `export` เป็น `mim/transformer-weights.js` และ fixture สำหรับเทสต์ JS; ส่วนผสมกับนับจำนวนใช้ MIX_A=0.4 ที่เลือกจากชุดทดสอบสองครึ่ง
- `bigtf.py`, `test_bigtf.py`: Transformer ขนาดใหญ่ที่ตั้งค่าได้ (ดูหัวข้อด้านล่าง) เทสต์: gradient check ทุกชนิดพารามิเตอร์, causal, จำนวนพารามิเตอร์ตามสูตร, การเรียนรู้, snapshot
- `autodiff.py`, `test_autodiff.py`: อนุพันธ์อัตโนมัติขนาดจิ๋วที่ใช้ตรวจกราฟ Transformer (18 op ตรวจด้วย finite difference) ไม่ได้อยู่ในแอป
- ผลลัพธ์จากคำสั่ง `experiment` ไปที่ `~/.cache/nino-research/llm` (ตั้งค่าได้ด้วย `NINO_RESEARCH_OUT`) ไม่อยู่ในรีโปและไม่เก็บในซิป สร้างใหม่ได้ด้วยคำสั่งเดิม

## ผล Transformer และส่วนผสม (ชุดทดสอบเดียวกัน, bits/char ยิ่งต่ำยิ่งดี)
| รุ่น | bits/char |
|---|---|
| Transformer ลอยจุด | 3.499 |
| Transformer หลัง int8 (ที่ส่งเข้าแอป) | 3.502 |
| นับจำนวน (n-gram) | 3.282 |
| ส่วนผสม 0.4 Transformer + 0.6 นับจำนวน | 3.057 |

ค่า 0.4 เลือกจากชุดทดสอบทั้งชุด แล้วตรวจซ้ำแยกสองครึ่ง ค่า 0.3-0.4 ดีทั้งสองครึ่ง ตัวเลขด้านบนวัดบนชุดเดียวกับที่เลือกค่า จึงมีอคติเล็กน้อย
ในแถบคำแนะนำ (ชุดทดสอบเดียวกัน เกณฑ์ 0.1) ประโยคที่เสนอถูกทั้งประโยค 24.8% เทียบ 22.5% ของระบบเดิม
ค่าใช้จ่าย: ประมาณ 19 ms ต่อการเติมคำหนึ่งครั้งในเบราว์เซอร์เดสก์ท็อป จึงรอให้หยุดพิมพ์ 80 ms ก่อนคำนวณ (ยังไม่ได้วัดบนมือถือจริง)

## ผลการทดลอง (ข้อความไทยจากเอกสารในรีโป 160,780 ตัวอักษร, แบ่งท้าย 10% เป็นชุดทดสอบ)
| รุ่น | bits/char บนชุดทดสอบ |
|---|---|
| unigram | 6.353 |
| bigram (add-0.5) | 4.659 |
| MLP ลอยจุด (พารามิเตอร์ 42,902) ดีที่สุดที่ epoch 16 | 3.989 |
| MLP หลัง int8 | 3.993 (ต่างจากลอยจุด +0.004) |

สังเกต:
- โมเดลชนะ bigram ตั้งแต่ epoch 1 แต่หลัง epoch 16 เริ่ม overfit: train ลดต่อ ส่วน val ขึ้น (ระบบเลือกน้ำหนักที่ val ดีที่สุดอัตโนมัติ)
- int8 ต่างจากลอยจุดเพียงเล็กน้อย จึงเป็นทางไปสู่การรันบนมือถือที่คุ้มค่าเรื่องขนาด
- ผลลัพธ์ที่สุ่มออกมาเป็นภาษาไทยรูปร่างคล้ายประโยค แต่ความหมายไม่มี เพราะข้อมูลน้อยมากและเป็นเรื่องพัฒนาแอป ไม่ใช่บทสนทนาทั่วไป

## Transformer ขนาดใหญ่ (`bigtf.py`, numpy ล้วน, เทสต์ `test_bigtf.py` 11 ข้อ)
ขนาดตั้งค่าได้ (D, ชั้น, หัว, FF, บริบท) เทรนด้วย AdamW + ตัดการไล่ระดับ และส่งออกเป็น npz
ยังไม่ส่งเข้าแอป เพราะการวัดยังไม่แสดงว่าชนะโมเดลเดิมอย่างชัดเจน

วัดบนชิ้นทดสอบชุดเดียวกันทุกไบต์ (ตัดชิ้น 49 ตัวอักษร 464 ชิ้น ท้าย 10% ของข้อความ):
| รุ่น | พารามิเตอร์ | เทรนบน | ขั้น | bits/char | ส่วนผสม (a=0.4) |
|---|---|---|---|---|---|
| Transformer เดิม (`transformer.py`) | 48,864 | 90% | 6000 | 3.4815 | 3.0652 |
| ใหญ่ D96 ชั้น3 หัว4 FF192 บริบท96 seed 0 | 250,464 | 90% | 2000 | 3.4009 | 3.0432 |
| ใหญ่ เหมือนกัน seed 1 | 250,464 | 90% | 2000 | 3.4370 | 3.0551 |
| กลาง D64 ชั้น2 หัว4 FF128 บริบท96 seed 0 | 84,608 | 90% | 2000 | 3.5269 | 3.0658 |
| ใหญ่ เทรนบน 80% เลือกขั้นด้วยชุดตรวจ (ขั้น 2000) | 250,464 | 80% | 4000 | 3.4957 | 3.0682 |

สรุปอย่างตรงไปตรงมา:
- โมเดลใหญ่เฉลี่ยสองเมล็ด 3.419 ดีกว่าโมเดลเดิม 0.06 บิตต่อตัวอักษร (ประมาณ 2%) ส่วนผสมดีขึ้นเพียง 0.016 บิต
- ความแปรปรวนระหว่างเมล็ดอยู่ที่ประมาณ 0.036 บิต หลักฐานจึงยังไม่แข็งแรง
- โมเดลกลางแย่กว่าโมเดลเดิม เพราะเทรน 2000 ขั้นยังไม่พอ (ค่า loss ยังสูง) ผลไม่เป็นแนวโน้มเชิงเส้น
- โมเดลใหญ่เทรนเกิน: ชุดตรวจดีที่สุดที่ขั้น 2000 แล้วแย่ลง ขณะ loss ฝึกยังลดต่อ
- ชุดตรวจ (80-90%) ได้ประมาณ 2.5 บิต ชุดทดสอบ (90-100%) ได้ประมาณ 3.4 บิต ข้อความท้ายคอร์ปัสต่างจากส่วนกลางมาก การเลือกจากชุดตรวจจึงไม่สะท้อนชุดทดสอบเสมอไป
- ปัญหาหลักคือข้อมูล ไม่ใช่ขนาดโมเดล คอร์ปัสในรีโป 222,743 ตัวอักษรเป็นเอกสารโครงการเท่านั้น

ข้อควรระวังด้านทรัพยากร: การเทรนโมเดลใหญ่ทำให้หน่วยความจำรั่วเพราะกราฟ autodiff มีวงจรอ้างอิงที่รอ GC
  bigtf.py แก้ด้วยการเรียก gc.collect() ทุกขั้น หน่วยความจำคงที่ประมาณ 780 MB (ก่อนแก้โตเกิน 6 GB แล้วถูก OOM)
  ไม่แก้ autodiff.py เพราะโมดูลนั้นใช้ร่วมกับ transformer.py และเทสต์เดิม

## ข้อจำกัด
- ข้อมูลน้อย (ประมาณ 1.6 แสนตัวอักษร) และเป็นโดเมนเดียว ทำให้คุณภาพไม่ใกล้โมเดลภาษาจริง
- ยังไม่มี attention ตัวอักษรระดับเดียวไม่เห็นบริบทไกล
- ยังไม่ได้วัดการตอบคำถาม ใช้เพียง bits/char และการอ่านตัวอย่างด้วยตา

> ขั้นต่อไปด้านล่างเป็นแผนทดลองเฉพาะโมเดลระดับตัวอักษร ไม่ใช่แผนฝึก MiM conversational LLM; การ fine-tune Gemma ต้องใช้ฐานโมเดลที่มีสิทธิ์ใช้งาน ชุดบทสนทนาที่ได้รับอนุญาต และการประเมินบทสนทนาแยกต่างหาก

## ขั้นต่อไปที่เสนอ
1. ข้อความไทยที่มากขึ้นและหลากหลาย (ผู้ใช้ให้ไฟล์หรือลิงก์ที่อนุญาต) เป็นข้อจำกัดหลักตอนนี้ ไม่ใช่ขนาดโมเดล
2. ตัวตัดคำระดับพยางค์แทนตัวอักษร (ลดลำดับยาว ให้โมเดลเห็นบริบทมากขึ้นต่อขนาด)
3. ทรานส์ฟอร์เมอร์ชั้นเดียวที่มี attention เขียน backprop เองและตรวจด้วย gradient check เหมือนเดิม
4. รูปแบบตัวเลขที่ต่ำกว่า int8 (เช่น fp8 แบบจำลอง) และวัดผลเทียบกัน


## MiM Constitution and training research

See [MIM_CONSTITUTION.md](MIM_CONSTITUTION.md) for the original MiM behavior principles. Version 0.1 is a draft for owner review, not yet authorized as training data.


See [ANTHROPIC_TRAINING_RESEARCH.md](ANTHROPIC_TRAINING_RESEARCH.md) for the public Anthropic methods review, OpenThai-SystemOne training pipeline, open-source framework comparison, and the staged MiM training plan.

## OpenThai-SystemOne decision data preparation

`decision_dataset.py` validates decision records against the public OpenThai-SystemOne schema, requires row-level license/provenance/revision metadata, an approved privacy review and opaque SHA-256 group IDs; it rejects private-memory and hidden-reasoning fields, co-locates normalized duplicate states, and creates deterministic, group-aware train/calibration/eval splits. Repeated states are kept in the same split to reduce exact-state leakage.

Run the standard-library tests with:

```bash
cd research/llm
python -m unittest -v test_decision_dataset
```

Prepare a local dataset (keep source data and generated artifacts outside the Git repository):

```bash
python research/llm/decision_dataset.py --input /path/to/approved-decision-records.jsonl --out ~/.cache/nino-research/systemone-data --seed 17 --eval-ratio 0.1 --calibration-ratio 0.1
```

The outputs `decision.train.jsonl`, `decision.calibration.jsonl`, and `decision.eval.jsonl` follow the upstream `Record` schema. The calibration split is kept separate from the untouched evaluation split. The manifest explicitly says `prepared_only_not_trained`; this utility does not download weights, invoke a teacher, or train a model.


### OpenThai-SystemOne upstream training adapter

`systemone_adapter.py` is the execution bridge to the official upstream trainer; it does not reimplement the 256-slot model or optimizer. The adapter pins upstream commit `e059961394bbb7979da932be29923b2b9fb3c615`, checks the clean checkout and official origin, verifies every dataset split against the manifest, and requires a locally materialized Apache-2.0 base checkpoint with a full model revision and per-file SHA-256 provenance manifest.

Prepare three independent, group-disjoint splits:

```bash
python research/llm/decision_dataset.py --input /path/to/approved-records.jsonl --out ~/.cache/nino-research/systemone-data --seed 17 --eval-ratio 0.1 --calibration-ratio 0.1
```

The adapter expects the pinned upstream repository and verified base snapshot to be prepared locally; it never clones, installs packages, downloads weights, or uses external infrastructure. Dataset and run artifacts must remain outside both Git repositories. First run the read-only readiness check:

```bash
python research/llm/systemone_adapter.py verify --checkout /path/to/openthai-systemone --dataset-dir ~/.cache/nino-research/systemone-data --base-model /path/to/systemone-base --base-manifest /path/to/systemone-base-provenance.json
```

Only the explicit `run` command starts training. Start with a two-step smoke run on available hardware, then inspect the evidence file before increasing the budget:

```bash
python research/llm/systemone_adapter.py run --stage sft --checkout /path/to/openthai-systemone --dataset-dir ~/.cache/nino-research/systemone-data --base-model /path/to/systemone-base --base-manifest /path/to/systemone-base-provenance.json --output-dir ~/.cache/nino-research/systemone-sft-smoke --steps 2 --micro-batch 1 --grad-accum 1 --seq-len 1024
```

After SFT, run calibration against the separate calibration split by passing the SFT `latest` checkpoint to `--init`. Example:

```bash
python research/llm/systemone_adapter.py run --stage calibration --checkout /path/to/openthai-systemone --dataset-dir ~/.cache/nino-research/systemone-data --init ~/.cache/nino-research/systemone-sft-smoke/latest --output-dir ~/.cache/nino-research/systemone-calibration-smoke --steps 2 --micro-batch 1 --grad-accum 1 --seq-len 1024
```

Then run the upstream evaluator on the untouched eval split:

```bash
python research/llm/systemone_adapter.py evaluate --checkout /path/to/openthai-systemone --dataset-dir ~/.cache/nino-research/systemone-data --checkpoint ~/.cache/nino-research/systemone-calibration-smoke/latest --output ~/.cache/nino-research/systemone-eval.json
```

The base-model provenance file is JSON with this shape (replace placeholders with the exact Hub commit and SHA-256 hashes from the locally downloaded snapshot):

```json
{
  "repo_id": "iapp/OpenThai-SystemOne",
  "revision": "<40-character-model-commit>",
  "license": "Apache-2.0",
  "files": {
    "config.json": "<64-character-sha256>",
    "model.safetensors": "<64-character-sha256>"
  }
}
```

Every completed training run writes `nino-run-evidence.json` with the upstream revision, dataset/base provenance hashes, actual optimizer steps, checkpoint tree hash, trainer-state hash and weight-file hashes. Evaluation writes a separate evidence file binding the untouched eval split, checkpoint and metrics.

The adapter deliberately does not choose a YES/NO abstention threshold. SystemOne's `noul` is a YES-probability interface; UNKNOWN policy must be calibrated and evaluated on the dedicated calibration split, then reported on the untouched eval split. No arbitrary confidence threshold is accepted as a default.

### YES / NO / UNKNOWN threshold calibration

The pinned adapter can export per-example \`noul\` YES probabilities from the calibration or eval split. The separate \`decision_thresholds.py\` tool measures a symmetric confidence band: high probabilities become YES, low probabilities become NO, and the middle band becomes UNKNOWN. It reports false-YES rate, false-NO rate, decision coverage, unknown rate and selective accuracy. It deliberately does not select a threshold.

\`\`\`bash
python research/llm/systemone_adapter.py predict --split calibration --checkout /path/to/openthai-systemone --dataset-dir ~/.cache/nino-research/systemone-data --checkpoint ~/.cache/nino-research/systemone-calibration-smoke/latest --output ~/.cache/nino-research/systemone-calibration-predictions.jsonl
python research/llm/decision_thresholds.py --input ~/.cache/nino-research/systemone-calibration-predictions.jsonl --out ~/.cache/nino-research/abstention-curve.json
\`\`\`

After reviewing the calibration curve and explicitly choosing one of its measured candidates, score the untouched eval split with the same checkpoint:

\`\`\`bash
python research/llm/systemone_adapter.py predict --split eval --checkout /path/to/openthai-systemone --dataset-dir ~/.cache/nino-research/systemone-data --checkpoint ~/.cache/nino-research/systemone-calibration-smoke/latest --output ~/.cache/nino-research/systemone-eval-predictions.jsonl
python research/llm/decision_thresholds.py --input ~/.cache/nino-research/systemone-eval-predictions.jsonl --calibration-report ~/.cache/nino-research/abstention-curve.json --threshold [chosen-calibration-candidate] --out ~/.cache/nino-research/abstention-eval.json
\`\`\`

The evaluator rejects calibration predictions in eval mode, eval predictions in calibration mode, and thresholds absent from the supplied calibration curve. It never tunes on the final eval set.
