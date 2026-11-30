plugins {
    id("com.android.application") version "8.11.1"
    id("org.jetbrains.kotlin.android") version "2.2.0"
    id("com.meta.spatial.plugin") version "0.15.0"
}

val studyAssetsDir = layout.buildDirectory.dir("generated/studyAssets")
val studyAssets = tasks.register<Sync>("prepareStudyAssets") {
    into(studyAssetsDir)
    from("../surfaces")
    from("../../../public/content/plates/hess/plate.jpg")
    from("../../../public/content/demo/profiles.webp")
    from("../../../public/content/ui/painting-tools.png")
}

android {
    namespace = "books.better.studies"
    compileSdk = 35
    defaultConfig {
        applicationId = "books.better.studies"
        minSdk = 34
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
        ndk { abiFilters += "arm64-v8a" }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(studyAssetsDir)
    packaging { resources.excludes.add("META-INF/LICENSE") }
}

tasks.named("preBuild").configure { dependsOn(studyAssets) }

dependencies {
    implementation("com.meta.spatial:meta-spatial-sdk-vr:0.15.0")
    implementation("com.meta.spatial:meta-spatial-sdk-toolkit:0.15.0")
}

spatial { allowUsageDataCollection.set(false) }
