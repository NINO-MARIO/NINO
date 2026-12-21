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

REQUIRED_PARTICIPANTS = {'ChatGPT', 'Claude', 'Terminal Agent', 'PR #205-native systems'}
REQUIRED_TASK_FIELDS = {'task_id', 'objective', 'acceptance_criteria', 'base_sha', 'target_branch'}


def validate_collaboration_contract(config):
    errors = []
    collaboration = config.get('collaboration', {}) if isinstance(config, dict) else {}
    if not isinstance(collaboration, dict):
        errors.append('collaboration contract must be an object')
        collaboration = {}
    if collaboration.get('mode') != 'same-task':
        errors.append('collaboration mode must remain same-task')
    participants = collaboration.get('participants', [])
    if not isinstance(participants, list) or not all(isinstance(peer, str) for peer in participants):
        errors.append('participants must be a list of peer identifiers')
    else:
        missing = sorted(REQUIRED_PARTICIPANTS - set(participants))
        if missing:
            errors.append('first-class peers missing: ' + ', '.join(missing))
    participant_policy = collaboration.get('participant_policy', '')
    if not isinstance(participant_policy, str) or 'ระดับเดียวกัน' not in participant_policy or 'ห้ามอนุมานสิทธิ์' not in participant_policy:
        errors.append('participant policy must preserve peer parity and reject login-based authority inference')
    task_contract = collaboration.get('task_contract', [])
    if not isinstance(task_contract, list) or not all(isinstance(field, str) for field in task_contract) or not REQUIRED_TASK_FIELDS.issubset(set(task_contract)):
        errors.append('task contract is missing required shared-task fields')
    objective = collaboration.get('objective_policy', '')
    if not isinstance(objective, str) or 'objective เดียวกัน' not in objective or 'ห้ามแยก' not in objective:
        errors.append('objective policy must forbid splitting the shared objective')
    parallel = collaboration.get('parallel_policy', '')
    if not isinstance(parallel, str) or 'งานเดียวกัน' not in parallel or 'ตรวจทาน' not in parallel:
        errors.append('parallel policy must require shared-task cross-review')
    write = collaboration.get('write_policy', '')
    if not isinstance(write, str) or 'จองระดับไฟล์หรือฟังก์ชัน' not in write or 'หนึ่งผู้เขียน' not in write:
        errors.append('write policy must reserve only overlapping write scopes')
    verification = collaboration.get('verification_policy', '')
    if not isinstance(verification, str) or 'exact same head SHA' not in verification:
        errors.append('verification policy must bind evidence to the exact same head SHA')
    transport = collaboration.get('shared_transport', '')
    if not isinstance(transport, str) or not all(state in transport for state in ('posted', 'fetched', 'injected', 'acknowledged', 'completed')):
        errors.append('shared transport must keep delivery lifecycle states distinct')
    path_groups = config.get('lanes', {}) if isinstance(config, dict) else {}
    if not isinstance(path_groups, dict) or not path_groups:
        errors.append('technical path groups must be declared')
    else:
        for name, group in path_groups.items():
            if not isinstance(group, dict):
                errors.append(name + ': path group must be an object')
                continue
            peers = group.get('collaborators', '')
            if not isinstance(peers, str) or not all(peer in peers for peer in REQUIRED_PARTICIPANTS):
                errors.append(name + ': all first-class peers must remain collaborators')
            if not isinstance(peers, str) or 'ไม่ใช่เจ้าของ task' not in peers:
                errors.append(name + ': path groups must not become task ownership')
            if not isinstance(group.get('paths'), list) or not group['paths']:
                errors.append(name + ': explicit technical path patterns are required')
    return errors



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

    assert not validate_collaboration_contract(CONFIG), 'shared-task contract and all first-class peers must remain intact'
    broken = json.loads(json.dumps(CONFIG))
    broken['collaboration']['participants'].remove('Terminal Agent')
    assert validate_collaboration_contract(broken), 'removing a native peer must fail closed'
    broken = json.loads(json.dumps(CONFIG))
    broken['collaboration']['objective_policy'] = 'split app-task and ci-task'
    assert validate_collaboration_contract(broken), 'splitting one objective into separate tasks must fail closed'
    broken = json.loads(json.dumps(CONFIG))
    del broken['lanes']['shared']['collaborators']
    assert validate_collaboration_contract(broken), 'removing equal peer standing from a path group must fail closed'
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

    print('lane-check self-test: PASS (peer parity, same-task contract, path groups, malformed output, command failure, and private diagnostic redaction)')
    return 0


def main():
    if '--self-test' in sys.argv[1:]:
        return self_test()
    contract_errors = validate_collaboration_contract(CONFIG)
    if contract_errors:
        for error in contract_errors:
            print('สัญญาการทำงานร่วมกันไม่ผ่าน: ' + error)
        return 2
    try:
        mine_files = mine()
        prs = sorted(set(open_prs() + [int(a) for a in sys.argv[1:] if a.isdigit()]))
        print('โหมดร่วม: ' + str(COLLABORATION.get('mode', 'unspecified')))
        print('ขอบเขต app/ci/shared เป็นกลุ่ม path เชิงเทคนิคเท่านั้น ไม่แบ่ง objective หรือเจ้าของ task; ผู้ร่วมงานทุกระบบทำเป้าหมายเดียวกัน')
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
