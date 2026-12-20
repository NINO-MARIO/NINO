# แหล่งวิจัยสำหรับ NINO Multi-Brain และโมเดลภาษาไทย

เอกสารนี้เป็นทะเบียนแหล่งอ้างอิงเริ่มต้น ไม่ใช่การรับรองว่าคะแนนจากผู้เผยแพร่ถูกต้องสำหรับ NINO ทุกกรณี ให้บันทึกเวอร์ชันชุดข้อมูล โค้ด รุ่นโมเดล prompt และเงื่อนไขทดสอบทุกครั้ง

## 1. สถาปัตยกรรม Router และ Multi-Agent

- **RouteLLM — Learning to Route LLMs with Preference Data**  
  Paper: https://arxiv.org/abs/2406.18665  
  Code: https://github.com/lm-sys/RouteLLM  
  ใช้อ้างอิงการเลือกโมเดลตามความยาก/คุณภาพและต้นทุน เหมาะกับการศึกษาขั้นต่อไปของ Brain Router แต่ NINO ปัจจุบันเป็น capability router แบบ deterministic ไม่ใช่ preference-trained model router

- **LangGraph documentation**  
  https://docs.langchain.com/oss/javascript/langgraph/overview  
  ใช้ศึกษา graph orchestration, state และ human-in-the-loop ก่อนออกแบบ workflow ซับซ้อนขึ้น ไม่ควรเพิ่ม dependency โดยไม่พิสูจน์ว่าจำเป็น

## 2. การประเมิน Agent และการเรียกเครื่องมือ

- **Berkeley Function Calling Leaderboard (BFCL)**  
  Leaderboard: https://gorilla.cs.berkeley.edu/leaderboard  
  Paper: https://proceedings.mlr.press/v267/patil25a.html  
  ใช้เป็นกรอบทดสอบการเรียกฟังก์ชันแบบเดี่ยว/หลายขั้น การส่งพารามิเตอร์ การ abstain และความสามารถ agentic ให้ใช้ mock/sandbox ไม่เรียกเครื่องมือจริงที่มีผลข้างเคียง

- **Inspect AI — UK AI Security Institute**  
  Docs: https://inspect.aisi.org.uk/  
  Code: https://github.com/UKGovernmentBEIS/inspect_ai  
  ตัวอย่างกรอบ evaluation ที่แยก dataset, solver/agent, tool และ scorer ออกจากกัน

- **EleutherAI lm-evaluation-harness**  
  Code: https://github.com/EleutherAI/lm-evaluation-harness  
  ใช้อ้างอิงการรัน benchmark แบบกำหนด task, prompt และ metric เพื่อเทียบผลระหว่างรุ่น

## 3. ภาษาไทยและภูมิภาคเอเชียตะวันออกเฉียงใต้

- **SEA-HELM: Southeast Asian Holistic Evaluation of Language Models**  
  Paper: https://aclanthology.org/2025.findings-acl.636/  
  Code: https://github.com/aisingapore/SEA-HELM  
  มีมิติ NLP, ความสามารถเฉพาะ LLM, ภาษา/วัฒนธรรม และ safety สำหรับภาษาไทยและภาษาในภูมิภาค

- **OpenThai2.0 NLP Core Benchmark**  
  Dataset: https://huggingface.co/datasets/iapp/OpenThai2.0-NLP-Core-Benchmark  
  ใช้ตรวจ segmentation, POS, parsing และ NER โดยมีชุดทดสอบกับ scorer ที่ทำซ้ำได้ ควร pin revision ก่อนเปรียบเทียบ

- **FahMai-TeleBench — A Thai Grounded Tool-Use Benchmark for the Deployable Model Tier**  
  Paper: https://aclanthology.org/2026.aacl-short.15/  
  ใช้ศึกษา tool-use ภาษาไทยที่มีคำตอบอ้างอิงและการปฏิเสธเมื่อไม่มีข้อมูล เป็นแหล่งตรงกับการวัด Tool Brain

- **Thai Sentence Embedding Benchmark**  
  https://journals.bilpubgroup.com/index.php/fls/article/view/12023  
  ใช้อ้างอิง semantic similarity และ retrieval ภาษาไทย ก่อนพัฒนา semantic skill matching หรือค้นคืนความรู้

- **Mangosteen: An Open Thai Corpus for Language Model Pretraining**  
  Paper: https://arxiv.org/abs/2507.14664  
  ใช้ศึกษา pipeline คัดกรองและจัดการ corpus ภาษาไทยสำหรับ pretraining ต้องตรวจ license, provenance และความเหมาะสมของข้อมูลก่อนนำเข้าจริง

- **KhanomTanLLM — PyThaiNLP**  
  Code: https://github.com/PyThaiNLP/KhanomTanLLM  
  ใช้ดูตัวอย่างการเปิดเผย dataset, training pipeline และ model สำหรับภาษาไทย/อังกฤษ

- **OpenThai / OpenThai-SystemOne**  
  Overview: https://openthai.ai/en/intro  
  ใช้เป็นผู้สมัครสำหรับการทดลอง local/small-model และงานภาษาไทย ต้องตรวจ model card, license, hardware, quantization และ benchmark ซ้ำก่อนเลือก

- **AgentBench: Evaluating LLMs as Agents**  
  Paper: https://proceedings.iclr.cc/paper_files/paper/2024/hash/e9df36b21ff4ee211a8b71ee8b7e9f57-Abstract-Conference.html  
  Code: https://github.com/THUDM/AgentBench  
  ใช้ศึกษา multi-turn decision-making ในสภาพแวดล้อมหลายชนิด เหมาะกับการออกแบบการทดสอบ NINO ที่ต้องทำงานต่อเนื่องหลายขั้น

- **SWE-bench / SWE-bench Verified**  
  Code: https://github.com/swe-bench/SWE-bench  
  ใช้ประเมินการแก้ GitHub issues ด้วย patch ที่ต้องผ่าน tests ใน codebase จริง ควรเริ่มจากชุดย่อยที่ทำซ้ำได้และใช้ sandbox แยกจากรีโปจริง

- **BrowserGym — The BrowserGym Ecosystem for Web Agent Research**  
  Paper: https://arxiv.org/abs/2412.05467  
  Code: https://github.com/ServiceNow/BrowserGym  
  ใช้อ้างอิงการประเมิน web agents ใน environment ที่กำหนด observation/action และ benchmark ได้เป็นระบบ

- **Ragas — Evaluate and Improve a RAG App**  
  Docs: https://docs.ragas.io/en/stable/howtos/applications/evaluate-and-improve-rag/  
  ใช้ศึกษา metric สำหรับ retrieval-augmented generation เช่นการประเมินคุณภาพ retrieval และคำตอบ โดยต้องปรับชุดทดสอบให้เหมาะกับภาษาไทย

## 4. วิธีใช้แหล่งวิจัยใน NINO

1. แยกหลักฐานจาก paper, เอกสารผู้พัฒนา, ชุดข้อมูล และผลทดลองของ NINO ออกจากกัน
2. บันทึก commit/tag, dataset revision, model revision, prompt, decoding settings, hardware, latency และ metric
3. ใช้ test split ที่ไม่ปะปนกับข้อมูลฝึก และอย่าปรับ prompt บนชุดทดสอบสุดท้าย
4. รายงานคะแนนแยกตามงาน เช่น ภาษาไทย, retrieval, reasoning, tool use, abstention, safety, latency และต้นทุน
5. ทำ baseline ก่อนเปลี่ยนระบบ และใช้เงื่อนไขเดียวกันทุกโมเดล
6. ตรวจ license และ provenance ของข้อมูลก่อนดาวน์โหลด ฝึก หรือรวมเข้าแอป
7. ใช้ sandbox สำหรับ benchmark ที่มี tool calls และไม่ให้ทดสอบคำสั่งที่มีผลข้างเคียงจริงโดยไม่มี approval gate

## 5. ลำดับการวิจัยที่แนะนำ

- ระยะ A: ทดสอบ Brain Router + Model Room + Pipeline แบบ deterministic และบันทึก provenance
- ระยะ B: สร้าง NINO benchmark ภาษาไทยสำหรับคำถามที่มี/ไม่มีคำตอบ ความกำกวม tool-use แบบจำลอง และความเห็นต่างระหว่างสมอง
- ระยะ C: เปรียบเทียบ local model กับ API model ด้วยชุดทดสอบเดียวกัน โดยไม่ผูกกับ production chat
- ระยะ D: ศึกษา continued pretraining / SFT / LoRA เมื่อมี baseline, corpus ที่มีสิทธิ์ใช้ และเกณฑ์ประเมินชัดเจน
