#!/usr/bin/env python3
"""NINO research | โมเดลระดับกลุ่มอักขระ (cluster) ที่เขียนเองด้วย numpy

ต่างจาก charlm.py ตรงที่หน่วยที่ทาย "กลุ่มอักขระ" ตามกฎเดียวกับตัวตัดคำของมิ้ม
(mim/engine/35-lexicon.js: CLUSTER_RE) เช่น "ก่" "ที่" "ตัว" เป็นหน่วยเดียว
โมเดลเป็น MLP เดียวกับ charlm.py (ใช้ CharMLP/train/quantize ซ้ำ) จึงเทียบกันได้
โดยวัดเป็น bits ต่อ "ตัวอักษร" บนช่วงตรวจชุดเดียวกับ charlm.py

รัน: python3 -I research/llm/clustlm.py experiment
ผลอยู่ที่ research/llm/out_cluster/ (ไม่เข้า git)
"""
import argparse
import json
import math
import os
import sys
import unicodedata

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import charlm  # noqa: E402

OUT = os.path.join(HERE, 'out_cluster')
LN2 = math.log(2.0)
ASCII_ALNUM = set('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789')
VOCAB_CAP = 3000   # จำนวนกลุ่มที่เก็บ (ที่เหลือเป็น <unk>) เพื่อให้ numpy ฝึกได้ในเวลาที่รับได้


def _cat(ch):
    return unicodedata.category(ch)


def clusters(text):
    """คืนลิสต์ (เริ่ม, จบ, ข้อความ) ของกลุ่มอักขระ ทำตามลำดับเดียวกับ CLUSTER_RE ของมิ้ม"""
    out = []
    i, n = 0, len(text)
    while i < n:
        ch = text[i]
        if ch in ASCII_ALNUM:
            j = i + 1
            while j < n and text[j] in ASCII_ALNUM:
                j += 1
        elif _cat(ch).startswith('L'):
            j = i + 1
            while j < n and _cat(text[j]).startswith('M'):
                j += 1
        elif _cat(ch).startswith('N'):
            j = i + 1
            while j < n and _cat(text[j]).startswith('N'):
                j += 1
        elif _cat(ch).startswith('M'):
            j = i + 1
            while j < n and _cat(text[j]).startswith('M'):
                j += 1
        elif ch.isspace():
            i += 1
            continue
        else:
            j = i + 1
        out.append((i, j, text[i:j]))
        i = j
    return out


class ClusterVocab:
    def __init__(self, units, cap=VOCAB_CAP):
        counts = {}
        for u in units:
            counts[u] = counts.get(u, 0) + 1
        keep = sorted(counts, key=lambda u: (-counts[u], u))[:cap]
        keep = sorted(keep)
        self.itos = ['<pad>', '<unk>'] + keep
        self.stoi = {u: i for i, u in enumerate(self.itos)}

    def __len__(self):
        return len(self.itos)

    def encode(self, units):
        unk = self.stoi['<unk>']
        return np.array([self.stoi.get(u, unk) for u in units], dtype=np.int64)


def experiment(args):
    os.makedirs(OUT, exist_ok=True)
    logs = []

    def log(msg):
        print(msg)
        logs.append(msg)

    text = charlm.load_corpus()
    spans = clusters(text)
    cut_char = int(len(text) * 0.9)
    # ช่วงฝึก: กลุ่มที่เริ่มก่อน cut_char  ช่วงตรวจ: กลุ่มที่เริ่มตั้งแต่ cut_char เป็นต้นไป
    split = next(k for k, (s, _e, _u) in enumerate(spans) if s >= cut_char)
    tr_units = [u for _s, _e, u in spans[:split]]
    va_units = [u for _s, _e, u in spans[split:]]
    val_chars = len(text) - spans[split][0]
    vocab = ClusterVocab(tr_units)
    tr_ids = vocab.encode(tr_units)
    va_ids = vocab.encode(va_units)
    C = args.context
    tr = charlm.windows(tr_ids, C)
    va = charlm.windows(va_ids, C)
    unk_share = float(np.mean(va_ids == vocab.stoi['<unk>']))
    log('corpus chars %d, clusters %d, vocab %d (cap %d), train clusters %d, val clusters %d, val chars %d, unk share in val %.3f'
        % (len(text), len(spans), len(vocab), VOCAB_CAP, len(tr_ids), len(va_ids), val_chars, unk_share))

    model = charlm.CharMLP(len(vocab), C=C, E=args.emb, H=args.hidden, seed=args.seed)
    log('params %d' % sum(v.size for v in model.p.values()))
    best = charlm.train(model, tr, va, epochs=args.epochs, batch=args.batch, lr=args.lr, seed=args.seed, log=log)
    float_bits_per_char = best * len(va_ids) / (val_chars * LN2)
    q, scales = charlm.quantize(model.p)
    deq = charlm.CharMLP(len(vocab), C=C, E=args.emb, H=args.hidden, seed=0)
    deq.p = charlm.dequantize(q, scales)
    int8_bits_per_char = deq.mean_loss(*va) * len(va_ids) / (val_chars * LN2)
    log('cluster model val %.3f bits/char (float); %.3f bits/char (int8, delta %+.4f)'
        % (float_bits_per_char, int8_bits_per_char, int8_bits_per_char - float_bits_per_char))

    np.savez(os.path.join(OUT, 'clustlm_float.npz'), **model.p)
    np.savez(os.path.join(OUT, 'clustlm_int8.npz'), **{k + '_q': v for k, v in q.items()},
             **{k + '_scale': v for k, v in scales.items()})
    with open(os.path.join(OUT, 'vocab.json'), 'w', encoding='utf-8') as fh:
        json.dump({'itos': vocab.itos, 'C': C, 'E': args.emb, 'H': args.hidden}, fh, ensure_ascii=False)
    with open(os.path.join(OUT, 'experiment.txt'), 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(logs) + '\n')
    return 0


def main(argv=None):
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('experiment')
    e.add_argument('--context', type=int, default=4)
    e.add_argument('--emb', type=int, default=16)
    e.add_argument('--hidden', type=int, default=128)
    e.add_argument('--epochs', type=int, default=12)
    e.add_argument('--batch', type=int, default=512)
    e.add_argument('--lr', type=float, default=3e-3)
    e.add_argument('--seed', type=int, default=0)
    args = p.parse_args(argv)
    return experiment(args)


if __name__ == '__main__':
    sys.exit(main())
