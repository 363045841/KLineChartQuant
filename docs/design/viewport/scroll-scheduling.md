# 视口 DOM 滚动调度

视口模块不维护独立的 DOM 滚动调度器。`viewportState` 根据导航意图、有效测量与已提交数据同步投影出 `scrollLeft`、`domScroll` 与 `contentWidth`；DOM 写入发生在 `ChartRenderer` 的绘制帧事务内，并与 Canvas 绘制处于同一帧。

## 帧内顺序

`ChartRenderer.render` 在非跳过帧按顺序执行：

1. `commitPendingLayout()`：提交待处理的 Pane 布局与 Canvas 尺寸；
2. `commitViewportScroll()`：读取 `viewportState.readonly.domScroll`，调用 `Chart` 注入的 `syncDomScroll(container, target, { element: scrollContent, width: contentWidth })`，把 `container.scrollLeft` 与 `scrollContent.style.width` 写入 DOM；
3. 更新指标可见区间、收集 Pane 范围、封存交互几何；
4. `drawWithFrame` 绘制 Scene、时间轴与十字线。

`syncDomScroll` 只在目标值与现值不同时写 `style.width` 或 `scrollLeft`，全程单向输出：不监听回读原生 `scroll` 事件，不保存浏览器确认值，也不根据滚动事件反推状态。

## 输入与合并

- 指针拖拽、惯性、滚轮缩放与程序定位都通过交互命令更新视口导航并通过 `scheduleDraw` 请求下一帧；连续事件由 `ChartRenderer` 的 rAF 帧事务合并。
- DOM 内容宽度来自同一份 `ScaleXSnapshot.contentWidth`（左侧一屏偏移 + 序列宽度 + 右侧一屏留白）；不提前在模型 effect 中修改 `scrollContent`，以免浏览器夹取滚动量产生的外部副作用覆盖锚点导航。
- `viewportState` 没有独立 rAF/定时器，因此渲染器销毁后不会再写 DOM，也不会与 Canvas 绘制竞态；跳过帧不提交布局与 DOM 滚动。

## 帧相关规则

`ChartRenderer` 还是指标可见区间投影的唯一帧拥有者：`render` 阶段先调用 `updateVisibleRangeForFrame(frame.range)` 同步更新指标渲染状态的可见范围，再解析轴范围，不另起 rAF。指标异步结果到达时只通过 `ChartIndicatorManager` 发布 render state 并 `scheduleDraw`；帧快照派生保持纯函数，缓存几何与增量加载检查只在成功绘制后更新。
