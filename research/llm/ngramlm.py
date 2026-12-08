#!/usr/bin/env python3
"""NINO research | โมเดลตัวอักษรแบบนับจำนวน (Witten-Bell interpolated n-gram) ที่เขียนเอง ด้วย numpy

แนวคิด: นับจำนวนตัวอักษรถัดไปหลังบริบทแต่ละแบบ (ความยาว 0..ORDER-1) แล้วผสมจากบริบทสั้นไปยาว
  P(c | h) = (N(h,c) + T(h) * P(c | h')) / (N(h) + T(h))
  N(h) = จำนวนครั้งที่บริบท h ปรากฏ, T(h) = จำนวนตัวอักษรที่ต่างกันที่ตามหลัง h
ไม่มีการเทรนด้วย gradient จึงไม่มีการสุ่ม ผลซ้ำได้ทุกครั้ง
ชุดข้อมูลและการแบ่งเหมือน research/llm/charlm.py (90/10) เพื่อให้เทียบกันได้

คำสั่ง:
  python3 -I research/llm/ngramlm.py experiment                 # วัด bits/char บนชุดตรวจ
  python3 -I research/llm/ngramlm.py export                     # เขียน mim/ngramlm-weights.js และ fixture
"""
import argparse
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from charlm import load_corpus, Vocab, LN2, ROOT  # noqa: E402

ORDER = 4
ROOT_MIM = os.path.join(ROOT, 'mim')
FIXTURE = os.path.join(ROOT_MIM, 'tests', 'fixtures', 'ngramlm-expected.json')
WEIGHTS = os.path.join(ROOT_MIM, 'ngramlm-weights.js')


class WittenBell:
    """นับบริบทความยาว 0..order-1 เก็บเป็นเวกเตอร์ numpy ต่อบริบท"""

    def __init__(self, order, vsize):
        self.n = order
        self.V = vsize
        self.tab = [dict() for _ in range(order)]   # tab[k][ctx tuple] -> เวกเตอร์นับ
        self.tot = [dict() for _ in range(order)]   # tot[k][ctx] -> (N, T)

    def fit(self, ids):
        x = [int(v) for v in ids]
        for k in range(self.n):
            d = self.tab[k]
            for i in range(k, len(x)):
                ctx = tuple(x[i - k:i])
                v = d.get(ctx)
                if v is None:
                    v = np.zeros(self.V)
                    d[ctx] = v
                v[x[i]] += 1
        for k in range(self.n):
            self.tot[k] = {c: (float(v.sum()), int((v > 0).sum())) for c, v in self.tab[k].items()}
        return self

    def dist(self, hist):
        """การกระจายตัวอักษรถัดไปหลังประวัติ hist (รายการดัชนี)"""
        p = np.full(self.V, 1.0 / self.V)
        for k in range(self.n):
            if k > len(hist):
                break
            ctx = tuple(hist[len(hist) - k:]) if k else ()
            if ctx not in self.tab[k]:
                break
            cnt = self.tab[k][ctx]
            N, T = self.tot[k][ctx]
            p = (cnt + T * p) / (N + T)
        return p

    def bits(self, ids):
        x = [int(v) for v in ids]
        s = 0.0
        for i in range(len(x)):
            p = self.dist(x[max(0, i - self.n + 1):i])
            s += -math.log(p[x[i]])
        return s / len(x) / LN2


def allowed(ch):
    c = ord(ch)
    return (0x20 <= c <= 0x7e) or (0x0e00 <= c <= 0x0e7f)


def complete(model, vocab, text, max_chars=8, min_prob=0.1):
    """เติมคำต่อแบบโลภ เหมือนฝั่ง JS (ไม่เสนออักษรที่ไม่อนุญาต และหยุดที่ช่องว่าง)"""
    if not text:
        return ''
    hist = [int(v) for v in vocab.encode(text[-(ORDER - 1):])]
    out = ''
    for _ in range(max_chars):
        p = model.dist(hist[-(ORDER - 1):] if hist else [])
        best, bp = -1, -1.0
        for k in range(2, len(vocab)):
            if not allowed(vocab.itos[k]):
                continue
            if p[k] > bp:
                bp, best = p[k], k
        if best < 0 or bp < min_prob:
            break
        ch = vocab.itos[best]
        if ch == ' ':
            break
        out += ch
        hist.append(best)
    return out


def train(args=None):
    text = load_corpus()
    vocab = Vocab(text)
    ids = vocab.encode(text)
    cut = int(len(ids) * 0.9)
    model = WittenBell(ORDER, len(vocab)).fit(ids[:cut])
    return text, vocab, ids, cut, model


def experiment(args):
    text, vocab, ids, cut, model = train()
    va = [int(v) for v in ids[cut:]]
    bits = model.bits(va)
    print('corpus chars %d, vocab %d, train %d, val %d' % (len(ids), len(vocab), cut, len(va)))
    print('ngram (Witten-Bell order %d) val %.3f bits/char' % (ORDER, bits))
    print('sample: ' + complete(model, vocab, 'มิ้ม', max_chars=24, min_prob=0.0))
    return 0


def export(args):
    text, vocab, ids, cut, model = train()
    V = len(vocab)
    tables = []
    for k in range(ORDER):
        rows = []
        for ctx, v in model.tab[k].items():
            code = 0
            for c in ctx:
                code = code * V + int(c)
            flat = []
            for c in np.nonzero(v)[0]:
                flat.extend([int(c), int(v[c])])
            rows.append([code] + flat)
        rows.sort()
        tables.append(rows)
    weights = {'format': 1, 'tok': 'char-wb', 'order': ORDER, 'V': V, 'itos': vocab.itos, 'tables': tables}
    body = json.dumps(weights, ensure_ascii=False, separators=(',', ':'))
    header = ('/* สร้างด้วย research/llm/ngramlm.py: อย่าแก้ด้วยมือ */\n'
              'window.MIM_NGRAM_WEIGHTS = ')
    with open(WEIGHTS, 'w', encoding='utf-8') as f:
        f.write(header + body + ';\n')

    # fixture: ค่าที่ JS ต้องได้เหมือนกัน
    va = [int(v) for v in ids[cut:]]
    rows = []
    for i in range(0, min(len(va), 4000), 13):
        hist = [int(v) for v in va[max(0, i - ORDER + 1):i]]
        p = model.dist(hist)
        rows.append({'hist': hist, 'next': va[i], 'p': float(p[va[i]])})
    prefixes = ['ความรู้', 'มิ้มตอบจาก', 'สวัส', 'ประเทศไทย', 'ค']
    fx = {'bits_per_char': model.bits(va), 'rows': rows,
          'completions': [{'text': t, 'out': complete(model, vocab, t)} for t in prefixes]}
    with open(FIXTURE, 'w', encoding='utf-8') as f:
        json.dump(fx, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('wrote %s (%d bytes) and %s' % (WEIGHTS, os.path.getsize(WEIGHTS), FIXTURE))
    print('bits/char %.3f, rows %d' % (fx['bits_per_char'], len(rows)))
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description='โมเดลตัวอักษรแบบ Witten-Bell (numpy)')
    sub = p.add_subparsers(dest='cmd', required=True)
    sub.add_parser('experiment')
    sub.add_parser('export')
    args = p.parse_args(argv)
    return {'experiment': experiment, 'export': export}[args.cmd](args)


if __name__ == '__main__':
    sys.exit(main())
