# 键盘快捷键与视图命令

## 背景

命令注册表（`createCommandRegistry`）已提供命令定义、键位归一化、作用域与可用性门控；Vue 侧已有快捷键设置面板与 tooltip 快捷键展示。首屏仅注册了命令面板、撤回、重做三条命令，视图类操作没有快捷键。

本次为视图功能补齐 TradingView 风格的键位，并保持「UI 状态不进入 Core controller」的边界。

## 命令目录

新增命令集中在 `packages/vue/src/composables/commands/chartCommands.ts`：

| 命令 id | 键位 | 作用 |
| --- | --- | --- |
| `chart.snapshot` | `Alt+S` | 截图并下载 |
| `settings.open` | `Mod+,` | 打开设置（全局作用域） |
| `view.zoomIn` | `Mod+↑` | 放大一级 |
| `view.zoomOut` | `Mod+↓` | 缩小一级 |
| `view.moveLeft` | `←` | 左移一根 K 线 |
| `view.moveRight` | `→` | 右移一根 K 线 |
| `view.scrollToLatest` | — | 最新端离屏时回到最新 |
| `view.reset` | `Alt+R` | 重置视图 |
| `view.fullscreen` | `Shift+F` | 切换全屏 |

`Mod` 令牌由快捷键注册表按平台归一化（macOS 为 ⌘，其余含 Windows 为 Ctrl）。裸方向键与 `Alt`/`Shift` 组合依赖命令作用域：快捷键默认只在焦点位于图表根元素内时生效，且输入控件内默认不触发。

## Core 能力

视图命令直接调用 controller 上已有或新增的动作，不另起实现。

- `zoomIn` / `zoomOut` 复用 `Chart.zoom`。
- 逐根平移新增 `Chart.scrollByBars(bars)`：读取当前视图快照的槽位网格 `grid.step`，在 `scrollBounds` 内按整根位移提交，并停止惯性。
- 重置新增 `Chart.resetChart()`：恢复到创建时配置的初始缩放级别（`Chart` 持有的 `initialZoomLevel`），再清除主图价格轴的手动范围。语义对齐 TradingView 的 Reset chart。

`scrollByBars` 只消费现有视口 SSOT（`viewSnapshot` 的 `grid` / `scrollBounds` / `capabilities`），不引入第二份滚动状态；分时等不允许水平平移的视图由 `capabilities.allowPan` 直接拒绝。

## 宿主能力边界

全屏是宿主外壳能力，不进入 Core controller。`ChartCommandHost` 提供 `toggleFullscreen` 与 `fullscreenSupported`，由 `KLineChart.vue` 委托给统一注入的 `HostShell`：浏览器使用 Fullscreen API，Android WebView 通过 Kotlin 消息桥切换系统栏；全屏状态由宿主事件回流，组件不直接操作 `document`。controller 上已有动作的命令不需要扩展 host。

## tooltip 展示

按钮的快捷提示沿用 `BaseTooltip` 的 `command` 属性：传入命令 id 后，提示自动追加该命令的首个快捷键（`primaryShortcut` + 平台化格式化），与撤回 / 重做按钮同一机制。全屏与设置（`TopToolbar`）按钮直接绑定对应命令；截图入口是 `DropMenu`，为其增加可选 `command` 属性并透传给内部 tooltip。

## 绘图区导航按钮

`ChartNavigation` 只在桌面端挂载，按命令 id 在绘图区底部中央的浮层里生成按钮：`view.zoomOut`、`view.zoomIn`、`view.moveLeft`、`view.moveRight`、`view.reset`；移动端与平板不渲染该浮层，缩放与平移由手势承担，左侧工具栏不再重复放放大 / 缩小入口。

浮层在无主品种时不渲染；水平锚点取可见绘图区中心，由宿主按左右轴宽度差传入 `--chart-nav-offset-x`。桌面命中区覆盖按钮与周围留白，指针进入附近即淡入，不用精确停在按钮上；点击 `view.reset` 后只有重置按钮淡出（保留占位，其余按钮不位移），直到用户再次缩放或拖拽改变视图才恢复。图表交互门 busy（拖拽、绘图工具激活、区间选择）期间浮层整体退出命中与焦点，手势结束后恢复。

回到最新由 `ChartScrollToLatest` 在绘图区右下角提供，使用命令 `view.scrollToLatest`。显隐只消费 Core 的 `canScrollToLatest`：最新 K 线离开可见区域才显示；桌面端还要求指针进入按钮附近的接近区，指针离开即隐藏；移动端没有悬停光标，只按 Core 状态显示与隐藏。按钮默认半透明，hover / 键盘焦点时不透明；点击调用 `scrollToRight`，回到最新端后按钮随 Core 状态自动消失。

## 标点键与 IME

中文输入法组合态下，标点键的 `KeyboardEvent.key` 会退化为 `'Process'` 或全角字符，导致 `Ctrl+,` 这类标点快捷键按 `key` 匹配失败。修正分两处：

- 快捷键注册表在 `key` 不匹配时，对单个标点额外用物理 `event.code`（如 `Comma`）兜底；仅当 `key` 不是可打印 ASCII 时启用，避免 `Ctrl+Shift+,` 误命中 `Ctrl+,`。
- Vue 页面级 keydown 桥在 `isComposing` 时仍放行带 Ctrl / ⌘ / Alt 的组合，只阻断纯文本输入。

## 手动验证

聚焦图表后：`Ctrl+↑`/`Ctrl+↓` 缩放一档；`←`/`→` 整根平移且到边界停住；`Alt+R` 恢复初始缩放级别并复位价格轴；`Shift+F` 切换全屏；`Alt+S` 截图下载；`Ctrl+,` 打开设置。分时视图下方向键与缩放不产生位移。全屏 / 设置与导航按钮悬停时提示显示对应快捷键，截图下拉入口同样在提示中展示快捷键。
