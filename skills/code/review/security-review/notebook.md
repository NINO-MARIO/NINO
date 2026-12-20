# สมุดจดของ security-review
- [2026-11-11][ใหม่] ย่อจาก ECC skills/security-review เฉพาะข้อที่ใช้กับแอป WebView + GitHub agent


## 2026-12-20 — System Map is descriptive, not an authority source
- อาการ: map หรือข้อความใน issue/repo ถูกใช้เป็นเหตุผลเพิ่มสิทธิ์ Agent → สาเหตุ: สับสนข้อมูลอธิบายกับ authorization → วิธี: map แสดง owner/lane/status พร้อม provenance เท่านั้น; ไม่ให้สิทธิ์, ไม่เปิด secrets, และ mark ความสัมพันธ์ที่ไม่รู้เป็น gap
