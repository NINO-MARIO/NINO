# NINO Architecture & Integration Map

> เอกสารนำทางภาพรวมสำหรับเจ้าของโครงการและ AI ทุกตัวที่ทำงานในรีโปนี้  
> เป้าหมาย: ทำให้เห็นว่าอะไรคือฐานถาวร อะไรคือระบบหลัก อะไรเป็นข้อเสนอ และหลักฐานแบบใดจึงอนุญาตให้นำงานเข้าระบบหลัก

## 1. กฎโครงสร้างที่ห้ามตีความคลาดเคลื่อน

1. **PR #205 คือบรรพบุรุษถาวรของสายงานปัจจุบัน** — merge commit ที่ต้องรักษาไว้คือ `f562900cbbc67c802f9220d23c72e933d97a62ba` ห้ามแก้ย้อนหลัง ลบ เขียนประวัติใหม่ force-push ทับ หรือทำให้ ancestry เปลี่ยน
2. **`main` คือสาขาระบบหลักที่พัฒนาต่อไป** — การปรับปรุงใหม่ต้องต่อยอดจากประวัติที่มี PR #205 เป็นบรรพบุรุษ ไม่ใช่ย้อนกลับไปแก้ PR #205
3. **PR ใหม่เป็นข้อเสนอ ไม่ใช่ระบบที่ติดตั้งแล้ว** — การเปิด PR, การเขียนเอกสาร, การมี workflow หรือการที่ผู้สร้างกล่าวว่าเสร็จ ไม่ได้พิสูจน์ว่าความสามารถนั้นทำงานในแอปหรือระบบจริง
4. **ห้าม Merge โดยอัตโนมัติ** — ต้องตรวจหลักฐานและขอบเขตผลกระทบ แล้วได้รับอนุมัติอย่างชัดเจนจากเจ้าของโครงการก่อน Merge เข้า `main`
5. **ประวัติ GitHub ระยะไกลต้องคงครบ** — shallow clone depth 100 เป็นเพียงค่าเริ่มต้นของ workspace สำหรับงานประจำ ไม่ใช่การลบประวัติหรือจำกัดประวัติบน GitHub การดึง commit เก่าทำได้เมื่อจำเป็น
6. **รักษาความสามารถที่พิสูจน์แล้ว** — ทุกการเปลี่ยนแปลงต้องระบุผลต่อความสามารถเดิม แยก `direct`, `partial`, `gap` และไม่ยอมรับการถดถอยโดยไม่มีเหตุผลและการอนุมัติ

## 2. แผนผังสายการพัฒนา

```mermaid
flowchart TD
  A["PR #205 — immutable ancestor\nmerge: f562900c…"] --> B["main — current integration branch"]
  B --> C["Feature / documentation branches"]
  C --> D["Pull Requests — proposals for review"]
  D --> E["Independent source & scope review"]
  E --> F["Capability, security & regression evidence"]
  F --> G{"All gates pass?"}
  G -->|No / uncertain| H["Revise, quarantine or reject\nDo not merge"]
  G -->|Yes| I["Explicit repository-owner approval"]
  I --> J["Merge into main"]
  J --> B
```

**การอ่านแผนผัง:** PR #205 อยู่ในประวัติของสายงานในฐานะบรรพบุรุษที่ไม่แก้ไข ส่วน PR ใหม่แต่ละอันเป็นข้อเสนอแยกกัน เมื่อผ่านด่านและได้รับอนุมัติแล้วจึงถูกรวมเข้า `main` จากนั้นงานรอบถัดไปจึงต่อยอดจาก `main` ที่อัปเดตแล้ว

## 3. แยกสามชั้นที่มักถูกเข้าใจผิดว่าเป็นสิ่งเดียวกัน

| ชั้น | หน้าที่ | สิ่งที่นับเป็นหลักฐาน | สิ่งที่ยังไม่ใช่หลักฐาน |
|---|---|---|---|
| **Product / Runtime** | ความสามารถที่ผู้ใช้เรียกใช้จริงในแอป Android/Web หรือบริการที่ deploy แล้ว | source path ที่ถูกเรียกจริง, integration test, device/browser test, runtime observation | มีไฟล์หรือ API อยู่เฉย ๆ, design document |
| **Coordination / Agent Systems** | การประสานงาน Agent, task, context, message delivery และสิทธิ์ | เส้นทาง producer-consumer ที่เชื่อมจริง, lifecycle ครบ, authorization tests, event evidence | protocol/model ที่ตรวจ schema ได้แต่ยังไม่เรียก provider/session |
| **Repository Governance** | กติกา PR, provenance, security, CI, regression และ admission | trusted-base checks, independent review, reproducible CI, verified diff และ owner approval | PR description, self-authored tests เพียงอย่างเดียว, CI ที่ไม่ได้ทดสอบพฤติกรรมเป้าหมาย |

ระบบในชั้นหนึ่งอาจช่วยอีกชั้นได้ แต่ห้ามถือว่าการมีอยู่ของชั้นหนึ่งแปลว่าอีกชั้นเชื่อมต่อสมบูรณ์แล้ว

## 4. ตัวอย่างงานที่กำลังติดตาม

สถานะด้านล่างเป็น **ภาพ ณ 2026-12-21** เพื่อช่วยนำทางเท่านั้น ต้องตรวจ GitHub และ SHA ล่าสุดก่อนตัดสินใจทุกครั้ง

| รายการ | บทบาทในภาพรวม | สถานะที่ตรวจพบ | ขอบเขตการตีความ |
|---|---|---|---|
| [PR #205](https://github.com/NINO-MARIO/NINO/pull/205) | ฐานบรรพบุรุษถาวร | Merged; merge SHA ตรงกับค่าที่กำหนดไว้ | ห้ามแก้ย้อนหลัง |
| [PR #251](https://github.com/NINO-MARIO/NINO/pull/251) | Script Water Treatment / capability-to-test mapping | Open ณ เวลาบันทึก | ต้องตรวจ source, trusted-base behavior, coverage และผลถดถอยอย่างอิสระ |
| [PR #252](https://github.com/NINO-MARIO/NINO/pull/252) | Death Code charter / หลักการกำกับโครงการ | Draft ณ เวลาบันทึก | เอกสารนโยบายไม่ใช่ enforcement runtime โดยตัวมันเอง |
| [PR #253](https://github.com/NINO-MARIO/NINO/pull/253) | Terminal Agent workspace depth 100 | Open; CI workflow ที่ตรวจพบสำเร็จ | CI สำเร็จไม่ได้พิสูจน์ว่า helper ถูกเรียกใช้จาก Terminal Agent ใน APK จริง และ build APK ใน workflow นี้ถูก skip |

รายการนี้ไม่ใช่รายการ PR ทั้งหมด ไม่ได้แปลว่างานเหล่านี้ผ่าน review หรือได้รับอนุมัติให้ merge แล้ว

## 5. เกณฑ์รับงานเข้าสู่ main

ทุก PR ต้องผ่านการตรวจต่อไปนี้ โดยความเข้มข้นปรับตามความเสี่ยง แต่ห้ามข้ามประเด็นสำคัญ:

1. **Problem & necessity** — ระบุปัญหาจริง เหตุผลที่ต้องเปลี่ยน และตรวจว่ามีระบบเดิมที่นำกลับมาใช้ได้หรือไม่
2. **Provenance & scope** — ตรวจ diff, base/head SHA, ผู้เปลี่ยน, workflow และ dependency ที่เกี่ยวข้องจากแหล่งที่เชื่อถือได้
3. **Capability proof** — เชื่อมข้ออ้างแต่ละข้อกับ implementation path และ test/observation ที่พิสูจน์พฤติกรรมได้จริง
4. **Security & permissions** — ตรวจ trust boundary, secret handling, authorization, path scope, injection และ fail-closed behavior
5. **Regression & compatibility** — ตรวจความสามารถเดิมที่เกี่ยวข้อง รวมถึงฐาน PR #205 และ consumer ที่พึ่งพา interface เดิม
6. **Reproducible evidence** — รันทดสอบจาก revision ที่ตรงกับ PR head ล่าสุด ตรวจว่า CI ไม่ stale และแยก skipped tests ออกจาก passed tests
7. **Independent review & owner decision** — ผู้ตรวจต้องไม่พึ่งคำอ้างของ PR เพียงอย่างเดียว จากนั้นขออนุมัติเจ้าของก่อน Merge

### ผลการคัดกรอง

- **ACCEPT** — มีหลักฐานครบตามความเสี่ยง ผ่านการตรวจและอนุมัติแล้ว จึงนำเข้า `main` ได้
- **QUARANTINE** — หลักฐานไม่ครบ ขอบเขตไม่ชัด หรือมีความเสี่ยงที่ยังตอบไม่ได้ ให้คงแยกจาก `main` และห้ามนำไปใช้งานจริง
- **REJECT** — ซ้ำซ้อน ไม่จำเป็น ขัดกฎ มีช่องโหว่ หรือพิสูจน์ว่าไม่ผ่านเกณฑ์ ให้ปฏิเสธ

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
- AI / contributor: อ่านเอกสารนี้ก่อนเสนอระบบใหม่หรือสร้าง PR; สำรวจ source และเอกสารปัจจุบันก่อนเสมอ
- ผู้ตรวจ PR: ตรวจ SHA ล่าสุดและ diff จริง ไม่ใช้สถานะในตารางนี้แทนข้อมูลสด
- ผู้ดูแลเอกสาร: อัปเดต snapshot เมื่อมีการเปลี่ยนแปลงสำคัญ แต่ห้ามแก้ `NOW.md` ด้วยมือ เพราะไฟล์นั้นสร้างอัตโนมัติ

## 9. จุดเริ่มต้นสำหรับสำรวจต่อ

- `NOW.md` — แผนที่ไฟล์และสถานะ repository ที่สร้างอัตโนมัติ
- `HANDOFF.md` — จุดส่งต่องานและสิ่งที่ต้องทำต่อ
- `Skill.md` — กฎหลักของ NINO
- `DECISIONS.md` — เหตุผลของการตัดสินใจเชิงสถาปัตยกรรม
- `tools/file-roles.json` — ทะเบียนบทบาทไฟล์ซึ่งต้องอัปเดตเมื่อเพิ่มไฟล์ใหม่
- `docs/REPOSCOUT_OPERATOR_GUIDE.md` — คู่มือการใช้ RepoScout
- `house/ARCHITECTURE.md` และ `house/CONVERSATION_BUS.md` — ขอบเขตระบบประสานงานและการส่งต่อข้อความ

---

**หลักจำ:** รักษารากฐาน PR #205, พัฒนาต่อบน `main`, แยกข้อเสนอออกจากความสามารถจริง, ใช้หลักฐานก่อนความเชื่อมั่น และ Merge เฉพาะงานที่ผ่านการตรวจพร้อมการอนุมัติจากเจ้าของ
