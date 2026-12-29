#!/usr/bin/env python3
"""เทสต์ของ Transformer ขนาดใหญ่ (bigtf.py): gradient check, ความเป็น causal, จำนวนพารามิเตอร์,
การเรียนรู้จริง, การตัดการไล่ระดับ, และการปฏิเสธค่าที่ไม่ลงตัว
รัน: python3 -I -B research/llm/test_bigtf.py
"""
import os
import sys
import tempfile
import unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import autodiff as A  # noqa: E402
import bigtf  # noqa: E402

passed = 0


def check(name, cond, detail=''):
    global passed
    if not cond:
        print('FAIL ' + name + ' ' + detail)
        sys.exit(1)
    passed += 1
    print('ok   ' + name)


def tiny(seed=1):
    cfg = bigtf.Config(d=8, layers=2, heads=2, ff=16, ctx=6)
    return bigtf.Model(V=10, cfg=cfg, seed=seed), cfg


def gradient_check():
    """เทียบ grad จาก backward กับ finite difference บนพารามิเตอร์ที่ครอบคลุมทุกชนิด"""
    rng = np.random.default_rng(5)
    m, cfg = tiny()
    batch = rng.integers(0, 10, size=(3, cfg.ctx + 1))
    loss = bigtf.loss_on(m, batch)
    loss.backward()
    eps = 1e-5
    worst = 0.0
    for name in ['E', 'P', 'gf', 'l0_Wo', 'l0_g1', 'l1_W1', 'l1_b1', 'l1_W2', 'l0_Wq']:
        t = m.p[name]
        flat = t.data.reshape(-1)
        g = t.grad.reshape(-1)
        for i in np.linspace(0, flat.size - 1, 3).astype(int):
            orig = flat[i]
            flat[i] = orig + eps
            up = float(bigtf.loss_on(m, batch).data)
            flat[i] = orig - eps
            dn = float(bigtf.loss_on(m, batch).data)
            flat[i] = orig
            num = (up - dn) / (2 * eps)
            denom = max(1e-8, abs(num), abs(g[i]))
            worst = max(worst, abs(num - g[i]) / denom)
    check('gradient check ทุกชนิดพารามิเตอร์ ผลต่างสัมพัทธ์ < 1e-4', worst < 1e-4, 'worst=%.3e' % worst)


def causal():
    """logits ของตำแหน่ง j ต้องไม่เปลี่ยนเมื่อแก้โทเค็นหลัง j"""
    m, cfg = tiny(seed=2)
    x = np.array([[1, 4, 2, 7, 3, 9]])
    x2 = x.copy()
    x2[0, 4:] = [0, 5]
    a = m.forward(x).data.reshape(1, 6, -1)
    b = m.forward(x2).data.reshape(1, 6, -1)
    check('causal: ตำแหน่ง 0..3 ไม่เห็นอนาคต', np.allclose(a[0, :4], b[0, :4], atol=1e-12))
    check('causal: ตำแหน่งที่แก้แล้วเปลี่ยนจริง', not np.allclose(a[0, 4:], b[0, 4:]))


def param_count():
    for V, cfg in [(10, bigtf.Config(d=8, layers=2, heads=2, ff=16, ctx=6)),
                   (186, bigtf.Config(d=48, layers=2, heads=3, ff=96, ctx=48)),
                   (186, bigtf.Config(d=96, layers=3, heads=4, ff=192, ctx=96))]:
        m = bigtf.Model(V, cfg, seed=0)
        check('จำนวนพารามิเตอร์ตรงกับสูตร d=%d L=%d' % (cfg.d, cfg.layers),
              m.n_params() == bigtf.expected_params(V, cfg),
              '%d != %d' % (m.n_params(), bigtf.expected_params(V, cfg)))
    check('ขนาด 48/2/3/96/48 ได้ 48,864 พารามิเตอร์ เท่ากับโมเดลเดิม',
          bigtf.expected_params(186, bigtf.Config(48, 2, 3, 96, 48)) == 48864)


def rejects_bad_config():
    try:
        bigtf.Config(d=10, heads=3)
    except ValueError:
        check('ปฏิเสธ D ที่หารด้วยจำนวนหัวไม่ลงตัว', True)
        return
    check('ปฏิเสธ D ที่หารด้วยจำนวนหัวไม่ลงตัว', False, 'ไม่เกิดข้อผิดพลาด')


def learns():
    """เทรนบนลำดับสุ่มสั้น ๆ แล้ว loss ต้องลดลงอย่างน้อย 40%"""
    rng = np.random.default_rng(7)
    m, cfg = tiny(seed=3)
    ids = rng.integers(0, 10, size=120).astype(np.int64)
    chunk = bigtf.chunks(ids, cfg.ctx + 1)
    before = bigtf.eval_bits(m, chunk)
    # 600 ขั้น: ช่วงอุ่นเครื่อง 100 ขั้นกินงบไปส่วนหนึ่ง (150 ขั้นลดได้เพียง 14% จึงไม่พอสำหรับเกณฑ์นี้)
    bigtf.train(m, ids, steps=600, batch=8, lr=1e-2, wd=0.0, seed=0, log=lambda s: None)
    after = bigtf.eval_bits(m, chunk)
    check('เรียนรู้: bits/char ลดลงอย่างน้อย 40%', after < 0.6 * before, '%.3f -> %.3f' % (before, after))


def clipping_and_snapshot():
    m, cfg = tiny(seed=4)
    rng = np.random.default_rng(9)
    batch = rng.integers(0, 10, size=(2, cfg.ctx + 1))
    bigtf.loss_on(m, batch).backward()
    opt = bigtf.AdamW(m, lr=1e-3, wd=0.1)
    norm = opt.step()
    check('AdamW คืนขนาดการไล่ระดับที่จำกัดและเป็นบวก', norm > 0 and np.isfinite(norm))
    snap = m.snapshot()
    m.p['E'] = A.T(np.zeros_like(m.p['E'].data))
    m.restore(snap)
    check('snapshot และ restore คืนค่าเดิมทุกพารามิเตอร์',
          all(np.array_equal(m.p[k].data, snap[k]) for k in snap))


def resume_matches():
    """หยุดกลางทาง (จำลองการปิดโปรเซสหลังจุดตรวจขั้น 30) แล้วเทรนต่อจากจุดตรวจ ต้องได้พารามิเตอร์เท่ากับเทรนรวดเดียว"""
    ids = np.random.default_rng(7).integers(0, 10, size=120).astype(np.int64)
    kw = dict(batch=8, lr=1e-2, wd=0.0, seed=0, eval_every=30)
    straight, _ = tiny(seed=3)
    bigtf.train(straight, ids, steps=60, log=lambda s: None, **kw)
    path = os.path.join(tempfile.mkdtemp(), 'ckpt.npz')

    class Crash(Exception):
        pass

    def crash_at_30(msg):
        if msg.startswith('step 30/'):
            raise Crash()
    first, _ = tiny(seed=3)
    try:
        bigtf.train(first, ids, steps=60, log=crash_at_30, ckpt_path=path, ckpt_every=30, **kw)
        crashed = False
    except Crash:
        crashed = True
    check('จำลองการหยุดกลางทางหลังจุดตรวจ', crashed and os.path.exists(path))
    resumed, _ = tiny(seed=3)
    bigtf.train(resumed, ids, steps=60, log=lambda s: None, ckpt_path=path, ckpt_every=30, **kw)
    worst = max(float(np.abs(straight.p[n].data - resumed.p[n].data).max()) for n in straight.p)
    check('เทรนต่อจากจุดตรวจให้พารามิเตอร์เท่ากับเทรนรวดเดียว (ต่างสูงสุด < 1e-12)', worst < 1e-12, 'worst=%.3e' % worst)


def frozen_corpus_used():
    """ถ้ามีสแนปช็อต ต้องใช้สแนปช็อตนั้น ไม่ใช่ไฟล์ในรีโปที่อาจถูกแก้ไขภายหลัง"""
    import charlm
    d = tempfile.mkdtemp()
    path = os.path.join(d, 'frozen.txt')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('ทดสอบสแนปช็อต\n')
    old = os.environ.get('NINO_CORPUS_FROZEN')
    os.environ['NINO_CORPUS_FROZEN'] = path
    try:
        check('ใช้สแนปช็อตคอร์ปัสที่ตรึงไว้เมื่อมีไฟล์', charlm.load_corpus() == 'ทดสอบสแนปช็อต\n')
    finally:
        if old is None:
            del os.environ['NINO_CORPUS_FROZEN']
        else:
            os.environ['NINO_CORPUS_FROZEN'] = old


def main():
    gradient_check()
    frozen_corpus_used()
    causal()
    param_count()
    rejects_bad_config()
    learns()
    resume_matches()
    clipping_and_snapshot()
    print('PASS %d checks' % passed)
    import test_workspace
    suite = unittest.defaultTestLoader.loadTestsFromModule(test_workspace)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    return 0 if result.wasSuccessful() else 1


if __name__ == '__main__':
    sys.exit(main())
