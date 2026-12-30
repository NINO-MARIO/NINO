plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val ksPath: String? = System.getenv("NINO_KEYSTORE")

// Passed by CI (-PninoRepo=owner/name -PninoVersionCode=N -PninoVersionName=x.y.z). Local builds fall back to the defaults.
// ninoRepo pins over-the-air updates to this repository; when empty the web layer must supply it.
val ninoRepo: String = (project.findProperty("ninoRepo") as String?)
    ?.takeIf { Regex("^[A-Za-z0-9._-]{1,100}/[A-Za-z0-9._-]{1,100}$").matches(it) } ?: ""
val ninoCode: Int = (project.findProperty("ninoVersionCode") as String?)?.toIntOrNull() ?: 2900
val ninoName: String = (project.findProperty("ninoVersionName") as String?)
    ?.takeIf { Regex("^[0-9A-Za-z._+-]{1,32}$").matches(it) } ?: "1.0.0"

android {
    namespace = "app.nino"
    // One APK: compile against API 35 while keeping targetSdk 34 behavior for API 34/35 devices.
    compileSdk = 35
    ndkVersion = "27.2.12479018"

    defaultConfig {
        applicationId = "app.nino"
        minSdk = 26
        targetSdk = 34
        versionCode = ninoCode
        versionName = ninoName
        buildConfigField("String", "NINO_REPO", "\"$ninoRepo\"")
        // false ในแอปจริง; build type "sim" ตั้งเป็น true (Flux-Sim: ปิด OTA เพื่อให้ผลทดสอบซ้ำได้)
        buildConfigField("boolean", "SIM", "false")
        buildConfigField("boolean", "RUST_HTTP", "false")
        manifestPlaceholders["launcherCategory"] = "android.intent.category.LAUNCHER"
        manifestPlaceholders["ndsLauncherCategory"] = "android.intent.category.LAUNCHER"
        manifestPlaceholders["mimLauncherCategory"] = "android.intent.category.LAUNCHER"
        // หมวดหน้าแรก: ประกาศ HOME เพื่อให้ NINO ปรากฏเป็นตัวเลือกหน้าแรก (ผู้ใช้เลือกเองบนเครื่อง ไม่ตั้งอัตโนมัติ)
        manifestPlaceholders["homeCategory"] = "android.intent.category.HOME"
        ndk { abiFilters += listOf("arm64-v8a") }
    }

    buildFeatures {
        buildConfig = true
    }

    // GGUF is a large, already-quantized model. Keep it uncompressed in the APK
    // so packaging does not waste CPU/time recompressing it; NinoLlm copies it
    // from AssetManager to app-private storage and verifies its SHA-256 on first use.
    androidResources {
        noCompress += "gguf"
    }

    signingConfigs {
        if (ksPath != null && File(ksPath).exists()) {
            create("nino") {
                storeFile = File(ksPath)
                storePassword = System.getenv("NINO_KS_PASS")
                keyAlias = System.getenv("NINO_KEY_ALIAS")
                keyPassword = System.getenv("NINO_KEY_PASS")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            buildConfigField("boolean", "RUST_HTTP", "true")
            signingConfig = signingConfigs.findByName("nino")
        }
        // Flux-Sim: แอปแยกที่ติดตั้งคู่กับแอปจริงได้ (applicationId ต่างกัน = ที่เก็บข้อมูลคนละชุด)
        // ใช้ debug signing และไม่แตะกุญแจ nino. ไม่ใช้ product flavor เพราะจะเปลี่ยน output ของ assembleRelease
        create("sim") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".sim"
            versionNameSuffix = "-sim"
            buildConfigField("boolean", "SIM", "true")
            manifestPlaceholders["launcherCategory"] = "android.intent.category.DEFAULT"
            manifestPlaceholders["ndsLauncherCategory"] = "android.intent.category.DEFAULT"
            manifestPlaceholders["mimLauncherCategory"] = "android.intent.category.DEFAULT"
            manifestPlaceholders["homeCategory"] = "android.intent.category.HOME"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

/*
 * The production APK embeds the same first-party web tree that is published as OTA.
 * Verify the Library Reader stylesheet is present in that embedded tree whenever the
 * CI packaging step has prepared it; local native-only builds without a web tree remain valid.
 */
val verifyNinoReaderAssets by tasks.registering {
    doLast {
        val webRoot = file("src/main/assets/web")
        if (webRoot.exists()) {
            val readerCss = file("src/main/assets/web/css/knowledge-reader.css")
            val chatHtml = file("src/main/assets/web/chat.html")
            check(readerCss.isFile && readerCss.length() >= 1024L) {
                "NINO Library Reader stylesheet is missing from the embedded web assets"
            }
            check(chatHtml.isFile && chatHtml.readText().contains("./css/knowledge-reader.css")) {
                "NINO chat.html does not load the bundled Library Reader stylesheet"
            }
        } else {
            logger.lifecycle("Embedded web tree not present; skipping packaged reader asset verification for local build")
        }
    }
}
tasks.named("preBuild").configure {
    dependsOn(verifyNinoReaderAssets)
}

dependencies {
    releaseImplementation("org.rustls:rustls-platform-verifier")
    testImplementation("junit:junit:4.13.2")
    implementation("androidx.webkit:webkit:1.11.0")
    // WindowCompat / WindowInsetsControllerCompat: hide the system bars while the game is open (MainActivity.syncImmersive)
    implementation("androidx.core:core:1.13.1")
    // Media3: เล่นเพลงไฟล์ในเครื่องเบื้องหลัง (PlaybackService, LocalAudio)
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-session:1.4.1")
}


// Rust native transport is packaged only in the production APK. Debug and Flux-Sim
// deliberately keep the Java transport fallback so local JVM/emulator workflows stay usable.
abstract class RustlsPlatformVerifierVersion : ValueSource<String, RustlsPlatformVerifierVersion.Params> {
    interface Params : ValueSourceParameters {
        val lockFile: RegularFileProperty
    }

    override fun obtain(): String {
        val lockFile = parameters.lockFile.get().asFile
        check(lockFile.isFile) {
            "Cargo.lock is missing. Run cargo generate-lockfile --manifest-path android/native-http/Cargo.toml before assembleRelease."
        }
        val lines = lockFile.readLines()
        val index = lines.indexOfFirst { it.trim() == "name = \"rustls-platform-verifier-android\"" }
        check(index >= 0) { "rustls-platform-verifier-android is missing from Cargo.lock" }
        return lines.drop(index + 1)
            .firstOrNull { it.trimStart().startsWith("version = ") }
            ?.substringAfter('"')
            ?.substringBefore('"')
            ?.takeIf { it.isNotBlank() }
            ?: error("Could not read the Android rustls-platform-verifier version from Cargo.lock")
    }
}

val rustlsPlatformVerifierVersion = providers.of(RustlsPlatformVerifierVersion::class.java) {
    parameters.lockFile.set(rootProject.layout.projectDirectory.file("native-http/Cargo.lock"))
}

configurations.configureEach {
    resolutionStrategy.eachDependency {
        if (requested.group == "org.rustls" && requested.name == "rustls-platform-verifier") {
            useVersion(rustlsPlatformVerifierVersion.get())
            because("the Kotlin verifier artifact must match rustls-platform-verifier-android in Cargo.lock")
        }
    }
}


val nativeHttpDir = rootProject.file("native-http")

val rustlsCargoMetadata = providers.exec {
    workingDir = nativeHttpDir
    commandLine("cargo", "metadata", "--format-version", "1")
}.standardOutput.asText

val verifyRustlsAndroidDependency by tasks.registering {
    inputs.file(rootProject.file("native-http/Cargo.toml"))
    inputs.file(rootProject.file("native-http/Cargo.lock"))
    doLast {
        val metadata = groovy.json.JsonSlurper().parseText(rustlsCargoMetadata.get()) as Map<*, *>
        val packages = metadata["packages"] as? List<*> ?: error("cargo metadata returned no package list")
        val shim = packages.filterIsInstance<Map<*, *>>()
            .firstOrNull { it["name"] == "rustls-platform-verifier-android" }
            ?: error("Cargo did not resolve rustls-platform-verifier-android")
        val shimVersion = shim["version"] as? String ?: error("Cargo shim version missing")
        val lockVersion = rustlsPlatformVerifierVersion.get()
        check(shimVersion == lockVersion) {
            "Cargo metadata shim version $shimVersion does not match Cargo.lock version $lockVersion"
        }
        val manifest = File(shim["manifest_path"] as? String ?: error("Cargo shim manifest path missing"))
        check(manifest.isFile) { "Cargo shim manifest does not exist: $manifest" }
    }
}

val rustHttpJniLibs = layout.buildDirectory.dir("generated/rust-jniLibs/main")
android.sourceSets.getByName("main").jniLibs.srcDir(rustHttpJniLibs)

val buildRustHttp by tasks.registering(Exec::class) {
    val manifest = nativeHttpDir.resolve("Cargo.toml")
    inputs.files(fileTree(nativeHttpDir))
    outputs.dir(rustHttpJniLibs)
    workingDir = nativeHttpDir
    dependsOn(verifyRustlsAndroidDependency)
    doFirst {
        check(manifest.isFile) { "Rust HTTP Cargo.toml is missing: $manifest" }
        check(nativeHttpDir.resolve("Cargo.lock").isFile) {
            "Rust HTTP Cargo.lock is missing; generate it before building the Android release APK."
        }
        rustHttpJniLibs.get().asFile.mkdirs()
    }
    commandLine(
        "cargo", "ndk", "-t", "arm64-v8a",
        "-o", rustHttpJniLibs.get().asFile.absolutePath,
        "build", "--release", "--locked"
    )
}

// The generated JNI folder is an output of buildRustHttp. Gradle first
// snapshots it in mergeReleaseJniLibFolders, so that task must also depend on
// the producer (depending only on mergeReleaseNativeLibs is too late).
tasks.matching {
    it.name == "mergeReleaseJniLibFolders" || it.name == "mergeReleaseNativeLibs"
}.configureEach {
    dependsOn(buildRustHttp)
}
