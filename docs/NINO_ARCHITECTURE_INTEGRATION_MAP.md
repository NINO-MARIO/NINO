# NINO Architecture & Integration Map

> เอกสารนำทางภาพรวมสำหรับเจ้าของโครงการและ AI ทุกตัวที่ทำงานในรีโปนี้  
> เป้าหมาย: ทำให้เห็นฐานถาวร ระบบหลัก สถาปัตยกรรม และขั้นตอนส่งการเปลี่ยนแปลงผ่าน Pull Request เข้าสู่ main อย่างตรวจสอบย้อนกลับได้

## 1. กฎโครงสร้างที่ห้ามตีความคลาดเคลื่อน

1. **PR #205 คือบรรพบุรุษถาวรของสายงานปัจจุบัน** — merge commit ที่ต้องรักษาไว้คือ `f562900cbbc67c802f9220d23c72e933d97a62ba` ห้ามแก้ย้อนหลัง ลบ เขียนประวัติใหม่ force-push ทับ หรือทำให้ ancestry เปลี่ยน
2. **`main` คือสาขาระบบหลักที่พัฒนาต่อไป** — การปรับปรุงใหม่ต้องต่อยอดจากประวัติที่มี PR #205 เป็นบรรพบุรุษ ไม่ใช่ย้อนกลับไปแก้ PR #205
3. **ส่งงานผ่าน Pull Request ปกติ** — งานใหม่ต้องเปิด PR แบบไม่ Draft เมื่อพร้อมตรวจ ใช้ workflow event `pull_request` และตรวจ `synchronize` ทุกครั้งที่ Head เปลี่ยน ห้ามใช้ direct-to-main หรือ fast-forward เป็นทางลัดแทน PR lifecycle; ทุก check ต้องผูกกับ exact Head SHA และตรวจ diff, provenance, tests และผลกระทบจาก revision เดียวกัน
4. **ใช้ standing owner authorization ภายใต้ด่านตรวจ** — เจ้าของอนุมัติแนวทางให้รวมงานที่ผ่านเกณฑ์เข้าสู่ `main` ได้ต่อเนื่อง ไม่ต้องขออนุมัติซ้ำราย commit แต่ห้ามข้ามหลักฐาน ห้าม self-certify และห้ามรวมงานที่ไม่ผ่านเกณฑ์
5. **ประวัติ GitHub ระยะไกลต้องคงครบ** — shallow clone depth 100 เป็นเพียงค่าเริ่มต้นของ workspace สำหรับงานประจำ ไม่ใช่การลบประวัติหรือจำกัดประวัติบน GitHub การดึง commit เก่าทำได้เมื่อจำเป็น
6. **รักษาความสามารถที่พิสูจน์แล้ว** — ทุกการเปลี่ยนแปลงต้องระบุผลต่อความสามารถเดิม แยก `direct`, `partial`, `gap` และไม่ยอมรับการถดถอยโดยไม่มีเหตุผลและการอนุมัติ

## 2. แผนผังสายการพัฒนา

```mermaid
flowchart TD
  A["PR #205 — immutable ancestor\nmerge: f562900c…"] --> B["main — source of truth"]
  B --> C["Isolated worktree / candidate changes"]
  C --> D["Trusted diff, provenance, dependency impact & scope checks"]
  D --> E["Static Gate, CODEMAP & regression evidence"]
  E --> F{"All gates pass?"}
  F -->|No / uncertain| G["Revise, quarantine or reject\nKeep out of main"]
  F -->|Yes| H["Merge verified non-draft PR (merge commit)"]
  H --> I["Verify merge commit and post-merge main"]
  I --> B
```

**การอ่านแผนผัง:** PR #205 เป็นบรรพบุรุษถาวรที่ห้ามแก้ไข งานใหม่เริ่มจาก `main` ล่าสุด ทำใน branch/workspace แยก แล้วเปิด PR ปกติแบบไม่ Draft ให้ `pull_request` และ `synchronize` ตรวจ exact Head SHA เมื่อ Static Gate, CODEMAP, regression, trusted admission และ acceptance gates ที่เกี่ยวข้องผ่าน จึง Merge PR เข้า `main` ด้วย merge commit และตรวจผลหลัง Merge ห้าม direct-to-main, force-push หรือ rewrite history

## 3. แยกสามชั้นที่มักถูกเข้าใจผิดว่าเป็นสิ่งเดียวกัน

| ชั้น | หน้าที่ | สิ่งที่นับเป็นหลักฐาน | สิ่งที่ยังไม่ใช่หลักฐาน |
|---|---|---|---|
| **Product / Runtime** | ความสามารถที่ผู้ใช้เรียกใช้จริงในแอป Android/Web หรือบริการที่ deploy แล้ว | source path ที่ถูกเรียกจริง, integration test, device/browser test, runtime observation | มีไฟล์หรือ API อยู่เฉย ๆ, design document |
| **Coordination / Agent Systems** | การประสานงาน Agent, task, context, message delivery และสิทธิ์ | เส้นทาง producer-consumer ที่เชื่อมจริง, lifecycle ครบ, authorization tests, event evidence | protocol/model ที่ตรวจ schema ได้แต่ยังไม่เรียก provider/session |
| **Repository Governance** | กติกา PR, provenance, security, CI, regression และ admission | trusted-base checks, reproducible CI, verified diff, exact-SHA evidence และ owner authorization | PR description, self-authored tests เพียงอย่างเดียว, CI ที่ไม่ได้ทดสอบพฤติกรรมเป้าหมาย |

ระบบในชั้นหนึ่งอาจช่วยอีกชั้นได้ แต่ห้ามถือว่าการมีอยู่ของชั้นหนึ่งแปลว่าอีกชั้นเชื่อมต่อสมบูรณ์แล้ว

## 4. ระเบียน PR เดิมในช่วงเปลี่ยนผ่าน

รายการต่อไปนี้เป็น **ระเบียนประวัติที่บันทึก ณ 2026-12-21** ไม่ใช่รายการ PR เปิดปัจจุบันหรือสถานะสด ไม่ใช่แนวทางสำหรับงานใหม่ และห้ามถือว่าเปิด PR หรือ CI ผ่านแล้วเท่ากับรวมเข้า `main` ต้องตรวจ SHA/diff จาก GitHub ปัจจุบัน และนำเฉพาะการเปลี่ยนแปลงที่ผ่านเกณฑ์เข้าสู่ `main` ผ่าน PR ปกติแบบไม่ Draft และ exact-head CI

| รายการ | บทบาทในภาพรวม | สถานะที่ตรวจพบ | ขอบเขตการตีความ |
|---|---|---|---|
| [PR #205](https://github.com/NINO-MARIO/NINO/pull/205) | ฐานบรรพบุรุษถาวร | Merged; merge SHA ตรงกับค่าที่กำหนดไว้ | ห้ามแก้ย้อนหลัง |
| [PR #251](https://github.com/NINO-MARIO/NINO/pull/251) | Script Water Treatment / capability-to-test mapping | Open ณ เวลาบันทึก | ต้องตรวจ source, trusted-base behavior, coverage และผลถดถอยอย่างอิสระ |
| [PR #252](https://github.com/NINO-MARIO/NINO/pull/252) | Death Code charter / หลักการกำกับโครงการ | Draft ณ เวลาบันทึก | เอกสารนโยบายไม่ใช่ enforcement runtime โดยตัวมันเอง |
| [PR #253](https://github.com/NINO-MARIO/NINO/pull/253) | Terminal Agent workspace depth 100 | Open; CI workflow ที่ตรวจพบสำเร็จ | CI สำเร็จไม่ได้พิสูจน์ว่า helper ถูกเรียกใช้จาก Terminal Agent ใน APK จริง และ build APK ใน workflow นี้ถูก skip |

รายการนี้เป็นเพียงบันทึกประวัติช่วงเปลี่ยนผ่าน ไม่ใช่คิวงานที่อนุญาตให้ merge อัตโนมัติ และไม่ใช่หลักฐานว่าความสามารถถูกติดตั้งในแอปแล้ว

## 5. เกณฑ์รับงานเข้าสู่ main

ทุก change ที่จะเขียนเข้า `main` ต้องผ่านการตรวจต่อไปนี้ โดยความเข้มข้นปรับตามความเสี่ยง แต่ห้ามข้ามประเด็นสำคัญ:

1. **Problem & necessity** — ระบุปัญหาจริง เหตุผลที่ต้องเปลี่ยน และตรวจว่ามีระบบเดิมที่นำกลับมาใช้ได้หรือไม่
2. **Provenance & scope** — ตรวจ diff, base/head SHA, ผู้เปลี่ยน, workflow และ dependency ที่เกี่ยวข้องจากแหล่งที่เชื่อถือได้
3. **Capability proof** — เชื่อมข้ออ้างแต่ละข้อกับ implementation path และ test/observation ที่พิสูจน์พฤติกรรมได้จริง
4. **Security & permissions** — ตรวจ trust boundary, secret handling, authorization, path scope, injection และ fail-closed behavior
5. **Regression & compatibility** — ตรวจความสามารถเดิมที่เกี่ยวข้อง รวมถึงฐาน PR #205 และ consumer ที่พึ่งพา interface เดิม
6. **Reproducible evidence** — รันทดสอบจาก revision ที่ตรงกับ PR head ล่าสุด ตรวจว่า CI ไม่ stale และแยก skipped tests ออกจาก passed tests
7. **Evidence & owner authorization** — ใช้ exact-head CI, regression tests, trusted admission และการตรวจ scope เป็นด่านหลัก Independent review อาจเป็นข้อมูลประกอบ แต่ไม่ใช่ merge gate บังคับ และไม่ต้องรอการตรวจข้าม Issue/PR เจ้าของให้อำนาจต่อเนื่องเฉพาะงานที่ผ่านทุก gate แล้ว

### ผลการคัดกรอง

- **ACCEPT** — มีหลักฐานครบตามความเสี่ยง อยู่ในขอบเขต standing owner authorization และผ่านทุกด่านที่บังคับ จึงนำเข้า `main` ด้วยช่องทางที่กำหนดได้
- **QUARANTINE** — หลักฐานไม่ครบ ขอบเขตไม่ชัด หรือมีความเสี่ยงที่ยังตอบไม่ได้ ให้คงอยู่นอก `main` และห้ามนำไปใช้งานจริง
- **REJECT** — ซ้ำซ้อน ไม่จำเป็น ขัดกฎ มีช่องโหว่ หรือพิสูจน์ว่าไม่ผ่านเกณฑ์ ให้ปฏิเสธและบันทึกเหตุผล

CI green เป็นเพียงหลักฐานหนึ่งรายการ ไม่ใช่ผล ACCEPT โดยอัตโนมัติ

## 6. วิธีอ่านสถานะให้ไม่สับสน

ใช้คำเหล่านี้อย่างเคร่งครัด:

- **Proposed** — มีข้อเสนอหรือ PR แล้ว
- **Implemented** — มี source code ที่ทำหน้าที่นั้น
- **Integrated** — consumer หรือ runtime เรียกใช้ implementation จริงแล้ว
- **Tested** — มีการทดสอบตามกรณีที่ระบุ
- **Verified** — มีหลักฐานอิสระเพียงพอว่าพฤติกรรมตรงตามข้อกำหนด
- **Deployed / Shipped** — มีการปล่อยไปยังสภาพแวดล้อมหรือแอปที่ผู้ใช้เข้าถึงได้
- **Merged** — commit ถูกนำเข้า `main` แล้ว

คำเหล่านี้ใช้แทนกันไม่ได้ เช่น `Implemented` ไม่ได้แปลว่า `Integrated`, `CI passed` ไม่ได้แปลว่า `Verified`, และ `Merged` ไม่ได้แปลว่า `Deployed`

## 7. กติกา workspace ประวัติ 100 commits

- ค่า depth 100 ใช้กับ local Terminal Agent workspace เท่านั้น
- GitHub remote history และ PR #205 ancestry ต้องคงเดิมครบถ้วน
- ห้ามใช้ shallow depth เป็นเหตุผลในการลบ commit, rewrite history, force-push หรือ prune remote refs
- หากต้องตรวจ commit เก่ากว่า 100 commits ให้ดึงข้อมูลเพิ่มตาม SHA/ref ที่ตรวจสอบแล้ว และบันทึกหลักฐาน
- ห้ามตีความค่า 100 ว่าเป็นขอบเขตประวัติถาวรของ Repository

## 8. วิธีใช้เอกสารนี้

- เจ้าของโครงการ: ใช้แผนผังนี้ติดตามว่างานอยู่ชั้นใด ผ่านหลักฐานอะไรแล้ว และอะไรยังรอการตัดสินใจ
- AI / contributor: อ่านเอกสารนี้ก่อนแก้ไข สำรวจ source และเอกสารปัจจุบันก่อนเสมอ ทำงานใน branch/workspace แยก เปิด PR ปกติแบบไม่ Draft และตรวจ `pull_request`/`synchronize` บน exact Head SHA; ไม่สร้าง Independent Review หรือ review dependency ข้าม Issue/PR เป็นด่านบังคับ
- ผู้ตรวจ: ตรวจ SHA ล่าสุดและ diff จริง ไม่ใช้คำอธิบายหรือ CI status แทนการตรวจพฤติกรรม
- ผู้ดูแลเอกสาร: อัปเดต snapshot เมื่อมีการเปลี่ยนแปลงสำคัญ แต่ห้ามแก้ `NOW.md` ด้วยมือ เพราะไฟล์นั้นสร้างอัตโนมัติ

## 9. จุดเริ่มต้นสำหรับสำรวจต่อ

- `NOW.md` — แผนที่ไฟล์และสถานะ repository ที่สร้างอัตโนมัติ
- `docs/NINO_DOT_AGENT_INTEGRATION.md` — แผน NINO Dot Agent ที่นำระบบสมอง/ความจำเดิมมาต่อยอดเป็นงานต่อเนื่อง พร้อม scheduler, activity, approval และข้อจำกัดการทำงานบน Android
- `HANDOFF.md` — จุดส่งต่องานและสิ่งที่ต้องทำต่อ
- `Skill.md` — กฎหลักของ NINO
- `DECISIONS.md` — เหตุผลของการตัดสินใจเชิงสถาปัตยกรรม
- `tools/file-roles.json` — ทะเบียนบทบาทไฟล์ซึ่งต้องอัปเดตเมื่อเพิ่มไฟล์ใหม่
- `docs/REPOSCOUT_OPERATOR_GUIDE.md` — คู่มือการใช้ RepoScout
- `house/ARCHITECTURE.md` และ `house/CONVERSATION_BUS.md` — ขอบเขตระบบประสานงานและการส่งต่อข้อความ

---

**หลักจำ:** รักษารากฐาน PR #205, พัฒนาต่อจาก `main` ล่าสุด, ส่งงานผ่าน PR ปกติแบบไม่ Draft, ตรวจ `pull_request`/`synchronize` และ exact Head SHA, Merge โดยไม่ Rewrite history และไม่บังคับ Independent Review ข้าม Issue/PR

## 10. Terminal Agent Admission Pipeline (candidate implementation)

The intended shared control path is (design boundary; not a claim that every runtime handoff is already live):

1. **ChatGPT Repository Supervisor** — selects work, inspects repository context, reviews evidence, and decides whether the candidate is acceptable.
2. **Terminal Agent workspace** — uses a local depth-100 checkout while preserving full GitHub remote history.
3. **Candidate worktree** — isolates the candidate branch and records its exact base SHA. It is a separate working directory, not an OS security sandbox.
4. **Script Water Treatment** — a read-only, fail-closed filter for PR #205 tree provenance, script admission records, capability-to-test evidence, duplicate scripts, and page-global declarations.
5. **Adaptive Admission Gate** — classifies path risk and requires exact-base/head/diff evidence. Missing, stale, skipped, or mismatched evidence remains QUARANTINED.
6. **Promotion** — remains a separate operation performed through a verified, non-draft Pull Request into `main`. The PR must run `pull_request` and `synchronize` checks on its exact head SHA; merge with a merge commit only after every required gate passes. No direct-to-main update, force-push, rebase, or history rewrite.

### Implementation status

- The candidate branch contains the workspace helper, Water Treatment filter and baseline artifacts, capability map, admission records, and adaptive policy primitives.
- The PR #205 snapshot was checked against its actual Git tree: 2,349/2,349 tracked blobs, modes, and paths match. The capability map has 11 entries and all 60 referenced regression-test anchors were found in the archived ancestor tree.
- The Water Treatment source, unit test, snapshot, capability map, and design document were copied byte-for-byte from PR #251's corresponding files. The filter was bootstrapped into main as a trusted component before it was used to admit later candidate changes; the admission ledger is candidate-scoped.
- Exact candidate CI run `50692745315` completed successfully for code head `a7dfc088c3928e2aaf0262a0ac0aa4f2f33df9f8`: syntax, focused unit tests, trusted-base Water Treatment, deterministic metadata generation, strict `tools/check.js --strict`, `tools/ci-gate.sh`, Android core tests, and Gradle Android local unit tests all passed.
- The trusted workflow_run job committed only generated metadata to the candidate as `b8f038d572a11f97a9804b40847ee6e8e51cc28b`. The four committed files (`NOW.md`, `home.json`, `ai/manifest.json`, `house/state.json`) were checked against the successful run artifact by exact Git blob SHA.
- The candidate CI workflow has read-only permissions and no release/promotion credentials. A separate trusted workflow_run job receives write permission only after a successful exact-head run; it commits only a fixed allowlist of generated metadata, checks the tested candidate SHA, and uses non-force push.
- The candidate-check command refuses to run unless the exact candidate base already contains a clean, trusted Water Treatment implementation. This one-time bootstrap prevents a candidate from certifying its own introducing filter.
- The Android WebView agent uses the app's native shell bridge and the in-app GitHub directive allowlist is read-only. The host Git/Node workspace helper is not presented as an Android command; no end-to-end Android runtime integration is claimed.
- The trusted workflow controller is end-to-end verified: PR #271 fixed stale House state generation and merged as `693b1bc2d3e5ddceb96d9f5cfc5c69aa297638b2`. Post-merge candidate run `50722240548` passed, then workflow_run `50722438378` passed metadata writer, trusted static admission, credential-isolated regression, and exact-SHA evidence; the artifact recorded `accepted: true` for candidate `4fe99a46f5a59c8605009c0f01c3ab54c170c8ba` against main `693b1bc2d3e5ddceb96d9f5cfc5c69aa297638b2`.
- The trusted metadata writer now regenerates `house/state.json` using the trusted default-branch builder, alongside NOW and manifests. It commits only the fixed generated metadata allowlist to the candidate branch and never updates main.
- A partial dependency-impact analyzer now extends the existing `gen-codemap.js` graph with static ESM/Kotlin import and HTML entrypoint edges, reverse consumer traversal, risk tier, unknown source paths, and exact report digest in the trusted evidence artifact. It explicitly remains partial and does not infer runtime reachability.
- Static admission and credential-isolated regression are separate jobs and run in parallel after metadata regeneration. A durable evidence ledger/cache, complete PR #205 capability regression, promotion adapter, and adversarial evaluation remain incomplete.

See `docs/TERMINAL_AGENT_ADMISSION_PIPELINE.md`, `docs/SCRIPT_WATER_TREATMENT.md`, and `docs/NINO_ADAPTIVE_ADMISSION_GATE.md` for the detailed contracts and limits.



## 7. Session location, Terminal Agent and post-merge state

The repository has three separate locations: (1) remote GitHub source (`NINO-MARIO/NINO`, `main`), (2) a host Terminal Agent checkout/worktree, and (3) the Android app's in-app Console Terminal. They are not interchangeable.

The host helper's documented default workspace is `~/.cache/nino-terminal-agent`, overridable with `NINO_WORKSPACE`; see `docs/TERMINAL_AGENT_WORKSPACE.md`. This is a host-side helper and not an OS sandbox. A GitHub API connector is not a local terminal. Every session must record the exact remote main SHA and, only when a host shell is actually available, its cwd, checkout root, branch, status and worktree list. Otherwise record `NOT_AVAILABLE`.

After every PR merge, verify the PR's merge commit and re-fetch the new main SHA, then update `TASK_STATE.md` and `BUILD_STATE.md` with the actual terminal location (or `NOT_AVAILABLE`), exact commit, triggered workflow runs, job conclusions, skipped jobs, and release/artifact evidence. Never infer local terminal state from GitHub metadata or call a skipped APK job a build.
