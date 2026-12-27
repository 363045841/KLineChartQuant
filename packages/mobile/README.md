# @363045841yyt/klinechart-mobile

KCQ 移动端原生外壳。Android 版是一个 Kotlin 应用，只承载系统 `WebView`；完整 Vue 工作台作为本地 Web 产物打进 `assets/web`，在 `https://appassets.androidplatform.net` 安全来源下运行。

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

# 安装到已连接真机
pnpm --filter @363045841yyt/klinechart-mobile android:install

# 代码规范 / Lint / 单元测试 / 总检查
pnpm --filter @363045841yyt/klinechart-mobile android:lint
pnpm --filter @363045841yyt/klinechart-mobile android:test
pnpm --filter @363045841yyt/klinechart-mobile android:check
```

APK 输出路径：`android/app/build/outputs/apk/debug/app-debug.apk`。

Android 的 `versionName` 直接读取主包 `packages/vue/package.json` 的 `version`，`versionCode` 由该语义化版本自动推导，不单独维护移动端版本号。

安全区由 Android 宿主独占：外壳把系统栏、刘海与键盘折算为 WebView 内容视口的 padding 并把对应 insets 清零后交给子树，Web 业务 UI 不再读取 `env(safe-area-inset-*)`。全屏由宿主通过 `SystemUiController` 切换系统栏，并经由 `ShellBridge` 的 `kcqShell` 消息桥与 Web 同步状态；设计约定见 `docs/design/mobile-safe-area.md` 与 `docs/design/mobile-host-shell.md`。

## 结构

- `android/`：Gradle 工程（单 `:app` 模块）
- `android/app/src/main/java/com/nebutra/kcq/MainActivity.kt`：WebView 宿主入口
- `android/app/src/main/java/com/nebutra/kcq/SafeAreaPolicy.kt`：系统栏、刘海、键盘与全屏模式的安全区策略
- `android/app/src/main/java/com/nebutra/kcq/SystemUiController.kt`：沉浸式系统栏显隐控制
- `android/app/src/main/java/com/nebutra/kcq/ShellBridge.kt`：仅限本地来源的 WebView 消息桥
- `android/app/src/main/java/com/nebutra/kcq/ShellProtocol.kt`：外壳协议 v1 校验与编码
- `android/app/src/main/java/com/nebutra/kcq/web/ShellUrlPolicy.kt`：本地来源与外部链接判定
- `android/app/src/main/assets/web/`：同步生成的 Vue 产物（不提交）
- `scripts/sync-web.mjs`：同步 `packages/vue/preview/dist`
