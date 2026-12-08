"""สร้าง mim/data/spell-pairs-th.js จากคู่คำผิด-คำถูกของ ThaiEditBench และพจนานุกรม words_th ของ PyThaiNLP

แหล่งที่มา (ดู third_party/ สำหรับใบอนุญาต):
  - ThaiEditBench data/confusion-set.jsonl: คู่ wrong -> correct (CC BY-SA 4.0 ตามที่ระบุในรีโปต้นทาง)
    ใช้เฉพาะ confusion-set เท่านั้น ไม่ใช้ชุด dev/test/t2/t3/wiki ของเกณฑ์ประเมิน
  - PyThaiNLP words_th.txt: รายการคำไทย (CC0-1.0)

กฎคัดกรอง (เพื่อไม่ให้แก้คำที่ถูกอยู่แล้ว):
  - คู่ผิดต้องไม่ใช่คำในพจนานุกรม (คำที่มีอยู่จริงอาจเป็นคำถูกในบริบทอื่น)
  - คู่ถูกต้องต้องเป็นคำในพจนานุกรม
  - wrong != correct

วิธีรัน:
  python3 research/spell/build_pairs.py <confusion-set.jsonl> <words_th.txt> mim/data/spell-pairs-th.js
"""
import json
import sys


def main(confusion_path, words_path, out_path):
    words = set()
    with open(words_path, encoding="utf-8") as f:
        for line in f:
            w = line.strip().split("\t")[0].strip()
            if w:
                words.add(w)

    pairs = {}
    total = 0
    with open(confusion_path, encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            total += 1
            r = json.loads(line)
            wrong, correct = r["wrong"], r["correct"]
            if wrong == correct or wrong in words or correct not in words:
                continue
            pairs.setdefault(wrong, correct)

    header = (
        "/* มิ้ม | คู่คำผิด-คำถูกสำหรับตัวสะกดคำ (สร้างโดย research/spell/build_pairs.py อย่าแก้ด้วยมือ)\n"
        " * ที่มา: ThaiEditBench (confusion-set, CC BY-SA 4.0) และ PyThaiNLP words_th (CC0-1.0)\n"
        " * รายละเอียดใบอนุญาตและการระบุแหล่งที่มา: third_party/thaieditbench/NOTICE.md และ third_party/pythainlp-words/NOTICE.md\n"
        " * ตัวกรอง: คู่ผิดต้องไม่ใช่คำในพจนานุกรม คู่ถูกต้องต้องเป็นคำในพจนานุกรม\n"
        " */\n"
    )
    body = "(function (root) {\n  'use strict';\n  root.NINO_SPELL_PAIRS = " + json.dumps(pairs, ensure_ascii=False, indent=1, sort_keys=True) + ";\n})(typeof globalThis !== 'undefined' ? globalThis : this);\n"
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(header + body)
    print(f"confusion rows {total}, kept pairs {len(pairs)}, dictionary words {len(words)}")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
