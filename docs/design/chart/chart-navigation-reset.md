# 图表导航与视图重置

`ChartNavigation` 是桌面端图表导航浮层：`KLineChart` 在存在主品种且处于桌面模式时挂载它，位于绘图区底部中央、时间轴上方；移动端不挂载。浮层在鼠标进入底部按钮区域或键盘聚焦时显示，交互门 `busy` 期间设置 `inert` 与 `pointer-events: none`、`visibility: hidden`，指针和键盘事件直接落到图表。

按钮只声明命令 id 与展示顺序：缩放、左右平移与重置。命令注册表持有名称、快捷键、可用条件和动作，按钮点击与键盘共用同一执行入口。重置按钮执行后通过 `useResetChartVisibility` 淡出但保留占位；只有用户真正改变视图（缩放离开基线，或拖拽改变了可见区间/柱宽）时才恢复显示，纯点击不算平移。

## 回到最新

右下角 `ChartScrollToLatest` 使用共享命令 `view.scrollToLatest`：

- 显隐只消费 Core 派生的 `canScrollToLatest`：横向标尺策略按当前投影判断最新端是否离开可见区域，Vue 不比较可见区间或数据长度。
- 桌面端通过 `pointerReveal` 要求指针进入按钮附近一定半径才显示；移动端无悬停光标，只按 `canScrollToLatest` 显示。
- 交互门 `busy` 时隐藏并退出命中；按钮默认半透明，hover/focus 恢复不透明。命令执行后最新端进入视口，Core 状态使按钮自动消失。

## 交互门

`useChartInteractionGate` 把 Core 的 `interactionState.isDragging`、绘图控制器 `pointerActive`、当前绘图工具与区间选择模式合成一个只读 `busy`，并额外暴露 `drawingPointerActive`。导航、回到最新、画布浮层只消费该结论，不各自判断拖拽/绘图状态，也不依赖祖先 DOM class。

## 重置含义

`view.reset` 调用 `ChartController.resetChart()` → `ChartViewportCommands.reset()`，在一个 `batch` 中完成：

1. K 线视图下调用时间导航 `reset()`：恢复初始缩放并定位到当前视图的最新端。
2. 对主价格轴执行 `resetAxis`：恢复该工作区的创建配置（含清除手动范围），后续帧按当前行情重新拟合。
3. 解锁轴宽评估并请求下一帧。

最新端位置由横向标尺策略给出，而不是由数据层反推滚动像素：

| 视图 | 最新端 | 来源 |
|------|--------|------|
| K 线 | 最新一根完整可见，右侧保留 `LATEST_RIGHT_MARGIN_BARS`（10）个未来槽位 | `scaleXStrategies.ts` 的 `latestBars` |
| 五日分时 | 内容最右端 | `latestSessions` |
| 单日分时 | 无（固定视图，`latest` 返回 `null`） | `scaleXStrategies.ts` |

首次加载品种、`scrollToRight` 与导航重置共用 `scrollToLatest`/`followLatest` 模型坐标解算，位置不依赖 DOM 像素换算。重置不保存易随前插数据或尺寸变化失效的 `scrollLeft` 像素快照，也不恢复切换品种前的用户视口快照。`view.reset` 快捷键为 `Alt+R`，右键菜单、导航按钮与命令面板共用该命令。
