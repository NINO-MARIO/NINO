# Physical ARM64 Cancellation Validation

Purpose: verify the packaged ARM64 JNI generation/cancellation path on a real Android device before enabling production answer streaming or merging the stacked cancellation changes.

## Safety and test boundaries

- Use only a test build produced from the exact reviewed commit under test, containing the repository's ARM64 native library.
- Do not use the x86_64 Flux-Sim APK as evidence of ARM64 JNI behavior.
- Use a non-sensitive test prompt. Do not enter API keys, passwords, private MiM memories, or personal data.
- Keep the device connected to power and avoid running other heavy apps during the test.
- If the app freezes, crashes, or cannot start a fresh generation after cancellation, stop and record the result. Do not repeatedly force the test.

## Record the test environment

| Field | Value |
|---|---|
| Device model | |
| Android version | |
| App version / APK commit SHA | |
| Native model ID | |
| Test date and time | |
| Tester | |

## Test cases

For each case, record **PASS**, **FAIL**, or **NOT RUN**, plus a short observation.

### 1. Cancel an active generation

1. Open the app and start a harmless, sufficiently long test prompt.
2. Wait until generation is visibly underway.
3. Press Stop once.
4. Confirm generation stops and the UI reaches one clear terminal cancelled state.

Expected: the active generation stops; no repeated terminal messages or continuing output.

### 2. Start a fresh generation after cancellation

1. After case 1 finishes, immediately submit a new harmless prompt.
2. Confirm the new generation starts and produces a response.

Expected: the previous cancellation state does not cancel the new turn.

### 3. Repeated Stop presses

1. Start another generation.
2. Press Stop more than once while it is active.

Expected: one cancellation outcome; no crash, duplicate completion, or stuck UI.

### 4. Cancel a queued request

Only perform this case if the app can queue a second request while the first generation is active.

1. Start a long generation.
2. Submit a second request so it is waiting.
3. Cancel the waiting request using its own control, if available.

Expected: the queued request never starts, and the active first generation continues unaffected.

If the UI does not support queuing or cancelling a queued request, mark **NOT RUN**.

### 5. Stale Stop after completion

1. Let a generation complete normally.
2. Press Stop when no generation is active.
3. Start a fresh generation.

Expected: the stale Stop has no effect on the next generation.

### 6. Non-LLM operation isolation

Only perform this case if the app exposes a separate cancellable non-LLM operation.

1. Start a local generation.
2. Cancel the separate non-LLM operation.

Expected: the local generation continues unaffected.

If no such operation is available, mark **NOT RUN**.

## Results

| Test | Result (PASS / FAIL / NOT RUN) | Observation |
|---|---|---|
| 1. Active generation cancellation | | |
| 2. Fresh generation after cancellation | | |
| 3. Repeated Stop | | |
| 4. Queued request isolation | | |
| 5. Stale Stop isolation | | |
| 6. Non-LLM operation isolation | | |

## Acceptance gate

- Cases 1, 2, 3, and 5 must pass on a physical ARM64 device.
- Cases 4 and 6 must pass when the corresponding UI capability exists; otherwise record why they were not run.
- Any crash, stuck generation, duplicate terminal result, or cross-request cancellation is a failure.
- Attach logs only after checking that they contain no credentials or private user content.
- Record the exact tested APK commit. Results from a different commit do not validate the current PR head.

Passing this checklist is necessary but does not itself prove streaming correctness or the 20 tokens/second performance target. Those require separate tests.
