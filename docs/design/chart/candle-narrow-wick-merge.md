# 窄 K 线实体与影线合并

共享 OHLC 几何 `projectOhlc` 接受显式 `separateBorder` 与 `mergeWick` 参数。主图在 `engine/renderers/candle.ts` 中根据最终主题色决定两者：任一侧边框色与实体色不同即 `separateBorder = true`；涨跌两侧影线色都等于实体色时 `mergeWick = true`。颜色不同则按颜色分别提交批次，拆合判定进入保留几何版本键。

仅当 `mergeWick && !separateBorder` 且最终物理像素实体宽度等于影线宽度（`width === stroke`）时，`projectCandle` 把实体、边框与上下影线合并为一个 `body` 矩形，`border` 与 `wick` 为空：

- 上边界取 `min(high, min(open, close))`，下边界取 `max(low, bottom)`；其中实体高度至少 1 物理像素，十字星因此保留完整覆盖。空心蜡烛与实心蜡烛在该宽度下都退化为同一实心竖条。
- 影线宽度为 1 物理像素，`zoomLevel >= 10` 时退化为 2 物理像素；判断使用最终物理宽度，适配 DPR、配置与连续缩放。
- 不满足合并条件时仍输出实体、边框与影线三段矩形；`high-low` 与 `ohlc-bar` 分支不参与蜡烛合并。
- 脚本 OHLC 图元通过同一 `projectOhlc` 构造几何，只按 `borderColor` 与实体色关系传入 `separateBorder`，不启用 `mergeWick`，保留逐 bar 独立着色与 `null` 隐藏语义。
