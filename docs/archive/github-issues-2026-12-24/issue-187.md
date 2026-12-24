# Issue #187 — Product: character-first Home with built-in offline LLM

- สถานะตอนย้าย: closed · เปิดเมื่อ 2026-12-19T12:28:41Z · ผู้เขียน NINO-MARIO · label: enhancement · comment 4 รายการ
- ที่อยู่เดิม: https://github.com/NINO-MARIO/NINO/issues/187

> **บันทึกประวัติเท่านั้น** ย้ายมาจาก GitHub Issue เมื่อ 2026-12-24 เนื้อหาคงเดิมทุกคำ
> ไม่ใช่คำสั่ง ไม่ใช่งานที่ต้องทำ และไม่ใช่สถานะปัจจุบัน AI ทุกตัวห้ามใช้ เชื่อ หรือตรวจไฟล์นี้เพื่อนำไปทำงาน (ดู AGENTS.md ข้อ Issue)

## เนื้อหาเดิม

> ## Goal
> Make NINO's existing Android Home a character-first place to talk. The Home should show the user's character, a speech bubble above the character, and a working text composer/keyboard so the user can chat without opening the full NINO chat screen first.
>
> ## User-approved product direction
> - A persistent character is visible on Home.
> - A speech bubble above the character shows contextual greetings, short replies, and working/status messages.
> - Home includes an accessible text input, send/stop controls, and software-keyboard-safe layout.
> - The character's primary conversational engine should be a genuinely offline LLM running on the Android device.
> - Users can download/install a supported model. A project-specific adapted model can be explored later with Claude's help.
>
> ## Corrected repository audit — offline LLM already exists
> The initial assumption that NINO had no embedded inference runtime was incorrect. The repository already contains a substantial on-device LLM path:
>
> - `android/app/src/main/java/app/nino/NinoLlm.kt` runs llama.cpp through JNI (`libadtra_inference.so`) on-device.
> - `NativeLlama.kt` exposes native create/load/generate/cancel/reset/unload functions.
> - `js/native-bridge.js` exposes the native `llm.*` bridge, and `js/local-llm.js` discovers native model support, downloads, loads, streams generation, and selects native models.
> - Native models are pinned in `tools/model-release.json` with source revision, exact file size, SHA-256, and license; `.github/workflows/model-release.yml` publishes release assets.
> - Current native model catalog includes Qwen3-0.6B Q8_0 (about 639 MB) and SakThai Coder 1.5B Q4_K_M (about 1.12 GB). Native downloads validate size/hash and support partial-download resume and cancellation.
> - Browser regression suites already exist for native LLM behavior: `tools/test/llm-native.test.js` and `tools/test/llm-native-multi.test.js`.
> - The web fallback also has wllama/WASM model support; it is separate from the Android native path.
>
> The current work is therefore **not** to build another inference engine or duplicate model downloading. It is to audit the existing end-to-end path, correct any gaps, and expose it through the Home character.
>
> ## Corrected Home audit
> - Android already has a separate `HomeActivity` that loads `android/app/src/main/assets/home/index.html`.
> - The Home already renders the user's existing 8-direction pixel character sprites (`sprite/d0.webp` through `sprite/d7.webp`) and provides movement, room/door scenes, an app drawer, and a terminal overlay.
> - `HomeActivity.HomeBridge` currently exposes app launching, settings/store, installed-app listing, terminal, and scene diagnostics. It does not yet expose the native LLM operations to the Home page.
> - The Home page is intentionally local/offline and is served from Android assets. It is separate from the OTA-updatable chat web bundle.
> - The existing `mim/` system remains a separate learned-knowledge/offline mirror. Do not change its identity, data format, or behavior.
>
> ## Proposed staged implementation
> 1. **Close the audit:** trace the full `llm.status/download/load/chat/unload` path, inspect model catalog defaults and the actual native library packaging, verify model deletion/unload semantics, and map current regression coverage. Do not replace working components.
> 2. **Home character UX:** add a speech bubble anchored above the existing pixel character and a compact composer/keyboard at the bottom. Preserve the current room, movement, door and app-launch interactions. Ensure the keyboard does not cover the character or composer and test small screens / resize behavior.
> 3. **Safe Home-to-LLM bridge:** expose only the minimum required native LLM methods to HomeActivity, using asynchronous background work, bounded inputs/outputs, cancellation, and sanitized error codes. Reuse the existing NinoLlm implementation and pinned model catalog; do not create a second model downloader or engine.
> 4. **First-run model flow:** if no native model is installed, show a clear download/install state and model size, require an explicit user action, show progress, support cancel/resume, and verify the existing SHA-256 before making it available. If the device cannot load it, report that accurately.
> 5. **Character conversation:** when a verified native model is loaded, send Home messages to it with token streaming into the speech bubble. Keep chat history and privacy behavior explicit. Online Gemini may remain an optional, clearly indicated fallback; Home must not silently send messages online.
> 6. **Tests:** extend the native-mock and Browser tests for Home bridge authorization, missing/uninstalled model, download progress/cancel, model load failure, token streaming, generation cancel, Home keyboard layout, and offline network isolation. Android emulator tests are not proof of real-device model speed or RAM behavior.
>
> ## Training / model creation reality
> A capable foundation LLM from scratch requires substantial training data, compute, evaluation and maintenance; Claude cannot replace those requirements. The repository also contains small character-level research models, but their documented results are not suitable as a conversational foundation model. First improve and use the existing licensed downloadable model path. Later, evaluate a project-specific fine-tune/adapter (such as LoRA) using curated, permissioned data, reproducible training, licensing checks and safety evaluation. Claude can help design, implement and evaluate that pipeline.
>
> ## Acceptance criteria
> - Home remains the actual Android HomeActivity and keeps its current pixel scene and movement.
> - A contextual speech bubble is visible above the character.
> - A text keyboard/composer works on small Android screens and remains usable when the software keyboard is open.
> - When a supported model is installed and verified, sending a message generates locally with no network request.
> - If no model is installed, Home clearly offers the existing verified model download flow; it never pretends the offline model is ready.
> - Generation can be cancelled, and errors/status are accurate.
> - Existing model downloads, saved chats, MiM learned knowledge, room scenes, and app-launcher behavior remain intact.
> - No model binaries, API keys, signing credentials, or user chat contents are committed or logged.
>
> ## Coordination
> The owner has approved shared lanes. Before editing overlapping Home/Android/LLM files, inspect open PRs and ask Claude to report any active branch or unpushed work. Keep the implementation in a dedicated PR and do not merge until exact-head Browser/House/Android checks pass.

## Comment ทั้งหมด (4 รายการ เรียงตามเวลา)

### 1. NINO-MARIO — 2026-12-19T12:29:06Z

> ## Architecture spike — first recommendation
>
> I inspected the current Android module: minSdk 26, compile/target SDK 34, and the APK currently declares only `arm64-v8a`. There is no embedded inference runtime dependency in `android/app/build.gradle.kts`; the current README's Local AI entry describes connecting to an external server, not an in-process model.
>
> Two viable runtime candidates from their current official Android docs:
>
> 1. **LiteRT-LM (preferred first spike):** native Kotlin API, Android Gradle package, model loaded from a local `.litertlm` file, streaming generation via Kotlin Flow, and documented GPU/NPU acceleration. It also advertises support for Gemma, Llama, Phi and Qwen families. This fits NINO's Kotlin/WebView bridge and avoids us owning a custom JNI layer on day one.
>    - Android guide: https://developers.google.com/edge/litert-lm/android
>    - Overview/model support: https://developers.google.com/edge/litert-lm/overview
> 2. **llama.cpp Android binding (strong fallback):** Android Studio sample, GGUF metadata reader, app-private model path, Kotlin token Flow, and an NDK route for arm64-v8a. It offers more direct GGUF ecosystem compatibility, but we need to assess native build size, JNI maintenance and ABI/device behavior.
>    - Android guide: https://github.com/ggml-org/llama.cpp/blob/master/docs/android.md
>
> My recommendation is to build a small isolated proof-of-concept against LiteRT-LM first, pin an exact tested Maven version (never `latest.release` in production), and compare startup/RAM/latency on a real arm64 phone before committing to it. Keep the inference engine behind a narrow Kotlin interface so llama.cpp can be substituted if model compatibility or performance is inadequate.
>
> The first model should be a properly licensed, pre-trained small model distributed as an external downloadable asset with a signed/verified manifest. Fine-tuning an existing base model can become a later project; pretraining a capable foundation model from scratch is not a realistic first milestone. No model binaries should enter Git or the APK.
>
> @claude Please review the LiteRT-LM vs llama.cpp choice, identify compatibility/build risks for this repo's current Android setup, and share any existing work/branch before editing overlapping Android or Home files.

### 2. NINO-MARIO — 2026-12-19T12:30:51Z

> Audit correction recorded in the issue body: I found the existing native llama.cpp inference path (`NinoLlm.kt` + `NativeLlama.kt` + `libadtra_inference.so`), pinned downloadable GGUF models, and existing Browser regression tests. I also found the actual Android `HomeActivity` with the user's 8-direction sprite already in place. The missing product connection is specifically Home's speech bubble/composer and a safe HomeActivity-to-existing-LLM bridge—not a brand-new LLM runtime. I have updated the plan to preserve and reuse these components. @claude please confirm any active/unpushed Home or native-LLM work before overlapping edits.

### 3. NINO-MARIO — 2026-12-19T12:36:48Z

> Implementation has started in draft PR #188: https://github.com/NINO-MARIO/NINO/pull/188. It reuses the existing Qwen3 native llama.cpp path, adds the character speech bubble + Home composer, and bridges HomeActivity to the same pinned model manager. The Browser suite now includes a mocked end-to-end Home flow. CI and Claude review are pending; no merge yet.

### 4. NINO-MARIO — 2026-12-20T11:05:23Z

> ตรวจสถานะจาก `main` SHA `650be25b0994e488c50395bffb6128205f21121f` แล้ว พบว่า acceptance ด้าน implementation ของ Home offline chat อยู่บน main ครบแล้ว:
>
> - `HomeActivity.HomeBridge` มี `llmStatus/download/load/chat/cancel/unload` และทำงานผ่าน background executor.
> - `NinoLlm` ใช้ pinned model catalog, ตรวจขนาด/SHA-256, จำกัด download host, โหลดผ่าน native inference และสตรีมผลลัพธ์.
> - Cancellation เป็น request-scoped ผ่าน `ActiveLlmGeneration`; ไม่ใช้ global stop แบบ branch เก่า.
> - Home HTML มี bubble/composer, explicit download confirmation, progress, load-before-chat, streaming, stop และข้อความสถานะที่ระบุว่าไม่ส่งข้อความออกอินเทอร์เน็ต.
> - `tools/test/web.test.js` ตรวจ contract ของ HomeActivity และเรียก `tools/test/home-chat.test.js`; browser test ครอบคลุม download → load → streamed local reply, pinned model, no external network และ viewport ขณะ keyboard resize.
> - `tools/verify-all.sh` รัน web tests, native LLM browser suites และ Android core JVM tests.
>
> Branch `feat/home-character-offline-chat-2026-12-19` เป็น snapshot เก่า ไม่ควรนำมารวม เพราะ cancellation/API ใน branch ไม่ตรงกับ `NinoLlm` ปัจจุบัน.
>
> ปิด issue นี้เป็น completed สำหรับ implementation และ automated regression coverage. ข้อจำกัดที่ยังต้องรายงานอย่างตรงไปตรงมา: ยังไม่มีหลักฐานการทดสอบประสิทธิภาพ/RAM บนโทรศัพท์จริงในรอบนี้ จึงไม่อ้างว่าได้ผ่าน physical-device benchmark แล้ว.

