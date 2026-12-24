# NINO Runtime Sandbox และ Policy Engine (v1)

## เป้าหมาย

เพิ่มความสามารถรันคำสั่งทั่วไปโดยไม่ส่งคำสั่งของ Agent ไปทำงานบน host โดยตรง และไม่ลดความสามารถของ command execution ให้เหลือเพียง health-check เท่านั้น

โครงสร้าง v1 แยกเป็นสองส่วน:
- Policy Engine: ประเมิน capability/effect/scope และคืน allow, deny หรือ approval_required
- Sandbox Provider: รัน executable + argv หรือ shell script ที่ระบุชัดเจนภายใน container แบบ disposable

## ความสามารถที่เพิ่ม

- `runtime/security/policy-engine.js`: Capability Registry แบบ versioned, effect classification R0–R4, policy obligations และ trusted approval-verifier hook
- `runtime/security/sandbox-provider.js`: Docker execution adapter, structured argv, explicit guest-shell compatibility, task workspace mount, resource limits, bounded output, timeout และ cleanup
- `runtime/security/command-handler.js`: handler adapter from the persistent Runtime task contract into Policy Engine + Sandbox Provider, using trusted task identity and workspace resolution
- `runtime/security/security.test.js`: regression tests ซึ่งเรียกจาก `node house/test.js`

## ขอบเขตการทำงานของ Docker backend

Docker backend v1 เป็น portable local/host adapter ไม่ใช่ microVM:
- `--network=none` เป็นค่าเริ่มต้นและไม่มี network egress capability ใน backend นี้
- read-only container root filesystem; writable `/tmp` แบบ bounded tmpfs
- mount เฉพาะ task workspace ที่อยู่ใต้ `workspaceRoot` ซึ่ง host ตั้งค่าไว้
- ปฏิเสธ workspace symlink และ path ที่อยู่นอก workspace root
- non-root UID, drop Linux capabilities, `no-new-privileges`, คง Docker default seccomp profile
- จำกัด memory, CPU, process count, execution time และ output
- Docker CLI ถูกเรียกด้วย argv ผ่าน `spawn` และ `shell:false`; ไม่ประกอบคำสั่ง host shell
- ไม่ mount Docker socket, home directory, host root หรือ credentials
- image ต้องอยู่ใน allowlist และใช้ `--pull=never`; ผู้ดูแล host ต้องจัดเตรียม image ที่เชื่อถือได้ก่อนเริ่มงาน

คำสั่ง shell ยังคงใช้ได้เมื่อผู้เรียกส่ง `{ shell: "..." }` อย่างชัดเจน โดย shell จะทำงานภายใน container เท่านั้น ส่วนโหมดปกติใช้ `{ executable, argv }` และไม่แปล metacharacters ผ่าน host shell

## Risk / authorization model

| ระดับ | Effect | การจัดการ |
|---|---|---|
| R0 | read.inspect | อนุญาตตามขอบเขตอ่าน |
| R1 | workspace.write | จำกัดอยู่ใน task workspace และควร stage/preview ก่อนเผยแพร่ |
| R2 | sandbox.execute | อนุญาตเมื่ออยู่ใน sandbox, workspace task-scoped และ network deny-all |
| R3 | network.access / external.mutate | ต้องมี approval receipt ที่ host verifier ตรวจสอบได้ |
| R4 | host.privilege / destructive.delete | ต้องมี approval และ executor แยกเฉพาะ; Docker sandbox adapter นี้ไม่ให้ host privilege |

ฟิลด์ boolean จาก task เช่น `owner_approved: true` ไม่ใช่หลักฐานการอนุมัติ Policy Engine จะรับ R3/R4 ได้ต่อเมื่อ host ส่ง `verifyApproval(approval, request)` ที่ตรวจสอบ receipt ซึ่งผูกกับ task/scope จริงและคืนค่า true เท่านั้น

## การเชื่อมต่อ

เรียกใช้แบบ dependency injection:

```js
const { createPolicyEngine } = require('./policy-engine');
const { createDockerSandboxProvider } = require('./sandbox-provider');

const policy = createPolicyEngine({ verifyApproval: trustedHostApprovalVerifier });
const sandbox = createDockerSandboxProvider({
  workspaceRoot: '/var/lib/nino/workspaces',
  image: 'node:22-bookworm-slim',
  allowedImages: ['node:22-bookworm-slim'],
});

const decision = policy.evaluate({
  capability: 'runtime.command.execute',
  effect: 'sandbox.execute',
  scope: { execution_plane: 'sandbox', network_policy: 'deny-all', workspace: 'task-scoped' },
  context: { task_id: 'task-unique-id' },
});
if (decision.decision !== 'allow') throw new Error('policy did not allow execution');

const result = await sandbox.execute({
  command: { executable: 'node', argv: ['--version'] },
  workspacePath: '/var/lib/nino/workspaces/task-unique-id',
});
```

ตัวอย่างเป็น integration contract เท่านั้น; Runtime worker, Agent Core, Android UI และการจัดเตรียม Docker host ยังต้องเชื่อมต่อและทดสอบแยกก่อนเรียกว่าใช้งาน end-to-end ได้

## ข้อจำกัดที่ต้องรักษาให้ชัด

- Linux containers ใช้ kernel ร่วมกับ host; ไม่เทียบเท่า VM isolation สำหรับโค้ดที่ไม่เชื่อถือหรือ multi-tenant
- งาน untrusted/high-risk ควรใช้ microVM backend ผ่าน interface เดียวกันเมื่อมี host ที่รองรับ
- ไม่มีการเปิด network แบบ allowlist ใน Docker v1; อย่าเปลี่ยนเป็น bridge/network ปกติโดยไม่มี egress enforcement
- การหยุด Docker client ไม่ได้พิสูจน์ว่า process/container หยุดแล้วเสมอ; adapter จึงพยายามลบ container ด้วยชื่อเฉพาะ แต่ host ต้องตรวจ cleanup evidence
- ไม่ติดตั้ง Docker daemon หรือสร้าง cloud service ให้โดยอัตโนมัติ เพราะสิ่งเหล่านั้นเป็นการเปลี่ยนแปลง host/infrastructure นอก Git repository
- ยังไม่ใช่ 24/7 deployment และยังไม่เชื่อมกับ PR #415 Runtime worker ในรุ่นนี้

## Verification

`node house/test.js` รัน security contract tests เพิ่มเติม ได้แก่ policy mismatch, approval forgery, command argument shape, guest shell, workspace containment/symlink rejection, Docker isolation flags, image allowlist และ resource bounds
