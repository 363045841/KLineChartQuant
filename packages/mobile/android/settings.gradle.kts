// 单模块 Android 应用工程；Vue 构建产物由 packages/mobile/scripts/sync-web.mjs 同步到 assets/web。
// 国内网络优先走华为云镜像，google() / mavenCentral() 保留为官方兜底。
pluginManagement {
    repositories {
        maven { url = uri("https://repo.huaweicloud.com/repository/maven/") }
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        maven { url = uri("https://repo.huaweicloud.com/repository/maven/") }
        google()
        mavenCentral()
    }
}

rootProject.name = "kcq-mobile"
include(":app")
