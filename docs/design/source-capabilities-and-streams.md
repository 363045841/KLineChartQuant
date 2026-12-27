# 源能力与实时通道：单一事实来源

## 问题

同一“支持实时 K 线”事实曾被拆成多份：

- `DataSourceRegistration.liveBars`（内置 HTTP 源注册声明）；
- `DataSourceDescriptor.liveBars`（Provider 描述上的运行时开关）；
- `SourceCapabilities.liveBars`（Connector 探测与宿主数据源声明共用）。

运行时订阅读 Provider 描述，Vue 胶囊与 Agent 源列表读探测观测或 `source.capabilities`，消费层各自维护 `observed ?? declared` 兜底。结果内置源在没有探测观测时只显示“搜索”，与实际实时能力不一致。

## 决策

1. **实时通道是 Provider 结构事实。**
   `MarketDataProvider.streams` 是 `StreamChannel -> StreamTransportFactory` 的映射，键就是支持的通道，缺失即不支持。运行时订阅、`StreamRegistry`、UI 徽标与 Agent 判定统一通过这一份结构判定；删除注册表、Provider 描述、能力声明和宿主数据源上的所有 `liveBars` 布尔位及一致性校验。
2. **声明能力与观测能力分离。**
   `SourceCapabilities`（`DataSourceDescriptor.capabilities`、`MarketDataSource.capabilities`）表示宿主声明的源级能力，只用于路由与请求前筛选；`SourceProbeResult.observedCapabilities` / `MarketProviderHealth.observedCapabilities` 表示 Connector 探测上报的观测，不写回声明、不参与路由或订阅。协议 wire 自报的源级 `liveBars` 在协议边界映射时丢弃，不进入领域模型。
3. **Core 提供唯一源目录视图。**
   `MarketDataContext.sources` 派生 `MarketSourceView`：展示用能力按“观测优先、声明兜底”解析一次，实时通道列表直接取 `provider.streams` 的键，Agent 所需的能力筛选结果在同一投影内完成。Vue 设置页与 Agent 源列表只消费这一份信号，不订阅 registry/health 后自行合成或拼接兜底。
4. **实时通道声明只保留一处。**
   内置 HTTP 源在 `dataSourceRegistry` 用 `streams` 声明提供的通道，`createHttpSource` 按声明挂载传输；宿主通过 `MarketDataSource.streams` 直接提供通道映射。

## 结果

- 一个事实只有一个名称：实时 K 线 = `streams.bars` 是否存在；声明能力 = `capabilities`；探测观测 = `observedCapabilities`。
- 实时订阅、UI 与 Agent 对同一源的判断一致，且不受探测是否完成影响。
- 路由查询入口改名为 `getDeclaredCapabilities`，明确只读静态声明。
