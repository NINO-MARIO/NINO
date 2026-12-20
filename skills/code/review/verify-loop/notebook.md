# สมุดจดของ verify-loop
- [2026-11-11][ใหม่] ย่อจาก ECC verification-loop ผูกกับเครื่องมือจริงของ NINO


## 2026-12-20 — Exact-head evidence for documentation PRs
- อาการ: workflow แจ้งเตือนผ่านแล้วถูกตีความว่า strict gate ผ่าน → สาเหตุ: ไม่แยก notification workflow ออกจาก test workflow → วิธี: ผูกผลกับ exact head SHA และตรวจ jobs/steps; PR #218 head `8c3b739...` ณ snapshot นี้มีเพียง House notification in progress จึงยังไม่ยืนยัน strict CI
