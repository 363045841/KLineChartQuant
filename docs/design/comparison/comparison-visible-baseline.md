# K 线主图的原生比较功能

本文规定比较折线的状态边界、投影口径、轴切换与图例展示；写原语与工具契约见 [对比折线](comparison.md)。

## 视图与数据边界

比较不是独立图表模式。`ChartDataView` / `ChartDataViewId` 仅包含 `kline`、`timeshare`、`fiveDayTimeShare`（由 `engine/chartModel/` 的 `CHART_VIEW_DEFINITIONS` 声明，`resolveChartDataView(period)` 是周期到视图的唯一推导）；比较入口只写入比较品种集合，增删品种不切换视图、工作区、缩放或滚动状态。分时模式保留比较选择，但不绘制比较折线。

主品种始终提供 K 线 OHLC、时间轴、逻辑索引、指标数据、最新价和悬浮提示。比较品种由 `ComparisonManager` 单独订阅 `MarketDataService` 的 `BarsSeries`，取数时继承主图当前 K 线周期与复权（`ChartDataManager.comparisonSpecForPrimary` 注入，对比 spec 本身不保存 period/adjust），按时间戳映射到主图时间轴并绘制折线。增删比较不会重建或重新请求主 Buffer。

## 共享基准与投影

存在比较品种时，K 线主图使用百分比刻度。进入比较时 `kernel.actions.setComparisonSpecs` 把当前主价格轴配置保存到 `comparisonState.previousScale`，并把轴切换为 `{ type: 'percent', base: { mode: 'auto' } }`；移除最后一个比较品种时恢复保存的 `previousScale`。`previousScale` 与比较 spec 一起进入布局文档，主品种渲染偏好保持不变，默认仍为蜡烛图。

`projectComparison` 生成单帧共享的 `ComparisonProjection`：

- 主品种首个可见有效收盘价是共同基准 `basePrice`；主品种可见 OHLC 极值（含影线）参与共同 `min` / `max`，在主图自动范围按全并口径取数时主图指标输出同样作为来源并入，避免指标被比较折线范围裁掉。
- 比较品种以自身可见区间内首个有效收盘价为基准，折算为 `basePrice + basePrice * ((close - baseline) / baseline)` 映射到相同高度；较早无数据的位置为 `null`，不补造行情，较晚出现的比较品种保留真实时间位置与自身起始基准。
- 投影包含 `baselineIndex`、`basePrice`、`min` / `max` 与每个序列的 `identity`、`baselineIndex`、`baselineClose`、`points`；价格轴、折线、基准线与比较图例使用相同起点。
- 基准线使用主题 `axisLine` 颜色绘制为横跨 Pane 内容区的 0% 虚线（`dash: [4, 4]`、`1 / dpr` 物理像素）；隐藏序列不绘制折线，也不参与折线部分的价格范围。

## 比较图例

左上角比较行由统一图例投影生成，包含颜色标识、品种代码/名称、真实现价与相对比较基准的涨幅；缺失行情或基准显示 `—`，不生成虚假 0%。比较行沿用指标悬浮框，只提供隐藏/显示与删除按钮（`toggle-visibility`、`close`）；隐藏状态属于 `comparisonState.hidden`，隐藏折线不参与绘制或折线价格范围，但保留选择、数据、图例投影与置灰名称；删除按完整品种身份移除选择并由 `setSpecs` 清理隐藏状态。投影与按钮规则见 [统一图例管理](../legend/legend-manager.md)。

## 模块归属

数据视图声明（`CHART_VIEW_DEFINITIONS`、`resolveChartDataView`、`ChartDataViewId`）与比较投影/状态（`projectComparison`、`ComparisonProjection`、`createComparisonState`）位于 `engine/chartModel/`；比较数据协调（`engine/data/comparisonManager.ts`）与 CRUD 命令（`engine/data/comparisonCommands.ts`）留在 `engine/data/`。比较集合不参与视图决策，视图切换的渲染副作用（清屏、图例清理、模式处理器激活）仍编排在 `Chart`，不进 ChartModel。
