# 时间轴刻度的唯一入口

本文定义时间刻度的生成契约、时间语义的归属，以及网格线与时间轴如何共享同一份帧刻度。

## 契约

- **成本只随标签数增长。** 刻度由时间区间与目标数量经 nice-step 阶梯生成，不遍历可见槽位；缩放到全览时每帧只枚举阶梯边界。
- **标签粒度由周期决定，不由密度决定。** 分钟/小时周期生成日期刻度，日线生成月份刻度，周/月/季/年周期生成年份刻度；密度只决定步长，不会把日期标签降成时分。
- **时间语义只有一个入口。** 格式化、时区偏移、日历边界与序列时间投影都在 `packages/core/src/foundation/time/`；其它层消费结果，不自行构造 `Intl`，也不在帧循环中逐时间戳格式化。
- **网格线与时间轴共用同一日历引擎。** 轴标签传 `target` 取稀疏刻度；网格线省略 `target` 枚举历史区间内的全部边界。

## 模块边界

`packages/core/src/foundation/time/`

| 文件 | 职责 |
|------|------|
| `types.ts` | `TimeFormatter`、`MarketSessionTimeFormatter`、`TimeTick`、`TimeTickUnit`、`TimeProjection`、`TimeZoneSetting` |
| `impl/dtf.ts` | 按时区复用 `Intl.DateTimeFormat`，`zoneOffsetMs` 与 `readParts` |
| `impl/format.ts` | 独立文本与交易日格式化、市场时段 `HH:mm`（交易所时区与展示时区分开） |
| `impl/seriesTime.ts` | 序列时间 ↔ 连续逻辑槽位：真实行情之间插值，两端按常规槽距外推 |
| `impl/ticks.ts` | 周期单位、目标密度、阶梯边界、吸附到槽位与标签生成 |
| `impl/tradingDay.ts` | 交易日归属与市场 session 的日边界索引 |
| `period.ts` | 周期分类辅助 |
| `index.ts` | 时间语义模块唯一出口 |

## `frameTimeTicks`

```ts
frameTimeTicks({ projection, firstIndex, lastIndex, unit, timeZone, target? })
```

- `projection` 实现 `logicalToTime(index)` / `timeToLogical(timestamp)`；`firstIndex` / `lastIndex` 是可见逻辑槽位，可为负数或超过数据末根，留白槽位使用工程外推时间。
- `target` 省略：枚举该单位的全部日历边界（纵向网格线使用）。
- `target` 给定：按区间跨度 / `target` 在单位阶梯（日/月/年）上选择不小于目标值的步长，再吸附到槽位；坐标轴目标数量由 `resolveTimeTickTarget(plotWidth)` 取 `[3, 8]`，步长为 `floor(plotWidth / 64)` 后夹取。
- 每个刻度包含吸附后的整数 `index`、吸附槽位对应时间 `time`、`label` 与 `major`（年界为主刻度）；结果按槽位升序且互不重复。没有有限时间区间或 `lastIndex < firstIndex` 时返回空数组。

`projectFrameTimeTicks` 在帧准备阶段由当前数据、槽位网格、滚动与绘图区宽度生成 `RenderContext.timeTicks`；分时视图或 `grid.step <= 0` 时返回空数组。`ChartRenderer.prepareFrameData` 每帧只投影一次，`CachedDrawFrame` 在 Overlay 帧复用同一份刻度；`RenderContext.timeTicks` 是轴标签与网格的共享读数，渲染器不重新扫描槽位。

## 消费方

- **时间轴**：`collectAxisLabels` 将 `timeTicks` 转为轴标签，`layoutTimeAxisLabels` 负责可视区避让与物理像素对齐，`paintTimeAxis` 只负责像素输出。分时与五日分时使用各自的交易时段/交易日标签规则，不消费 `timeTicks`。
- **网格线**：`gridLines` 用 `frameTimeTicks` 在可见历史区间（不含未来留白）枚举网格边界：分钟周期取 `day`，其余周期取 `month`；非分钟非日线只保留 `major` 年份边界；可见区间从 0 开始时追加序列起点。分钟周期且市场 session 可用时，交易日分隔由虚线单独表达，网格不再重复绘制同类纵线。
- **十字线**：使用 `FrameCoordinates` 的 `logicalToTime` 与对应 formatter 生成时间签，不参与刻度枚举。

## 时区与 DST

日历边界在显示时区中按可见区间中点的一次时区偏移换算；边界与标签共用同一偏移，避免逐标签换取时区。该化简在 DST 切换处最多产生 1 小时的位置差，最多影响一根分钟级 K 线；UTC 显示时区不调用任何 `Intl` 方法进行偏移计算。`gridLines` 与时间轴的同一边界在同一帧共享同一份偏移结果。

## 边界

- `foundation/time` 不依赖渲染、视口或业务组件；展示时区由设置在 `ChartRenderer` 中解析为 `TimeFormatter`，帧循环只复用实例。
- 交易日历能力可以保留给外部使用，但时间轴刻度只依赖序列时间投影与显示时区，不读取 trading-calendar 数据。
- 契约测试位于 `packages/core/src/foundation/time/__tests__/time.test.ts`，覆盖周期单位、未来/过去留白标签、无密度时全量枚举、UTC 零 `formatToParts` 与非 UTC 至多一次偏移采样；网格与时间轴的行为测试位于 `packages/core/src/engine/renderers/__tests__/gridLines.mode.test.ts`。
