#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const fixtureHex = read("android/wasm-benchmark/src/main/assets/fixture.hex").replace(/\s+/g, "");
assert.match(fixtureHex, /^(?:[0-9a-f]{2})+$/i, "fixture must be even-length hexadecimal");
const fixture = Buffer.from(fixtureHex, "hex");
const wasmModule = new WebAssembly.Module(fixture);
const instance = new WebAssembly.Instance(wasmModule, {});
assert.equal(instance.exports.add(20, 22), 42, "shared fixture add export must return 42");
assert.equal(instance.exports.memory.buffer.byteLength, 65_536, "fixture must allocate one initial memory page");

const settings = read("android/settings.gradle.kts");
assert.match(settings, /include\(":app",\s*":wasm-benchmark"\)/);
const productionGradle = read("android/app/build.gradle.kts");
assert.doesNotMatch(productionGradle, /chicory|wasmi-benchmark|wasm-benchmark/i,
  "experimental runtimes must not enter the production app dependency graph");

const benchmarkGradle = read("android/wasm-benchmark/build.gradle.kts");
assert.match(benchmarkGradle, /applicationId\s*=\s*"app\.nino\.wasmbenchmark"/);
assert.match(benchmarkGradle, /com\.dylibso\.chicory:runtime:1\.7\.5/);
assert.match(benchmarkGradle, /cargo",\s*"ndk"/);
assert.match(benchmarkGradle, /workingDir\(nativeCrate\)/, "cargo-ndk must run from the crate root for metadata discovery");
assert.match(benchmarkGradle, /rustup",\s*"target",\s*"add",\s*"aarch64-linux-android"/, "Gradle must provision the Rust Android target in every build lane");
assert.doesNotMatch(benchmarkGradle, /"--manifest-path"/, "cargo-ndk must use its crate working directory");
const manifestText = read("android/wasm-benchmark/src/main/AndroidManifest.xml");
assert.doesNotMatch(manifestText, /android\.permission\.INTERNET/);
assert.match(manifestText, /android:name="\.ChicoryBenchmarkActivity"[\s\S]*?android:process=":chicory"/);
assert.match(manifestText, /android:name="\.WasmiBenchmarkActivity"[\s\S]*?android:process=":wasmi"/);

const orchestrator = read("android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/MainActivity.kt");
const chicoryActivity = read("android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/ChicoryBenchmarkActivity.kt");
const wasmiActivity = read("android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/WasmiBenchmarkActivity.kt");
const rust = read("android/wasm-benchmark/native-wasmi/src/lib.rs");
assert.match(orchestrator, /sha256/);
assert.match(orchestrator, /NOT_RUN/);
assert.doesNotMatch(orchestrator, /com\.dylibso\.chicory|WasmiBridge/,
  "orchestrator must not load either engine");
assert.match(chicoryActivity, /ByteBufferMemory/);
assert.match(wasmiActivity, /WasmiBridge/);
assert.match(orchestrator, /Build\.VERSION\.SDK_INT >= Build\.VERSION_CODES\.Q/,
  "Android 10+ report export must use the system Downloads collection");
assert.match(orchestrator, /MediaStore\.Downloads\.EXTERNAL_CONTENT_URI/,
  "Downloads writes must originate from the trusted system collection");
assert.match(orchestrator, /contentResolver\.insert\(collection, values\)/,
  "the app must create its own Downloads destination instead of resolving an arbitrary Intent URI");
assert.match(orchestrator, /contentResolver\.openOutputStream\(uri, "w"\)/,
  "the output stream must use only the URI returned by the trusted MediaStore insert");
assert.match(orchestrator, /MediaStore\.MediaColumns\.IS_PENDING/,
  "Downloads export must remain unpublished until the report is fully written");
assert.match(orchestrator, /Environment\.DIRECTORY_DOWNLOADS/,
  "Android 10+ exports must use the Downloads/NINO directory");
assert.match(orchestrator, /getExternalFilesDir\(Environment\.DIRECTORY_DOCUMENTS\)/,
  "older Android versions must use app-specific Documents storage without broad storage access");
assert.doesNotMatch(orchestrator, /ACTION_CREATE_DOCUMENT|data\?\.data|isSafeExportUri|Paths\.get/,
  "report export must never pass an externally supplied document URI to ContentResolver");
assert.doesNotMatch(wasmiActivity, /ChicoryBenchmarkActivity/, "Wasmi process must not load Chicory classes");
assert.match(rust, /wasmi/);
assert.match(rust, /Module::new/);
assert.match(rust, /Linker/);
assert.match(rust, /include_str!\("\.\.\/\.\.\/src\/main\/assets\/fixture\.hex"\)/);
assert.match(rust, /MAX_ITERATIONS_PER_SAMPLE/);
assert.match(rust, /checksum_mismatch/);

const workflow = read(".github/workflows/android.yml");
assert.match(workflow, /:wasm-benchmark:assembleDebug/);
assert.match(workflow, /name: nino-wasm-benchmark-apk/);
assert.match(workflow, /cargo test --manifest-path android\/wasm-benchmark\/native-wasmi\/Cargo.toml/);
assert.match(workflow, /node tools\/test\/wasm-benchmark\.test\.js/);

const roles = JSON.parse(read("tools/file-roles.json"));
for (const name of [
  "android/wasm-benchmark/README.md",
  "android/wasm-benchmark/build.gradle.kts",
  "android/wasm-benchmark/src/main/AndroidManifest.xml",
  "android/wasm-benchmark/src/main/assets/fixture.hex",
  "android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/MainActivity.kt",
  "android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/ChicoryBenchmarkActivity.kt",
  "android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/WasmiBenchmarkActivity.kt",
  "android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/WasmiBridge.kt",
  "android/wasm-benchmark/src/main/java/app/nino/wasmbenchmark/BenchmarkContract.kt",
  "android/wasm-benchmark/native-wasmi/Cargo.toml",
  "android/wasm-benchmark/native-wasmi/src/lib.rs",
  "tools/test/wasm-benchmark.test.js",
]) assert.ok(roles[name], "missing file role: " + name);

console.log("NINO isolated Android WASM benchmark contract: PASS");
