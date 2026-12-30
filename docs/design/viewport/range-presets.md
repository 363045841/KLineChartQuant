# 时间范围预置

## 契约

预置列表为 `1D / 7D / 1M / 3M / 6M / YTD / 1Y / 5Y / ALL`；界面与核心共用 `RANGE_PRESETS` 顺序。`ChartController.applyRangePreset(preset, supportedPeriods)` 依次选择周期、补齐历史、定位时间窗口；只能在 K 线视图（`ChartDataViewId.KLine`）使用，分时/五日视图及无品种时界面入口禁用。底层两个入口：

- `ensureCoverageFrom(fromTs): Promise<CoverageResult>`：`ChartDataManager`/数据服务循环加载直到覆盖、耗尽或请求被新选择取代。
- `frameTimeRange(from, to): boolean`：把时间窗口交给 `ChartTimeNavigation.frame` → `viewportState.commands.showTimeWindow` 提交一次导航；布局变化时同一时间窗口按新绘图区尺寸重新投影。

## 纯函数模块

`engine/viewport/rangePreset.ts` 不持有状态：

- `resolveRangeWindow(preset, bars, timeZone)`：有限预置从最后一根 K 线时间减去固定跨度（`1D=1d`、`7D=7d`、`1M=30d`、`3M=90d`、`6M=180d`、`1Y=365d`、`5Y=5×365d`）；`YTD` 从显示时区（`displayTimeZone`）的 1 月 1 日零点开始；`ALL` 取首尾 K 线时间；无数据返回 null。
- `rangeBarCapacity(plotWidth, minKWidth, dpr, gapRatio)`：`msStep = minKWidth + kGapFromKWidth(...)`，容量为 `max(0, floor(plotWidth / msStep - (LATEST_RIGHT_MARGIN_BARS + 0.5)))`。
- `pickRangePeriod(supported, spanMs, barCapacity)`：在支持周期中选最细的满足 `floor(spanMs / 周期毫秒数) + 1 <= min(barCapacity, 800)` 的周期；全部超限时选最粗周期；跨度为非正或无支持周期返回 null。周期跨度由统一周期解析器计算。
- `resolveWindowFrame`：`slots = barCount + LATEST_RIGHT_MARGIN_BARS + 0.5`，`step = plotWidth / slots`，`kWidth = clamp(step / (1 + max(0, gapRatio)), minKWidth, maxKWidth)`，缩放级别 `level = 1 + progress × (zoomLevelCount - 1)`，首槽位 `anchorSlot = startIndex - 0.5`。绘图区放不下时按配置上下限截断。
- `matchActiveRangePreset({ bars, visibleFrom, visibleTo, timeZone })`：可见槽位右界未到数据末尾（`visibleTo < bars.length`）返回 null；可见起点 `visibleFrom <= RANGE_MATCH_TOLERANCE_BARS(2)` 直接判 `ALL`；否则逐个非 ALL 预置比较 `abs(visibleFrom - presetStartIndex) <= 2`，命中返回该预置，否则 null。容差吸收可见区间左右各扩 1 根的渲染扩窗。

## 应用流程

`Chart.applyRangePreset`：

1. 非 K 线视图或无当前品种直接返回。
2. `ALL`：先对最粗支持周期执行 `coverRangePeriod(-Infinity)` 把历史补到耗尽，并用补全后的数据计算跨度；其他预置以当前数据算出 `resolveRangeWindow`。
3. 计算 `rangeBarCapacity(layout.viewWidth, minKWidth, layout.dpr, gapRatio)` 与 `pickRangePeriod`；需要换周期或 `ALL` 换周期时，切换到目标周期并从 `target.from`（ALL 为 `-Infinity`）补齐覆盖；序列选择被并发切换置为 superseded 时中止定位。
4. `ALL` 起点取补齐后数据首根时间，其余取 `min(target.from, last.timestamp)`；最终调用 `frameTimeRange(from, last.timestamp)`。

高亮 `activeRangePreset` 是由当前可见范围与显示时区派生的只读信号；平移、缩放、切品种或手动周期改变导致不匹配时自动为 null，不保存点击状态。

## 边界

- `ALL` 会尽可能向历史耗尽数据源；跨度大的源在补全期间逐页加载。
- 周期按自然时间跨度估算根数，交易时段市场会偏保守地选更粗周期，避免蜡烛宽度被压到不可读。
- 覆盖循环是唯一加载入口：同 Buffer 的并发请求共享一次循环并收窄下界，序列切换、源耗尽或页无进展都会结束。
- 数据层不读写视口；序列视口恢复由 `Chart`/`ChartMarketCommands` 使用 `viewport?` 布局字段与 `SeriesViewportMemory` 完成，详见 [视口快照](./viewport-snapshots.md) 与 [图表布局文档](../state/layout-document.md)。
