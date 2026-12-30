# NINO Over-engineering — Complexity Guardrails & Conditional Pathways

## จุดประสงค์

เอกสารนี้เป็น **รั้วนำทาง (guardrails)** สำหรับการเลือกขนาดและความซับซ้อนของวิธีแก้ปัญหาใน NINO ไม่ใช่กำแพงจำกัดความคิดหรือการเพิ่มความสามารถ

หลักตั้งต้นคือเลือกวิธีที่เรียบง่ายที่สุดซึ่งยังตอบโจทย์ได้ครบ ปลอดภัย เชื่อถือได้ ทดสอบได้ และดูแลต่อได้ เมื่อมีเงื่อนไขหรือหลักฐานที่ชัดเจน การเพิ่ม abstraction, module, service, dependency, data store หรือ orchestration ก็เป็นทางเลือกที่เหมาะสมได้

**ความเรียบง่ายไม่เท่ากับการตัดความสามารถที่จำเป็น** และ **ความซับซ้อนไม่ได้แปลว่าออกแบบผิดเสมอไป** สิ่งที่ต้องพิจารณาคือเหตุผล ผลกระทบ และความสามารถในการดูแลตลอดอายุระบบ

## ขอบเขตการใช้งาน

ใช้เป็นกรอบคิดกับ Product/UX, Software Architecture, Android, Rust/WASM, APIs, databases, AI/ML และ MiM, data/analytics, security/privacy, performance, reliability/SRE, DevOps, testing, documentation และ project delivery

## 1. รั้วชั้นแรก: เข้าใจโจทย์ก่อนเลือกโครงสร้าง

ก่อนลงมือกับงานที่มีผลต่อการออกแบบหรือขอบเขต ให้ระบุ:

- ผลลัพธ์ที่ผู้ใช้หรือระบบต้องได้รับ
- ข้อกำหนดและข้อจำกัดที่ตรวจสอบได้
- ปัญหาปัจจุบันหรือ failure mode ที่กำลังแก้
- acceptance criteria ที่สังเกตหรือทดสอบได้
- ขอบเขตที่ตั้งใจรวมและสิ่งที่เลื่อนไปพิจารณาภายหลัง

แยก **ข้อเท็จจริง**, **สมมติฐาน**, **ความเป็นไปได้ในอนาคต** และ **สิ่งที่ยังไม่ทราบ** ออกจากกัน หากข้อมูลที่ขาดอาจเปลี่ยนการตัดสินใจเชิงสถาปัตยกรรม ให้ตรวจเพิ่มหรือทำ prototype ขนาดเล็กก่อนตัดสินใจถาวร

## 2. รั้วชั้นที่สอง: ตรวจของเดิมและเจ้าของความรับผิดชอบ

สำรวจ source of truth, callers, data ownership, lifecycle, tests, policies และ integrations ที่มีอยู่แล้ว

เลือกแนวทางตามเงื่อนไข:

- **Reuse:** เมื่อ contract, lifecycle, security boundary และข้อจำกัดของ component เดิมตรงกับโจทย์
- **Extend:** เมื่อเจ้าของเดิมรองรับความรับผิดชอบใกล้เคียง และการขยายยังรักษา cohesion กับ compatibility
- **Adapter / integration:** เมื่อมีระบบเดิมที่ควรคงอิสระ แต่ต้องเชื่อมกันผ่านสัญญาที่ชัดเจน
- **New component:** เมื่อมีขอบเขตใหม่ที่พิสูจน์ได้ เช่น ownership, deployment, trust, failure isolation, performance หรือ capability ที่ของเดิมรองรับไม่ได้อย่างเหมาะสม
- **Replace / consolidate:** เมื่อหลักฐานแสดงว่าระบบเดิมซ้ำซ้อน ดูแลยาก หรือไม่ตอบ requirement แล้วมีแผน migration และ rollback ที่ปลอดภัย

การ reuse เป็นค่าเริ่มต้นที่ควรตรวจสอบ ไม่ใช่ข้อบังคับ หากการ reuse ทำให้ coupling สูงขึ้น ละเมิด ownership หรือทำให้ security/reliability แย่ลง การแยกส่วนอย่างมีขอบเขตอาจเป็นคำตอบที่ดีกว่า

## 3. รั้วชั้นที่สาม: เลือกระดับความซับซ้อนตามหลักฐาน

เปรียบเทียบตัวเลือกอย่างน้อยตามลำดับนี้:

1. ไม่เปลี่ยนโค้ด หรือปรับ configuration/documentation
2. แก้เฉพาะจุดด้วย implementation ตรงไปตรงมา
3. ขยาย component ที่มีอยู่
4. เพิ่ม abstraction, module หรือ subsystem ใหม่เมื่อข้อก่อนหน้าไม่ตอบเงื่อนไขสำคัญ

ลำดับนี้เป็นเครื่องช่วยคิด ไม่ใช่ขั้นตอนบังคับตายตัว สามารถเลือกทางที่ซับซ้อนกว่าได้ทันทีเมื่อมีหลักฐานเพียงพอว่าทางเลือกที่เล็กกว่าจะสร้างความเสี่ยง ต้นทุน หรือข้อจำกัดที่สูงกว่า

## 4. เงื่อนไขที่รองรับการเพิ่มความซับซ้อน

การเพิ่มโครงสร้างมีเหตุผลเมื่อเข้าเงื่อนไขหนึ่งข้อหรือหลายข้อ พร้อมหลักฐานที่เหมาะสม:

| เงื่อนไข | หลักฐานที่ใช้รองรับ | แนวทางที่อาจเหมาะสม |
|---|---|---|
| Requirement หรือ user journey ต้องการ capability ใหม่ | acceptance criteria, user scenario, product decision | module, interface หรือ workflow เพิ่มเติม |
| มี trust/security boundary ที่ต่างกัน | threat model, permission model, security test | sandbox, isolation, policy enforcement |
| มี ownership หรือ lifecycle แยกกันจริง | data ownership, release cadence, failure domain | module/service หรือ API boundary |
| ข้อจำกัดด้าน performance | benchmark ที่ทำซ้ำได้บน workload/อุปกรณ์เป้าหมาย | optimized path, native component, cache หรือ scheduler |
| ความต้องการ reliability/recovery | failure analysis, SLO, recovery test | redundancy, queue, checkpoint หรือ recovery path |
| Compatibility หรือ migration ต้องรองรับหลายรุ่น | version matrix, migration test, contract test | adapter, versioned API, staged migration |
| ข้อมูลหรือปริมาณงานเติบโตเกินระบบเดิม | telemetry, query profile, capacity evidence | storage/index/pipeline ที่เหมาะสม |
| มี use case หลายแบบที่ใช้ contract ร่วมกันจริง | caller ที่มีอยู่, stable contract, repeated implementation | abstraction หรือ shared library |
| ข้อกำหนด accessibility, privacy, compliance หรือ safety | applicable policy, audit evidence, user need | control หรือ dedicated flow ที่จำเป็น |

หากมีความเสี่ยงสูงแต่หลักฐานยังไม่ครบ ให้ใช้การตรวจสอบเพิ่ม, threat analysis, prototype หรือ staged rollout เป็นทางผ่าน แทนการเดาหรือปิดโอกาสพัฒนา

## 5. คิดต้นทุนตลอดอายุระบบ

สำหรับ component ใหม่หรือการขยายที่มีผลมาก ให้พิจารณา:

- ผู้รับผิดชอบ component และข้อมูลคือใคร
- lifecycle: start, stop, update, monitor, migrate, recover และ retire เป็นอย่างไร
- dependencies, failure modes และ operational toil ที่เพิ่มขึ้นมีอะไรบ้าง
- ใช้ permissions, network, secrets, storage, CPU/RAM, battery หรือ user attention เท่าใด
- มี test, observability, rollback และ removal path แบบใด
- component ใหม่นี้ทำให้ส่วนอื่นเรียบง่ายหรือมีความสามารถเพิ่มขึ้นอย่างไร

หากยังระบุ owner หรือ lifecycle ไม่ได้ ให้เริ่มจาก prototype หรือขอบเขตทดลองที่ควบคุมได้ แล้วเก็บข้อมูลให้ครบก่อนขยายเป็นส่วนถาวร

## 6. แนวทางตามแขนงงาน

### Product strategy และ UX
- เริ่มจากปัญหาของผู้ใช้และผลลัพธ์ที่ต้องการ
- เลือก flow ที่ชัดเจนก่อนเพิ่มหน้าจอ toggle, dashboard หรือ settings
- เพิ่ม advanced controls เมื่อมี use case และผู้ใช้ที่ต้องการจริง พร้อมทำให้ค้นพบได้
- วัด task completion, comprehension, accessibility, trust และ user outcomes มากกว่านับจำนวน feature

### Software และ platform architecture
- รักษา ownership boundaries และ lifecycle semantics ของ platform
- ใช้ module/service เมื่อมีเหตุผลด้าน ownership, deployment, scale, trust, performance หรือ failure isolation
- ใช้ direct implementation เมื่ออ่านง่ายและดูแลได้ดี; ใช้ abstraction เมื่อ contract มีความหมายและมีผู้ใช้จริง
- ระบุให้ชัดว่า architecture ส่วนใดเป็น implemented, planned หรือ proposed

### Distributed systems และ APIs
- พิจารณา latency และ failure modes ที่เพิ่มจาก network hop, queue, retry, cache, replica และ asynchronous boundary
- เลือก distribution เมื่อมีเหตุผลด้าน independent deployment, scale, trust หรือ availability
- ออกแบบ ownership, versioning, error semantics, idempotency และ timeout ให้พอดีกับขอบเขตจริง
- กำหนด retry budget และ fallback behavior ที่ตรวจสอบได้

### Android และ mobile
- ใช้ Android OS เป็น authority สำหรับ package installation, permissions, Activity/process lifecycle และ background execution
- แยก APK staging ออกจาก installation; ใช้ PackageInstaller และ consent flow ตาม platform
- เพิ่ม service, worker, WebView pool หรือ scheduler เมื่อ profiling และ lifecycle requirement รองรับ
- ประเมิน offline behavior, battery, memory pressure, thermal limits, accessibility และ user consent

### AI, agents และ machine learning
- แยก capability ของ model ออกจาก prompt, retrieval, tools, memory และ application logic
- สร้าง baseline task set และ evaluation ก่อนเปลี่ยน model size, architecture, quantization, context, retrieval หรือ inference runtime
- พิจารณาคุณภาพข้อมูล, task framing, evaluation และ runtime efficiency ก่อนเพิ่ม parameters หรือ orchestration
- เพิ่ม agent/vector store/retrieval/orchestration เมื่อมี task separation, retrieval need, persistence requirement หรือ measured benefit ที่ชัดเจน
- เลือกขนาดระบบตาม quality, latency, privacy และ device constraints; แสดง fallback และสถานะ unknown อย่างตรงไปตรงมา

### Data, analytics และ storage
- ระบุการตัดสินใจที่ metric หรือ dataset จะสนับสนุนก่อนสร้าง pipeline/dashboard
- กำหนด grain, provenance, freshness, ownership, quality checks และ retention
- เพิ่ม data store เมื่อระบบเดิมติดข้อจำกัดด้าน isolation, query, scale, durability หรือ security ที่พิสูจน์ได้
- เก็บข้อมูลเท่าที่จำเป็นตาม purpose และ retention policy

### Security, privacy และ safety
- ใช้ least privilege, data minimization และ trust boundaries ที่สอดคล้องกับ threat model
- วาง enforcement ที่ authority boundary จริง และทดสอบทั้ง allowed/denied paths
- เลือก validation, sandboxing, provenance, consent, auditability และ recovery ตามระดับความเสี่ยงและข้อกำหนด
- การลดความซับซ้อนควรรักษาระดับการคุ้มครองเดิมหรือดีขึ้น พร้อมหลักฐานจาก tests/review

### Reliability, SRE และ operations
- ผูก observability กับ actionable signals, service objectives และผู้รับผิดชอบ
- กำหนด bounds สำหรับ queues, retries, timeouts, concurrency, resource use และ failure propagation
- ใช้ graceful degradation และ recovery path ตามผลกระทบที่ยอมรับได้
- นับ alert load, maintenance, upgrades, secrets rotation และ recovery เป็น lifecycle cost

### Performance และ resource engineering
- เริ่มจาก baseline และ workload ที่เป็นตัวแทน
- บันทึก device/build/revision, workload, sample size และ measurement method
- ประเมิน CPU, memory, latency, throughput, energy, thermal behavior และ reliability ตามบริบท
- เลือก optimization เมื่อผลที่วัดได้คุ้มกับความซับซ้อนที่เพิ่มขึ้น

### Testing และ delivery
- เลือก tests ตาม behavior, regression risk และ boundary ที่เปลี่ยน
- แยก PR ให้ focused และ independently verifiable
- ระหว่างพัฒนาใช้ targeted tests; ก่อนรวมใช้ required gates บน exact candidate SHA
- เมื่อ gate ล้มเหลว ให้ใช้ logs และ evidence หา root cause แล้วแก้บน SHA ใหม่
- ใช้ workflow ที่มีอยู่ก่อน และเพิ่ม workflow เมื่อมี validation gap ที่อธิบายได้

### Documentation และ governance
- ใช้ canonical source ต่อหนึ่งข้อเท็จจริง แล้ว link แทนการคัดลอกซ้ำ
- แยก stable invariants ออกจาก generated/live state
- ใช้ ADR กับการตัดสินใจที่มีผลระยะยาว ต้นทุนสูง หรือย้อนกลับยาก
- ระบุ implemented, planned, tested และ unknown ให้ชัด
- เพิ่ม checklist, dashboard หรือ governance artifact เมื่อมีผู้ใช้และ action owner ที่ชัดเจน

## 7. NINO-specific decision context

- **Command Center:** เป็น control plane สำหรับ app discovery, lifecycle coordination, routing และ resource policy; Home UI ไม่จำเป็นต้องเป็นจุดที่ทุก app operation ต้องผ่าน
- **Android / Kotlin:** ดูแล OS integration, launcher, Activities, permissions และ platform lifecycle
- **Rust:** ใช้กับ reusable core หรือ performance-sensitive service เมื่อ benchmark และ boundary รองรับ
- **Blood / WASM:** ใช้กับ modular experiences เมื่อ sandbox/capability boundary มีประโยชน์ที่พิสูจน์ได้
- **MiM:** เพิ่ม model size, data, memory footprint หรือ orchestration เมื่อ evaluation แสดง capability gain ที่คุ้มกับ device/runtime cost
- **App Vault:** แยก NINO-native modules ออกจาก Android APK staging/installation และรักษา consent, provenance, integrity, rollback และ data ownership
- **Offline-first:** ให้ความสำคัญกับ local capability และ free/existing paths; cloud integration เป็นทางเลือกเมื่อมี use case, privacy model และ authorization รองรับ
- **Source of truth:** generated state, House summaries, manifests และ dashboards ควรมี canonical producer ที่ระบุได้

หลักเหล่านี้เป็นบริบทประกอบการตัดสินใจ และปรับได้เมื่อ implementation, platform constraints หรือหลักฐานใหม่เปลี่ยนไป

## 8. Review canvas: ตรวจความพอดีโดยไม่ปิดทางเลือก

สำหรับงานที่มีผลเชิงสถาปัตยกรรม ให้สรุปคำตอบสั้น ๆ:

1. โจทย์และ acceptance criteria คืออะไร?
2. ระบบเดิมมีส่วนใดที่ตอบโจทย์ได้แล้ว?
3. ตัวเลือกที่เรียบง่ายที่สุดคืออะไร และติดข้อจำกัดตรงไหน?
4. ความซับซ้อนที่เพิ่มขึ้นแต่ละส่วนรองรับเงื่อนไขใด?
5. หลักฐานใดแสดงประโยชน์หรือความเสี่ยงที่ต้องจัดการ?
6. owner, lifecycle, cost และ rollback เป็นอย่างไร?
7. ผลต่อ security, privacy, accessibility, battery, memory, latency และ user burden คืออะไร?
8. จะทดสอบและประเมินผลหลังใช้งานจริงอย่างไร?
9. มีส่วนใดเริ่มแบบ reversible experiment ได้?
10. เงื่อนไขใดจะทำให้ขยาย ลด หรือเปลี่ยนแนวทางในอนาคต?

คำตอบไม่จำเป็นต้องยาวเท่ากันทุกงาน งานเล็กใช้เหตุผลสั้น ๆ ได้ ส่วนงานที่มีผลต่อ security, data, lifecycle หรือ architecture ควรมีหลักฐานและ decision record มากขึ้น

## 9. สัญญาณเตือนและทางเลือกในการปรับ

| สัญญาณ | คำถามที่ช่วยตัดสินใจ | ทางเลือก |
|---|---|---|
| abstraction มี caller เดียว | มี contract หรือ boundary ที่ต้องรักษาหรือไม่? | ใช้ direct implementation หรือเก็บ interface ไว้เฉพาะเมื่อมีประโยชน์ |
| service ซ้อนกับ owner เดิม | ownership แยกจริงหรือไม่? | reuse, extend, adapter หรือ consolidate |
| ออกแบบเพื่อ scale ในอนาคต | มี demand/benchmark หรือ capacity forecast หรือไม่? | prototype, record assumption, revisit เมื่อมีข้อมูล |
| diff โตเกินโจทย์ | ส่วนใดจำเป็นต่อ acceptance criteria? | แยกเป็น focused slices |
| configuration มีมากกว่า use case | แต่ละ option มีผู้ใช้และ scenario หรือไม่? | ลด options หรือเพิ่ม defaults ที่เหมาะสม |
| dependency ใหม่สำหรับงานเล็ก | platform/library เดิมรองรับได้หรือไม่? | reuse dependency เดิมหรือ implementation ที่มีขอบเขต |
| retry/fallback หลายชั้น | แต่ละชั้นแก้ failure mode ใด? | กำหนด retry budget และ observability |
| dashboard ไม่มี action owner | ใครใช้ข้อมูลและทำอะไรต่อ? | รวมในรายงานเดิมหรือกำหนด owner |
| model ใหญ่ขึ้นแต่ evaluation ไม่ดีขึ้น | bottleneck อยู่ที่ data, task, runtime หรือ model? | กลับไปเทียบ baseline และทดลองทีละปัจจัย |
| simplification ลด guard/test | invariant หรือ threat ใดได้รับผล? | ปรับ implementation โดยรักษา protection level |

## 10. ทางผ่านเมื่อมีเหตุผลให้ซับซ้อน

เมื่อ requirement, security, privacy, safety, accessibility, compliance, data integrity, compatibility, recovery หรือ measured performance ทำให้ต้องใช้โครงสร้างที่ใหญ่ขึ้น ให้ดำเนินการตามทางผ่านนี้:

1. ระบุเงื่อนไขที่ต้องรองรับและผลกระทบหากไม่ทำ
2. อ้างอิง evidence, test, policy, benchmark หรือ user requirement
3. เปรียบเทียบทางเลือกและอธิบายว่าทำไมวิธีที่เรียบง่ายกว่าจึงไม่เพียงพอ
4. จำกัด blast radius และกำหนด owner/lifecycle
5. วาง tests, observability, rollback และ recovery ตามระดับความเสี่ยง
6. แบ่ง rollout/migration เป็นขั้นเมื่อทำได้
7. ทบทวนหลังได้ข้อมูลจริง แล้วปรับระดับความซับซ้อนให้เหมาะสมอีกครั้ง

## 11. หลักการทบทวนและปรับเปลี่ยน

รั้วนี้เป็นเครื่องมือช่วยตัดสินใจที่ทบทวนได้ เมื่อข้อกำหนด ผู้ใช้ เทคโนโลยี หรือหลักฐานเปลี่ยนไป การตัดสินใจเดิมสามารถปรับได้

เป้าหมายไม่ใช่ทำให้ทุกระบบมีขนาดเล็กที่สุด แต่คือทำให้แต่ละส่วนมีความซับซ้อนเท่าที่จำเป็นต่อความสามารถ ความปลอดภัย ความเชื่อถือได้ และการดูแลระยะยาว

## 12. แหล่งอ้างอิง

เอกสารนี้เป็นการสังเคราะห์แนวคิดทางวิศวกรรมอย่างอิสระ ไม่ใช่การนำ third-party skill หรือ prompt มาติดตั้งโดยตรง

### Engineering and architecture
- Google Engineering Practices — What to look for in a code review: https://google.github.io/eng-practices/review/reviewer/looking-for.html
- Martin Fowler — YAGNI: https://martinfowler.com/bliki/Yagni.html
- Agile Alliance — Simple Design: https://agilealliance.org/glossary/simple-design/
- Google SRE — Simplicity: https://sre.google/workbook/simplicity/
- Microsoft Azure Well-Architected — Simplify: https://learn.microsoft.com/azure/well-architected/reliability/simplify
- AWS Well-Architected — Design principles: https://docs.aws.amazon.com/wellarchitected/latest/framework/fnd-design-principles.html
- Rust API Guidelines: https://rust-lang.github.io/api-guidelines/
- Kubernetes API Concepts: https://kubernetes.io/docs/reference/using-api/api-concepts/

### Community agent-skill patterns reviewed
- alvindemesadev/boring-engineering: https://github.com/alvindemesadev/boring-engineering
- sickn33/agentic-awesome-skills — moyu: https://github.com/sickn33/agentic-awesome-skills/tree/main/skills/moyu
- imnayakshubham/engineering-guardrails: https://github.com/imnayakshubham/engineering-guardrails
- linchpin/skills — engineering-discipline: https://github.com/linchpin/skills
- Robot-Inventor/agent-skills — simple-engineering: https://github.com/Robot-Inventor/agent-skills

External skill repositories and their licensing can change. This document summarizes general ideas and links to sources; it does not redistribute their scripts, prompts, or skill text.
