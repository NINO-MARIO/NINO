# NINO research | โมเดลภาษาที่เราสร้างเอง

เป้าหมายของโฟลเดอร์วิจัยนี้: เรียนรู้และทดสอบโมเดลภาษาเล็กที่เขียนเอง ส่วน MiM สำหรับบทสนทนาจริงแยกไปใช้โมเดล instruction-tuned ที่ผ่านการตรวจสอบและเชื่อมกับ runtime ในเครื่อง
โค้ดทั้งหมดเป็น numpy ล้วน (เครื่องนี้ไม่มี torch และติดตั้งแพ็กเกจไม่ได้)

ส่วนที่เคยส่งเข้าแอปแล้ว: `ngramlm.py` (นับจำนวน), `transformer.py` (Transformer ตัวอักษร) และ `charlm.py` ผ่านสคริปต์ export
ทั้งหมดเป็นเส้นทางแนะนำคำพิมพ์แบบ legacy ที่เก็บไว้เพื่อความเข้ากันได้ ไม่ใช่สมองสนทนาหลักของ MiM และไม่ควรขยายเป็นระบบช่วยสะกดฝั่งผู้ใช้อีก ไฟล์ที่เหลือเป็นงานวิจัยล้วน

## MiM local training workspace

A reproducible local workspace is available in `workspace.py`. It keeps the original NumPy character Transformer as a separate research experiment and adds an optional **real instruction-LLM LoRA fine-tuning path**. All datasets, checkpoints, adapters, and logs stay outside the repository by default.

### Character-model research (not MiM chat training)

```sh
python3 research/llm/workspace.py prepare --input /path/to/research-corpus.txt --name char-research-v1 --license creator-owned --provenance 'Creator-provided research text'
python3 research/llm/workspace.py train --dataset char-research-v1 --run-id char-exp-001
```

### MiM dialogue fine-tuning

Prepare UTF-8 JSONL with one object per conversation, shaped as `{"messages":[{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}`. An optional initial `system` message is supported. Keep examples licensed and non-private; never use MiM memory, personal chat history, credentials, device identifiers, or personal files.

```sh
python3 research/llm/workspace.py prepare-dialogue --input /path/to/approved-dialogues.jsonl --name mim-thai-dialogue-v1 --license creator-owned --provenance 'Creator-authored synthetic examples' --exclude-private-data
python3 research/llm/workspace.py train-dialogue --dataset mim-thai-dialogue-v1 --run-id mim-sft-001 --model google/gemma-3-270m-it --revision <40-character-Hugging-Face-commit-SHA>
```

The dialogue path validates roles and sizes, deduplicates examples, deterministically creates train/validation/test splits, hashes each split, and refuses altered data. Training uses the base tokenizer's chat template, masks user/system tokens so loss is applied only to assistant responses, and uses LoRA adapters rather than updating all base weights. Validation selects the best checkpoint; a separate held-out test split is evaluated only after training. The model revision must be a full immutable commit SHA. Gemma access is subject to Google's model terms and Hugging Face access requirements.

The optional training environment needs compatible `torch`, `transformers`, `accelerate`, and `peft` packages; these are not installed by the NINO app and no training happens during chat. GPU is preferred; CPU fallback is supported but may be very slow. The training workflow has not yet been executed on a real dataset or training machine in this session.

Run the workspace contract tests with `python3 -I research/llm/test_workspace.py`. Set `NINO_RESEARCH_OUT` or pass `--root` to choose the artifact directory. Dataset versions and run IDs are immutable. Manifests record source license, non-sensitive provenance, dataset hashes, base-model revision, configuration, and held-out metrics without recording source filenames or absolute paths.

**Production boundary:** LoRA training currently produces an adapter plus tokenizer and evaluation manifest. MiM's browser inference path consumes GGUF, so adapter merge, compatible quantization/conversion, model integrity pinning, and on-device Thai dialogue evaluation are still required before a fine-tuned model can replace the current Gemma candidate. Do not bundle or activate an unverified adapter.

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
