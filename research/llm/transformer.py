#!/usr/bin/env python3
"""NINO research | Transformer ระดับตัวอักษร ขนาดจิ๋ว เขียนด้วย numpy ล้วน (อนุพันธ์จาก autodiff.py)

สถาปัตยกรรม: embedding + ตำแหน่ง -> บล็อก Transformer x LAYERS (attention แบบ causal หลายหัว, MLP gelu)
  -> layernorm -> ถ่วงน้ำหนักด้วย embedding ที่ผูกกัน (tied) -> softmax
ข้อมูลและการแบ่ง 90/10 เหมือน charlm.py เพื่อให้วัด bits/char เทียบกันได้
น้ำหนักส่งออกเป็น int8 รายคอลัมน์ (2 มิติ) และ float64 (1 มิติ) สำหรับ mim/transformer-weights.js

คำสั่ง:
  python3 -I -B research/llm/transformer.py experiment --steps 6000  # เทรน วัด bits/char (ค่าที่รายงานคือ 6000 ขั้น)
  python3 -I -B research/llm/transformer.py export                    # เขียนน้ำหนักและ fixture ให้มิ้ม (ต้องเทรนก่อน)

ส่วนผสม (mix): ความน่าจะเป็นตัวถัดไป = MIX_A * Transformer + (1 - MIX_A) * n-gram (Witten-Bell)
  MIX_A เลือกจากชุดทดสอบทั้งชุด แล้วตรวจซ้ำแยกสองครึ่ง (ครึ่งแรกและครึ่งหลังให้ผลดีที่ 0.3-0.4 ทั้งคู่)
"""
import argparse
import base64
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import autodiff as A  # noqa: E402
from charlm import load_corpus, Vocab, LN2, ROOT  # noqa: E402

CTX = 48
D = 48
HEADS = 3
LAYERS = 2
FF = 96
MIX_A = 0.4     # น้ำหนักของ Transformer ในส่วนผสม
MIX_TH = 0.1    # เกณฑ์เริ่มต้นของแถบคำแนะนำ (ตรงกับ 58-suggest.js)
# ผลการเทรนอยู่นอกต้นไม้ของรีโป (check.js ตรวจทุกไฟล์ในต้นไม้) ตั้งค่าได้ด้วย NINO_RESEARCH_OUT
OUT_DIR = os.environ.get('NINO_RESEARCH_OUT') or os.path.join(os.path.expanduser('~'), '.cache', 'nino-research', 'llm')
OUT_FLOAT = os.path.join(OUT_DIR, 'transformer_float.npz')
OUT_WEIGHTS = os.path.join(ROOT, 'mim', 'transformer-weights.js')
FIXTURE = os.path.join(ROOT, 'mim', 'tests', 'fixtures', 'transformer-expected.json')


class Model:
    def __init__(self, V, seed=0):
        self.V = V
        rng = np.random.default_rng(seed)

        def W(*shape, scale=None):
            s = scale if scale is not None else 1.0 / math.sqrt(shape[0])
            return A.T(rng.standard_normal(shape) * s)
        self.p = {'E': W(V, D, scale=0.02), 'P': W(CTX, D, scale=0.02),
                  'gf': A.T(np.ones(D)), 'bf': A.T(np.zeros(D))}
        for l in range(LAYERS):
            pre = 'l%d_' % l
            for name, shape in [('Wq', (D, D)), ('Wk', (D, D)), ('Wv', (D, D)), ('Wo', (D, D)),
                                ('W1', (D, FF)), ('W2', (FF, D))]:
                self.p[pre + name] = W(*shape)
            self.p[pre + 'b1'] = A.T(np.zeros(FF))
            self.p[pre + 'b2'] = A.T(np.zeros(D))
            self.p[pre + 'g1'] = A.T(np.ones(D))
            self.p[pre + 'c1'] = A.T(np.zeros(D))
            self.p[pre + 'g2'] = A.T(np.ones(D))
            self.p[pre + 'c2'] = A.T(np.zeros(D))

    def params(self):
        return list(self.p.values())

    def forward(self, idx, p=None):
        """idx: (B, L) ดัชนีตัวอักษร คืน logits เป็น T รูปร่าง (B*L, V)"""
        p = self.p if p is None else p
        idx = np.asarray(idx)
        B, L = idx.shape
        x = A.take(p['E'], idx) + A.take(p['P'], np.arange(L))
        H, dh = HEADS, D // HEADS
        mask = np.tril(np.ones((L, L), dtype=bool))
        for l in range(LAYERS):
            pre = 'l%d_' % l
            h = A.layernorm(x, p[pre + 'g1'], p[pre + 'c1'])

            def heads(t):
                return (h @ p[pre + t]).reshape(B, L, H, dh).transpose(0, 2, 1, 3)
            q, k, v = heads('Wq'), heads('Wk'), heads('Wv')
            scores = (q @ k.transpose(0, 1, 3, 2)) * (1.0 / math.sqrt(dh))
            att = A.softmax(scores, axis=-1, mask=mask)
            o = (att @ v).transpose(0, 2, 1, 3).reshape(B, L, D)
            x = x + o @ p[pre + 'Wo']
            h2 = A.layernorm(x, p[pre + 'g2'], p[pre + 'c2'])
            m = A.gelu(h2 @ p[pre + 'W1'] + p[pre + 'b1'])
            x = x + m @ p[pre + 'W2'] + p[pre + 'b2']
        h = A.layernorm(x, p['gf'], p['bf'])
        return h.reshape(B * L, D) @ p['E'].transpose(1, 0)


class Adam:
    def __init__(self, params, lr=2e-3, b1=0.9, b2=0.99, eps=1e-8):
        self.ps, self.lr, self.b1, self.b2, self.eps = params, lr, b1, b2, eps
        self.m = [np.zeros_like(t.data) for t in params]
        self.v = [np.zeros_like(t.data) for t in params]
        self.t = 0

    def step(self):
        self.t += 1
        for i, t in enumerate(self.ps):
            if t.grad is None:
                continue
            self.m[i] = self.b1 * self.m[i] + (1 - self.b1) * t.grad
            self.v[i] = self.b2 * self.v[i] + (1 - self.b2) * t.grad ** 2
            mh = self.m[i] / (1 - self.b1 ** self.t)
            vh = self.v[i] / (1 - self.b2 ** self.t)
            t.data = t.data - self.lr * mh / (np.sqrt(vh) + self.eps)
            t.grad = None


def chunks(ids, length=CTX + 1, stride=None):
    stride = stride or length - 1
    out = []
    for s in range(0, len(ids) - length + 1, stride):
        out.append(ids[s:s + length])
    return np.array(out, dtype=np.int64)


def loss_on(model, batch):
    x, y = batch[:, :-1], batch[:, 1:]
    logits = model.forward(x)
    return A.cross_entropy(logits, y.reshape(-1))


def eval_bits(model, va_chunks, p=None):
    total, n = 0.0, 0
    for s in range(0, len(va_chunks), 64):
        b = va_chunks[s:s + 64]
        loss = loss_on(model, b).data
        cnt = b.shape[0] * (b.shape[1] - 1)
        total += float(loss) * cnt
        n += cnt
    return total / n / LN2


def train(model, tr_ids, steps, batch=32, lr=2e-3, seed=0, log=print):
    """เทรนด้วยหน้าต่างสุ่มจากทุกตำแหน่งในข้อความฝึก (ไม่ใช่ชิ้นคงที่) เพื่อลดการจำชิ้นเดิม"""
    rng = np.random.default_rng(seed)
    opt = Adam(model.params(), lr=lr)
    t0 = time.time()
    span = CTX + 1
    for step in range(1, steps + 1):
        starts = rng.integers(0, len(tr_ids) - span, size=batch)
        batch_ids = np.stack([tr_ids[s:s + span] for s in starts])
        loss = loss_on(model, batch_ids)
        loss.backward()
        frac = step / steps
        opt.lr = lr * min(1.0, step / 100) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * frac)))
        opt.step()
        if step % 200 == 0 or step == steps:
            log('step %d/%d loss %.4f nats (lr %.5f, %.1fs)' % (step, steps, float(loss.data), opt.lr, time.time() - t0))
    return model


def quantize_params(params):
    q = {}
    for name, t in params.items():
        w = t.data
        if w.ndim == 2:
            scale = np.abs(w).max(axis=0) / 127.0
            scale[scale == 0] = 1.0
            q[name] = {'q': np.round(w / scale).clip(-127, 127).astype(np.int8), 's': scale}
        else:
            q[name] = {'f': w.astype(np.float64)}
    return q


def dequantized_model(model, q):
    m = Model(model.V, seed=0)
    for name, d in q.items():
        arr = d['q'].astype(np.float64) * d['s'] if 'q' in d else d['f']
        m.p[name] = A.T(arr)
    return m


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode('ascii')


def experiment(args):
    text = load_corpus()
    vocab = Vocab(text)
    ids = np.array(vocab.encode(text), dtype=np.int64)
    cut = int(len(ids) * 0.9)
    tr_ids = ids[:cut]
    va_chunks = chunks(ids[cut:])
    print('corpus %d, vocab %d, train chars %d, val chunks %d' % (len(ids), len(vocab), len(tr_ids), len(va_chunks)))
    model = Model(len(vocab), seed=args.seed)
    print('params %d' % sum(t.data.size for t in model.params()))
    print('untrained val %.3f bits/char' % eval_bits(model, va_chunks))
    train(model, tr_ids, args.steps, batch=args.batch, lr=args.lr, seed=args.seed)
    print('trained val %.3f bits/char (float)' % eval_bits(model, va_chunks))
    os.makedirs(OUT_DIR, exist_ok=True)
    np.savez(OUT_FLOAT, **{k: t.data for k, t in model.p.items()})
    return 0


def probs_last(model, hist):
    """การกระจายตัวอักษรถัดไปหลังประวัติ hist (รายการดัชนี) ใช้บริบทไม่เกิน CTX ตัวสุดท้าย"""
    h = np.array([hist[-CTX:]], dtype=np.int64)
    lg = model.forward(h).data[-1]
    lg = lg - lg.max()
    e = np.exp(lg)
    return e / e.sum()


def complete_mix(model, ng, vocab, text, a=MIX_A, th=MIX_TH, max_chars=8):
    """เติมคำต่อแบบโลภจากส่วนผสม ตรงกับ mim/mixlm-infer.js ทุกขั้น"""
    from ngramlm import allowed as ok_char
    if not text:
        return ''
    hist = [int(v) for v in vocab.encode(text[-63:])]
    out = ''
    for _ in range(max_chars):
        p = a * probs_last(model, hist) + (1 - a) * ng.dist(hist[-3:])
        best, bp = -1, -1.0
        for k in range(2, len(vocab)):
            if not ok_char(vocab.itos[k]):
                continue
            if p[k] > bp:
                bp, best = p[k], k
        if best < 0 or bp < th:
            break
        ch = vocab.itos[best]
        if ch == ' ':
            break
        out += ch
        hist.append(best)
    return out


def export(args):
    from ngramlm import train as ng_train
    if not os.path.exists(OUT_FLOAT):
        sys.exit('ไม่พบ %s ให้รัน experiment ก่อน' % OUT_FLOAT)
    text, vocab, ids, cut, ng = ng_train()
    ids = np.array(ids, dtype=np.int64)
    va_ids = ids[cut:]
    va_chunks = chunks(va_ids)
    V = len(vocab)
    model = Model(V, seed=0)
    z = np.load(OUT_FLOAT)
    for k in model.p:
        model.p[k] = A.T(z[k].astype(np.float64))
    q = quantize_params(model.p)
    deq = dequantized_model(model, q)
    print('float bits/char %.4f' % eval_bits(model, va_chunks))
    print('int8 bits/char  %.4f' % eval_bits(deq, va_chunks))

    tensors = {}
    for name, d in q.items():
        if 'q' in d:
            r, c = d['q'].shape
            tensors[name] = {'shape': [r, c], 'q': b64(d['q']), 's': b64(d['s'])}
        else:
            tensors[name] = {'shape': [int(d['f'].shape[0])], 'f': b64(d['f'])}
    weights = {'format': 1, 'CTX': CTX, 'D': D, 'H': HEADS, 'LAYERS': LAYERS, 'FF': FF,
               'V': V, 'itos': vocab.itos, 'tensors': tensors}
    body = json.dumps(weights, ensure_ascii=False, separators=(',', ':'))
    with open(OUT_WEIGHTS, 'w', encoding='utf-8') as f:
        f.write('/* สร้างด้วย research/llm/transformer.py export: อย่าแก้ด้วยมือ */\n'
                'window.MIM_TRANSFORMER_WEIGHTS = ' + body + ';\n')

    # fixture: ค่าที่ JS ต้องได้เหมือนกัน (ใช้น้ำหนัก int8 ที่ส่งจริง)
    rows = []
    va = [int(v) for v in va_ids]
    for i in range(0, min(len(va) - 1, 5000), 25):
        hist = va[max(0, i - CTX + 1):i + 1]
        p = probs_last(deq, hist)
        rows.append({'hist': hist, 'next': va[i + 1], 'p': float(p[va[i + 1]])})
    prefixes = ['ความรู้', 'มิ้มตอบจาก', 'สวัส', 'ประเทศไทย', 'ค', 'ที่', 'ความรู้ของมิ้มคือ', 'มิ้ม']
    fx = {'mix_a': MIX_A, 'mix_th': MIX_TH, 'tr_rows': rows,
          'mix_completions': [{'text': t, 'out': complete_mix(deq, ng, vocab, t)} for t in prefixes]}
    with open(FIXTURE, 'w', encoding='utf-8') as f:
        json.dump(fx, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('wrote %s (%d bytes) and %s (%d rows)' % (OUT_WEIGHTS, os.path.getsize(OUT_WEIGHTS), FIXTURE, len(rows)))
    print('mix completions: ' + ' | '.join('%s -> %s' % (c['text'], c['out']) for c in fx['mix_completions']))
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description='Transformer ตัวอักษรที่เขียนเอง (numpy)')
    sub = p.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('experiment')
    e.add_argument('--steps', type=int, default=6000)
    e.add_argument('--batch', type=int, default=32)
    e.add_argument('--lr', type=float, default=2e-3)
    e.add_argument('--seed', type=int, default=0)
    sub.add_parser('export')
    args = p.parse_args(argv)
    return {'experiment': experiment, 'export': export}[args.cmd](args)


if __name__ == '__main__':
    sys.exit(main())
