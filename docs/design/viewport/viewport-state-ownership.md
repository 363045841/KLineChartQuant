# 视口状态所有权与测量有效性

本文规定视口模块拥有的唯一事实、写入边界，以及不可测量时的拒绝语义。

## 事实

视口状态只保存两类可写输入：

- **导航意图**：`time`（声明式时间窗口）、`latest`（贴住最新端）、`slots`（左缘逻辑槽位、缩放级别、五日分时可选 `sessionSlotWidth`）。每种 `ChartDataView` 各自保存一份导航意图。
- **有效测量**：宽高有限且为正的容器测量，带 `preciseDpr`；无效观察用 `null` 表示。

所有像素几何（`scroll`、`domScroll`、`visibleRange`、`slotGrid`、`contentWidth`、`leftLoadBufferWidth` 等）都由「导航 + 测量 + 数据」经 `ScaleXStrategy.project` 纯投影得出；没有有效测量或时间窗口无法解算时返回 `null`，不使用默认缩放或零滚动补齐。

## 写入边界

- 导航只经 `ViewportState.commands` 修改：`showTimeWindow`、`followLatest`、`setSlots`、`panTo`、`setZoomLevel`、`zoomAround`；相同目标不写入，非法参数直接拒绝。
- `observeMeasurement(measurement | null)` 是唯一测量入口：只改变投影可用性，不修改导航。`parseViewportMeasurement` 拒绝非有限/非正宽高；DPR 由 `getEffectiveDprLogic` 解析并受 `MAX_CANVAS_PIXELS` 钳制。
- `historyPrepended(count)` 只在 `slots` 导航下平移槽位，`time` 与 `latest` 保持声明式目标，不读取派生像素几何。
- `observeViewport` 只上报测量或 `null`；DOM `scrollLeft` 与 `scrollContent.style.width` 由 `syncDomScroll` 在绘制帧内单向写出，不监听原生 `scroll` 事件，不回读 DOM，也不猜测事件来源。所有手势平移先经导航命令进入状态。
- 数据管理器只通过只读视口投影读取窗口；序列快照发布与 `historyPrepended` 在同一 `batch` 中提交，数据模块不持有第二份视口快照或待展示计数。

## 交互与数据

- 交互状态用单一 `DragSession` 联合表示拖拽：`{ kind: DragMode }`（`pan` / `resize-separator` / `scale-price` / `explore`）或 `{ kind: 'drawing', target }`，由同一会话派生 `isDragging` 与 `dragMode`。
- 绘图拖拽开始时冻结命中目标；实时悬停继续更新，快照投影只在拖拽会话存在时选择冻结目标，不覆盖原始悬停状态。
- 数据侧只读视口投影而不缓存数据快照；活动 Buffer 以完整快照 Action 发布，`historyPrepended` 由数据管理器在序列前插时通知视口。

## 不变量

1. 测量消失与恢复不改变导航意图；恢复后同一导航得到同一投影。
2. 原生 DOM 滚动事件不会修改任何图表状态。
3. 历史前插只改变 `slots` 的槽位，不改变 `time` / `latest`。
4. 不可测量时依赖几何的命令被拒绝；声明式导航命令可提交并等待测量恢复后投影。
5. 非法输入和非法拖拽会话组合在 API 边界被拒绝，消费方不使用兜底状态掩盖非法数据。
