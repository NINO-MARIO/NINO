"""สร้าง mim/data/known-words-th.js: ตัวกรอง Bloom ของคำไทยที่รู้จัก (จาก words_th ของ PyThaiNLP, CC0-1.0)

ใช้กันการแก้คำที่ถูกอยู่แล้ว: ถ้าคำอยู่ในตัวกรอง ตัวสะกดคำจะไม่แก้
- ไม่มีผลลบลวง: คำที่อยู่ในรายการจะถูกพบเสมอ
- ผลบวกลวงประมาณ 2%: คำผิดบางคำที่ดูเหมือนคำจริงจะไม่ถูกแก้ (ผิดทางที่ปลอดภัย)
- ขนาดประมาณ 90 KB (ไม่โหลดรายการ 62,000 คำทั้งหมดเข้าแอป)

วิธีแฮช: FNV-1a สองค่าเริ่มต้นต่างกัน บนรหัสอักขระ (code point) ผสมแบบ double hashing: h1 + i*h2 (mod M)
JS ใช้สูตรเดียวกันใน mim/data/known-words-th.js

วิธีรัน:
  python3 research/spell/build_bloom.py <words_th.txt> mim/data/known-words-th.js
"""
import base64
import sys

M_BITS = 1 << 19
K = 5
MASK = 0xFFFFFFFF


def hashes(word):
    h1 = 0x811C9DC5
    h2 = 0x9747B28C
    for cp in word:
        c = ord(cp)
        h1 = ((h1 ^ c) * 0x01000193) & MASK
        h2 = ((h2 ^ c) * 0x01000193) & MASK
    h2 = (h2 | 1) & MASK
    return h1, h2


def indexes(word):
    h1, h2 = hashes(word)
    return [((h1 + i * h2) & MASK) % M_BITS for i in range(K)]


def build(words_path, out_path):
    bits = bytearray(M_BITS // 8)
    n = 0
    with open(words_path, encoding='utf-8') as f:
        for line in f:
            w = line.strip().split('\t')[0].strip()
            if not w:
                continue
            n += 1
            for ix in indexes(w):
                bits[ix >> 3] |= 1 << (ix & 7)
    body = base64.b64encode(bytes(bits)).decode('ascii')
    js = (
        "/* มิ้ม | ตัวกรอง Bloom ของคำไทยที่รู้จัก (สร้างโดย research/spell/build_bloom.py อย่าแก้ด้วยมือ)\n"
        " * ที่มา: PyThaiNLP words_th (CC0-1.0) ดู third_party/pythainlp-words/NOTICE.md\n"
        " * ผลบวกลวงประมาณ 2 เปอร์เซ็นต์ (คำผิดบางคำจะไม่ถูกแก้ ผิดทางที่ปลอดภัย) ไม่มีผลลบลวง\n"
        " */\n"
        "(function (root) {\n  'use strict';\n"
        "  var M = %d, K = %d, MASK = 0xffffffff;\n"
        "  var B64 = '%s';\n"
        "  var bits = null;\n"
        "  function decode() {\n"
        "    var bin = atob(B64), u = new Uint8Array(bin.length), i;\n"
        "    for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);\n"
        "    return u;\n"
        "  }\n"
        "  function hashes(word) {\n"
        "    var h1 = 0x811c9dc5, h2 = 0x9747b28c, cps = Array.from(word), i, c;\n"
        "    for (i = 0; i < cps.length; i++) {\n"
        "      c = cps[i].codePointAt(0);\n"
        "      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;\n"
        "      h2 = Math.imul(h2 ^ c, 0x01000193) >>> 0;\n"
        "    }\n"
        "    return [h1, (h2 | 1) >>> 0];\n"
        "  }\n"
        "  function has(word) {\n"
        "    if (typeof word !== 'string' || !word) return false;\n"
        "    if (!bits) bits = decode();\n"
        "    var hs = hashes(word), h1 = hs[0], h2 = hs[1], i, ix;\n"
        "    for (i = 0; i < K; i++) {\n"
        "      ix = ((h1 + Math.imul(i, h2)) >>> 0) %% M;\n"
        "      if (!(bits[ix >> 3] & (1 << (ix & 7)))) return false;\n"
        "    }\n"
        "    return true;\n"
        "  }\n"
        "  root.NINO_KNOWN_WORDS = { has: has, size: %d };\n"
        "})(typeof globalThis !== 'undefined' ? globalThis : this);\n"
    ) % (M_BITS, K, body, n)
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(js)
    print('words %d, bytes %d, js bytes %d' % (n, len(bits), len(js.encode('utf-8'))))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    build(sys.argv[1], sys.argv[2])
