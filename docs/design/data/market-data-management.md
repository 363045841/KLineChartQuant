# 行情管理实例

## 实例注入与所有权

- 宿主创建 `MarketDataContext`，把同一实例放进 `ChartRuntime.marketDataContext`，并通过 Vue `provideMarketDataContext()` 绑定到 `MARKET_DATA_CONTEXT_KEY`。Vue 的 `useMarketDataContext()` 在缺失时直接抛错，不存在隐式默认实例或全局回退。
- 多个图表共享同一实例时，连接配置、健康状态与实时连接注册表共享；不同实例的 Provider 与 transport 分别装配。
- `createBuiltinMarketDataContext({ fetchImpl, openEventStream })` 创建注册了内置 HTTP 源的宿主（`packages/core/src/data/provider/impl/sources/createBuiltinContext.ts`）；浏览器组合根 `createPersistedMarketDataHost()` 在此之上追加 Mock、localStorage 持久化、旧连接地址迁移与页面恢复唤醒（`packages/vue/src/features/market/impl/persisted-market-data-host.ts`），传输由 `createHostNetworkRuntime()` 注入：浏览器用页面 `fetch` / `EventSource`，Android WebView 经 `kcqShell` 宿主桥由 Kotlin OkHttp 代发（见 [移动端宿主网络传输](../platform/mobile-host-shell.md#宿主网络传输)）。
- `registerDataSource(source)` 返回幂等注销函数；注销会释放该来源的在途查询与实时订阅，并从注册表移除 Provider。
- 图表卸载只释放自身订阅；实例 `dispose()` 只由宿主调用，会释放实时连接、注销全部来源并释放健康状态。

## 注册表与连接

```mermaid
flowchart TD
  Host[宿主：创建、恢复、持久化、销毁] --> Context[Core MarketDataContext]
  Context --> Registry[权威快照：Provider / Connection / Policy]
  Context --> Health[实例级 Provider 健康检查]
  Context --> Stream[唯一 StreamRegistry]
  Registry --> Data[图表缓存、实时流、Agent]
  Registry --> Sources[唯一源视图 MarketSourceView]
  Health --> Sources
  Sources --> Vue[Vue 只读投影]
  Sources --> Agent[Agent 源列表]
  Vue --> Draft[地址编辑草稿]
  Draft -->|应用| Context
```

- `MarketDataProviderRegistry.state` 是不可变快照，包含 `providers`、`policies`（`enabled` / `searchEnabled` / `priority`）与 `connections`。
- 连接以明确的 `connectionId` 关联 Provider；省略时使用 source ID。BaoStock 与 TradingView 共用 `baostock-tradingview`，连接地址只保存一份。连接地址变更递增 `version`，旧探测请求与结果失效。
- 连接地址可编辑性由 `MarketConnection.editable` 控制；`applyConnection()` 拒绝修改不可编辑连接。宿主管理的连接声明 `endpointEditable: false`，界面与配置恢复均不能覆盖地址。
- `enabled` 控制自动行情路由与显式来源的可用性；`searchEnabled` 独立控制品种搜索；`priority` 决定自动路由与搜索顺序（数值越大越优先）。
- `configuration` 是可调用只读信号（带 `.peek()` 与 `.subscribe()`）：从注册表派生可持久化配置 `{ connections, policies }`，不包含凭据与探测结果。宿主用 `configuration.peek()` 导出、监听 `configuration.subscribe()` 保存、用 `restore()` 一次原子提交恢复；恢复只修改当前目录中存在的连接与来源。
- 表单地址输入只在提交边界调用 `applyConnection()`；失败保留输入与错误，不写注册表。成功提交后强制刷新该连接下所有 Provider 的健康状态。

## 健康检查

- 健康探测只由宿主显式触发（管理界面手动刷新、改址保存、打开连接测试等）；注册、恢复与配置提交本身不发起网络探测，也不为路由先探测。
- `MarketDataHealth` 按 Provider 分别探测，不把同一 Connector 上一个上游在线推断为其它 Provider 在线；结果按 `provider.source.id` 存储，包含 `status`、`checkedAt`、`connectionVersion`、可选 `latencyMs`、`message`、`observedCapabilities`、`marketModels`。
- 同一 Provider 与连接版本的进行中探测复用同一次请求；TTL 内结果不因普通 `refresh()` 重探，`force` 才强制刷新；单次探测超时 5s，超时或失败记为 `offline`。连接地址变化、Provider 替换或注销会取消旧请求并清除旧状态。
- `observedCapabilities` 只用于展示与源视图，不写回声明，也不参与路由或实时连接判断。探测得到的 `marketModels` 进入运行时市场模型表并参与默认聚合口径。

## 取数与探测边界

- **能力是声明，不是发现**：源级能力只来自 Provider 注册声明（`DataSourceDescriptor.capabilities`），用于路由与请求前筛选；品种级能力随 `InstrumentDescriptor` 返回。`packages/core/src/data/provider/capability.ts` 是唯一解释层。
- **三态判定**：`sourceServes()` 返回 `yes | no | unknown`；`unknown` 表示没有声明，不等于不支持。
- **显式源直达**：请求指定 source 时只有一个候选，不探测、不跨源回退；能力不足由该次请求返回可纠正错误。
- **auto 不阻塞**：候选按已声明能力与优先级同步选取，不等待探测。
- **探测只是观测**：失败记为事实，不触发重连或路由变更。
- **唯一源目录视图**：`MarketDataContext.sources` 日志一次把注册表、健康观测与 Provider 结构派生为 `MarketSourceView`；展示能力按“观测优先、声明兜底”解析，实时通道列表直接取 Provider 结构，Vue 设置页与 Agent 源列表只读这一份信号。
- **单页上限取更严的一侧**：源级与品种级 `maxBarsPerRequest` 都生效（`barsLimit`）；交易日历只认品种级 `tradingCalendar`。
- **取数重试只覆盖取数**：只跳过确定性拒绝（不支持的能力、没有该品种），其余失败按策略重试；详见 [行情服务](./market-data-service.md) 与 [源能力与实时通道](./source-capabilities-and-streams.md)。
