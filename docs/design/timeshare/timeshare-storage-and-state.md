# 分时存储与状态

## 协议与能力

- 多日分时协议端点为 v2 `POST /api/v2/market-data/timeshare/range`：请求核心字段为 `sourceId`、`instrumentId`、`endTradingDate`、`days`；响应为 `{ days: [{ tradingDate, preClose, items }], olderData }`，`days` 是实际交易日数而非自然日数。
- Provider 校验品种 `timeShareRange` 能力与 `days <= maxTradingDays`，把响应映射为领域 `TimeShareRange`：

```ts
interface TimeShareDay {
  tradingDate: TradingDate
  preClose: number | null
  data: ReadonlyArray<TimeShareData>
}

interface TimeShareRange {
  instrumentId: string
  timezone: string
  requestedDays: number
  olderData: OlderDataStatus
  days: ReadonlyArray<TimeShareDay>
}
```

其中 `requestedDays` 记录本次请求的 `days`，`timezone` 来自品种描述，`items` 按 `{ timestamp, price, average, volume?, amount? }` 映射；单日 `timeshare` 使用 v2 `timeshare` 端点并转为 `inline` 快照。品种能力查询对超出 `maxTradingDays` 的请求返回不可用，Provider 也拒绝超限请求。

## Buffer 与所有权

`TimeShareBuffer` 只保存一个判别联合内容快照（`empty` / `inline` / `range`）及其派生输出，不持网络请求、重试计时器或跨品种缓存：

- `data`：整段替换的 `DataChange`（扁平点列，二维数组仅为读取视图）；
- `range`：仅 `range` 快照存在，否则 null；
- `preClose`：`inline` 取快照值，`range` 取 `days[0]?.preClose ?? null`；
- `loading`、`lastError`、`getRawData()`、`getRange()`、`getPreClose()` 与按时间戳查询的逻辑索引；
- `setInlineData(data, preClose)` 校验 `preClose` 为正有限数或 null，`setRange(range)` 复制深冻结快照，二者均在 `batch` 中原子替换内容与时间戳索引。

请求、缓存、取消与引用计数由 `MarketDataService.acquireTimeShare` 与 `MarketDataCache` / `SourceRouter` 负责：服务按 `TimeShareSelection` 与 `days` 缓存活动序列，`dispose` 释放最后一个租约时 abort，请求完成时若已 abort 则丢弃。`TimeShareBuffer` 不是业务状态内核；活动 Buffer 的完整快照由 `ChartDataManager` 发布到 StateKernel。

## Kernel 活动快照

`dataState.activeBuffer` 是当前序列的业务状态单一事实来源，`applyActiveBufferSnapshot` 一次原子写入：

- `kind`（`empty` / `bars` / `timeShare`）、自增 `dataRevision`（仅选择或数据引用变化时递增）、`selection`、`instrument`、`data`、`loading`、`error`、`timezone`、`timeShareRange` 与 `timeSharePreClose`。
- `data`、`loading`、`error`、`activeSelection`、`timeShareRange`、`timeSharePreClose`、`dataLength`、`dataRevision` 全部是同一 `activeBuffer` signal 的 computed 投影，Kernel 不另存 Range/扁平数组/昨收的可写副本。
- 非活动 Buffer 由数据服务缓存持有；切换序列时先发布完整新快照并更新 `dataRevision`，渲染、图例、tooltip 与投影读取同一版本。

## 接入要点

- 领域 Provider 映射 `TimeShareRangeQuery → TimeShareRange`，按 `instrument + endTradingDate + days` 在缓存中隔离多日分时；五日模式请求 `days = 5`，单日模式 `days = 1` 走 `inline` 路径。
- 五日主图 Y 轴使用统一绝对价格轴，主图百分比轴与面积以第一交易日的 `preClose` 为基准；每个交易日的 `preClose` 保留在 `TimeShareRange.days` 供每日涨跌/tooltip 计算。
- 缓存键包含来源/品种/交易所/请求日期/`days`；能力声明不足的品种不会进入多日请求。
