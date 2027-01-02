plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val nativeLibs = layout.buildDirectory.dir("generated/wasmi-jniLibs/main")
val nativeCrate = layout.projectDirectory.dir("native-wasmi").asFile

android {
    namespace = "app.nino.wasmbenchmark"
    compileSdk = 35
    ndkVersion = "27.2.12479018"

    defaultConfig {
        applicationId = "app.nino.wasmbenchmark"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "0.1.0"
        ndk { abiFilters += listOf("arm64-v8a") }
        buildConfigField(
            "String",
            "SOURCE_SHA",
            "\"${System.getenv("GITHUB_SHA")?.takeIf { it.matches(Regex("^[0-9a-f]{40}$")) } ?: "local"}\""
        )
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("com.dylibso.chicory:runtime:1.7.5")
}

android.sourceSets.getByName("main").jniLibs.srcDir(nativeLibs)

val buildWasmiBenchmark by tasks.registering(Exec::class) {
    inputs.files(fileTree(nativeCrate) { exclude("target/**") })
    outputs.dir(nativeLibs)
    doFirst {
        check(nativeCrate.resolve("Cargo.toml").isFile) { "Wasmi benchmark crate is missing" }
        nativeLibs.get().asFile.mkdirs()
        // cargo-ndk needs the Android Rust std target in every Gradle entry point,
        // including CodeQL's independent build lane (which does not run Android CI setup).
        project.exec {
            commandLine("rustup", "target", "add", "aarch64-linux-android")
        }
        // Keep the native build reproducible in both Android CI and CodeQL's Gradle build.
        val probe = ProcessBuilder("cargo", "ndk", "--version")
            .redirectErrorStream(true)
            .start()
        if (probe.waitFor() != 0) {
            project.exec {
                commandLine("cargo", "install", "cargo-ndk", "--version", "4.1.2", "--locked")
            }
        }
    }
    // cargo-ndk resolves Cargo metadata from its working directory; keep the
    // crate root explicit rather than relying on --manifest-path passthrough.
    workingDir(nativeCrate)
    commandLine(
        "cargo", "ndk", "-t", "arm64-v8a",
        "-o", nativeLibs.get().asFile.absolutePath,
        "build", "--release"
    )
}

tasks.matching {
    it.name == "mergeDebugJniLibFolders" || it.name == "mergeDebugNativeLibs"
}.configureEach {
    dependsOn(buildWasmiBenchmark)
}
