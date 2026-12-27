# 移动端宿主外壳能力与图表满屏框架

## 全屏能力

全屏不是单个图表的私有状态，而是 Web 与宿主之间的统一外壳能力：

- Web 侧由 `packages/vue/src/features/host-shell` 提供 `HostShell` 契约：只读的 `fullscreen`、`fullscreenSupported`，以及绝对状态命令 `setFullscreen(enabled)` / `toggleFullscreen()`。
- `WorkbenchContent` 在应用根部提供唯一实例；独立的 `KLineChart` 没有父级实例时按 `useOrProvideHostShell` 兜底创建。顶部栏、命令面板、底部“更多”与任意数量的图表共享同一份状态，不再各自监听 `fullscreenchange`。
- 适配器选择由运行时环境决定，业务组件不判断 Android：

### 浏览器适配器

- `createBrowserHostShell` 通过 `BrowserFullscreenPort` 使用 `document.documentElement.requestFullscreen()` / `document.exitFullscreen()`。
- 状态唯一来源是 `document.fullscreenElement`，通过 `fullscreenchange` 同步；请求被拒绝或 API 不可用时保持真实状态并关闭能力，不乐观修改 UI。
- `Esc` 或浏览器自身退出全屏时同样通过事件回流。

### Android 适配器

- `createAndroidHostShell` 使用 WebView 注入的 `window.kcqShell` 消息对象，不直接操作 DOM Fullscreen API，也不依赖 UA 判断。
- Kotlin `MainActivity` 拥有唯一全屏状态：`SystemUiController` 用 `WindowInsetsControllerCompat` 隐藏/显示 `systemBars()`，并设置 `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`。
- 全屏状态保存到 `savedInstanceState` 并在 `onResume` 重新应用；渲染进程重建或页面重载后重新挂载桥，由握手快照恢复显示。
- 返回键顺序：先让统一导航层关闭 Web 已有弹层；没有页面层时若处于全屏则先退出全屏；最后才处理普通历史或退出应用。

### 消息桥协议 v1

Kotlin `ShellBridge` 通过 `WebViewCompat.addWebMessageListener` 注册 `kcqShell`，只允许 `https://appassets.androidplatform.net` 来源，不使用全局 `addJavascriptInterface`。消息均为带版本号的 JSON：

| 方向 | 消息 | 说明 |
| --- | --- | --- |
| Web → 宿主 | `{"v":1,"type":"ready"}` | 页面就绪，请求当前完整状态快照 |
| Web → 宿主 | `{"v":1,"type":"fullscreen.set","requestId":"…","enabled":true}` | 绝对状态命令，不使用 toggle |
| 宿主 → Web | `{"v":1,"type":"state","state":{"fullscreen":true},"requestId":"…"}` | 完整状态快照；仅命令回执携带 `requestId` |

两侧都校验版本与字段类型，非法消息直接忽略。Kotlin 是 Android 端唯一状态源；Web 只在收到快照后更新状态，并对同一 pending 目标去重。

## 图表满屏框架

主图不再为移动端复制组件树或第二套布局系统。`KLineChart` 保持同一套 DOM、Grid/Flex 结构与响应式 chrome，只把装饰性框架收敛为 `.chart-wrapper` 上的表面 Token：

- 桌面默认：圆角 `--klc-radius-md`、`1px` 边框、右侧留白、网格 gap。
- `.chart-wrapper--flush`（现有移动端工作台模式 `mobileMenuVisible`）：圆角 `--klc-radius-0`、无边框、无右侧留白、无周边背景缝隙；主图铺满顶部栏与底部 Dock 之间区域。
- 多图窗格共用同一组 Token：满屏时 `1px` 分隔间距与内描边聚焦态，不依赖外框卡片。
- 刘海/挖孔与输入法安全区仍由宿主 `root` padding 提供，与去除装饰性圆角互不混用。

Android 宿主安全区按 `docs/design/mobile-safe-area.md` 的 zeroing 方式把清零后的 insets 交给 WebView，避免与新版 WebView 的 safe-area 产生双倍留白或幽灵 padding。

## 验证

- Vue 单测覆盖两个适配器：初始状态、外部状态回流、请求拒绝/不支持、Android 握手、绝对命令去重、非法协议消息与释放。
- `KLineChart` SSR 测试确认移动端挂 `chart-wrapper--flush`，桌面端不挂。
- Kotlin 单测覆盖安全区普通/全屏策略与协议编解码；Android `check assembleDebug` 通过。
