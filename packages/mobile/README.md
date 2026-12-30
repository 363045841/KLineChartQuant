# @363045841yyt/klinechart-mobile

KCQ 移动端原生外壳。Android 版是一个 Kotlin 应用，承载系统 `WebView`；完整 Vue 工作台作为本地 Web 产物打进 `assets/web`，在 `https://appassets.androidplatform.net` 安全来源下运行。行情数据源的 HTTP 与 SSE 请求由 Kotlin 宿主网络层代发，因此 WebView 仍保持禁止混合内容，明文只发生在原生传输层并受本地网络地址策略约束。

## 环境

- JDK 17+（本机使用 JDK 25）
- Android SDK 命令行工具 + `platform-tools`、`platforms;android-36`、`build-tools;36.1.0`
- 不需要 Android Studio，也不需要 Jetpack Compose
- 真机开启 USB 调试，`adb devices` 能看到设备

## 常用命令

在仓库根目录执行：

```bash
# 构建 Vue 预览产物并同步到 Android assets
pnpm --filter @363045841yyt/klinechart-mobile build:web

# 构建 debug APK
pnpm --filter @363045841yyt/klinechart-mobile android:build

# 构建签名的夜间 / 正式 APK（需签名环境变量）
pnpm --filter @363045841yyt/klinechart-mobile android:build:nightly
pnpm --filter @363045841yyt/klinechart-mobile android:build:release

# 安装到已连接真机
pnpm --filter @363045841yyt/klinechart-mobile android:install

# 代码规范 / Lint / 单元测试 / 总检查
pnpm --filter @363045841yyt/klinechart-mobile android:lint
pnpm --filter @363045841yyt/klinechart-mobile android:test
pnpm --filter @363045841yyt/klinechart-mobile android:check
```

APK 输出路径：
- debug：`android/app/build/outputs/apk/debug/app-debug.apk`
- nightly：`android/app/build/outputs/apk/nightly/app-nightly.apk`
- release：`android/app/build/outputs/apk/release/app-release.apk`

Android 的 `versionName` 默认读取主包 `packages/vue/package.json` 的 `version`，`versionCode` 由该语义化版本自动推导，不单独维护移动端版本号；夜间构建可通过 `KCQ_VERSION_NAME` 覆盖 `versionName`。Nightly 使用独立应用包名 `com.nebutra.kcq.nightly` 与名称 `KCQ Nightly`，可与正式版同时安装。

CI 发布构建使用以下环境变量读取签名信息：`KCQ_KEYSTORE_FILE`、`KCQ_KEYSTORE_PASSWORD`、`KCQ_KEY_ALIAS`、`KCQ_KEY_PASSWORD`。本地构建 Release/Nightly 前也需提供同一组变量，否则输出未签名 APK。

安全区由 Android 宿主独占：外壳把系统栏、刘海与键盘折算为 WebView 内容视口的 padding 并把对应 insets 清零后交给子树，Web 业务 UI 不再读取 `env(safe-area-inset-*)`。全屏由宿主通过 `SystemUiController` 切换系统栏，并经由 `ShellBridge` 的 `kcqShell` 消息桥与 Web 同步状态；同一消息桥的协议 v2 还承载宿主网络命令与回执，Kotlin 用 OkHttp 代发 HTTP 与 SSE，`HostNetworkPolicy` 只放行本地网络 HTTP 地址与合法 HTTPS。设计约定见 `docs/design/platform/mobile-safe-area.md` 与 `docs/design/platform/mobile-host-shell.md`。

## 结构

- `android/`：Gradle 工程（单 `:app` 模块）
- `android/app/src/main/java/com/nebutra/kcq/MainActivity.kt`：WebView 宿主入口
- `android/app/src/main/java/com/nebutra/kcq/SafeAreaPolicy.kt`：系统栏、刘海、键盘与全屏模式的安全区策略
- `android/app/src/main/java/com/nebutra/kcq/SystemUiController.kt`：沉浸式系统栏显隐控制
- `android/app/src/main/java/com/nebutra/kcq/ShellBridge.kt`：仅限本地来源的 WebView 消息桥
- `android/app/src/main/java/com/nebutra/kcq/ShellProtocol.kt`：外壳协议 v2 校验与编码
- `android/app/src/main/java/com/nebutra/kcq/HostNetwork.kt`：Kotlin 宿主网络层（OkHttp 代发 HTTP 与 SSE）
- `android/app/src/main/java/com/nebutra/kcq/HostNetworkPolicy.kt`：宿主网络地址策略（本地网络 HTTP 与 HTTPS）
- `android/app/src/main/java/com/nebutra/kcq/SseEventParser.kt`：SSE 行解析与事件组装
- `android/app/src/main/java/com/nebutra/kcq/web/ShellUrlPolicy.kt`：本地来源与外部链接判定
- `android/app/src/main/assets/web/`：同步生成的 Vue 产物（不提交）
- `scripts/sync-web.mjs`：同步 `packages/vue/preview/dist`
