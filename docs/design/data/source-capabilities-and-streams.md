# 源能力与实时通道：单一事实来源

## 契约

同一源事实只有一个名称与一个归属：

| 事实 | 归属 | 语义 |
|---|---|---|
| 声明能力 | `DataSourceDescriptor.capabilities` / `MarketDataSource.capabilities`（`SourceCapabilities`） | 宿主注册时声明，用于路由与请求前筛选 |
| 探测观测 | `SourceProbeResult.observedCapabilities` / `MarketProviderHealth.observedCapabilities` | Connector 上报的观测，只用于展示与源目录视图，不写回声明、不参与路由与实时订阅 |
| 实时通道 | `MarketDataProvider.streams` / `MarketDataSource.streams` | `StreamChannel -> StreamTransportFactory` 映射；键存在即支持，缺失即不支持 |
| 能力解释 | `packages/core/src/data/provider/capability.ts` | 唯一的判定入口：`sourceServes` / `instrumentServes` / `supportsBars` / `supportedBarPeriods` / `barsLimit` 等 |

- `StreamChannel = 'bars' | 'quotes'`；不存在独立的 `liveBars` 布尔位。协议 wire 中自报的 `liveBars` 在协议边界映射时被丢弃（`packages/core/src/data/provider/protocol/impl/provider.ts`）。
- 内置源在 `dataSourceRegistry`（`packages/core/src/data/provider/impl/sourceRegistry.ts`）用 `streams` 声明通道；`createHttpSource` 按声明把同一 SSE 传输工厂挂到对应通道。宿主数据源直接提供 `streams` 映射。
- 源级能力 `capabilities` 是声明；品种级能力随 `InstrumentDescriptor` 返回；源级与品种级 `maxBarsPerRequest` 取更严一侧；交易日历只认品种级 `tradingCalendar`。

## 判定与路由

- `sourceServes()` 返回三态 `yes | no | unknown`，没有声明返回 `unknown`，不当作不支持；`instrumentType` 经 `isFilterableInstrumentType` 过滤，`unknown` 与缺省同义，不参与匹配。
- 显式 source 请求只按该源与品种声明校验，不探测、不跨源回退；能力不足由请求直接返回可纠正错误。
- 自动路由只按已声明能力与优先级同步选择候选，不等待探测；探测结果不参与路由或实时订阅判断。
- 查询源声明能力的入口名为 `getDeclaredCapabilities(source)`（`MarketDataProviderRegistry`）；只读静态声明，不合并观测。

## 源目录视图

`MarketDataContext.sources`（`packages/core/src/data/management/impl/sourceViews.ts`）把注册表快照与健康观测派生成唯一 `ReadonlyArray<MarketSourceView>`：

- `capabilities`：`observation?.observedCapabilities ?? provider.source.capabilities`，展示一次解析完成，消费层不再自行拼接。
- `streams`：直接取 `provider.streams` 的键，与探测无关。
- `serves.bars` / `serves.timeShare`：先用声明 `sourceServes` 判定；声明为 `unknown` 时按已装配模块（`provider.bars` / `provider.timeShare`）兜底。
- `searchable` 要求存在品种目录且 `searchEnabled` 生效；`status` 来自健康观测。

Vue 数据源管理、实时徽标与 Agent 源列表都只订阅这一份投影，不另存状态或组装 fallback。
