# 五日分时数据加载

## 数据来源

周期 `5daytimeshare`（`FIVE_DAY_TIME_SHARE_PERIOD`）由 `resolveChartDataView` 映射到 `ChartDataViewId.FiveDayTimeShare`；`ChartDataManager` 向 `MarketDataService.timeShare` 请求 `{ days: FIVE_DAY_TIME_SHARE_DAYS }`（5），单日 `timeshare` 请求 `{ days: 1 }`。

`MarketDataService` 按选择键 + `days` 复用活动分时序列（引用计数、最后一个引用释放时 abort 并清理），并调用 `MarketDataCache`：

- `days > 1` 走 `queryTimeShareRange` → `SourceRouter.timeShareRange`，能力检查 `timeShareRange.maxTradingDays >= days`，缺少 `endTradingDate` 时通过 `resolveEndTradingDate` 解析最新交易日；请求字段为 `sourceId / instrumentId / endTradingDate / days`。
- 协议传输层向 v2 端点 `POST /api/v2/market-data/timeshare/range` 发请求，响应包含 `days: [{ tradingDate, preClose, items }]` 与 `olderData`；Provider 校验交易日格式并把每个交易日的 `items` 映射为 `TimeShareData[]`，再附加 `instrumentId`、`timezone`（由品种时区解析）与 `requestedDays = query.days`，形成领域 `TimeShareRange`。
- `days === 1` 走单日 `queryTimeShare`（同一 v2 `timeshare` 端点），响应写入 `buffer.setInlineData(data, preClose)`，不经多日 Range 结构。
- 最后一个租约释放时取消进行中的请求；请求完成前已 abort 的响应直接丢弃，不写 Buffer。

## 写入与投影

- `TimeShareBuffer` 不负责 Provider、重试、缓存或日期加载策略；它只持有活动内容快照。多日响应通过一次 `setRange(range)` 原子替换内容；单日通过 `setInlineData` 写入并校验 `preClose` 为正有限数或 null。
- `TimeShareBuffer` 从内容快照派生扁平点列 `data`（`DataChange` 为整段替换）、`range`（仅 `kind === 'range'`）、`loading`、`lastError` 与 `preClose`（单日取快照，多日取第一交易日的 `preClose`）；交易时段/交易日边界由面积与 K 线渲染共享的 `timeShareGeometry` 计算，不依赖 DOM。
- 图表激活该序列后，`ChartDataManager` 把活动 Buffer 快照发布到 StateKernel；数据切换/增量由服务缓存与租约处理，不维护第二套状态。

## 边界

- 多日查询只在品种/来源声明 `timeShareRange` 且 `maxTradingDays >= 5` 时可用，Provider 在超限时返回 `UNSUPPORTED_CAPABILITY`。
- 单日与五日共用同一请求服务与协议映射，单日接口语义不被多日能力强制扩展。
- 交易日按服务端返回顺序排列，不补自然日；缺失交易日或空交易日由布局与渲染层按返回数据表现（见 [分时几何与横向平移](./timeshare-geometry-and-pan.md)）。
