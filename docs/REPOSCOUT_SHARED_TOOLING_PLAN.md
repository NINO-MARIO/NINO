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
- Multi-Brain/native bridge foundation อยู่บน main แล้วผ่าน PR #205; ก่อนเปิด production streaming ยังต้องมีการตรวจ ARM64 บนอุปกรณ์จริงตามเกณฑ์เฉพาะ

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

## 11. งานถัดไป — หลัง System Map Phase 1

1. ทำ Skill Intelligence โดยต่อยอด `skill-lib.js`, `skills/_gates.md` และ `js/lib-health.js`; ให้ระบบค้น candidate ตาม task พร้อมเหตุผลและ provenance แต่ไม่ auto-execute.
2. สร้าง Task Graph จาก task/dependency/status ที่มีหลักฐานจริง; แยก observed, declared และ proposed edges.
3. เชื่อม Worker Coordination หลัง Task Graph ผ่านการตรวจ; เริ่มด้วยเพดาน concurrency ไม่เกิน 4 และยังคง advisory จนมี dispatcher/lease lifecycle ที่ทดสอบได้.
4. เพิ่ม Collision Prevention สำหรับ file ownership, active leases และ overlapping writes โดยไม่เปลี่ยน policy หรือเพิ่มสิทธิ์ให้ตัวเอง.
5. ปิดวงด้วย Self-Verification: exact head SHA, tests, CI jobs/steps, artifact class, rollback metadata และ gap report.
6. ทำแต่ละระยะเป็น branch/PR เล็ก; ไม่ merge หรือ publish เอง และไม่ใช้ generated House paths โดยไม่มี handoff.

เอกสารนี้เป็นแผนพัฒนา ไม่ใช่หลักฐานว่า Task Graph, Worker Coordination หรือ Self-Verification ครบแล้ว.

## 12. NINO Autonomous Intelligence Fabric — สถานะหลัง System Map merge

### 12.1 Current checkpoint

ตรวจจาก `main` commit `650be25b0994e488c50395bffb6128205f21121f` (2026-12-20):
- PR #222 merge commit `9428bfed189ee1a313fa1168d250bc8f4bf317bc` เพิ่ม `buildGraph(root)` และ JSON output ใน generator เดิม.
- PR #223 merge commit `650be25b0994e488c50395bffb6128205f21121f` เพิ่ม README/Repo Café documentation และ SVG; ไม่มี runtime intelligence code เปลี่ยน.
- Inventory ปัจจุบัน: `skills/manifest.json` 119 paths, 39 Skill.md, 39 notebooks, 8 docs.md, 7 scripts.
- PR #205 เป็น integration foundation ที่ squash-merge แล้ว; PR #189/#193 เป็น branch snapshots เก่าที่ implementation หลักถูกรวมไว้บน main แล้ว ไม่ควร cherry-pick หรือ retarget ทั้ง branch.

### 12.2 Capability matrix

| Capability | สถานะที่ยืนยันได้ | แหล่งเดิม | ช่องว่าง |
|---|---|---|---|
| Skill loading/read | Implemented | `skill-lib.js`, `skills/manifest.json` | task-aware candidate selection + provenance |
| Skill integrity/pointers | Implemented | `js/lib-health.js`, `skills/_gates.md` | ส่งผล audit เข้า query surface โดยไม่ทำซ้ำ |
| Machine-readable System Map | Implemented v1 | `tools/gen-codemap.js --json` | เพิ่ม node/edge types เฉพาะเมื่อมี source evidence |
| Markdown code map | Generated | `house/CODEMAP.md` | คง generator เป็น source; ไม่แก้มือ |
| Skill-to-code/test relationships | Partial | manifest, explicit gates, static dependencies, test references | ไม่ใช่ semantic/runtime call graph ที่ครบ |
| Task Graph | Partial/design boundary | task contracts และ advisory coordinator | ต้องผูก dependency/status กับ evidence และแยก declared/observed |
| Worker dispatch/leases | Not implemented as live runtime | coordination contracts/advisory groups เท่านั้น | queue, dispatcher, lease lifecycle, cancellation, persistence และ tests |
| Collision prevention | Partial/design | ownership/lane metadata และ conflict analysis | trusted active leases + write-time enforcement |
| Self-verification | Partial/distributed | `tools/check.js`, CI workflows, `tools/verify-all.sh` | รวม exact-head evidence และ rollback metadata ในผลลัพธ์เดียว |

### 12.3 System Map contract and limitations

ใช้ generator เดิมเป็นแหล่งเดียว. Graph v1 เก็บ provenance สำหรับ explicit gate routes, file roles/lanes, skill inventory, script load order และ static dependency edges. ทุก relation ต้องระบุแหล่งที่มาและสถานะ explicit/derived; ความสัมพันธ์ที่ไม่พบให้รายงานเป็น gap.
- `--json` เป็น output แบบ read-only; ห้ามถือว่า graph เป็น authorization policy.
- ไม่สร้าง graph จากชื่อไฟล์หรือความคล้ายของชื่อเพียงอย่างเดียว.
- ไม่อ้างว่า dynamic imports, runtime calls, task dependencies หรือ worker execution ถูกค้นพบครบ.
- ไม่บันทึก token, API key, user data หรือ secret ลง graph.

### 12.4 Next implementation sequence

1. **Skill Intelligence:** task description → candidates from explicit gates/pointers → ranked explanation with source path/line/ref. Keep existing `skill-lib.js` loader and `js/lib-health.js` audit. No automatic skill execution.
2. **Task Graph:** represent task nodes, dependency edges, owner/lane, status, timestamps and exact evidence refs. Stale or missing evidence must remain unknown, not silently become complete.
3. **Worker Coordination:** only after Task Graph validation. Initial worker concurrency cap is 4; dispatch, cancellation and lease renewal/release must be tested before describing it as active.
4. **Collision Prevention:** prevent overlapping writes using authoritative ownership/lease checks; metadata alone is advisory.
5. **Self-Verification:** attach exact commit SHA, check-run/job/step results, test coverage, artifact type and rollback information.

### 12.5 Acceptance and safety gates

- Reuse current generators, loader, health audit, coordinator and GitHub workflows before adding new infrastructure.
- No new server, paid runtime, database, public endpoint, secrets, or deployment is part of this phase.
- Map/skill suggestions never grant tool permission and never trigger a write by themselves.
- All code changes use a clean branch from current main, small PRs, exact-head tests and evidence-backed review.
- Do not claim APK, OTA, physical-device ARM64, live worker dispatch or durable lease success when the corresponding job/device/runtime evidence is absent.
- Generated House files remain subject to their ownership and handoff requirements.

## 13. PR #291 consolidation checkpoint (2026-12-21)

PR #291 is a broad additive consolidation on top of current `main`: evidence-backed skill candidate matching, deterministic read-only Task Graph analysis, Perspective Log/call-budget and Honey Room admission models, same-task lane coordination, File Guardrails, a read-only Claude session bridge, trusted all-main-PR Script Water Treatment, request-scoped Android LLM cancellation ownership, and an exact-head merge gate. These remain unmerged while PR #291 is open. At the last verified head `65d246d150ace568fceb645319a37364f65277bd`, all applicable required checks including Flux-Sim passed; later commits require a fresh run.

The capability boundaries remain strict:
- Skill matching returns candidates with source evidence; `skill_read` remains a separate explicit step and no candidate is auto-executed.
- Task Graph is structural analysis over validated task snapshots. It does not create task state, leases, reservations, sessions, or dispatch decisions.
- Worker Coordination is advisory design only. Any future execution path requires separate owner approval, authorization, leases/fencing, cancellation, idempotent delivery, persistence, and exact-head tests.
- The current trusted admission controller remains the authority; the legacy scheduler PR stack is not activated by this consolidation.


---

## 7. Current capability-preservation audit — 2026-12-23

Observed target: `main` at `b7dd2dd536b8ec8fa782ea3ed666c3277230032a`. This is a source-level and repository-metadata audit; it does not claim that every documented integration is deployed or every path is reachable in a live device session.

### 7.1 Existing tools to reuse

| Capability | Existing implementation / evidence | Consumer boundary | Consolidation decision |
|---|---|---|---|
| Repository tree, outline, read, grep, history, multi-read, function read, diagnosis | `github-agent.js` registry `T` and `window.ninoGH`; `js/term.js` GH dispatcher | Terminal Agent read-only profile; Code-mode uses the shared facade | Keep one implementation; preserve exact read-only allowlist |
| Repository edit/create/delete/move/commit/restore/PR | `github-agent.js` registry and existing Code-mode approval paths | Write-capable Code Workshop / authorized maintainer only | Do not expose through Terminal read-only profile or Code Explorer |
| Native shell | `js/term.js` native `/system/bin/sh` bridge | Device-local Terminal Agent; user confirmation and dangerous-command confirmation remain | Keep separate from GitHub API tools; never use shell to evade repo-scoped GH reads |
| Code execution | `js/orchestrator-tools.js` `run_js` Worker sandbox with timeout and removed network/browser globals | Code-mode tool dispatcher | Reuse its bounded execution contract; do not turn it into arbitrary repository shell |
| Orchestration common tools | `js/orchestrator-tools.js` dispatches common, GH, memory, ask-user, web-fetch, run-js and diagnostic/recovery operations | In-app Code-mode Orchestrator | Keep adapters and result/error semantics; audit each capability before sharing it |
| Task budgets / progress | `nino-agent.js` time/token allowance, progress and sleep-mode controls | In-app task session | Reuse its state model; do not claim it is a background worker scheduler |
| House envelopes and deduplication | `house/conversation-bus.js` | House protocol consumers | Keep as the canonical message contract; do not create a second bus |
| House task/agent validation and status aggregation | `house/coordination-model.js`, `house/coordinator.js` | Read-only coordination snapshot | Preserve its advisory/read-only boundary; it does not claim leases or execute tasks |
| Council personas and presentation | `house/clone-thinking-personas.js`, adapters, visual registry and report contract | Council reporting | Keep the five canonical roles and verified-asset requirement; no provider identity or tool authority is implied |
| Multi-Brain | `mim/engine/02-brain-registry.js`, existing adapters and skill/parser files | MiM / local brain consumers | Register specialists through the existing interface; do not duplicate parsers or expose personal MiM memory to network tools |

### 7.2 Integrations that remain designs or opt-in bridges

- RepoScout shared registry/dispatcher: the audit confirms an existing GitHub Agent registry and facade. A second engine is not justified; Phase B should be a capability contract and adapters around the existing facade.
- Code Explorer: the previous RepoScout audit did not find a separate consumer. Do not invent a consumer or claim it is already wired.
- Claude Code same-task bridge: documented as an opt-in local hook; it does not wake an idle session and does not prove context was injected or read without runtime evidence.
- House Bus: protocol and validation foundation; a posted message is not equivalent to fetched, injected, acknowledged or completed.
- Claude.ai Remote MCP / Team Gateway: Phase 0 design only. No deployment, OAuth, external endpoint, or connected runtime is claimed.
- NINO Dot Agent: design proposal; reuse existing task journal, local memory, brain registry and Android lifecycle only after auditing their real persistence and runtime reachability.
- External ChatGPT/GitHub/Render tools available to a development session are host-side integrations, not automatically NINO APK capabilities. Do not copy credentials or imply the app can call them.

### 7.3 Preserve benefits while consolidating

1. **One implementation, many adapters:** keep `window.ninoGH` as the existing shared repository implementation. Add a typed capability descriptor and consumer adapters only after tests prove equivalent behavior.
2. **Separate capability profiles:** Terminal/Explorer read-only; Code Workshop write-capable after explicit authorization; maintainer merge/release/deploy remain separate capabilities.
3. **One canonical House protocol:** House Bus owns message envelopes, deduplication and checkpoint schema. Consumer-specific adapters own delivery state.
4. **One task/brain substrate:** reuse existing task journals and Brain Registry. MiM private memory remains local and must not enter shared House messages, online provider prompts, or evidence artifacts without explicit owner consent.
5. **One evidence model:** all reports bind claims to repository/ref/full SHA, observation time, source and test. Stale evidence expires after relevant SHA/version changes.
6. **Compatibility first:** keep current public APIs and adapters while consumers migrate; remove duplicate code only after call-site search, consumer integration tests, and a rollback path.
7. **No privilege widening:** a shared registry is metadata/dispatch reuse, not a shared permission grant. Deny unknown tools and unknown consumers by default.
8. **No silent feature deletion:** record the capability, current implementation, consumers, tests, replacement, and deprecation evidence before removing any old path.

### 7.4 Active conveyor snapshot and merge decisions

At this audit, 24 pull requests were open. Several were stacked on parent branches rather than based directly on current `main`. Keep their dependency order; do not retarget every child to `main` at once.

- PR #404 (Council reporting/base-readiness contract) was merged into `main` at `b7dd2dd536b8ec8fa782ea3ed666c3277230032a` after all reported exact-head required checks completed successfully.
- PR #382 (Math Brain adapter) had all listed checks successful on its head, but its compare against the current target was `diverged` (20 commits ahead / 5 behind), and GitHub reported `mergeable=false`, `mergeable_state=dirty`. Do not merge until its changed paths, especially the large admission-map change, are reconciled against current main and the new head is retested.
- PR #380 (Vaelthir creator-language mode) had successful checks on its recorded head, but its base snapshot was stale and mergeability had not been established. Preserve as a candidate; refresh the target and rerun checks before merge.
- PR #378, #357 and #341 had a failing Trusted-base admission check in the observed check snapshot. Do not bypass it; inspect the failing evidence and repair the admission record/contract first.
- PRs #391–#399 form a dependent conveyor chain. Preserve parent-first ordering and branch ancestry; do not collapse the chain by retargeting children directly to main.
- PR #350 and #378 both concern interrupted orchestrator work. Review overlapping lifecycle/idempotency contracts before merging either independently.
- PR #358 and #379 both touch House capability/admission evidence. Reconcile their shared registry/test paths before combining.
- PRs #376, #377 and #381 contain useful policy/research/multi-brain documentation. Their stale-base state means the current exact-head checks are not a substitute for validating a refreshed integration candidate.

This snapshot is historical evidence for the 2026-12-23 audit, not a live status feed. Re-fetch every PR head/base/check before acting.

### 7.5 Base-readiness state machine

Every conveyor report starts with one of these states:

- `blocked`: missing/unknown SHA, stale or failed exact-head checks, unresolved dependencies, conflicts, unreviewed diff, or unreviewed protected paths.
- `already_on_target`: candidate's observed base is already the current target; no base move is needed.
- `ready_for_retarget_review`: all required evidence is present and a human/operator may review a base update. This state does not authorize retarget, merge, release or deployment.

After any base/head update, rerun all required checks on the new exact head. Merge only when GitHub's current merge result and repository protections permit it.

### 7.6 Recommended implementation order

1. Complete current PR/branch/consumer inventory and assign one owner per shared path.
2. Reconcile admission evidence for existing branches; do not make the admission filter weaker.
3. Land the smallest safe capability contract around the existing GH facade.
4. Integrate Terminal Agent and Code-mode adapters without changing their permission profiles.
5. Add Code Explorer only after confirming its actual UI/consumer entry point.
6. Connect House consumers through the existing envelope/cursor/checkpoint contracts; do not describe protocol-only pieces as live workers.
7. Continue specialist brain PRs parent-first, with local/private data boundaries preserved.
8. Only then consider remote MCP/Render gateway implementation; deployment, credentials and paid resources remain separate owner-controlled steps.
