# ประสบการณ์ของ github-ops

## 2026-12-19 — ส่งต่องานข้ามเซสชัน
- อาการ: เปลี่ยนแชทแล้วงานเริ่มสำรวจใหม่หรือสร้างงานซ้ำ เพราะสถานะสำคัญอยู่ในบทสนทนา
- กฎ: ใช้ branch, commit, PR และ journal เป็นหลักฐานถาวร; เมื่อกลับมาให้อ่าน NOW/HANDOFF ที่เกี่ยวข้องและตรวจ SHA/CI จาก GitHub จริงก่อนทำต่อ
- ประตู: github-ops ส่วน 1 และ 6

## 2026-12-19 — ห้าม merge จากสถานะสรุป
- อาการ: สถานะ PR บอก mergeable แต่ check บางตัวอาจยังทำงานหรือเป็นผลของ SHA เก่า
- กฎ: ตรวจ check-runs ทุกตัวของ head SHA ปัจจุบัน และยืนยัน SHA ซ้ำก่อน merge
- ประตู: github-ops ส่วน 5; สอดคล้องกับบทเรียน L13 ใน tools/lessons/ledger.json

## 2026-12-19 — แยกการเขียน GitHub ออกจากการตรวจ
- อาการ: API สร้าง commit ได้ แต่ไม่มี checkout/terminal จึงยังพิสูจน์ผลทดสอบไม่ได้
- กฎ: commit ที่สร้างได้ไม่ใช่หลักฐานว่า verify-all ผ่าน; รายงานข้อจำกัดและห้ามแต่งผลตรวจ
- ประตู: github-ops ส่วน 4

## 2026-12-19 — ความสามารถของ Claude ใช้แทน ChatGPT ไม่ได้
- เบาะแส: house/CAPABILITIES.md เป็น snapshot ของ Claude (เอกสารระบุ BrowserStack, Node/Python/Chromium และการ dispatch workflow) ไม่ใช่รายการเครื่องมือของ agent ทุกตัว
- หลักฐานจาก ChatGPT session นี้: มี GitHub connector สำหรับอ่าน/เขียนไฟล์, branch, commit และ PR; ไม่มี repo checkout/terminal, ไม่มี BrowserStack tool namespace และไม่มี workflow_dispatch tool ในรายการเครื่องมือที่ตรวจ พบเพียงเครื่องมืออ่านสถานะและ rerun workflow/job
- กฎ: ทุก agent ต้องสำรวจเครื่องมือจริงใน runtime ของตัวเองก่อนเริ่มงาน ห้ามยืม capability จากเอกสารของ agent อื่น และต้องระบุวันที่/เซสชันเมื่อบันทึกข้อจำกัด
- ประตู: github-ops ส่วน 2 และ 6

## 2026-12-19 — เบาะแส policy ของ GitHub Actions
- อาการ: PR #160 รัน house-notify.yml แล้ว job หยุดที่ Set up job ก่อนถึง test เพราะ repository บังคับให้ Actions pin ด้วย full-length commit SHA แต่ workflow ใช้ @v4
- หลักฐาน: run 50357587565 / job 155350900971; log ระบุ actions/checkout@v4 และ actions/setup-node@v4 ไม่ได้รับอนุญาตภายใต้ policy นี้
- เบาะแสจากเอกสาร GitHub: workflow dependency lockfile ที่ .github/workflows/actions.lock สามารถ pin action dependencies รวมถึง transitive dependencies และทำให้ผ่าน policy ได้; ต้องสร้างด้วย `gh actions-lock` ไม่แก้ lockfile ด้วยมือ
- สถานะ repo ที่ตรวจ: ยังไม่พบ .github/workflows/actions.lock; workflow files อยู่ในกลุ่มล็อกและต้องอัปโหลดด้วยมือ; environment ChatGPT นี้ไม่มี checkout/terminal จึงยังเรียก generator หรือยืนยัน lockfile ไม่ได้
- กฎ: อย่าปิด policy และอย่าคิด SHA เอง; ให้ agent ที่มี checkout/gh actions-lock สร้าง lockfile จาก workflow จริง ตรวจผล แล้วส่งให้เจ้าของอัปโหลดผ่านช่องทางที่กำหนด
- แหล่งอ้างอิง: GitHub Docs — Workflow dependency lockfiles และ Managing GitHub Actions settings for a repository

## 2026-12-19 — รักษา workflow ภายในแอปควบคู่กับ GitHub connector
- เบาะแส: สกิล github-ops เดิมมีคำสั่ง gh_grep/gh_outline/gh_read/gh_edit/gh_diff/gh_commit ซึ่งเป็น workflow ของ agent ภายใน NINO; การเพิ่มขั้นตอนสำหรับ GitHub connector ภายนอกต้องไม่ลบหรือแทนที่ workflow เดิม
- กฎ: ระบุขอบเขตการใช้งานแยกกันให้ชัด (in-app gh_* กับ external GitHub API) และห้ามอ้างว่ามีเครื่องมือใดใน runtime หากไม่ได้ตรวจพบจริง
- ประตู: github-ops ส่วน 0 และ 2

## 2026-12-19 — ขอบเขตการ pin Actions กว้างกว่า workflow ที่ล้ม
- ตรวจรายการ .github/workflows พบ workflow 9 ไฟล์: android-keystore, android-rekey, android-sim, android, house-notify, model-release, nds-room-tests, nds-wasm และ unpack-zip
- ตรวจบรรทัด uses ของ workflow ทั้ง 9 ไฟล์ พบ action references แบบ tag ได้แก่ actions/checkout@v4, actions/setup-java@v4, actions/setup-node@v4, actions/upload-artifact@v4, gradle/actions/setup-gradle@v5, actions/setup-go@v5 และ reactivecircus/android-emulator-runner@v2
- กฎ: อย่าแก้เฉพาะ house-notify.yml แล้วคิดว่าระบบ CI ทั้งหมดพร้อม; ถ้าใช้ actions.lock ต้องสร้างจาก workflow ทั้งชุดตามที่ gh actions-lock รองรับ และตรวจ lockfile ที่ generator สร้าง
- ประตู: github-ops ส่วน 2, 4 และ 5

## 2026-12-19 — รายละเอียด reusable workflow และขอบเขต lockfile
- ตรวจ `.github/workflows/android.yml` พบ job-level reusable workflow call `uses: ./.github/workflows/nds-wasm.yml`; เป็น workflow ใน repo เดียวกันและอ้างอิง commit เดียวกับ caller ตามเอกสาร GitHub จึงไม่ใช่ remote action dependency
- ตรวจ workflow ทั้ง 9 ไฟล์แล้วไม่พบ remote reusable workflow call หรือ local action call `uses: ./path` ใน steps; มี local reusable workflow call ข้างต้นหนึ่งจุด
- เพิ่ม action ที่ตกหล่นจาก inventory เดิม: `reactivecircus/android-emulator-runner@v2` ใน `android-sim.yml`
- เบาะแสจาก GitHub Docs: dependency lockfile ไม่ pin `jobs.<id>.uses`; reusable workflow จาก repo อื่นต้องใช้ full SHA ส่วน same-repo `./.github/workflows/...` ใช้ commit เดียวกับ caller
- กฎ: ตรวจ `uses:` ทุกตำแหน่ง ไม่ใช่เฉพาะ `steps[*].uses`; แยก action, local action และ reusable workflow ให้ถูกก่อนสร้าง lockfile

## 2026-12-19 — ยืนยัน blocker ซ้ำบน head ล่าสุด
- Head SHA: `cb3a50e6f068d24b03f168efae4da68a4b9558f5`
- Run ล่าสุด: `50359406711`; job `155357212210`; check `house` จบด้วย failure ที่ `Set up job`
- Log ล่าสุดยังปฏิเสธ `actions/checkout@v4` และ `actions/setup-node@v4` ด้วย policy full-length commit SHA; ไม่มี test step เริ่มทำงาน
- กฎ: การแก้เอกสารสกิลไม่ได้แก้ workflow policy; อย่ารันซ้ำเพื่อหวังผลต่างจนกว่า actions.lock หรือ workflow references จะถูกแก้จาก checkout จริงและอัปโหลดตามกติกา
- ประตู: github-ops ส่วน 4.1 และ 5

## 2026-12-19 — ยืนยัน blocker ซ้ำบน head ล่าสุดหลังเพิ่มขั้นตอน recovery
- Head SHA: `48d705b8ffcce35dc863de56fc2911dfb63a4702`
- Run ล่าสุด: `50359506124`; job `155357572003`; check `house` ล้มที่ `Set up job`
- Log ล่าสุดยังปฏิเสธ `actions/checkout@v4` และ `actions/setup-node@v4` เพราะ policy บังคับ full-length commit SHA; ไม่มี test step เริ่มทำงาน
- ข้อสรุป: เอกสาร recovery ใน PR ไม่สามารถแก้ policy ได้เอง ต้องมี checkout/gh CLI เพื่อสร้าง lockfile หรืออัปเดต workflow ตามกระบวนการที่อนุญาต
- ประตู: github-ops ส่วน 4.1 และ 5
