# Sharded Script Admissions (`tools/script-admission.d/`)

เพื่อลดคอขวดที่หลาย PR แก้ `tools/script-admission.json` ท้ายไฟล์ชนกัน หลัง PR ระบบ sharded registries ถูก merge เข้า `main` แล้ว PR ใหม่สามารถเพิ่มไฟล์ `.json` ชื่อเฉพาะของตัวเองในโฟลเดอร์นี้ได้แทนการแก้ไฟล์หลักค่ะ

## รูปแบบไฟล์ (ตัวอย่าง: `tools/script-admission.d/my-feature.json`)

```json
{
  "schema_version": 1,
  "policy_base_ref": "main",
  "entries": [
    {
      "path": "tools/my-feature.js",
      "change": "A",
      "purpose": "Explain concrete purpose (min 20 chars).",
      "rationale": "Explain why this script is needed (min 30 chars).",
      "reuse_check": "Explain what existing mechanisms were inspected and reused.",
      "tests": [
        "tools/test/merge-guard.test.js"
      ]
    }
  ]
}
```

## กฎที่บังคับใช้ (Fail Closed)

- `schema_version` ต้องเป็น `1`, `policy_base_ref` ต้องเป็น `main`, และ `entries` ต้องเป็น array
- ทุก shard สืบทอดนโยบายจาก live `main`; ห้ามตรึง ledger กับ PR, merge commit หรือ SHA ในอดีต
- ฟิลด์ `baseline_commit` ที่อาจยังอยู่ใน root ledger เป็นเพียง compatibility metadata สำหรับ trusted filter รุ่นก่อนระหว่างการย้ายระบบเท่านั้น ไม่ใช่ฐานบรรพบุรุษ ไม่ใช้เลือก diff และไม่ใช้ตัดสิน Merge; เมื่อ trusted filter รุ่น live-main อยู่บน main แล้วจึงถอด metadata นี้ได้
- ห้ามใช้ symlink ในโฟลเดอร์นี้
- ห้ามมี `path` ซ้ำกับ `tools/script-admission.json` หรือ shard อื่น
- รายการใน shard ที่อยู่ใน trusted `main` แล้วห้ามถูกลบหรือแก้ไขโดยไม่ตรงกับเงื่อนไขใน `tools/script-filter.js`
