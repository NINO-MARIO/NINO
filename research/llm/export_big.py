"""ส่งออกโมเดลใหญ่ (bigtf) เป็น int8 สำหรับมิ้ม และสร้างชุดทดสอบเทียบกับ JS

ผลที่สร้าง (ไฟล์ในรีโป):
- mim/transformer-big-weights.js: น้ำหนักรูปแบบเดียวกับ transformer-weights.js (format 1)
- mim/tests/fixtures/transformer-big-fixture.json: ค่า p ที่ JS ต้องได้เหมือนกัน และผลบิตบนชิ้นทดสอบ 40 ชิ้น

วัดด้วยน้ำหนัก int8 ที่ส่งจริง (dequantize แล้ว) เพื่อให้ตัวเลขในแอปตรงกับที่รายงาน
"""
import base64
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bigtf  # noqa: E402
import transformer as base_mod  # noqa: E402
from bigtf import Model, Config, chunks, load_npz  # noqa: E402
from charlm import load_corpus, Vocab, LN2  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
BIG_NPZ = os.environ.get('NINO_ENS_BIG_NPZ') or os.path.join(
    os.path.expanduser('~'), '.cache', 'nino-research', 'llm_matched', 'es_s0',
    'bigtf_d96_l3_h4_f192_c96_tr80.npz')
OUT_JS = os.path.join(REPO, 'mim', 'transformer-big-weights.js')
OUT_FIX = os.path.join(REPO, 'mim', 'tests', 'fixtures', 'transformer-big-fixture.json')
FIX_CHUNKS = 40
FIX_CONTEXTS = 4


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode('ascii')


def quantize(params):
    """int8 รายคอลัมน์ 2 มิติ, float64 1 มิติ (รูปแบบเดียวกับ transformer.quantize_params)"""
    out = {}
    for name, w in params.items():
        w = np.asarray(w, dtype=np.float64)
        if w.ndim == 2:
            scale = np.abs(w).max(axis=0) / 127.0
            scale[scale == 0] = 1.0
            q = np.round(w / scale).clip(-127, 127).astype(np.int8)
            out[name] = {'q': q, 's': scale, 'deq': q.astype(np.float64) * scale}
        else:
            out[name] = {'f': w, 'deq': w}
    return out


def dequant_model(cfg, V, deq):
    m = Model(V, cfg, seed=0)
    for n in m.p:
        m.p[n].data[...] = deq[n]['deq']
    return m


def run():
    with open(BIG_NPZ[:-4] + '.json', encoding='utf-8') as f:
        meta = json.load(f)
    cfg = Config(**meta['config'])
    text = load_corpus()
    vocab = Vocab(text)
    V = len(vocab)
    ids = np.array(vocab.encode(text), dtype=np.int64)
    cut90 = int(len(ids) * 0.9)
    test49 = chunks(ids[cut90:], base_mod.CTX + 1)

    big = load_npz(Model(V, cfg, seed=0), BIG_NPZ)
    params = {n: t.data for n, t in big.p.items()}
    q = quantize(params)
    deq_model = dequant_model(cfg, V, q)

    tensors = {}
    for n, d in q.items():
        if 'q' in d:
            tensors[n] = {'shape': [int(d['q'].shape[0]), int(d['q'].shape[1])], 'q': b64(d['q']), 's': b64(d['s'])}
        else:
            tensors[n] = {'shape': [int(d['f'].shape[0])], 'f': b64(d['f'])}
    payload = {'format': 1, 'CTX': cfg.ctx, 'D': cfg.d, 'H': cfg.heads, 'LAYERS': cfg.layers, 'FF': cfg.ff,
               'V': V, 'itos': vocab.itos, 'tensors': tensors}
    os.makedirs(os.path.dirname(OUT_JS), exist_ok=True)
    with open(OUT_JS, 'w', encoding='utf-8') as f:
        f.write('/* สร้างด้วย research/llm/export_big.py: อย่าแก้ด้วยมือ */\n')
        f.write('window.MIM_TRANSFORMER_BIG_WEIGHTS = ')
        f.write(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))
        f.write(';\n')

    # ค่าที่ JS ต้องได้: p เต็มชุดคำศัพท์ของบริบทสั้นๆ และบิตบนชิ้นทดสอบชุดแรก
    fixtures = []
    for L in (1, 8, 24, 96 - 1):
        hist = list(test49[0][:L]) if L <= 49 else list(ids[cut90:cut90 + L])
        x = np.array([hist], dtype=np.int64)
        logits = deq_model.forward(x).data[-1].astype(np.float64)
        p = np.exp(logits - logits.max())
        p /= p.sum()
        fixtures.append({'hist': [int(h) for h in hist], 'p': [float(v) for v in p]})

    sub = test49[:FIX_CHUNKS]
    x, y = sub[:, :-1], sub[:, 1:]
    lg = deq_model.forward(x).data.reshape(-1, V).astype(np.float64)
    lg = lg - lg.max(axis=1, keepdims=True)
    lp = lg - np.log(np.exp(lg).sum(axis=1, keepdims=True))
    bits = float(-lp[np.arange(lp.shape[0]), y.reshape(-1)].mean() / LN2)

    os.makedirs(os.path.dirname(OUT_FIX), exist_ok=True)
    with open(OUT_FIX, 'w', encoding='utf-8') as f:
        json.dump({'note': 'ค่าจาก export_big.py บนน้ำหนัก int8 ที่ส่งจริง',
                   'context_probs': fixtures, 'chunks': [[int(v) for v in row] for row in sub],
                   'chunks_bits': bits}, f, ensure_ascii=False)
    print('เขียน %s (%.1f KB)' % (os.path.relpath(OUT_JS, REPO), os.path.getsize(OUT_JS) / 1024))
    print('เขียน %s' % os.path.relpath(OUT_FIX, REPO))
    print('int8 บนชิ้นทดสอบ %d ชิ้นแรก: %.4f บิตต่ออักษร' % (FIX_CHUNKS, bits))
    return 0


if __name__ == '__main__':
    sys.exit(run())
