# MiM World — standalone Android app foundation

MiM World is a separate Android application (applicationId app.mim) with its own launcher entry, process, and app data sandbox. It shares the repository's first-party web asset tree; NINO is not the owner of the MiM process.

## Current implementation boundary

- The map uses a small raw-WebGL renderer with no third-party 3D engine.
- The central computer opens Chat, Training, and Model Inspector panels.
- Ordinary chat reuses the owner-authored `73-language-brain-bridge.js`: explicit model consent, local cache, recent in-memory turns, cancellation and ordered real stream events. The Answer Validator currently enforces Thai-only output, no emoji, no unverified live-access claims and no private reasoning disclosure; it is not a factuality verifier. Math Brain and Decision Brain fail closed with UNKNOWN/abstention until their Android inference adapters are connected.
- The app displays a copyable training-request/report JSON and imports run-manifest JSON through Android's file picker. Opening the screen does not start a training run.
- Model inspection checks whether an imported manifest consistently claims different before/after weight hashes, positive optimizer steps, and a checkpoint hash. It does not independently verify imported file bytes. Promotion requires separate held-out acceptance, export integrity, offline reload, and device-resource evidence.
- The app does not upload personal memory or chat history. ChatGPT can inspect a copied redacted report only after the user explicitly shares it.

## Build path

The Gradle module reads the prepared shared web tree from android/app/src/main/assets/web. The existing Android workflow prepares this tree before Gradle builds. The Android root assembleRelease task compiles both application modules.

The Android workflow now builds and signer-checks the separate MiM APK and uploads it as a distinct MiM-apk Actions artifact (7-day retention). It is not attached to the public NINO release. The APK uses the repository's existing project signing identity.

## Training

The bundled runtime is a MiM-local copy of the pinned wllama adapter. It requests first-run consent with model identity, source, approximate size and license, verifies the model artifact SHA-256 before activation, and emits ordered real stream events when the backend supports them.

The reproducible Python workspace is research/llm/workspace.py. It is a training-machine component, not an Android in-process trainer. Its dialogue path supports:
- prepare-dialogue --input <approved.jsonl> --name <dataset-id> --license <license> --provenance <source-description> --exclude-private-data
- train-dialogue --dataset <prepared-dataset> --run-id <run-id> --model <model-id> --revision <40-character-commit-sha>
- export-dialogue --run-id <run-id> --export-id <export-id> --llama-cpp <pinned-checkout> --llama-cpp-revision <40-character-commit-sha> --llama-quantize <binary>

The dialogue workspace is for Language Brain SFT/LoRA. OpenThai-SystemOne 0.8B is a separate Decision Brain candidate and requires its own decision-head adapter and evaluation; do not treat the dialogue trainer as a SystemOne trainer. No training run or trained MiM checkpoint is claimed by this foundation change.
