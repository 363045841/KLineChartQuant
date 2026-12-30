# 图表级十字线覆盖层

`CrosshairOverlay` 拥有覆盖整个绘图区的透明 Canvas2D 表面，挂载在 `ChartDom.canvasLayer`，z-index 为 3，位于 Pane 画布与 drawing/overlay 之上；它不覆盖左右价格轴与底部时间轴。十字线不注册为 Scene Layer，鼠标移动不经过 Scene 合成链，也不逐 pane 重启虚线相位。

## 交点与射线

`ChartRenderer.renderCrosshair` 在 Pane 范围与 Scene 绘制完成后提交一次，坐标换算全部来自当前帧 engine viewport：

- 交点的全局 Y 为活跃 Pane 的 `top + priceToY(price)`；无有效价格或活跃 Pane 时使用鼠标全局 Y。
- 全局交点与竖线位置各只做一次物理像素中心对齐（`alignToPhysicalPixelCenter`），四向射线共享同一起点相位。
- 每条射线从交点向外偏移至少 2 个逻辑像素（按整物理像素向上取整）后开始，独立路径使用 `[4, 4]` dash、零 `dashOffset`、`butt` 端帽与 `1 / dpr` 线宽；偏移越过边界的方向不绘制。
- 纵线覆盖整个 `plotHeight`（含 Pane 分隔区）；水平线裁剪到活跃 Pane，避免价格轴平移后误入相邻副图。仅存在锁定竖线（`lockedX`）时只绘制完整纵线，不画水平线。

## 表面生命周期

- `CrosshairOverlay.paint` 在存在鼠标交点或锁定竖线时按需创建表面；两者都为空时调用 `dispose()` 移除 DOM 并清零像素缓冲，`clear()` 仅在保留表面时清屏。
- 每帧用 `plotWidth / plotHeight / dpr` 更新物理与 CSS 尺寸，不建立第二套 ResizeObserver 或 DPR 状态。
- 表面归 `ChartRenderer` 所有，Pane 增删、重排不重建它；`ChartPaneLayout` 不删除其他模块的 canvas；`crosshairOverlay` 在 `destroy` 中释放。
- 截图通过通用 Canvas 遍历、裁剪与层叠排序捕获该表面，Canvas2D / WebGL / WebGPU 使用同一覆盖层；`clearAllCanvases` 清空十字线像素。

验证覆盖全局价格交点、不同 DPR 与尺寸、跨 pane 连续纵线、隐藏清屏、表面释放及 pane 重建/DPR 更新；`bench/index.html` 可在真实浏览器检查多 pane 下的交角与截图合成。
