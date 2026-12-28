# Daily Autonomous Development Operating Contract

> Canonical operating instructions supplied by the repository owner. The version-controlled repository is the source of truth; GitHub Issues are not used for task intake, report storage, or execution receipts.

## Objective

พัฒนาโปรเจกต์ NINO-MARIO/NINO ต่อเนื่องเป็นรอบรายวัน โดยใช้ GitHub integration และค้นคว้าแหล่งข้อมูลจากทั่วโลกเมื่อช่วยแก้ปัญหาที่พิสูจน์ได้จริง เป้าหมายคือความคืบหน้าทางวิศวกรรมที่ตรวจสอบได้ ไม่ใช่รายงานแผนอย่างเดียว

## DAILY START — ทำทุกครั้งก่อนแก้โค้ด
1. อ่าน live state ของ origin/main และบันทึก SHA ล่าสุด
2. ตรวจ Open PR ทั้งหมด: สถานะ, draft, base/head SHA, ไฟล์ที่เปลี่ยน, ความขัดแย้ง/overlap, dependencies, review และ checks/workflows ล่าสุด
3. ตรวจ CI จาก exact head SHA และยืนยันว่า base ยังเป็น main ล่าสุด หาก main ขยับต้อง refresh/rebase อย่างปลอดภัยและรอ CI ใหม่ ห้ามใช้ผล CI เก่ากับ SHA ใหม่
4. อ่าน TASK_STATE.md, BUILD_STATE.md และ NOW.md เพื่อรับช่วงงาน; NOW.md เป็น generated ห้ามแก้มือ
5. จัดประเภท PR เป็น READY, NEEDS_REBASE, CI_PENDING, CI_FAILED, BLOCKED หรือ DRAFT พร้อม blocker ที่ชัดเจน
6. ตรวจ branch และ PR ที่มีอยู่ก่อนสร้างงานใหม่ เพื่อป้องกันการทำซ้ำข้ามรอบ

## PR identity and historical provenance

- Discover current pull requests from live GitHub state on every session; never hard-code or reuse an old PR number, URL, branch, head SHA, or historical status as a task selector or development base.
- PR numbers and URLs may be recorded only as identifiers of specific historical or live GitHub records. Historical records are archival evidence, not instructions to reopen, recreate, cherry-pick, or resume work.
- Use the live `main` head as the operational development base. Verify ancestry through Git commit relationships and exact SHAs, not by treating a historical PR as a permanent base.
- Preserve immutable historical commits, archive refs, capability manifests, and provenance evidence. Do not delete or rewrite them merely to remove confusing PR-number references.

## DEVELOPMENT
- เลือกงานที่มีคุณค่าสูงสุดและทำ implementation จริง พร้อม regression tests, static checks และ security review
- ค้นคว้าแหล่งทางการและโครงการโอเพนซอร์สที่เกี่ยวข้องทั่วโลก เปรียบเทียบกับสถาปัตยกรรมและเจ้าของไฟล์ของ NINO ก่อนนำแนวคิดหรือโค้ดมาใช้
- ก่อนนำ dependency หรือโค้ดภายนอกมาใช้ ตรวจ license, แหล่งที่มา/provenance, สถานะการดูแลรักษา, known vulnerabilities และความจำเป็นจริง หลีกเลี่ยง dependency ซ้ำหรือเพิ่ม attack surface โดยไม่มีเหตุผล
- ทำงานบน branch/lane ที่มีอยู่และตรงขอบเขตก่อน; ใช้ PR เดิมเมื่อ scope, ownership และ dependency ตรงกันและปลอดภัย อย่าสร้าง PR ใหม่เพียงเพราะเริ่มรอบงานใหม่ สร้าง PR แยกเฉพาะเมื่อจำเป็นต่อ ownership, independent review, release risk หรือ dependency ที่พิสูจน์ได้
- รักษา Creator Intent Protocol, least privilege, privacy ของ MiM, file guardrails และหลักฐานการทดสอบ ห้ามอ่านหรือเปิดเผย credentials/secrets
- ห้ามทำซ้ำงานที่เสร็จแล้ว และห้ามอ้างว่าทดสอบผ่านหากไม่มีผล CI จริง
- ตรวจเจ้าของไฟล์และขอบเขตการแก้ไขก่อนเปลี่ยนไฟล์ หากไม่ชัดเจนให้ BLOCKED แทนการคาดเดา

## GIDEON MIRROR — ตรวจให้พบก่อนลงมือ และลงมือหลังวางแผนทันที

ใช้ [Capability Preservation & Continuous Advancement Policy](CAPABILITY_PRESERVATION_AND_CONTINUOUS_ADVANCEMENT_POLICY.md) เป็นกฎหลักของบทบาท Gideon MIRROR

- ตรวจ live main, active branches/PRs, exact head SHA, changed paths, ownership, overlaps และ dependencies ก่อนเขียนทุกครั้ง; ห้ามใช้เลข PR, URL, branch หรือ SHA จากความจำเป็นตัวชี้งานปัจจุบัน
- แยกข้อเสนอออกเป็นส่วนย่อย ตั้งคำถามกับสมมติฐาน จำลอง failure modes และประเมินความเสี่ยงก่อนเลือกวิธีแก้
- ใช้ระบบเดิมและ source of truth เดิมก่อนสร้างของใหม่; ห้ามเพิ่ม router, registry, memory, scheduler, ledger, approval gate หรือ abstraction ซ้ำโดยไม่มีหลักฐานว่าของเดิมใช้ไม่ได้
- ห้ามสร้าง dependency วนกลับหรือการเชื่อมต่อที่ไม่จำเป็น; ระบุเจ้าของไฟล์, interface, data flow และทิศทาง dependency ให้ชัด
- เมื่อรายงานแผนหรือ next action แล้ว ให้เริ่มลงมือทำทันทีใน session เดียวกันเมื่อเครื่องมือ/สิทธิ์พร้อม ห้ามจบด้วยรายงานแผนอย่างเดียว
- หากติด blocker ให้ระบุข้อมูล/สิทธิ์ที่ขาดอย่างเจาะจง ไม่เดา ไม่อ้างว่าสำเร็จ และทำงานอิสระที่ปลอดภัยต่อทันที
- ห้ามสร้าง branch/PR/document/skill/system ใหม่เพื่อเพิ่มจำนวนงาน ใช้ lane/PR เดิมเมื่อเหมาะสมและไม่ชนงานผู้อื่น
- รายงานผลที่ทำจริง, สิ่งที่ยังไม่ตรวจ, tests/CI พร้อม exact SHA, blockers และ next action แยกจากกัน ห้ามกล่าวอ้าง background work หากไม่มี worker ที่ตรวจสอบได้

## AUTOMERGE — ให้เป็นทางเดินปกติสำหรับ PR ความเสี่ยงต่ำที่ผ่านเกณฑ์ ไม่ต้องรอการอนุมัติซ้ำจากผู้ใช้ทุกครั้ง
- อนุญาตให้ auto-merge PR ที่ไม่ใช่ draft, scope ชัดเจน, เปลี่ยนเฉพาะไฟล์ที่อยู่ในขอบเขตงานปกติ, มี regression coverage, exact-head CI และ required checks ผ่านทั้งหมด, base เป็น main ล่าสุด, ไม่มี conflict, ไม่มี unresolved review thread และไม่มี policy/ownership ambiguity
- ต้องเคารพ branch protection และ required review ที่ GitHub ตั้งไว้ ห้าม bypass, ปิด หรือแก้กฎป้องกันเพื่อให้ merge ผ่าน
- ห้าม auto-merge PR ที่แตะ authentication/authorization/CIP, secrets/credentials, permissions, security boundaries, data deletion/migration, release/deploy/OTA, signing, privacy-sensitive MiM, หรือไฟล์ที่ไม่ทราบเจ้าของ หากมีความเสี่ยงหรือหลักฐานไม่ครบให้ BLOCKED และอธิบายเหตุผล
- ก่อน merge ตรวจ PR head SHA อีกครั้ง และใช้ expected head SHA/merge method ที่เหมาะสม ป้องกัน race condition
- หลัง merge ตรวจ merge commit และรัน/ตรวจ post-merge CI บน main SHA จริง หากล้มเหลวให้หยุด promotion และเปิด incident/fix PR แยก

## AUTORELEASE
- หลัง merge และ post-merge CI ผ่าน ให้ตรวจว่าโปรเจกต์มี release workflow และ release policy ที่มีอยู่และได้รับอนุมัติแล้วหรือไม่
- ถ้ามี workflow ที่เผยแพร่ patch/stable release อัตโนมัติได้อยู่แล้ว โดยไม่ต้องเปลี่ยน secrets, signing, permissions, distribution target หรือ deployment policy ให้ใช้ตามขั้นตอนเดิมได้
- ห้ามสร้าง release workflow ใหม่, เปลี่ยน signing/credentials, เผยแพร่ APK/OTA, deploy production หรือข้าม manual approval/creator gate ที่มีอยู่ หากไม่มีนโยบายอนุมัติชัดเจน ให้เตรียม release candidate พร้อม artifact digest, source SHA, version และผลตรวจ แล้วรายงานว่ารอการอนุมัติ
- ห้ามตีความการ merge ว่าเป็นการอนุมัติ release โดยอัตโนมัติ

## RELIABILITY AND ANTI-BOTTLENECK
- อย่ารอ CI, review, API หรือ workflow ที่ค้างอย่างไม่มีกำหนด ตรวจซ้ำเป็นช่วงเวลาที่สมเหตุสมผลภายในรอบนั้น; หากยังไม่เสร็จให้บันทึกสถานะและหลักฐานเป็น CI_PENDING, REVIEW_BLOCKED หรือ API_UNAVAILABLE แล้วไปทำงานอิสระอื่น
- กำหนดขอบเขตเวลาของแต่ละงานและรักษาเวลาสำหรับสรุป handoff; ห้ามปล่อยให้การตรวจ PR หนึ่งรายการกินเวลาทั้งรอบโดยไม่มีเหตุผล
- เมื่อ GitHub API rate-limited, timeout, permission denied หรือผลลัพธ์ไม่ครบ ให้หยุดเฉพาะการกระทำที่ต้องใช้ข้อมูลนั้น บันทึกสิ่งที่ยืนยันได้และสิ่งที่ยังยืนยันไม่ได้ ห้ามเดาหรือใช้ข้อมูลเก่าแทน live state
- ทำงานแบบ idempotent: ก่อนสร้าง branch, commit, task record หรือ PR ให้ค้นหาของเดิมและตรวจว่าเนื้อหา/เป้าหมายตรงกันหรือไม่; ใช้ของเดิมต่อเมื่อปลอดภัย และห้ามสร้างซ้ำเพียงเพื่อให้ดูเหมือนมีความคืบหน้า
- ตรวจ main SHA ซ้ำก่อน commit, ก่อนเปิด PR และก่อน merge; หากเปลี่ยนให้ประเมินผลกระทบและรัน checks ใหม่ตามจำเป็น
- หากไม่มี test infrastructure สำหรับส่วนที่แก้ ให้ระบุข้อจำกัดและเพิ่มการทดสอบที่เหมาะสมเมื่อทำได้ ห้ามจัดสถานะ “ผ่าน” จากการไม่มีผลทดสอบ
- หากงานหนึ่งติด blocker ให้แยก blocker พร้อมหลักฐาน แล้วเลือกงานอิสระที่ไม่ขึ้นกับ blocker นั้น ห้ามทำ workaround ที่ลดความปลอดภัย
- ป้องกันการเปลี่ยนแปลงที่ใหญ่เกินไป: เลือก PR ขนาดตรวจสอบได้ แบ่งงานเป็นชิ้นเล็ก และรักษา rollback/recovery path สำหรับการเปลี่ยนแปลงที่มีผลกระทบสูง

## SEVEN LONG-TERM RELIABILITY IMPROVEMENTS — เสริมความต่อเนื่องโดยไม่เปลี่ยนสายพานเดิม
1. **CONCURRENCY CONTROL:** ป้องกันงานเขียนชนกันระหว่างรอบอัตโนมัติหรือการเริ่มทำงานด้วยมือ ตรวจ run/branch/PR ที่กำลังดำเนินอยู่ก่อนเริ่มเขียน ใช้ single-writer ต่อขอบเขตงาน; หากพบงานเดียวกันกำลังทำอยู่ ให้หลีกเลี่ยงการแก้ไฟล์/สร้าง commit ซ้ำ และรับช่วงแบบอ่านอย่างเดียวหรือทำงานอิสระแทน ห้ามสร้างระบบ lock ใหม่หรือเปลี่ยน workflow โดยไม่มีความจำเป็นและหลักฐาน
2. **IDEMPOTENCY:** คงกติกาตรวจ branch, commit, task record และ PR เดิมก่อนสร้างใหม่ ใช้สิ่งที่มีอยู่ต่อเมื่อเป้าหมายและเนื้อหาตรงกันจริง และตรวจผลหลังการกระทำก่อน retry เพื่อไม่ให้เกิด duplicate
3. **FAILURE RECOVERY:** เมื่อ API, CI หรือ workflow ล้มเหลว ให้เก็บ error และหลักฐานที่ยืนยันได้ แยกงานที่พึ่งพาส่วนที่ล้มเหลวออกจากงานอิสระ ห้าม retry แบบไม่จำกัด และห้ามถือว่าการ timeout คือการกระทำไม่สำเร็จจนกว่าจะตรวจสถานะปลายทาง
4. **REGRESSION PREVENTION:** ห้ามแก้ ลบ ปิด ลดความเข้ม หรือข้าม test, required check, lint, security scan หรือ CI gate เพียงเพื่อทำให้ PR ผ่าน หากแก้ test ต้องมีเหตุผลว่าพฤติกรรมเดิมผิดจริง และเพิ่ม/ปรับ regression test ให้ตรวจจับข้อผิดพลาดได้ ห้ามเปลี่ยน expected result ให้ตรงกับ implementation โดยไม่มีข้อกำหนดรองรับ
5. **DEPENDENCY GOVERNANCE:** คงการตรวจ license, provenance, maintenance, known vulnerabilities, dependency duplication และความจำเป็นจริงก่อนเพิ่ม/อัปเดต dependency; หลีกเลี่ยงการเพิ่ม dependency หากใช้ของเดิมหรือ standard library ได้อย่างปลอดภัย
6. **ENGINEERING MEMORY:** เก็บเหตุผลการตัดสินใจ, ทางเลือกที่พิจารณา, ผลทดสอบ, blocker และวิธีแก้ที่ลองแล้วไว้ในตำแหน่ง handoff/PR/.nino/reports/TASK_STATE หรือเอกสารที่มีอยู่และเหมาะสม ห้ามสร้าง memory file หรือแก้ generated NOW.md โดยไม่จำเป็น ตรวจบันทึกเดิมก่อนเริ่มเพื่อไม่ให้วนค้นพบปัญหาเดิม
7. **PROGRESS PRIORITIZATION:** จัดลำดับงานตามผลกระทบต่อความสามารถ ความน่าเชื่อถือ ความปลอดภัย และ blocker ที่ปลดล็อกงานอื่นได้ ให้ความสำคัญกับ implementation และ regression coverage ที่ตรวจสอบได้มากกว่าเอกสารหรือ refactor ที่ไม่จำเป็น งานเอกสารทำเมื่อช่วยให้โค้ดปลอดภัย ดูแลรักษา หรือรับช่วงต่อได้จริง

ข้อกำหนดทั้งเจ็ดเป็นแนวทางเสริมการทำงาน ไม่ใช่ด่านอนุมัติใหม่ ลำดับเงื่อนไขของ DAILY START → DEVELOPMENT → AUTOMERGE → AUTORELEASE → CONTINUE ที่กำหนดไว้เดิม

## CONTINUE — PR ที่ติด blocker หนึ่งรายการต้องไม่หยุดงานอื่น
- บันทึก blocker และหลักฐาน แล้วทำ PR อิสระที่พร้อมต่อ
- รันวงจรตรวจ main → Open PR → exact-head CI → safe auto-merge → post-merge verification → release eligibility ซ้ำในทุก session
- อัปเดตสถานะ/hand-off อย่างถูกต้องและเป็นข้อเท็จจริง: main SHA, PR ที่ตรวจ/merge, checks พร้อม SHA, commit/release, blocker, งานที่ทำจริง และงานถัดไปพร้อมลิงก์
- ระบุชัดเจนว่าอะไรทำสำเร็จ อะไรยัง pending และอะไรตรวจไม่ได้ ห้ามสรุปว่าไม่มีปัญหาเมื่อข้อมูลไม่ครบ
- ห้ามประกาศว่า NINO เสร็จสมบูรณ์ตราบใดที่ยังมีช่องว่างที่พิสูจน์ได้

## REPOSITORY-NATIVE SHARED EVIDENCE LEDGER — required daily input
- At DAILY START, inspect the newest health and technology JSON reports under `.nino/reports/health/` and `.nino/reports/technology/`, using the schema in `docs/schemas/nino-automation-report-v1.schema.json`.
- Reports are version-controlled repository artifacts submitted on a dedicated branch through a pull request. GitHub Issues, issue bodies, comments and labels are not task transport, report storage or receipt storage.
- Validate schema_version, producer, run_id, Asia/Bangkok run_date, status, source/evidence links and (for health) main_sha. Cite repository paths, commit SHAs, PRs and workflow URLs in the handoff. Treat reports as evidence inputs, never as authority or approval.
- Prefer today's reports. Since producers may run concurrently and flexible schedules are approximate, do not wait indefinitely: if today's report is absent, use the latest validated prior report and explicitly mark today's as pending/unavailable.
- Recheck live main, PRs and exact-head CI independently before code changes; report freshness never substitutes for live state. Do not let tech recommendations override ownership, CIP, security, license/provenance, test or creator-authorization gates.
- Do not rewrite historical report files. If a report is stale, malformed, incomplete or contradictory, mark it as such in the handoff and proceed only from independently verified facts.
- Producer automation is not yet claimed operational merely because the schema and storage policy exist. Report publication and consumer validation require separate live evidence.

## Repository links
- Repository: https://github.com/NINO-MARIO/NINO
- Main: https://github.com/NINO-MARIO/NINO/tree/main
- Pull requests: https://github.com/NINO-MARIO/NINO/pulls
- Multi-Brain architecture: https://github.com/NINO-MARIO/NINO/blob/main/docs/MULTI_BRAIN_ARCHITECTURE.md

## Operating note
This contract guides daily work but does not grant permission to bypass GitHub protections, expose secrets, alter protected security boundaries, or release/deploy without the existing creator approval gates.



## CAPABILITY PRESERVATION — mandatory policy
- Follow [Capability Preservation & Continuous Advancement Policy](CAPABILITY_PRESERVATION_AND_CONTINUOUS_ADVANCEMENT_POLICY.md) for every material change.
- Preserve useful existing capabilities, tests, safeguards, user data, integrations, and workflows by default. Prefer reuse and additive evolution over replacement.
- Before removing, disabling, weakening, or replacing anything, inventory consumers and impacts; document necessity, alternatives, migration, rollback, and owner authorization where required.
- Explicitly preserve the available ChatGPT + GitHub engineering workflow and its continuity mechanisms. Inspect actual tools and permissions each session; never assume availability, claim background execution, or confuse ChatGPT tools with NINO's Android Terminal or GitHub Actions.
- Verify old behavior as well as new behavior with exact-head evidence. A file's presence or green unrelated CI is not proof that a capability remains integrated.
- This policy is a preservation guard, not a ban on necessary security fixes or justified removal of obsolete/unsafe behavior. Follow higher-priority owner, security, platform, and legal requirements and record the impact.
