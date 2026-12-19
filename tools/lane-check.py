#!/usr/bin/env python3
# ตรวจว่า PR ที่เปิดอยู่แตะไฟล์ในเลนเดียวกับงานของเรา ก่อนเริ่มแก้ (อ่านอย่างเดียว)
# ใช้: python3 -I tools/lane-check.py [เลข PR เพิ่มเติม ...]
import fnmatch, json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANES = json.load(open(os.path.join(ROOT, 'tools', 'lanes.json'), encoding='utf-8'))['lanes']
REPO = 'NINO-MARIO/NINO'

def lane_of(path):
    hits = []
    for name, lane in LANES.items():
        for pat in lane['paths']:
            base = pat[:-3] if pat.endswith('/**') else pat
            if fnmatch.fnmatch(path, pat) or path == base or path.startswith(base.rstrip('/') + '/'):
                hits.append(name); break
    return hits or ['ไม่อยู่ในเลน']

def run(args):
    return subprocess.run(args, cwd=ROOT, capture_output=True, text=True, check=False).stdout

def open_prs():
    out = run(['gh', 'api', f'repos/{REPO}/pulls?state=open&per_page=50', '--jq', '.[].number'])
    return [int(x) for x in out.split() if x.strip().isdigit()]

def pr_files(n):
    return [x for x in run(['gh', 'api', f'repos/{REPO}/pulls/{n}/files', '--paginate', '--jq', '.[].filename']).split() if x]

def mine():
    run(['git', 'fetch', '-q', 'origin', 'main'])
    return [x for x in run(['git', 'diff', '--name-only', 'origin/main...HEAD']).split() if x]

def main():
    mine_files = mine()
    prs = sorted(set(open_prs() + [int(a) for a in sys.argv[1:] if a.isdigit()]))
    print(f'ไฟล์ของงานนี้: {len(mine_files)} ไฟล์')
    for f in mine_files:
        print(f'  {f} -> {", ".join(lane_of(f))}')
    clash = 0
    for n in prs:
        files = pr_files(n)
        overlap = sorted(set(files) & set(mine_files))
        lanes = sorted({l for f in files for l in lane_of(f)})
        flag = 'ชนกับงานนี้' if overlap else 'ไม่ชน'
        print(f'PR #{n}: {len(files)} ไฟล์ เลน={",".join(lanes)} -> {flag}')
        for f in overlap:
            print(f'   ชนไฟล์: {f}')
        clash += len(overlap)
    if clash:
        print('มีการชนกัน: หยุดและประกาศใน Issue #166 ก่อนแก้ต่อ')
        return 1
    print('ไม่มีการชนกับ PR ที่เปิดอยู่')
    return 0

if __name__ == '__main__':
    sys.exit(main())
