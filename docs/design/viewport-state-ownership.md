# 视口状态所有权与测量有效性

## 背景

隐藏标签页后容器变为 `display: none`，浏览器把 `scrollLeft` 归零并派发原生 `scroll`。旧实现把这次 DOM 副作用当作用户平移写回导航，同时零宽投影用默认缩放和滚动值拼出「合法」几何。数据侧的历史前插又读取派生滚动坐标做二次补偿，导致时间窗口导航被覆盖为绝对槽位导航，并反复触补历史。

## 决策

视口模块只拥有两类事实：

- **导航意图**：`time` 时间窗口、`latest` 贴住最新端、`slots` 左缘逻辑槽位与缩放。
- **有效测量**：只有完整正尺寸观察才进入状态；不可测量用 `null` 表示。

所有像素几何（`scroll`、可见区间、槽位网格、`domScroll`）都由「导航 + 测量 + 数据」纯投影得到，没有有效投影时结果为 `null`，不使用默认缩放或零滚动补齐。

### 写入边界

- 导航只经 `ViewportState.commands` 的领域命令修改：`showTimeWindow`、`followLatest`、`setSlots`、`panTo`、`setZoomLevel`、`zoomAround`。
- `observeMeasurement` 只更新测量可用性，永远不修改导航。
- `historyPrepended(count)` 只平移 `slots` 槽位；`time` 与 `latest` 保持声明式目标。
- `slots` 保存逻辑槽位而不是像素滚动坐标，因此容器尺寸变化、DPR 变化和历史前插都不需要用旧投影坐标补偿。
- `observeViewport` 只上报有效测量；DOM `scrollLeft` 由 `syncDomScroll` 单向输出，不监听、不回读、不做事件来源猜测。

### 数据与交互

- 数据管理器不再缓存上次数据快照，也不累计待展示的前插计数；序列快照发布与 `historyPrepended` 在同一 `batch` 中完成。
- 交互拖拽使用单一会话联合（`DragMode` / 绘图目标），`isDragging` 与 `dragMode` 由会话派生。
- 绘图拖拽目标归会话持有，实时悬停继续独立更新，快照投影选择当前有效来源，不再用覆盖副本压制状态更新。

## 不变量

1. 测量消失和恢复不改变导航意图；恢复后同一导航得到同一投影。
2. 原生 DOM 滚动事件不会修改任何图表状态。
3. 历史前插只改变 `slots` 槽位，不改变 `time` / `latest`，且不读取派生几何。
4. 不可测量时依赖几何的命令被拒绝；声明式导航命令仍可提交并等待测量后投影。
5. 非法输入和非法会话组合在 API 边界被拒绝，消费方不再兜底。

## 影响范围

- 视口：`viewportState`、`navigation`、`observeViewport`、`chartTimeNavigation`、`chartZoomController`、`viewportCommands`、`input`、`chartRenderer`。
- 数据：`chartDataManager` 及数据管理器测试夹具。
- 交互：`interactionState`、`drawingSessionCommands`、`InteractionController`。
- 宿主：移除 `ChartController.handleScrollEvent`；视口与 `getContentWidth` / `getLeftLoadBufferWidth` / `getCurrentDpr` 在无有效投影时返回 `null`。
