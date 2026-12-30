# 分时分钟指标

本文定义分时/五日视图下指标的可用性、共享 1min 数据与结果对齐规则。

## 数据与计算

- 分时主图价格、均价、面积与量能显示不依赖指标流水线；`TimeShareBuffer` 仍是主序列来源。
- 当分时数据到达且非空时，`ChartDataManager` 为当前品种请求一份有界的 1min K 线序列（`KLinePeriod.Min1`、默认聚合、`initialBars = DEFAULT_BAR_PAGE_LIMIT`），并把该 feed 的选择键与分时展示时间戳数组交给 `ChartIndicatorManager.projectFeed`。
- 指标定义继续使用现有 OHLC 计算器（内置/用户脚本按自己的 `runtime` 运行），只计算这套 1min 序列一次；`ChartDataManager` 在切换品种、视图或销毁时释放该 1min 序列句柄。

## 时间轴投影

`ChartIndicatorManager` 在 `composeRenderStates` 中通过 `createIndicatorTimelineProjection(source, target, byMinute)` 把结果对齐到分时展示时间轴：

- 1min 结果时间戳与分时展示时间戳在非分时视图按精确时间相等匹配；分时视图 `byMinute = true`，按 `Math.floor(timestamp / 60_000)` 归一化到分钟槽位。
- 投影按展示索引逐项映射 Plot 数据、填充颜色与 drawing 锚点；分时展示中存在但 1min 结果缺失的分钟输出为 `undefined`（不沿用前值、不插值），因此停牌、session 缺口或源缺口不会被渲染成人为指标值。
- 指标定义是否参与当前视图由 `supportsIndicatorDataView` 决定：`dataViews` 未声明的定义默认仅支持 `KLine`；显式包含当前视图（或声明 `timeshare`，同时覆盖五日分时）的定义才投影其渲染层。实例与 Pane 布局按工作区分开保存，同一分时工作区内单日/五日切换保持实例与 Pane。

## 后果与边界

- 每个指标副图的 Y 轴范围由 `ChartRenderer` 依据当前已提交的 render state 独立解析，不依赖当前图表模式；1min 结果缺失的点不参与 Plot 范围。
- 当 Provider 不能提供 1min K 线时，分时主图仍可渲染，但这些依赖 1min feed 的指标没有投影值；不伪造 0 或前值。
- 指标计算失败由 `ChartIndicatorManager` 保留错误状态与日志，不切换另一条执行链路或重复请求不同实现。
