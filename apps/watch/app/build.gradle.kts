plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// The phone and watch apps only see each other when they share the application id AND the signing
// certificate. Phone builds are signed with the keystore `expo prebuild` puts here.
val phoneKeystore = rootProject.file("../mobile/android/app/debug.keystore")

android {
    namespace = "com.tahak.watch"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.tahak.app"
        minSdk = 30 // Wear OS 3, the Galaxy Watch4 and newer
        targetSdk = 35
        // Above any phone versionCode, so the two APKs never clash in one store listing.
        versionCode = 1_000_002
        versionName = "0.1.1"
    }

    signingConfigs {
        getByName("debug") {
            if (phoneKeystore.exists()) {
                storeFile = phoneKeystore
                storePassword = "android"
                keyAlias = "androiddebugkey"
                keyPassword = "android"
            } else {
                logger.warn("apps/mobile/android is missing: this watch build will not pair with the phone app. Run `npx expo prebuild` there first.")
            }
        }
        // Tahak's private key, as in apps/mobile/plugins/withReleaseSigning.js.
        System.getenv("TAHAK_KEYSTORE")?.let { path ->
            create("tahak") {
                storeFile = file(path)
                storePassword = System.getenv("TAHAK_KEYSTORE_PASSWORD")
                keyAlias = "tahak"
                keyPassword = System.getenv("TAHAK_KEYSTORE_PASSWORD")
            }
        } ?: logger.warn("TAHAK_KEYSTORE is not set: release builds use the public debug key. Do not publish them.")
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("tahak") ?: signingConfigs.getByName("debug")
            isMinifyEnabled = false
        }
    }
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.wear.compose:compose-foundation:1.6.2")
    implementation("androidx.wear:wear:1.3.0")
    implementation("androidx.wear:wear-ongoing:1.1.0")
    implementation("androidx.wear:wear-phone-interactions:1.1.1")
    // Keep the same version as apps/mobile/modules/tahak-watch.
    implementation("com.google.android.gms:play-services-wearable:19.0.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.2")
    constraints {
        // Play services brings in 1.0, which breaks the notification permission request.
        implementation("androidx.fragment:fragment:1.8.9")
    }
    testImplementation("junit:junit:4.13.2")
    // Android's org.json is only a stub in unit tests.
    testImplementation("org.json:json:20250517")
}
