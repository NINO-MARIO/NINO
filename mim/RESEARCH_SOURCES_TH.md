# แหล่งวิจัยสำหรับ NINO Multi-Brain และโมเดลภาษาไทย

เอกสารนี้เป็นทะเบียนแหล่งอ้างอิงและแนวทางประเมิน ไม่ใช่การรับรองว่าคะแนนจากผู้เผยแพร่ถูกต้องสำหรับ NINO ทุกกรณี ให้บันทึกเวอร์ชันชุดข้อมูล โค้ด รุ่นโมเดล prompt และเงื่อนไขทดสอบทุกครั้ง

หลักการ: แยก **ผลทดสอบของ NINO เอง** ออกจาก **ผลที่ผู้พัฒนา benchmark หรือโมเดลรายงาน** เสมอ และอย่าใช้คะแนนเดียวแทนคุณภาพทุกด้าน

## 1. สถาปัตยกรรม Router และ Multi-Agent

- **RouteLLM — Learning to Route LLMs with Preference Data**  
  Paper: https://arxiv.org/abs/2406.18665  
  Code: https://github.com/lm-sys/RouteLLM  
  ใช้อ้างอิงการเลือกโมเดลตามความยาก/คุณภาพและต้นทุน เหมาะกับการศึกษาขั้นต่อไปของ Brain Router แต่ NINO ปัจจุบันเป็น capability router แบบ deterministic ไม่ใช่ preference-trained model router

- **LangGraph documentation**  
  https://docs.langchain.com/oss/javascript/langgraph/overview  
  ใช้ศึกษา graph orchestration, state และ human-in-the-loop ก่อนออกแบบ workflow ซับซ้อนขึ้น ไม่ควรเพิ่ม dependency โดยไม่พิสูจน์ว่าจำเป็น

## 2. การประเมิน Agent และการเรียกเครื่องมือ

- **Berkeley Function Calling Leaderboard (BFCL V4)**  
  Leaderboard: https://gorilla.cs.berkeley.edu/leaderboard  
  Paper: https://proceedings.mlr.press/v267/patil25a.html  
  Code/data: https://github.com/EnlightenedAI/BFCL  
  ใช้เป็นกรอบทดสอบการเรียกฟังก์ชันแบบเดี่ยว/หลายขั้น การส่งพารามิเตอร์ การ abstain และ agentic workflows รุ่น V4 ครอบคลุม multi-turn, multi-hop, error recovery และ memory-related behavior ให้ใช้ mock/sandbox ไม่เรียกเครื่องมือจริงที่มีผลข้างเคียง

- **Inspect AI — UK AI Security Institute**  
  Docs: https://inspect.aisi.org.uk/  
  Code: https://github.com/UKGovernmentBEIS/inspect_ai  
  ตัวอย่างกรอบ evaluation ที่แยก dataset, solver/agent, tool และ scorer ออกจากกัน รองรับ sandbox และ agent/tool evaluation เหมาะเป็นแบบอ้างอิงโครงสร้าง ไม่จำเป็นต้องนำ dependency เข้ามาใน NINO

- **EleutherAI lm-evaluation-harness**  
  Code: https://github.com/EleutherAI/lm-evaluation-harness  
  ใช้อ้างอิงการรัน benchmark แบบกำหนด task, prompt และ metric เพื่อเทียบผลระหว่างรุ่น

- **AgentBench: Evaluating LLMs as Agents**  
  Paper: https://proceedings.iclr.cc/paper_files/paper/2024/hash/e9df36b21ff4ee211a8b71ee8b7e9f57-Abstract-Conference.html  
  Code: https://github.com/THUDM/AgentBench  
  ใช้ศึกษา multi-turn decision-making ในสภาพแวดล้อมหลายชนิด เหมาะกับการออกแบบการทดสอบ NINO ที่ต้องทำงานต่อเนื่องหลายขั้น

- **BrowserGym — The BrowserGym Ecosystem for Web Agent Research**  
  Paper: https://arxiv.org/abs/2412.05467  
  Code: https://github.com/ServiceNow/BrowserGym  
  ใช้อ้างอิงการประเมิน web agents ใน environment ที่กำหนด observation/action และ benchmark ได้เป็นระบบ เป็นเครื่องมือวิจัยที่ต้องรันใน environment แยก ไม่ใช่ dependency สำหรับแอปผู้ใช้ทั่วไป

## 3. ภาษาไทยและภูมิภาคเอเชียตะวันออกเฉียงใต้

- **SEA-HELM: Southeast Asian Holistic Evaluation of Language Models**  
  Paper: https://aclanthology.org/2025.findings-acl.636/  
  Code: https://github.com/aisingapore/SEA-HELM  
  Leaderboard: https://crfm.stanford.edu/helm/seahelm/latest/  
  มีมิติ NLP, ความสามารถเฉพาะ LLM, ภาษา/วัฒนธรรม และ safety สำหรับภาษาไทยและภาษาในภูมิภาค

- **OpenThai2.0 NLP Core Benchmark**  
  Dataset: https://huggingface.co/datasets/iapp/OpenThai2.0-NLP-Core-Benchmark  
  ใช้ตรวจ sentence segmentation, clause segmentation, POS, dependency parsing, constituency parsing และ NER โดยมีชุดทดสอบกับ scorer ที่ทำซ้ำได้ เวอร์ชัน 1.1 เพิ่ม NER และแยก word segmentation เป็น benchmark อีกชุด ต้อง pin revision และตรวจ NOTICE/license ของแต่ละชุดย่อยก่อนใช้

- **OpenThai2.0 WordSeg Benchmark**  
  https://huggingface.co/datasets/iapp/OpenThai2.0-WordSeg-Benchmark  
  ใช้อ้างอิงการวัด word segmentation ภาษาไทยโดยเฉพาะ แยกจาก NLP Core Benchmark

- **FahMai-TeleBench — A Thai Grounded Tool-Use Benchmark for the Deployable Model Tier**  
  Paper: https://aclanthology.org/2026.aacl-short.15/  
  ใช้ศึกษา tool-use ภาษาไทย/อังกฤษที่มีคำตอบอ้างอิงและการปฏิเสธเมื่อไม่มีข้อมูล มี 626 synthetic items และให้คะแนนแบบ deterministic โดยไม่ใช้ LLM judge จุดเด่นคือทดสอบภายใต้ tool configurations หลายแบบ จึงเหมาะเป็นแหล่งตรงกับการวัด Tool Brain ทั้งความสามารถภาษาและความสามารถใช้เครื่องมือ

- **MTEB Thai (tha, v1)**  
  Benchmark: https://docs.mteb.org/overview/available_benchmarks/  
  Leaderboard: https://leaderboard.mteb.org/  
  ใช้ประเมิน embedding ภาษาไทยใน classification, clustering, pair classification, reranking และ retrieval มีทั้งงาน native Thai และ human translation ควร pin benchmark version และดูผลแยก task ไม่ใช้คะแนนรวมอย่างเดียว

- **Thai Sentence Embedding Benchmark**  
  Paper: https://journals.bilpubgroup.com/index.php/fls/article/view/12023  
  ใช้อ้างอิง semantic textual similarity (STS), classification, pairwise classification และ retrieval ภาษาไทย งานนี้รายงานการเปิดเผยชุดข้อมูล โมเดล และโค้ดภายใต้ Apache-2.0 แต่ต้องตรวจ artifact และเงื่อนไขของแต่ละชุดก่อนนำมาใช้

- **MIRACL — Multilingual Information Retrieval Across a Continuum of Languages**  
  Code/data: https://github.com/project-miracl/miracl  
  Thai corpus: https://huggingface.co/datasets/miracl/miracl-corpus  
  ใช้เป็นชุดอ้างอิง retrieval ภาษาไทยจาก query และ relevance judgments ที่มีผู้ประเมิน ไม่ใช่เพียง semantic similarity ต้องแยก corpus, dev queries และ qrels ให้ชัดเจน และห้ามนำชุดทดสอบไปปรับจูน

- **MMTEB — Massive Multilingual Text Embedding Benchmark**  
  Paper: https://arxiv.org/abs/2502.13595  
  Benchmark: https://leaderboard.mteb.org/benchmark/MTEB-Multilingual-v2.2  
  ใช้ศึกษา embedding ข้ามภาษาขนาดใหญ่และการเปรียบเทียบ task types ต้องตรวจ task inclusion, revision และ license เนื่องจาก benchmark มีการปรับ/ถอด task เมื่อพบปัญหาคุณภาพหรือสิทธิ์

- **Mangosteen: An Open Thai Corpus for Language Model Pretraining**  
  Paper: https://arxiv.org/abs/2507.14664  
  ใช้ศึกษา pipeline คัดกรองและจัดการ corpus ภาษาไทยสำหรับ pretraining ต้องตรวจ license, provenance และความเหมาะสมของข้อมูลก่อนนำเข้าจริง

- **KhanomTanLLM — PyThaiNLP**  
  Code: https://github.com/PyThaiNLP/KhanomTanLLM  
  ใช้ดูตัวอย่างการเปิดเผย dataset, training pipeline และ model สำหรับภาษาไทย/อังกฤษ

- **OpenThai / OpenThai-SystemOne**  
  Overview: https://openthai.ai/en/intro  
  ใช้เป็นผู้สมัครสำหรับการทดลอง local/small-model และงานภาษาไทย ต้องตรวจ model card, license, hardware, quantization และ benchmark ซ้ำก่อนเลือก คะแนนบนหน้าโครงการเป็นผลที่ผู้พัฒนารายงาน ไม่ใช่ผล benchmark อิสระของ NINO

## 4. Retrieval-Augmented Generation (RAG) และการประเมินคำตอบ

- **Ragas — Evaluate and Improve a RAG App**  
  Docs: https://docs.ragas.io/en/stable/howtos/applications/evaluate-and-improve-rag/  
  Metrics: https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/  
  ใช้ศึกษา metric เช่น context precision/recall, faithfulness, response relevancy, tool-call accuracy และ agent goal accuracy ต้องระวังว่า metric หลายตัวอาศัย LLM judge จึงควรใช้เป็น diagnostic signal ประกอบ human review หรือ deterministic scorer ไม่ใช้เป็น hard gate เพียงตัวเดียว

- **BEIR — A Heterogeneous Benchmark for Zero-shot Evaluation of Information Retrieval Models**  
  Paper: https://arxiv.org/abs/2104.08663  
  Code: https://github.com/beir-cellar/beir  
  ใช้เป็นกรอบคิดสำหรับการวัด retrieval ข้ามหลาย dataset/domain และเปรียบเทียบ nDCG, Recall, Precision แบบ zero-shot

## 5. งานแก้ไข Repository และข้อจำกัดของ coding-agent benchmarks

- **SWE-bench**  
  Code: https://github.com/swe-bench/SWE-bench  
  ใช้ประเมินการแก้ GitHub issues ด้วย patch ที่ต้องผ่าน tests ใน codebase จริง ควรเริ่มจากชุดย่อยที่ทำซ้ำได้และใช้ sandbox แยกจากรีโปจริง

- **SWE-bench Verified — ข้อควรระวัง**  
  OpenAI audit: https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/  
  งานตรวจสอบปี 2026 รายงานความเสี่ยงจาก test cases ที่ปฏิเสธคำตอบที่ถูกต้องและการปนเปื้อนจากข้อมูลสาธารณะ จึงไม่ควรถือคะแนน Verified เป็นตัวแทนความสามารถ coding agent ปัจจุบันโดยไม่มีการตรวจชุดทดสอบและ contamination เพิ่มเติม

- **SWE-bench Pro / Pro V2**  
  Paper: https://arxiv.org/abs/2509.16941  
  Pro V2: https://labs.scale.com/leaderboard/swe_bench_pro_public_v2  
  เป็น benchmark งานแก้โค้ดระยะยาวและหลายไฟล์ แต่มีการตรวจพบ task-quality และ verifier issues ใน benchmark รุ่นต่าง ๆ ด้วย จึงต้องอ่าน audit และ protocol ของ revision ที่ใช้ทุกครั้ง ไม่สรุปว่า benchmark ใหม่กว่าจะปราศจากข้อผิดพลาด

- **บทเรียนจากการตรวจสอบ benchmark coding ปี 2026**  
  Audit: https://openai.com/index/separating-signal-from-noise-coding-evaluations/  
  ทั้ง benchmark ที่คัดกรองแล้วและ benchmark ที่ยากขึ้นอาจมี task เสียหรือ verifier ที่ไม่ถูกต้องได้ NINO จึงควรมีชุดทดสอบ private/held-out ที่สร้างจาก issue ของเราเอง พร้อมให้ผู้ตรวจทวน expected behavior และตรวจว่า reference patch ผ่าน ส่วน empty patch ไม่ผ่าน

## 6. แนวทางประเมินที่มีอยู่แล้วใน NINO

ก่อนสร้าง evaluator ใหม่ ให้ใช้และต่อยอดสิ่งที่มีอยู่:

- `mim/tests/eval-retrieval.js`: มี DEV สำหรับปรับจูน, HELD ที่ห้ามใช้ปรับจูน และ NEG สำหรับคำถามที่ไม่มีความรู้ในคลัง แยกผล retrieval กับ pipeline และรายงานคำตอบถูก/ผิด/พลาด/เรียบเรียง
- `mim/tests/followup-eval.js`: วัดการจำหัวข้อและคำชี้กลับหลายรอบ มีทั้ง positive, negative และ held-out combinations พร้อม random seed ที่กำหนดไว้
- `mim/tests/brain-router-test.js`: ตรวจ deterministic routing, privacy filtering, fan-out cap, abstention, cancellation และ immutability
- `mim/tests/model-room-test.js`: ตรวจ unanimous, disagreement, single result, partial, abstention, invalid result และการเก็บ evidence
- `mim/tests/multi-brain-pipeline-test.js`: ตรวจ Router → Model Room, event forwarding, provenance และการไม่แก้ request

อย่าทำ benchmark harness ซ้ำกับชุดเดิมโดยไม่จำเป็น และอย่านำ DEV/HELD/NEG เดิมไปใช้แทน benchmark ภาษาไทยภายนอก เพราะวัดคนละขอบเขต

## 7. โครงสร้าง NINO Evaluation Fabric ที่เสนอ

ให้แยกเป็นชั้นและรายงานผลคนละชุด:

1. **Contract layer** — unit/contract tests ของ Registry, Router, Model Room และ Pipeline; deterministic, offline, ไม่มี side effects
2. **Knowledge/Retrieval layer** — DEV/HELD/NEG, follow-up, OpenThai segmentation/NER, MTEB Thai และ MIRACL Thai ตาม task ที่เกี่ยวข้อง
3. **Tool-use layer** — synthetic tool fixtures และ FahMai-TeleBench/BFCL; วัด call selection, argument validity, execution result, recovery และ abstention
4. **Agent workflow layer** — AgentBench/BrowserGym/Inspect-inspired scenarios; วัด task completion, step count, failure recovery, policy compliance และ trace provenance ใน sandbox
5. **Repository engineering layer** — NINO-owned held-out issues ก่อน แล้วค่อยเทียบ SWE-bench family; patch ต้องผ่าน regression tests บน pristine checkout
6. **Operations layer** — latency, token/cost where available, cancellation, timeout, deterministic replay, failure rate และ resource use

### Metric ที่ต้องแยกกัน

- Correctness: exact/structured match หรือ task-specific scorer
- Retrieval: Recall@k, MRR, nDCG@k และ context precision/recall
- Tool use: valid-call rate, argument accuracy, tool success, recovery rate และ abstention precision
- Agent task: completion rate, regression rate, step count และ policy violations
- Evidence: source coverage, claim-to-evidence support และ unsupported-claim rate
- Reliability: repeatability, timeout/cancellation correctness, error rate และ latency percentiles
- Thai quality: segmentation, NER/POS where applicable, instruction following, Thai/English code-switching และ human-reviewed fluency

ห้ามรวมทุกอย่างเป็นคะแนนเดียวโดยไม่เปิดเผยองค์ประกอบ และห้ามใช้ LLM-as-judge เป็น ground truth โดยไม่มีการ calibrate กับชุดที่มนุษย์ตรวจแล้ว

## 8. วิธีใช้แหล่งวิจัยใน NINO

1. แยกหลักฐานจาก paper, เอกสารผู้พัฒนา, ชุดข้อมูล และผลทดลองของ NINO ออกจากกัน
2. บันทึก commit/tag, dataset revision, model revision, prompt, decoding settings, hardware, latency และ metric
3. ใช้ test split ที่ไม่ปะปนกับข้อมูลฝึก และอย่าปรับ prompt บนชุดทดสอบสุดท้าย
4. รายงานคะแนนแยกตามงาน เช่น ภาษาไทย, retrieval, reasoning, tool use, abstention, safety, latency และต้นทุน
5. ทำ baseline ก่อนเปลี่ยนระบบ และใช้เงื่อนไขเดียวกันทุกโมเดล
6. ตรวจ license และ provenance ของข้อมูลก่อนดาวน์โหลด ฝึก หรือรวมเข้าแอป
7. ใช้ sandbox สำหรับ benchmark ที่มี tool calls และไม่ให้ทดสอบคำสั่งที่มีผลข้างเคียงจริงโดยไม่มี approval gate
8. เก็บ raw outputs, traces และ scorer version เพื่อให้ตรวจผลย้อนหลังได้ แต่ไม่เก็บข้อมูลส่วนบุคคลหรือ secrets ลง benchmark artifacts
9. สำหรับ benchmark สาธารณะ ให้บันทึก contamination risk และ verifier limitations ไว้ข้างคะแนนทุกครั้ง

## 9. ลำดับการวิจัยที่แนะนำ

- **ระยะ A — Baseline ที่มีอยู่:** รัน retrieval DEV/HELD/NEG และ follow-up eval พร้อมบันทึกผลก่อนเปลี่ยนแปลง
- **ระยะ B — Multi-Brain contract evaluation:** เพิ่ม synthetic fixture scenarios สำหรับ unanimous, disagreement, partial, abstain, unavailable, cancellation, timeout, event trace และ fan-out cap โดยไม่เรียก provider หรือ tool จริง
- **ระยะ C — Thai retrieval/tool evaluation:** คัดเลือก task ย่อยจาก MTEB Thai, MIRACL Thai, OpenThai2.0 และ FahMai-TeleBench หลังตรวจ license/revision
- **ระยะ D — Agent workflow evaluation:** สร้าง sandbox scenarios ที่มี success criteria และ side-effect guard ชัดเจน โดยอ้างอิง Inspect, AgentBench และ BrowserGym
- **ระยะ E — Repository engineering evaluation:** สร้าง private held-out NINO issues และ pristine-checkout verifier ก่อนเทียบ SWE-bench
- **ระยะ F — Model comparison:** เปรียบเทียบ local model กับ API model ด้วยชุดทดสอบเดียวกัน โดยไม่ผูกกับ production chat
- **ระยะ G — Training research:** ศึกษา continued pretraining / SFT / LoRA เมื่อมี baseline, corpus ที่มีสิทธิ์ใช้ และเกณฑ์ประเมินชัดเจน

การเพิ่ม evaluator ต้องเป็นแบบ additive, offline-first และไม่เชื่อมเข้ากับ production chat หรือแก้ Agent เดิมจนกว่าจะมีผล baseline/ablation ที่แสดงว่าไม่ถดถอย
