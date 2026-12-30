# K 线与柱状几何的物理像素投影

K 线、成交量柱、Histogram、Columns、脚本 OHLC 图元共用世界坐标矩形批次。几何层在双精度世界坐标系输出矩形（`WorldRectBatch`：`Float64Array`，每 4 个数为 `x/y/width/height`），屏幕投影统一在 `packages/core/src/engine/renderers/barGeometry/impl/paintBars.ts` 完成：

- 矩形坐标与滚动量先恢复为物理像素再对齐：`worldXToScreenX(worldX, scrollLeft, dpr) = round(worldX * dpr - scrollLeft * dpr) / dpr`；宽度取 `max(1, round(width * dpr)) / dpr`，右边界由起点加宽度得到，不单独取整右边界。纵坐标与高度使用同一规则。
- `projectOhlc` 在整数物理像素空间构造实体、边框与影线（`fitBarWidthPx` 保证与影线同奇偶，`calcBarLeftPx` 由公共像素列派生左边界），再除以 DPR 存入世界批次；`paintBarBatches` 按视口横向裁剪并复用屏幕缓冲，只把可见柱提交为 `rects` 原语。
- 世界缓冲保留 `Float64`；GPU 准备阶段以首个数据空间图元为首帧局部原点，在双精度中合并原点与帧变换后再写入 `Float32` 缓冲（`rendering/primitives/impl/projection.ts`），避免长历史、大价格和小价差在 GPU 上抖动。原点变化时重新编码数据缓冲。
- Canvas2D、WebGL 与 WebGPU 消费同一份 `rects` 原语；Canvas 在 DPR 变换下按逻辑像素调用 `fillRect` 并逐矩形做视口剔除。Scene 合成 GPU 表面失败时，对同一批回落 Canvas，不在业务层重复实现矩形回退。
