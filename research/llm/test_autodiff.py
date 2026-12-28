#!/usr/bin/env python3
"""เทสต์อนุพันธ์อัตโนมัติ: ทุก op เทียบกับ finite difference กลาง (ไม่ใช้เครือข่าย)"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import autodiff as A  # noqa: E402

RNG = np.random.default_rng(0)
EPS = 1e-6
TOL = 1e-5


def numgrad(f, x):
    g = np.zeros_like(x)
    it = np.nditer(x, flags=['multi_index'])
    while not it.finished:
        i = it.multi_index
        old = x[i]
        x[i] = old + EPS
        fp = f()
        x[i] = old - EPS
        fm = f()
        x[i] = old
        g[i] = (fp - fm) / (2 * EPS)
        it.iternext()
    return g


def check(name, build, shapes):
    """build(*T) -> T ค่าสเกลาร์ ตรวจ grad ของทุกอินพุต"""
    arrs = [RNG.standard_normal(s) for s in shapes]
    ts = [A.T(a.copy()) for a in arrs]
    out = build(*ts)
    out.backward()

    def f():
        return float(build(*[A.T(a) for a in arrs]).data)
    worst = 0.0
    for a, t in zip(arrs, ts):
        num = numgrad(f, a)
        den = max(1.0, np.abs(num).max())
        worst = max(worst, np.abs(num - t.grad).max() / den)
    ok = worst < TOL
    print(('  ok   ' if ok else '  FAIL ') + '%s (ผิดพลาดสัมพัทธ์สูงสุด %.2e)' % (name, worst))
    return ok


CASES = [
    ('add กับ broadcast', lambda a, b: (a + b).sum(), [(3, 4), (4,)]),
    ('sub และ neg', lambda a, b: ((a - b) * (-a)).sum(), [(2, 3), (2, 3)]),
    ('mul กับ broadcast คอลัมน์', lambda a, b: (a * b).sum(), [(3, 4), (3, 1)]),
    ('div', lambda a, b: (a / (b * b + 1.0)).sum(), [(3, 3), (3, 3)]),
    ('pow', lambda a: ((a * a + 1.0) ** 1.5).sum(), [(4,)]),
    ('matmul 2 มิติ', lambda a, b: (a @ b).sum(), [(3, 4), (4, 5)]),
    ('matmul แบตช์', lambda a, b: ((a @ b) * (a @ b)).sum(), [(2, 3, 4), (4, 2)]),
    ('sum axis และ mean', lambda a: (a.sum(axis=1) * a.mean(axis=0).sum()).sum(), [(3, 4)]),
    ('reshape และ transpose', lambda a: (a.transpose(1, 0, 2).reshape(4, 6) * 2.0).sum(), [(2, 3, 4)]),
    ('exp และ log', lambda a: (((a * a) + 1.0).log() + a.exp()).sum(), [(3, 3)]),
    ('tanh', lambda a: a.tanh().sum(), [(5,)]),
    ('take (embedding) ซ้ำแถว', lambda t: (A.take(t, [0, 2, 2, 1]) * A.take(t, [2, 2, 0, 1])).sum(), [(3, 4)]),
    ('pick', lambda a: (A.pick(a, [0, 1, 2], [2, 0, 1]) * 3.0).sum(), [(3, 4)]),
    ('softmax', lambda a, b: (A.softmax(a * b) * a).sum(), [(3, 5), (3, 5)]),
    ('softmax มี mask', lambda a: (A.softmax(a, mask=np.tril(np.ones((4, 4), bool))) * a).sum(), [(4, 4)]),
    ('layernorm', lambda x, g, b: (A.layernorm(x, g, b) * x).sum(),
     [(3, 6), (6,), (6,)]),
    ('gelu', lambda a: A.gelu(a).sum(), [(6,)]),
    ('cross_entropy', lambda a: A.cross_entropy(a, [1, 0, 3]), [(3, 5)]),
]

def check_transformer():
    """กราฟทั้ง Transformer: เทียบ grad ของการสูญเสียกับ finite difference บนพารามิเตอร์สุ่ม"""
    import transformer as TR
    m = TR.Model(20, seed=3)
    idx = np.random.default_rng(5).integers(0, 20, size=(2, 9))
    loss = TR.loss_on(m, np.concatenate([idx, idx[:, :1]], axis=1))
    loss.backward()
    rng = np.random.default_rng(7)
    worst = 0.0
    names = list(m.p.keys())
    for _ in range(40):
        name = names[rng.integers(len(names))]
        t = m.p[name]
        i = tuple(rng.integers(0, s) for s in t.data.shape)
        old = t.data[i]
        batch = np.concatenate([idx, idx[:, :1]], axis=1)
        t.data[i] = old + EPS
        fp = float(TR.loss_on(m, batch).data)
        t.data[i] = old - EPS
        fm = float(TR.loss_on(m, batch).data)
        t.data[i] = old
        num = (fp - fm) / (2 * EPS)
        worst = max(worst, abs(num - t.grad[i]) / max(1e-3, abs(num)))
    ok = worst < 1e-4
    print(('  ok   ' if ok else '  FAIL ') + 'Transformer ทั้งกราฟ 40 ตัวอย่างพารามิเตอร์ (ผิดพลาดสัมพัทธ์สูงสุด %.2e)' % worst)
    return ok


if __name__ == '__main__':
    print('== NINO วิจัย: อนุพันธ์อัตโนมัติ เทียบ finite difference')
    results = [check(n, b, s) for n, b, s in CASES]
    results.append(check_transformer())
    print('')
    print('ผ่าน %d ไม่ผ่าน %d' % (sum(results), len(results) - sum(results)))
    sys.exit(0 if all(results) else 1)
