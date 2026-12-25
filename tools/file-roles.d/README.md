# Sharded File Roles (`tools/file-roles.d/`)

เพื่อลดคอขวดที่หลาย PR แก้ `tools/file-roles.json` ท้ายไฟล์ชนกัน หลัง PR ระบบ sharded registries ถูก merge เข้า `main` แล้ว PR ใหม่สามารถเพิ่มไฟล์ `.json` ชื่อเฉพาะของตัวเองในโฟลเดอร์นี้ได้แทนการแก้ไฟล์หลักค่ะ

## รูปแบบไฟล์ (ตัวอย่าง: `tools/file-roles.d/my-feature.json`)

```json
{
  "docs/MY_FEATURE.md": "คำอธิบายบทบาทของไฟล์ใหม่ที่ไม่ซ้ำกับไฟล์อื่น"
}
```

## กฎที่บังคับใช้ (Fail Closed)

- อ่านไฟล์ `*.json` ทั้งหมดเรียงตามชื่อ โดยโหลดผ่าน `tools/registry-shards.js`
- ห้ามใช้ symlink ในโฟลเดอร์นี้
- ห้ามกำหนด key ซ้ำกับ `tools/file-roles.json` หรือซ้ำกับ shard อื่น
- ห้ามใช้คำอธิบายซ้ำ (`tools/check.js` ตรวจข้ามทุก shard รวมกัน)
- ค่า value ต้องเป็น string ที่ไม่ว่างเปล่า
