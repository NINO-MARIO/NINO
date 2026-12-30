plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "app.mim"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.mim"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "0.1.0"
    }
    buildFeatures { buildConfig = false }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint { abortOnError = false; checkReleaseBuilds = false }
    sourceSets.getByName("main").assets.srcDir("../app/src/main/assets")
}
val verifyMiMWorldAssets by tasks.registering {
    doLast {
        val entry = file("../app/src/main/assets/web/mim-world/index.html")
        check(entry.isFile) { "MiM World web assets are missing from the prepared web tree." }
        check(file("../app/src/main/assets/web/mim-world/local-llm.js").isFile) { "MiM local LLM runtime is missing." }
    }
}
tasks.named("preBuild").configure { dependsOn(verifyMiMWorldAssets) }
dependencies { implementation("androidx.webkit:webkit:1.11.0") }
