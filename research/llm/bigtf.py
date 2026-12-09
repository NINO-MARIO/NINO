#!/usr/bin/env python3
"""NINO research | Transformer ขนาดใหญ่ที่ตั้งค่าได้ เขียนด้วย numpy ล้วน (ต่อยอดจาก autodiff.py)

ต่างจาก transformer.py ตรงที่ขนาด (D, LAYERS, HEADS, FF, CTX) เป็นพารามิเตอร์ ไม่ใช่ค่าคงที่
ไม่ได้ส่งเข้าแอปจนกว่าการวัดจะชนะโมเดลเดิมบนชุดทดสอบที่ไม่เคยใช้ตัดสินใจ

สถาปัตยกรรม: embedding + ตำแหน่ง -> บล็อก pre-LN x LAYERS (attention causal หลายหัว, MLP gelu)
  -> layernorm -> ถ่วงน้ำหนักด้วย embedding ที่ผูกกัน (tied) -> softmax
  น้ำหนักของ Wo และ W2 ถูกหดตามจำนวนชั้น เพื่อให้เทรนลึกได้เสถียร (แนวทางเดียวกับ GPT-2)

การเทรน:
  - AdamW: ลดน้ำหนักเฉพาะเมทริกซ์ 2 มิติ ยกเว้น embedding (E, P)
  - ตัดการไล่ระดับเมื่อขนาดรวมเกิน CLIP
  - ประเมินบนชุดตรวจ (val) เป็นระยะ เก็บจุดที่ดีที่สุด และหยุดก่อนเมื่อไม่ดีขึ้นตามความอดทน

การแบ่งข้อมูล (ตัวข้อความและการตัดชิ้นเหมือน charlm.py / transformer.py ทุกประการ):
  ฝึก  = 80% แรก
  ตรวจ = 80%-90% ใช้เลือกจุดเทรนเท่านั้น
  ทดสอบ = 10% ท้าย ไม่ถูกใช้ในการตัดสินใจใด ๆ รายงานครั้งเดียวเมื่อเลือกค่าแล้ว

ข้อสังเกตการเทียบ: โมเดลเดิมเทรนบน 90% แรก ส่วนการทดลองนี้เทรนบน 80% เพื่อให้มีชุดตรวจ
  จึงเสียเปรียบข้อมูลฝึกไป 10% ต้องรายงานเรื่องนี้เสมอเมื่อเทียบตัวเลข

คำสั่ง:
  python3 -I -B research/llm/bigtf.py experiment --d 96 --layers 3 --heads 4 --ff 192 --ctx 96
  python3 -I -B research/llm/bigtf.py experiment --d 48 --layers 2 --heads 3 --ff 96 --ctx 48   # ขนาดเดียวกับโมเดลเดิม
"""
import argparse
import gc
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import autodiff as A  # noqa: E402
from charlm import load_corpus, Vocab, LN2  # noqa: E402
from ngramlm import WittenBell, ORDER  # noqa: E402

# ผลการเทรนอยู่นอกต้นไม้ของรีโป (check.js ตรวจทุกไฟล์ในต้นไม้) ตั้งค่าได้ด้วย NINO_RESEARCH_OUT
OUT = os.environ.get('NINO_RESEARCH_OUT') or os.path.join(os.path.expanduser('~'), '.cache', 'nino-research', 'llm')
MIX_A = 0.4     # น้ำหนักของ Transformer ในส่วนผสม (ค่าเดียวกับ transformer.py)
CLIP = 1.0      # เพดานขนาดการไล่ระดับรวม
WARM = 100      # จำนวนขั้นอุ่นเครื่องก่อนอัตราการเรียนรู้เต็ม


class Config:
    def __init__(self, d=96, layers=3, heads=4, ff=192, ctx=96):
        if d % heads:
            raise ValueError('D ต้องหารด้วยจำนวนหัวได้ลงตัว (D=%d, H=%d)' % (d, heads))
        self.d, self.layers, self.heads, self.ff, self.ctx = d, layers, heads, ff, ctx

    def as_dict(self):
        return {'d': self.d, 'layers': self.layers, 'heads': self.heads, 'ff': self.ff, 'ctx': self.ctx}


def expected_params(V, cfg):
    """จำนวนพารามิเตอร์ตามสูตร (ใช้เทียบกับจำนวนที่สร้างจริงในเทสต์)"""
    D, FF = cfg.d, cfg.ff
    per_layer = 4 * D * D + 2 * D * FF + FF + D + 4 * D  # Wq Wk Wv Wo, W1 W2, b1 b2, g1 c1 g2 c2
    return V * D + cfg.ctx * D + 2 * D + cfg.layers * per_layer


class Model:
    def __init__(self, V, cfg, seed=0):
        self.V, self.cfg = V, cfg
        rng = np.random.default_rng(seed)
        D, FF = cfg.d, cfg.ff
        resid = 1.0 / math.sqrt(2 * cfg.layers)

        def mat(rows, cols, scale):
            return A.T(rng.standard_normal((rows, cols)) * scale)
        p = {'E': mat(V, D, 0.02), 'P': mat(cfg.ctx, D, 0.02),
             'gf': A.T(np.ones(D)), 'bf': A.T(np.zeros(D))}
        for l in range(cfg.layers):
            pre = 'l%d_' % l
            s = 1.0 / math.sqrt(D)
            p[pre + 'Wq'] = mat(D, D, s)
            p[pre + 'Wk'] = mat(D, D, s)
            p[pre + 'Wv'] = mat(D, D, s)
            p[pre + 'Wo'] = mat(D, D, s * resid)
            p[pre + 'W1'] = mat(D, FF, s)
            p[pre + 'W2'] = mat(FF, D, resid / math.sqrt(FF))
            p[pre + 'b1'] = A.T(np.zeros(FF))
            p[pre + 'b2'] = A.T(np.zeros(D))
            p[pre + 'g1'] = A.T(np.ones(D))
            p[pre + 'c1'] = A.T(np.zeros(D))
            p[pre + 'g2'] = A.T(np.ones(D))
            p[pre + 'c2'] = A.T(np.zeros(D))
        self.p = p

    def n_params(self):
        return sum(t.data.size for t in self.p.values())

    def snapshot(self):
        return {k: t.data.copy() for k, t in self.p.items()}

    def restore(self, snap):
        for k, arr in snap.items():
            self.p[k] = A.T(arr.copy())

    def forward(self, idx):
        """idx: (B, L) ดัชนีตัวอักษร คืน logits เป็น T รูปร่าง (B*L, V)"""
        cfg, p = self.cfg, self.p
        idx = np.asarray(idx)
        B, L = idx.shape
        if L > cfg.ctx:
            raise ValueError('ความยาวลำดับ %d เกินบริบท %d' % (L, cfg.ctx))
        D, H = cfg.d, cfg.heads
        dh = D // H
        x = A.take(p['E'], idx) + A.take(p['P'], np.arange(L))
        mask = np.tril(np.ones((L, L), dtype=bool))
        for l in range(cfg.layers):
            pre = 'l%d_' % l
            h = A.layernorm(x, p[pre + 'g1'], p[pre + 'c1'])

            def heads(name):
                return (h @ p[pre + name]).reshape(B, L, H, dh).transpose(0, 2, 1, 3)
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


class AdamW:
    def __init__(self, model, lr, wd, b1=0.9, b2=0.99, eps=1e-8, clip=CLIP):
        self.names = list(model.p.keys())
        self.ps = [model.p[n] for n in self.names]
        self.decay = [model.p[n].data.ndim == 2 and n not in ('E', 'P') for n in self.names]
        self.lr, self.wd, self.b1, self.b2, self.eps, self.clip = lr, wd, b1, b2, eps, clip
        self.m = [np.zeros_like(t.data) for t in self.ps]
        self.v = [np.zeros_like(t.data) for t in self.ps]
        self.t = 0

    def step(self):
        """ปรับพารามิเตอร์หนึ่งขั้น คืนขนาดการไล่ระดับรวมก่อนตัด"""
        grads = [t.grad for t in self.ps if t.grad is not None]
        norm = math.sqrt(sum(float((g * g).sum()) for g in grads))
        scale = min(1.0, self.clip / (norm + 1e-12))
        self.t += 1
        for i, t in enumerate(self.ps):
            if t.grad is None:
                continue
            g = t.grad * scale
            self.m[i] = self.b1 * self.m[i] + (1 - self.b1) * g
            self.v[i] = self.b2 * self.v[i] + (1 - self.b2) * g * g
            mh = self.m[i] / (1 - self.b1 ** self.t)
            vh = self.v[i] / (1 - self.b2 ** self.t)
            upd = mh / (np.sqrt(vh) + self.eps)
            if self.decay[i]:
                upd = upd + self.wd * t.data
            t.data = t.data - self.lr * upd
            t.grad = None
        return norm


def chunks(ids, length, stride=None):
    stride = stride or length - 1
    out = [ids[s:s + length] for s in range(0, len(ids) - length + 1, stride)]
    return np.array(out, dtype=np.int64)


def loss_on(model, batch):
    x, y = batch[:, :-1], batch[:, 1:]
    return A.cross_entropy(model.forward(x), y.reshape(-1))


def eval_bits(model, eval_chunks, batch=64):
    """bits/char เฉลี่ยบนชิ้นที่ตัดแบบไม่ทับซ้อน (ตรงกับวิธีวัดของ transformer.py)"""
    total, n = 0.0, 0
    for s in range(0, len(eval_chunks), batch):
        b = eval_chunks[s:s + batch]
        cnt = b.shape[0] * (b.shape[1] - 1)
        total += float(loss_on(model, b).data) * cnt
        n += cnt
    return total / n / LN2


def save_ckpt(path, model, opt, step, rng, history):
    """บันทึกจุดตรวจ: พารามิเตอร์ m v ของ AdamW สถานะตัวสุ่ม และประวัติ ให้เทรนต่อได้ผลเหมือนไม่หยุด"""
    arrs = {'p:' + n: t.data for n, t in model.p.items()}
    for i in range(len(opt.names)):
        arrs['m:%d' % i] = opt.m[i]
        arrs['v:%d' % i] = opt.v[i]
    meta = {'step': step, 't': opt.t, 'lr': opt.lr, 'rng': rng.bit_generator.state, 'history': history}
    arrs['meta'] = np.array(json.dumps(meta, ensure_ascii=False))
    tmp = path + '.tmp.npz'
    np.savez(tmp, **arrs)
    os.replace(tmp, path)


def load_ckpt(path, model, opt):
    """กู้จุดตรวจเข้าโมเดลและ AdamW ในที่เดิม (ไม่เปลี่ยนออบเจกต์ที่ optimizer ถืออยู่) คืนขั้นล่าสุด ประวัติ สถานะตัวสุ่ม"""
    z = np.load(path, allow_pickle=False)
    meta = json.loads(str(z['meta']))
    for n in model.p:
        model.p[n].data[...] = z['p:' + n]
    for i in range(len(opt.names)):
        opt.m[i][...] = z['m:%d' % i]
        opt.v[i][...] = z['v:%d' % i]
    opt.t, opt.lr = meta['t'], meta['lr']
    return meta['step'], meta['history'], meta['rng']


def train(model, train_ids, steps, batch=32, lr=2e-3, wd=0.1, seed=0,
          val_chunks=None, eval_every=500, patience=4, log=print, ckpt_path=None, ckpt_every=0):
    """เทรนด้วยหน้าต่างสุ่มจากทุกตำแหน่งในข้อความฝึก คืนประวัติและจุดที่ดีที่สุด
    ckpt_path + ckpt_every > 0: บันทึกจุดตรวจทุก ckpt_every ขั้น และถ้ามีไฟล์จุดตรวจอยู่จะเทรนต่อจากนั้น"""
    rng = np.random.default_rng(seed)
    opt = AdamW(model, lr=lr, wd=wd)
    span = model.cfg.ctx + 1
    history, best, bad = [], None, 0
    start = 0
    if ckpt_path and os.path.exists(ckpt_path):
        start, history, rng_state = load_ckpt(ckpt_path, model, opt)
        rng.bit_generator.state = rng_state
        log('เทรนต่อจากจุดตรวจที่ขั้น %d' % start)
    t0 = time.time()
    for step in range(start + 1, steps + 1):
        starts = rng.integers(0, len(train_ids) - span, size=batch)
        b = np.stack([train_ids[s:s + span] for s in starts])
        loss = loss_on(model, b)
        loss.backward()
        frac = step / steps
        opt.lr = lr * min(1.0, step / WARM) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * frac)))
        norm = opt.step()
        # กราฟ autodiff มีวงจรอ้างอิง (closure อ้างโหนดของมันเอง) ถ้าไม่เก็บ GC ทุกขั้น
        # อาร์เรย์ของกราฟเก่าจะค้างจนกว่า GC รอบปกติจะทำงาน ทำให้หน่วยความจำพุ่งจน OOM
        gc.collect()
        if ckpt_path and ckpt_every and step % ckpt_every == 0 and step < steps:
            save_ckpt(ckpt_path, model, opt, step, rng, history)
        if step % eval_every == 0 or step == steps:
            msg = 'step %d/%d train %.4f nats gnorm %.2f lr %.5f (%.1fs)' % (
                step, steps, float(loss.data), norm, opt.lr, time.time() - t0)
            if val_chunks is not None:
                v = eval_bits(model, val_chunks)
                history.append({'step': step, 'val_bits': round(v, 4)})
                msg += ' val %.4f bits/char' % v
                if best is None or v < best[0]:
                    best, bad = (v, step, model.snapshot()), 0
                else:
                    bad += 1
            log(msg)
            if val_chunks is not None and bad >= patience:
                log('หยุดก่อนกำหนดที่ขั้น %d: ชุดตรวจไม่ดีขึ้น %d ครั้งติด' % (step, patience))
                break
    if best is not None:
        model.restore(best[2])
    return model, history, (best[1] if best else None)


def mix_bits(model, ng, test_chunks, a=MIX_A):
    """bits/char ของส่วนผสม a*Transformer + (1-a)*Witten-Bell บนชิ้นทดสอบ (ตำแหน่งเดียวกับ eval_bits)"""
    total, n = 0.0, 0
    for s in range(0, len(test_chunks), 64):
        b = test_chunks[s:s + 64]
        x, y = b[:, :-1], b[:, 1:]
        lg = model.forward(x).data.reshape(x.shape[0], x.shape[1], -1)
        lg = lg - lg.max(axis=-1, keepdims=True)
        pm = np.exp(lg)
        pm /= pm.sum(axis=-1, keepdims=True)
        for r in range(x.shape[0]):
            hist = [int(v) for v in x[r]]
            for j in range(x.shape[1]):
                pn = ng.dist(hist[:j + 1][-ORDER:])
                p = a * pm[r, j] + (1 - a) * pn
                total += -math.log(max(p[int(y[r, j])], 1e-12))
                n += 1
    return total / n / LN2


def experiment(args):
    text = load_corpus()
    vocab = Vocab(text)
    ids = np.array(vocab.encode(text), dtype=np.int64)
    n = len(ids)
    cut_tr, cut90 = int(n * args.train_end), int(n * 0.9)
    train_ids, test_ids = ids[:cut_tr], ids[cut90:]
    # train_end < 0.9: ชุดตรวจอยู่ระหว่าง cut_tr กับ cut90 ใช้เลือกจุดเทรน
    # train_end = 0.9: ไม่มีชุดตรวจ รันจำนวนขั้นที่กำหนดแล้วรายงานชุดทดสอบครั้งเดียว
    val_ids = ids[cut_tr:cut90] if args.train_end < 0.9 else None
    cfg = Config(args.d, args.layers, args.heads, args.ff, args.ctx)
    val_chunks = chunks(val_ids, cfg.ctx + 1) if val_ids is not None else None
    test_chunks = chunks(test_ids, cfg.ctx + 1)
    print('corpus %d chars, vocab %d | train %d, val %s, test %d' % (
        n, len(vocab), len(train_ids), len(val_ids) if val_ids is not None else 'ไม่มี', len(test_ids)))
    model = Model(len(vocab), cfg, seed=args.seed)
    print('config %s, params %d (สูตร %d)' % (cfg.as_dict(), model.n_params(), expected_params(len(vocab), cfg)))
    if val_chunks is not None:
        print('untrained val %.3f bits/char' % eval_bits(model, val_chunks))
    os.makedirs(OUT, exist_ok=True)
    tag = 'd%d_l%d_h%d_f%d_c%d_tr%d' % (cfg.d, cfg.layers, cfg.heads, cfg.ff, cfg.ctx, round(args.train_end * 100))
    if args.seed:
        tag += '_s%d' % args.seed
    model, history, best_step = train(
        model, train_ids, args.steps, batch=args.batch, lr=args.lr, wd=args.wd, seed=args.seed,
        val_chunks=val_chunks, eval_every=args.eval_every, patience=args.patience,
        ckpt_path=os.path.join(OUT, 'ckpt_%s.npz' % tag), ckpt_every=args.ckpt_every)
    val_best = eval_bits(model, val_chunks) if val_chunks is not None else None
    test_bits = eval_bits(model, test_chunks)
    ng = WittenBell(ORDER, len(vocab)).fit(train_ids)
    mix_test = mix_bits(model, ng, test_chunks)
    result = {'config': cfg.as_dict(), 'params': model.n_params(), 'steps_run': history[-1]['step'] if history else args.steps,
              'best_step': best_step, 'val_bits_best': round(val_best, 4) if val_best is not None else None,
              'history': history, 'test_bits': round(test_bits, 4), 'test_mix_bits': round(mix_test, 4),
              'mix_a': MIX_A, 'train_chars': int(len(train_ids)), 'train_end': args.train_end,
              'note': 'เทรนบน %d%% แรก' % round(args.train_end * 100)}
    os.makedirs(OUT, exist_ok=True)
    tag = 'd%d_l%d_h%d_f%d_c%d_tr%d' % (cfg.d, cfg.layers, cfg.heads, cfg.ff, cfg.ctx, round(args.train_end * 100))
    if args.seed:
        tag += '_s%d' % args.seed
    np.savez(os.path.join(OUT, 'bigtf_%s.npz' % tag), **{k: t.data for k, t in model.p.items()})
    with open(os.path.join(OUT, 'bigtf_%s.json' % tag), 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('RESULT test %.4f bits/char | mix(a=%.1f) %.4f | val best %s at step %s' % (
        test_bits, MIX_A, mix_test, ('%.4f' % val_best) if val_best is not None else '-', best_step))
    return 0


def load_npz(model, path):
    z = np.load(path)
    for k in model.p:
        model.p[k] = A.T(z[k].astype(np.float64))
    return model


def compare(args):
    """วัดโมเดลเดิม (transformer.py) และโมเดลใหญ่บนชิ้นทดสอบชุดเดียวกันทุกไบต์ (ตัดชิ้นยาว 49 ตัวอักษร)
    ใช้ n-gram ที่เทรนบน 90% แรก (ค่าเดียวกับ transformer.py) เพื่อให้ส่วนผสมเทียบกันได้"""
    import transformer as base_mod
    with open(args.json, encoding='utf-8') as f:
        meta = json.load(f)
    text = load_corpus()
    vocab = Vocab(text)
    ids = np.array(vocab.encode(text), dtype=np.int64)
    cut90 = int(len(ids) * 0.9)
    test49 = chunks(ids[cut90:], base_mod.CTX + 1)
    base = load_npz(base_mod.Model(len(vocab), seed=0), base_mod.OUT_FLOAT)
    big = load_npz(Model(len(vocab), Config(**meta['config']), seed=0), args.npz)
    ng = WittenBell(ORDER, len(vocab)).fit(ids[:cut90])
    rows = {}
    for name, m in [('transformer_เดิม', base), ('transformer_ใหญ่', big)]:
        rows[name] = {'params': sum(t.data.size for t in m.p.values()), 'test_bits': round(eval_bits(m, test49), 4),
                      'test_mix_bits': round(mix_bits(m, ng, test49), 4)}
        print('%s: params %d | test %.4f bits/char | mix(a=%.1f) %.4f' % (
            name, rows[name]['params'], rows[name]['test_bits'], MIX_A, rows[name]['test_mix_bits']))
    print('chunks %d x %d chars' % (len(test49), test49.shape[1]))
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description='Transformer ขนาดใหญ่ที่เขียนเอง (numpy)')
    sub = p.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('compare')
    c.add_argument('--npz', required=True)
    c.add_argument('--json', required=True)
    e = sub.add_parser('experiment')
    e.add_argument('--d', type=int, default=96)
    e.add_argument('--layers', type=int, default=3)
    e.add_argument('--heads', type=int, default=4)
    e.add_argument('--ff', type=int, default=192)
    e.add_argument('--ctx', type=int, default=96)
    e.add_argument('--steps', type=int, default=4000)
    e.add_argument('--batch', type=int, default=32)
    e.add_argument('--lr', type=float, default=2e-3)
    e.add_argument('--wd', type=float, default=0.1)
    e.add_argument('--eval-every', type=int, default=500)
    e.add_argument('--patience', type=int, default=4)
    e.add_argument('--seed', type=int, default=0)
    e.add_argument('--train-end', type=float, default=0.8)
    e.add_argument('--ckpt-every', type=int, default=500)
    args = p.parse_args(argv)
    return {'experiment': experiment, 'compare': compare}[args.cmd](args)


if __name__ == '__main__':
    sys.exit(main())
