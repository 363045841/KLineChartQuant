// 唯一 Android 应用模块：只承载系统 WebView，业务 UI 全部来自 assets/web 下的 Vue 产物。
plugins {
    id("com.android.application")
    id("org.jlleitschuh.gradle.ktlint")
}

// 版本号唯一来源是主包 packages/vue/package.json；versionCode 由语义化版本推导，不单独维护编号。
val productVersion =
    Regex("\"version\"\\s*:\\s*\"([^\"]+)\"")
        .find(rootProject.file("../../vue/package.json").readText())
        ?.groupValues
        ?.get(1)
        ?: error("Cannot read version from packages/vue/package.json")
val productVersionParts =
    productVersion.split(".").map { part ->
        part.toIntOrNull() ?: error("Unsupported product version format: $productVersion")
    }
require(productVersionParts.size == 3) { "Unsupported product version format: $productVersion" }
val productVersionCode =
    productVersionParts[0] * 10_000 + productVersionParts[1] * 100 + productVersionParts[2]

android {
    namespace = "com.nebutra.kcq"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.nebutra.kcq"
        // Android 9 起兼容主流在售设备，同时获得较新的系统 WebView 能力。
        minSdk = 28
        targetSdk = 36
        versionCode = productVersionCode
        versionName = productVersion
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
    // JVM 单测使用真实 org.json 实现，避免 Android stub 无法验证协议编解码。
    testImplementation("org.json:json:20240303")
}
