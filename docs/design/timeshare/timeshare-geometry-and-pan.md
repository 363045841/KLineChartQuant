# 分时几何与横向平移

## 内容宽度与视图能力

横向几何由 `ScaleXStrategy.project` 生产，规则声明在 `CHART_VIEW_DEFINITIONS`：

- **单日分时**（`timeshare`）：固定全天 session 槽位，`contentWidth = viewportWidth`，`scroll = 0`、`scrollBounds = { min: 0, max: 0 }`；能力为 `allowPan: false`、`allowZoom: false`、`allowVerticalScroll: false`、`allowRightAxisScale: false`。
- **五日分时**（`fiveDayTimeShare`）：槽位数 `slots = sessionSlots × days.length`，`contentWidth = max(viewportWidth, slots × (sessionSlotWidth ?? 1 / dpr))`，`scrollBounds = { min: 0, max: max(0, contentWidth − viewportWidth) }`；能力为 `allowPan: true`、`allowZoom: true`、`allowVerticalScroll: false`、`allowRightAxisScale: false`。缩放只修改 `sessionSlotWidth`（下限 `1 / dpr`），累计连续输入；内容宽度与可见范围由状态投影派生，`domScroll = scroll`。
- 单日分时的收盘边界不产生横向滚动；五日分时可横向平移与缩放，纵向平移和右轴缩放被拒绝。

## 单日与五日共享几何

`computeTimeShareGeometry`（`engine/chartModel/impl/modes/timeShareGeometry.ts`）对单日与五日执行同一套槽位布局，结果进入 `ScaleXSnapshot.timeShareGeometry` 并由帧准备阶段带入 `RenderContext.timeShareGeometry`：

- 单日视图等价于只有一个交易日的数据组；每个点使用 `dayIndex × sessionSlots + intradaySlot` 定位，`intradaySlot` 由当前品种的 `MarketSessionConfig` 解析。
- 解析不出槽位的点标记为断点：不参与绘制、也不挤动后续点；连续段只在 `slot === previousSlot + 1` 且同属一个交易日时延续，缺槽、跳槽和交易日边界都切段。
- 交易日按输入顺序排列，不补自然日；`days` 携带每个交易日的 `tradingDate`、数据范围、`startX / endX / labelX` 与（非首日）`separatorX`；单日的日段覆盖 `[0, contentWidth]`，五日的每个日段覆盖对应槽位带 `[layout.offset + dayIndex × sessionSlots × layout.step, ... + sessionSlots × layout.step]`。
- 中心点与柱宽由 `computeTimeShareXLayout` 计算：优先 `resolveSessionSlotPhysicalGrid` 的固定整数物理像素网格（`unitPx = floor(axisWidthPx / totalSlots)`，余量均分到左右 `offsetPx`，槽中心 `offsetPx + slot × unitPx + floor(unitPx / 2)`）；`axisWidthPx < totalSlots` 时回退为 `totalWidth / totalSlots` 比例布局。`kWidthPx` 取固定网格的 `unitPx`，比例回退时为 1。
- `verticalGridLineXs` 只在多日视图生成：首日左界、各后续交易日分隔线与末日右界；单日为空数组。
- `RenderContext` 携带帧级 `timeShareGeometry` 与唯一的 `timeShareBaseline`，渲染器不从扁平点列反推交易日或昨日收盘。

## 缩放与时间轴

- 五日缩放改变每槽物理宽度并提交新的 `sessionSlotWidth`；视口投影重新计算 `contentWidth` 与 `scrollBounds`，滚动量由命令夹取。单日视图不进行缩放。
- 十字线继续读取封存的 `kLineCenters`，不维护第二套命中坐标。
- 时间轴标签由 `collectAxisLabels` 的 `collectTimeTicks` 生成：
  - 五日视图直接消费 `timeShareGeometry.days`，以每个交易日的 `labelX → worldXToLogical` 得到标签槽位索引，文本为 `tradingDate` 的月-日；
  - 单日视图按市场 session 计算标签槽位分钟，再按时间戳的 session slot 映射到当前数据柱索引（同一槽位取最后一根），仅对当前帧存在数据柱的槽位生成标签；
  - 分时十字线时间签使用市场时段 `HH:mm`；K 线视图的时间刻度规则见 `../rendering/time-axis-ticks.md`。

## 渲染边界与基准

`timeShare` 与 `fiveDayTimeShare` 共用 `createPriceSeriesLayer` 内的 `createTimeSharePainter` 与 `projectTimeShare`：几何层已按交易日与槽位连续性切段，渲染器只逐段画价格、均价、昨收参考线和面积，不判断交易日边界。单日与五日差异只在数据视图/缩放能力和 Layer 消费的帧几何。

昨收基准唯一来源是 `TimeShareBuffer.preClose`：单日取当前快照，五日取第一交易日的 `preClose`；面积、主图百分比轴、图例涨跌都消费 `RenderContext.timeShareBaseline`。后续交易日的 `preClose` 保留在 `TimeShareRange` 中供每日涨跌/tooltip 使用，但五日主图基准不切换。基准无效（非正或非有限）时省略参考线与面积，不影响价格/均价线和价格轴范围。

网格线读取 `verticalGridLineXs`；`timeShareGeometry` 为空时非分时由时间刻度引擎绘制月/日纵线（见 [时间轴刻度的唯一入口](../rendering/time-axis-ticks.md)）。

## 状态投影与异常数据

- `resolveChartDataView` 从周期推导 `ChartDataViewId`；`ChartStateKernel` 的 `dataView` 决定横向策略、`activeRenderers$` 的系统层集合（两个分时视图的系统层均为 `candle`）与 `TimeShareMode` 价格范围处理器（单日/五日共用）。
- 空交易日在几何中保留日段与日期标签，但不产生点中心或折线；第一个交易日缺失有效 `preClose` 时省略整个五日窗口的基准参考线与面积，价格与均价仍可绘制，价格轴范围不依赖基准是否有效；无有效点时 `computeTimeShareGeometry` 返回 null，主图输出空投影。
- 无法映射 session 的点视为空点：不绘制、不按点序补偿、在该处断线。
