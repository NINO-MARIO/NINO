#!/usr/bin/env python3
"""NINO research | Transformer ระดับตัวอักษร ขนาดจิ๋ว เขียนด้วย numpy ล้วน (อนุพันธ์จาก autodiff.py)

สถาปัตยกรรม: embedding + ตำแหน่ง -> บล็อก Transformer x LAYERS (attention แบบ causal หลายหัว, MLP gelu)
  -> layernorm -> ถ่วงน้ำหนักด้วย embedding ที่ผูกกัน (tied) -> softmax
ข้อมูลและการแบ่ง 90/10 เหมือน charlm.py เพื่อให้วัด bits/char เทียบกันได้
น้ำหนักส่งออกเป็น int8 รายคอลัมน์ (2 มิติ) และ float64 (1 มิติ) สำหรับ mim/transformer-weights.js

คำสั่ง:
  python3 -I -B research/llm/transformer.py experiment --steps 2000   # เทรน วัด bits/char
  python3 -I -B research/llm/transformer.py export                    # เขียนน้ำหนักและ fixture ให้มิ้ม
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
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    np.savez(os.path.join(HERE, 'out', 'transformer_float.npz'), **{k: t.data for k, t in model.p.items()})
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description='Transformer ตัวอักษรที่เขียนเอง (numpy)')
    sub = p.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('experiment')
    e.add_argument('--steps', type=int, default=2000)
    e.add_argument('--batch', type=int, default=32)
    e.add_argument('--lr', type=float, default=2e-3)
    e.add_argument('--seed', type=int, default=0)
    sub.add_parser('export')
    args = p.parse_args(argv)
    return {'experiment': experiment}[args.cmd](args)


if __name__ == '__main__':
    sys.exit(main())
