// 唯一 Android 应用模块：只承载系统 WebView，业务 UI 全部来自 assets/web 下的 Vue 产物。
plugins {
    id("com.android.application")
    id("org.jlleitschuh.gradle.ktlint")
}

android {
    namespace = "com.nebutra.kcq"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.nebutra.kcq"
        // Android 9 起兼容主流在售设备，同时获得较新的系统 WebView 能力。
        minSdk = 28
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        // MainActivity 用 BuildConfig.DEBUG 控制 WebView 调试开关。
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// ktlint 沿用仓库根 .editorconfig 的换行与尾空规则，并保持默认 Kotlin 风格。
ktlint {
    android.set(true)
}

dependencies {
    // ComponentActivity：提供 OnBackPressedDispatcher 与 edge-to-edge 系统栏适配。
    implementation("androidx.activity:activity-ktx:1.13.1")
    // WebViewAssetLoader：在安全上下文（https://appassets.androidplatform.net）提供本地 web 产物。
    implementation("androidx.webkit:webkit:1.18.0")

    testImplementation("junit:junit:4.13.2")
}
