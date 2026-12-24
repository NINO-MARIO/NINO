# MIM Agent Evolution Architecture (Thai)

**สถานะ:** ข้อกำหนดสถาปัตยกรรมและแผนบูรณาการแบบเพิ่มต่อยอด (additive evolution) ยังไม่ใช่การรับรองว่าทุกส่วนเชื่อมต่อหรือทำงานจริงแล้ว  
**ฐานอ้างอิง:** `main` SHA `e501bbcf5ac23f2d467b74183d7c888312f83f1d` (2026-12-24)  
**งาน Runtime ที่เกี่ยวข้อง:** PR #415 — `feat(runtime): add persistent command-base agent core` (ยังเป็น Draft ณ เวลาจัดทำเอกสาร)  
**เจ้าของระบบ:** NINO-MARIO/NINO

## 1. เป้าหมายและคำจำกัดความใหม่

MiM คือ **ระบบ AI Agent ส่วนตัวแบบ knowledge-first และ offline-first** ซึ่งประกอบด้วยเครื่องยนต์ความรู้/ความจำของตนเอง ตัวประสานงาน Agent (orchestrator) โมเดลภาษาในฐานะเครื่องมือให้เหตุผล และ Runtime Agent สำหรับรับงาน/จัดคิว/ทำงานต่อเนื่อง

MiM จึงไม่ใช่เพียงฐานความรู้ที่รอจับคู่คำถาม และไม่ใช่โมเดลภาษาเดี่ยว ๆ โมเดลเป็นหนึ่งใน cognitive providers ที่ MiM เลือกใช้ได้ตามงาน ความพร้อม ต้นทุน และนโยบายความเป็นส่วนตัว ตัวตน ความจำส่วนตัว และความต่อเนื่องของ MiM ต้องไม่ผูกติดกับผู้ให้บริการโมเดลรายใดรายหนึ่ง

**หลักการรักษาคุณภาพ:** เปลี่ยนจากระบบเดิมไปสู่ Agent ด้วยการเพิ่มชั้นประสานงาน ไม่ใช่แทนที่หรือทำให้ชั้นความรู้เดิมอ่อนลง

## 2. ข้อเท็จจริงจาก Source ที่ตรวจพบ

รายการนี้เป็น source reconnaissance จาก main SHA ข้างต้น ไม่ใช่ผลทดสอบ runtime บนอุปกรณ์จริง

| ส่วน | Source ที่มีอยู่ | ขอบเขตที่ยืนยันได้จากโค้ด |
|---|---|---|
| ความรู้และความจำ MiM | `mim/engine/20-store.js` | มี KnowledgeStore, insights, gaps, notes, sources, candidates และ localStorage keys เดิม |
| การค้นคืน | `mim/engine/30-retrieval.js` | exact match ก่อน แล้วจึงใช้คะแนนความคล้ายและเกณฑ์ที่ปรับได้ |
| การเรียนรู้จากเอกสาร | `mim/engine/48-selfstudy.js`, `49-sources.js` | มีเส้นทางอ่าน/นำเข้าข้อมูลและทะเบียนแหล่งความรู้ |
| Specialist registry | `mim/engine/02-brain-registry.js`, `63-adapters.js` | ลงทะเบียนความสามารถพร้อม kind, privacy, availability และ run adapter |
| Brain routing | `64-brain-router.js` | deterministic bounded fan-out สูงสุด 4 สมอง พร้อม cancellation |
| Evidence collation | `65-model-room.js` | ตรวจและสรุปผล specialist โดยไม่สร้างคำตอบสุดท้ายเอง |
| Multi-brain pipeline | `66-multi-brain-pipeline.js` | เชื่อม Router → Model Room; ยังไม่ใช่ autonomous planner/executor loop |
| Tool Brain | `67-tool-brain.js` | เป็นชั้นเสนอ/จำแนกเครื่องมือ ไม่ควรตีความว่าอนุญาตให้ execute ทุก action |
| Fallback | `68-primary-fallback.js` | รักษาเส้นทางคำตอบหลักและ fallback |
| Memory แชต/ความรู้ | `js/chat-memory.js`, `js/memory.js`, `js/brain.js`, `js/knowledge.js`, `js/knowledge-search.js`, `js/knowledge-tools.js` | มีความสามารถความจำและค้นเอกสารอีกหลายส่วน ต้องทำ inventory และ adapter reuse ก่อนเพิ่ม store ใหม่ |
| Runtime worker | PR #415 | เพิ่ม durable task journal, lease/fencing, heartbeat, retry, timeout และ authenticated API; ยังไม่ merge, ยังไม่ deploy และยังไม่เชื่อมกับ MiM |

**ข้อสรุป:** มีองค์ประกอบพื้นฐานหลายชิ้นแล้ว ช่องว่างหลักคือการเชื่อมให้เป็นวงจร Agent ที่มี state, planner, tool execution, verification, memory consolidation และ scheduler โดยมีสัญญาข้อมูลเดียวกัน ไม่ใช่ขาด LLM เพียงอย่างเดียว

## 3. สถาปัตยกรรมเป้าหมาย

```mermaid
flowchart TD
  U[User / App / Import] --> G[Intent + Policy Gate]
  G --> O[MiM Agent Orchestrator]
  O --> C[Context & Budget Manager]
  C --> M1[Working / Session Memory]
  C --> M2[Private Long-term Memory]
  C --> W[LLM Wiki / Knowledge Library]
  C --> B[Existing MiM Brain Registry]
  O --> P[Model Planner Adapter]
  P --> V[Typed Plan Validator]
  V --> X[Allowlisted Tool Executor]
  X --> Q[Post-action Verifier]
  Q --> J[Runtime Journal / Checkpoint]
  Q --> R[Result + Evidence]
  J --> S[Scheduler / Recovery Worker]
  S --> O
  Q --> L[Candidate Learning Queue]
  L --> H[Review / Trust Promotion]
  H --> W
```

แผนภาพนี้เป็นเป้าหมายการเชื่อมระบบ ไม่ใช่ภาพยืนยันการเชื่อมต่อที่มีอยู่แล้ว

### 3.1 Agent Orchestrator

ให้โค้ดควบคุมวงจรภายนอกอย่าง deterministic และให้ LLM ตัดสินเฉพาะจุดที่ต้องใช้ภาษา/การวางแผน:

1. รับเป้าหมายและสร้าง task ID
2. ตรวจ intent, privacy, authority, risk และงบงาน
3. ดึง context ที่เกี่ยวข้องจาก memory/wiki/skills/brain registry
4. ขอแผนแบบ structured output จาก planner adapter
5. ตรวจ schema, ขอบเขต, จำนวนขั้น, tool allowlist และสิทธิ์
6. execute ทีละขั้นด้วย timeout, cancellation และ idempotency key
7. ตรวจผลจริงด้วย verifier แยกจาก planner
8. บันทึก journal/checkpoint และคืนผลพร้อมแหล่งอ้างอิง
9. ส่งข้อมูลที่อาจเป็นประโยชน์ไป candidate learning queue เพื่อคัดกรองภายหลัง

เริ่มต้นด้วยขอบเขตงานเล็กและเพดานขั้นตอนที่กำหนดได้ ไม่ใช้ free-running loop และไม่ให้ข้อความจากโมเดลกลายเป็นคำสั่ง shell หรือโค้ดที่ execute ได้โดยตรง

### 3.2 Memory — แยกชนิด ไม่ยัดทุกอย่างลงคลังเดียว

| ชั้น | เก็บอะไร | แนวทาง |
|---|---|---|
| Working memory | context ของงานที่กำลังทำ | จำกัดขนาดและหมดอายุตาม session |
| Episodic memory | task, action, outcome, timestamp, evidence, checkpoint | append-only journal; แยกจากความจำส่วนตัว |
| Semantic personal memory | ข้อเท็จจริง/ความชอบที่เจ้าของสอน | private local store; มี provenance, confidence, temporal validity และการแก้ไข/ลบตามคำสั่งเจ้าของ |
| Procedural memory | skills, workflows, tool contracts | เก็บเป็นเอกสาร/สคีมาที่มีรุ่นและผ่านการตรวจ |
| Knowledge Wiki | บทความ เอกสาร คู่มือ และแหล่งอ้างอิง | เก็บเนื้อหาและ metadata แยกจาก personal memory |
| Candidate memory | สิ่งที่ Agent สังเกตหรือสรุปได้แต่ยังไม่ยืนยัน | แยก quarantine; ห้ามเลื่อนเป็น trusted fact โดยอัตโนมัติ |

คีย์เดิม `nino_local_ai_kb_v1`, `nino_local_ai_set_v1`, `nino_local_ai_mind_v1` ต้องคงอยู่และต้องมี migration แบบไม่สูญเสียข้อมูลก่อนเปลี่ยน backend ใด ๆ ห้ามเขียนทับหรือย้ายข้อมูลเดิมโดยไม่มี backup/rollback และการยืนยันที่เหมาะสม

### 3.3 LLM Wiki — แหล่งอาหารที่มีที่มา

รับข้อมูลจาก:
- ความรู้ที่เจ้าของสอนและเอกสารที่เจ้าของนำเข้า
- คู่มือ/skills ใน NINO ที่เปิดเผยได้
- แหล่งเว็บที่ Agent ค้นพบและบันทึก URL, วันที่เข้าถึง, ผู้เผยแพร่, license/เงื่อนไข และ hash
- คลัง offline เช่น Kiwix/ZIM ที่เจ้าของเลือกติดตั้ง

Intake pipeline:
1. ingest เป็น raw candidate โดยไม่เปลี่ยน trusted knowledge
2. แยก metadata และ chunk โดยรักษาหัวข้อ/ตำแหน่งต้นทาง
3. deduplicate ด้วย hash และ canonical source identity
4. ประเมินความน่าเชื่อถือ ความสดใหม่ ภาษา ความซ้ำ และความขัดแย้ง
5. ทำ retrieval/evaluation กับชุดคำถามที่มี expected evidence
6. เลื่อนสถานะเป็น verified/approved เมื่อผ่านกติกาที่กำหนด
7. บันทึก version และสามารถย้อนกลับไปยัง source ได้

เริ่มจากใช้ `js/knowledge.js` และระบบ retrieval เดิมก่อน ไม่สร้าง wiki database ซ้ำโดยไม่มี benchmark ยืนยันความจำเป็น

### 3.4 Retrieval — คุณภาพมาก่อนความซับซ้อน

ลำดับเริ่มต้น:
1. Exact lookup และ trusted deterministic answer
2. Existing BM25 / keyword retrieval
3. Metadata, source filters, temporal filters และ graph/association ที่มีอยู่
4. Optional vector retrieval เมื่อมี embedding model ที่เหมาะกับภาษาไทยและผ่าน evaluation
5. Rerank / evidence sufficiency check
6. Abstain เมื่อหลักฐานไม่พอหรือมีความขัดแย้ง

SQLite FTS5 เป็นทางเลือก full-text search ที่ไม่ต้องมี vector model; `sqlite-vec` เป็นตัวเลือกทดลองสำหรับ vector search เท่านั้น ไม่ใช่ dependency บังคับและไม่ใช่แกนหลักก่อนผ่าน benchmark

### 3.5 LLM Runtime และ Model Routing

- รักษา deterministic knowledge path เป็นชั้นแรก
- ใช้โมเดลในเครื่องที่มีอยู่ผ่าน adapter ปัจจุบันก่อน และวัดคุณภาพ/หน่วยความจำ/latency บนอุปกรณ์จริง
- งานสรุป จัดหมวด หรือ extract metadata อาจใช้โมเดลเล็กได้เมื่อผ่าน test
- งานวางแผนหลายขั้นให้ router เลือก provider ที่เหมาะสมจาก capability, context, privacy, availability และ budget
- Online model เป็น opt-in ต่อการส่งข้อมูลที่ระบุ ไม่ใช่ consent แบบครอบจักรวาล
- ต้องมี provider timeout, cancellation, retry budget, structured output validation และ fallback
- ห้ามอ้างว่าการใช้โมเดลเล็กเทียบเท่าโมเดลใหญ่โดยไม่มีผลประเมิน

## 4. Runtime Agent และทางลัดงบ 0 บาท

PR #415 เป็นฐาน worker ที่ควรนำมาต่อยอด ไม่ควรสร้าง queue/lease/journal อีกชุดใน MiM:

- ใช้ durable task journal, lease/fencing, heartbeat, retry, timeout, graceful shutdown และ authenticated API ที่มีใน PR #415
- เพิ่ม MiM task handlers ผ่าน explicit registration และ typed contracts หลัง runtime core ผ่าน review/merge
- เพิ่ม task types เช่น `mim.knowledge.ingest`, `mim.memory.consolidate`, `mim.wiki.reindex`, `mim.evaluation.run`, `mim.checkpoint.recover`
- เก็บ private memory payload ไว้ใน private local store; journal ใช้ opaque references และ minimal metadata เท่าที่จำเป็น
- ห้ามส่ง personal memory เข้า GitHub Issues/PRs, public logs หรือ task payload ที่อยู่นอก trust boundary

### ความจริงเรื่องงบและ Always-on

ไม่มีวิธีรับประกัน public 24/7 compute + persistent storage + model inference แบบไม่มีต้นทุนและไม่มีข้อจำกัด การออกแบบ $0 ที่ซื่อสัตย์จึงเป็น hybrid:

| ที่รัน | ใช้ทำอะไร | ข้อจำกัด |
|---|---|---|
| Android device / app foreground | local MiM agent, local model, private memory, interactive tasks | ทำงานต่อเนื่องได้เมื่อแอป/อุปกรณ์พร้อม; OS อาจพักหรือปิด process |
| Android WorkManager / scheduled work | งานเบื้องหลังแบบเป็นช่วง เช่น reindex/maintenance | เป็นงาน deferred ตามเงื่อนไข OS ไม่ใช่ daemon 24/7 และเวลาเริ่มไม่รับประกัน |
| GitHub Actions schedule | repo checks, docs sync, public-source metadata refresh ที่ไม่มีข้อมูลส่วนตัว | ทำงานเป็นรอบตาม quota/limits ไม่ใช่ always-on worker; ห้ามใส่ personal memory/secrets ใน artifact |
| Optional self-hosted host | worker ต่อเนื่องเมื่อมีเครื่องที่เปิดอยู่แล้ว | ใช้ไฟ/เครือข่าย/ดูแลเครื่อง; ไม่ใช่ zero-cost ในเชิงทรัพยากร |
| Managed persistent worker | uptime สูงขึ้นเมื่อจำเป็น | ต้องตรวจราคาจริง; Render background worker ไม่ใช่ตัวเลือกฟรีสำหรับ always-on |

**ทางลัดที่แนะนำ:** เริ่มด้วย local-first MIM + existing Android runtime + scheduled maintenance; ให้ PR #415 เป็น portable worker core ที่เปิดใช้เมื่อมี host พร้อม โดยไม่ผูกความสำเร็จของ MIM กับการซื้อ hosting

## 5. Tool execution, safety และสิทธิ์

ทุก tool ต้องมี descriptor: `id`, `version`, `capabilities`, `inputSchema`, `outputSchema`, `privacy`, `riskTier`, `timeout`, `idempotency`, `availability`, `verify`.

- Planner เสนอแผน; policy gate เป็นผู้ตัดสินสิทธิ์; executor เรียกเฉพาะ handler ที่ลงทะเบียนไว้
- Tool output และ web content เป็น untrusted input จนกว่าจะตรวจ provenance
- การเขียน/ลบข้อมูลส่วนตัว, การส่งข้อมูลออก, การแก้ repo, merge, deploy, release หรือการกระทำภายนอกต้องมี authorization ตาม risk tier
- งาน read-only และ reversible สามารถทำอัตโนมัติได้ภายใน scope ที่อนุมัติไว้
- ทุก action ต้องมี trace ID, input/output digest, status, verifier result และเหตุผลเมื่อ abstain
- LLM ไม่มีสิทธิ์เพิ่ม tool, เปลี่ยน policy หรือยกระดับสิทธิ์ตัวเอง

## 6. การรักษาความสามารถเดิมและการป้องกัน regression

ห้ามแทนที่:
- deterministic Thai knowledge, exact-match, typo/ambiguity guards และ fallback
- local privacy boundary และ explicit online consent
- existing learning/source provenance และ owner-controlled promotion
- localStorage keys และข้อมูลผู้ใช้เดิม
- existing MIM popup, keyboard behavior, offline cache และ chat/code/roleplay routes

ให้เพิ่ม adapter/compatibility layer แทนการย้ายข้อมูลครั้งเดียวหรือสร้าง parallel store โดยไม่มีเหตุผล

## 7. Roadmap แบบแบ่ง checkpoint

### Phase 0 — Baseline & contracts
- บันทึก exact main SHA, source inventory, current tests และ privacy boundary
- map data ownership ของ MiM store, chat memory, app memory, wiki และ runtime journal
- สร้าง schemas สำหรับ memory record, wiki document, task envelope และ agent plan

**Exit:** ทุก store มี owner, retention, privacy class และ migration strategy ชัดเจน

### Phase 1 — MIM Agent Core (local-first)

**Implementation checkpoint (2026-12-24):** additive modules `mim/engine/70-agent-core.js` and `mim/engine/71-knowledge-agent-adapter.js` now provide bounded typed planning, allowlisted tools, strict input schemas, authorization for non-read-only tools, execution limits, independent verification, cancellation, metadata-only journal checkpoints, and a read-only bridge to the existing private KnowledgeStore/RetrievalNode. `mim/mim.js` exposes the separate `window.NINO_MIM.runtime.runKnowledgeTask(goal)` entry point after MiM boots, plus local Workspace and Atomic transaction methods. The legacy chat/Thinker route is unchanged; this first planner is deterministic and narrowly maps an explicit goal to local knowledge retrieval, not a model-backed general planner. Isolated contract tests are added and scheduled in CI. This does not yet connect durable PR #415 journal/worker, private memory consolidation, Wiki intake, or Android background scheduling. Exact-head CI and device behavior remain to be verified.
- เพิ่ม orchestrator แบบ deterministic outer loop
- ใช้ existing BrainRegistry / MultiBrain / ToolBrain ผ่าน adapter
- typed plan validator, bounded steps, timeout, cancellation, verifier และ trace
- ใช้ mock planner ใน tests ก่อนต่อ model จริง

**Exit:** multi-step task ผ่าน deterministic tests, malformed plan/tool output ถูกปฏิเสธ, no-network test ผ่าน

### Phase 2 — Memory + Wiki retrieval
- เพิ่ม unified read adapter โดยยังคง stores เดิมเป็นเจ้าของข้อมูล
- hybrid retrieval และ provenance
- candidate learning queue + review/promotion
- backup/export/import และ migration tests

**Exit:** recall ตรง/ค้นเอกสาร/ที่มา/ความขัดแย้ง/ลบตามคำสั่งทำงานโดยไม่สูญเสียข้อมูลเดิม

### Phase 3 — Runtime integration
- review/merge PR #415 ตาม exact-head CI ก่อน
- เพิ่ม MiM task handlers และ opaque references
- recovery, lease expiry, idempotency และ replay tests
- Android foreground/WorkManager adapter แยกจาก host worker

**Exit:** งานที่ค้างสามารถ resume ได้โดยไม่ทำซ้ำ side effect และไม่มีการอ้าง 24/7 บนอุปกรณ์ที่ OS ไม่รับประกัน

### Phase 4 — Model adapters & continuous learning
- ต่อ local LLM provider ที่มีอยู่
- optional online provider เฉพาะ consent
- model routing ตาม benchmark/latency/memory/budget
- periodic wiki intake และ evaluation reports

**Exit:** เทียบ baseline ได้ว่าคุณภาพไม่ลดลง และค่าใช้จ่ายจริงยังอยู่ในเพดานที่เจ้าของกำหนด

## 8. Evaluation Gates

ทุก checkpoint ต้องรายงานแยก:
- Retrieval: exact accuracy, recall@k, precision@k, MRR/nDCG, abstention correctness
- Thai quality: segmentation, spelling, paraphrase robustness, multilingual query handling
- Agent: task success, invalid-plan rejection, tool-call correctness, step count, timeout/recovery, idempotency
- Memory: recall accuracy, temporal correctness, duplicate/conflict rate, deletion/export correctness
- Runtime: restart recovery, queue age, lease expiry, retry exhaustion, journal corruption handling
- Cost/device: model download size, RAM peak, latency p50/p95, battery/network use, API quota
- Privacy: network egress tests, storage isolation, secret redaction, consent audit

เทียบผลกับ baseline เดิมทุกครั้ง ห้ามใช้คะแนนรวมตัวเดียวปิดบัง regression ของภาษาไทยหรือ privacy

## 9. Council checkpoint

- Raven: architecture, ownership และ compatibility
- Lumen: evidence, provenance และ evaluation
- Vesper: sequencing, scope และ cost
- Kiro: failure modes, adversarial inputs และ hidden bottlenecks
- NINO: synthesis, continuity และ evidence-backed decision

NINO บันทึกผลเป็น `continue`, `revise`, `hold` หรือ `owner-approval-required` พร้อม exact SHA, files, tests และเหตุผล

## 10. Acceptance Criteria สำหรับการเริ่ม implementation

1. ไม่มีการลบหรือเปลี่ยนคีย์ความจำเดิม
2. MIM ยังตอบจาก trusted deterministic knowledge ได้โดยไม่ต้องมี LLM
3. Agent loop ใช้ typed plans และ allowlisted tools เท่านั้น
4. ทุกคำตอบที่อิง wiki/memory มี provenance หรือระบุว่าไม่มีหลักฐาน
5. candidate learning ไม่กลายเป็น trusted memory อัตโนมัติ
6. private memory ไม่ถูกส่งไป GitHub หรือ online provider โดยไม่มี consent เฉพาะข้อมูล/ปลายทาง
7. runtime restart แล้ว resume ได้ตาม idempotency/fencing contract
8. tests และ benchmark แสดงว่าไม่มี regression ต่อ capability เดิม
9. เอกสารสถานะระบุชัดว่า design, source, CI, deployed และ device-verified เป็นคนละระดับ

## 11. แหล่งอ้างอิงภายนอก

- Chandra — persistent personal agent, SQLite memory and scheduler: https://github.com/jrimmer/chandra
- LongMemory — local-first temporal memory, provenance, LLM-Wiki and hybrid retrieval: https://github.com/shaneholloman/open-memory
- Kiwix — offline ZIM knowledge archives: https://get.kiwix.org/en/faq-items/how-does-kiwix-work/
- Ollama API — tool calling, structured outputs and local inference API: https://github.com/ollama/ollama/blob/main/docs/api.md
- SQLite FTS5 — built-in full-text search: https://www.sqlite.org/fts5.html
- sqlite-vec — optional vector search extension; pre-v1 status must be considered: https://github.com/asg017/sqlite-vec
- Pinard — deterministic control, durable journals and persistent memory for agent orchestration: https://github.com/Genentech/pinard

แหล่งภายนอกเป็นแนวคิด/implementation references ไม่ใช่ dependency ที่อนุมัติให้นำเข้าทันที ต้องตรวจ license, maintenance, supply-chain และ benchmark ก่อน reuse

## 12. สถานะ implementation: Local Wiki Inbox (PR #417)

ส่วนแรกของ Wiki intake ถูกเพิ่มเป็น **local, owner-reviewed inbox** ใน `mim/engine/71-knowledge-agent-adapter.js` โดยมีขอบเขตดังนี้:

- รับเฉพาะข้อความที่ผู้ใช้หรือระบบภายในส่งเข้ามาโดยตรง ไม่ดึงเว็บหรือดาวน์โหลดข้อมูลเอง
- เก็บใน local storage แยกคีย์ `nino_mim_wiki_inbox_v1` ไม่เปลี่ยนคีย์ KnowledgeStore เดิม
- เก็บ source ID, ชื่อแหล่ง, URL (ถ้ามี), license label, เวลา import และ fingerprint สำหรับตรวจรายการซ้ำ
- รายการใหม่เริ่มที่ `pending`; ค้นหาโดย Agent ไม่ได้จนกว่าเจ้าของจะ review เป็น `approved`
- รายการ `rejected` และ `pending` ไม่ถูกนำไปใช้ตอบ
- การค้น Wiki เป็น T0 read-only tool และตรวจผลซ้ำก่อนรายงานว่าผ่าน
- ไม่มีการย้าย/คัดลอกเนื้อหาเข้า legacy KnowledgeStore อัตโนมัติ ไม่มี network egress และไม่มีการส่งเนื้อหา Wiki ไป GitHub

API ภายใน:
- `NINO.MiMWikiInbox.create({ storage })`
- `inbox.ingest({ sourceId, sourceTitle, sourceUrl, license, text })`
- `inbox.list(status)`, `inbox.review(id, 'approved'|'rejected', note)`
- `inbox.searchApproved(query)`, `inbox.stats()`
- `NINO.MiMAgentBridge.attach(store, retrieval).runWikiTask(query)`

**ขอบเขตที่ยังไม่เสร็จ:** ยังไม่มี crawler, scheduled feed, parser สำหรับ ZIM/EPUB/PDF, vector embeddings, UI สำหรับ review, การต่อ Runtime Worker PR #415, หรือการยืนยันการทำงานบนอุปกรณ์จริง รายการ Wiki ที่อนุมัติแล้วเป็นคลังอ้างอิงแยกต่างหาก ยังไม่ใช่ความรู้ที่ถูกสอนเข้า legacy MiM memory

การพัฒนาถัดไปควรเพิ่ม source adapters แบบเสียบได้ โดยให้ local file/import เป็นค่าเริ่มต้น และทำ adapter สำหรับ Kiwix/ZIM เป็นตัวเลือก offline archive ก่อนพิจารณาการดึงข้อมูลออนไลน์ ทั้งหมดต้องผ่าน provenance, license, duplicate detection, review และ regression gates


## 13. Implementation: MiM Workspace + Atomic (candidate branch)

เพิ่มชั้นทำงานเฉพาะโปรเจกต์โดยไม่แทนที่ KnowledgeStore หรือ personal memory เดิม:

- `mim/engine/72-workspace.js` — local workspace registry แยก namespace ต่อโปรเจกต์ เก็บ item แบบ JSON, snapshot, revision, timestamp และ receipt; จำกัดจำนวน workspace/item/ขนาดข้อมูล; ใช้ storage adapter ที่ฉีดเข้ามาได้และ localStorage เป็นค่าเริ่มต้น
- `mim/engine/73-atomic.js` — staging transaction ที่มี `begin`, `stage`, `preview`, `commit`, `abort`; commit ผ่าน Workspace เพียงจุดเดียว
- ทุก batch ตรวจ key, value, duplicate key และ expected revision ก่อนแก้ state; stale revision หรือ mutation ใดผิดรูปทำให้ทั้ง batch ไม่ถูกเขียน
- การ commit หลาย item เปลี่ยน root storage record ด้วย `setItem` ครั้งเดียว พร้อม revision และ receipt; operation ID เดิม + payload เดิมคืน receipt เดิม ส่วน payload ต่างกันถูกปฏิเสธ
- workspace แยกจาก legacy memory keys; ไม่มี network, shell, filesystem path, cloud, paid dependency หรือการส่งข้อมูลขึ้น GitHub
- API เป็น additive module ที่โหลดก่อน MIM UI; ยังไม่ประกาศว่า MIM UI หรือ planner เรียกใช้งานจริงจนกว่าจะมี caller integration แยกต่างหาก

**ขอบเขต atomicity ที่ต้องระบุให้ตรง:** รับประกัน all-or-nothing ภายใน workspace storage record เดียวเท่านั้น ไม่อ้างว่า transaction ครอบคลุม local memory, GitHub, filesystem, Android services หรือ external API; งานที่ข้ามระบบต้องใช้ journal + idempotency + compensating action และอาจต้องมี owner approval ตาม risk tier

API:
- `NINO.MiMWorkspace.create({ storage? })` → `create/list/get/read/snapshot/applyAtomic`
- `NINO.MiMAtomic.create({ workspace, maxMutations? })` → `begin/stage/preview/commit/abort`

Regression:
- `mim/tests/agent-core-test.js` ครอบคลุม isolation, batch atomicity, one-write commit, optimistic revision conflict, idempotent replay, conflicting replay, abort และ persistence reload
