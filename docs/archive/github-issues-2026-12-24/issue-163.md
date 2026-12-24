# Issue #163 — [System Inspector] ส่งต่องาน Terminal ให้ Claude ดำเนินต่อ

- สถานะตอนย้าย: closed · เปิดเมื่อ 2026-12-18T23:00:58Z · ผู้เขียน NINO-MARIO · label: - · comment 0 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/163

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> ## งานปัจจุบัน
> ช่วยทำ System Inspector ต่อจาก PR #162 โดยใช้ Terminal ในสภาพแวดล้อมที่มี Android toolchain
>
> - ก่อนเริ่ม ให้อ่าน `NOW.md` และตรวจสถานะ branch/working tree ล่าสุด
> - สถานะบน GitHub ตอนนี้: `feat/system-inspector` ยังอยู่ที่ `7c9e329`; commit `1b31f05` ที่รายงานว่าทำในเครื่อง **ยังไม่ปรากฏบน remote** จึงอย่าถือว่า C1 fix ถูกส่งขึ้นมาแล้ว
> - PR #162 ยังเปิดอยู่; CI ปัจจุบันล้มตั้งแต่ setup เพราะ policy ของ Actions ไม่อนุญาต action tags ที่ยังไม่ pin เป็น full commit SHA
>
> ## ขอบเขต
> 1. ทำต่อเฉพาะงาน System Inspector: ตรวจ architecture ล่าสุด แล้วดำเนิน resolver/read-only reader/NativeBridge integration และ tests เท่าที่ทำได้ใน Terminal
> 2. Android อยู่ใน protected list: เจ้าของอนุมัติให้ดำเนินงาน Android ที่จำเป็นในหลักการแล้ว แต่ต้องใช้ approval gate ของ repo ตามปกติทุกครั้ง ห้าม bypass หรือ commit ข้ามด่าน
> 3. ห้ามแก้ `.github/workflows/`, `house/`, Claude-owned prompts/skills/handoff/memory/continuity files และห้ามแตะ PR #157/#160
> 4. ห้ามรัน `house/build.js --write` หรือแก้ generated Claude-owned state
> 5. รัน baseline verification ก่อนแก้ และรายงานคำสั่ง/ผลจริง/commit SHA หลังทำงาน หาก toolchain หรือ approval gate ขัดขวาง ให้หยุดตรงนั้นและระบุ blocker ชัดเจน
> 6. อย่า merge PR #162 จนกว่าโค้ดและ required checks จะผ่านตาม policy
>
> เอกสาร `NINO_System_Inspector_Implementation_Handoff` เป็นเอกสารส่งต่องานและบริบทเท่านั้น ไม่ใช่คำสั่งให้แก้ทุกอย่างทันที
>
> กระทู้เดิมสำหรับประวัติการคุย: #161 (ปิดเก็บแล้ว)

