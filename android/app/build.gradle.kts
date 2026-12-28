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
    compileSdk = 34

    defaultConfig {
        applicationId = "app.nino"
        minSdk = 26
        targetSdk = 34
        versionCode = ninoCode
        versionName = ninoName
        buildConfigField("String", "NINO_REPO", "\"$ninoRepo\"")
        // false ในแอปจริง; build type "sim" ตั้งเป็น true (Flux-Sim: ปิด OTA เพื่อให้ผลทดสอบซ้ำได้)
        buildConfigField("boolean", "SIM", "false")
        manifestPlaceholders["launcherCategory"] = "android.intent.category.LAUNCHER"
        // หมวดหน้าแรก: ประกาศ HOME เพื่อให้ NINO ปรากฏเป็นตัวเลือกหน้าแรก (ผู้ใช้เลือกเองบนเครื่อง ไม่ตั้งอัตโนมัติ)
        manifestPlaceholders["homeCategory"] = "android.intent.category.HOME"
        ndk { abiFilters += listOf("arm64-v8a") }
    }

    buildFeatures {
        buildConfig = true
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
    testImplementation("junit:junit:4.13.2")
    implementation("androidx.webkit:webkit:1.11.0")
    // WindowCompat / WindowInsetsControllerCompat: hide the system bars while the game is open (MainActivity.syncImmersive)
    implementation("androidx.core:core:1.13.1")
    // Media3: เล่นเพลงไฟล์ในเครื่องเบื้องหลัง (PlaybackService, LocalAudio)
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-session:1.4.1")
}
