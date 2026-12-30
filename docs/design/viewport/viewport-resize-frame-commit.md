# 在绘制帧内提交视口表面尺寸

视口表面尺寸只在 `ChartRenderer` 的绘制帧事务中提交，不在 ResizeObserver 回调或状态 effect 中提前改写 Canvas 后备存储，避免尺寸写入清空当前已呈现像素后到下一帧之间出现空白。

## 数据流

1. `observeViewport` 通过 `ResizeObserver`（优先 `device-pixel-content-box`，不支持时退回内容盒）读取容器尺寸与精确 DPR，调用 `ChartViewportCommands.resize` 更新测量。
2. `ChartViewportCommands.resize` 调用 `viewportState.commands.observeMeasurement`（只更新测量，不改导航）；有效测量下 `updateLayout` 校验布局、同步 `canvasLayer` 尺寸、解锁轴宽、置 `resizePending`，清空缓存帧与帧内容版本并失效 hover，然后 `scheduleDraw`；非分时视图在空闲时检查历史缺口。此处不写任何 Canvas 的 `width/height`。
3. `ChartRenderer` 在 `render` 阶段跳过检查（`snapshot.skip`）之后、Range/Scene 绘制之前调用 `commitPendingLayout()`，由 `ChartPaneLayout.layoutPanes()` 完成 Pane 高度/位置重算与 `PaneRenderer.resize`。后者一次性写入主画布、可见 GPU 主图带画布、按需 drawing 画布、overlay 画布与右/左轴画布的后备存储及 CSS 尺寸。
4. 随后同一帧依次提交 DOM 滚动同步、收集 Pane 价格范围、封存交互几何、`scene.paint` 与 `renderPanes`；`renderXAxis` 在绘制时间轴前写入时间轴画布尺寸并立即重画（见 `../rendering/time-axis-resize-frame.md`）。初始化阶段在首次测量后的同步布局路径调用一次 `layoutPanes()`，保证首屏尺寸正确。

## 失效与恢复

- 尺寸变化使 `clearCachedFrame()` 同时清空缓存几何、主层与交互层版本，避免新尺寸下被版本判断跳过。
- 尺寸更新与绘制在同一帧事务内完成；`Main`、`Overlay`、`All` 更新级别继续控制哪些表面重绘，不改变 Overlay 保留主画布语义。
- 测量为 `null`（容器不可见/无布局盒）时不提交布局；恢复后下一次有效测量重新走同一入口，导航意图保持不变。
