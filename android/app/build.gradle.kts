plugins {
    id("com.android.application")
}

// Release signing comes from CI secrets; without them (forks, local builds) the debug key is used.
val ksPath: String? = System.getenv("OT_KEYSTORE")

android {
    namespace = "dev.mainstein.openticker"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        applicationId = "dev.mainstein.openticker"
        minSdk = 26
        targetSdk = 36
        // Kept as plain literals so app stores (F-Droid) can read them.
        // versionCode = major * 10000 + minor * 100 + patch; CI checks that the two agree.
        versionCode = 10102
        versionName = "1.1.2"
        // Builds that are not releases get a suffix such as "-dev.42".
        System.getenv("OT_VERSION_SUFFIX")?.let { versionNameSuffix = it }
        // The site's address: its pages ship in the app, its data comes from here.
        val siteHost = System.getenv("OT_SITE_HOST") ?: "open-ticker.pages.dev"
        buildConfigField("String", "SITE_HOST", "\"$siteHost\"")
        manifestPlaceholders["siteHost"] = siteHost
    }

    signingConfigs {
        if (ksPath != null) {
            create("release") {
                storeFile = file(ksPath)
                storePassword = System.getenv("OT_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("OT_KEY_ALIAS")
                keyPassword = System.getenv("OT_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName(if (ksPath != null) "release" else "debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
    // Do not embed the dependency list (a signed blob anyone can read) in the APK.
    dependenciesInfo { includeInApk = false; includeInBundle = false }
}

