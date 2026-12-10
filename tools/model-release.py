"""ดาวน์โหลดโมเดลจาก Hugging Face ที่ revision ที่ปักไว้ ตรวจขนาดและ sha256 แล้วปล่อยเป็น GitHub Release asset
   ใช้โดย .github/workflows/model-release.yml เท่านั้น ไม่รันบนเครื่องผู้ใช้
   usage: python3 tools/model-release.py <id> [--dry-run]"""
import hashlib, json, os, subprocess, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
HF = 'https://huggingface.co'

def load(model_id):
    rows = json.load(open(os.path.join(ROOT, 'tools', 'model-release.json'), encoding='utf-8'))['models']
    hit = [m for m in rows if m['id'] == model_id]
    if len(hit) != 1:
        sys.exit('ไม่พบ id หรือซ้ำ: ' + model_id)
    return hit[0]

def find_source(m):
    # sakthai: ไม่ทราบชื่อไฟล์ใน repo จึงค้นจาก tree ที่ revision ที่ปักไว้ แล้วเลือกไฟล์ .gguf ที่ขนาดตรง
    if m['source_file']:
        return m['source_file']
    url = f"{HF}/api/models/{m['repo']}/tree/{m['revision']}?recursive=true"
    with urllib.request.urlopen(url, timeout=60) as r:
        tree = json.load(r)
    cands = [t['path'] for t in tree if t.get('type') == 'file' and t['path'].endswith('.gguf') and t.get('size') == m['bytes']]
    if len(cands) != 1:
        sys.exit(f'หาไฟล์ .gguf ขนาด {m["bytes"]} ไม่ได้ชัดเจน (พบ {len(cands)})')
    return cands[0]

def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()

def main():
    model_id = sys.argv[1]
    dry = '--dry-run' in sys.argv
    m = load(model_id)
    src = find_source(m)
    url = f"{HF}/{m['repo']}/resolve/{m['revision']}/{src}"
    out = os.path.join(os.environ.get('RUNNER_TEMP', '/tmp'), m['file'])
    print('ดาวน์โหลด', url)
    if dry:
        print('dry-run: ไม่ดาวน์โหลด ไม่ปล่อย release')
        return
    urllib.request.urlretrieve(url, out)
    size = os.path.getsize(out)
    if size != m['bytes']:
        sys.exit(f'ขนาดไม่ตรง: {size} != {m["bytes"]}')
    digest = sha256_of(out)
    if digest != m['sha256']:
        sys.exit(f'sha256 ไม่ตรง: {digest}')
    print('ตรวจแล้ว: ขนาดและ sha256 ตรงกับที่ปักไว้')
    notes = f"โมเดล {m['id']} จาก {m['repo']} @ {m['revision']} · ใบอนุญาต {m['license']} · sha256 {m['sha256']}"
    exists = subprocess.run(['gh', 'release', 'view', m['tag']], capture_output=True).returncode == 0
    if exists:
        subprocess.run(['gh', 'release', 'upload', m['tag'], out + '#' + m['file'], '--clobber'], check=True)
    else:
        subprocess.run(['gh', 'release', 'create', m['tag'], out + '#' + m['file'], '--title', m['tag'], '--notes', notes], check=True)
    print('ปล่อยแล้ว:', m['tag'])

if __name__ == '__main__':
    main()
