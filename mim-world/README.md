# MiM World — standalone Android app foundation

MiM World is a separate Android application (applicationId app.mim) with its own launcher entry, process, and app data sandbox. It shares the repository's first-party web asset tree; NINO is not the owner of the MiM process.

## Current implementation boundary

- The map uses a small raw-WebGL renderer with no third-party 3D engine.
- The central computer opens Chat, Training, and Model Inspector panels.
- Chat calls the existing local LLM runtime only after explicit first-run model-download consent.
- Training requests and imported run manifests are real files. Opening the screen does not start a training run.
- Model inspection requires different before/after weight hashes, positive optimizer steps, and a checkpoint hash. Promotion additionally needs held-out evaluation, export integrity, offline reload, and device-resource evidence.
- The app does not upload personal memory or chat history. ChatGPT can inspect an exported redacted report only after the user shares it.

## Build path

The Gradle module reads the prepared shared web tree from android/app/src/main/assets/web. The existing Android workflow prepares this tree before Gradle builds. The Android root assembleRelease task compiles both application modules.

The existing Android workflow currently publishes the NINO APK only. Publishing a separate MiM APK asset requires a focused workflow-output change and matching android/ci mirror; this branch does not claim that artifact has been published.

## Training

The reproducible Python training workspace lives in research/llm/workspace.py. It is a training-machine component, not an Android in-process trainer. Install its optional ML dependencies on an authorized machine with adequate compute, prepare a licensed and privacy-reviewed dataset, and use its run manifest and evaluation gates. No training run or trained MiM checkpoint is claimed by this foundation change.
