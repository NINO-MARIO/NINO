#!/usr/bin/env python3
# ตรวจการชนกันของไฟล์ใน PR; กลุ่ม path เป็นขอบเขตทางเทคนิค ไม่ใช่การแบ่ง task ระหว่าง AI
# ใช้: python3 -I tools/lane-check.py [เลข PR เพิ่มเติม ...]
# ทดสอบแบบไม่ใช้เครือข่าย: python3 -I tools/lane-check.py --self-test
import fnmatch, json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = json.load(open(os.path.join(ROOT, 'tools', 'lanes.json'), encoding='utf-8'))
LANES = CONFIG['lanes']
COLLABORATION = CONFIG.get('collaboration', {})
REPO = 'NINO-MARIO/NINO'


def lane_of(path):
    hits = []
    for name, lane in LANES.items():
        for pat in lane['paths']:
            base = pat[:-3] if pat.endswith('/**') else pat
            if fnmatch.fnmatch(path, pat) or path == base or path.startswith(base.rstrip('/') + '/'):
                hits.append(name)
                break
    return hits or ['ไม่อยู่ในกลุ่ม path']


def run(args):
    try:
        result = subprocess.run(args, cwd=ROOT, capture_output=True, text=True, check=False, timeout=30)
    except subprocess.TimeoutExpired:
        raise RuntimeError(args[0] + ' timed out after 30 seconds') from None
    except OSError:
        raise RuntimeError(args[0] + ' could not be started') from None
    if result.returncode != 0:
        # Do not echo stderr: command diagnostics can contain private environment details.
        raise RuntimeError(args[0] + ' failed (exit code ' + str(result.returncode) + ')')
    if not isinstance(result.stdout, str):
        raise RuntimeError(args[0] + ' returned invalid output')
    return result.stdout


def parse_pr_numbers(output):
    values = []
    for line in output.splitlines():
        value = line.strip()
        if not value:
            continue
        if not value.isdigit():
            raise RuntimeError('GitHub returned an invalid pull-request number')
        values.append(int(value))
    return values


def open_prs():
    out = run(['gh', 'api', f'repos/{REPO}/pulls?state=open&per_page=100', '--paginate', '--jq', '.[].number'])
    return parse_pr_numbers(out)


def pr_files(number):
    out = run(['gh', 'api', f'repos/{REPO}/pulls/{number}/files', '--paginate', '--jq', '.[].filename'])
    return [line for line in out.splitlines() if line]


def mine():
    run(['git', 'fetch', '-q', 'origin', 'main'])
    out = run(['git', 'diff', '--name-only', 'origin/main...HEAD'])
    return [line for line in out.splitlines() if line]


def self_test():
    from unittest.mock import patch

    assert COLLABORATION.get('mode') == 'same-task', 'same-task collaboration mode must be declared'
    assert set(COLLABORATION.get('participants', [])) == {'ChatGPT', 'Claude'}
    assert lane_of('js/ota.js') == ['app']
    assert lane_of('.github/workflows/android.yml') == ['ci']
    assert lane_of('house/test.js') == ['shared']
    assert parse_pr_numbers('12\n34\n') == [12, 34]
    try:
        parse_pr_numbers('12\nnot-a-number\n')
    except RuntimeError:
        pass
    else:
        raise AssertionError('malformed GitHub output must fail closed')

    failed = subprocess.CompletedProcess(['gh'], 17, stdout='', stderr='private diagnostic')
    with patch('subprocess.run', return_value=failed):
        try:
            run(['gh', 'api', 'example'])
        except RuntimeError as error:
            assert '17' in str(error)
            assert 'private diagnostic' not in str(error)
        else:
            raise AssertionError('non-zero command must fail closed')

    with patch('subprocess.run', side_effect=subprocess.TimeoutExpired(['gh'], 30)):
        try:
            run(['gh', 'api', 'example'])
        except RuntimeError as error:
            assert 'timed out' in str(error)
        else:
            raise AssertionError('timed-out command must fail closed')

    with patch('subprocess.run', side_effect=FileNotFoundError()):
        try:
            run(['gh', 'api', 'example'])
        except RuntimeError as error:
            assert 'could not be started' in str(error)
        else:
            raise AssertionError('missing command must fail closed')

    print('lane-check self-test: PASS (same-task mode, path groups, malformed output, command failure, and private diagnostic redaction)')
    return 0


def main():
    if '--self-test' in sys.argv[1:]:
        return self_test()
    try:
        mine_files = mine()
        prs = sorted(set(open_prs() + [int(a) for a in sys.argv[1:] if a.isdigit()]))
        print('โหมดร่วม: ' + str(COLLABORATION.get('mode', 'unspecified')))
        print('ขอบเขต app/ci/shared เป็นกลุ่ม path; ผู้เข้าร่วมทำ objective เดียวกันและจองไฟล์/ฟังก์ชันก่อนเขียน')
        print(f'ไฟล์ของงานนี้: {len(mine_files)} ไฟล์')
        for filename in mine_files:
            print(f'  {filename} -> {", ".join(lane_of(filename))}')
        clash = 0
        for number in prs:
            files = pr_files(number)
            overlap = sorted(set(files) & set(mine_files))
            lanes = sorted({lane for filename in files for lane in lane_of(filename)})
            flag = 'ชนกับงานนี้' if overlap else 'ไม่ชน'
            print(f'PR #{number}: {len(files)} ไฟล์ กลุ่ม={",".join(lanes)} -> {flag}')
            for filename in overlap:
                print(f'   ชนไฟล์: {filename}')
            clash += len(overlap)
        if clash:
            print('มีการชนกัน: หยุดและประกาศใน Issue #166 ก่อนแก้ต่อ')
            return 1
        print('ไม่มีการชนกับ PR ที่เปิดอยู่')
        return 0
    except RuntimeError as error:
        print('ตรวจไม่สำเร็จ: ' + str(error) + ' — ห้ามสรุปว่าไม่มีการชนกัน')
        return 2


if __name__ == '__main__':
    sys.exit(main())
