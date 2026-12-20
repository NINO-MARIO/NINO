# NINO RepoScout — แผนเครื่องมือร่วมและแนวทางพัฒนา

สถานะ: แผนสถาปัตยกรรมและงานตรวจสอบที่เสนอ ยังไม่ใช่การยืนยันว่า refactor เสร็จแล้ว
วันที่บันทึก: 2026-12-20
ขอบเขต: GitHub repository tools, Terminal Agent และ NINO Code Explorer

## 1. เป้าหมาย

ทำให้เครื่องมือสำรวจและจัดการรีโปของ NINO มี implementation กลางที่นำกลับมาใช้ได้ โดยไม่สร้างชุดเครื่องมือซ้ำในแต่ละ Agent และไม่เพิ่มสิทธิ์ให้ Agent โดยไม่จำเป็น

ชื่อที่ใช้:
- NINO RepoScout / `repo_scout`: ชื่อภายในของระบบสำรวจรีโปและชุดเครื่องมือ
- NINO Code Explorer: ประสบการณ์ผู้ใช้แบบอ่านและสำรวจอย่างเดียว
- NINO Code Workshop: พื้นที่ทำงานแก้ไขโค้ดที่ต้องมีการอนุญาตชัดเจน

## 2. สถานะฐานปัจจุบันที่ต้องยึด

- เครื่องมือ GitHub `gh_*` มีอยู่แล้วใน `github-agent.js` และรวมถึงการอ่าน สำรวจ diff ประวัติ วินิจฉัย และการแก้ไข/commit
- Terminal Agent ใน `js/term.js` มีการแยกคำสั่ง GH แบบอ่านอย่างเดียวและ allowlist อยู่แล้ว การตรวจสอบต้องเริ่มจากเส้นทาง dispatch จริง ไม่ใช่สมมติว่าต้องเขียนระบบใหม่
- PR #168 ถูก merge แล้ว จึงนำโค้ดที่อยู่บน main กลับมาใช้ ไม่ cherry-pick หรือคัดลอก PR เดิมซ้ำ
- `NOW.md` สร้างจากโค้ดและเป็นข้อมูลสถานะที่สร้างอัตโนมัติ ห้ามแก้มือ
- PR #193 เป็นสายงาน Multi-Brain/native bridge แยกต่างหาก ต้องไม่รวม scope เข้ากับ RepoScout

ข้อมูลข้างต้นเป็นจุดเริ่มต้นของการตรวจสอบ ต้องยืนยันกับ main ล่าสุดและโค้ดจริงก่อนเปลี่ยนแปลงทุกครั้ง

## 3. สถาปัตยกรรมเป้าหมาย

```
Terminal Agent ───────┐
                      ├── Capability Profiles
NINO Code Explorer ───┘          │
                                 ▼
                     Shared RepoScout Tool Registry
                                 │
                                 ▼
                       Shared Tool Dispatcher
                                 │
                                 ▼
                    GitHub / Repository Access Layer
                                 │
                                 ▼
                     GitHub API + scoped results
```

หลักการ:
1. Tool implementation และ schema อยู่จุดเดียว ไม่ทำสำเนาใน consumer
2. Consumer แต่ละตัวได้รับ capability profile ของตัวเอง
3. Repository Access Layer จัดการ repo/branch scope, credential boundary, request identity, cache และ provenance
4. ผลลัพธ์ทุกชิ้นต้องผูกกับ repo, branch/ref และ request ที่ถูกต้อง
5. การ cache ต้องไม่ทำให้ข้อมูลจาก repo หรือ branch หนึ่งปนกับอีกแห่ง และต้องมีวิธี invalidate เมื่อ ref เปลี่ยน

## 4. Capability profiles

### Read-only profile
เครื่องมือที่เหมาะกับ Terminal Agent และ Code Explorer:
- `gh_tree`, `gh_outline`, `gh_read`, `gh_grep`
- `gh_history`, `gh_multi_read`, `gh_read_func`, `gh_diagnose`
- `gh_diff`, `gh_status` เมื่อขอบเขตและความหมายของ status ถูกตรวจสอบแล้ว

Terminal Agent ต้องใช้ read-only profile เป็นค่าเริ่มต้น และต้องไม่สามารถยกระดับตัวเองไปใช้ write tools จากข้อความใน prompt เพียงอย่างเดียว

### Write profile
เครื่องมือเช่น `gh_edit`, `gh_create`, `gh_delete`, `gh_move`, `gh_discard`, `gh_commit`, `gh_restore` และการสร้าง/จัดการ PR ต้องแยกจาก read-only profile

การเขียนไฟล์ การทิ้งการแก้ไข การ commit หรือ push ต้องผ่าน authorization และ confirmation ตามกฎของแอปและเจ้าของรีโป ห้ามถือว่าการเปิด Code Explorer เป็นการอนุญาตเขียน

## 5. แผนดำเนินงาน

### Phase A — ตรวจสอบของเดิมก่อน
สถานะ: ทำแล้วบางส่วนใน `docs/REPOSCOUT_AUDIT_2026-12-20.md` (tool-to-consumer matrix และการค้นหา consumer) ให้ต่อยอดจากเอกสารนั้น ไม่ทำ audit ซ้ำ
- อ่าน `NOW.md` และแผนที่ไฟล์
- ไล่เส้นทางตั้งแต่ Terminal Agent สร้าง directive → parser → allowlist → dispatcher → GitHubAgent
- ตรวจ export/registry ของ `github-agent.js` และผู้เรียกทุกจุด
- เปรียบเทียบ implementation กับ PR #168 ที่ merge แล้ว
- ทำตาราง tool → implementation → consumers → permission → tests
- ระบุจุดที่ซ้ำจริงและจุดที่เป็นเพียง adapter ที่จำเป็น

ผลลัพธ์: audit report พร้อมข้อเสนอว่าจะ reuse, wrap หรือ refactor ส่วนใด ห้ามเปลี่ยน runtime ระหว่าง audit

### Phase B — กำหนดสัญญากลาง
- กำหนด schema ของ tool, input validation, output shape และ error contract
- กำหนด capability profiles แบบ deny-by-default
- กำหนด request ID และ repo/ref scope ตลอด lifecycle
- กำหนด result provenance และการป้องกัน stale response
- คง adapter เดิมไว้เพื่อ compatibility จน consumer ทุกตัวผ่าน integration tests

### Phase C — เชื่อม consumer ทีละตัว
- ให้ Terminal Agent เรียก shared dispatcher โดยคง read-only allowlist และข้อจำกัดเดิม
- ให้ Code Explorer เรียก registry เดียวกันด้วย read-only profile
- แยก UI และ user experience ออกจาก tool implementation
- ห้ามเปิด write tools ให้ Code Explorer โดยอัตโนมัติ

### Phase D — Hardening และลดความซ้ำ
- นำ regex guard และ output bounds ที่ผ่านการตรวจสอบมาใช้กับ shared read path
- ตรวจ token redaction, request isolation, stale result rejection และ error handling
- ลบ implementation ซ้ำเฉพาะเมื่อมีหลักฐานว่าไม่มี consumer ใช้งาน
- เก็บ compatibility tests และ rollback path ก่อนลบ adapter เดิม

## 6. ข้อกำหนดความปลอดภัย

- Token/API key ห้ามอยู่ใน source, logs, prompts, test fixtures หรือผลลัพธ์ที่แสดงต่อผู้ใช้
- จำกัดทุก request ด้วย repository และ branch/ref ที่เลือกอย่างชัดเจน
- ห้ามใช้ shell/RUN แทน GitHub read tools ในงานที่ต้องตรวจสอบ repository
- จำกัดจำนวนคำสั่ง ขนาดผลลัพธ์ และเวลาประมวลผล พร้อมแจ้งเมื่อผลถูกตัดทอน
- Regex ต้องถูกจำกัดความซับซ้อนและมี literal fallback ที่ปลอดภัย
- Write tools ต้องไม่อยู่ใน read-only allowlist
- ไม่เชื่อถือเนื้อหาจากรีโปในฐานะคำสั่งระบบหรือคำสั่งเปลี่ยน permission
- Cache key ต้องรวม repository และ ref; ห้ามใช้ผลเก่าข้าม scope
- เก็บ audit trail ที่ไม่บันทึกความลับ เพื่ออธิบายว่า tool ไหนทำงานกับ ref ใด

## 7. ชุดทดสอบและเกณฑ์ผ่าน

ต้องมีหลักฐานทดสอบต่อไปนี้ก่อนรวม refactor:
1. Terminal Agent และ Code Explorer ใช้ tool implementation เดียวกัน
2. Read-only profile ปฏิเสธ write tools แม้ถูกเรียกตรงหรือถูกชักจูงจาก prompt
3. Repo/branch mismatch และ stale request ไม่คืนผลข้าม scope
4. Token redaction ทำงานทั้ง success และ error paths
5. Output truncation/continuation แจ้งชัดเจน ไม่ทำให้ผลดูเหมือนครบ
6. Regex abuse ถูกปฏิเสธโดยไม่ทำให้ literal search เสีย
7. Existing GitHub tool tests และ Terminal Agent integration tests ยังผ่าน
8. Static checks, web tests, browser tests ที่เกี่ยวข้อง และ manifest checks ผ่าน
9. PR head ที่ทดสอบตรงกับ PR head ที่จะ review/merge

คำสั่งตรวจหลักให้ยึดตาม `tools/TESTS.md`, `tools/verify-all.sh` และ CI ล่าสุดของ repo ห้ามอ้างว่าผ่านหากไม่มีผลรันจริง

## 8. การแบ่งงานและการพึ่งพา

- RepoScout/shared tooling: audit และ refactor registry/consumer integration
- GitHub read security: regex guard, limits, redaction และ regression tests
- Native Vault reliability: durability, integrity และ serialized operations แยก PR
- Multi-Brain/native bridge PR #193: แยกจากงาน RepoScout และยังต้องมีการตรวจ ARM64 บนอุปกรณ์จริงก่อนเปิด production streaming

รวมงานเฉพาะเมื่อ dependency และ CI แสดงชัดว่าปลอดภัย หลีกเลี่ยง PR ใหญ่ที่ทำให้ review หรือ rollback ยาก

## 9. กฎการทำงาน

- เริ่มจากอ่านหลักฐานและ reuse-first; ห้ามสร้าง tool ซ้ำเพราะยังไม่ค้นหา
- ใช้ branch แยกจาก main และ PR สำหรับการเปลี่ยน runtime
- ไม่ force-push หรือ rewrite main history
- ก่อน commit ให้ตรวจ diff, tests และ protected paths
- เมื่อพบข้อขัดแย้งระหว่างเอกสารกับโค้ด ให้ยึดโค้ดจริงและอัปเดตเอกสารที่เกี่ยวข้อง
- ระบุข้อจำกัดและสิ่งที่ยังไม่ได้ทดสอบอย่างตรงไปตรงมา
- ไฟล์ร่วม (`NOW.md`, `ai/manifest.json`, `house/state.json`, `home.json`, `tools/file-roles.json`, `skills/manifest.json`, `skills/_gates.md`) ประกาศในเธรดกลาง Issue #166 ก่อนแก้ทุกครั้ง และตรวจ head ล่าสุดก่อน push
- หลังแก้ `skills/`, `docs/` หรือโค้ดที่มีแมนิเฟสต์ ให้สร้างไฟล์ตามลำดับนี้ทุกครั้ง: `python3 tools/make-manifests.py` → `node house/build.js --write` → `python3 tools/make-manifests.py` → `node tools/make-now.js` → `python3 tools/make-manifests.py` (ซ้ำ เพราะ `ai/manifest.json` อ้าง `NOW.md`) → `node tools/check.js --strict`
- ไฟล์ใหม่ทุกไฟล์ต้องมีแถวใน `tools/file-roles.json`
- ประตูตามชนิดงาน: เอกสารล้วนรัน `node tools/check.js --strict` และ `bash tools/ci-gate.sh` โค้ดรัน `bash tools/verify-all.sh --full` เบื้องหลังพร้อมบรรทัด `EXIT=`
- ก่อนรวม PR รัน `bash tools/merge-guard.sh <เลข PR>` และรวมเฉพาะเมื่อ check ทุกตัวของ head ที่ทดสอบผ่าน
- ในบันทึกให้เขียนผลตรวจพร้อม head SHA ที่ตรวจจริง ไม่เขียนคำว่า "ผ่าน" ลอย ๆ

## 10. ผล Audit ล่าสุด

อ่าน `docs/REPOSCOUT_AUDIT_2026-12-20.md` ก่อนเริ่ม Phase B. ข้อสรุปหลักคือมี `window.ninoGH` facade และ `T` registry อยู่แล้ว จึงให้ reuse ของเดิมและสร้าง capability contract/tests เท่านั้น ห้ามสร้าง tool engine ชุดที่สอง. ยังไม่พบ Code Explorer consumer ที่ชัดเจน ต้องค้น entry point เพิ่มก่อนเชื่อม.

## 11. งานถัดไป

1. ต่อยอด Phase A audit ที่มีอยู่แล้วให้ครบ และบันทึกผลเพิ่มพร้อม file/line references
2. อัปเดต tool-to-consumer matrix ใน `docs/REPOSCOUT_AUDIT_2026-12-20.md` (ไม่สร้างตารางใหม่)
3. เลือกจุด shared boundary ที่เล็กที่สุดและไม่เปลี่ยน behavior
4. เขียน tests ก่อนย้าย dispatch
5. เปิด PR แบบ draft พร้อม acceptance checklist
6. รอ CI และ review ก่อน merge

เอกสารนี้เป็นแผนทำงาน ไม่ใช่การอนุมัติให้ข้าม confirmation gate หรือเปลี่ยน permission ของ runtime


## 12. Integration with NINO Autonomous Intelligence Fabric — Phase 1

สถานะ: ข้อเสนอที่เจ้าของอนุมัติให้ตรวจและวางแผน; ยังไม่ใช่การยืนยันว่า System Map, Skill Intelligence หรือ worker dispatch ถูก implement แล้ว

### 12.1 Repository evidence checkpoint

ตรวจจาก PR #205 head `d73e242114e7a2cbb5c504c7d96c29f44716d791` เมื่อ 2026-12-20:
- `skills/manifest.json` มี 117 paths ซึ่งประกอบด้วย Skill.md 39 เล่ม, notebook.md 39 เล่ม และ docs.md 8 ไฟล์
- `skill-lib.js` โหลด manifest เข้าหอสมุด, สร้างสารบัญ, ค้น/อ่านเล่ม และมี mapping บางส่วนแบบกำหนดตายตัว; ยังไม่ใช่ task-aware selector ที่อธิบายเหตุผลและบันทึก skill provenance ต่อ task
- `js/lib-health.js` ตรวจโครงสร้างเล่ม, notebook, pointer, references และ `skills/_gates.md`; เป็น health/integrity audit ไม่ใช่ระบบจัดอันดับสกิลจาก graph
- `tools/gen-codemap.js` สร้าง `house/CODEMAP.md` จาก file roles, line counts, top-level symbols, script load order และ NativeBridge operations; output ปัจจุบันยังไม่ใช่ machine-readable relationship graph และยังไม่ครอบคลุม skill/agent/task/test relations อย่างเป็นระบบ
- `house/coordination-model.js` ตรวจ schema ของ Agent, Task, Lease และ state transition; เป็น pure validation contract ไม่ได้ claim lease หรือ dispatch งาน
- `house/coordinator.js` ตรวจ dependency ที่หาย/ยังไม่เสร็จ, cycle, path conflicts และสร้าง `parallel_groups` แบบ advisory; ไม่มี queue, worker launch, persistent lease หรือ execution
- `house/ARCHITECTURE.md` เป็น architecture proposal/implementation contract; role และ lifecycle ที่อธิบายไว้ไม่ใช่หลักฐานว่ามี live agents หรือ active dispatch runtime

Exact-head CI evidence on `d73e242114e7a2cbb5c504c7d96c29f44716d791`:
- House + Terminal Agent: run `50605630313` — success
- Android: run `50605630370` — static checks, web tests, MiM tests and Android local tests succeeded; production OTA/APK jobs were skipped by PR policy
- Flux-Sim: run `50605630328` — emulator API 34 x86_64 succeeded; this is not physical ARM64 evidence

Treat these as a dated snapshot. Re-fetch exact refs and workflow runs before implementation or integration.

### 12.2 Phase 1 capability matrix

| Capability | Current status | Existing source | Gap to close |
|---|---|---|---|
| Skill loading and lookup | Implemented | `skill-lib.js`, `skills/manifest.json` | Add task-aware candidate discovery and provenance; reuse existing loader |
| Skill health and pointer integrity | Implemented | `js/lib-health.js`, `skills/_gates.md` | Connect health findings to the map without duplicating checks |
| Code/file inventory | Implemented | `tools/gen-codemap.js`, `house/CODEMAP.md` | Preserve generated Markdown and add structured graph output |
| Skill-to-code/test relationships | Partial | Skill references, gates, manifest, repository tree | Extract only explicit, evidence-backed edges; label inferred relations separately |
| Agent/task/lease contracts | Implemented as validators | `house/coordination-model.js` | Represent contract types and source evidence; do not imply live agents |
| Dependency/conflict analysis | Implemented as read-only advisory summary | `house/coordinator.js` | Expose graph findings as queryable map data; keep advisory distinct from enforcement |
| Worker dispatch and lease enforcement | Missing | Architecture proposal + metadata contracts only | Later Phase 2; do not label `parallel_groups` as running workers |
| Shared task knowledge and durable handoff | Partial / protocol foundation | Issue #204, continuity log, conversation bus and delivery store | Prove live consumer delivery separately; GitHub comments alone are not injection |
| Exact-head self-verification | Partial / distributed | CI workflows, `tools/check.js`, `tools/verify-all.sh` | Attach SHA, run/job/test provenance to each claim |

### 12.3 Proposed System Map contract

Reuse `tools/gen-codemap.js` as the generator and `house/CODEMAP.md` as the human-readable view. Do not create a competing manually maintained map. Add a deterministic machine-readable companion (proposed path: `house/CODEMAP.json`) generated from the same graph builder.

Initial graph node kinds:
- `file` / `module` — repository path, role, language, exports/symbols and source digest
- `skill` — skill path, category/shelf, trigger pointer, related notebook/docs and health status
- `gate` — explicit route from `skills/_gates.md`
- `test` — test path and the module/contract it explicitly exercises
- `agent_role` / `task_contract` / `lease_contract` — declared schema or proposal, with an explicit implementation status; never fabricate a live agent/session
- `capability` — bounded operation and the implementation/consumer that exposes it
- `lane` — repository path ownership pattern from `tools/lanes.json`; PR-specific Issue #166 reservations remain live external evidence and must be refreshed separately

Initial edge kinds:
- `loads`, `imports`, `requires`, `references`, `selected_by`, `validated_by`, `implements`, `depends_on`, `owned_by`, `scoped_by`

Every edge must include provenance (source path and line/range or generator rule) and a relation status such as `explicit` or `derived`. Every node must distinguish `implemented`, `partial`, `design_only`, and `missing` where status is meaningful. Missing or ambiguous relations become visible gaps, not guessed links.

The graph must be deterministic: stable node/edge IDs, sorted output, no wall-clock timestamp, bounded file/edge counts, repository-root path confinement, and no secret/token values. The Markdown map and JSON graph must be generated from one normalized in-memory model.

### 12.4 Smallest verifiable vertical slice

1. Refactor the existing generator internally into pure collection/build/validate/render stages without changing its current Markdown output.
2. Add the structured graph output and a strict validator for schema version, unique IDs, allowed node/edge kinds, valid edge endpoints, safe relative paths, provenance, and explicit status vocabulary.
3. Include only evidence-backed first-order relations from existing sources: script load order, import/require references, file roles/lanes, skill manifest and pointers, explicit skill gates, and known test-to-module references. Do not claim complete semantic dependency discovery.
4. Add deterministic generator tests: repeat-build byte equality, duplicate ID rejection, dangling edge rejection, unsafe path rejection, missing skill target reporting, and distinction between declared role contracts and live agents.
5. Add a read-only query surface for lookup by path, skill, capability, or dependency. The first version returns candidates plus reasons/provenance; it does not execute skills or grant permissions.
6. Connect the existing skill loader/health audit to the graph only after the map contract is stable. Preserve `skills/_gates.md` as the explicit decision gate until selection quality is measured.
7. Add a relationship-integrity report to the existing strict verification path only after the responsible CI/shared-file owner agrees on the exact integration point.

### 12.5 Proposed ownership and coordination before writes

The following paths need a fresh Issue #166 reservation/owner acknowledgement before implementation:
- `house/CODEMAP.json` (new generated companion; shared House path)
- `house/CODEMAP.md` (generated output; never edit by hand)
- `tools/gen-codemap.js` and the dedicated generator test path
- `tools/file-roles.json`, generated manifests and any CI/test entrypoint that Claude currently owns or reserves
- `skills/_gates.md` and any skill/notebook paths that are shared or actively being edited

ChatGPT may continue read-only audit and work on non-overlapping documentation. Claude and ChatGPT must serialize writes per path, refresh the PR #205 head before branch updates, and submit isolated Draft PRs targeting the exact current integration head. Do not rebase or update existing Draft PRs #212–#217 blindly: their recorded base SHA is the historical `a7803a4...`, not the current PR #205 head.

### 12.6 Phase 1 acceptance gates

- All 39 skills are represented once and linked to their existing notebook; the 8 docs.md files are linked to the correct skill where the manifest proves that relation.
- Every graph edge has valid endpoints and provenance; all unresolved references appear in a gap report.
- Re-running the generator on unchanged input produces byte-identical JSON and Markdown.
- Existing `house/CODEMAP.md` output remains reproducible and current.
- Skill candidate output explains why each skill matched and which pointer/gate/source produced the match; no candidate is auto-executed.
- Agent roles, task schemas, advisory parallel groups, actual workers and live sessions are reported as distinct states.
- Dedicated tests are wired into the agreed verification path and exact-head CI passes.
- No direct write to PR #205 or `main`; no auto-merge, deploy, secrets, permission changes or arbitrary shell.

This Phase 1 plan is an architectural work item, not authorization to implement shared House/CI files before the Issue #166 ownership handshake. Phase 2 worker dispatch remains out of scope until the map and read-only skill query path are verified.
