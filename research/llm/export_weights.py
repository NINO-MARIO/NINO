#!/usr/bin/env python3
"""NINO research | ส่งออกน้ำหนักโมเดลตัวอักษร (int8) ไปเป็นไฟล์ JS ที่มิ้มใช้ได้แบบออฟไลน์

อ่านจาก research/llm/out/ (ต้องรันก่อน: `python3 -I research/llm/charlm.py experiment --epochs 16`
ค่า 16 คือค่าที่ใช้กับน้ำหนักในแอป ค่าเริ่มต้นของ charlm.py คือ 8)
เขียน:
  mim/charlm-weights.js                      น้ำหนักแบบ base64 (ฝังไปกับแอป ไม่มีการดาวน์โหลด)
  mim/tests/fixtures/charlm-expected.json    ผลอ้างอิงจาก Python ให้เทสต์ JS เทียบ

รัน: python3 -I research/llm/export_weights.py
"""
import base64
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import charlm  # noqa: E402

OUT = os.path.join(HERE, 'out')
WEIGHTS_JS = os.path.join(ROOT, 'mim', 'charlm-weights.js')
EXPECTED = os.path.join(ROOT, 'mim', 'tests', 'fixtures', 'charlm-expected.json')
# ประโยคตัวอย่างสำหรับเทียบผลระหว่าง Python กับ JS (ไม่ใช่ข้อมูลฝึก)
SAMPLE = 'มิ้มตอบจากความรู้ที่สอนไว้ ไม่เดาเมื่อไม่รู้'


def b64(arr):
    return base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode('ascii')


def load_model():
    vpath = os.path.join(OUT, 'vocab.json')
    npz_path = os.path.join(OUT, 'charlm_int8.npz')
    if not (os.path.exists(vpath) and os.path.exists(npz_path)):
        sys.exit('ไม่พบ research/llm/out/ ให้รัน charlm.py experiment ก่อน')
    with open(vpath, encoding='utf-8') as fh:
        meta = json.load(fh)
    z = np.load(npz_path)
    q, scales = {}, {}
    for k in ('emb', 'W1', 'W2', 'b1', 'b2'):
        q[k] = z[k + '_q']
        scales[k] = z[k + '_scale']
    deq = charlm.dequantize(q, scales)
    model = charlm.CharMLP(len(meta['itos']), C=meta['C'], E=meta['E'], H=meta['H'], seed=0)
    model.p = deq
    vocab = charlm.Vocab('')
    vocab.itos = meta['itos']
    vocab.stoi = {ch: i for i, ch in enumerate(vocab.itos)}
    return meta, q, scales, deq, model, vocab


def expected_fixture(model, vocab):
    ids = vocab.encode(SAMPLE)
    bits = 0.0
    rows = []
    for i in range(len(ids)):
        ctx = ids[:i].tolist()
        p = model.next_probs(ctx)
        bits += -math.log(p[ids[i]]) / math.log(2.0)
        top = int(np.argmax(p))
        rows.append({'ctx': SAMPLE[:i], 'next': SAMPLE[i] if i < len(SAMPLE) else '',
                     'p_next': float(p[ids[i]]), 'argmax': vocab.itos[top]})
    return {'sample': SAMPLE, 'bits_per_char': bits / len(ids), 'rows': rows}


def main():
    meta, q, scales, deq, model, vocab = load_model()
    C, E, H = meta['C'], meta['E'], meta['H']
    V = len(vocab)
    # ค่า bias ส่งออกเป็น float64 ที่ผ่านการ dequantize แล้ว เพื่อให้ JS ใช้ค่าเดียวกับ Python ทุกบิต
    payload = {
        'format': 1,
        'C': C, 'E': E, 'H': H, 'V': V,
        'itos': vocab.itos,
        'emb_q': b64(q['emb'].astype(np.int8)), 'emb_s': b64(scales['emb'].astype('<f8')),
        'W1_q': b64(q['W1'].astype(np.int8)), 'W1_s': b64(scales['W1'].astype('<f8')),
        'W2_q': b64(q['W2'].astype(np.int8)), 'W2_s': b64(scales['W2'].astype('<f8')),
        'b1': b64(deq['b1'].astype('<f8')),
        'b2': b64(deq['b2'].astype('<f8')),
    }
    assert payload['emb_q'] and q['emb'].shape == (V, E)
    assert q['W1'].shape == (C * E, H) and q['W2'].shape == (H, V)
    js = ('/* สร้างด้วย research/llm/export_weights.py: อย่าแก้ด้วยมือ */\n'
          'window.MIM_CHARLM_WEIGHTS = ' + json.dumps(payload, ensure_ascii=True, separators=(',', ':')) + ';\n')
    with open(WEIGHTS_JS, 'w', encoding='utf-8') as fh:
        fh.write(js)
    os.makedirs(os.path.dirname(EXPECTED), exist_ok=True)
    with open(EXPECTED, 'w', encoding='utf-8') as fh:
        json.dump(expected_fixture(model, vocab), fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    print('weights %s (%d bytes)' % (os.path.relpath(WEIGHTS_JS, ROOT), len(js.encode('utf-8'))))
    print('fixture %s' % os.path.relpath(EXPECTED, ROOT))
    return 0


if __name__ == '__main__':
    sys.exit(main())
