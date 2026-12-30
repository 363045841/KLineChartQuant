# 数据视图状态

K 线、分时与五日分时共用同一个 `ChartStateKernel`。切换只修改 `chartModel.dataView` 与相关布局，不恢复第二份图表快照。

## 单一状态

`engine/chartModel/` 是数据视图的唯一事实来源：

- `impl/view/chartViews.ts`：`CHART_VIEW_DEFINITIONS` 为每个 `ChartDataView` 声明主序列渲染偏好、`requiresMarketSession`、横向交互 `capabilities` 与视图拥有的 `systemLayers`；`resolveChartDataView(period)` 是从主品种周期到数据视图的唯一推导；`ChartDataView` 枚举与 `ChartWorkspaceId` 归并也在本模块导出。
- `impl/view/chartModelState.ts`：`createChartModel(settings$)` 保存 `dataView` 与 `lastBarPeriod`，并派生主序列渲染偏好与交互能力：
  - `dataView`：`kline` / `timeshare` / `fiveDayTimeShare`。
  - `lastBarPeriod`：主图最近一次 K 线周期，默认日线；`setDataView(view, lastBarPeriod?)` 切入分时视图并传入 K 线周期时保存该值，`setLastBarPeriod` 仅在非分时周期时更新。
  - `primaryRendererByView`：默认值来自 `CHART_VIEW_DEFINITIONS`；K 线视图的偏好由 `settings.klineShape` 覆盖。
  - `effectivePrimaryRenderer`：当前 `dataView` 对应的主序列渲染器。
  - `interactionCapabilities`：直接取 `CHART_VIEW_DEFINITIONS[dataView].capabilities`（平移、缩放、垂直滚动、右轴缩放）。
  - `chartMode`：现有 Controller API 的兼容只读别名，与 `dataView` 指向同一个 Signal。
- `actions.setDataView(view, lastBarPeriod?)`：切换视图；从分时回到 K 线时可选保存 `lastBarPeriod`。`setChartMode` 是同一动作的别名。

## 渲染器派发

- `MarketDataContext`/`ChartStateKernel` 的 `activeRenderers$`（`engine/state/chartStateKernel.ts`）是渲染器启停的唯一派生出口：
  - 当前视图的 `systemLayers`；
  - 当前视图支持且已启用的指标 renderer（`resolveIndicatorRenderers`，未声明 `dataViews` 的定义只支持 K 线；分时视图匹配 `TimeShare` 声明，名称经 metadata 的 `getRendererName` 解析，不创建 renderer 实例）；
  - 仅 K 线视图：激活的比较叠加层、开启的足迹层、已选择的成交量分布叠加层；
  - 结果按 `layerId` 去重。
- `Chart` 的 `activeMode` 只根据 `dataView` 选择 `KLINE_MODE` 或 `TIME_SHARE_MODE`，不持有 `_activeMode` 或分时状态快照；切换时的清屏、图例清理与模式回调由 `Chart` 编排。

## 领域边界

- `ChartDataViewId`：运行时图表视图的唯一枚举，从 `engine/chartModel/`（以及 `foundation/types/chartView.ts`）流出；交互、渲染、插件元数据和 Controller 状态均以它判断能力与可见性。
- `period`：行情请求周期；`TIME_SHARE_PERIOD` / `FIVE_DAY_TIME_SHARE_PERIOD` 仅用于数据选择、请求与时间格式，统一通过 `isTimeSharePeriod()` 分类。
- `ChartWorkspaceId`：用户配置的隔离工作区（`kline` / `timeshare`），通过 `resolveChartWorkspaceId(dataView)` 映射；五日分时归入分时工作区，不能替代 `dataView`。
- 周期到视图的推导只在 `resolveChartDataView(period)` 一处；视图能力、横向交互与系统层声明只在 `CHART_VIEW_DEFINITIONS` 一处。新增视图需补齐该声明并提供对应 `ChartModeHandler`。
