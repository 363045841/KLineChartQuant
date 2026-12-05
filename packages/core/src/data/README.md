# data 数据层

`packages/core/src/data/` 是图表引擎的数据层，负责**行情数据的获取、缓冲、与图表渲染层解耦**。它不关心 UI，只面向数据源与图表内部取数需求，向上通过 `controllers` 与 `data/index.ts` 暴露公共接口。

## 目的

图表渲染层需要"窗口内有什么数据"，而不应关心数据从哪来、怎么拉、失败了怎么办。数据层把这些问题收敛到一处：

1. 屏蔽多数据源（gotdx / Binance / BaoStock / TradingView / Mock）的协议差异。
2. 通过图表实例级内存缓存统一增量加载与缓存合并，避免滚动与 Agent 重复拉取。
3. 在缓存层统一处理分页、重试、错误和加载状态。
4. 让图表运行时只通过统一 Provider 取数，避免第二套 Fetcher 契约。

## 结构

```
data/
├── index.ts          # 数据层公共出口：re-export 各子模块，副作用注册内置数据源
├── buffer/           # 行情缓存：契约 types.ts + 实现 impl/
├── management/       # 宿主持有的行情实例：连接、策略和健康状态
├── stream/           # 实时流：契约 types.ts + 实现 impl/（协议、状态机、SSE 传输、连接注册表）
└── provider/         # 统一行情 Provider 体系：契约 types.ts + 实现 impl/
    ├── types.ts          # 领域模型 + 注册表 / Router 契约：InstrumentDescriptor / BarSeries / MarketDataProvider / SourceCapabilityQuery 等
    ├── impl/             # 实现：registry / router / instrumentSearch / sourceRegistry
    ├── capability.ts     # 能力声明的唯一解释层：校验、三态判定、单页上限
    ├── impl/sources/     # 各数据源装配：gotdx / binance / baostock / tradingview / mock 的 Provider 实例 + 注册
    └── protocol/         # wire 契约：types.ts + 实现 impl/（envelope、HTTP transport、通用 Provider 装配器）
```

## 各子模块职责

### buffer/ — 数据缓冲层

面向 UI、图表和 Agent 的统一行情缓存。`MarketDataCache` 以 `limit`/`before` 游标直接提供 K 线分页、重试和 in-flight 去重；`DataBuffer` / `TimeShareBuffer` 只将查询结果投影为图表响应式快照。

- `impl/marketDataCache.ts`：统一查询、内存缓存、`limit`/`before` 游标分页、重试与请求去重。
- `impl/dataBuffer.ts` / `impl/timeShareBuffer.ts`：图表数据、loading 和 error 快照适配。
- `impl/marketDataPolicy.ts`：页大小、初始窗口和重试退避策略。
- `impl/kLineDataStore.ts` / `impl/uniqueTimestampIndex.ts`：K 线快照合并与时间轴索引。

UI、Agent 与图表都通过同一 `MarketDataService` 取数；缓存与在途请求由服务持有，缓冲对象不接收 fetcher。

### stream/ — 实时流

实时行情的唯一连接实现：一条连接承载一次批量订阅，传输是一次性对象，连接状态机是唯一所有者。

- `types.ts`：wire 协议与内部契约（`StreamFrame` / `StreamEvent` / `StreamHub` / `StreamTransport`）。
- `impl/protocol.ts`：URL 组装与帧解析，未知帧、缺字段、未知状态一律拒绝。
- `impl/machine.ts` / `impl/policy.ts`：纯状态迁移与退避策略（1s→30s、full jitter、稳定期 30s）。
- `impl/connection.ts`：状态、定时器与传输的唯一持有者；看门狗用墙钟差判僵死。
- `impl/sseTransport.ts`：内置 SSE 传输，只上报打开、帧与关闭，不重连、不判活。
- `impl/hub.ts`：连接注册表，只做连接键映射与引用计数。

`MarketDataContext` 持有注册表，并把 `visibilitychange` / `pageshow` / `online` 接成一次 `resume()`；
系统睡眠不发事件，醒来由逾期的看门狗或退避定时器补跑。协议与恢复策略见
[实时流协议与连接恢复](../../../../docs/design/realtime-stream-protocol.md)。

### provider/ — 统一行情 Provider 体系

前端主导的统一行情模型。数据源适配器把私有协议转换为标准类型，图表与 UI 不解析上游字段（`providerRef` 只由创建它的 Provider 消费）。

- `impl/registry.ts`：Provider、连接和策略的权威快照；`enabled` 控制行情路由，`searchEnabled` 独立控制搜索。源级能力来自宿主注册声明；Connector 的探测声明仅作为观测，只有 `bars.defaultBarAggregation` 一项例外——它是经纪商数据缺陷修正的唯一出口，由 `MarketDataService.defaultAggregation` 按“探测优先、声明兜底、缺省 original”解析。
- `capability.ts`：能力声明的唯一解释层——声明校验、三态判定（`yes/no/unknown`）、单页上限与展示用能力，所有消费者都调这里，不各自解析 `capabilities` 字段。
- `impl/sourceRegistry.ts`：数据源静态元数据，作为注册表与 UI 展示的单一事实来源。
- `protocol/`：V1 wire 契约 —— `types.ts`（请求/响应类型）、`impl/httpTransport.ts`（HTTP 实现）、`impl/provider.ts`（`createMarketDataProvider` 通用装配器）。
- `impl/sources/`：各数据源 Provider 装配与注册（gotdx / binance / baostock / tradingview / mock）。mock 为本地生成、不依赖后端。

宿主通过 `createBuiltinMarketDataContext()` 创建隔离实例，并将其传入图表；共用 Connector
的 Provider 共享连接地址。Vue 只读投影 Core 状态，连接表单应用后才提交。
持久化和实例销毁归宿主所有，详见 [行情管理设计](../../../../docs/design/market-data-management.md)。

#### 协议接口

`provider/protocol/` 定义前端唯一的数据接入契约（`MarketDataTransport`），任何后端实现该契约即可接入。HTTP 实现位于 `impl/httpTransport.ts`，请求统一包装为 `ProtocolEnvelope<T>`，失败时返回 `ProtocolErrorEnvelope`。协议名 `market-data-v1`，版本 1。

| Transport 方法 | HTTP 端点 | 方法 | 请求 | 响应 | 作用 |
|---|---|---|---|---|---|
| `probe` | `/api/v1/market-data/sources/{source}/probe` | GET | — | `ProtocolSourceProbe` | 探测数据源可用性（在线/离线/降级）与 Connector 的源级能力声明；除根部的 `defaultBarAggregation` 外只服务展示与源列表，不参与路由 |
| `searchInstruments` | `/api/v1/market-data/instruments/search` | POST | `ProtocolInstrumentSearchRequest` | `ProtocolInstrumentSearchResult` | 按关键词搜索品种目录 |
| `fetchBars` | `/api/v1/market-data/bars` | POST | `ProtocolBarRequest` | `ProtocolBarSeries` | 游标分页拉取指定品种/周期的 K 线 |
| `fetchTimeShare` | `/api/v1/market-data/timeshare` | POST | `ProtocolTimeShareRequest` | `ProtocolTimeShareSeries` | 拉取单个交易日内的分时序列 |

核心载荷类型：

- `ProtocolInstrumentDescriptor`：品种目录描述（含 `capabilities`，声明 bars / timeShare 能力）。
- `ProtocolInstrumentReference`：请求体中的品种身份引用，仅 `id` / `symbol` / `exchange` / `providerRef` 最小字段集。
- `ProtocolBarRequest` / `ProtocolBarSeries`：K 线拉取，`limit` 控制页大小，`before` 为可选的 UTC 毫秒排他游标；不传游标返回最新一页。
- `ProtocolTimeShareRequest` / `ProtocolTimeShareSeries`：分时拉取，按品种时区 `YYYY-MM-DD` 交易日，响应含 `preClose`。

## 取数路径

图表与计算取数时只走 Provider 路径：`MarketDataService` 通过 `MarketDataCache` 里的 `SourceRouter` 选择已注册的 `MarketDataProvider`。

K 线聚合口径（`original` / `aligned` / `europe-traditional`）不写死在消费方：图表、对比序列、无图表指标、警报与分时指标统一调用 `MarketDataService.defaultAggregation(source)`。同一品种的蜡烛、指标与警报因此看到同一套边界，不会出现“指标按修正口径、蜡烛按原生口径”的错位。显式来源直接取数，auto 只按源级静态声明筛选，取数路径不探测。聚合源管理 UI 只展示 Provider 注册表。内置源应实现为 Provider 并加入 `provider/impl/sources/builtinProviders.ts` 的清单（默认宿主与独立宿主共用）；外部源走 `MarketDataContext.registerDataSource`。

## 公共导出

- `data/index.ts`：数据层总出口，被 `controllers/index.ts` re-export。
- 包级子路径 `@363045841yyt/klinechart-core/market-data`：指向 `provider/index.ts`，供框架绑定包导入领域类型。
