// Verify that Android pipeline changes trigger the production APK job after merge.
// Run: node tools/test/android-ci-trigger.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const primary = fs.readFileSync(path.join(root, '.github/workflows/android.yml'), 'utf8');
const mirror = fs.readFileSync(path.join(root, 'android/ci/android.yml'), 'utf8');
assert.strictEqual(primary, mirror, 'the two Android workflow copies must remain byte-for-byte identical');

const planLine = primary.split('\n').find(line =>
  line.includes('git diff --name-only "$BEFORE" "$GITHUB_SHA" | grep -qE'));
assert.ok(planLine, 'push build planner must inspect the before/after changed-file list');
const match = planLine.match(/grep -qE '([^']+)'/);
assert.ok(match, 'planner must use a single-quoted extended regular expression');
const changedPath = new RegExp(match[1]);

const shouldBuild = [
  'android/app/src/main/java/app/nino/MainActivity.kt',
  'android/build.gradle',
  'android/settings.gradle',
  'android/gradle/wrapper/gradle-wrapper.properties',
  'android/ci/android.yml',
  '.github/workflows/android.yml',
  'tools/ci/build-apk.sh',
  'tools/ci/build-mim-blood.sh',
  'tools/ci-gate.sh',
  'tools/check.js',
  'tools/test/apk-compat.test.sh',
  'tools/test/signing-gate.test.sh'
];
for (const file of shouldBuild) {
  assert.ok(changedPath.test(file), 'must trigger APK build for ' + file);
}

const nonAndroidPipelinePaths = [
  'android/signing/release-key.jks',
  'chat.html',
  'mim/engine/37-thinker.js',
  'tools/test/web.test.js',
  '.github/workflows/android-sim.yml'
];
for (const file of nonAndroidPipelinePaths) {
  assert.ok(!changedPath.test(file), 'must stay outside the Android-pipeline classifier: ' + file);
}

const pushPaths = primary.match(/    paths:\n([\s\S]*?)\n\nconcurrency:/);
assert.ok(pushPaths, 'push path filter must exist');
for (const glob of ["'**'", "'.github/workflows/android.yml'"]) {
  assert.ok(pushPaths[1].includes(glob), 'push filter must include ' + glob);
}
for (const excluded of ["'!**/*.zip'", "'!android/signing/**'", "'!.github/workflows/**'"]) {
  assert.ok(pushPaths[1].includes(excluded), 'push filter must exclude ' + excluded);
}
assert.ok(!changedPath.test('mim/engine/37-thinker.js'), 'web-only code stays outside the Android-pipeline classifier; APK remains mandatory');

const planStart = primary.indexOf('  plan:');
const planEnd = primary.indexOf('\n  web:\n', planStart);
assert.ok(planStart >= 0 && planEnd > planStart, 'workflow must have a bounded build planner');
const plan = primary.slice(planStart, planEnd);
assert.ok(plan.includes('APK=true'), 'APK must be enabled for every workflow event');
assert.ok(!plan.includes('APK=false'), 'no workflow event may disable the mandatory APK build');
assert.ok(plan.includes('if [ "$EVENT" = "pull_request" ]; then\n            WEB=false'), 'PR runs must skip OTA only, not APK');

// APKs may embed only an actually trained MiM GGUF with verifiable training lineage.
// A pretrained base model must never be relabelled or silently substituted as trained MiM.
assert.ok(primary.includes('Embed only a verified trained MiM model (never a base-model fallback)'), 'APK workflow must distinguish trained MiM weights from base models');
assert.ok(primary.includes('item.get("role") == "mim-trained"'), 'APK workflow must select only explicit trained MiM releases');
assert.ok(primary.includes('training_proof') && primary.includes('weights_changed') && primary.includes('optimizer_steps'), 'APK workflow must require evidence that training changed weights');
assert.ok(primary.includes('dataset_sha256') && primary.includes('initial_trainable_sha256') && primary.includes('trained_trainable_sha256'), 'APK workflow must pin dataset and before/after weight fingerprints');
assert.ok(primary.includes('No verified trained MiM GGUF exists yet'), 'APK workflow must skip embedding rather than fall back to a pretrained base model');
assert.ok(!primary.includes('native:qwen3-0.6b:q8_0'), 'APK workflow must not hard-code a pretrained Qwen base as trained MiM');
assert.ok(primary.includes('model["sha256"]') && primary.includes('model["bytes"]'), 'APK workflow must verify trained model size and SHA-256 before packaging');
assert.ok(primary.includes('android/app/src/main/assets/models'), 'verified trained model must be staged under Android assets/models');
const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle.kts'), 'utf8');
assert.ok(gradle.includes('noCompress += "gguf"'), 'GGUF model asset must not be recompressed by APK packaging');
const nativeLlm = fs.readFileSync(path.join(root, 'android/app/src/main/java/app/nino/NinoLlm.kt'), 'utf8');
assert.ok(nativeLlm.includes('ctx.assets.open("models/${spec.file}")'), 'native runtime must materialize bundled model assets');
assert.ok(nativeLlm.includes('bundledHash != spec.sha256'), 'native runtime must verify the bundled model before activation');
console.log('Android CI trigger and MiM APK model-embedding contract: PASS');
