"""NINO research | อนุพันธ์อัตโนมัติแบบย้อนกลับ (reverse-mode) ขนาดจิ๋ว ใช้ numpy ล้วน

เป็นเครื่องมือของงานวิจัยโมเดลภาษา ไม่ได้อยู่ในแอป:
  - ทุกค่าเป็น T ที่เก็บ data และ grad และเชื่อมกับตัวตั้งต้น
  - backward() เดินกราฟจากผลลัพธ์กลับไปหาพารามิเตอร์แบบ topological sort
  - รองรับการกระจาย (broadcast) และคืนค่า grad ให้ขนาดเดิมเสมอ
  - ทุก op ตรวจด้วย finite difference ใน test_autodiff.py

ขอบเขต: op ที่ Transformer ต้องใช้เท่านั้น ไม่ใช่เฟรมเวิร์กทั่วไป
"""
import numpy as np


def _unbroadcast(g, shape):
    while g.ndim > len(shape):
        g = g.sum(axis=0)
    for i, s in enumerate(shape):
        if s == 1 and g.shape[i] != 1:
            g = g.sum(axis=i, keepdims=True)
    return g


class T:
    """ค่าหนึ่งตัวในกราฟการคำนวณ"""

    def __init__(self, data, parents=(), back=None):
        self.data = np.asarray(data, dtype=np.float64)
        self.grad = None
        self._prev = tuple(parents)
        self._back = back

    @property
    def shape(self):
        return self.data.shape

    def __add__(self, o):
        o = _as(o)
        return T(self.data + o.data, (self, o), lambda g: (_unbroadcast(g, self.shape), _unbroadcast(g, o.shape)))

    __radd__ = __add__

    def __neg__(self):
        return T(-self.data, (self,), lambda g: (-g,))

    def __sub__(self, o):
        return self + (-_as(o))

    def __rsub__(self, o):
        return _as(o) + (-self)

    def __mul__(self, o):
        o = _as(o)
        return T(self.data * o.data, (self, o),
                 lambda g: (_unbroadcast(g * o.data, self.shape), _unbroadcast(g * self.data, o.shape)))

    __rmul__ = __mul__

    def __truediv__(self, o):
        return self * _as(o) ** -1.0

    def __rtruediv__(self, o):
        return _as(o) * self ** -1.0

    def __pow__(self, p):
        assert not isinstance(p, T), 'ยกกำลังด้วยค่าคงที่เท่านั้น'
        out = self.data ** p
        return T(out, (self,), lambda g: (g * p * self.data ** (p - 1),))

    def __matmul__(self, o):
        o = _as(o)
        a, b = self.data, o.data

        def back(g):
            ga = g @ np.swapaxes(b, -1, -2)
            gb = np.swapaxes(a, -1, -2) @ g
            return (_unbroadcast(ga, self.shape), _unbroadcast(gb, o.shape))
        return T(a @ b, (self, o), back)

    def sum(self, axis=None, keepdims=False):
        out = self.data.sum(axis=axis, keepdims=keepdims)

        def back(g):
            if axis is None:
                return (np.broadcast_to(g, self.shape).copy(),)
            if not keepdims:
                g = np.expand_dims(g, axis)
            return (np.broadcast_to(g, self.shape).copy(),)
        return T(out, (self,), back)

    def mean(self, axis=None, keepdims=False):
        n = self.data.size if axis is None else self.data.shape[axis]
        return self.sum(axis=axis, keepdims=keepdims) * (1.0 / n)

    def reshape(self, *shape):
        return T(self.data.reshape(*shape), (self,), lambda g: (g.reshape(self.shape),))

    def transpose(self, *axes):
        inv = np.argsort(axes)
        return T(self.data.transpose(*axes), (self,), lambda g: (g.transpose(*inv),))

    def exp(self):
        out = np.exp(self.data)
        return T(out, (self,), lambda g: (g * out,))

    def log(self):
        return T(np.log(self.data), (self,), lambda g: (g / self.data,))

    def tanh(self):
        out = np.tanh(self.data)
        return T(out, (self,), lambda g: (g * (1.0 - out * out),))

    def backward(self):
        order, seen = [], set()

        def visit(v):
            if id(v) in seen:
                return
            seen.add(id(v))
            for p in v._prev:
                visit(p)
            order.append(v)
        visit(self)
        self.grad = np.ones_like(self.data)
        for v in reversed(order):
            if v._back is None or v.grad is None:
                continue
            grads = v._back(v.grad)
            for p, gp in zip(v._prev, grads):
                if gp is None:
                    continue
                p.grad = gp if p.grad is None else p.grad + gp


def _as(x):
    return x if isinstance(x, T) else T(x)


def const(x):
    return T(x)


def take(table, idx):
    """แถวของตาราง table ตามดัชนี idx (ใช้เป็น embedding)"""
    idx = np.asarray(idx)

    def back(g):
        gt = np.zeros_like(table.data)
        np.add.at(gt, idx, g)
        return (gt,)
    return T(table.data[idx], (table,), back)


def pick(a, rows, cols):
    """a[rows, cols] สำหรับดึงค่าเป้าหมายของ cross-entropy"""
    rows, cols = np.asarray(rows), np.asarray(cols)

    def back(g):
        ga = np.zeros_like(a.data)
        np.add.at(ga, (rows, cols), g)
        return (ga,)
    return T(a.data[rows, cols], (a,), back)


def max_const(a, axis):
    """ค่าสูงสุดแบบคงที่ (ไม่เก็บกราฟ) ใช้เลื่อนค่าเพื่อความเสถียรของ softmax"""
    return T(a.data.max(axis=axis, keepdims=True))


def softmax(a, axis=-1, mask=None):
    """softmax แบบเสถียร; mask (ค่า 0/1 เท่ากับรูปร่างของ a) ปิดตำแหน่งที่เป็น 0"""
    x = a if mask is None else a + T(np.where(mask, 0.0, -1e9))
    z = x - max_const(x, axis)
    e = z.exp()
    return e / e.sum(axis=axis, keepdims=True)


def layernorm(x, gamma, beta, eps=1e-5):
    m = x.mean(axis=-1, keepdims=True)
    xc = x - m
    v = (xc * xc).mean(axis=-1, keepdims=True)
    return xc * (v + eps) ** -0.5 * gamma + beta


def gelu(x):
    c = np.sqrt(2.0 / np.pi)
    return x * 0.5 * ((x + x * x * x * 0.044715) * c).tanh() + x * 0.5


def cross_entropy(logits, targets):
    """ค่าเฉลี่ยของ -log P(target) จากค่า logits (N, V)"""
    mx = max_const(logits, axis=-1)
    z = logits - mx
    lse = z.exp().sum(axis=-1, keepdims=True).log()
    logp = z - lse
    n = logits.shape[0]
    return -(pick(logp, np.arange(n), np.asarray(targets)).sum()) * (1.0 / n)
