# Plot 投影、坐标空间与柱体基线

Plot 层把价格与时间转换成屏幕几何并输出公共原语；所有 Plot 类型统一由 `createPlotLayer` 管理，折线与填充共享同一套投影几何。

## 屏幕空间与数据空间

- 默认路径是屏幕空间：`projectPricePoint` 用帧级 `kLineCenters`/`slotGrid` 与绑定轴的 `priceToY` 得到屏幕点；折线、直方图、Columns、Candles、标记与填充共用这条投影。
- 当 `RenderContext.dataTransform` 存在且数据视图为 K 线时，折线可走数据空间：点保留世界 X 与价格 Y（`slotWorldX(grid, index)` / 原始值），公共原语的 `stroke`/`fill` 以 `dataSpace: true` 提交，后端按帧 `DataTransform` 还原屏幕坐标，滚动与价格轴缩放只改变 uniform/路径变换。当前 `ChartRenderer` 为 Pane 上下文传入 `dataTransform: undefined`，因此常规图表帧使用屏幕空间路径；数据空间能力由原语契约与显式调用方使用。
- 填充端点必须处在同一坐标空间：由填充连接的折线连通分量在 `dataTransform` 可用且全部可数据空间化时保持数据空间；只要连通分量含不可用节点或上下文无 `dataTransform`，整组折线回退屏幕空间，避免混用坐标。
- 描边的线宽、端帽与连接始终是逻辑像素；数据空间折线经 `strokeRegion`/`projectStrokeToScreen` 保持屏幕宽度，不因 `dataTransform` 将线宽纵向拉伸。
- 缓存：屏幕空间投影版本通过 `createProjectionRevision` 纳入数据、主题、缩放级别以及可见范围、slotGrid、kWidth/kGap/kWidthPx、DPR、Pane 高度、轴显示范围/内容区/刻度类型与中心点数组；轴缩放或几何输入变化时重新投影。数据空间折线/带子缓存只按 Plot 身份、数据长度、`needsPoints`、坐标空间与可见窗口的 2 的幂分桶（两侧各留一桶）判断，轴映射与滚动由重放时消费，不进入投影版本。

## 柱体与基线

`projectPlots` 的柱体范围规则：

- 可见值域取当前可见范围内所有可见 Plot（含被可见填充引用的 Plot）的上下界；Histogram 与 Columns 的基线一并计入边界。
- 可见值域某一侧恰好等于基线时固定该侧，不加该侧数值留白：正成交量从零起算，顶部仍有留白；负柱体对称；跨基线数据两侧都保留留白。
- 其余方向按指标声明的 `padding`（缺省 0.05）扩展；显式 `range.min/max` 再按 `include` / `clamp` / 替换模式最后应用。混合折线与 drawing 仍按完整值域判断边界。
- 手动价格轴范围在自动范围之后优先；数据质量与投影不依赖指标计算结果是否到达。

范围与投影回归见 `packages/core/src/engine/plots/__tests__/plotRenderer.test.ts`，覆盖 dataTransform 折线提交坐标以及正、负、跨零柱体范围。
