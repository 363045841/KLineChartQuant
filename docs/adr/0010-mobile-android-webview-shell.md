# 0010. Mobile：Android 原生 WebView 外壳承载完整 Vue 工作台

- Status: Accepted
- Date: 2026-12-27
- Deciders: 363045841（owner）

## Context

Core 需要 `HTMLElement` 容器与 Canvas / WebGL / WebGPU 上下文，React Native 没有 DOM；移动端要在不重写渲染引擎（ADR 0008 决策 2）的前提下运行图表与完整工作台。Web 与 Desktop 已共用 Vue 产品 UI（ADR 0011 方案 C），`packages/mobile` 的宿主形态决定移动端是否维护第二套 UI。

初版提案（2026-10-09）选择 Expo DOM component 在 WebView 内只挂载直连 Core 的 `KLineChart`，由 Expo 负责打包与 props 序列化。该方案的 spike 只覆盖 iOS 模拟器与 Expo Go 开发模式，真机 60 FPS、内存与发布构建冷启动的退出标准未关闭，且需要额外维护 Expo / React Native 第二套 UI 与桥接序列化。

| 方案 | 优点 | 代价 |
| --- | --- | --- |
| A. 原生外壳 + 系统 WebView 承载完整 Vue 工作台（采用） | 完整复用 Vue 工作台与 Core，单份 UI；原生侧只做宿主能力 | 需要外壳消息桥、宿主网络与安全区/全屏/返回键协议；WebView 冷启动与内存成本 |
| B. Expo + DOM component 只挂载图表 | 原生导航与列表；图表直连 Core | 两套 UI 与桥接层；Expo / Metro / Babel 链路约束；spike 退出标准未关闭 |
| C. React Native 原生渲染（如 Skia）重写图表 | 无 WebView | 重写渲染引擎，违反 ADR 0008 决策 2 |

## Decision

采用 A：`packages/mobile` 是 Android 原生外壳，业务 UI、图表、Agent 与数据请求全部留在 Vue 工作台。外壳能力契约见 [移动端宿主外壳能力与图表满屏框架](../design/platform/mobile-host-shell.md) 与 [移动端宿主安全区](../design/platform/mobile-safe-area.md)。

1. **原生外壳**：`packages/mobile/android` 是单个 Kotlin `:app` 模块，`MainActivity` 用系统 `WebView` 承载 Vue 工作台产物（`assets/web`），经 `WebViewAssetLoader` 在 `https://appassets.androidplatform.net` 安全来源下加载；不引入 Jetpack Compose，不建立第二套业务 UI 或状态。
2. **宿主网络代发**：WebView 保持 `MIXED_CONTENT_NEVER_ALLOW`；行情数据源的 HTTP 与 SSE 请求由 Kotlin 宿主网络层（OkHttp）代发，`HostNetworkPolicy` 只放行本地网络 HTTP 地址与合法 HTTPS，禁止重定向与凭据。Web 侧经 `window.kcqShell` 消息桥使用同一份 `HostNetworkRuntime`，浏览器适配器保持原生 `fetch` / `EventSource`。
3. **单一宿主所有权**：安全区、全屏与返回键由 Android 宿主独占状态；Web 侧通过统一 `HostShell` 契约请求与订阅，不读取 `env(safe-area-inset-*)`，不按平台分支。Kotlin 的 `isFullscreen` 是 Android 端唯一状态源，Web 仅在收到完整状态快照后更新。
4. **受限消息桥**：`ShellBridge` 用 `addWebMessageListener` 注册 `kcqShell`，只接受主框架且来源为 `appassets` 的消息，不使用全局 `addJavascriptInterface`；协议为带版本号的 JSON（当前 v2），双端校验版本与字段类型，非法消息直接忽略。
5. **版本与发布**：Android `versionName` 读取 `packages/vue/package.json` 的 `version`，`versionCode` 由语义化版本推导；Nightly 使用独立 `applicationId` 后缀与显示名，可与正式版并存；签名只从环境变量读取并由 CI 构建 Nightly / Release APK。
6. **取代范围**：本决策取代 ADR 0011 中「Mobile 用 Expo + React Native」的宿主前提（ADR 0011 关于 Web 与 Desktop 保持 Vue 的决策不受影响），并取代 ADR 0008 推进表中 P3 / P4 的 Expo 路线。

## Consequences

- 移动端 UI 与 Desktop / Web 共用同一份 Vue 实现，改动同步生效；`packages/mobile` 只保留 Kotlin 外壳、同步脚本与 Gradle 配置。
- 需要持续维护外壳协议、宿主网络策略与安全区 / 全屏 / 返回键边界；WebView 冷启动与内存属于平台成本，优化落在宿主层。
- iOS 暂不提供宿主；未来新增 iOS 宿主时复用同一 `HostShell` / `HostNetworkRuntime` 契约与 Vue 产物，不改变业务 UI 归属。
- React 直连能力（ADR 0009）不再服务于 Expo DOM component，仍用于自建外围 UI 的宿主与未来的 React 产品 UI。
- 验证：Vue 测试覆盖 Android 宿主全屏与网络适配器、握手、协议校验与释放；Kotlin JVM 单测覆盖 `SafeAreaPolicy`、`ShellProtocol`、`SseEventParser`、`HostNetworkPolicy` 与 `ShellUrlPolicy`；Android 侧由 ktlint 与 Gradle `check` 约束。
