# NINO Capability-Complete Runtime and Safety Architecture

Status: integration design candidate; implementation and runtime validation are separate gates.
Base: PR #418 head at branch creation.
Owner principle: retain useful capabilities, adapt them to the task, and make their execution safe through layered controls. Safety is an execution architecture, not a reason to discard capability.

## 1. Design rule

NINO should be capability-complete by composition. The system may plan, inspect, read and write project files, run approved tools and commands, test, build, package, observe services, and operate connected integrations when the relevant capability is installed and authorized.

Do not silently pretend a capability exists: every capability has a declared provider, schema, permission scope, execution environment, limits, evidence output, and availability state. Missing providers produce a clear unavailable result and a useful alternative.

Do not equate "arbitrary command support" with "unrestricted host access". Preserve a general command-execution interface while executing it inside an isolated, disposable or explicitly managed sandbox with policy-controlled mounts, network, credentials, resource budgets, and audit records.

## 2. Capability layers

1. Intent and Planner: translate user intent into a bounded task graph; preserve task context and dependencies.
2. Brain Router: select deterministic specialists, MiM retrieval, local LLM, remote model (only with explicit online consent), and tool agents by task fit.
3. Capability Registry: discover tools from versioned manifests; validate schemas and provider health; expose capability metadata and risk class.
4. Policy Decision Point: evaluate actor, task, resource, data classification, environment, requested effects, and approval state.
5. Execution Plane: choose Android-local, isolated command sandbox, trusted runtime worker, or external provider. Keep execution separate from planning.
6. Workspace and Atomic: stage file/data changes, preview diffs, commit with revision checks and idempotency receipts, or abort.
7. Evidence and Validator: record command identity, inputs (redacted), environment image, exit status, test results, changed paths, hashes, and independent verification.
8. Continuity and Recovery: durable task journal, leases/fencing, retry policy, checkpoints, cancellation, restart recovery, and handoff state.
9. User Surface: stream progress/events, show approvals and diffs, and distinguish planned, running, completed, failed, skipped, and unverified work.

## 3. Command execution: preserve power, isolate impact

The command capability is a first-class provider, not a permanently disabled feature. It should support structured command requests with executable, argument array, working directory, environment references, timeout, resource budget, requested mounts, network profile, and output limits. Never build a shell command by concatenating untrusted task text. Shell mode, when needed for compatibility, is an explicit execution mode inside the sandbox and must preserve argument boundaries and record the exact script.

Execution profiles:
- Read-only inspection: repository or workspace read mounts; no writes or network unless separately granted.
- Workspace mutation: write only to a task-scoped workspace; produce a diff/artifact; commit through Workspace/Atomic after validation.
- Build/test: isolated environment with declared dependencies, bounded CPU/memory/disk/time, and controlled package/network access.
- Network task: explicit destination policy, DNS/egress restrictions, bounded transfer, and no ambient credentials.
- Privileged host operation: separate provider and explicit owner approval; never inherit privilege from a normal command task.

Default-deny applies to unrequested effects and ambient authority, not to the existence of command capability. A request can obtain broader scope through policy evaluation and required approval. The policy should explain the missing authorization and offer an approval path rather than silently dropping the capability.

## 4. Safety controls

- Isolation: per-task sandbox/process/container boundary; non-root identity; read-only base image; task-scoped writable mounts; no host socket, host home, or broad filesystem mount by default.
- Least authority: short-lived scoped credentials injected only into the provider that needs them; secrets never enter task payloads, prompts, browser storage, command output, or ordinary logs.
- Network: no egress by default for local execution; explicit allowlisted destinations and protocols for tasks that need network access.
- Input handling: schema validation, path canonicalization, symlink and traversal checks, bounded payloads, safe argument arrays, and rejection of ambiguous execution modes.
- Resource limits: wall-clock timeout, CPU, memory, process count, file size, disk quota, output cap, queue depth, and retry ceiling.
- Human authorization: approvals based on effect and reversibility. Reading and isolated tests can be automatic; writing outside a task workspace, publishing, deploying, merging, deleting, changing permissions, spending money, or contacting third parties require a policy grant and owner approval when configured.
- Cancellation and cleanup: propagate AbortSignal, terminate process trees, revoke temporary credentials, discard ephemeral sandboxes, and persist a final evidence record.
- Supply chain: pinned or digest-identified execution images and dependencies; record provenance; scan artifacts where tools are available.
- Observability: append-only task events and redacted audit logs; do not log secrets or private MiM memory.

## 5. Risk and authorization model

Use capability/effect-based decisions rather than one broad "safe/unsafe" label:
- R0: local deterministic computation and read-only inspection.
- R1: bounded writes inside an isolated task workspace; diff and tests required.
- R2: network access, dependency installation, or interaction with external services; explicit scoped policy grant.
- R3: changes to shared branches, production deployment, permission changes, destructive operations, or irreversible external effects; explicit owner approval immediately before execution.
- R4: host/root privileges, access to unrelated user data, or cross-tenant actions; separate privileged provider, strong isolation, narrow purpose, and explicit approval. If no safe provider exists, report unavailable rather than simulate success.

Risk can be reduced by changing the execution environment, not by removing the user's intended outcome. The planner should decompose high-risk work into lower-risk inspect, stage, preview, validate, approve, and commit steps where feasible.

## 6. Runtime integration

The persistent runtime remains the durable scheduler and worker lifecycle: journal, lock, idempotent intake, leases, fencing, retries, timeouts, recovery, graceful shutdown, authenticated API, and metrics.

Extend it through registered providers:
- `runtime.command.execute` -> isolated command provider.
- `runtime.workspace.*` -> Workspace/Atomic adapter.
- `runtime.github.observe` and `runtime.github.change` -> distinct read/write GitHub providers with separate scopes.
- `runtime.build.*` -> pinned build/test environments.
- `runtime.http.*` -> policy-bound HTTP/network provider.
- `runtime.android.*` -> Android bridge/device provider with explicit device permissions.
- `runtime.model.*` -> local model and optional consent-gated remote model adapters.

Handlers are registered in trusted code and resolved by exact capability ID. Task text never selects a module path, imports code, constructs a handler, or evaluates source. Provider registration is not authorization: the policy engine still evaluates every invocation.

The current PR #415 worker registers health and read-only GitHub observation only. This is a safe initial provider set, not the final capability ceiling. Add command execution as a separate sandboxed provider with its own tests and threat model; do not weaken the durable journal, HTTP authentication, or existing observer.

## 7. Data and MiM boundaries

- MiM private knowledge remains user-owned and local by default.
- Agent Core receives only the context needed for a task.
- Workspace namespaces remain separate from legacy personal-memory storage.
- Runtime journal stores task metadata and bounded payload/result data; private memory and credentials are excluded unless a narrowly scoped provider explicitly requires a transient reference.
- Remote LLM/model use requires visible disclosure and opt-in. Never silently fall back online.
- Tool outputs are untrusted data, not instructions. They cannot override system policy, capability manifests, or owner authorization.

## 8. Brain and capability composition

Keep specialist ownership intact: Math Brain, YES/NO/UNKNOWN, Task Classifier, Keyboard Brain, Fly Brain, Language Brain, MiM Memory, Answer Validator, Streaming Output, and Model Room remain separate modules behind versioned interfaces.

The Router selects one or more specialists; the Validator checks evidence and output; the Agent Core plans tool work; Runtime executes approved tasks; Workspace/Atomic stages and commits local changes. No specialist gains command privileges merely by being selected.

## 9. Required verification gates

Before enabling a provider:
1. Unit tests for schema, permissions, limits, cancellation, errors, and redaction.
2. Adversarial tests for path traversal, symlinks, shell metacharacters, prompt/tool injection, malformed payloads, credential leakage, network escape, and resource exhaustion.
3. Integration tests through Agent Core -> Policy -> Runtime -> provider -> evidence -> validator.
4. Restart/recovery and idempotency tests for durable tasks.
5. Sandbox escape and isolation review appropriate to the chosen execution backend.
6. Android/device tests for any native bridge or local execution path.
7. Exact-head CI and a reviewed PR before enabling on main.

A passing unit test does not prove sandbox isolation, production readiness, or 24/7 hosting. Report each evidence tier separately.

## 10. Delivery sequence

A. Preserve and validate PR #418 Agent Core + Knowledge Adapter + Workspace + Atomic.
B. Rebase/reconcile Math Brain and YES/NO/UNKNOWN branches on the chosen integration base; retain their independent tests and avoid duplicate implementations.
C. Review and integrate the persistent Runtime core from PR #415.
D. Implement the capability registry and policy decision interface.
E. Add the general command provider using an isolated sandbox; start with read-only and workspace-write profiles, then add network/build profiles with their own approvals.
F. Connect Runtime to Workspace/Atomic and Agent Core; add event streaming and user-visible approval/diff surfaces.
G. Integrate remaining specialist brains through stable interfaces and verify end-to-end on Android.
H. Only then consider production deployment and any always-on host.

## 11. Reporting contract

Every task report distinguishes:
- capability available vs unavailable;
- planned vs actually executed;
- execution environment and permission scope;
- exact evidence and artifact identifiers;
- verified outcome vs unverified claim;
- approvals requested/granted;
- remaining risks and next safe action.

The governing principle is: retain the full useful capability set, adapt the execution path to the task, and contain risk at the boundary where effects occur.
