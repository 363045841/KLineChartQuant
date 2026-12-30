# 分时指标范围来自展示帧

分时主图行情来自 `TimeShareBuffer`，而分时副图指标（包括 VOL 等脚本指标）由共享 1min K 线序列计算后按分钟投影到当前展示时间轴；指标轴范围必须由展示帧的可见状态派生，不能用未投影的 1min 原始数组或另一份行情快照拼接。

## 规则

- `ChartDataManager` 在分时数据到达时把 1min feed 与分时展示时间戳传给 `ChartIndicatorManager.projectFeed`；计算完成后，结果按分钟键投影为分时展示索引上的 Plot 数据（缺失分钟为 `undefined`，不沿用前值）。
- 每帧绘制前 `ChartRenderer` 用 `updateVisibleRangeForFrame(frame.range)` 把展示帧可见区间写入指标管理器，再由 `getAxisIndicatorRange(axisId)` 汇总该轴所有可见对象已提交 render state 的 `visibleMin/visibleMax`；`projectPlots` 在展示索引与可见区间上计算值域、padding 与显式 `range`。
- 因此 VOL 等副图的自动纵轴范围基于“当前展示帧可见的、已投影的”数据；没有指标计算结果时该轴没有自动范围，不会用另一份长度/索引不同的 K 线序列重构 VOL 范围。手动轴范围在自动范围之后应用。
- 量柱/指标不写入 `RenderContext.data` 作为第二数据源；`RenderContext.data` 仅描述当前展示序列，指标读取器只读取已提交的 render state（`createRenderStateReader().get(instanceId)`）。

## 边界

- 这条规则同样覆盖分时与五日分时：1min feed 的时间轴与展示时间轴对齐由分钟键完成，展示帧的可见索引决定范围；投影失败或 1min 不可用时指标没有范围与数值，不伪造量能。
- 其他指标范围与 VOL 共用同一 `getAxisIndicatorRange` 路径，不存在按实例身份覆盖范围的特例。
