#!/usr/bin/env python3
"""NINO research | ส่งออกน้ำหนักโมเดลระดับกลุ่มอักขระ (int8) ไปเป็นไฟล์ JS ที่มิ้มใช้ได้แบบออฟไลน์

อ่านจาก research/llm/out_cluster/ (ต้องรันก่อน:
  `python3 -I research/llm/clustlm.py experiment --epochs 12`)
เขียน:
  mim/clustlm-weights.js                      น้ำหนัก int8 แบบ base64 (ฝังไปกับแอป)
  mim/tests/fixtures/clustlm-expected.json    ผลอ้างอิงจาก Python ให้เทสต์ JS เทียบ

รัน: python3 -I research/llm/export_clust_weights.py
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
import clustlm  # noqa: E402

OUT = os.path.join(HERE, 'out_cluster')
WEIGHTS_JS = os.path.join(ROOT, 'mim', 'clustlm-weights.js')
EXPECTED = os.path.join(ROOT, 'mim', 'tests', 'fixtures', 'clustlm-expected.json')
# ประโยคตัวอย่างสำหรับเทียบ JS กับ Python (ไม่ใช่ข้อมูลฝึก) มีวรรณยุกต์ สระบน และตัวเลขปน
SAMPLE = 'มิ้มตอบจากความรู้ที่สอนไว้ ไม่เดาเมื่อไม่รู้ 2 ข้อ'
LN2 = math.log(2.0)


def b64(arr):
    return base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode('ascii')


def load_model():
    vpath = os.path.join(OUT, 'vocab.json')
    npz_path = os.path.join(OUT, 'clustlm_int8.npz')
    if not (os.path.exists(vpath) and os.path.exists(npz_path)):
        sys.exit('ไม่พบ research/llm/out_cluster/ ให้รัน clustlm.py experiment ก่อน')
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
    return meta, q, scales, deq, model


def expected_fixture(model, vocab):
    spans = clustlm.clusters(SAMPLE)
    units = [u for _s, _e, u in spans]
    ids = vocab.encode(units).tolist()
    bits = 0.0
    rows = []
    prev_ids = []
    for i, u in enumerate(units):
        p = model.next_probs(prev_ids)
        target = ids[i]
        bits += -math.log(p[target]) / LN2
        rows.append({'ctx': ''.join(units[:i]), 'next': u, 'p_next': float(p[target])})
        prev_ids.append(target)
    return {'sample': SAMPLE, 'clusters': units,
            'bits_per_char': bits / len(SAMPLE), 'rows': rows}


def main():
    meta, q, scales, deq, model = load_model()
    C, E, H = meta['C'], meta['E'], meta['H']
    V = len(meta['itos'])

    class _Vocab:
        itos = meta['itos']
        stoi = {u: i for i, u in enumerate(meta['itos'])}

        def encode(self, units):
            unk = self.stoi['<unk>']
            return np.array([self.stoi.get(u, unk) for u in units], dtype=np.int64)

    vocab = _Vocab()
    payload = {
        'format': 2,
        'tok': 'cluster-v1',
        'C': C, 'E': E, 'H': H, 'V': V,
        'itos': meta['itos'],
        'emb_q': b64(q['emb'].astype(np.int8)), 'emb_s': b64(scales['emb'].astype('<f8')),
        'W1_q': b64(q['W1'].astype(np.int8)), 'W1_s': b64(scales['W1'].astype('<f8')),
        'W2_q': b64(q['W2'].astype(np.int8)), 'W2_s': b64(scales['W2'].astype('<f8')),
        'b1': b64(deq['b1'].astype('<f8')),
        'b2': b64(deq['b2'].astype('<f8')),
    }
    assert q['emb'].shape == (V, E)
    assert q['W1'].shape == (C * E, H) and q['W2'].shape == (H, V)
    js = ('/* สร้างด้วย research/llm/export_clust_weights.py: อย่าแก้ด้วยมือ */\n'
          'window.MIM_CLUSTLM_WEIGHTS = ' + json.dumps(payload, ensure_ascii=True, separators=(',', ':')) + ';\n')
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
