# Histogram 基线像素对齐

Histogram、Columns 与成交量柱共用 `barVerticalRect`（`engine/renderers/barGeometry/impl/projectBars.ts`）：先把数值端点与零轴基线投影到整数物理像素，再由两者像素差计算矩形起点与高度，保证所有正负柱共享同一条基线边缘，接近零值的柱子在对应一侧保留至少一个物理像素。

通用 Plot 渲染器（`engine/plots/impl/plotRenderer.ts`）与列几何都调用该函数后写入世界坐标矩形批次；Canvas2D、WebGL 与 WebGPU 继续消费同一 `rects` 原语。零值柱落在基线一侧的一个物理像素内，不会因分别取整端点与高度而产生基线偏移。
