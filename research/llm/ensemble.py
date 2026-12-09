"""วัดว่าการผสมโมเดลสองตัว (โมเดลใหญ่ + โมเดลเดิม) ช่วยได้จริงไหม

วิธี: ความน่าจะเป็นของตัวอักษรถัดไปเป็นค่าเฉลี่ยถ่วงน้ำหนัก p = w*p_ใหญ่ + (1-w)*p_เดิม
- เลือก w จากชุดตรวจ (80%–90% ของคอร์ปัส) เท่านั้น
- วัดผลบนชุดทดสอบ (90%–100%) ครั้งเดียว หลังเลือก w แล้ว
- ทุกโมเดลใช้คอร์ปัสที่ตรึงไว้ คำศัพท์เดียวกัน และชิ้นความยาว 49 ตัวอักษรชุดเดียวกัน

หมายเหตุ: นี่เป็นการทดลองนอกแอป ยังไม่มีการรวมเข้าแอป
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bigtf  # noqa: E402
import transformer as base_mod  # noqa: E402
from bigtf import Model, Config, chunks, load_npz  # noqa: E402
from charlm import load_corpus, Vocab, LN2  # noqa: E402

OUT = os.environ.get('NINO_RESEARCH_OUT') or os.path.join(
    os.path.expanduser('~'), '.cache', 'nino-research', 'llm')
BIG_NPZ = os.environ.get('NINO_ENS_BIG_NPZ') or os.path.join(
    os.path.expanduser('~'), '.cache', 'nino-research', 'llm_matched', 'es_s0',
    'bigtf_d96_l3_h4_f192_c96_tr80.npz')
BIG_JSON = BIG_NPZ[:-4] + '.json'
WEIGHTS = [round(i / 10, 1) for i in range(11)]


def token_logprobs(model, chunk_arr, vocab_size, batch=64):
    """log p ของตัวอักษรเป้าหมายทุกตำแหน่ง รวมเป็นอาร์เรย์เดียว"""
    out = []
    for s in range(0, len(chunk_arr), batch):
        b = chunk_arr[s:s + batch]
        x, y = b[:, :-1], b[:, 1:]
        logits = model.forward(x).data.reshape(-1, vocab_size).astype(np.float64)
        logits = logits - logits.max(axis=1, keepdims=True)
        lp = logits - np.log(np.exp(logits).sum(axis=1, keepdims=True))
        tgt = y.reshape(-1)
        out.append(lp[np.arange(len(tgt)), tgt])
    return np.concatenate(out)


def mixed_bits(lp_big, lp_base, w):
    """bits/char ของ p = w*p_ใหญ่ + (1-w)*p_เดิม คำนวณในโดเมน log เพื่อความเสถียร"""
    if w <= 0.0:
        mixed = lp_base
    elif w >= 1.0:
        mixed = lp_big
    else:
        mixed = np.logaddexp(np.log(w) + lp_big, np.log(1.0 - w) + lp_base)
    return float(-mixed.mean() / LN2)


def run(out_dir=OUT):
    with open(BIG_JSON, encoding='utf-8') as f:
        meta = json.load(f)
    text = load_corpus()
    vocab = Vocab(text)
    V = len(vocab)
    ids = np.array(vocab.encode(text), dtype=np.int64)
    n = len(ids)
    cut80, cut90 = int(n * 0.8), int(n * 0.9)
    val49 = chunks(ids[cut80:cut90], base_mod.CTX + 1)
    test49 = chunks(ids[cut90:], base_mod.CTX + 1)

    base = load_npz(base_mod.Model(V, seed=0), base_mod.OUT_FLOAT)
    big = load_npz(Model(V, Config(**meta['config']), seed=0), BIG_NPZ)

    result = {'vocab': V, 'val_chunks': int(len(val49)), 'test_chunks': int(len(test49)),
              'big_npz': BIG_NPZ, 'base_npz': base_mod.OUT_FLOAT}
    lp = {}
    for name, split in [('val', val49), ('test', test49)]:
        lp[name] = {'big': token_logprobs(big, split, V), 'base': token_logprobs(base, split, V)}

    val_curve = {w: mixed_bits(lp['val']['big'], lp['val']['base'], w) for w in WEIGHTS}
    best_w = min(WEIGHTS, key=lambda w: val_curve[w])
    test_curve = {w: mixed_bits(lp['test']['big'], lp['test']['base'], w) for w in WEIGHTS}
    result['val_bits_by_w'] = {str(w): round(val_curve[w], 4) for w in WEIGHTS}
    result['test_bits_by_w'] = {str(w): round(test_curve[w], 4) for w in WEIGHTS}
    result['chosen_w_on_val'] = best_w
    result['test_at_chosen_w'] = round(test_curve[best_w], 4)
    result['test_base_alone'] = round(test_curve[0.0], 4)
    result['test_big_alone'] = round(test_curve[1.0], 4)
    result['test_half'] = round(test_curve[0.5], 4)

    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, 'ensemble_result.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print('เลือกน้ำหนัก (จากชุดตรวจ) w = %.1f' % best_w)
    print('ทดสอบ: โมเดลเดิมอย่างเดียว %.4f | โมเดลใหญ่อย่างเดียว %.4f | ผสม w=0.5 %.4f | ผสมที่ w=%.1f %.4f' % (
        result['test_base_alone'], result['test_big_alone'], result['test_half'], best_w, result['test_at_chosen_w']))
    print('ผลบันทึกที่ %s' % path)
    return result


if __name__ == '__main__':
    run()
