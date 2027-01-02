# สมุดจดของ reposcout-engine

## 2026-12-20 — เพิ่มสกิลและแผนเริ่มต้น
- เพิ่มคู่มือแผน shared RepoScout tooling ที่ `docs/REPOSCOUT_SHARED_TOOLING_PLAN.md`
- กำหนดชื่อภายใน NINO RepoScout และชื่อผู้ใช้ NINO Code Explorer / NINO Code Workshop
- ระบุให้ตรวจเส้นทาง dispatch ของ Terminal Agent และ reuse เครื่องมือจาก PR #168 ที่ merge แล้ว
- กำหนด read-only/write capability profiles และ acceptance tests
- สถานะ: เอกสารและสกิลเท่านั้น ยังไม่ได้ refactor runtime หรือยืนยันการทดสอบโค้ด

## 2026-12-20 — Phase A audit
- ตรวจ `js/term.js`: Terminal Agent ใช้ `window.ninoGH.run(name,args)` และมี read-only allowlist ของตัวเอง
- ตรวจ `github-agent.js`: มี tool registry ภายใน `T` และ export facade `window.ninoGH`; ไม่ควรสร้าง GitHub tool engine ซ้ำ
- ตรวจ tree: ยังไม่พบ module/UI ที่ระบุชัดว่าเป็น NINO Code Explorer จึงต้องค้น consumer/entry point เพิ่มก่อนเชื่อม
- ตรวจ browser integration tests: มี coverage เรื่อง GH read-only flow, continuation, branch cache invalidation, 404, credential redaction และ Native Vault
- พบข้อแตกต่าง: Terminal Agent ไม่ได้ allowlist `gh_diff` หรือ `gh_status`; คง behavior เดิมไว้
- Static Gate เคยล้มที่คำอธิบายสกิลว่าง, skill index เกิน 6200 chars และ file-role ของ Multi-Brain streaming protocol; แก้ metadata/คำอธิบายแล้ว
- เพิ่ม `docs/REPOSCOUT_AUDIT_2026-12-20.md` พร้อม tool-to-consumer matrix และข้อเสนอ reuse existing facade
- สถานะทดสอบ: ยังไม่มี workflow result บน exact latest PR head; ห้ามสรุปว่า CI ผ่าน

## 2026-12-20 — Phase A2 consumer discovery
- ค้น `app.js`, `index.html`, `chat.html`, `js/code-fast.js`, `js/orchestrator-tools.js`, `js/orchestrator-core.js`, `js/console-ui.js`, `js/agent-launch.js`, `js/term.js`
- พบ Code-mode Orchestrator เป็น consumer เพิ่ม: `orchestratorRun()` ใช้ `ninoGH.resetTurn/setActive/ensureTree/readText`; `dispatchGH()` ใช้ `readText/stageText/run`
  และมี adapter `gh_pull`, `gh_push`, `gh_mkdir`, `gh_commit`
- แยก Code-mode Orchestrator ออกจาก Code Explorer: ยังไม่พบ module/UI ที่ระบุว่าเป็น Code Explorer
- ข้อสรุปใหม่: มี Terminal Agent + Code-mode Orchestrator ใช้ facade ร่วมกันแล้ว; อย่าสร้าง registry/engine ซ้ำ
- Qwen delegation skill ระบุไม่ให้ delegate งาน architecture/security-sensitive; จึงใช้การตรวจแยกมุมมองและการทดสอบ integration แทนการส่งงานออกไป
- ในสภาพแวดล้อมนี้ไม่มี shell/Terminal Agent tool สำหรับสั่งรัน NINO ในเครื่องโดยตรง; ใช้ source audit และ GitHub Actions evidence เท่าที่มี และไม่อ้างว่าได้รัน Terminal
  Agent บนอุปกรณ์จริง

## 2026-12-20 — Unified tool orchestration and performance policy
- เพิ่มแนวทางให้ Chat, Shell/Terminal, RepoScout, Code-mode, Build/Test และ specialist brains ประสานและส่งต่องานกันได้ผ่าน orchestrator ร่วม โดยไม่สร้าง registry ซ้ำ
- อนุญาต parallel read-only inspection สำหรับงานอิสระ และกำหนดให้ใช้ผลการอ่านร่วมกันเพื่อลดการอ่านซ้ำ
- เพิ่ม resource policy: bounded concurrency, UI priority, backpressure, cancellation isolation, memory/output budgets และ background scheduling
- กำหนดให้ Shell เป็น tool ร่วม แต่ไม่ใช่ช่องทางหลบ permission; write/system actions ต้องผ่าน authorization
- เพิ่มข้อห้ามแก้ performance scripts แบบเดาสุ่ม: ต้องมี baseline, benchmark และ regression tests ก่อนปรับ
- ย้ำว่า native inference ยังคง single-flight จนกว่าจะมีผลทดสอบรองรับ concurrency เพิ่ม
- รูปแบบรายงานให้สรุปความคืบหน้าในแชทเดิม ไม่สร้างระบบรายงานแยกซ้ำซ้อน
- สถานะ: เพิ่มแนวทางใน skill เท่านั้น ยังไม่มี runtime scheduler หรือ performance code เปลี่ยน


## 2026-12-20 — CI recheck and index remediation
- PR #198 head `284de635c998975662098186a75b843504052686` มี workflow run `50561787776`: house ผ่าน แต่ Terminal Agent browser integration หยุดที่ Static Gate
- สาเหตุที่ยืนยันจาก log: skill index 6390 ตัวอักษร เกินเพดาน 6200; checks 1165 รายการ และมี generated-file drift warnings ของ NOW.md, home.json, ai/manifest.json
  (warnings ไม่ใช่สาเหตุ exit 1)
- Gate ยังแจ้งว่า reposcout-engine ไม่มี decision route ชัดเจน จึงเพิ่มเส้นทางใน `skills/_gates.md`
- ย่อคำอธิบายสกิล reposcout-engine, self-fix, careful-mode และ home-inspect เพื่อแก้ขนาด index; ไม่แก้ runtime
- commit ล่าสุดของการแก้ไขคือ `96872e70303695c5ab8330c1cde209487603bddb`
- สถานะ: ยังไม่มี workflow run บน exact latest head; index length หลังย่อและ generator output ยังไม่ยืนยัน จึงคง PR เป็น Draft และยังไม่ merge

## 2026-12-20 — ซ่อม gate และเพิ่มกติกาการทำงาน (Claude)
- CI บน head 8cf8beb ล้มเพราะ NOW.md และแมนิเฟสต์ (home.json, ai/manifest.json) ไม่ตรงกับโค้ด: แก้โดยสร้างไฟล์ที่สร้างอัตโนมัติใหม่ตามลำดับในแผนข้อ 9
- เพิ่มในแผนข้อ 9: กติกาไฟล์ร่วม, ลำดับสร้างไฟล์, ประตูตามชนิดงาน, merge-guard, และการบันทึกผลพร้อม head SHA
- Phase A: ทำแล้วบางส่วนใน docs/REPOSCOUT_AUDIT_2026-12-20.md ให้ต่อยอดจากเอกสารนั้น

## 2026-12-20 — System Map v1 merged; next gap is Skill Intelligence

- PR #222 merge commit `9428bfed189ee1a313fa1168d250bc8f4bf317bc` เพิ่ม `buildGraph(root)` และ `--json` ใน generator เดิม พร้อม provenance สำหรับ explicit gates,
  roles/lanes, skill inventory, script order และ static dependencies.
- ขอบเขต: ไม่ใช่ dynamic call graph, semantic task graph, worker dispatch, persistent leases หรือ execution status.
- `skill-lib.js` ยังเป็น loader/read path และ `js/lib-health.js` ยังเป็น integrity audit; ยังต้องสร้าง task-aware skill candidate selection ที่อธิบาย pointer/gate/source
  evidence โดยไม่ auto-execute.
- `house/coordinator.js` ยังคงเป็น advisory dependency/conflict analysis; worker coordination เป็นเฟสถัดไป ไม่ใช่ runtime ที่พร้อมใช้.
- Snapshot ที่ยืนยัน: main `650be25b0994e488c50395bffb6128205f21121f`; manifest 119 paths, 39 Skill.md, 39 notebooks, 8 docs.md, 7 scripts.

## 2027-01-02 — LeanToken retrieval concepts assessed and adopted as workflow guidance
- ตรวจ upstream README, usage, architecture, development guidance, Cargo manifest และ license; LeanToken เป็น Rust-based read-only code retrieval/indexing CLI + MCP server ไม่ใช่ coding agent.
- จุดแข็งที่เหมาะกับ NINO: ranked context retrieval, Tree-sitter symbol structure, explicit source-token budgets, hash/receipt-based evidence reuse, immutable Git history review, bounded SQLite derived index, coverage/omission reporting และ compact handoff manifests.
- หลักฐาน NINO ปัจจุบัน: github-agent.js/RepoScout มี gh_tree, gh_outline, gh_grep, narrow reads และ read-only boundaries อยู่แล้ว; js/context-manager.js ใช้ chars/4 เป็น token estimate; js/orchestrator-core.js มี context tiers/sectioning. จึงต่อยอด retrieval workflow ก่อน ไม่สร้าง engine หรือ index ซ้ำ.
- เพิ่ม LeanToken-inspired retrieval discipline ใน reposcout-engine/Skill.md: exact repo/ref/SHA capsule, ranked narrow reads, same-hash evidence reuse only, strict changed-path PR review, explicit coverage gaps, source-token vs protocol overhead, and benchmark caveats.
- ไม่ติดตั้ง LeanToken, ไม่เพิ่ม Cargo/npm dependency, MCP server, SQLite cache หรือ external service. ยังไม่มีการพิสูจน์ว่า runtime/host/toolchain ของ Android NINO รองรับ LeanToken.
- Benchmark claim upstream ใช้เป็นสมมติฐานสำหรับการวัด ไม่ใช่คำรับประกัน: ต้องเทียบกับ RepoScout baseline โดยรวม tool/schema overhead, path coverage, latency, omissions และ regression correctness.
- Status: documentation/skill guidance only; no NINO runtime behavior changed and no token-savings benchmark run.

## 2027-01-02 — GitContribute, Flameox, SmokingGun and adjacent projects assessed
- GitContribute README reviewed: contribution research combines repository guidance, related work, source context, accepted patterns, coverage gaps and baseline/candidate validation. Adopted the pre-patch readiness checklist using NINO's live GitHub/RepoScout evidence.
- Flameox README reviewed: bounded runtime evidence, explicit artifact/argv scope, provenance, typed observations, coverage and limitations; durable evidence is optional. Adopted these evidence rules without installing its CLI/MCP runtime.
- SmokingGun README reviewed: static complexity candidates, snapshot-backed scanning, separate estimates vs imported measurements, and explicit coverage. Adopted the rule that static hotspots are hypotheses until representative workload evidence confirms impact.
- HarnessGym README reviewed: fixed task runs, fresh-session replay, deterministic offline fake runner, independent post-attempt scoring and best-result checkpointing. Adopted only skill/harness evaluation methodology in verify-loop.
- Reef README reviewed: model/harness feedback records and receipts linked to exact calls. Retained the useful provenance/feedback principle within existing commit/evidence records; no new memory, training, model-serving or receipt database.
- Jacobian README reviewed: typed, narrow mathematical operations with explicit exactness/approximation contracts. No verified NINO consumer currently justifies adding its Python 3.12/MCP/backend stack; defer runtime adoption.
- `morluto/dots` is a dotfiles repository with Codex/agent prompts, not the ChatGPT Dots personal-agent capability. No dotfiles were installed and no Dots availability is inferred from that repository.
- Agent Tincan requires an always-on relay/Tailscale trust network; not adopted because NINO's repo-only, zero-cost and least-privilege constraints do not justify another cross-agent service.
- Checkpoint-engine and Mixture-of-Kittens target large multi-GPU inference/training infrastructure, not NINO's phone/offline baseline. No code or dependencies copied.
- No third-party runtime, package, MCP server, database, external service or infrastructure was added. No source code was copied.
- Status: documentation/skill guidance only; runtime behavior and performance improvement remain unverified.

## 2027-01-02 — Morluto capability survey and NINO adoption decisions

- NINO source snapshot: `main` = `f623990dbd97126d360b03cd481951ac86b52aa2`.
- Scope: reviewed the profile's current "Building" projects and pinned engineering tools relevant to NINO; the profile reports 298 repositories, so this is not a claim that every repository in the account was individually audited.
- **LeanToken** — [morluto/leantoken](https://github.com/morluto/leantoken), upstream main `5cfab83047d4dc77b1b5826016bc75edcd9b4bc4`, Apache-2.0 OR MIT, Rust 1.95+; local read-only code intelligence with bounded token budgets, exact ranges, receipts/hashes, focus coverage, and MCP. **Adopt the retrieval design** inside RepoScout/CodeFast; defer importing the runtime until device/host compatibility and measured benefit are established.
- **GitContribute** — [morluto/gitcontribute](https://github.com/morluto/gitcontribute), upstream main `2c719afc0b0ebd34e3fcf833076bdd82c4ac6443`, MIT, Go 1.26+, SQLite and MCP/CLI. **Adopt the research sequence** (guidance → related work → code context → validation → evidence handoff); do not create its parallel local corpus or GitHub write path because NINO already owns RepoScout and Conveyor.
- **REA** — [morluto/rea](https://github.com/morluto/rea), upstream main `ec47190da03da0f7022cb23c2f8bcf3c95c120a9`, MIT, Node.js/MCP plus optional native analysis providers. **Adopt as an optional development-time method** for NINO-owned builds/recordings; no mobile runtime embedding and no provider installation.
- **Awesome Reverse Engineering** — [morluto/awesome-reverse-engineering](https://github.com/morluto/awesome-reverse-engineering), upstream main `b52b8114486cf03cd3331c865a6fc0ae79f86c8d`, CC0-1.0. **Reference catalogue only**; do not bundle it as an executable subsystem.
- **Generate Social Preview** — [morluto/generate-social-preview](https://github.com/morluto/generate-social-preview), upstream main `2dd83ace5c2377f857ee50d1a58b85cd4ec716c7`; repository metadata did not declare a license at inspection. **Defer code/skill adoption**; if a preview is explicitly requested, use the high-level repository-grounded composition idea and NINO's existing SVG/assets without copying its implementation.
- NINO overlap verified in source: `github-agent.js` / `window.ninoGH` and RepoScout skills; `js/code-fast.js` already provides outline, range reads, grep, bounded multi-call and edit tools; `js/context-manager.js` already budgets history; Conveyor owns task/PR lifecycle. Do not build a second tool engine, queue, or index.
- Dot check: automation lookup returned zero tasks; the available parent-notification action returned NOT_FOUND. No supported Dot handoff was confirmed in this session; classify OpenAI Dots as NOT_AVAILABLE, not completed.
- No upstream code, package, binary, skill, or external service was installed or copied in this survey. Runtime integration remains unclaimed pending a bounded implementation and exact-SHA tests.

## 2027-01-02 — Linux topic survey: Android/Rust resource telemetry and terminal systems

- Scope: a curated review of Linux-topic projects relevant to NINO's Android platform, Rust core, Resource Manager, terminal experience, and observability. This is not an exhaustive audit of every topic repository.

- **sysinfo** — [GuillaumeGomez/sysinfo](https://github.com/GuillaumeGomez/sysinfo)
  - Upstream main: `734e349ae13f1dd7772e1dafb1f600b80b078a74`; MIT; version 0.40.5; Rust 1.95+.
  - README and source list Android and Linux support. The library exposes CPU, memory, process, disk, network, and component information.
  - Its guidance recommends retaining one `System` instance and refreshing only the fields needed.
  - **Adopt the design as a future Resource Manager candidate.** Defer adding the crate until a dedicated Rust owner module, NDK/ARM64 build, Android visibility/permission checks, sampling-overhead baseline, and device tests exist.

- **bottom** — [ClementTsang/bottom](https://github.com/ClementTsang/bottom)
  - Upstream main: `b13defe7b280f608ef88c23672aec07c82edf640`; MIT; Rust 1.95+.
  - A terminal system monitor with time-series CPU, RAM, network, disk, temperature, and GPU views; its manifest uses sysinfo 0.40.5.
  - **Adopt visualization and metric-selection ideas only.** Do not embed its TUI/Ratatui runtime in NINO's Android UI.

- **Termux** — [termux/termux-app](https://github.com/termux/termux-app)
  - Upstream master: `e61a5bec9cb0a4b69476c35d08381a3ab94c6c4d`; GitHub metadata reports NOASSERTION for its license.
  - It is an Android terminal app and Linux environment. Its README documents Android background/phantom-process limits and process termination constraints on newer Android versions.
  - **Use as a lifecycle/OS-boundary reference only.** Do not copy its app, package manager, package scripts, or introduce a parallel shell environment.

- **Termux packages** — [termux/termux-packages](https://github.com/termux/termux-packages)
  - Upstream master: `7e2ebef2afe053b892dcf844b58a3f1da25907f7`; license metadata is NOASSERTION.
  - It is a package build system for the Termux environment.
  - **Defer.** NINO does not need a second package manager or an unreviewed bundle of Android binaries.

- **Alacritty** — [alacritty/alacritty](https://github.com/alacritty/alacritty)
  - Upstream master: `407c3980a89f5e938d0bc3facfa2222fe0af2a79`; Apache-2.0.
  - A desktop OpenGL terminal emulator for BSD/Linux/macOS/Windows; not an Android terminal runtime.
  - **Reference only.** Revisit its terminal-rendering architecture only if NINO explicitly builds an embedded terminal and validates Android compatibility.

- **Netdata** — [netdata/netdata](https://github.com/netdata/netdata)
  - Upstream master: `4b7fa803d3370c5f1551cb1ca88d1b23c3af3402`; GPL-3.0.
  - Full-stack server observability for metrics, logs, traces, topology, and many integrations.
  - **Reference concepts only.** NINO already owns RepoScout/GVSI evidence and status surfaces; do not add a second collector, dashboard, hosted service, or GPL runtime.

- **MCP System Monitor** — [hungtrungthinh/mcp-system-monitor](https://github.com/hungtrungthinh/mcp-system-monitor)
  - Upstream Canary: `f745d1b59c6e2bef976ace308324744cc8ae7aca`; license metadata is NOASSERTION.
  - README describes a Linux-server MCP/HTTP monitor and states that its HTTP API has no authentication by default.
  - **Reject for NINO integration.** License is unverified, it is server-oriented, and its unauthenticated HTTP surface is not an acceptable default boundary.

- **NINO fit and ownership**
  - `docs/NINO_COMMAND_CENTER_ARCHITECTURE_POLICY.md` defines Resource Manager as planned shared telemetry/policy; Android remains authoritative for lifecycle, scheduling, permissions, and memory management.
  - `house/agent-resource-model.js` is read-only advisory accounting for agent/session/provider capacity, not device CPU/RAM/process telemetry.
  - No matching device Resource Manager implementation or existing `sysinfo` dependency was found in the inspected main tree.
  - Decision: preserve the existing agent resource model; evaluate `sysinfo` in a future isolated native module only after measurable need and exact-device validation. Do not expose system metrics to MiM private memory or ambient WASM imports.
  - No package, binary, daemon, MCP server, third-party source, or external infrastructure was installed or copied. No runtime integration or performance improvement is claimed.



## 2027-01-02 — GitHub LLM topic survey and NINO runtime adoption decisions

- Surveyed the live GitHub LLM topic and upstream repositories; this is a targeted engineering survey, not a review of all 238k+ tagged repositories.
- NINO source findings on main: js/local-llm.js already owns local model selection, consent, download cancellation, checksum checks, memory guards, wllama 3.8.1 (vendored MIT) and the native Android llama.cpp bridge. Its source lists a Gemma 3 270M IT QAT UD-IQ3_XXS candidate at 185,000,000 bytes with pinned revision and SHA-256; that is model-file size only, not total app/runtime size or peak RAM. Other listed weights are materially larger. The source explicitly says the real model has not yet been validated on a physical phone and wllama tests use a fake runtime.
- mim/engine/02-brain-registry.js is an adapter-first capability registry with local-only defaults and fail-closed online policy. MiM's knowledge/memory subsystem and the Language Brain are separate responsibilities; use the existing registry + local-LLM adapter rather than creating a second runtime or model registry.
- **llama.cpp** — https://github.com/ggml-org/llama.cpp, MIT, latest observed upstream commit af9545a50850bd6ccde01ff25f4b419139dacd29. C/C++ inference, GGUF, Android build guide. **Keep as the primary native Android runtime** because NINO already has this backend; reuse its current bridge and validate real device behavior rather than vendoring a second copy.
- **ExecuTorch** — https://github.com/pytorch/executorch, BSD, latest observed commit 7899b1abb3600f9cde714508b4146264a5907e77. Strong mobile alternative: Android AAR, Kotlin/C++ APIs, CPU XNNPACK, Vulkan and supported vendor accelerators; LLM runners include quantization and tool-calling paths. **Comparison-only fallback** if llama.cpp fails a measured device requirement. Its exported PTE artifacts are backend-specialized and require export/operator/backend coverage and target-device validation; no integration now.
- **ONNX Runtime GenAI** — https://github.com/microsoft/onnxruntime-genai, MIT, latest observed commit 154cf2404424fb69ab4bb8369ecd5e94b77a7969. Its published support matrix lists Android/ARM64 and C/C++ plus Java (Java requires source build); it supplies the generation loop, KV cache, logits processing and grammar/tool-call support. **Secondary comparison candidate**, not a new dependency while the native llama.cpp path exists.
- **MLC LLM** — https://github.com/mlc-ai/mlc-llm, Apache-2.0, latest observed commit f84d991c7da97a210af740e670f451b01662f5e1. Compiler/deployment approach and Android code are useful research; the compiler/toolchain and target-specific packaging are disproportionate to the current phone-first baseline. **Reference only**.
- **Candle** — https://github.com/huggingface/candle, Apache-2.0/MIT, latest observed commit e3e84bdddd7166561f862054a54a82fa49bde1b8. Rust ML framework with CPU/GPU and transformer examples. **Rust research reference only**; repository presence does not prove a production Android LLM backend or compatibility with NINO's current toolchain.
- **mistral.rs** — https://github.com/EricLBuehler/mistral.rs, MIT, latest observed commit 3de766de0d2742f8362eef532d76f2be354bf9aa. Rust inference, quantization, multimodal and high-throughput CUDA/Metal paths. **Not suitable as an Android baseline runtime** without evidence; desktop/server acceleration focus and complexity exceed the current need.
- **Rig** — https://github.com/0xPlaygrounds/rig, MIT, latest observed commit 0a38f7c13b67628a754c70455ba0434c6d7b4ae2. Rust agent/app framework with typed tools, provider abstractions and conversation/event concepts. **Borrow interface ideas only**; NINO already owns Brain Registry, task envelope, orchestration and Conveyor, so importing another agent framework would duplicate ownership.
- **Promptfoo** — https://github.com/promptfoo/promptfoo, MIT, latest observed commit 95532c866036736aa375ea24ce3e5b75c62192a9. Useful model/prompt evaluation, assertions, side-by-side comparisons and red-team methodology. **Adopt evaluation methodology only** through NINO's existing offline tests/CI; its CLI/dependency stack is not an Android runtime, and configured hosted providers/graders may receive prompts.
- **LM Evaluation Harness** — https://github.com/EleutherAI/lm-evaluation-harness, MIT, latest observed commit 65a25f43a712bceced763bcb2a1e31e16936253f. Broad reproducible local-model benchmarks and custom task definitions. **Reference for a fixed evaluation dataset**, not a phone dependency; Python/backends are for development/CI environments.
- No runtime or model was installed, copied, downloaded, or added as a dependency. No external service was changed. This is research/skill guidance only; it does not prove the 185 MB model runs well, answers Thai well, or meets memory/latency targets.
- Next validation sequence: inspect native model catalogue/Android bridge and model-release manifest; select a small fixed Thai task set; verify model license/terms, pinned revision and checksum; run real native load/generate/stream/cancel on supported Android devices; record cold/warm latency, peak RAM, storage, thermal behavior and answer quality; compare with current baseline before changing runtime selection.


## 2027-01-02 — GitHub Runtime topic survey and NINO adoption decisions

- Scope: curated engineering review of the GitHub runtime topic and adjacent WebAssembly/plugin/runtime projects relevant to NINO's phone-first Android, Rust, Blood/WASM and Command Center architecture. GitHub's topic page listed about 2,875 public repositories at observation; this is not an exhaustive review of every result.
- Verified NINO baseline on main f623990dbd97126d360b03cd481951ac86b52aa2:
  - docs/NINO_COMMAND_CENTER_ARCHITECTURE_POLICY.md describes Rust Core + Blood/WASM as target architecture, not proof that all shared runtime layers exist.
  - android/ARCHITECTURE.md shows Kotlin platform integration and a pure-Java app.nino.core layer; Android OS remains lifecycle/permission authority.
  - tools/nds-rust/Cargo.toml is a separate NDS emulator WASM crate using wasm-bindgen, built for wasm32-unknown-unknown by tools/nds-rust/build-web.sh. It does not prove a shared Rust Command Center runtime or a general plugin host.
  - js/native-bridge.js exposes a versioned request/cancel bridge to the Android host. Keep native permissions and host calls behind this trusted adapter.
  - js/local-llm.js and mim/engine/02-brain-registry.js remain separate LLM and Brain owners; a WASM plugin runtime must not become a duplicate model runtime or Brain registry.
- Wasmi — https://github.com/wasmi-labs/wasmi, dual Apache-2.0/MIT. Lightweight deterministic Rust WASM interpreter for constrained/embedded systems, no_std, fuel metering and C API; upstream advertises two audits for older release ranges. Best small Rust-hosted plugin-runtime candidate for a future Blood host, subject to exact-version audit review, Android NDK/ARM64 build, feature compatibility, fuel/memory limits and device benchmarks. No dependency added.
- Chicory — https://github.com/dylibso/chicory, Apache-2.0. Pure-Java JVM WASM runtime with no native/JNI dependency and an android-tests suite; Extism's README specifically suggests Chicory for Android. Best Kotlin/Java-hosted Android exploration candidate if NINO needs a plugin host without another native library. Verify API-level coverage, AOT/interpreter support, APK size, throughput, memory and lifecycle on the target device. No dependency added.
- Wasmtime — https://github.com/bytecodealliance/wasmtime, Apache-2.0 WITH LLVM-exception at crate level. Mature standalone Rust WASM engine with Cranelift, configurable execution/resource controls, WASI and broad embedding APIs. Full-featured reference / host-side option, not default Android embed until native footprint and target support are demonstrated.
- Extism — https://github.com/extism/extism, BSD-3-Clause. Higher-level plugin framework with common plugin ABI, host-controlled HTTP, memory/module state, limiters and timers. Its documented native release target list does not include Android and upstream points Android users to Chicory. Adopt plugin ABI/lifecycle concepts only; do not import the Rust runtime as Android dependency.
- Rhai — https://github.com/rhaiscript/rhai, dual Apache-2.0/MIT. Embedded Rust scripting engine, targets include WASM and no_std; supports feature minimization. Potential future local rules/automation DSL, not a WASM sandbox substitute. Use only with a strict host-function allowlist and operation/data/recursion/time limits; prefer existing JS and Brain descriptors unless a real requirement appears.
- Tokio — https://github.com/tokio-rs/tokio, MIT, current crate manifest observed as 1.55.1 with Rust 1.85 MSRV. Async scheduler, nonblocking I/O, timers, synchronization, cancellation/backpressure features. Use only if a shared Rust Core has real asynchronous workloads; it is not a plugin runtime or Android lifecycle manager. Avoid adding a second executor or unconstrained worker pool.
- wasm-tools — https://github.com/bytecodealliance/wasm-tools. Keep as a development/CI toolchain reference for validating, inspecting and composing Wasm artifacts; do not ship it in the Android APK.
- Runtime selection decision: do not integrate all runtimes. For a future Android plugin host, benchmark Chicory (Kotlin/Java owner) against Wasmi (Rust/Blood owner) as mutually exclusive host-boundary options. Keep Wasmtime as a feature-rich baseline, Extism as plugin-ABI reference, Rhai as optional scripting only, and Tokio as async scheduling only. Existing browser WASM remains on the browser engine.
- Security contract to preserve: default-deny module imports; no ambient filesystem/network/secrets/private MiM memory; narrow versioned host functions; verified module provenance/hash; bounded memory/table/stack/fuel/time/output; cancellation; host-side permission checks; failure isolation. A sandbox is not a substitute for Android permission enforcement.
- No upstream code, package, runtime, binary, model, daemon, server, or external service was installed, copied, or changed. No runtime integration, Android compatibility, performance improvement, or device validation is claimed.
- Next evidence needed before runtime adoption: exact candidate release and license audit; minimal no-network hello-world module; Android API/ABI build and APK-size delta; cold/warm instantiate/call latency; peak RAM; fuel exhaustion and memory-limit tests; cancellation and process-restart behavior; malformed-module/fuzz/regression coverage; host-call denial tests; physical-device thermal/long-session test.


## 2027-01-02 — Android WASM runtime benchmark preflight

- Objective: decide whether a future NINO Android plugin host should be owned by Kotlin/Java (Chicory) or Rust/Blood (Wasmi). This is a test-only comparison, not approval to add either runtime to the production APK.
- NINO baseline: Android app currently declares minSdk 26, compileSdk 35 and arm64-v8a production ABI. The app's Kotlin/Java layer remains the Android OS adapter; the existing Rust native HTTP crate is a separate transport owner, not a shared WASM plugin host. Keep the benchmark in an isolated test-only Android module so neither candidate enters the production APK by accident.
- Candidate pins for the first preflight:
  - Wasmi 2.0.6 (Apache-2.0 OR MIT; exact crate version surfaced by docs.rs at preflight). The 2.0.0 release notes report a new interpreter core and an upstream geometric-mean improvement of roughly 2.2x versus Wasmi 1.0. This is upstream Wasmi-vs-Wasmi evidence only; it is not a Chicory comparison and does not predict Android performance. Source: https://github.com/wasmi-labs/wasmi/releases/tag/v2.0.0
  - Chicory 1.7.5 (Apache-2.0; Maven Central version surfaced by preflight): pin this exact version in the benchmark module; do not use a floating `latest-release` selector. Start with the interpreter and Android-appropriate `ByteBufferMemory`. Chicory's documentation says Android VMs should prefer `ByteBufferMemory` over `ByteArrayMemory`; its runtime compiler adds ASM/reflection and must be a separate optional experiment, not the baseline. Sources: https://chicory.dev/docs/advanced/memory/ and https://chicory.dev/docs/usage/runtime-compiler/
  - Android memory risk: a 2025 Chicory engineering write-up reported an Android compiler experiment exceeding 200 MB heap on a real-world module before the generated-code chunking fix. Treat this as a workload-specific risk signal, not a universal Chicory memory measurement. Source: https://yavchn.com/story/lobsters/ltp2yr
- Identical fixture contract: compile one small, deterministic, no-import WASM fixture once and feed the exact same bytes/hash to both engines. Export the same compute, linear-memory read/write and bounded-loop functions. No network, filesystem, clock, random, secrets, private MiM memory or ambient Android host imports.
- Measurement protocol on the same physical ARM64 Android device and OS build:
  1. Record device/SoC, Android/API level, ABI, battery/thermal state, app build SHA, runtime versions, fixture SHA-256 and test configuration.
  2. Measure cold parse/validate/instantiate separately from warm function execution; do not mix startup with steady-state throughput.
  3. Use a fixed warm-up, then repeated samples; report sample count, median/p50, p95 and maximum rather than a single best run.
  4. Measure APK/install-size delta, first-use latency, warm throughput, call overhead, Java heap, native heap, process PSS, CPU time and thermal/battery observations. Capture both baseline app and each isolated candidate build.
  5. Repeat compute-heavy, memory-heavy and repeated-call workloads. Keep the same module, input, iteration count and device conditions for both engines.
  6. Exercise memory-growth limits, Wasmi fuel exhaustion, wall-clock timeout, cancellation, malformed-module rejection, denied imports and recovery after module failure. Record Chicory's equivalent enforceable limits separately; do not imply Wasmi fuel and a wall-clock timeout are equivalent.
  7. Run cold and warm cases after process restart; repeat enough runs to expose variance and thermal throttling.
- Initial runtime configuration:
  - Chicory interpreter + `ByteBufferMemory`; no runtime compiler in the first pass.
  - Wasmi 2.0.6 compiled as a separate arm64-v8a test JNI library; use bounded fuel and explicit memory/table/stack limits.
  - Both candidates are test-only and isolated from `:app`; no dependency or native library is packaged in NINO's production APK during the comparison.
  - Keep host imports default-deny. The first benchmark needs no host imports at all.
- Decision rule: choose one only if it builds for the supported Android API/ABI, passes identical fixture correctness and resource-limit tests, has acceptable APK/PSS/startup cost on the target device, and improves the end-to-end host path enough to justify another runtime. If results are close or inconclusive, retain the current architecture and do not add a runtime.
- Evidence state: **PREFLIGHT ONLY**. No Android benchmark APK, runtime dependency, fixture binary, JNI wrapper or device measurement has been produced in this session. The connected GitHub tools can update the repository and inspect CI, but no local Android SDK/ADB session or physical device is exposed here. CI build success alone will not be reported as physical-device performance evidence.
- Next implementation step: create a standalone test-only Android benchmark module and an exportable local JSON/text report, then build it through the existing GitHub Actions path. Run the resulting benchmark on the target phone before selecting a production runtime. Keep production dependencies unchanged until that report is reviewed.


### Implementation update — isolated Android benchmark harness

- Added `android/wasm-benchmark` as a separate Android application with application ID `app.nino.wasmbenchmark`. It is included as a Gradle project for explicit test builds only; `:app` does not depend on it and its production dependency graph remains unchanged.
- Added Chicory 1.7.5 interpreter with `ByteBufferMemory` and Wasmi 2.0.6 as a Rust/JNI library built only into the benchmark APK for `arm64-v8a`.
- Both engines receive the same checked-in hex-encoded 56-byte WASM fixture (SHA-256 is recorded by the app): an `add(i32,i32)` export and a linear memory with 1 initial page / 4 maximum pages; the module has zero imports. The Node regression test validates the exact binary fixture and its exports.
- Each engine runs in its own Android process (`:chicory` / `:wasmi`). The orchestrator and shared intent contract contain no engine runtime references; the Wasmi process does not reference Chicory classes. Each engine reports its own post-run process PSS snapshot to avoid mixing both runtimes in one process.
- Measurement set: 5 warm-up batches, then 30 samples of 1,000 calls; record engine initialization where explicit, parse, instantiate, first-call, p50/p95/max batch time, checksum, thread CPU time, process round-trip time, and process PSS. Report includes device/API/ABI, source SHA, fixture SHA and benchmark APK byte size.
- Added the benchmark build/test to the existing Android workflow. CI uploads a short-lived `nino-wasm-benchmark-apk` artifact; it is not published as the NINO production release and is not signed with the NINO production keystore.
- Security/measurement limits remain explicit: no INTERNET permission, no host imports, bounded fixture size and iteration count. Cancellation, Wasmi fuel exhaustion, negative denied-import fixture, runtime memory-growth denial, and peak RAM are **NOT RUN / NOT MEASURED**. PSS is a post-run snapshot. Fixed Chicory-then-Wasmi order may introduce thermal/order bias.
- **Implementation state: SOURCE WRITTEN; CI BUILD PENDING.** No APK build result is claimed until the current exact-head Android workflow completes. No physical-device benchmark or device install has been performed. CI build success will not be presented as phone performance evidence.
- Production runtime selection remains blocked on reviewing a real-device JSON report and the remaining security-limit tests. Neither engine was added to `:app`; no external service was changed.
