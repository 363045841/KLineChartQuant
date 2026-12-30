# 指标结果的时间轴身份与异步展示

本文规定指标结果的时间轴身份、展示时间轴投影与重算期间展示契约；不覆盖计算调度与 worker 执行（见 `independent-execution.md`）。

## 时间轴身份

- 计算结果 `CalculationResult` 保留计算输入自己的 `timestamps` 与 `dataRevision`（`CalculationHub` 提交时写入原始快照时间轴）；结果池结果不因展示时间轴变化而被改写。
- 补历史/切换数据源后，行情立即进入新的展示时间轴（`ChartIndicatorManager.projectFeed(feedKey, displayTimestamps)`），而 Worker 中的旧结果仍属于计算时的时间轴。数组下标只是各自快照中的位置，不能作为跨版本 bar 身份。
- 每次行情更新先将已提交结果按时间身份投影到当前展示时间轴，再发起异步计算；重算期间已有结果留在原时间身份对应的新位置，新位置留空，新结果通过请求版本门禁后整体替换。
- `feedKey` 变化时（数据源/品种/周期等执行域变化）`resetResults()` 丢弃旧结果并重新 `applyPlan`；`displayTimestamps` 变化而不换执行域时只 `reprojectRenderStates()`，不触发计算。

## 时间轴投影

`projection/impl/indicatorTimelineProjection.ts` 的 `IndicatorTimelineProjection` 提供数据列重排与逻辑坐标映射（接口定义在 `projection/types.ts`）：

- `createIndicatorTimelineProjection(source, target, byMinute)`：源与目标长度相同且逐项相等时返回全局恒等单例（零拷贝）；普通 K 线按**精确毫秒时间戳**匹配，分时展示按 `floor(time / 60000)` 的分钟身份匹配（`ChartIndicatorManager.getTimelineProjection` 在 `displayTimestamps !== null` 时启用 `byMinute`）。
- `sourceIndices = target.map(time → source index)`；`projectArray(values)` 只按目标时间槽取源索引项，缺失槽位为 `undefined`。
- `projectIndex(index)`：有限索引位于源范围内时映射到目标索引（整数返回对应槽位；源 bar 在目标不存在返回 `NaN`，不伪造位置；小数线性插值两侧映射）；小于 0 或大于末索引时按源首/末已映射槽位保留相对边界距离（首/末映射缺失则 `NaN`）；非有限返回 `NaN`。无交集或目标为空数组时映射为空/`NaN`。
- `projectIndicatorSeries(series, timeline)` 是统一投影函数：
  - 所有 `plots[].data`（普通标量列与 OHLC 列）按 `projectArray` 重排；`fills[].colors` 按目标槽重排，缺失色变为 `null`；`offset`、样式、标签等字段原样保留。
  - 所有 `drawings` 通过通用 `projectDrawing` 只转换带有 `logicalIndex` 的锚点索引（经 `projectIndex`）；`bar_time` 锚点（仅有绝对 `time`）是绝对身份，不变；不按指标类型写专用 composer，`Structure` / `Zones` 等脚本输出的绘图对象复用同一规则，`params` 等非坐标数据不重排。
  - 结果从不反向修改：返回新对象/数组，原始 `CalculationResult` 快照保持不变；恒等投影直接返回原引用。
- 成交分布类输出按价格分箱，不对价格数组重排；只有明确声明为逐 bar 的列（Plot 数据、OHLC 数据列、fill 颜色、绘图逻辑索引锚点）参与映射，不递归猜测样式数组、标签、任意领域事件数组的含义。

## 展示与缓存

- `ChartIndicatorManager` 的 `timelineProjection` 缓存按 `(source, target, byMinute)` 身份复用；`plotProjections` 按结果对象缓存 `{ presentation, colors, timeline, state }`，时间轴/展示配置/配色不一致才重建 Plot 投影；可见范围变化只 `updatePlotRange` 不重算计算或全量投影。
- 主副图渲染、图例与价格范围消费同一份已对齐的 `renderStates`（按 `instanceId` 索引，再经 hidden/周期可见性过滤）；`projectIndicatorSeries` 是唯一时间轴重排入口。
