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

// 夜间构建只覆盖展示版本名，versionCode 仍由产品版本推导；正式构建留空即使用产品版本。
val buildVersionName =
    System.getenv("KCQ_VERSION_NAME")?.trim()?.takeIf { it.isNotEmpty() } ?: productVersion

// 发布签名只从环境变量读取；缺失时仍可本地构建，但 CI 的 Android 构建步骤会显式拒绝。
val signingKeystoreFile = System.getenv("KCQ_KEYSTORE_FILE")?.trim().orEmpty()
val signingKeystorePassword = System.getenv("KCQ_KEYSTORE_PASSWORD").orEmpty()
val signingKeyAlias = System.getenv("KCQ_KEY_ALIAS")?.trim().orEmpty()
val signingKeyPassword = System.getenv("KCQ_KEY_PASSWORD").orEmpty()
val hasReleaseSigning =
    signingKeystoreFile.isNotEmpty() &&
        signingKeystorePassword.isNotEmpty() &&
        signingKeyAlias.isNotEmpty() &&
        signingKeyPassword.isNotEmpty()

android {
    namespace = "com.nebutra.kcq"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.nebutra.kcq"
        // Android 9 起兼容主流在售设备，同时获得较新的系统 WebView 能力。
        minSdk = 28
        targetSdk = 36
        versionCode = productVersionCode
        versionName = buildVersionName
        manifestPlaceholders["appLabel"] = "KCQ"
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(signingKeystoreFile)
                storePassword = signingKeystorePassword
                keyAlias = signingKeyAlias
                keyPassword = signingKeyPassword
                storeType = "PKCS12"
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
            if (hasReleaseSigning) signingConfig = signingConfigs.getByName("release")
        }
        create("nightly") {
            initWith(getByName("release"))
            applicationIdSuffix = ".nightly"
            manifestPlaceholders["appLabel"] = "KCQ Nightly"
            if (hasReleaseSigning) signingConfig = signingConfigs.getByName("release")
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
    // OkHttp：宿主网络层代发 HTTP 请求与 SSE 长连接，避免 WebView 直连局域网明文端点。
    implementation("com.squareup.okhttp3:okhttp:4.12.0")

    testImplementation("junit:junit:4.13.2")
    // JVM 单测使用真实 org.json 实现，避免 Android stub 无法验证协议编解码。
    testImplementation("org.json:json:20240303")
}
