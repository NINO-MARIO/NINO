# NINO Android WASM Runtime Benchmark

This is a separate, test-only Android application. It is not a dependency of `:app`, is not included in the NINO production APK, has a distinct application ID, and requests no network permission.

## Compared engines

- Chicory 1.7.5: pure-Java interpreter using Android-recommended `ByteBufferMemory`.
- Wasmi 2.0.6: Rust interpreter compiled as an arm64-v8a JNI library inside this benchmark APK only.

Both engines receive the same `src/main/assets/fixture.hex` bytes. The fixture exports an integer-add function and one linear memory (1 page initial, 4 pages maximum), with no imports. Each engine runs in its own Android process (`:chicory` and `:wasmi`) so post-run PSS snapshots do not include the other engine. Each engine is parsed and instantiated once, warmed up for five batches, then measured over 30 batches of 1,000 calls. The report includes process round-trip time, engine initialization (Wasmi), parse/instantiate/first-call times, p50/p95/max batch duration, checksum, thread CPU time and isolated post-run process PSS.

## Build

The repository Android workflow builds:

```sh
gradle -p android :wasm-benchmark:assembleDebug
```

The workflow uploads the debug APK as `nino-wasm-benchmark-apk`. It is not signed with NINO's production keystore and is never published as the NINO release APK.

## Run on a phone

Install the benchmark APK on a supported arm64 Android phone and open **NINO WASM Benchmark**. Run both engines under the same device conditions. The Save JSON button writes to `Downloads/NINO/` on Android 10+; on older Android it writes to the app-specific `Documents/NINO/` directory without requesting broad storage access. Record whether the device is physical or an emulator and note battery/thermal conditions separately.

## Limits of this first harness

- The benchmark app is separate from NINO production; this is not proof that either runtime is suitable for NINO's production host.
- The fixture validates a shared, deterministic no-import module and bounded declared linear memory. It does not yet test hostile modules, import denial with a negative fixture, fuel exhaustion, wall-clock cancellation, memory-growth denial, APK-size delta against a production baseline, or peak RAM.
- PSS is a post-run snapshot of each engine's separate process, not peak memory. p50/p95 are over batch durations, not individual function calls. The fixed Chicory-then-Wasmi order can still introduce thermal/order bias; repeat the run under controlled conditions.
- GitHub Actions build evidence is not physical-device performance evidence. Do not select a production runtime from CI build time or emulator data alone.
- Do not add either runtime to `:app` until the device report, security tests and architecture review justify it.
