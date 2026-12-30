# 行情服务

`MarketDataService` 是图表、计算、脚本与警报共用的唯一取数入口，持有 K 线/分时/足迹序列、历史分页、实时补偿与查询缓存。

## 契约

入口与契约在 `packages/core/src/data/service/types.ts`，实现为 `createMarketDataService(options)`（`impl/createMarketDataService.ts`）；构造依赖由组合根显式注入：`registry`、`stream`、`marketSessions`、`clock`、`health`。

- `bars(spec, { aggregation, initialBars, deferLive? })`：订阅共享 K 线序列，返回只读 `BarsSeries`。
- `timeShare(spec, { days, tradingDate? })`：订阅单日或多日分时序列。
- `footprint(spec, { rowSize })`：按可见 bar 区间取足迹桶；历史由调用方 `load()`，当前 bar 由调用方 `refresh()`。
- `read(request)` / `readSymbol(request)`：一次性读取一页历史，不建立订阅，供脚本等只读消费者分页。
- `queryBarsWindow` / `queryBars` / `queryTimeShare` / `queryTimeShareRange`：窗口与分时查询，复用同一缓存。
- `defaultAggregation(source, marketModelId?)`：按探测到的或宿主声明的市场模型解析默认聚合口径，缺省 `original`。
- `supportedBarPeriods(spec)`：源级与品种级周期声明取交集并按复权筛选。
- `optionFor(symbol)`：按已启用期权源的优先级解析绑定标的的 `OptionReader`；无映射或无期权源时返回 `null`。
- `subscribeBars(listener)`：发布 K 线修订（`BarsUpdate`，含 `selection`、`instrument`、`revision`、`change`、可选 `realtime`），供计算 Hub 统一消费。
- `clear()` / `setMaxBytes(maxBytes)` / `stats`（只读信号）/ `dispose()`：缓存管理与实例释放。

`BarsSeries` 只暴露读取与生命周期：`initialHistory`、`startLive()`、`ensureCoverageFrom(fromTime)`、`readRange(fromTime, toTime)`、`sliceRange(fromTime, toTime)`、`getRawData()`、`loadOlder(limit)`、`data`/`loading`/`lastError`/`loadedTimeRange`/`olderData`/`timezone`/`instrument`/`capabilities` 与 `dispose()`；不暴露写入能力。同一序列的多个使用者得到共享同一缓冲的租约，引用归零时才断开连接并删除序列；`startLive()` 按引用计数独占实时需求。

## 所有权与边界

- 行情服务持有 K 线与分时序列、`MarketDataCache`、历史分页与成交快照；同一运行时只有这一份行情缓存。
- 实时订阅、重连后的历史补齐、收盘标注与向前分页在服务内部完成；详见 [实时流协议与连接恢复](./realtime-stream-protocol.md)。
- 计算侧只调用 `read` / `readSymbol` 与 `supportedBarPeriods`，不建立订阅、不持有缓存；脚本计算经由 core 的 `readIndicatorBars` 分页投影为脚本 `Bar`。
- 图表只消费 `BarsSeries` / `TimeShareSeries` / `FootprintSeriesHandle` 的只读结果；共享运行时通过 `subscribeBars` 把修订交给计算 Hub，图表与警报没有独立的行情发布入口。
- 环境实现全部由组合根注入；服务内部不引用 IndexedDB、`EventSource`、`Worker` 或 DOM，可在无 DOM 的 Node 进程中运行。

## 不变量与失败语义

- 一个运行时只有一份行情缓存；查询缓存复用活跃 K 线缓冲。
- 周期、复权、聚合方式必须显式传入；非法值直接抛错，不做近似替换。
- 缓存未命中、在途请求去重、重试与内存上限集中在 `MarketDataCache`（`packages/core/src/data/buffer/impl/marketDataCache.ts`）。
- 序列身份由完整品种、周期、复权、聚合构成（`packages/core/src/data/buffer/seriesSelection.ts`）；旧异步响应因序列/版本不匹配不能写回。
- 服务不 import 图表、控制器或渲染代码。

## 代码位置

- 公开契约：`packages/core/src/data/service/types.ts`
- 实现：`packages/core/src/data/service/impl/createMarketDataService.ts`
- 序列身份：`packages/core/src/data/buffer/seriesSelection.ts`
- 缓存与分页：`packages/core/src/data/buffer/impl/marketDataCache.ts`
- 图表侧只读投影：`packages/core/src/engine/data/chartDataManager.ts`
- 计算侧只读读取：`packages/core/src/engine/calculation/market/impl/readIndicatorBars.ts`
