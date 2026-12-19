# คิวจากคุณ

Claude อ่านไฟล์นี้ตอนเริ่มงาน ใส่งานทีละบรรทัดด้วยเครื่องหมายขีด ตามด้วยช่องในวงเล็บเหลี่ยม แล้วข้อความ
ทำเสร็จแล้วเปลี่ยนช่องเป็นตัว x

## แม่แบบงาน (4 ช่อง ใส่เป็นบรรทัดย่อยใต้งานทุกงานใหม่ ไม่ใช่ช่องติ๊ก จึงไม่นับเป็นงาน)

- [ ] ทำภารกิจ Release ของแอปจริงให้เสร็จ: signed user APK NINO.apk + OTA bundle/manifest + update banner ที่แอปจริงตรวจพบได้
  - เป้าหมาย: ผู้ใช้ได้รับอัปเดตเว็บผ่าน OTA และอัปเดต Android ผ่าน APK จริงบน app.nino โดยไม่ต้องใช้ NINO-SIM
  - ไฟล์ในขอบเขต: .github/workflows/android.yml, android/app/build.gradle.kts, tools/ci/*, OTA/update-notifier files, tests, android/GUIDE-TH.md, HANDOFF.md
  - เกณฑ์ผ่าน: exact-head CI ผ่าน; production workflow บน main เผยแพร่ signed APK และ OTA manifest/bundle; regression tests ผ่าน; signer/version/ABI ตรวจแล้ว; ทดสอบบน OPPO CPH2239 หรือระบุ device gate ที่ยังค้าง
  - สิ่งที่ห้ามแตะ: ห้ามใช้ SIM artifact แทน production, ห้ามใช้ debug/ephemeral signer เป็น release, ห้าม merge/publish โดยไม่ผ่าน gates และห้ามถอนแอปเดิมก่อนสำรองข้อมูล
- เป้าหมาย: ผลลัพธ์ที่วัดได้ข้อเดียว
- ไฟล์ในขอบเขต: ไฟล์ที่แก้ได้ ที่เหลือห้ามแตะ
- เกณฑ์ผ่าน: คำสั่งที่รันและผลที่ต้องเห็น
- สิ่งที่ห้ามแตะ: สิ่งที่ต้องไม่เปลี่ยนแม้จะเห็นว่าควรแก้
