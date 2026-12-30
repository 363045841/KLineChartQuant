# 区间选框共用已提交帧几何

区间时间边界由 `StateKernel.interaction.rangeSelection` 唯一持有（`startTimestamp` / `endTimestamp` / `isDragging`）。

`ChartRenderer` 通过帧事务 `FrameTransaction.select` 发布只读 `frameGeometry`（`ChartController.frameGeometry`），其内容直接引用当前绘制使用的 `{ viewSnapshot, viewport, data, range, kLineCenters }`。它在绘制与原生滚动提交完成后发布：`flush` 先执行 `derive`、`render`（包含 layout/滚动/绘制/捕获），再更新发布信号；跳过绘制时保留上一帧几何对象引用，无数据的清屏帧发布 `null`，失败帧不发布。不存在第二份可写几何状态或独立动画。

Vue 仅在存在选区时订阅 `frameGeometry`（`useRangeSelection`），`calcRangeOverlayPixel` 按时间戳在帧的 `data` 中定位起止 K 线，使用 `viewSnapshot.worldAtIndex` 的统一中心投影与实体物理宽度（`kWidthPx / dpr`）生成左右边界，再叠加 `domOffset` 转为 CSS 位置；数据 prepend 或连续缩放时也按该帧数据重新定位，避免新索引与旧几何混用。选框高度取 `viewport.plotHeight`。
