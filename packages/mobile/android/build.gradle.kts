// Android 原生外壳根构建配置；仅声明插件版本，模块级配置放在 app 模块。
plugins {
    id("com.android.application") version "9.5.3" apply false
    id("org.jlleitschuh.gradle.ktlint") version "15.0.1" apply false
}
