# proxy ของ Claude สำหรับ NINO

proxy นี้ทำให้แอป NINO ใช้ Claude เป็น API ได้ โดย Anthropic key อยู่บนเซิร์ฟเวอร์ของคุณเท่านั้น ไม่ถูกส่งไปในแอปหรือรีโป

## สิ่งที่ต้องตั้งค่าบนเซิร์ฟเวอร์

| ตัวแปร | จำเป็น | ความหมาย |
|---|---|---|
| `ANTHROPIC_API_KEY` | ใช่ | คีย์ของ Anthropic |
| `PROXY_TOKEN` | ใช่ | รหัสที่คุณตั้งเอง ต้องใส่ในแอปด้วย |
| `GEMINI_API_KEY` | ถ้าใช้ Gemini ผ่าน proxy | คีย์ของ Gemini (AI Studio) |
| `PORT` | ไม่ | ค่าเริ่มต้น 8787 (แพลตฟอร์มส่วนใหญ่กำหนดให้เอง) |
| `ALLOWED_MODELS` | ไม่ | ค่าเริ่มต้น `claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5` |
| `MAX_TOKENS_CAP` | ไม่ | ค่าเริ่มต้น 8192 |

ต้องใช้ Node 18 ขึ้นไป คำสั่งรัน: `node tools/claude-proxy/server.js`

## วิธี deploy (ตัวอย่างทั่วไป)

1. นำโฟลเดอร์รีโปขึ้นแพลตฟอร์มที่รัน Node ได้ (เช่น Render, Fly.io, Cloud Run หรือเครื่องของคุณเอง)
2. ตั้ง start command เป็น `node tools/claude-proxy/server.js`
3. ตั้ง `ANTHROPIC_API_KEY` และ `PROXY_TOKEN` ในหน้าตั้งค่าของแพลตฟอร์ม ห้ามใส่ลงไฟล์
4. ทดสอบว่าเซิร์ฟเวอร์ตอบ: เปิด `https://<โดเมนของคุณ>/healthz` ควรได้ `{"ok":true}`

## Gemini ผ่าน proxy

- เส้นทาง `/v1beta/models...` และ `/v1/models...` ใช้คีย์ `GEMINI_API_KEY` จากเซิร์ฟเวอร์ แอปส่งรหัส proxy มาแทน
- ตั้งค่าในแอป: ปลดล็อกแล้ว เลือก "Gemini (ผ่าน proxy)" กรอก URL กับรหัส proxy แล้วกดค้นหาและทดสอบโมเดล
- ใช้ Pool แบบเดียวกับ Gemini เดิม โมเดลที่ใช้ไม่ได้จะย้ายเป็นแดง และค้นหาซ้ำจะทดสอบโมเดลแดงทีละตัว

## ตั้งค่าในแอป NINO

1. เปิดตั้งค่า แล้วกรอกรหัสนักพัฒนาในช่องปลดล็อก
2. เลือก Provider เป็น Claude
3. ใส่ Proxy URL (เช่น `https://<โดเมนของคุณ>`) และรหัส proxy ให้ตรงกับ `PROXY_TOKEN`
4. กดทดสอบการเชื่อมต่อ

## สิ่งที่ proxy ทำ และไม่ทำ

- รับเฉพาะ `POST /v1/messages` และต้องมี `Authorization: Bearer <PROXY_TOKEN>`
- อนุญาตเฉพาะโมเดลในรายการ จำกัด `max_tokens` และ `temperature` และตัดฟิลด์ที่ไม่อนุญาต (เช่น `tools`)
- ไม่รองรับ stream และรับคำขอขนาดไม่เกิน 1 MB
- ไม่บันทึกเนื้อหาคำขอหรือคีย์ลงล็อก บันทึกแค่สถานะ โมเดล และเวลา
- ไม่มีการเก็บประวัติการสนทนาบนเซิร์ฟเวอร์

## Agent Sentinel (การมองเห็นเอเจนต์ราย instance)

- ดูขั้นตอนและข้อจำกัดที่ [docs/AGENT_SENTINEL.md](../../docs/AGENT_SENTINEL.md)
- ตั้ง `NINO_AGENT_REGISTRY_JSON` ใน Environment ของ proxy เท่านั้น เป็น JSON map ที่มี secret เฉพาะ instance, `allowed_capabilities` และ `allowed_egress_hosts`; ห้าม commit หรือใส่ใน browser/localStorage
- `POST /v1/agents/heartbeat` รับ HMAC ที่ลงนามด้วย per-instance key; `GET /v1/agents/status` ต้องใช้ token ผู้ดูแลเฉพาะ `Authorization: Bearer <NINO_AGENT_STATUS_TOKEN>` ซึ่งต้องไม่ใช้ค่าเดียวกับ `PROXY_TOKEN`
- Registry จะเป็น `unknown` หากไม่มี key/heartbeat และแสดงเฉพาะ identity ที่ provision ไว้; HMAC ไม่ใช่ remote attestation และ capability ยังคงเป็น self-report ที่ถูกจำกัดด้วย allowlist

## ข้อควรระวัง

- `PROXY_TOKEN` เป็นกุญแจหลักของการใช้งาน ถ้ารั่วให้เปลี่ยนค่าบนเซิร์ฟเวอร์ทันที
- ค่าค่าย "รหัสนักพัฒนา" ในแอปเป็นแค่การซ่อนตัวเลือกจากผู้ใช้ทั่วไป ไม่ใช่การป้องกันการเข้าถึง ความปลอดภัยจริงคือ `PROXY_TOKEN`
