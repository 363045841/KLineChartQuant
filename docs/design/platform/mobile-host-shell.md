# 移动端宿主外壳能力与图表满屏框架

## 全屏能力

全屏是 Web 与宿主之间的统一外壳能力，不是单个图表的私有状态：

- `packages/vue/src/features/host-shell` 定义 `HostShell`：只读 `fullscreen`、`fullscreenSupported` 与绝对状态命令 `setFullscreen(enabled)` / `toggleFullscreen()`。
- `WorkbenchContent` 在应用根部通过 `provideHostShell()` 创建唯一实例；独立的 `KLineChart` 注入不到父级时按 `useOrProvideHostShell` 创建一份。顶部工具栏、命令面板、移动端底部“更多”和任意数量的图表共享同一状态，业务组件不直接监听 `fullscreenchange`，也不按平台分支。
- 适配器由 `createHostShellRuntime` 选择：存在 `window.kcqShell` 时使用 Android 桥，否则使用浏览器 Fullscreen API。

### 浏览器适配器

`createBrowserHostShell` 依赖 `BrowserFullscreenPort`：`supported` 要求 `document.fullscreenEnabled === true` 且存在 `documentElement.requestFullscreen`；`active` 读取 `document.fullscreenElement !== null`；变化只通过 `fullscreenchange` 回流；`setFullscreen` 调用 `requestFullscreen()` / `exitFullscreen()`，在 Promise 成功或拒绝后都重新读取真实状态。请求被拒绝时保持真实状态与当前能力，不乐观切换 UI；API 不可用时 `fullscreenSupported` 为 false。`Esc` 与浏览器自身退出全屏同样经事件回流。

### Android 适配器

- `createAndroidHostShell` 使用 WebView 注入的 `window.kcqShell` 消息对象，不操作 DOM Fullscreen API，也不依赖 UA 判断。
- Kotlin `MainActivity` 持有唯一全屏状态 `isFullscreen`；`SystemUiController` 用 `WindowInsetsControllerCompat` 隐藏/显示 `systemBars()`，并设置 `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`。
- 状态保存到 `savedInstanceState`，`onResume` 与启停时重新应用系统栏状态；WebView 渲染进程退出时重建 WebView 并重新加载页面；页面加载开始时重置回复代理，页面重新挂载后以 `ready` 握手获取完整状态快照。
- 返回键顺序：先询问 Web 统一导航层是否有可关闭弹层并触发 `history.back()`；没有页面层时若处于全屏则先退出全屏并推送状态；再处理 WebView 历史；最后交回系统退出应用。

### 消息桥协议 v1

`ShellBridge` 通过 `WebViewCompat.addWebMessageListener` 注册 `kcqShell`，只允许主框架且来源为 `https://appassets.androidplatform.net` 的消息，不使用全局 `addJavascriptInterface`。消息均为带版本号的 JSON：

| 方向 | 消息 | 说明 |
| --- | --- | --- |
| Web → 宿主 | `{"v":1,"type":"ready"}` | 页面就绪，请求当前完整状态快照 |
| Web → 宿主 | `{"v":1,"type":"fullscreen.set","requestId":"…","enabled":true}` | 绝对状态命令，不使用 toggle |
| 宿主 → Web | `{"v":1,"type":"state","state":{"fullscreen":true},"requestId":"…"}` | 完整状态快照；仅命令回执携带 `requestId` |

两侧都校验版本与字段类型，非法消息直接忽略。Kotlin 是 Android 端唯一状态源；Web 只在收到状态快照后更新，并对同一 pending 目标去重（`pendingRequest.enabled === enabled` 或已有快照状态与目标一致时直接忽略）。桥调用抛错时降级为 `fullscreenSupported = false`；释放时解除 `onmessage` 与监听。

## 图表满屏框架

`KLineChart` 保持同一套 DOM、Grid/Flex 结构与响应式 chrome，不复制组件树或第二套布局系统；装饰性框架收敛为 `.chart-wrapper` 上的表面 Token：

- 桌面默认：圆角 `--klc-radius-md`、`1px` 边框、右侧留白、网格间距。
- `.chart-wrapper--flush`（`mobileMenuVisible`，由 `deviceType !== 'desktop'` 派生）：圆角 `--klc-radius-0`、无边框、无右侧留白、无周边背景缝隙；主图铺满顶部栏与底部 Dock 之间区域。
- 多图窗格共用同一组 Token：满屏时使用 `1px` 分隔间距与窗格内描边聚焦态，不依赖外框卡片。
- 刘海/挖孔与输入法安全区由宿主 `root` padding 提供，与去除装饰性圆角互不混用；Android 侧 zeroing 策略见 [移动端宿主安全区](./mobile-safe-area.md)。

## 边界与验证

- 宿主全屏只同步状态与能力，不负责图表尺寸；图表尺寸由 Pane 布局与绘制帧提交（见 [在绘制帧内提交视口表面尺寸](../viewport/viewport-resize-frame-commit.md)）。
- Vue 测试覆盖浏览器与 Android 适配器的初始状态、外部回流、请求拒绝/不支持、握手、绝对命令去重、非法协议与释放；`KLineChart` 测试确认移动端挂载 `chart-wrapper--flush`、桌面端不挂载；Kotlin 测试覆盖安全区策略与协议编解码。
